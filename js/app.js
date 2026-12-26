/**
 * app.js — 视图调度、全局事件委托与启动初始化
 */

    let __searchDebounceTimer = null;
    function cancelPendingSearchRender() {
      if (__searchDebounceTimer !== null) {
        clearTimeout(__searchDebounceTimer);
        __searchDebounceTimer = null;
      }
    }

    function refreshIcons() {
      if (!window.lucide || typeof window.lucide.createIcons !== 'function') return;
      if (document.querySelector('i[data-lucide]')) {
        window.lucide.createIcons();
      }
    }

    function commitAiRecipeDraft(card, chosenCategory) {
      if (!card || card.done) return;
      const variants = Array.isArray(card.variants) && card.variants.length > 0
        ? card.variants.map(v => ({
            size: String(v.size || '中杯').trim() || '中杯',
            ingredients: String(v.ingredients || '').trim(),
            steps: String(v.steps || '').trim()
          }))
        : [{ size: '中杯', ingredients: '', steps: '' }];
      const first = variants[0];
      const id = createId('r');
      const cats = getRecipeCategories();
      const finalCat = String(chosenCategory || card.category || '').trim() || cats[0] || '奶茶系列';
      if (!cats.includes(finalCat)) {
        state.settings.recipeCategories = [...cats, finalCat];
      }
      card.category = finalCat;
      card.categoryNeedsPick = false;
      state.recipes.unshift({
        id,
        name: card.name || '未命名配方',
        category: finalCat,
        favorite: false,
        size: first.size,
        ingredients: first.ingredients,
        steps: first.steps,
        variants
      });
      selectedSizes[id] = first.size;
      expandedRecipeId = id;
      card.done = true;
      saveState();
      saveAiMessages();
      render();
      showToast(`已添加配方「${card.name}」到「${finalCat}」`);
    }

    function openAiRecipeCategoryPickerModal(mIdx, cIdx) {
      const card = aiMessages[mIdx] && aiMessages[mIdx].cards && aiMessages[mIdx].cards[cIdx];
      if (!card || card.done) return;
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      if (!title || !form) return;
      const cats = getRecipeCategories();
      const defaultCat = cats[0] || '';
      form.dataset.mode = 'ai-pick-recipe-category';
      form.dataset.msg = String(mIdx);
      form.dataset.card = String(cIdx);
      delete form.dataset.editId;
      title.textContent = '选择配方分类';
      const chipsHtml = cats.map(c => `
        <button type="button" data-action="ai-pick-cat-chip" data-cat="${escapeHtml(c)}" class="cup-size-pill btn-tap ${c === defaultCat ? 'is-active' : ''}">${escapeHtml(c)}</button>
      `).join('');
      form.innerHTML = `
        <p class="text-[13px] leading-relaxed" style="color: var(--muted);">未能从文本中确认「<strong style="color: var(--ink);">${escapeHtml(card.name || '未命名配方')}</strong>」所属分类，请点选现有分类或输入新分类：</p>
        <input id="ai-pick-cat-hidden" type="hidden" name="category" value="${escapeHtml(defaultCat)}" />
        <div class="flex flex-wrap gap-2">${chipsHtml}</div>
        <div>
          <label class="field-label">或输入自定义新分类（选填）</label>
          <input id="ai-pick-cat-custom" name="customCategory" type="text" placeholder="例如：黑芝麻系列 / 鲜作糖水" class="glass-input w-full" />
        </div>
        <button type="submit" class="btn-tap glass-pill-btn w-full py-3 rounded-full text-[14px] font-bold text-white">确认并添加配方</button>
      `;
      showModal();
      refreshIcons();
    }

    function render() {
      applyTheme();
      document.getElementById('search-filter-area').classList.toggle('hidden', activeTab === 'profile' || activeTab === 'ai');
      document.getElementById('view-recipes').classList.toggle('hidden', activeTab !== 'recipes');
      document.getElementById('view-inventory').classList.toggle('hidden', activeTab !== 'inventory');
      document.getElementById('view-expiry').classList.toggle('hidden', activeTab !== 'expiry');
      document.getElementById('view-kb').classList.toggle('hidden', activeTab !== 'kb');
      document.getElementById('view-ai').classList.toggle('hidden', activeTab !== 'ai');
      document.getElementById('view-profile').classList.toggle('hidden', activeTab !== 'profile');

      if (activeTab !== 'profile' && activeTab !== 'ai') {
        renderFilterBar();
      }
      switch (activeTab) {
        case 'recipes':
          renderRecipes();
          break;
        case 'inventory':
          renderInventory();
          break;
        case 'expiry':
          renderExpiry();
          break;
        case 'kb':
          renderKb();
          break;
        case 'ai':
          renderAi();
          break;
        case 'profile':
          renderProfile();
          break;
        default:
          renderRecipes();
          break;
      }
      updateBadgesAndHeader();
      refreshIcons();
    }


    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        cancelPendingSearchRender();
        activeTab = btn.dataset.tab;
        lastMainTab = activeTab;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    const __kbEntryBtn = document.getElementById('kb-entry-btn');
    if (__kbEntryBtn) {
      __kbEntryBtn.addEventListener('click', () => {
        cancelPendingSearchRender();
        lastMainTab = activeTab !== 'ai' && activeTab !== 'kb' ? activeTab : lastMainTab;
        activeTab = 'kb';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    const __aiFabBtn = document.getElementById('ai-fab-btn');
    if (__aiFabBtn) {
      __aiFabBtn.addEventListener('click', enterAiMode);
    }

    const __aiBackBtn = document.getElementById('ai-back-btn');
    if (__aiBackBtn) {
      __aiBackBtn.addEventListener('click', exitAiMode);
    }

    const __aiAttachBtn = document.getElementById('ai-attach-btn');
    const __aiFileInput = document.getElementById('ai-file-input');
    if (__aiAttachBtn && __aiFileInput) {
      __aiAttachBtn.addEventListener('click', () => __aiFileInput.click());
      __aiFileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        if (file.size > 8 * 1024 * 1024) {
          showToast('附件过大（请控制在 8MB 以内）');
          e.target.value = '';
          return;
        }
        const isImage = file.type.startsWith('image/');
        const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
        const reader = new FileReader();
        if (isImage) {
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const maxEdge = 1280;
              let w = img.naturalWidth || img.width;
              let h = img.naturalHeight || img.height;
              if (Math.max(w, h) > maxEdge) {
                const s = maxEdge / Math.max(w, h);
                w = Math.round(w * s);
                h = Math.round(h * s);
              }
              const canvas = document.createElement('canvas');
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0, w, h);
              const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
              pendingAiAttachment = {
                name: file.name,
                mimeType: 'image/jpeg',
                isImage: true,
                dataUrl,
                base64: dataUrl.split(',')[1] || ''
              };
              renderAiAttachmentBar();
            };
            img.onerror = () => showToast('图片读取失败');
            img.src = String(reader.result || '');
          };
          reader.readAsDataURL(file);
        } else if (isPdf) {
          reader.onload = () => {
            const dataUrl = String(reader.result || '');
            pendingAiAttachment = {
              name: file.name,
              mimeType: 'application/pdf',
              isImage: false,
              dataUrl,
              base64: dataUrl.split(',')[1] || ''
            };
            renderAiAttachmentBar();
          };
          reader.readAsDataURL(file);
        } else {
          reader.onload = () => {
            pendingAiAttachment = {
              name: file.name,
              mimeType: file.type || 'text/plain',
              isImage: false,
              textContent: String(reader.result || '').slice(0, 12000)
            };
            renderAiAttachmentBar();
          };
          reader.readAsText(file);
        }
        e.target.value = '';
      });
    }

    function resizeAiBottomInput(el) {
      if (!el) return;
      el.style.height = 'auto';
      const next = Math.min(el.scrollHeight || 0, 120);
      el.style.height = next > 0 ? `${next}px` : '';
    }

    const __aiBottomInput = document.getElementById('ai-bottom-input');
    if (__aiBottomInput) {
      __aiBottomInput.addEventListener('input', () => resizeAiBottomInput(__aiBottomInput));
      __aiBottomInput.addEventListener('keydown', (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          const text = String(__aiBottomInput.value || '').trim();
          if (!text && !pendingAiAttachment) return;
          __aiBottomInput.value = '';
          resizeAiBottomInput(__aiBottomInput);
          sendAiMessage(text);
        }
      });
    }

    const __aiBottomForm = document.getElementById('ai-bottom-form');
    if (__aiBottomForm) {
      __aiBottomForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('ai-bottom-input');
        const text = input ? String(input.value || '').trim() : '';
        if (!text && !pendingAiAttachment) return;
        if (input) {
          input.value = '';
          resizeAiBottomInput(input);
        }
        sendAiMessage(text);
      });
    }

    document.getElementById('add-btn').addEventListener('click', openModal);
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('modal').addEventListener('click', (e) => {
      if (e.target.id === 'modal') closeModal();
    });
    const __confirmModalEl = document.getElementById('confirm-modal');
    const __confirmCancelBtn = document.getElementById('confirm-cancel-btn');
    const __confirmOkBtn = document.getElementById('confirm-ok-btn');
    if (__confirmCancelBtn) {
      __confirmCancelBtn.addEventListener('click', closeConfirmDialog);
    }
    if (__confirmOkBtn) {
      __confirmOkBtn.addEventListener('click', () => {
        const fn = __confirmCallback;
        closeConfirmDialog();
        if (typeof fn === 'function') fn();
      });
    }
    if (__confirmModalEl) {
      __confirmModalEl.addEventListener('click', (e) => {
        if (e.target.id === 'confirm-modal') closeConfirmDialog();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (__confirmModalEl && !__confirmModalEl.classList.contains('hidden')) {
          closeConfirmDialog();
        } else {
          closeModal();
        }
      }
    });


    document.querySelector('main').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'switch-cup-size') {
        const size = btn.dataset.size;
        if (id && size) {
          selectedSizes[id] = size;
          expandedRecipeId = id;
          render();
        }
      } else if (action === 'toggle-favorite') {
        const target = state.recipes.find(r => r.id === id);
        if (target) {
          target.favorite = !Boolean(target.favorite);
          saveState();
          render();
          showToast(target.favorite ? `已收藏「${target.name}」` : `已取消收藏「${target.name}」`);
        }
      } else if (action === 'switch-prep-size') {
        const size = btn.dataset.size;
        if (id && size) {
          selectedPrepSizes[id] = size;
          expandedKbId = id;
          render();
        }
      } else if (action === 'toggle-kb') {
        expandedKbId = expandedKbId === id ? null : id;
        render();
      } else if (action === 'kb-history') {
        openKbHistoryModal(id);
      } else if (action === 'edit-kb') {
        openEditKbModal(id);
      } else if (action === 'delete-kb') {
        const target = getSopDocs().find(d => d.id === id);
        openConfirmDialog({
          title: '删除备料',
          message: target ? `确定删除「${target.title}」吗？删除后无法恢复。` : '确定删除这条备料吗？',
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            state.sopDocs = getSopDocs().filter(d => d.id !== id);
            delete selectedPrepSizes[id];
            if (expandedKbId === id) expandedKbId = null;
            saveState();
            render();
            showToast('已删除备料');
          }
        });
      } else if (action === 'open-kb') {
        cancelPendingSearchRender();
        lastMainTab = activeTab !== 'ai' && activeTab !== 'kb' ? activeTab : lastMainTab;
        activeTab = 'kb';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (action === 'clear-ai') {
        aiMessages = [];
        aiLastRecipeId = null;
        saveAiMessages();
        render();
        showToast('已清空对话记录');
      } else if (action === 'open-ai-settings') {
        openAiSettingsModal();
      } else if (action === 'ai-set-reply-mode') {
        const nextMode = btn.dataset.mode === 'local' || btn.dataset.mode === 'cloud' ? btn.dataset.mode : 'auto';
        const curCfg = getAiSettings();
        const cloudReady = curCfg.enabled && Boolean(curCfg.apiKey);
        if (nextMode === 'cloud' && !cloudReady) {
          showToast('请先开启云端大模型并填写 API Key');
          openAiSettingsModal();
          return;
        }
        state.settings.ai = sanitizeAiSettings({ ...curCfg, replyMode: nextMode });
        saveState();
        render();
        const label = nextMode === 'local' ? '仅本地离线' : (nextMode === 'cloud' ? '云端模型' : '自动模式');
        showToast(`AI 回复模式：${label}`);
      } else if (action === 'ai-copy-msg') {
        const idx = Number(btn.dataset.msg);
        const msg = aiMessages[idx];
        if (msg && msg.text) {
          copyTextToClipboard(msg.text).then(() => showToast('已复制回答'));
        }
      } else if (action === 'ai-copy-restock') {
        const ids = String(btn.dataset.ids || '').split(',').filter(Boolean);
        const items = ids.map(i => state.inventory.find(x => x.id === i)).filter(Boolean);
        if (items.length > 0) {
          const text = '补货清单：\n' + items.map(i => {
            const suggest = Math.max(1, Number(i.minQty) * 2 - Number(i.qty));
            return `• ${i.name}：剩 ${i.qty}${i.unit}，建议补 ${suggest}${i.unit}`;
          }).join('\n');
          copyTextToClipboard(text).then(() => showToast('已复制补货清单'));
        }
      } else if (action === 'ai-card-switch-size') {
        const mIdx = Number(btn.dataset.msg);
        const cIdx = Number(btn.dataset.card);
        const size = btn.dataset.size;
        const rId = btn.dataset.id;
        if (rId && size) selectedSizes[rId] = size;
        if (aiMessages[mIdx] && aiMessages[mIdx].cards && aiMessages[mIdx].cards[cIdx]) {
          aiMessages[mIdx].cards[cIdx].size = size;
          saveAiMessages();
          render();
        }
      } else if (action === 'ai-confirm-expiry-draft') {
        const mIdx = Number(btn.dataset.msg);
        const cIdx = Number(btn.dataset.card);
        const card = aiMessages[mIdx] && aiMessages[mIdx].cards && aiMessages[mIdx].cards[cIdx];
        if (card && !card.done) {
          state.batches.unshift({
            id: createId('b'),
            name: card.name,
            storage: card.storage || '冷藏',
            expiryDate: card.expiryDate,
            expiryMode: card.expiryMode,
            shelfLifeValue: card.shelfLifeValue,
            shelfLifeUnit: card.shelfLifeUnit,
            note: card.note || 'AI 快捷录入'
          });
          card.done = true;
          saveState();
          saveAiMessages();
          render();
          showToast(`已记录效期「${card.name}」`);
        }
      } else if (action === 'ai-confirm-stock-draft') {
        const mIdx = Number(btn.dataset.msg);
        const cIdx = Number(btn.dataset.card);
        const card = aiMessages[mIdx] && aiMessages[mIdx].cards && aiMessages[mIdx].cards[cIdx];
        if (card && !card.done) {
          const item = state.inventory.find(i => i.id === card.itemId);
          if (item) {
            item.qty = card.nextQty;
            card.done = true;
            saveState();
            saveAiMessages();
            render();
            showToast(`已更新「${item.name}」为 ${item.qty}${item.unit}`);
          } else {
            showToast('未找到该原料，可能已被删除');
          }
        }
      } else if (action === 'ai-draft-switch-size') {
        const mIdx = Number(btn.dataset.msg);
        const cIdx = Number(btn.dataset.card);
        const size = btn.dataset.size;
        if (aiMessages[mIdx] && aiMessages[mIdx].cards && aiMessages[mIdx].cards[cIdx]) {
          aiMessages[mIdx].cards[cIdx].activeSize = size;
          saveAiMessages();
          render();
        }
      } else if (action === 'ai-confirm-recipe-draft') {
        const mIdx = Number(btn.dataset.msg);
        const cIdx = Number(btn.dataset.card);
        const card = aiMessages[mIdx] && aiMessages[mIdx].cards && aiMessages[mIdx].cards[cIdx];
        if (card && !card.done) {
          if (card.categoryNeedsPick || !String(card.category || '').trim()) {
            openAiRecipeCategoryPickerModal(mIdx, cIdx);
            return;
          }
          commitAiRecipeDraft(card, card.category);
        }
      } else if (action === 'ai-dismiss-card') {
        const mIdx = Number(btn.dataset.msg);
        const cIdx = Number(btn.dataset.card);
        if (aiMessages[mIdx] && aiMessages[mIdx].cards) {
          aiMessages[mIdx].cards.splice(cIdx, 1);
          saveAiMessages();
          render();
        }
      } else if (action === 'open-ai') {
        enterAiMode();
      } else if (action === 'ai-open-recipe') {
        const recipe = state.recipes.find(r => r.id === id);
        if (recipe) {
          const chosenSize = getActiveVariant(recipe).size;
          aiLastRecipeId = recipe.id;
          aiMessages.push({ role: 'user', text: `${recipe.name}怎么做？` });
          aiMessages.push({
            role: 'ai',
            text: `找到配方【${recipe.name}】· ${recipe.category}（你可以继续问“大杯呢？”切换规格）：`,
            cards: [{ type: 'recipe', recipeId: recipe.id, size: chosenSize }],
            source: 'local'
          });
          saveAiMessages();
          render();
          setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 40);
        }
      } else if (action === 'ai-quick') {
        const promptText = btn.dataset.q || '';
        if (promptText) {
          sendAiMessage(promptText);
        }
      } else if (action === 'ai-insert-template') {
        const tpl = '品名：\n分类：\n规格：中杯\n原料配比：\n\n制作步骤：';
        const input = document.getElementById('ai-bottom-input');
        if (input) {
          input.value = tpl;
          resizeAiBottomInput(input);
          input.focus();
          try {
            input.setSelectionRange(3, 3);
          } catch (err) {}
          showToast('已填入导入模板，补全后发送即可');
        }
      } else if (action === 'toggle-recipe') {
        expandedRecipeId = expandedRecipeId === id ? null : id;
        render();
      } else if (action === 'recipe-history') {
        openRecipeHistoryModal(id);
      } else if (action === 'edit-recipe') {
        openEditRecipeModal(id);
      } else if (action === 'delete-recipe') {
        const target = state.recipes.find(r => r.id === id);
        openConfirmDialog({
          title: '删除配方',
          message: target
            ? `确定删除配方「${target.name}」吗？删除后无法恢复。`
            : '确定删除这款配方吗？删除后无法恢复。',
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            state.recipes = state.recipes.filter(r => r.id !== id);
            delete selectedSizes[id];
            if (expandedRecipeId === id) expandedRecipeId = null;
            saveState();
            render();
            showToast('已删除配方');
          }
        });
      } else if (action === 'edit-inventory') {
        openEditInventoryModal(id);
      } else if (action === 'edit-expiry') {
        openEditExpiryModal(id);
      } else if (action === 'edit-stock-qty') {
        const item = state.inventory.find(i => i.id === id);
        if (!item) return;
        const input = document.createElement('input');
        input.type = 'number';
        input.min = '0';
        input.step = 'any';
        input.inputMode = 'decimal';
        input.value = String(item.qty);
        input.className = 'glass-input text-center font-bold rounded-xl';
        input.style.cssText = 'width: 64px; height: 34px; padding: 0 6px; font-size: 15px;';
        btn.replaceWith(input);
        input.focus();
        input.select();

        let done = false;
        const commit = (save) => {
          if (done) return;
          done = true;
          if (save) {
            const raw = String(input.value || '').trim();
            const parsed = Number(raw);
            if (raw !== '' && Number.isFinite(parsed) && parsed >= 0) {
              const nextQty = Math.round(parsed * 100) / 100;
              if (nextQty !== Number(item.qty)) {
                item.qty = nextQty;
                saveState();
                showToast(`已更新「${item.name}」为 ${nextQty} ${item.unit}`);
              }
            }
          }
          render();
        };
        input.addEventListener('blur', () => commit(true));
        input.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            commit(true);
          } else if (ev.key === 'Escape') {
            ev.preventDefault();
            commit(false);
          }
        });
      } else if (action === 'start-stocktake') {
        startInventoryStocktake();
      } else if (action === 'open-stocktake-history') {
        openStocktakeHistoryModal();
      } else if (action === 'stocktake-cancel') {
        if (__stocktakeState && getStocktakeStats().counted > 0) {
          openConfirmDialog({
            title: '退出盘点',
            message: '当前已录入的实盘数据尚未提交，确定直接退出吗？',
            confirmText: '确认退出',
            icon: 'alert-triangle',
            onConfirm: cancelInventoryStocktake
          });
        } else {
          cancelInventoryStocktake();
        }
      } else if (action === 'stocktake-category') {
        if (__stocktakeState && btn.dataset.cat) {
          __stocktakeState.selectedCategory = btn.dataset.cat;
          render();
        }
      } else if (action === 'stocktake-filter') {
        if (__stocktakeState && (btn.dataset.filter === 'all' || btn.dataset.filter === 'pending' || btn.dataset.filter === 'diff')) {
          __stocktakeState.filter = btn.dataset.filter;
          render();
        }
      } else if (action === 'stocktake-match-book') {
        if (__stocktakeState && id) {
          const bookVal = __stocktakeState.bookMap[id];
          if (bookVal !== undefined) {
            __stocktakeState.counts[id] = String(bookVal);
            const input = document.querySelector(`[data-stocktake-input="${CSS.escape(id)}"]`);
            if (input) input.value = String(bookVal);
            const badgeEl = document.querySelector(`[data-stocktake-badge="${CSS.escape(id)}"]`);
            if (badgeEl) {
              const info = formatStocktakeDiffBadge(String(bookVal), bookVal);
              badgeEl.className = `status-badge ${info.cls} text-[10.5px] px-2 py-0.5 font-semibold`;
              badgeEl.textContent = info.text;
            }
            updateStocktakeSummaryDOM();
          }
        }
      } else if (action === 'stocktake-copy-report') {
        const text = buildStocktakeReportText();
        if (text) {
          copyTextToClipboard(text).then(() => showToast('已复制盘点报告'));
        }
      } else if (action === 'stocktake-submit') {
        if (!__stocktakeState) return;
        const stats = getStocktakeStats();
        if (stats.counted === 0) {
          showToast('请至少核对 1 项原料后再提交');
          return;
        }
        const scopeLabel = getStocktakeScopeLabel();
        const msg = stats.diffCount > 0
          ? `范围「${scopeLabel}」已核对 ${stats.counted}/${stats.total} 项，将更新 ${stats.diffCount} 项有差异原料（盘盈 ${stats.gainCount} / 盘亏 ${stats.lossCount}）。`
          : `范围「${scopeLabel}」已核对 ${stats.counted}/${stats.total} 项，全部账实相符，无需调整库存。`;
        openConfirmDialog({
          title: '提交盘点结果',
          message: msg,
          confirmText: '确认提交',
          icon: 'clipboard-check',
          onConfirm: () => {
            if (!__stocktakeState) return;
            const finalStats = getStocktakeStats();
            const scopeLabel = getStocktakeScopeLabel();
            const diffs = [];
            getStocktakeScopedIds().forEach(itemId => {
              const raw = __stocktakeState.counts[itemId];
              if (raw === undefined || raw === null || String(raw).trim() === '') return;
              const num = Number(raw);
              if (!Number.isFinite(num) || num < 0) return;
              const item = state.inventory.find(i => i.id === itemId);
              if (item) {
                const book = roundStockQty(__stocktakeState.bookMap[itemId] ?? item.qty);
                const actual = roundStockQty(num);
                const diff = roundStockQty(actual - book);
                if (diff !== 0) {
                  diffs.push({
                    name: item.name,
                    category: item.category,
                    unit: item.unit,
                    bookQty: book,
                    actualQty: actual,
                    diffQty: diff
                  });
                }
                item.qty = actual;
              }
            });
            addStocktakeLog({
              id: createId('st'),
              savedAt: formatRevisionTime(),
              scopeLabel,
              total: finalStats.total,
              counted: finalStats.counted,
              diffCount: finalStats.diffCount,
              gainCount: finalStats.gainCount,
              lossCount: finalStats.lossCount,
              diffs
            });
            __stocktakeState = null;
            saveState();
            render();
            showToast(finalStats.diffCount > 0
              ? `盘点完成：核对 ${finalStats.counted} 项，更新 ${finalStats.diffCount} 项（已留档）`
              : `盘点完成：核对 ${finalStats.counted} 项，账实相符（已留档）`);
          }
        });
      } else if (action === 'dec-stock') {
        const item = state.inventory.find(i => i.id === id);
        if (item) {
          item.qty = Math.max(0, Number(item.qty) - 1);
          saveState();
          render();
        }
      } else if (action === 'inc-stock') {
        const item = state.inventory.find(i => i.id === id);
        if (item) {
          item.qty = Number(item.qty) + 1;
          saveState();
          render();
        }
      } else if (action === 'edit-account') {
        openAccountModal('edit');
      } else if (action === 'open-login') {
        openAccountModal('login');
      } else if (action === 'logout') {
        openConfirmDialog({
          title: '退出登录',
          message: '确定退出当前门店账号吗？本机保存的配方、仓库与效期数据不会被删除。',
          confirmText: '确认退出',
          icon: 'log-out',
          onConfirm: () => {
            state.account.loggedIn = false;
            saveState();
            render();
            showToast('已退出登录');
          }
        });
      } else if (action === 'pick-bg-image') {
        const input = document.getElementById('bg-image-file-input');
        if (input) input.click();
      } else if (action === 'clear-bg-image') {
        openConfirmDialog({
          title: '恢复默认背景',
          message: '确定移除当前自定义背景图并恢复默认柔光背景吗？',
          confirmText: '确认恢复',
          icon: 'image-off',
          onConfirm: () => {
            window.__customBgMutationSeq = (window.__customBgMutationSeq || 0) + 1;
            state.settings.customBg = '';
            state.settings.customBgCleared = true;
            saveState();
            saveCustomBg('');
            render();
            showToast('已恢复默认柔光背景');
          }
        });
      } else if (action === 'open-inventory-settings') {
        openInventorySettingsModal();
      } else if (action === 'open-recipe-settings') {
        openRecipeSettingsModal();
      } else if (action === 'open-prep-settings') {
        openPrepSettingsModal();
      } else if (action === 'export-data') {
        exportBackupJson();
      } else if (action === 'import-merge-data') {
        const input = document.getElementById('import-file-input');
        input.dataset.mode = 'merge';
        input.click();
      } else if (action === 'import-data') {
        const input = document.getElementById('import-file-input');
        input.dataset.mode = 'replace';
        input.click();
      } else if (action === 'confirm-reset') {
        openResetConfirmModal();
      } else if (action === 'check-update') {
        openCheckUpdateModal();
      } else if (action === 'open-printer-settings') {
        openPrinterSettingsModal();
      } else if (action === 'print-expiry') {
        const target = state.batches.find(b => b.id === id);
        if (!target) return;
        openLabelPrintModal(target);
      } else if (action === 'remove-batch') {
        const target = state.batches.find(b => b.id === id);
        openConfirmDialog({
          title: '移除效期批次',
          message: target
            ? `确认「${target.name}」已消耗或废弃并移除记录吗？`
            : '确认该批次已消耗或废弃并移除记录吗？',
          confirmText: '确认移除',
          icon: 'check-circle-2',
          onConfirm: () => {
            state.batches = state.batches.filter(b => b.id !== id);
            saveState();
            render();
            showToast('已移除该批次');
          }
        });
      }
    });

    document.querySelector('main').addEventListener('input', (e) => {
      const inp = e.target && e.target.closest ? e.target.closest('[data-stocktake-input]') : null;
      if (!inp || !__stocktakeState) return;
      const itemId = inp.dataset.stocktakeInput;
      if (!itemId) return;
      __stocktakeState.counts[itemId] = inp.value;
      const badgeEl = document.querySelector(`[data-stocktake-badge="${CSS.escape(itemId)}"]`);
      if (badgeEl) {
        const info = formatStocktakeDiffBadge(inp.value, __stocktakeState.bookMap[itemId]);
        badgeEl.className = `status-badge ${info.cls} text-[10.5px] px-2 py-0.5 font-semibold`;
        badgeEl.textContent = info.text;
      }
      updateStocktakeSummaryDOM();
    });

    document.getElementById('search-input').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      cancelPendingSearchRender();
      __searchDebounceTimer = setTimeout(() => {
        __searchDebounceTimer = null;
        render();
      }, 150);
    });

    document.getElementById('search-clear').addEventListener('click', () => {
      cancelPendingSearchRender();
      searchQuery = '';
      const input = document.getElementById('search-input');
      input.value = '';
      input.focus();
      render();
    });

    document.getElementById('filter-bar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      filters[activeTab] = btn.dataset.filter;
      render();
    });

    document.getElementById('import-file-input').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const mode = e.target.dataset.mode === 'merge' ? 'merge' : 'replace';
      if (file.size > 2 * 1024 * 1024) {
        showToast('备份文件过大（超过 2MB）');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          if (mode === 'merge') {
            const merged = mergeImportState(state, parsed);
            if (!merged) {
              showToast('文件格式不对，请选择有效的备份文件');
              return;
            }
            const { state: nextState, added } = merged;
            openConfirmDialog({
              title: '增量合并数据',
              message: `将保留现有数据并新增：配方 ${added.recipes} 款、原料 ${added.inventory} 项、效期 ${added.batches} 条、备料 ${added.sopDocs} 项。`,
              confirmText: '确认合并',
              icon: 'file-plus-2',
              onConfirm: () => {
                const prevState = state;
                state = nextState;
                if (!saveState()) {
                  state = prevState;
                  return;
                }
                render();
                showToast(`已合并新增 ${added.recipes} 配方 / ${added.inventory} 原料`);
              }
            });
          } else {
            const clean = sanitizeState(parsed);
            if (!clean) {
              showToast('文件格式不对，请选择有效的备份文件');
              return;
            }
            openConfirmDialog({
              title: '覆盖当前数据',
              message: `将用备份文件恢复 ${clean.recipes.length} 款配方、${clean.inventory.length} 项原料和 ${clean.batches.length} 条效期记录，当前未导出的改动会被覆盖。`,
              confirmText: '确认恢复',
              icon: 'upload',
              onConfirm: () => {
                const prevState = state;
                const prevSizes = selectedSizes;
                const prevBg = sanitizeAvatarUrl(state.settings && state.settings.customBg);
                const prevBgCleared = Boolean(state.settings && state.settings.customBgCleared);
                state = clean;
                selectedSizes = {};
                if (clean.settings.customBg) {
                  state.settings.customBgCleared = false;
                } else {
                  state.settings.customBg = prevBg;
                  state.settings.customBgCleared = prevBgCleared;
                }
                if (!saveState()) {
                  state = prevState;
                  selectedSizes = prevSizes;
                  return;
                }
                if (clean.settings.customBg) {
                  window.__customBgMutationSeq = (window.__customBgMutationSeq || 0) + 1;
                  saveCustomBg(clean.settings.customBg);
                }
                render();
                showToast('备份数据已恢复');
              }
            });
          }
        } catch (err) {
          showToast('读取失败，请检查 JSON 文件');
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file);
    });

    const __bgFileInput = document.getElementById('bg-image-file-input');
    if (__bgFileInput) {
      __bgFileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
          showToast('请选择图片文件');
          e.target.value = '';
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const maxEdge = 960;
            let width = img.naturalWidth || img.width;
            let height = img.naturalHeight || img.height;
            if (!width || !height) {
              showToast('图片尺寸异常，请换一张');
              return;
            }
            if (Math.max(width, height) > maxEdge) {
              const scale = maxEdge / Math.max(width, height);
              width = Math.round(width * scale);
              height = Math.round(height * scale);
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              showToast('浏览器不支持图片处理');
              return;
            }
            ctx.drawImage(img, 0, 0, width, height);
            const dataUrl = sanitizeAvatarUrl(canvas.toDataURL('image/jpeg', 0.72));
            if (!dataUrl) {
              showToast('图片处理失败，请换一张');
              return;
            }
            window.__customBgMutationSeq = (window.__customBgMutationSeq || 0) + 1;
            state.settings.customBg = dataUrl;
            state.settings.customBgCleared = false;
            saveState();
            render();
            saveCustomBg(dataUrl).then((res) => {
              if (res && res.ok) {
                showToast('自定义背景图已保存并应用');
              } else {
                showToast('背景图仅当前页生效，浏览器存储受限刷新后可能丢失');
              }
            });
          };
          img.onerror = () => {
            showToast('图片读取失败，请换一张');
          };
          img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
        e.target.value = '';
      });
    }

    render();
    if (typeof initOtaUpdater === 'function') {
      initOtaUpdater();
    }
    const __bgInitSeq = window.__customBgMutationSeq || 0;
    if (!state.settings || !state.settings.customBgCleared) {
      const bgPromise = (typeof __earlyBgPromise !== 'undefined' && __earlyBgPromise)
        ? __earlyBgPromise
        : readCustomBgFromIDB();
      bgPromise.then((idbBg) => {
        if ((window.__customBgMutationSeq || 0) !== __bgInitSeq) return;
        if (state.settings && state.settings.customBgCleared) return;
        if (idbBg && idbBg !== sanitizeAvatarUrl(state.settings && state.settings.customBg)) {
          state.settings.customBg = idbBg;
          applyTheme();
          if (activeTab === 'profile') {
            renderProfile();
            refreshIcons();
          }
        }
      }).catch((err) => {
        console.warn('[teaspace] 从 IndexedDB 恢复背景图失败:', err);
      });
    }

    // 禁用双指捏合缩放（覆盖 iOS Safari / Android 触屏 / Mac 触控板 pinch 缩放）
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(evtName => {
      document.addEventListener(evtName, (e) => {
        e.preventDefault();
      }, { passive: false });
    });
    document.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
      }
    }, { passive: false });
    document.addEventListener('wheel', (e) => {
      if (e.ctrlKey) {
        e.preventDefault();
      }
    }, { passive: false });

