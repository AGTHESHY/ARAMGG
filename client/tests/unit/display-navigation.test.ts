// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import Display from '../../src/renderer/components/Display.vue'
import MatchHistoryPanel from '../../src/renderer/components/MatchHistoryPanel.vue'
import ChampionRankingsPanel from '../../src/renderer/components/ChampionRankingsPanel.vue'
import { messages } from '../../src/renderer/i18n/messages.ts'

const mocks = vi.hoisted(() => ({
  query: vi.fn(), rankings: vi.fn(), localeSet: vi.fn(), write: vi.fn(),
  listeners: new Map<string, Set<(value: any) => void>>(),
}))
const emit = (channel: string, value: unknown) => mocks.listeners.get(channel)?.forEach(listener => listener(value))
vi.mock('../../src/renderer/native/electron-api.ts', () => ({
  hasElectronAPI: () => true,
  electronAPI: {
    events: { on: (channel, listener) => {
      if (!mocks.listeners.has(channel)) mocks.listeners.set(channel, new Set())
      mocks.listeners.get(channel)!.add(listener)
      return () => mocks.listeners.get(channel)?.delete(listener)
    } },
    lcu: {
      getConnectionState: async () => ({ connection: 'disconnected', phase: null, revision: 1 }),
      getChampionMonitorState: async () => ({ phase: null, selectedChampionId: null, lastChampionId: 103, revision: 1 }),
      getManualLeaguePath: async () => ({ success: true, path: '/fixture/fallback/League', valid: true }),
    },
    champions: { getRankings: mocks.rankings }, matchHistory: { queryCurrent: mocks.query },
    locale: { get: async () => ({ locale: 'zh-CN' }), set: mocks.localeSet },
    appInfo: { getVersionInfo: async () => ({ success: true, data: { currentVersion: '0.2.17', dataVersion: 'fixture', locale: 'zh-CN' } }) },
    appUpdate: { getState: async () => ({ success: true, data: { phase: 'disabled' } }) },
    postGameShare: { getLatest: async () => ({ success: true, data: null }) },
    analytics: { track: vi.fn() }, store: { get: async () => false, set: mocks.write },
  },
}))
let wrapper: VueWrapper | undefined
let i18n: ReturnType<typeof createI18n>
beforeEach(() => {
  mocks.listeners.clear()
  mocks.query.mockImplementation(async ({ startIndex }) => ({ success: true, data: {
    playerName: 'Fixture#CN1', platformId: 'HN1', queriedAt: 1, startIndex, count: 10,
    returnedCount: 2, hasPrevious: startIndex > 0, hasMore: true, locale: 'zh-CN', snapshotId: 'fixture',
    matches: [103, 63].map((id, index) => ({
      gameId: startIndex + index + 1, championId: id, championName: `Hero${id}`, result: index ? 'loss' : 'win',
      gameCreation: 1000, gameDuration: 900, gameVersion: '16.21', kills: 1, deaths: 1, assists: 1, items: [], augments: [],
    })),
  } }))
  mocks.rankings.mockResolvedValue({ success: true, data: {
    locale: 'zh-CN', dataVersion: 'fixture', gamePatch: '16.21', generatedAt: '',
    champions: [103, 63].map((championId, index) => ({
      championId, name: `Hero${championId}`, alias: championId === 103 ? 'Ahri' : 'Brand', title: '',
      iconUrl: null, tier: index + 1, winRate: 0.6 - index / 10, pickRate: 0.1, numGames: null,
      gamePatch: '', statsDate: '', source: '', region: '',
    })),
  } })
  i18n = createI18n({ legacy: false, locale: 'zh-CN', messages })
})
afterEach(() => { wrapper?.unmount(); wrapper = undefined; vi.useRealTimers() })
function render() {
  wrapper = mount(Display, { attachTo: document.body, global: {
    plugins: [i18n], stubs: { FeedbackWidget: true, PostGameShareModal: true },
  } })
  return wrapper
}

function nav(view: VueWrapper, label: string) {
  return view.findAll('.nav-item').find(item => item.text() === label)!
}

describe('ARAMGG sidebar with upstream panels', () => {
  it('keeps custom features and exposes upstream history and champion rankings', async () => {
    mocks.write.mockResolvedValue(undefined)
    const view = render()
    await flushPromises()
    for (const label of ['大乱斗工具', '皮肤中心', 'Pengu Loader', '用户中心', '设置', '战绩', '英雄']) expect(nav(view, label)).toBeDefined()
    expect(view.get('.nav-item.active').text()).toBe('大乱斗工具')
    expect(view.getComponent(MatchHistoryPanel).isVisible()).toBe(false)
    await nav(view, '战绩').trigger('click')
    expect(view.getComponent(MatchHistoryPanel).isVisible()).toBe(true)
    expect(view.getComponent(ChampionRankingsPanel).isVisible()).toBe(false)
  })
  it('preserves history filters and champion search across sidebar changes', async () => {
    mocks.write.mockResolvedValue(undefined)
    const view = render()
    await flushPromises()
    await nav(view, '战绩').trigger('click')
    const history = view.getComponent(MatchHistoryPanel)
    await history.findAll('select')[1].setValue('103')
    await history.findAll('select')[2].setValue('win')
    expect(history.findAll('article')).toHaveLength(1)
    await nav(view, '英雄').trigger('click')
    const champions = view.getComponent(ChampionRankingsPanel)
    await champions.get('input').setValue('ahri')
    await nav(view, '战绩').trigger('click')
    expect(view.getComponent(MatchHistoryPanel).element).toBe(history.element)
    expect(history.findAll('article')).toHaveLength(1)
    await nav(view, '英雄').trigger('click')
    expect((champions.get('input').element as HTMLInputElement).value).toBe('ahri')
    expect(mocks.query).toHaveBeenCalledOnce()
    expect(mocks.rankings).toHaveBeenCalledOnce()
  })
  it('uses pushed connection state and refreshes hidden history after a game', async () => {
    vi.useFakeTimers()
    mocks.write.mockResolvedValue(undefined)
    const view = render()
    await flushPromises()
    expect(view.get('.status-indicator').classes()).toContain('offline')
    emit('lcu-connection-changed', { connection: 'connected', phase: 'InProgress', revision: 2 })
    await flushPromises()
    expect(view.get('.status-indicator').classes()).toContain('online')
    emit('game-phase-changed', { phase: 'InProgress', prevPhase: 'GameStart' })
    emit('game-phase-changed', { phase: 'EndOfGame', prevPhase: 'InProgress' })
    await vi.advanceTimersByTimeAsync(1200)
    await flushPromises()
    expect(mocks.query).toHaveBeenCalledTimes(2)
    expect(view.get('.nav-item.active').text()).toBe('大乱斗工具')
    emit('lcu-connection-changed', { connection: 'disconnected', phase: null, revision: 3 })
    await flushPromises()
    expect(view.get('.status-indicator').classes()).toContain('offline')
  })
})
