const { getDaysLeft } = require('../../utils/data');
const app = getApp();

Page({
  data: {
    query: '',
    status: '全部',
    statuses: ['全部', '已过期', '临期', '正常'],
    batches: [],
    expiredCount: 0,
    warningCount: 0,
    normalCount: 0,
    warningDays: 2
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2, aiMode: false });
      this.getTabBar().refreshBadges();
    }
    this.refreshList();
  },

  refreshList() {
    const state = app.getState();
    const warnDays = Number(state.settings.expiryWarningDays) || 2;
    const q = (this.data.query || '').trim().toLowerCase();
    const activeStatus = this.data.status;

    let expiredCount = 0;
    let warningCount = 0;
    let normalCount = 0;

    const enriched = state.batches.map((b) => {
      const days = getDaysLeft(b.expiryDate);
      let stateTag = 'normal';
      let stateLabel = '正常';
      if (days !== null && days < 0) {
        stateTag = 'expired';
        stateLabel = `已过期 ${Math.abs(days)} 天`;
        expiredCount += 1;
      } else if (days !== null && days <= warnDays) {
        stateTag = 'warning';
        stateLabel = days === 0 ? '今日到期' : `剩 ${days} 天`;
        warningCount += 1;
      } else {
        stateTag = 'normal';
        stateLabel = days === null ? '日期未知' : `剩 ${days} 天`;
        normalCount += 1;
      }
      return Object.assign({}, b, { days, stateTag, stateLabel });
    }).sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999));

    const filtered = enriched.filter((b) => {
      if (activeStatus === '已过期' && b.stateTag !== 'expired') return false;
      if (activeStatus === '临期' && b.stateTag !== 'warning') return false;
      if (activeStatus === '正常' && b.stateTag !== 'normal') return false;
      if (!q) return true;
      return b.name.toLowerCase().includes(q) || b.storage.toLowerCase().includes(q) || b.note.toLowerCase().includes(q);
    });

    this.setData({
      warningDays: warnDays,
      expiredCount,
      warningCount,
      normalCount,
      batches: filtered
    });
  },

  onSearchInput(e) {
    this.setData({ query: e.detail.value }, () => this.refreshList());
  },

  onSelectStatus(e) {
    this.setData({ status: e.currentTarget.dataset.status }, () => this.refreshList());
  },

  removeBatch(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '核销批次',
      content: '确认将该批次标记为已消耗或已废弃？',
      success: (res) => {
        if (!res.confirm) return;
        const state = app.getState();
        const nextBatches = state.batches.filter((b) => b.id !== id);
        app.updateState(Object.assign({}, state, { batches: nextBatches }));
        if (typeof this.getTabBar === 'function' && this.getTabBar()) {
          this.getTabBar().refreshBadges();
        }
        this.refreshList();
      }
    });
  }
});
