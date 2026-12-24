const store = require('../../utils/store');
const { DEFAULT_STATE, APP_VERSION } = require('../../utils/data');
const app = getApp();

Page({
  data: {
    version: APP_VERSION,
    account: {},
    stats: { recipes: 0, inventory: 0, batches: 0, sopDocs: 0 }
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 3, aiMode: false });
      this.getTabBar().refreshBadges();
    }
    this.refreshProfile();
  },

  refreshProfile() {
    const s = app.getState();
    this.setData({
      account: s.account || {},
      stats: {
        recipes: s.recipes.length,
        inventory: s.inventory.length,
        batches: s.batches.length,
        sopDocs: s.sopDocs.length
      }
    });
  },

  goKb() {
    wx.navigateTo({ url: '/pages/kb/index' });
  },

  goAi() {
    wx.navigateTo({ url: '/pages/ai/index' });
  },

  exportJson() {
    const json = JSON.stringify(app.getState(), null, 2);
    wx.setClipboardData({
      data: json,
      success: () => {
        wx.showToast({ title: '已复制 JSON 备份', icon: 'success' });
      }
    });
  },

  importJson(e) {
    const mode = e.currentTarget.dataset.mode || 'merge';
    wx.chooseMessageFile({
      count: 1,
      type: 'file',
      extension: ['json'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        if (!file) return;
        const fs = wx.getFileSystemManager();
        fs.readFile({
          filePath: file.path,
          encoding: 'utf8',
          success: (readRes) => {
            try {
              const parsed = JSON.parse(readRes.data);
              if (!parsed || typeof parsed !== 'object') throw new Error('格式无效');
              if (mode === 'merge') {
                const { state, added } = store.mergeImportState(app.getState(), parsed);
                app.updateState(state);
                this.refreshProfile();
                wx.showModal({
                  title: '增量合并完成',
                  content: `新增配方 ${added.recipes}、原料 ${added.inventory}、批次 ${added.batches}、SOP ${added.sopDocs}。`,
                  showCancel: false
                });
              } else {
                app.updateState(parsed);
                this.refreshProfile();
                wx.showToast({ title: '全量恢复成功', icon: 'success' });
              }
            } catch (err) {
              wx.showToast({ title: 'JSON 解析失败', icon: 'none' });
            }
          },
          fail: () => wx.showToast({ title: '读取文件失败', icon: 'none' })
        });
      }
    });
  },

  resetDemo() {
    wx.showModal({
      title: '重置示范数据',
      content: '将清空当前小程序本地数据并恢复示范数据，确认继续？',
      success: (res) => {
        if (!res.confirm) return;
        app.updateState(DEFAULT_STATE);
        this.refreshProfile();
        wx.showToast({ title: '已恢复示范数据', icon: 'success' });
      }
    });
  }
});
