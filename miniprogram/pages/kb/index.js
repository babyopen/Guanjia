const { DEFAULT_SOP_CATEGORIES } = require('../../utils/data');
const app = getApp();

Page({
  data: {
    query: '',
    category: '全部',
    categories: ['全部', ...DEFAULT_SOP_CATEGORIES],
    docs: [],
    expandedMap: {}
  },

  onShow() {
    this.refreshList();
  },

  refreshList() {
    const state = app.getState();
    const q = (this.data.query || '').trim().toLowerCase();
    const activeCat = this.data.category;

    const docs = state.sopDocs
      .filter((d) => {
        if (activeCat !== '全部' && d.category !== activeCat) return false;
        if (!q) return true;
        return d.title.toLowerCase().includes(q)
          || d.summary.toLowerCase().includes(q)
          || d.content.toLowerCase().includes(q);
      })
      .map((d) => Object.assign({}, d, { expanded: Boolean(this.data.expandedMap[d.id]) }));

    this.setData({ docs });
  },

  onSearchInput(e) {
    this.setData({ query: e.detail.value }, () => this.refreshList());
  },

  onSelectCategory(e) {
    this.setData({ category: e.currentTarget.dataset.cat }, () => this.refreshList());
  },

  onToggleDoc(e) {
    const id = e.currentTarget.dataset.id;
    const expandedMap = Object.assign({}, this.data.expandedMap, { [id]: !this.data.expandedMap[id] });
    this.setData({ expandedMap }, () => this.refreshList());
  }
});
