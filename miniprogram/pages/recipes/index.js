const app = getApp();

Page({
  data: {
    query: '',
    category: '全部',
    categories: ['全部', '仅看收藏'],
    recipes: [],
    totalCount: 0,
    expandedMap: {},
    sizeMap: {}
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0, aiMode: false });
      this.getTabBar().refreshBadges();
    }
    this.refreshList();
  },

  refreshList() {
    const state = app.getState();
    const cats = ['全部', '仅看收藏', ...state.settings.recipeCategories];
    const q = (this.data.query || '').trim().toLowerCase();
    const activeCat = this.data.category;

    const list = state.recipes
      .filter((r) => {
        if (activeCat === '仅看收藏' && !r.favorite) return false;
        if (activeCat !== '全部' && activeCat !== '仅看收藏' && r.category !== activeCat) return false;
        if (!q) return true;
        return r.name.toLowerCase().includes(q)
          || r.ingredients.toLowerCase().includes(q)
          || r.steps.toLowerCase().includes(q)
          || r.category.toLowerCase().includes(q);
      })
      .map((r) => {
        const variants = Array.isArray(r.variants) && r.variants.length ? r.variants : [{ size: r.size, ingredients: r.ingredients, steps: r.steps }];
        const activeSizeIdx = Number(this.data.sizeMap[r.id]) || 0;
        const activeVariant = variants[activeSizeIdx] || variants[0];
        return Object.assign({}, r, {
          variants,
          activeSizeIdx,
          activeVariant,
          expanded: Boolean(this.data.expandedMap[r.id])
        });
      });

    this.setData({
      categories: cats,
      recipes: list,
      totalCount: state.recipes.length
    });
  },

  onSearchInput(e) {
    this.setData({ query: e.detail.value }, () => this.refreshList());
  },

  onSelectCategory(e) {
    this.setData({ category: e.currentTarget.dataset.cat }, () => this.refreshList());
  },

  onSelectSize(e) {
    const { id, idx } = e.currentTarget.dataset;
    const sizeMap = Object.assign({}, this.data.sizeMap, { [id]: Number(idx) });
    this.setData({ sizeMap }, () => this.refreshList());
  },

  onToggleExpand(e) {
    const id = e.currentTarget.dataset.id;
    const expandedMap = Object.assign({}, this.data.expandedMap, { [id]: !this.data.expandedMap[id] });
    this.setData({ expandedMap }, () => this.refreshList());
  },

  onToggleFav(e) {
    const id = e.currentTarget.dataset.id;
    const state = app.getState();
    const nextRecipes = state.recipes.map((r) => (r.id === id ? Object.assign({}, r, { favorite: !r.favorite }) : r));
    app.updateState(Object.assign({}, state, { recipes: nextRecipes }));
    this.refreshList();
  },

  goKb() {
    wx.navigateTo({ url: '/pages/kb/index' });
  }
});
