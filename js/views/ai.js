/**
 * views/ai.js — 本地 AI 助手聊天视图与双态底栏切换
 */

    function enterAiMode() {
      if (activeTab !== 'ai') {
        lastMainTab = activeTab;
      }
      activeTab = 'ai';
      render();
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      setTimeout(() => {
        const input = document.getElementById('ai-bottom-input');
        if (input && window.matchMedia && !window.matchMedia('(pointer: coarse)').matches) {
          input.focus();
        }
      }, 160);
    }

    function exitAiMode() {
      activeTab = lastMainTab || 'recipes';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function sendAiMessage(text) {
      const clean = String(text || '').trim();
      if (!clean) return;
      aiMessages.push({ role: 'user', text: clean });
      aiMessages.push({ role: 'ai', text: buildLocalAiReply(clean) });
      render();
      setTimeout(() => {
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
      }, 40);
    }


    function renderAi() {
      const container = document.getElementById('view-ai');
      if (!container) return;
      const quickList = [
        '今天哪些快过期？',
        '哪些原料需要补货？',
        '我收藏了哪些配方？',
        '门店数据总览',
        '示例茶汤',
        '示例果料'
      ];
      const quickHtml = quickList.map(q =>
        `<button type="button" data-action="ai-quick" data-q="${escapeHtml(q)}" class="filter-pill btn-tap">${escapeHtml(q)}</button>`
      ).join('');

      if (aiMessages.length === 0) {
        container.innerHTML = `
          <div class="card glass p-5 space-y-3">
            <div class="flex items-center gap-3 relative z-10">
              <div class="glass-icon-badge w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0">
                <i data-lucide="sparkles" class="w-5 h-5"></i>
              </div>
              <div class="min-w-0">
                <h2 class="text-[16px] font-bold">茶铺 AI 门店助手</h2>
                <p class="text-[12px] mt-0.5" style="color: var(--muted);">直接读取本机配方、仓库、效期与备料（离线可用）</p>
              </div>
            </div>
            <p class="text-[13px] leading-relaxed relative z-10" style="color: var(--muted);">点下方快捷问题直接查，或在底部输入栏问我任何关于饮品配比、临期预警、补货清单或操作规范的问题。</p>
            <div class="ai-quick-row relative z-10">${quickHtml}</div>
          </div>
        `;
        return;
      }

      const msgsHtml = aiMessages.map(m => `
        <div class="ai-msg-row ${m.role === 'user' ? 'is-user' : 'is-ai'}">
          <div class="ai-msg-bubble ${m.role === 'user' ? 'is-user' : 'is-ai'}">${escapeHtml(m.text)}</div>
        </div>
      `).join('');

      container.innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div class="ai-quick-row flex-1 min-w-0">${quickHtml}</div>
          <button type="button" data-action="clear-ai" class="btn-tap glass-chip inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[12px] font-semibold shrink-0" style="color: var(--muted);">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> 清空
          </button>
        </div>
        ${msgsHtml}
      `;
    }

