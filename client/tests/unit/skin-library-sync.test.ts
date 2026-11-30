import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseSkinManifest, SkinLibrarySync } from '../../src/main/services/skin-runtime/skin-library-sync.ts'

const commit = 'a'.repeat(40)
const blob = (data: string) => createHash('sha1').update(`blob ${Buffer.byteLength(data)}\0`).update(data).digest('hex')
const entry = (name: string, data: string) => [name, blob(data), Buffer.byteLength(data)]
let root: string
beforeEach(async () => { root = await mkdtemp(path.join(os.tmpdir(), 'aramgg-skin-sync-')) })
afterEach(async () => { await rm(root, { recursive: true, force: true }) })

function fixture(files: Record<string, string>) {
  const manifest = { version: 1, commit, files: Object.entries(files).map(([name, data]) => entry(name, data)) }
  const request = vi.fn<typeof fetch>(async input => {
    const url = String(input)
    if (url.endsWith('/manifest/manifest.json')) return Response.json(manifest)
    const name = decodeURIComponent(url.split('/').slice(6).join('/'))
    return name in files ? new Response(files[name]) : new Response('', { status: 404 })
  })
  return { manifest, request, sync: new SkinLibrarySync(root, request) }
}

describe('Rose manifest skin library synchronization', () => {
  it('downloads pinned files once and preserves custom archives on repeat syncs', async () => {
    const f = fixture({ 'skins/1/1001/1001.fantome': 'skin', 'classic/1.zip': 'base', 'resources/zh_CN/skin_ids.json': '{}' })
    await mkdir(path.join(root, 'skins'), { recursive: true })
    await writeFile(path.join(root, 'skins', 'my-custom.zip'), 'custom')
    expect(await f.sync.hasChanged()).toBe(true)
    await f.sync.sync()
    expect(await readFile(path.join(root, 'skins/1/1001/1001.fantome'), 'utf8')).toBe('skin')
    const calls = f.request.mock.calls.length
    await f.sync.sync()
    expect(f.request.mock.calls.length).toBe(calls + 1)
    expect(await f.sync.hasChanged()).toBe(false)
    expect(await readFile(path.join(root, 'skins/my-custom.zip'), 'utf8')).toBe('custom')
    expect(f.request.mock.calls.some(([url]) => String(url).includes(`/${commit}/skins/`))).toBe(true)
  })

  it('rejects corrupt downloads and resumes using previously verified files', async () => {
    const f = fixture({ 'skins/a.fantome': 'A', 'skins/b.fantome': 'B' })
    const original = f.request.getMockImplementation()!
    let broken = true
    f.request.mockImplementation(async (url, init) => String(url).endsWith('/b.fantome') && broken ? new Response('corrupt') : original(url, init))
    await expect(f.sync.sync()).rejects.toThrow('超过清单记录')
    expect(await readFile(path.join(root, 'skins/a.fantome'), 'utf8')).toBe('A')
    expect(JSON.parse(await readFile(path.join(root, '.skin_sync_state.json'), 'utf8')).complete).toBe(false)
    const countA = () => f.request.mock.calls.filter(([url]) => String(url).endsWith('/a.fantome')).length
    expect(countA()).toBe(1)
    broken = false
    await f.sync.sync()
    expect(countA()).toBe(1)
    expect(await readFile(path.join(root, 'skins/b.fantome'), 'utf8')).toBe('B')
  })

  it('retains the existing file if a same-sized replacement has the wrong blob hash', async () => {
    const f = fixture({ 'skins/a.zip': 'new' })
    await mkdir(path.join(root, 'skins'))
    await writeFile(path.join(root, 'skins/a.zip'), 'old')
    const original = f.request.getMockImplementation()!
    f.request.mockImplementation(async (url, init) => String(url).endsWith('/a.zip') ? new Response('bad') : original(url, init))
    await expect(f.sync.sync()).rejects.toThrow('校验失败')
    expect(await readFile(path.join(root, 'skins/a.zip'), 'utf8')).toBe('old')
  })

  it('retires only unchanged tracked files after a complete replacement', async () => {
    const f = fixture({ 'skins/a.zip': 'A', 'skins/b.zip': 'B' })
    await f.sync.sync()
    await writeFile(path.join(root, 'skins/b.zip'), 'user edit')
    f.manifest.files = [entry('skins/c.zip', 'C')]
    const original = f.request.getMockImplementation()!
    f.request.mockImplementation(async (url, init) => String(url).endsWith('/c.zip') ? new Response('C') : original(url, init))
    await f.sync.sync()
    await expect(readFile(path.join(root, 'skins/a.zip'))).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await readFile(path.join(root, 'skins/b.zip'), 'utf8')).toBe('user edit')
  })

  it('stops starting new requests on throttling and never marks the library complete', async () => {
    const f = fixture(Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`skins/${i}.zip`, 'A'])))
    const original = f.request.getMockImplementation()!
    f.request.mockImplementation(async (url, init) => String(url).endsWith('.zip') ? new Response('', { status: 429 }) : original(url, init))
    await expect(f.sync.sync()).rejects.toThrow('429')
    expect(f.request.mock.calls.filter(([url]) => String(url).endsWith('.zip')).length).toBeLessThanOrEqual(4)
    expect(JSON.parse(await readFile(path.join(root, '.skin_sync_state.json'), 'utf8')).complete).toBe(false)
  })

  it('shares a concurrent sync instead of racing over the same files', async () => {
    const f = fixture({ 'skins/a.zip': 'A' })
    const first = f.sync.sync()
    expect(f.sync.sync()).toBe(first)
    await first
    expect(f.request.mock.calls.filter(([url]) => String(url).endsWith('/a.zip'))).toHaveLength(1)
  })

  it('refuses traversal, Windows special paths, duplicate names and invalid manifests', () => {
    for (const name of ['skins/../outside', 'skins/C:/file', 'skins/dir\\file', 'skins/NUL.zip', 'skins/file.']) {
      expect(() => parseSkinManifest({ version: 1, commit, files: [entry(name, 'x')] })).toThrow()
    }
    expect(() => parseSkinManifest({ version: 1, commit, files: [] })).toThrow()
    expect(() => parseSkinManifest({ version: 1, commit: '../main', files: [entry('skins/a.zip', 'x')] })).toThrow()
    expect(() => parseSkinManifest({ version: 1, commit, files: [entry('skins/A.zip', 'x'), entry('skins/a.zip', 'x')] })).toThrow()
  })

  it('does not write through a linked library directory', async () => {
    await mkdir(path.join(root, 'outside'))
    await symlink(path.join(root, 'outside'), path.join(root, 'skins'), 'dir')
    const f = fixture({ 'skins/a.zip': 'A' })
    await expect(f.sync.sync()).rejects.toThrow('符号链接')
    await expect(readFile(path.join(root, 'outside/a.zip'))).rejects.toMatchObject({ code: 'ENOENT' })
  })
})
