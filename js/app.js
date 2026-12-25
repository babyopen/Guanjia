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

    const __aiBottomForm = document.getElementById('ai-bottom-form');
    if (__aiBottomForm) {
      __aiBottomForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('ai-bottom-input');
        const text = input ? String(input.value || '').trim() : '';
        if (!text && !pendingAiAttachment) return;
        if (input) input.value = '';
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

    document.getElementById('modal-form').addEventListener('input', (e) => {
      if (e.target && e.target.name === 'shelfLifeValue') {
        updateExpiryPreview();
        return;
      }
      if (e.target && e.target.id === 'print-copies-input') {
        syncPrintCopiesUI(e.target.value);
        return;
      }
      const field = e.target.dataset && e.target.dataset.vfield;
      const idx = Number(e.target.dataset && e.target.dataset.index);
      if (field && Number.isInteger(idx) && draftVariants[idx]) {
        draftVariants[idx][field] = e.target.value;
        if (field === 'size') {
          const tabBtn = document.querySelector(`#variant-tabs-row [data-index="${idx}"]`);
          if (tabBtn) tabBtn.textContent = String(e.target.value || '').trim() || '未命名';
          const sizeHeading = String(e.target.value || '').trim() || '未命名';
          const card = document.querySelector('#variant-editor-list .variant-editor-card');
          if (card) {
            const labels = card.querySelectorAll('p.text-\[11\.5px\].font-bold');
            if (labels[0]) labels[0].textContent = `【${sizeHeading}】原料配比 *`;
            if (labels[1]) labels[1].textContent = `【${sizeHeading}】制作步骤（留空沿用首杯型）`;
          }
        }
      }
    });

    document.getElementById('modal-form').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'expiry-mode') {
        const modeInput = document.querySelector('#modal-form input[name="expiryMode"]');
        if (modeInput && (btn.dataset.mode === 'duration' || btn.dataset.mode === 'closing')) {
          modeInput.value = btn.dataset.mode;
          syncExpiryModeUI();
        }
      } else if (action === 'expiry-unit') {
        const modeInput = document.querySelector('#modal-form input[name="expiryMode"]');
        const unitInput = document.querySelector('#modal-form input[name="shelfLifeUnit"]');
        if (unitInput && (btn.dataset.unit === 'minute' || btn.dataset.unit === 'hour' || btn.dataset.unit === 'day')) {
          unitInput.value = btn.dataset.unit;
          if (modeInput) modeInput.value = 'duration';
          syncExpiryModeUI();
        }
      } else if (action === 'save-and-print-expiry') {
        const form = document.getElementById('modal-form');
        if (form) saveExpiryFromForm(form, true);
      } else if (action === 'print-copies-step') {
        const input = document.getElementById('print-copies-input');
        const delta = Number(btn.dataset.delta) || 0;
        syncPrintCopiesUI((Number(input && input.value) || 1) + delta);
      } else if (action === 'toggle-ai-enabled') {
        const inp = document.getElementById('ai-enabled-input');
        const next = !(inp && inp.value === '1');
        if (inp) inp.value = next ? '1' : '0';
        btn.classList.toggle('is-on', next);
        btn.setAttribute('aria-checked', next ? 'true' : 'false');
      } else if (action === 'close-modal-btn') {
        closeModal();
      } else if (action === 'goto-printer-settings') {
        openPrinterSettingsModal();
      } else if (action === 'toggle-recipe-favorite') {
        draftFavorite = !draftFavorite;
        const hiddenInput = document.getElementById('recipe-favorite-input');
        if (hiddenInput) hiddenInput.value = draftFavorite ? '1' : '0';
        btn.classList.toggle('is-on', draftFavorite);
        btn.setAttribute('aria-checked', draftFavorite ? 'true' : 'false');
      } else if (action === 'switch-draft-variant') {
        const idx = Number(btn.dataset.index);
        if (Number.isInteger(idx) && idx >= 0 && idx < draftVariants.length) {
          activeDraftVariantIndex = idx;
          renderVariantEditorList();
        }
      } else if (action === 'toggle-custom-variant-row') {
        showCustomSizeRow = !showCustomSizeRow;
        const customRowEl = document.getElementById('custom-size-row');
        if (customRowEl) {
          customRowEl.classList.toggle('hidden', !showCustomSizeRow);
          if (showCustomSizeRow) {
            const input = document.getElementById('custom-size-input');
            if (input) input.focus();
          }
        }
      } else if (action === 'cancel-custom-variant-row') {
        showCustomSizeRow = false;
        const customRowEl = document.getElementById('custom-size-row');
        if (customRowEl) customRowEl.classList.add('hidden');
        const input = document.getElementById('custom-size-input');
        if (input) input.value = '';
      } else if (action === 'add-preset-variant') {
        addDraftVariant(btn.dataset.size);
      } else if (action === 'add-custom-variant') {
        const input = document.getElementById('custom-size-input');
        if (input) {
          addDraftVariant(input.value);
          input.value = '';
        }
      } else if (action === 'toggle-snippet-input') {
        const target = btn.dataset.target;
        snippetInputTarget = snippetInputTarget === target ? null : target;
        renderVariantEditorList();
        if (snippetInputTarget) {
          const inp = document.getElementById(`new-snippet-input-${snippetInputTarget}`);
          if (inp) inp.focus();
        }
      } else if (action === 'cancel-snippet-input') {
        snippetInputTarget = null;
        renderVariantEditorList();
      } else if (action === 'confirm-add-snippet') {
        const target = btn.dataset.target;
        const inp = document.getElementById(`new-snippet-input-${target}`);
        const res = addRecipeSnippet(inp ? inp.value : '', target === 'ingredient');
        if (res.ok) {
          snippetInputTarget = null;
          renderVariantEditorList();
          showToast(`已添加标签「${res.tag}」`);
        } else {
          showToast(res.msg);
        }
      } else if (action === 'insert-recipe-snippet') {
        insertRecipeSnippet(btn.dataset.tag, btn.dataset.target === 'ingredient');
      } else if (action === 'remove-recipe-snippet') {
        const tag = btn.dataset.tag;
        const isIng = btn.dataset.target === 'ingredient';
        openConfirmDialog({
          title: '删除快捷标签',
          message: `确定删除标签「${tag}」吗？`,
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            removeRecipeSnippet(tag, isIng);
            renderVariantEditorList();
            showToast(`已删除标签「${tag}」`);
          }
        });
      } else if (action === 'delete-recipe-modal') {
        const delId = btn.dataset.id;
        const target = state.recipes.find(r => r.id === delId);
        openConfirmDialog({
          title: '删除配方',
          message: target
            ? `确定删除配方「${target.name}」吗？删除后无法恢复。`
            : '确定删除这款配方吗？删除后无法恢复。',
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            state.recipes = state.recipes.filter(r => r.id !== delId);
            delete selectedSizes[delId];
            if (expandedRecipeId === delId) expandedRecipeId = null;
            saveState();
            closeModal();
            render();
            showToast('已删除配方');
          }
        });
      } else if (action === 'move-recipe-cat') {
        const idx = Number(btn.dataset.index);
        const dir = Number(btn.dataset.dir);
        const cats = [...getRecipeCategories()];
        const nextIdx = idx + dir;
        if (Number.isInteger(idx) && (dir === -1 || dir === 1) && nextIdx >= 0 && nextIdx < cats.length) {
          const tmp = cats[idx];
          cats[idx] = cats[nextIdx];
          cats[nextIdx] = tmp;
          state.settings.recipeCategories = cats;
          saveState();
          renderRecipeCategoriesList();
          if (activeTab === 'recipes') renderFilterBar();
        }
      } else if (action === 'move-inv-cat') {
        const idx = Number(btn.dataset.index);
        const dir = Number(btn.dataset.dir);
        const cats = [...getInventoryCategories()];
        const nextIdx = idx + dir;
        if (Number.isInteger(idx) && (dir === -1 || dir === 1) && nextIdx >= 0 && nextIdx < cats.length) {
          const tmp = cats[idx];
          cats[idx] = cats[nextIdx];
          cats[nextIdx] = tmp;
          state.settings.inventoryCategories = cats;
          saveState();
          renderInventoryCategoriesList();
          if (activeTab === 'inventory') renderFilterBar();
        }
      } else if (action === 'move-prep-cat') {
        const idx = Number(btn.dataset.index);
        const dir = Number(btn.dataset.dir);
        const cats = [...getPrepCategories()];
        const nextIdx = idx + dir;
        if (Number.isInteger(idx) && (dir === -1 || dir === 1) && nextIdx >= 0 && nextIdx < cats.length) {
          const tmp = cats[idx];
          cats[idx] = cats[nextIdx];
          cats[nextIdx] = tmp;
          state.settings.prepCategories = cats;
          saveState();
          renderPrepCategoriesList();
          if (activeTab === 'kb') renderFilterBar();
        }
      } else if (action === 'add-recipe-cat') {
        const input = document.getElementById('new-recipe-cat-input');
        const nextName = input ? String(input.value || '').trim() : '';
        if (!nextName) {
          showToast('请输入分类名称');
          return;
        }
        const cats = getRecipeCategories();
        if (cats.includes(nextName)) {
          showToast(`分类「${nextName}」已存在`);
          return;
        }
        state.settings.recipeCategories = [...cats, nextName];
        saveState();
        input.value = '';
        renderRecipeCategoriesList();
        renderProfile();
        showToast(`已添加分类「${nextName}」`);
      } else if (action === 'rename-recipe-cat') {
        const idx = Number(btn.dataset.index);
        const cats = getRecipeCategories();
        const oldName = cats[idx];
        const rowInput = document.querySelector(`[data-cat-input="${idx}"]`);
        const newName = rowInput ? String(rowInput.value || '').trim() : '';
        if (!oldName || !newName) {
          showToast('分类名称不能为空');
          return;
        }
        if (newName === oldName) {
          showToast('名称未发生变化');
          return;
        }
        if (cats.some((c, i) => i !== idx && c === newName)) {
          showToast(`分类「${newName}」已存在`);
          return;
        }
        cats[idx] = newName;
        state.settings.recipeCategories = cats;
        let updatedCount = 0;
        state.recipes.forEach(r => {
          if (r.category === oldName) {
            r.category = newName;
            updatedCount++;
          }
        });
        if (filters.recipes === oldName) {
          filters.recipes = newName;
        }
        saveState();
        renderRecipeCategoriesList();
        renderRecipes();
        renderProfile();
        showToast(updatedCount > 0 ? `已改名为「${newName}」，同步更新 ${updatedCount} 款配方` : `已改名为「${newName}」`);
      } else if (action === 'delete-recipe-cat') {
        const idx = Number(btn.dataset.index);
        const cats = getRecipeCategories();
        if (cats.length <= 1) {
          showToast('至少保留一个分类');
          return;
        }
        const targetName = cats[idx];
        if (!targetName) return;
        const remaining = cats.filter((_, i) => i !== idx);
        const fallbackCat = remaining[0];
        const affectedCount = state.recipes.filter(r => r.category === targetName).length;
        openConfirmDialog({
          title: '删除配方分类',
          message: affectedCount > 0
            ? `确定删除分类「${targetName}」吗？其中的 ${affectedCount} 款配方将自动移至「${fallbackCat}」。`
            : `确定删除分类「${targetName}」吗？`,
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            const curCats = getRecipeCategories();
            const curIdx = curCats.indexOf(targetName);
            if (curIdx === -1 || curCats.length <= 1) return;
            const nextCats = curCats.filter((_, i) => i !== curIdx);
            const nextFallback = nextCats[0];
            let movedCount = 0;
            state.recipes.forEach(r => {
              if (r.category === targetName) {
                r.category = nextFallback;
                movedCount++;
              }
            });
            if (filters.recipes === targetName) {
              filters.recipes = '全部';
            }
            state.settings.recipeCategories = nextCats;
            saveState();
            renderRecipeCategoriesList();
            renderRecipes();
            renderProfile();
            showToast(movedCount > 0 ? `已删除，${movedCount} 款配方已移至「${nextFallback}」` : `已删除分类「${targetName}」`);
          }
        });
      } else if (action === 'add-inv-cat') {
        const input = document.getElementById('new-inv-cat-input');
        const nextName = input ? String(input.value || '').trim() : '';
        if (!nextName) {
          showToast('请输入原料分类名称');
          return;
        }
        const cats = getInventoryCategories();
        if (cats.includes(nextName)) {
          showToast(`分类「${nextName}」已存在`);
          return;
        }
        state.settings.inventoryCategories = [...cats, nextName];
        saveState();
        input.value = '';
        renderInventoryCategoriesList();
        renderProfile();
        showToast(`已添加分类「${nextName}」`);
      } else if (action === 'rename-inv-cat') {
        const idx = Number(btn.dataset.index);
        const cats = getInventoryCategories();
        const oldName = cats[idx];
        const rowInput = document.querySelector(`[data-inv-cat-input="${idx}"]`);
        const newName = rowInput ? String(rowInput.value || '').trim() : '';
        if (!oldName || !newName) {
          showToast('分类名称不能为空');
          return;
        }
        if (newName === oldName) {
          showToast('名称未发生变化');
          return;
        }
        if (cats.some((c, i) => i !== idx && c === newName)) {
          showToast(`分类「${newName}」已存在`);
          return;
        }
        cats[idx] = newName;
        state.settings.inventoryCategories = cats;
        let updatedCount = 0;
        state.inventory.forEach(item => {
          if (item.category === oldName) {
            item.category = newName;
            updatedCount++;
          }
        });
        if (filters.inventory === oldName) {
          filters.inventory = newName;
        }
        saveState();
        renderInventoryCategoriesList();
        renderInventory();
        renderProfile();
        showToast(updatedCount > 0 ? `已改名为「${newName}」，同步更新 ${updatedCount} 项原料` : `已改名为「${newName}」`);
      } else if (action === 'delete-inv-cat') {
        const idx = Number(btn.dataset.index);
        const cats = getInventoryCategories();
        if (cats.length <= 1) {
          showToast('至少保留一个分类');
          return;
        }
        const targetName = cats[idx];
        if (!targetName) return;
        const remaining = cats.filter((_, i) => i !== idx);
        const fallbackCat = remaining[0];
        const affectedCount = state.inventory.filter(item => item.category === targetName).length;
        openConfirmDialog({
          title: '删除原料分类',
          message: affectedCount > 0
            ? `确定删除分类「${targetName}」吗？其中的 ${affectedCount} 项原料将自动移至「${fallbackCat}」。`
            : `确定删除分类「${targetName}」吗？`,
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            const curCats = getInventoryCategories();
            const curIdx = curCats.indexOf(targetName);
            if (curIdx === -1 || curCats.length <= 1) return;
            const nextCats = curCats.filter((_, i) => i !== curIdx);
            const nextFallback = nextCats[0];
            let movedCount = 0;
            state.inventory.forEach(item => {
              if (item.category === targetName) {
                item.category = nextFallback;
                movedCount++;
              }
            });
            if (filters.inventory === targetName) {
              filters.inventory = '全部';
            }
            state.settings.inventoryCategories = nextCats;
            saveState();
            renderInventoryCategoriesList();
            renderInventory();
            renderProfile();
            showToast(movedCount > 0 ? `已删除，${movedCount} 项原料已移至「${nextFallback}」` : `已删除分类「${targetName}」`);
          }
        });
      } else if (action === 'add-prep-cat') {
        const input = document.getElementById('new-prep-cat-input');
        const nextName = input ? String(input.value || '').trim() : '';
        if (!nextName) {
          showToast('请输入备料分类名称');
          return;
        }
        const cats = getPrepCategories();
        if (cats.includes(nextName)) {
          showToast(`分类「${nextName}」已存在`);
          return;
        }
        state.settings.prepCategories = [...cats, nextName];
        saveState();
        input.value = '';
        renderPrepCategoriesList();
        renderProfile();
        showToast(`已添加分类「${nextName}」`);
      } else if (action === 'rename-prep-cat') {
        const idx = Number(btn.dataset.index);
        const cats = getPrepCategories();
        const oldName = cats[idx];
        const rowInput = document.querySelector(`[data-prep-cat-input="${idx}"]`);
        const newName = rowInput ? String(rowInput.value || '').trim() : '';
        if (!oldName || !newName) {
          showToast('分类名称不能为空');
          return;
        }
        if (newName === oldName) {
          showToast('名称未发生变化');
          return;
        }
        if (cats.some((c, i) => i !== idx && c === newName)) {
          showToast(`分类「${newName}」已存在`);
          return;
        }
        cats[idx] = newName;
        state.settings.prepCategories = cats;
        let updatedCount = 0;
        getSopDocs().forEach(doc => {
          if (doc.category === oldName) {
            doc.category = newName;
            updatedCount++;
          }
        });
        if (filters.kb === oldName) {
          filters.kb = newName;
        }
        saveState();
        renderPrepCategoriesList();
        renderKb();
        renderProfile();
        showToast(updatedCount > 0 ? `已改名为「${newName}」，同步更新 ${updatedCount} 项备料` : `已改名为「${newName}」`);
      } else if (action === 'delete-prep-cat') {
        const idx = Number(btn.dataset.index);
        const cats = getPrepCategories();
        if (cats.length <= 1) {
          showToast('至少保留一个分类');
          return;
        }
        const targetName = cats[idx];
        if (!targetName) return;
        const remaining = cats.filter((_, i) => i !== idx);
        const fallbackCat = remaining[0];
        const affectedCount = getSopDocs().filter(doc => doc.category === targetName).length;
        openConfirmDialog({
          title: '删除备料分类',
          message: affectedCount > 0
            ? `确定删除分类「${targetName}」吗？其中的 ${affectedCount} 项备料将自动移至「${fallbackCat}」。`
            : `确定删除分类「${targetName}」吗？`,
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            const curCats = getPrepCategories();
            const curIdx = curCats.indexOf(targetName);
            if (curIdx === -1 || curCats.length <= 1) return;
            const nextCats = curCats.filter((_, i) => i !== curIdx);
            const nextFallback = nextCats[0];
            let movedCount = 0;
            getSopDocs().forEach(doc => {
              if (doc.category === targetName) {
                doc.category = nextFallback;
                movedCount++;
              }
            });
            if (filters.kb === targetName) {
              filters.kb = '全部';
            }
            state.settings.prepCategories = nextCats;
            saveState();
            renderPrepCategoriesList();
            renderKb();
            renderProfile();
            showToast(movedCount > 0 ? `已删除，${movedCount} 项备料已移至「${nextFallback}」` : `已删除分类「${targetName}」`);
          }
        });
      } else if (action === 'pick-avatar') {
        const input = document.getElementById('avatar-file-input');
        if (input) input.click();
      } else if (action === 'clear-avatar') {
        draftAvatar = '';
        const nameInput = document.getElementById('account-username-input');
        updateAvatarPreview(nameInput ? nameInput.value : (state.account && state.account.userName));
        showToast('已恢复默认文字头像');
      } else if (action === 'logout-modal') {
        openConfirmDialog({
          title: '退出登录',
          message: '确定退出当前门店账号吗？本机保存的配方、仓库与效期数据不会被删除。',
          confirmText: '确认退出',
          icon: 'log-out',
          onConfirm: () => {
            state.account.loggedIn = false;
            saveState();
            closeModal();
            render();
            showToast('已退出登录');
          }
        });
      } else if (action === 'delete-inventory-modal') {
        const delId = btn.dataset.id;
        const target = state.inventory.find(i => i.id === delId);
        openConfirmDialog({
          title: '删除原料',
          message: target
            ? `确定删除原料「${target.name}」吗？删除后无法恢复。`
            : '确定删除这项原料吗？删除后无法恢复。',
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            state.inventory = state.inventory.filter(i => i.id !== delId);
            saveState();
            closeModal();
            render();
            showToast('已删除原料');
          }
        });
      } else if (action === 'delete-expiry-modal') {
        const delId = btn.dataset.id;
        const target = state.batches.find(b => b.id === delId);
        openConfirmDialog({
          title: '删除效期记录',
          message: target
            ? `确定删除效期批次「${target.name}」吗？删除后无法恢复。`
            : '确定删除这条效期记录吗？删除后无法恢复。',
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            state.batches = state.batches.filter(b => b.id !== delId);
            saveState();
            closeModal();
            render();
            showToast('已删除效期批次');
          }
        });
      } else if (action === 'remove-variant') {
        const idx = Number(btn.dataset.index);
        if (draftVariants.length > 1 && Number.isInteger(idx) && idx >= 0 && idx < draftVariants.length) {
          const targetVar = draftVariants[idx];
          const hasContent = Boolean(
            String(targetVar.ingredients || '').trim() ||
            String(targetVar.steps || '').trim()
          );
          const doRemove = () => {
            if (draftVariants.length > 1 && idx >= 0 && idx < draftVariants.length) {
              draftVariants.splice(idx, 1);
              activeDraftVariantIndex = Math.max(0, Math.min(activeDraftVariantIndex, draftVariants.length - 1));
              renderVariantEditorList();
            }
          };
          if (hasContent) {
            openConfirmDialog({
              title: '移除杯型规格',
              message: `确定移除「${targetVar.size || '该杯型'}」及其已填写的配比与步骤吗？`,
              confirmText: '确认移除',
              icon: 'trash-2',
              onConfirm: doRemove
            });
          } else {
            doRemove();
          }
        }
      } else if (action === 'test-printer-status') {
        const draft = readDraftPrinterFromForm();
        const box = document.getElementById('printer-test-result');
        if (box) {
          box.classList.remove('hidden');
          box.style.color = 'var(--muted)';
          box.textContent = '正在查询打印机状态...';
        }
        queryFeiePrinterStatus(draft).then((res) => {
          if (box) {
            box.classList.remove('hidden');
            box.style.color = res.ok ? '#1E7A50' : '#C81E1E';
            box.textContent = res.ok ? `连接成功：${String(res.data || '在线')}` : `查询失败：${res.msg}`;
          }
          showToast(res.ok ? '打印机状态查询成功' : res.msg);
        });
      } else if (action === 'test-printer-label') {
        const draft = readDraftPrinterFromForm();
        const box = document.getElementById('printer-test-result');
        if (box) {
          box.classList.remove('hidden');
          box.style.color = 'var(--muted)';
          box.textContent = '正在发送测试效期贴...';
        }
        const sampleBatch = {
          name: '测试效期贴 · 椰乳',
          storage: '冷藏',
          expiryDate: offsetDate(2),
          note: 'Tea Space 测试'
        };
        printExpiryLabel(sampleBatch, draft, 1).then((res) => {
          if (box) {
            box.classList.remove('hidden');
            box.style.color = res.ok ? '#1E7A50' : '#C81E1E';
            box.textContent = res.ok ? `已下发测试打印（单号：${String(res.data || 'ok')}）` : `打印失败：${res.msg}`;
          }
          showToast(res.ok ? '已发送测试效期贴' : res.msg);
        });
      }
    });

    document.getElementById('modal-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const mode = e.target.dataset.mode || 'create';
      const fd = new FormData(e.target);

      if (mode === 'account') {
        state.account = {
          loggedIn: true,
          storeName: String(fd.get('storeName') || '').trim() || '我的奶茶铺',
          userName: String(fd.get('userName') || '').trim() || '店长',
          role: String(fd.get('role') || '店长'),
          phone: String(fd.get('phone') || '').trim(),
          avatar: sanitizeAvatarUrl(draftAvatar)
        };
        saveState();
        closeModal();
        render();
        showToast('登录信息已更新');
        return;
      }

      if (mode === 'inventory-settings') {
        closeModal();
        render();
        return;
      }

      if (mode === 'recipe-settings') {
        closeModal();
        render();
        return;
      }

      if (mode === 'prep-settings') {
        closeModal();
        render();
        return;
      }

      if (mode === 'check-update') {
        closeModal();
        return;
      }

      if (mode === 'print-label') {
        const target = __activePrintBatch;
        if (!target) {
          closeModal();
          return;
        }
        const cfg = getPrinterSettings();
        if (!cfg.user || !cfg.ukey || !cfg.sn) {
          openPrinterSettingsModal();
          return;
        }
        const copies = syncPrintCopiesUI(fd.get('copies'));
        const submitBtn = document.getElementById('print-modal-submit');
        const resultBox = document.getElementById('print-modal-result');
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = '正在发送打印…';
        }
        if (resultBox) resultBox.classList.add('hidden');
        printExpiryLabel(target, cfg, copies).then((res) => {
          if (res.ok) {
            closeModal();
            showToast(`已发送打印（${copies} 份）`);
          } else {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = `确认打印（${copies} 份）`;
            }
            if (resultBox) {
              resultBox.classList.remove('hidden');
              resultBox.style.color = '#C81E1E';
              resultBox.textContent = `打印失败：${res.msg}`;
            }
            showToast(`打印失败：${res.msg}`);
          }
        });
        return;
      }

      if (mode === 'printer-settings') {
        state.settings.printer = readDraftPrinterFromForm();
        saveState();
        closeModal();
        render();
        showToast('飞鹅打印机配置已保存');
        return;
      }

      if (mode === 'ai-settings') {
        state.settings.ai = sanitizeAiSettings({
          enabled: fd.get('enabled') === '1',
          provider: fd.get('provider'),
          apiUrl: fd.get('apiUrl'),
          model: fd.get('model'),
          apiKey: fd.get('apiKey')
        });
        saveState();
        closeModal();
        render();
        showToast(state.settings.ai.enabled && state.settings.ai.apiKey ? '已启用混合 AI 模式' : '已保存 AI 设置');
        return;
      }

      if (mode === 'edit-kb') {
        const editId = e.target.dataset.editId;
        const target = getSopDocs().find(d => d.id === editId);
        const docTitle = String(fd.get('title') || '').trim();
        if (!docTitle) {
          showToast('备料名称不能为空');
          return;
        }
        if (target) {
          target.title = docTitle;
          target.category = String(fd.get('category') || target.category);
          target.storage = String(fd.get('storage') || '').trim();
          target.shelfLife = String(fd.get('shelfLife') || '').trim();
          target.vessel = String(fd.get('vessel') || '').trim();
          target.utensils = String(fd.get('utensils') || '').trim();
          target.summary = String(fd.get('summary') || '').trim();
          target.content = String(fd.get('content') || '').trim();
          target.yieldInfo = String(fd.get('yieldInfo') || '').trim();
          target.tips = String(fd.get('tips') || '').trim();
          target.updatedAt = offsetDate(0);
          expandedKbId = target.id;
          saveState();
          closeModal();
          render();
          showToast('备料已更新');
        }
        delete e.target.dataset.editId;
        return;
      }

      if (mode === 'create-kb') {
        const docTitle = String(fd.get('title') || '').trim();
        if (!docTitle) {
          showToast('备料名称不能为空');
          return;
        }
        const docId = createId('bl');
        getSopDocs().unshift({
          id: docId,
          title: docTitle,
          category: String(fd.get('category') || getPrepCategories()[0] || DEFAULT_SOP_CATEGORIES[0]),
          storage: String(fd.get('storage') || '').trim(),
          shelfLife: String(fd.get('shelfLife') || '').trim(),
          vessel: String(fd.get('vessel') || '').trim(),
          utensils: String(fd.get('utensils') || '').trim(),
          summary: String(fd.get('summary') || '').trim(),
          content: String(fd.get('content') || '').trim(),
          yieldInfo: String(fd.get('yieldInfo') || '').trim(),
          tips: String(fd.get('tips') || '').trim(),
          variants: [],
          updatedAt: offsetDate(0)
        });
        expandedKbId = docId;
        saveState();
        closeModal();
        render();
        showToast('已添加备料');
        return;
      }

      if (mode === 'edit-recipe') {
        const editId = e.target.dataset.editId;
        const target = state.recipes.find(r => r.id === editId);
        const variants = collectDraftVariants();
        const name = String(fd.get('name') || '').trim();
        if (!name) {
          showToast('饮品名称不能为空');
          return;
        }
        if (target && variants.length > 0) {
          target.name = name;
          target.category = String(fd.get('category') || target.category);
          target.favorite = fd.get('favorite') === '1';
          target.size = variants[0].size;
          target.ingredients = variants[0].ingredients;
          target.steps = variants[0].steps;
          target.variants = variants;
          selectedSizes[target.id] = variants[0].size;
          expandedRecipeId = target.id;
          saveState();
          closeModal();
          render();
          showToast('配方已更新');
        }
        delete e.target.dataset.editId;
        return;
      }

      if (mode === 'edit-inventory') {
        const editId = e.target.dataset.editId;
        const target = state.inventory.find(i => i.id === editId);
        const name = String(fd.get('name') || '').trim();
        if (!name) {
          showToast('原料名称不能为空');
          return;
        }
        if (target) {
          target.name = name;
          target.category = String(fd.get('category') || target.category);
          target.unit = String(fd.get('unit') || '').trim() || '个';
          target.qty = Math.max(0, Number(fd.get('qty')) || 0);
          target.minQty = Math.max(0, Number(fd.get('minQty')) || 0);
          saveState();
          closeModal();
          render();
          showToast('原料信息已更新');
        }
        delete e.target.dataset.editId;
        return;
      }

      if (mode === 'edit-expiry') {
        saveExpiryFromForm(e.target, false);
        return;
      }

      if (mode === 'reset') {
        state = JSON.parse(JSON.stringify(DEFAULT_STATE));
        selectedSizes = {};
        selectedPrepSizes = {};
        expandedRecipeId = 'r1';
        expandedKbId = 'bl_demo_1';
        searchQuery = '';
        filters = { recipes: '全部', inventory: '全部', expiry: '全部' };
        document.getElementById('search-input').value = '';
        saveState();
        closeModal();
        render();
        showToast('已恢复初始示例数据');
        return;
      }

      const id = createId(activeTab === 'recipes' ? 'r' : (activeTab === 'inventory' ? 'i' : 'b'));
      const name = String(fd.get('name') || '').trim();
      if (!name) {
        showToast(activeTab === 'recipes' ? '饮品名称不能为空' : (activeTab === 'inventory' ? '原料名称不能为空' : '物品/批次名称不能为空'));
        return;
      }

      if (activeTab === 'recipes') {
        const variants = collectDraftVariants();
        const first = variants[0] || { size: '中杯', ingredients: '', steps: '' };
        state.recipes.unshift({
          id,
          name,
          category: String(fd.get('category') || '奶茶系列'),
          favorite: fd.get('favorite') === '1',
          size: first.size,
          ingredients: first.ingredients,
          steps: first.steps,
          variants: variants.length > 0 ? variants : [first]
        });
        selectedSizes[id] = first.size;
        expandedRecipeId = id;
        showToast('已添加新配方');
      } else if (activeTab === 'inventory') {
        state.inventory.unshift({
          id,
          name,
          category: String(fd.get('category') || ''),
          unit: String(fd.get('unit') || '').trim() || '个',
          qty: Math.max(0, Number(fd.get('qty')) || 0),
          minQty: Math.max(0, Number(fd.get('minQty')) || 0)
        });
        showToast('已添加新原料');
      } else {
        saveExpiryFromForm(e.target, false);
        return;
      }

      saveState();
      closeModal();
      render();
    });

    function saveExpiryFromForm(form, shouldPrint) {
      const mode = form.dataset.mode || 'create';
      const fd = new FormData(form);
      const name = String(fd.get('name') || '').trim();
      if (!name) {
        showToast('物品/批次名称不能为空');
        const nameInput = form.querySelector('input[name="name"]');
        if (nameInput) nameInput.focus();
        return;
      }

      const expMode = String(fd.get('expiryMode') || 'duration');
      const expUnit = String(fd.get('shelfLifeUnit') || 'hour');
      const expVal = Number(fd.get('shelfLifeValue')) || 1;
      const computed = computeExpiryFromShelfLife(expMode, expVal, expUnit);
      const storage = String(fd.get('storage') || '冷藏');
      const note = String(fd.get('note') || '').trim();

      let savedBatch = null;
      const isEdit = mode === 'edit-expiry';
      if (isEdit) {
        const editId = form.dataset.editId;
        const target = state.batches.find(b => b.id === editId);
        if (target) {
          target.name = name;
          target.expiryDate = computed.expiryDate;
          target.expiryMode = computed.expiryMode;
          target.shelfLifeValue = computed.shelfLifeValue;
          target.shelfLifeUnit = computed.shelfLifeUnit;
          target.storage = storage || target.storage;
          target.note = note;
          savedBatch = target;
        }
        delete form.dataset.editId;
      } else {
        savedBatch = {
          id: createId('b'),
          name,
          expiryDate: computed.expiryDate,
          expiryMode: computed.expiryMode,
          shelfLifeValue: computed.shelfLifeValue,
          shelfLifeUnit: computed.shelfLifeUnit,
          storage,
          note
        };
        state.batches.push(savedBatch);
      }

      saveState();
      closeModal();
      render();

      if (!shouldPrint || !savedBatch) {
        showToast(isEdit ? '效期批次已更新' : '已记录效期批次');
        return;
      }

      showToast(isEdit ? '效期批次已更新' : '已记录效期批次');
      openLabelPrintModal(savedBatch);
    }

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
          if (card.category && !cats.includes(card.category)) {
            state.settings.recipeCategories = [...cats, card.category];
          }
          state.recipes.unshift({
            id,
            name: card.name || '未命名配方',
            category: card.category || cats[0] || '奶茶系列',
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
          showToast(`已添加配方「${card.name}」`);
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
      } else if (action === 'ai-quick') {
        const promptText = btn.dataset.q || '';
        if (promptText) {
          sendAiMessage(promptText);
        }
      } else if (action === 'toggle-recipe') {
        expandedRecipeId = expandedRecipeId === id ? null : id;
        render();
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
            state.settings.customBg = '';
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
                state = nextState;
                saveState();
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
                state = clean;
                selectedSizes = {};
                saveState();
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
            state.settings.customBg = dataUrl;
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
    readCustomBgFromIDB().then((idbBg) => {
      if (idbBg && idbBg !== sanitizeAvatarUrl(state.settings && state.settings.customBg)) {
        state.settings.customBg = idbBg;
        applyTheme();
        if (activeTab === 'profile') {
          renderProfile();
          if (window.lucide && typeof window.lucide.createIcons === 'function') {
            window.lucide.createIcons();
          }
        }
      }
    }).catch((err) => {
      console.warn('[teaspace] 从 IndexedDB 恢复背景图失败:', err);
    });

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

