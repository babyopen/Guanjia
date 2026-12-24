const app = getApp();

Page({
  data: {
    query: '',
    category: '全部',
    categories: ['全部', '仅看缺货'],
    items: [],
    totalKinds: 0,
    lowCount: 0
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1, aiMode: false });
      this.getTabBar().refreshBadges();
    }
    this.refreshList();
  },

  refreshList() {
    const state = app.getState();
    const q = (this.data.query || '').trim().toLowerCase();
    const activeCat = this.data.category;
    const cats = ['全部', '仅看缺货', ...state.settings.inventoryCategories];
    const lowCount = state.inventory.filter((it) => Number(it.qty) <= Number(it.minQty)).length;

    const list = state.inventory
      .filter((it) => {
        const isLow = Number(it.qty) <= Number(it.minQty);
        if (activeCat === '仅看缺货' && !isLow) return false;
        if (activeCat !== '全部' && activeCat !== '仅看缺货' && it.category !== activeCat) return false;
        if (!q) return true;
        return it.name.toLowerCase().includes(q) || it.category.toLowerCase().includes(q);
      })
      .map((it) => Object.assign({}, it, { isLow: Number(it.qty) <= Number(it.minQty) }));

    this.setData({
      categories: cats,
      items: list,
      totalKinds: state.inventory.length,
      lowCount
    });
  },

  onSearchInput(e) {
    this.setData({ query: e.detail.value }, () => this.refreshList());
  },

  onSelectCategory(e) {
    this.setData({ category: e.currentTarget.dataset.cat }, () => this.refreshList());
  },

  adjustQty(e) {
    const { id, delta } = e.currentTarget.dataset;
    const state = app.getState();
    const nextInv = state.inventory.map((it) => {
      if (it.id !== id) return it;
      const nextQty = Math.max(0, Number(it.qty) + Number(delta));
      return Object.assign({}, it, { qty: nextQty });
    });
    app.updateState(Object.assign({}, state, { inventory: nextInv }));
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().refreshBadges();
    }
    this.refreshList();
  },

  copyRestock() {
    const state = app.getState();
    const lows = state.inventory.filter((it) => Number(it.qty) <= Number(it.minQty));
    if (!lows.length) {
      wx.showToast({ title: '暂无缺货原料', icon: 'none' });
      return;
    }
    const text = '【茶铺补货清单】\n' + lows.map((it) => `- ${it.name}：剩 ${it.qty}${it.unit}（警戒 ≤${it.minQty}${it.unit}）`).join('\n');
    wx.setClipboardData({
      data: text,
      success: () => wx.showToast({ title: '已复制补货清单', icon: 'success' })
    });
  }
});
