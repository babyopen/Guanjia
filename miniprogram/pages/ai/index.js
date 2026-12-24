const store = require('../../utils/store');
const app = getApp();

Page({
  data: {
    messages: [],
    inputText: '',
    quickPrompts: ['缺货清单', '临期批次', '黑糖珍珠鲜奶', '泡茶 SOP']
  },

  onShow() {
    this.setData({ messages: app.globalData.aiMessages || [] });
    this.consumePendingQuery();
  },

  consumePendingQuery() {
    const q = (app.globalData.pendingAiQuery || '').trim();
    if (!q) return;
    app.globalData.pendingAiQuery = '';
    this.pushQuery(q);
  },

  onInput(e) {
    this.setData({ inputText: e.detail.value });
  },

  sendPrompt(e) {
    const text = e.currentTarget.dataset.text;
    if (text) this.pushQuery(text);
  },

  onSend() {
    const text = (this.data.inputText || '').trim();
    if (!text) return;
    this.setData({ inputText: '' });
    this.pushQuery(text);
  },

  pushQuery(text) {
    const now = Date.now();
    const userMsg = { id: `u_${now}`, role: 'user', text };
    const replyText = store.buildLocalAiReply(app.getState(), text);
    const botMsg = { id: `a_${now + 1}`, role: 'assistant', text: replyText };
    const next = [...(app.globalData.aiMessages || []), userMsg, botMsg];
    app.globalData.aiMessages = next;
    this.setData({ messages: next });
  },

  clearChat() {
    const init = [
      {
        id: 'welcome',
        role: 'assistant',
        text: '对话已清空。你可以继续查询配方、缺货原料、临期批次或 SOP。'
      }
    ];
    app.globalData.aiMessages = init;
    this.setData({ messages: init });
  }
});
