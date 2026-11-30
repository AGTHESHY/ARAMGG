import { EventEmitter } from 'node:events'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ root: '', spawn: vi.fn(), start: vi.fn(), stop: vi.fn(), resume: vi.fn() }))
vi.mock('electron', () => ({
  app: { isPackaged: false, getPath: () => mocks.root, getAppPath: () => mocks.root },
  BrowserWindow: { getAllWindows: () => [] },
}))
vi.mock('child_process', () => ({ spawn: mocks.spawn }))
vi.mock('../../src/main/modules/logger.ts', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/main/services/skin-runtime/game-process-monitor.ts', () => ({ GameProcessMonitor: class {
  start = mocks.start
  stop = mocks.stop
  markOverlayStarted = mocks.resume
} }))
const selection = { championId: 1, skinId: 1001, championName: 'Annie', skinName: 'Skin' }
const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!
let root: string
let overlay: ReturnType<typeof child>
function child() {
  const result = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), killed: false, kill: vi.fn() })
  result.kill.mockImplementation(() => { result.killed = true; queueMicrotask(() => result.emit('exit', null, 'SIGTERM')); return true })
  return result
}
beforeEach(async () => {
  vi.resetModules()
  vi.clearAllMocks()
  Object.defineProperty(process, 'platform', { value: 'win32', configurable: true })
  root = await mkdtemp(path.join(os.tmpdir(), 'aramgg-skin-runtime-'))
  mocks.root = root
  const runtime = path.join(root, 'skin-runtime')
  await mkdir(path.join(runtime, 'tools'), { recursive: true })
  for (const name of ['mod-tools.exe', 'cslol-dll.dll']) await writeFile(path.join(runtime, 'tools', name), 'fixture')
  const archive = path.join(runtime, 'skins/1/1001/1001.fantome')
  await mkdir(path.dirname(archive), { recursive: true })
  const Zip = createRequire(import.meta.url)('adm-zip')
  const zip = new Zip()
  zip.addFile('META/info.json', Buffer.from('{}'))
  zip.writeZip(archive)
  await mkdir(path.join(root, 'Game'))
  await writeFile(path.join(root, 'Game/League of Legends.exe'), 'fixture')
  mocks.start.mockResolvedValue(undefined)
  mocks.stop.mockResolvedValue(undefined)
  mocks.resume.mockResolvedValue(undefined)
  mocks.spawn.mockImplementation((_tool, args: string[]) => {
    const process = child()
    if (args[0] === 'mkoverlay') queueMicrotask(() => process.emit('exit', 0))
    else { overlay = process; queueMicrotask(() => process.emit('spawn')) }
    return process
  })
})
afterEach(async () => {
  Object.defineProperty(process, 'platform', originalPlatform)
  await rm(root, { recursive: true, force: true })
})

describe('local skin overlay lifecycle', () => {
  it('reports a later runtime exit instead of remaining active indefinitely', async () => {
    const service = await import('../../src/main/services/skin-runtime/skin-runtime-service.ts')
    await service.prepareSkin(selection)
    expect((await service.applyPreparedSkin(root)).phase).toBe('active')
    overlay.emit('exit', 1, null)
    expect(service.getSkinRuntimeState()).toMatchObject({ phase: 'error', message: expect.stringContaining('已退出') })
  })

  it('does not reactivate an overlay after game-end cleanup while startup is pending', async () => {
    const service = await import('../../src/main/services/skin-runtime/skin-runtime-service.ts')
    await service.prepareSkin(selection)
    let finish!: () => void
    mocks.resume.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve }))
    const applying = service.applyPreparedSkin(root)
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'))
    await service.stopSkinOverlay()
    finish()
    await applying
    expect(service.getSkinRuntimeState().phase).toBe('prepared')
    expect(overlay.kill).toHaveBeenCalledOnce()
  })

  it('keeps clear final even when a cancelled runtime exits later', async () => {
    const service = await import('../../src/main/services/skin-runtime/skin-runtime-service.ts')
    await service.prepareSkin(selection)
    await service.applyPreparedSkin(root)
    await service.clearPreparedSkin()
    overlay.emit('exit', 1, null)
    expect(service.getSkinRuntimeState()).toMatchObject({ phase: 'idle', selection: null })
  })
})
