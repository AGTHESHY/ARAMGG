import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { lstat, mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

// Adapted from Rose utils/download/skin_sync.py (MIT). Keep originals intact
// until a complete, hash-verified replacement has landed.
const RAW_BASE = 'https://raw.githubusercontent.com/Alban1911/LeagueSkins'
const MANIFEST_URL = `${RAW_BASE}/manifest/manifest.json`
const FOLDERS = new Set(['skins', 'classic', 'resources'])
const SHA = /^[a-f0-9]{40}$/
interface LibraryFile { path: string; sha: string; size: number }
interface LibraryManifest { commit: string; files: LibraryFile[] }
interface FileRecord { sha: string; size: number; mtimeMs: number }
interface SyncState { commit?: string; complete: boolean; files: Record<string, FileRecord>; completed: Record<string, string> }
type Progress = (percent: number, message: string) => void

function validPath(value: unknown): value is string {
  // eslint-disable-next-line no-control-regex -- Windows paths must reject control bytes.
  if (typeof value !== 'string' || /[\\:\x00-\x1f<>"|?*]/.test(value)) return false
  const parts = value.split('/')
  return FOLDERS.has(parts[0]) && parts.length > 1 && parts.every(part =>
    part.length > 0 && !part.endsWith('.') && !part.endsWith(' ') && !part.startsWith('.')
    && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))
}

export function parseSkinManifest(value: unknown): LibraryManifest {
  const data = value as { version?: unknown; commit?: unknown; files?: unknown }
  if (!data || data.version !== 1 || typeof data.commit !== 'string' || !SHA.test(data.commit) || !Array.isArray(data.files)) {
    throw new Error('皮肤资源清单格式无效')
  }
  const seen = new Set<string>()
  const files: LibraryFile[] = []
  for (const entry of data.files) {
    if (!Array.isArray(entry) || entry.length !== 3) throw new Error('皮肤资源清单条目无效')
    const [name, sha, size] = entry
    if (!validPath(name) || typeof sha !== 'string' || !SHA.test(sha) || !Number.isSafeInteger(size) || size < 0 || seen.has(name.toLowerCase())) {
      throw new Error('皮肤资源清单包含无效或重复路径')
    }
    seen.add(name.toLowerCase())
    files.push({ path: name, sha, size })
  }
  if (!files.some(file => file.path.startsWith('skins/'))) throw new Error('皮肤资源清单为空')
  return { commit: data.commit, files }
}

export class SkinLibrarySync {
  private pending: Promise<boolean> | null = null
  constructor(private readonly root: string, private readonly request: typeof fetch = fetch) {}

  private async target(name: string): Promise<string> {
    if (!validPath(name)) throw new Error('无效的皮肤资源路径')
    // Do not follow links into another folder, including user-created junctions.
    let directory = this.root
    for (const segment of name.split('/')) {
      directory = path.join(directory, segment)
      const info = await lstat(directory).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return null
        throw error
      })
      if (info?.isSymbolicLink()) throw new Error('皮肤资源路径不可包含符号链接')
    }
    return directory
  }

  private async loadState(): Promise<SyncState> {
    try {
      const value = JSON.parse(await readFile(path.join(this.root, '.skin_sync_state.json'), 'utf8'))
      if (value && typeof value.files === 'object' && value.files && typeof value.completed === 'object' && value.completed) return value
    } catch { /* First sync or an interrupted state write: revalidate local files. */ }
    return { complete: false, files: {}, completed: {} }
  }

  private async manifest(): Promise<LibraryManifest> {
    const response = await this.request(MANIFEST_URL, { signal: AbortSignal.timeout(30_000) })
    if (!response.ok) throw new Error(`获取皮肤资源清单失败（HTTP ${response.status}）`)
    return parseSkinManifest(await response.json())
  }

  async hasChanged(): Promise<boolean> {
    const manifest = await this.manifest()
    const state = await this.loadState()
    return !state.complete || state.commit !== manifest.commit
  }

  private async hash(file: string, size: number): Promise<string> {
    const hash = createHash('sha1').update(`blob ${size}\0`)
    for await (const chunk of createReadStream(file)) hash.update(chunk)
    return hash.digest('hex')
  }

  private async matches(file: LibraryFile, state: SyncState): Promise<boolean> {
    const local = await this.target(file.path)
    const info = await stat(local).catch(() => null)
    if (!info?.isFile() || info.size !== file.size) return false
    const record = state.files[file.path]
    if (record?.sha === file.sha && record.size === info.size && record.mtimeMs === info.mtimeMs) return true
    if (await this.hash(local, file.size) !== file.sha) return false
    state.files[file.path] = { sha: file.sha, size: info.size, mtimeMs: info.mtimeMs }
    return true
  }

  private async download(file: LibraryFile, commit: string): Promise<void> {
    const local = await this.target(file.path)
    await mkdir(path.dirname(local), { recursive: true })
    const temporary = `${local}.aramgg-sync-part`
    let failure: unknown
    for (const revision of [commit, 'main']) {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const url = `${RAW_BASE}/${revision}/${file.path.split('/').map(encodeURIComponent).join('/')}`
          const response = await this.request(url, { signal: AbortSignal.timeout(120_000) })
          if (!response.ok || !response.body) {
            await response.body?.cancel()
            const error = new Error(`下载皮肤资源失败（HTTP ${response.status}）`)
            if (response.status === 403 || response.status === 429) throw Object.assign(error, { throttled: true })
            if (response.status === 404) { failure = error; break }
            throw error
          }
          const digest = createHash('sha1').update(`blob ${file.size}\0`)
          await rm(temporary, { force: true })
          const handle = await open(temporary, 'wx')
          let received = 0
          try {
            for await (const chunk of response.body) {
              received += chunk.length
              if (received > file.size) throw new Error('皮肤资源大小超过清单记录')
              digest.update(chunk)
              await handle.writeFile(chunk)
            }
          } finally { await handle.close() }
          if (received !== file.size || digest.digest('hex') !== file.sha) throw new Error('皮肤资源校验失败，保留原文件')
          await rename(temporary, local)
          return
        } catch (error) {
          failure = error
          if ((error as { throttled?: boolean }).throttled) throw error
        } finally { await rm(temporary, { force: true }) }
      }
    }
    throw failure
  }

  async ensureFile(name: string): Promise<void> {
    const manifest = await this.manifest()
    const file = manifest.files.find(file => file.path === name)
    if (!file) throw new Error('该皮肤暂时没有可用的本地资源')
    if (!(await this.matches(file, await this.loadState()))) await this.download(file, manifest.commit)
  }

  sync(progress?: Progress): Promise<boolean> {
    if (!this.pending) this.pending = this.run(progress).finally(() => { this.pending = null })
    return this.pending
  }

  private async run(progress?: Progress): Promise<boolean> {
    const manifest = await this.manifest()
    await mkdir(this.root, { recursive: true })
    const state = await this.loadState()
    state.complete = false
    let saveQueue = Promise.resolve()
    const save = () => {
      saveQueue = saveQueue.then(async () => {
        const target = path.join(this.root, '.skin_sync_state.json')
        await writeFile(`${target}.tmp`, JSON.stringify(state))
        await rename(`${target}.tmp`, target)
      })
      return saveQueue
    }
    await save()
    let lastSave = Date.now()
    let lastProgress = 0
    let cursor = 0
    let done = 0
    let failure: unknown
    progress?.(0, '正在校验并同步皮肤资源…')
    await Promise.all(Array.from({ length: Math.min(4, manifest.files.length) }, async () => {
      while (!failure) {
        const file = manifest.files[cursor++]
        if (!file) return
        try {
          if (!(await this.matches(file, state))) {
            await this.download(file, manifest.commit)
            const info = await stat(await this.target(file.path))
            state.files[file.path] = { sha: file.sha, size: info.size, mtimeMs: info.mtimeMs }
          }
          done++
          if (Date.now() - lastSave >= 2_000) {
            lastSave = Date.now()
            await save()
          }
          if (Date.now() - lastProgress >= 250) {
            lastProgress = Date.now()
            progress?.(Math.min(99, Math.round(done / manifest.files.length * 100)), `正在同步皮肤资源… ${done}/${manifest.files.length}`)
          }
        } catch (error) { failure = error }
      }
    }))
    await save()
    if (failure) throw failure
    const expected = new Set(manifest.files.map(file => file.path.toLowerCase()))
    // Retire only library files recorded by a previous complete sync, and only
    // when unchanged. Custom and edited mods remain owned by the user.
    for (const [name, sha] of Object.entries(state.completed)) {
      if (expected.has(name.toLowerCase()) || !validPath(name) || !SHA.test(sha)) continue
      const local = await this.target(name)
      const info = await stat(local).catch(() => null)
      if (info?.isFile() && await this.hash(local, info.size) === sha) await rm(local)
    }
    state.files = Object.fromEntries(manifest.files.map(file => [file.path, state.files[file.path]]))
    state.completed = Object.fromEntries(manifest.files.map(file => [file.path, file.sha]))
    state.commit = manifest.commit
    state.complete = true
    await save()
    progress?.(100, '皮肤资源同步完成')
    return true
  }
}
