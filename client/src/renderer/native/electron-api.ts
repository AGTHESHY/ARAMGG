import type { ElectronAPI } from '../../shared/ipc-contract.ts'

const getElectronAPI = () => window.electronAPI

export const hasElectronAPI = () => !!getElectronAPI()

export const requireElectronAPI = () => {
  const api = getElectronAPI()
  if (!api) {
    throw new Error('Electron API is not available')
  }
  return api
}

export const electronAPI: ElectronAPI = {
  store: {
    get: (...args) => requireElectronAPI().store.get(...args),
    set: (...args) => requireElectronAPI().store.set(...args),
    delete: (...args) => requireElectronAPI().store.delete(...args),
  },
  developerKey: {
    getStatus: (...args) => requireElectronAPI().developerKey.getStatus(...args),
    save: (...args) => requireElectronAPI().developerKey.save(...args),
    delete: (...args) => requireElectronAPI().developerKey.delete(...args),
  },
  account: {
    getStatus: (...args) => requireElectronAPI().account.getStatus(...args),
    register: (...args) => requireElectronAPI().account.register(...args),
    login: (...args) => requireElectronAPI().account.login(...args),
    logout: (...args) => requireElectronAPI().account.logout(...args),
    saveKey: (...args) => requireElectronAPI().account.saveKey(...args),
    updateSharing: (...args) => requireElectronAPI().account.updateSharing(...args),
    revokeKey: (...args) => requireElectronAPI().account.revokeKey(...args),
  },
  windows: {
    ready: () => requireElectronAPI().windows.ready(),
    showPopup: (...args) => requireElectronAPI().windows.showPopup(...args),
    showCurrentChampion: () => requireElectronAPI().windows.showCurrentChampion(),
    getTabGuideStatus: () => requireElectronAPI().windows.getTabGuideStatus(),
    setTabGuideEnabled: (enabled) => requireElectronAPI().windows.setTabGuideEnabled(enabled),
    hidePopup: (...args) => requireElectronAPI().windows.hidePopup(...args),
    hideFloating: (...args) => requireElectronAPI().windows.hideFloating(...args),
    hideAugmentSidePanel: (...args) => requireElectronAPI().windows.hideAugmentSidePanel(...args),
    toggleMain: (...args) => requireElectronAPI().windows.toggleMain(...args),
    confirmQuit: (...args) => requireElectronAPI().windows.confirmQuit(...args),
    restart: (...args) => requireElectronAPI().windows.restart(...args),
  },
  appInfo: {
    getVersionInfo: (...args) => requireElectronAPI().appInfo.getVersionInfo(...args),
    openLogDirectory: (...args) => requireElectronAPI().appInfo.openLogDirectory(...args),
  },
  appUpdate: {
    getState: (...args) => requireElectronAPI().appUpdate.getState(...args),
    check: (...args) => requireElectronAPI().appUpdate.check(...args),
    download: (...args) => requireElectronAPI().appUpdate.download(...args),
    install: (...args) => requireElectronAPI().appUpdate.install(...args),
  },
  analytics: {
    getStatus: (...args) => requireElectronAPI().analytics.getStatus(...args),
    setEnabled: (...args) => requireElectronAPI().analytics.setEnabled(...args),
    track: (...args) => requireElectronAPI().analytics.track(...args),
  },
  locale: {
    get: (...args) => requireElectronAPI().locale.get(...args),
    set: (...args) => requireElectronAPI().locale.set(...args),
  },
  screenshot: {
    capture: (...args) => requireElectronAPI().screenshot.capture(...args),
    analyze: (...args) => requireElectronAPI().screenshot.analyze(...args),
  },
  winrate: {
    get: (...args) => requireElectronAPI().winrate.get(...args),
    loadChampionData: (...args) => requireElectronAPI().winrate.loadChampionData(...args),
  },
  champions: {
    getRankings: () => requireElectronAPI().champions.getRankings(),
    openDetail: (championId) => requireElectronAPI().champions.openDetail(championId),
  },
  autoScreenshot: {
    start: (...args) => requireElectronAPI().autoScreenshot.start(...args),
    stop: (...args) => requireElectronAPI().autoScreenshot.stop(...args),
    setConfig: (...args) => requireElectronAPI().autoScreenshot.setConfig(...args),
    getStats: (...args) => requireElectronAPI().autoScreenshot.getStats(...args),
    getConfig: (...args) => requireElectronAPI().autoScreenshot.getConfig(...args),
  },
  itemSets: {
    getAramStatus: (...args) => requireElectronAPI().itemSets.getAramStatus(...args),
    installAramChampion: (...args) => requireElectronAPI().itemSets.installAramChampion(...args),
  },
  matchHistory: {
    getLocalSummary: (...args) => requireElectronAPI().matchHistory.getLocalSummary(...args),
    queryCurrent: (...args) => requireElectronAPI().matchHistory.queryCurrent(...args),
    openDetail: (...args) => requireElectronAPI().matchHistory.openDetail(...args),
    getDetailSnapshot: () => requireElectronAPI().matchHistory.getDetailSnapshot(),
  },
  skinRuntime: {
    getState: (...args) => requireElectronAPI().skinRuntime.getState(...args),
    prepare: (...args) => requireElectronAPI().skinRuntime.prepare(...args),
    clear: (...args) => requireElectronAPI().skinRuntime.clear(...args),
    downloadRepo: (...args) => requireElectronAPI().skinRuntime.downloadRepo(...args),
    getRepoStatus: (...args) => requireElectronAPI().skinRuntime.getRepoStatus(...args),
    scanLocalMods: (...args) => requireElectronAPI().skinRuntime.scanLocalMods(...args),
    toggleMod: (...args) => requireElectronAPI().skinRuntime.toggleMod(...args),
    deleteMod: (...args) => requireElectronAPI().skinRuntime.deleteMod(...args),
  },
  penguPlugin: {
    getStatus: (...args) => requireElectronAPI().penguPlugin.getStatus(...args),
    installPlugin: (...args) => requireElectronAPI().penguPlugin.installPlugin(...args),
    uninstallPlugin: (...args) => requireElectronAPI().penguPlugin.uninstallPlugin(...args),
    openPluginsFolder: (...args) => requireElectronAPI().penguPlugin.openPluginsFolder(...args),
    writeSettings: (...args) => requireElectronAPI().penguPlugin.writeSettings(...args),
    getInjection: (...args) => requireElectronAPI().penguPlugin.getInjection(...args),
    enableInjection: (...args) => requireElectronAPI().penguPlugin.enableInjection(...args),
    disableInjection: (...args) => requireElectronAPI().penguPlugin.disableInjection(...args),
    getPlugins: (...args) => requireElectronAPI().penguPlugin.getPlugins(...args),
    togglePlugin: (...args) => requireElectronAPI().penguPlugin.togglePlugin(...args),
    getConfig: (...args) => requireElectronAPI().penguPlugin.getConfig(...args),
    setConfig: (...args) => requireElectronAPI().penguPlugin.setConfig(...args),
    detectLeague: (...args) => requireElectronAPI().penguPlugin.detectLeague(...args),
    restartClient: (...args) => requireElectronAPI().penguPlugin.restartClient(...args),
  },
  lcu: {
    getConnectionState: () => requireElectronAPI().lcu.getConnectionState(),
    getChampionMonitorState: () => requireElectronAPI().lcu.getChampionMonitorState(),
    getChampionId: (...args) => requireElectronAPI().lcu.getChampionId(...args),
    getStatus: (...args) => requireElectronAPI().lcu.getStatus(...args),
    getCurrentSession: (...args) => requireElectronAPI().lcu.getCurrentSession(...args),
    getChampSelectSnapshot: (...args) => requireElectronAPI().lcu.getChampSelectSnapshot(...args),
    getAramBenchRecommendation: (...args) =>
      requireElectronAPI().lcu.getAramBenchRecommendation(...args),
    getPerkList: (...args) => requireElectronAPI().lcu.getPerkList(...args),
    applyPerk: (...args) => requireElectronAPI().lcu.applyPerk(...args),
    getGameflowPhase: (...args) => requireElectronAPI().lcu.getGameflowPhase(...args),
    getManualLeaguePath: (...args) => requireElectronAPI().lcu.getManualLeaguePath(...args),
    selectManualLeaguePath: (...args) => requireElectronAPI().lcu.selectManualLeaguePath(...args),
    validateManualLeaguePath: (...args) =>
      requireElectronAPI().lcu.validateManualLeaguePath(...args),
    setManualLeaguePath: (...args) => requireElectronAPI().lcu.setManualLeaguePath(...args),
    clearManualLeaguePath: (...args) => requireElectronAPI().lcu.clearManualLeaguePath(...args),

    getLobbyStats: (...args) => requireElectronAPI().lcu.getLobbyStats(...args),
    getOwnedSkins: (...args) => requireElectronAPI().lcu.getOwnedSkins(...args),
    getChampionList: (...args) => requireElectronAPI().lcu.getChampionList(...args),
    getChampionSkins: (...args) => requireElectronAPI().lcu.getChampionSkins(...args),
    setMySelectionSkin: (...args) => requireElectronAPI().lcu.setMySelectionSkin(...args),
    setMySelectionChroma: (...args) => requireElectronAPI().lcu.setMySelectionChroma(...args),
    getDecorations: (...args) => requireElectronAPI().lcu.getDecorations(...args),
    getPartySkins: (...args) => requireElectronAPI().lcu.getPartySkins(...args),
    setSummonerEmote: (...args) => requireElectronAPI().lcu.setSummonerEmote(...args),
  },
  diagnostics: {
    testShowFloating: (...args) => requireElectronAPI().diagnostics.testShowFloating(...args),
    testShowRandomFloating: (...args) =>
      requireElectronAPI().diagnostics.testShowRandomFloating(...args),
    testShowRandomPopup: (...args) =>
      requireElectronAPI().diagnostics.testShowRandomPopup(...args),
    testShowBenchRecommendation: (...args) =>
      requireElectronAPI().diagnostics.testShowBenchRecommendation(...args),
    logRendererError: (...args) => requireElectronAPI().diagnostics.logRendererError(...args),
    logRendererInfo: (...args) => requireElectronAPI().diagnostics.logRendererInfo(...args),
    testDatabaseLoad: (...args) => requireElectronAPI().diagnostics.testDatabaseLoad(...args),
  },
  shell: {
    openExternal: (...args) => requireElectronAPI().shell.openExternal(...args),
  },
  postGameShare: {
    getLatest: (...args) => requireElectronAPI().postGameShare.getLatest(...args),
    refresh: (...args) => requireElectronAPI().postGameShare.refresh(...args),
    createMock: (...args) => requireElectronAPI().postGameShare.createMock(...args),
    copyImage: (...args) => requireElectronAPI().postGameShare.copyImage(...args),
    saveImage: (...args) => requireElectronAPI().postGameShare.saveImage(...args),
  },
  events: {
    on: (...args) => requireElectronAPI().events.on(...args),
    once: (...args) => requireElectronAPI().events.once(...args),
  },
}
