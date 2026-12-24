const store = require('./utils/store');

App({
  globalData: {
    state: null,
    lastMainTab: '/pages/recipes/index',
    pendingAiQuery: '',
    aiMessages: [
      {
        id: 'welcome',
        role: 'assistant',
        text: '你好！我是茶铺管家本地助手。你可以直接问我饮品配方、缺货原料、临期批次或 SOP 操作规范。'
      }
    ]
  },

  onLaunch() {
    this.globalData.state = store.loadState();
  },

  getState() {
    if (!this.globalData.state) {
      this.globalData.state = store.loadState();
    }
    return this.globalData.state;
  },

  updateState(nextState) {
    this.globalData.state = store.sanitizeState(nextState);
    store.saveState(this.globalData.state);
    return this.globalData.state;
  },

  getBadges() {
    const s = this.getState();
    return store.getBadgeCounts(s);
  }
});
