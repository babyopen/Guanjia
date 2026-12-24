Component({
  data: {
    selected: 0,
    aiMode: false,
    aiInput: '',
    badges: { lowStock: 0, expiryAlert: 0 },
    list: [
      { pagePath: '/pages/recipes/index', text: '配方', icon: '📖' },
      { pagePath: '/pages/inventory/index', text: '仓库', icon: '📦', badgeKey: 'lowStock' },
      { pagePath: '/pages/expiry/index', text: '效期', icon: '🗓️', badgeKey: 'expiryAlert' },
      { pagePath: '/pages/profile/index', text: '我的', icon: '👤' }
    ]
  },

  lifetimes: {
    attached() {
      this.refreshBadges();
    }
  },

  methods: {
    refreshBadges() {
      const app = getApp();
      if (app && typeof app.getBadges === 'function') {
        this.setData({ badges: app.getBadges() });
      }
    },

    switchTab(e) {
      const idx = Number(e.currentTarget.dataset.index);
      const item = this.data.list[idx];
      if (!item) return;
      const app = getApp();
      if (app) app.globalData.lastMainTab = item.pagePath;
      this.setData({ selected: idx, aiMode: false });
      wx.switchTab({ url: item.pagePath });
    },

    openAiMode() {
      this.setData({ aiMode: true });
      wx.navigateTo({ url: '/pages/ai/index' });
    },

    exitAiMode() {
      const app = getApp();
      const target = (app && app.globalData.lastMainTab) || '/pages/recipes/index';
      this.setData({ aiMode: false });
      wx.switchTab({ url: target });
    },

    onAiInput(e) {
      this.setData({ aiInput: e.detail.value });
    },

    submitAi() {
      const text = (this.data.aiInput || '').trim();
      if (!text) return;
      const app = getApp();
      if (app) app.globalData.pendingAiQuery = text;
      this.setData({ aiInput: '' });
      const pages = getCurrentPages();
      const current = pages[pages.length - 1];
      if (current && current.route === 'pages/ai/index' && typeof current.consumePendingQuery === 'function') {
        current.consumePendingQuery();
      } else {
        wx.navigateTo({ url: '/pages/ai/index' });
      }
    }
  }
});
