/**
 * modal-events.js — 弹窗表单 (#modal-form) 事件委托与效期保存逻辑
 * --------------------------------------------------
 * 从 js/app.js 拆分出来，需在 js/app.js 之后加载。
 */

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
      } else if (action === 'ai-pick-cat-chip') {
        const val = btn.dataset.cat || '';
        const sel = document.getElementById('ai-pick-cat-hidden');
        if (sel) sel.value = val;
        document.querySelectorAll('[data-action="ai-pick-cat-chip"]').forEach(el => {
          el.classList.toggle('is-active', el.dataset.cat === val);
        });
        const customInp = document.getElementById('ai-pick-cat-custom');
        if (customInp) customInp.value = '';
      } else if (action === 'close-modal-btn') {
        closeModal();
      } else if (action === 'ota-save-and-check') {
        const urlInput = document.getElementById('ota-manifest-url-input');
        const raw = urlInput ? String(urlInput.value || '').trim() : '';
        if (raw && !otaSanitizeHttpsUrl(raw)) {
          const box = document.getElementById('ota-status-box');
          if (box) box.innerHTML = `<p style="color: #C81E1E;">清单地址必须为有效的 https:// 链接</p>`;
          showToast('清单地址必须为 https://');
          return;
        }
        const saved = otaSetManifestUrl(raw);
        if (saved && typeof runOtaCheckUI === 'function') {
          runOtaCheckUI(saved);
        } else {
          const box = document.getElementById('ota-status-box');
          if (box) box.innerHTML = `<p style="color: var(--muted);">已清空更新清单地址。</p>`;
        }
      } else if (action === 'ota-download-apply') {
        const applyBtn = document.getElementById('ota-apply-btn');
        const box = document.getElementById('ota-status-box');
        if (applyBtn) {
          applyBtn.disabled = true;
          applyBtn.textContent = '正在下载并校验…';
        }
        otaDownloadAndApply().then((res) => {
          if (res.ok) {
            showToast('热更新已下载，正在切换生效…');
          } else {
            if (applyBtn) {
              applyBtn.disabled = false;
              applyBtn.textContent = '重试下载并应用';
            }
            if (box) box.innerHTML = `<p style="color: #C81E1E;">${escapeHtml(res.reason || '热更新失败')}</p>`;
            showToast(res.reason || '热更新失败');
          }
        });
      } else if (action === 'ota-reset-builtin') {
        openConfirmDialog({
          title: '恢复内置资源包',
          message: '确定卸载当前热更新包并切回安装包自带的 Web 资源吗？',
          confirmText: '确认恢复',
          icon: 'rotate-ccw',
          onConfirm: () => {
            otaResetToBuiltin().then((res) => {
              if (!res.ok) showToast(res.reason || '恢复失败');
            });
          }
        });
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
      } else if (action === 'toggle-st-preview') {
        const logId = btn.dataset.id;
        const box = logId ? document.getElementById(`st-preview-${logId}`) : null;
        if (box) {
          const isHidden = box.classList.toggle('hidden');
          btn.textContent = isHidden ? '查看' : '收起';
        }
      } else if (action === 'copy-st-report') {
        const logId = btn.dataset.id;
        const rec = getStocktakeLogs().find(r => r.id === logId);
        if (rec) {
          copyTextToClipboard(buildStocktakeLogReportText(rec)).then(() => showToast('已复制盘点报告'));
        }
      } else if (action === 'delete-st-log') {
        const logId = btn.dataset.id;
        const rec = getStocktakeLogs().find(r => r.id === logId);
        if (!rec) return;
        openConfirmDialog({
          title: '删除盘点记录',
          message: `确定删除 ${rec.savedAt}（${rec.scopeLabel}）的盘点记录吗？`,
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            deleteStocktakeLog(logId);
            saveState();
            render();
            openStocktakeHistoryModal();
            showToast('已删除盘点记录');
          }
        });
      } else if (action === 'toggle-rev-preview') {
        const revId = btn.dataset.rev;
        const box = revId ? document.getElementById(`rev-preview-${revId}`) : null;
        if (box) {
          const isHidden = box.classList.toggle('hidden');
          btn.textContent = isHidden ? '查看' : '收起';
        }
      } else if (action === 'save-recipe-new-version') {
        const form = document.getElementById('modal-form');
        const editId = btn.dataset.id || (form && form.dataset.editId);
        if (!form || !editId) return;
        const fd = new FormData(form);
        const name = String(fd.get('name') || '').trim();
        const variants = collectDraftVariants();
        if (!name) {
          showToast('饮品名称不能为空');
          return;
        }
        if (variants.length === 0) {
          showToast('请至少填写一个杯型规格');
          return;
        }
        const noteInput = document.getElementById('recipe-version-note-input');
        const note = noteInput ? noteInput.value : '';
        const nextVer = saveRecipeNewVersion(editId, {
          name,
          category: String(fd.get('category') || ''),
          favorite: fd.get('favorite') === '1',
          variants
        }, note);
        if (nextVer !== null) {
          selectedSizes[editId] = variants[0].size;
          expandedRecipeId = editId;
          saveState();
          closeModal();
          render();
          showToast(`已保存为 v${nextVer}（旧版已留档）`);
        }
      } else if (action === 'save-kb-new-version') {
        const form = document.getElementById('modal-form');
        const editId = btn.dataset.id || (form && form.dataset.editId);
        if (!form || !editId) return;
        const fd = new FormData(form);
        const docTitle = String(fd.get('title') || '').trim();
        if (!docTitle) {
          showToast('备料名称不能为空');
          return;
        }
        const noteInput = document.getElementById('kb-version-note-input');
        const note = noteInput ? noteInput.value : '';
        const nextVer = saveSopNewVersion(editId, {
          title: docTitle,
          category: String(fd.get('category') || ''),
          storage: String(fd.get('storage') || '').trim(),
          shelfLife: String(fd.get('shelfLife') || '').trim(),
          vessel: String(fd.get('vessel') || '').trim(),
          utensils: String(fd.get('utensils') || '').trim(),
          summary: String(fd.get('summary') || '').trim(),
          content: String(fd.get('content') || '').trim(),
          yieldInfo: String(fd.get('yieldInfo') || '').trim(),
          tips: String(fd.get('tips') || '').trim()
        }, note);
        if (nextVer !== null) {
          expandedKbId = editId;
          saveState();
          closeModal();
          render();
          showToast(`已保存为 v${nextVer}（旧版已留档）`);
        }
      } else if (action === 'restore-recipe-rev') {
        const recipeId = btn.dataset.id;
        const revId = btn.dataset.rev;
        const recipe = state.recipes.find(r => r.id === recipeId);
        const rev = recipe && Array.isArray(recipe.revisions) ? recipe.revisions.find(x => x.id === revId) : null;
        if (!recipe || !rev) return;
        openConfirmDialog({
          title: '恢复历史版本',
          message: `确定将「${recipe.name}」恢复至 v${rev.version} 吗？当前版本会自动备份到历史记录。`,
          confirmText: '确认恢复',
          icon: 'undo-2',
          onConfirm: () => {
            const res = restoreRecipeRevision(recipeId, revId);
            if (res) {
              const updated = state.recipes.find(r => r.id === recipeId);
              if (updated) selectedSizes[recipeId] = updated.size;
              expandedRecipeId = recipeId;
              saveState();
              render();
              openRecipeHistoryModal(recipeId);
              showToast(`已恢复 v${res.restoredFrom}，当前为 v${res.nextVersion}`);
            }
          }
        });
      } else if (action === 'restore-kb-rev') {
        const docId = btn.dataset.id;
        const revId = btn.dataset.rev;
        const doc = getSopDocs().find(d => d.id === docId);
        const rev = doc && Array.isArray(doc.revisions) ? doc.revisions.find(x => x.id === revId) : null;
        if (!doc || !rev) return;
        openConfirmDialog({
          title: '恢复历史版本',
          message: `确定将「${doc.title}」恢复至 v${rev.version} 吗？当前版本会自动备份到历史记录。`,
          confirmText: '确认恢复',
          icon: 'undo-2',
          onConfirm: () => {
            const res = restoreSopRevision(docId, revId);
            if (res) {
              expandedKbId = docId;
              saveState();
              render();
              openKbHistoryModal(docId);
              showToast(`已恢复 v${res.restoredFrom}，当前为 v${res.nextVersion}`);
            }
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

      if (mode === 'ai-pick-recipe-category') {
        const mIdx = Number(e.target.dataset.msg);
        const cIdx = Number(e.target.dataset.card);
        const card = aiMessages[mIdx] && aiMessages[mIdx].cards && aiMessages[mIdx].cards[cIdx];
        const customCat = String(fd.get('customCategory') || '').trim();
        const pickedCat = String(fd.get('category') || '').trim();
        const finalCat = customCat || pickedCat;
        if (!finalCat) {
          showToast('请选择或输入一个分类');
          return;
        }
        closeModal();
        if (card && !card.done) {
          commitAiRecipeDraft(card, finalCat);
        }
        delete e.target.dataset.msg;
        delete e.target.dataset.card;
        return;
      }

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
          replyMode: fd.get('replyMode'),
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
        filters = { recipes: '全部', inventory: '全部', expiry: '全部', kb: '全部' };
        document.getElementById('search-input').value = '';
        state.settings.customBg = '';
        state.settings.customBgCleared = true;
        saveCustomBg('');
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

