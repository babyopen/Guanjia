/**
 * views/ai.js — 智能 AI 助手聊天视图（动态快捷词、结构化卡片、自然语言确认卡片、可选云端 LLM）
 */

    let pendingAiAttachment = null;

    function renderAiAttachmentBar() {
      const bar = document.getElementById('ai-attachment-bar');
      if (!bar) return;
      if (!pendingAiAttachment) {
        bar.classList.add('hidden');
        bar.innerHTML = '';
        return;
      }
      bar.classList.remove('hidden');
      const thumb = pendingAiAttachment.isImage && pendingAiAttachment.dataUrl
        ? `<img src="${pendingAiAttachment.dataUrl}" alt="预览" style="width: 30px; height: 30px; object-fit: cover; border-radius: 8px;" />`
        : `<i data-lucide="file-text" class="w-4 h-4 shrink-0"></i>`;
      bar.innerHTML = `
        ${thumb}
        <span class="truncate flex-1">${escapeHtml(pendingAiAttachment.name || '已添加附件')}</span>
        <button type="button" id="ai-clear-attachment" class="btn-tap px-2 py-0.5 rounded-full text-[11px] font-semibold" style="background: rgba(255,255,255,0.16); color: #fff;">移除</button>
      `;
      const clearBtn = document.getElementById('ai-clear-attachment');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          pendingAiAttachment = null;
          renderAiAttachmentBar();
        });
      }
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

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

    function getDynamicAiQuickPrompts() {
      const warnMins = getWarnMinutes();
      let expiredCount = 0;
      let soonCount = 0;
      state.batches.forEach(b => {
        const info = getExpiryInfo(b, warnMins);
        if (info.status === 'expired') expiredCount += 1;
        else if (info.status === 'soon') soonCount += 1;
      });
      const lowCount = state.inventory.filter(i => Number(i.qty) <= Number(i.minQty)).length;
      const prompts = [];
      if (expiredCount > 0) {
        prompts.push({ label: `已过期 ${expiredCount} 项`, q: '今天哪些快过期？', tone: 'danger' });
      } else if (soonCount > 0) {
        prompts.push({ label: `临期 ${soonCount} 项`, q: '今天哪些快过期？', tone: 'warn' });
      } else {
        prompts.push({ label: '查看效期预警', q: '今天哪些快过期？' });
      }
      if (lowCount > 0) {
        prompts.push({ label: `补货清单 (${lowCount})`, q: '哪些原料需要补货？', tone: 'warn' });
      } else {
        prompts.push({ label: '检查仓库库存', q: '哪些原料需要补货？' });
      }
      prompts.push({ label: '收藏配方', q: '我收藏了哪些配方？' });
      prompts.push({ label: '门店数据总览', q: '门店数据总览' });
      if (state.recipes.length > 0) {
        const firstName = state.recipes[0].name;
        prompts.push({ label: `${firstName}怎么做？`, q: `${firstName}怎么做？` });
      }
      return prompts;
    }

    function sendAiMessage(text, attachmentOverride) {
      const att = attachmentOverride !== undefined ? attachmentOverride : pendingAiAttachment;
      const clean = String(text || '').trim();
      if (!clean && !att) return;
      if (attachmentOverride === undefined && pendingAiAttachment) {
        pendingAiAttachment = null;
        renderAiAttachmentBar();
      }

      const displayUser = att ? `[附件：${att.name}]${clean ? '\n' + clean : ''}` : clean;
      aiMessages.push({ role: 'user', text: displayUser });

      const aiCfg = getAiSettings();
      const cloudReady = aiCfg.enabled && Boolean(aiCfg.apiKey);

      // 有附件时走配方提取通道
      if (att) {
        if (att.textContent && !cloudReady) {
          const draft = parseNaturalRecipeDraft(att.textContent);
          if (draft) {
            aiMessages.push({
              role: 'ai',
              text: `已从文档「${att.name}」识别配方「${draft.name}」，核对后确认入库：`,
              cards: [draft],
              source: 'local'
            });
          } else {
            aiMessages.push({
              role: 'ai',
              text: `离线模式暂未能从「${att.name}」提取出配方。可在「我的 → 打印与 AI → AI 助手与模型」开启云端模型以支持任意格式识别。`,
              cards: [],
              source: 'local'
            });
          }
          saveAiMessages();
          render();
          setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 40);
          return;
        }
        if (!cloudReady) {
          aiMessages.push({
            role: 'ai',
            text: `识别图片或 PDF 配方需要开启云端多模态模型（如 Gemini 2.5 Flash）。请点左上角「设置」开启并填入 API Key 后再试。`,
            cards: [],
            source: 'local'
          });
          saveAiMessages();
          render();
          setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 40);
          return;
        }
        const pendingIdx = aiMessages.length;
        aiMessages.push({
          role: 'ai',
          text: `正在识别「${att.name}」并生成配方预览…`,
          cards: [],
          source: 'cloud',
          pending: true
        });
        render();
        setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 40);
        extractRecipesWithCloudLlm(clean, att, aiCfg).then(res => {
          if (pendingIdx >= aiMessages.length) return;
          if (res.ok && res.cards.length > 0) {
            aiMessages[pendingIdx] = {
              role: 'ai',
              text: `已识别出 ${res.cards.length} 款配方，请核对杯型与配比后点击「确认添加配方」：`,
              cards: res.cards,
              source: 'cloud'
            };
          } else {
            aiMessages[pendingIdx] = {
              role: 'ai',
              text: `未能从附件中识别出配方：${res.msg || '请换更清晰的图片或文字'}`,
              cards: [],
              source: 'cloud'
            };
          }
          saveAiMessages();
          if (activeTab === 'ai') {
            render();
            setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 40);
          }
        });
        return;
      }
      const localRes = buildLocalAiResult(clean);
      const shouldTryCloud = aiCfg.enabled && aiCfg.apiKey && (!localRes.matched || /(建议|总结|分析|采购单|话术|怎么卖|如何|推荐|规划|培训)/.test(clean));

      if (!shouldTryCloud) {
        aiMessages.push({
          role: 'ai',
          text: localRes.text,
          cards: localRes.cards || [],
          source: 'local'
        });
        saveAiMessages();
        render();
        setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 40);
        return;
      }

      const pendingIdx = aiMessages.length;
      aiMessages.push({
        role: 'ai',
        text: '正在结合门店数据思考中…',
        cards: [],
        source: 'cloud',
        pending: true
      });
      render();
      setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 40);

      askCloudLlm(clean, aiCfg).then(res => {
        if (pendingIdx >= aiMessages.length) return;
        if (res.ok) {
          aiMessages[pendingIdx] = {
            role: 'ai',
            text: res.text,
            cards: [],
            source: 'cloud'
          };
        } else {
          aiMessages[pendingIdx] = {
            role: 'ai',
            text: `${localRes.text}\n\n（云端模型暂不可用：${res.msg}）`,
            cards: localRes.cards || [],
            source: 'local'
          };
        }
        saveAiMessages();
        if (activeTab === 'ai') {
          render();
          setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 40);
        }
      });
    }

    function renderAiCardHtml(card, msgIdx, cardIdx) {
      if (!card || !card.type) return '';

      if (card.type === 'recipe') {
        const recipe = state.recipes.find(r => r.id === card.recipeId);
        if (!recipe) return '';
        const variants = getRecipeVariants(recipe);
        const activeSize = card.size || getActiveVariant(recipe).size;
        const activeVar = variants.find(v => v.size === activeSize) || variants[0];
        const sizePills = variants.map(v => `
          <button type="button" data-action="ai-card-switch-size" data-msg="${msgIdx}" data-card="${cardIdx}" data-id="${escapeHtml(recipe.id)}" data-size="${escapeHtml(v.size)}" class="cup-size-pill ${v.size === activeVar.size ? 'is-active' : ''}">${escapeHtml(v.size)}</button>
        `).join('');
        return `
          <div class="variant-editor-card space-y-2.5 mt-2">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-[14px] font-bold truncate">${escapeHtml(recipe.name)}</p>
                <p class="text-[11px]" style="color: var(--muted);">${escapeHtml(recipe.category)}</p>
              </div>
              <button type="button" data-action="edit-recipe" data-id="${escapeHtml(recipe.id)}" class="btn-tap glass-chip px-2.5 py-1 rounded-full text-[11.5px] font-semibold shrink-0" style="color: var(--accent-deep);">编辑配方</button>
            </div>
            <div class="flex flex-wrap gap-1.5">${sizePills}</div>
            <div class="rounded-xl p-2.5 text-[12.5px] whitespace-pre-line leading-relaxed" style="background: rgba(120,120,128,0.10);">${escapeHtml(activeVar.ingredients || '暂未填写原料')}</div>
            ${activeVar.steps ? `<div class="text-[12.5px] whitespace-pre-line leading-relaxed px-0.5">${escapeHtml(activeVar.steps)}</div>` : ''}
          </div>
        `;
      }

      if (card.type === 'recipeList') {
        const list = (card.recipeIds || []).map(id => state.recipes.find(r => r.id === id)).filter(Boolean);
        if (list.length === 0) return '';
        return `
          <div class="variant-editor-card space-y-1.5 mt-2">
            <p class="text-[11.5px] font-semibold" style="color: var(--muted);">${escapeHtml(card.title || '配方列表')}</p>
            <div class="flex flex-wrap gap-1.5">
              ${list.map(r => `<button type="button" data-action="ai-quick" data-q="${escapeHtml(r.name)}怎么做？" class="cup-size-pill">${escapeHtml(r.name)}</button>`).join('')}
            </div>
          </div>
        `;
      }

      if (card.type === 'expiry') {
        const warnMins = getWarnMinutes();
        const ids = [...(card.expiredIds || []), ...(card.soonIds || [])];
        const rows = ids.map(id => state.batches.find(b => b.id === id)).filter(Boolean).map(b => {
          const info = getExpiryInfo(b, warnMins);
          return `
            <div class="flex items-center justify-between gap-2 py-1.5 border-b last:border-b-0" style="border-color: var(--divider);">
              <div class="min-w-0 flex-1">
                <p class="text-[13px] font-semibold truncate">${escapeHtml(b.name)}</p>
                <p class="text-[11px]" style="color: var(--muted);">${escapeHtml(b.storage)} · ${escapeHtml(info.badgeText)}</p>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-action="print-expiry" data-id="${escapeHtml(b.id)}" class="btn-tap glass-chip px-2 py-1 rounded-full text-[11px] font-semibold" style="color: var(--accent-deep);">打印</button>
                <button type="button" data-action="remove-batch" data-id="${escapeHtml(b.id)}" class="btn-tap btn-danger-soft px-2 py-1 rounded-full text-[11px] font-semibold">核销</button>
              </div>
            </div>
          `;
        }).join('');
        if (!rows) return '';
        return `<div class="variant-editor-card mt-2">${rows}</div>`;
      }

      if (card.type === 'stock') {
        const items = (card.itemIds || []).map(id => state.inventory.find(i => i.id === id)).filter(Boolean);
        if (items.length === 0) return '';
        const rows = items.map(i => {
          const suggest = Math.max(1, Number(i.minQty) * 2 - Number(i.qty));
          return `
            <div class="flex items-center justify-between gap-2 py-1.5 border-b last:border-b-0" style="border-color: var(--divider);">
              <div class="min-w-0 flex-1">
                <p class="text-[13px] font-semibold truncate">${escapeHtml(i.name)}</p>
                <p class="text-[11px]" style="color: var(--muted);">剩 ${i.qty}${escapeHtml(i.unit)} / 警戒 ${i.minQty}${escapeHtml(i.unit)} · 建议补 ${suggest}${escapeHtml(i.unit)}</p>
              </div>
              <button type="button" data-action="inc-stock" data-id="${escapeHtml(i.id)}" class="btn-tap glass-chip px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0" style="color: var(--accent-deep);">+1 入库</button>
            </div>
          `;
        }).join('');
        return `
          <div class="variant-editor-card mt-2 space-y-1.5">
            ${rows}
            <div class="pt-1 flex justify-end">
              <button type="button" data-action="ai-copy-restock" data-ids="${escapeHtml(items.map(i => i.id).join(','))}" class="btn-tap glass-chip px-2.5 py-1 rounded-full text-[11px] font-semibold" style="color: var(--accent-deep);">复制补货清单</button>
            </div>
          </div>
        `;
      }

      if (card.type === 'expiryDraft') {
        if (card.done) {
          return `<div class="variant-editor-card mt-2 text-[12.5px] font-semibold num-ok">✓ 已写入效期记录：${escapeHtml(card.name)}（${escapeHtml(card.displayExpiry)}）</div>`;
        }
        return `
          <div class="variant-editor-card mt-2 space-y-2">
            <div class="text-[12.5px] space-y-1">
              <p class="font-bold">${escapeHtml(card.name)}</p>
              <p style="color: var(--muted);">保存方式：${escapeHtml(card.storage)} · 到期：${escapeHtml(card.displayExpiry)}</p>
            </div>
            <div class="flex gap-2">
              <button type="button" data-action="ai-confirm-expiry-draft" data-msg="${msgIdx}" data-card="${cardIdx}" class="btn-tap glass-pill-btn flex-1 py-1.5 rounded-full text-[12px] font-bold text-white">确认记录</button>
              <button type="button" data-action="ai-dismiss-card" data-msg="${msgIdx}" data-card="${cardIdx}" class="btn-tap glass-chip px-3 py-1.5 rounded-full text-[12px] font-semibold" style="color: var(--muted);">取消</button>
            </div>
          </div>
        `;
      }

      if (card.type === 'stockDraft') {
        if (card.done) {
          return `<div class="variant-editor-card mt-2 text-[12.5px] font-semibold num-ok">✓ 已更新库存：${escapeHtml(card.name)}（${card.nextQty}${escapeHtml(card.unit)}）</div>`;
        }
        return `
          <div class="variant-editor-card mt-2 space-y-2">
            <div class="text-[12.5px] space-y-1">
              <p class="font-bold">${escapeHtml(card.name)} · ${escapeHtml(card.opLabel)}</p>
              <p style="color: var(--muted);">当前 ${card.prevQty}${escapeHtml(card.unit)} → 更新后 <span class="font-bold" style="color: var(--ink);">${card.nextQty}${escapeHtml(card.unit)}</span></p>
            </div>
            <div class="flex gap-2">
              <button type="button" data-action="ai-confirm-stock-draft" data-msg="${msgIdx}" data-card="${cardIdx}" class="btn-tap glass-pill-btn flex-1 py-1.5 rounded-full text-[12px] font-bold text-white">确认更新</button>
              <button type="button" data-action="ai-dismiss-card" data-msg="${msgIdx}" data-card="${cardIdx}" class="btn-tap glass-chip px-3 py-1.5 rounded-full text-[12px] font-semibold" style="color: var(--muted);">取消</button>
            </div>
          </div>
        `;
      }

      if (card.type === 'recipeDraft') {
        const variants = Array.isArray(card.variants) && card.variants.length > 0
          ? card.variants
          : [{ size: '中杯', ingredients: '', steps: '' }];
        const activeSize = card.activeSize || variants[0].size;
        const activeVar = variants.find(v => v.size === activeSize) || variants[0];
        if (card.done) {
          return `<div class="variant-editor-card mt-2 text-[12.5px] font-semibold num-ok">✓ 已添加到配方库：${escapeHtml(card.name)}（${escapeHtml(card.category)}）</div>`;
        }
        const sizePills = variants.map(v => `
          <button type="button" data-action="ai-draft-switch-size" data-msg="${msgIdx}" data-card="${cardIdx}" data-size="${escapeHtml(v.size)}" class="cup-size-pill ${v.size === activeVar.size ? 'is-active' : ''}">${escapeHtml(v.size)}</button>
        `).join('');
        return `
          <div class="variant-editor-card mt-2 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0">
                <p class="text-[14px] font-bold truncate">${escapeHtml(card.name)}</p>
                <p class="text-[11px]" style="color: var(--muted);">${escapeHtml(card.category)} · ${variants.length} 种规格</p>
              </div>
              <span class="glass-chip px-2 py-0.5 rounded-full text-[10.5px] font-semibold" style="color: var(--accent-deep);">待确认</span>
            </div>
            <div class="flex flex-wrap gap-1.5">${sizePills}</div>
            <div class="rounded-xl p-2.5 text-[12.5px] whitespace-pre-line leading-relaxed" style="background: rgba(120,120,128,0.10);">${escapeHtml(activeVar.ingredients || '暂未识别到原料配比')}</div>
            ${activeVar.steps ? `<div class="text-[12.5px] whitespace-pre-line leading-relaxed px-0.5">${escapeHtml(activeVar.steps)}</div>` : ''}
            <div class="flex gap-2 pt-0.5">
              <button type="button" data-action="ai-confirm-recipe-draft" data-msg="${msgIdx}" data-card="${cardIdx}" class="btn-tap glass-pill-btn flex-1 py-1.5 rounded-full text-[12px] font-bold text-white">确认添加配方</button>
              <button type="button" data-action="ai-dismiss-card" data-msg="${msgIdx}" data-card="${cardIdx}" class="btn-tap glass-chip px-3 py-1.5 rounded-full text-[12px] font-semibold" style="color: var(--muted);">取消</button>
            </div>
          </div>
        `;
      }

      return '';
    }

    function renderAi() {
      const container = document.getElementById('view-ai');
      if (!container) return;

      const aiCfg = getAiSettings();
      const cloudReady = aiCfg.enabled && Boolean(aiCfg.apiKey);
      const quickList = getDynamicAiQuickPrompts();
      const quickHtml = quickList.map(item => {
        const toneStyle = item.tone === 'danger'
          ? 'style="color:#C81E1E;"'
          : (item.tone === 'warn' ? 'style="color:#D97706;"' : '');
        return `<button type="button" data-action="ai-quick" data-q="${escapeHtml(item.q)}" class="filter-pill btn-tap" ${toneStyle}>${escapeHtml(item.label)}</button>`;
      }).join('');

      const warnMins = getWarnMinutes();
      let alertCount = 0;
      state.batches.forEach(b => {
        const info = getExpiryInfo(b, warnMins);
        if (info.status === 'expired' || info.status === 'soon') alertCount += 1;
      });
      const lowCount = state.inventory.filter(i => Number(i.qty) <= Number(i.minQty)).length;
      const favCount = state.recipes.filter(r => Boolean(r.favorite)).length;

      if (aiMessages.length === 0) {
        container.innerHTML = `
          <div class="card glass p-5 space-y-4">
            <div class="flex items-center justify-between gap-3 relative z-10">
              <div class="flex items-center gap-3 min-w-0">
                <div class="glass-icon-badge w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0">
                  <i data-lucide="sparkles" class="w-5 h-5"></i>
                </div>
                <div class="min-w-0">
                  <h2 class="text-[16px] font-bold">Tea Space 门店助手</h2>
                  <p class="text-[11.5px] mt-0.5" style="color: var(--muted);">${cloudReady ? '混合模式：本地秒回 + 云端大模型' : '离线模式：本地秒回 + 快捷录入'}</p>
                </div>
              </div>
              <button type="button" data-action="open-ai-settings" class="btn-tap glass-chip px-2.5 py-1.5 rounded-full text-[11.5px] font-semibold shrink-0" style="color: var(--accent-deep);">设置</button>
            </div>

            <div class="grid grid-cols-3 gap-2 relative z-10">
              <button type="button" data-action="ai-quick" data-q="今天哪些快过期？" class="btn-tap rounded-2xl p-2.5 text-center" style="background: rgba(120,120,128,0.12);">
                <p class="text-[18px] font-bold ${alertCount > 0 ? 'num-danger' : ''}">${alertCount}</p>
                <p class="text-[11px]" style="color: var(--muted);">临期/过期</p>
              </button>
              <button type="button" data-action="ai-quick" data-q="哪些原料需要补货？" class="btn-tap rounded-2xl p-2.5 text-center" style="background: rgba(120,120,128,0.12);">
                <p class="text-[18px] font-bold ${lowCount > 0 ? 'num-warning' : ''}">${lowCount}</p>
                <p class="text-[11px]" style="color: var(--muted);">需补货</p>
              </button>
              <button type="button" data-action="ai-quick" data-q="我收藏了哪些配方？" class="btn-tap rounded-2xl p-2.5 text-center" style="background: rgba(120,120,128,0.12);">
                <p class="text-[18px] font-bold">${favCount}</p>
                <p class="text-[11px]" style="color: var(--muted);">收藏配方</p>
              </button>
            </div>

            <div class="space-y-2 relative z-10">
              <p class="text-[11.5px] font-semibold" style="color: var(--muted);">快捷查询</p>
              <div class="ai-quick-row">${quickHtml}</div>
            </div>

            <div class="space-y-1.5 relative z-10 pt-1">
              <p class="text-[11.5px] font-semibold" style="color: var(--muted);">试试这样说（直接录入/调整）</p>
              <div class="flex flex-col gap-1.5">
                <button type="button" data-action="ai-quick" data-q="开封一盒鲜牛奶，明天过期" class="btn-tap text-left px-3 py-2 rounded-xl text-[12.5px]" style="background: rgba(120,120,128,0.10);">“开封一盒鲜牛奶，明天过期”</button>
                <button type="button" data-action="ai-quick" data-q="黑糖珍珠少了 2 袋" class="btn-tap text-left px-3 py-2 rounded-xl text-[12.5px]" style="background: rgba(120,120,128,0.10);">“黑糖珍珠少了 2 袋”</button>
                <button type="button" data-action="ai-quick" data-q="看看缺货和今天临期的" class="btn-tap text-left px-3 py-2 rounded-xl text-[12.5px]" style="background: rgba(120,120,128,0.10);">“看看缺货和今天临期的”</button>
              </div>
            </div>
          </div>
        `;
        return;
      }

      const msgsHtml = aiMessages.map((m, mIdx) => {
        if (m.role === 'user') {
          return `
            <div class="ai-msg-row is-user">
              <div class="ai-msg-bubble is-user">${escapeHtml(m.text)}</div>
            </div>
          `;
        }
        const cardsHtml = Array.isArray(m.cards)
          ? m.cards.map((c, cIdx) => renderAiCardHtml(c, mIdx, cIdx)).join('')
          : '';
        return `
          <div class="ai-msg-row is-ai">
            <div class="ai-msg-bubble is-ai" style="max-width: 92%;">
              <div class="whitespace-pre-line">${escapeHtml(m.text)}</div>
              ${cardsHtml}
              ${!m.pending ? `
                <div class="flex items-center justify-between gap-2 mt-2 pt-1.5 border-t" style="border-color: var(--divider);">
                  <span class="text-[10.5px]" style="color: var(--muted);">${m.source === 'cloud' ? '云端模型' : '本地离线'}</span>
                  <button type="button" data-action="ai-copy-msg" data-msg="${mIdx}" class="btn-tap text-[11px] font-semibold" style="color: var(--accent-deep);">复制</button>
                </div>
              ` : ''}
            </div>
          </div>
        `;
      }).join('');

      container.innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div class="ai-quick-row flex-1 min-w-0">${quickHtml}</div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" data-action="open-ai-settings" aria-label="AI 设置" class="btn-tap glass-chip w-8 h-8 rounded-full inline-flex items-center justify-center" style="color: var(--muted);">
              <i data-lucide="settings-2" class="w-3.5 h-3.5"></i>
            </button>
            <button type="button" data-action="clear-ai" class="btn-tap glass-chip inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[12px] font-semibold shrink-0" style="color: var(--muted);">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> 清空
            </button>
          </div>
        </div>
        ${msgsHtml}
      `;
    }
