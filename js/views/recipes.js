/**
 * views/recipes.js — 配方视图、多杯型编辑器与配方分类设置
 */

    function renderRecipes() {
      const container = document.getElementById('view-recipes');
      if (state.recipes.length === 0) {
        container.innerHTML = `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">还没有配方，点击右上角「新配方」开始添加吧。</div>`;
        return;
      }

      const q = searchQuery.trim().toLowerCase();
      const cat = filters.recipes;
      const filtered = state.recipes.filter(r => {
        const matchCat = cat === '全部' || (cat === '仅看收藏' ? Boolean(r.favorite) : r.category === cat);
        const vList = getRecipeVariants(r);
        const matchQ = !q || [r.name, r.category, r.size, ...vList.flatMap(v => [v.size, v.ingredients, v.steps])].some(v => String(v || '').toLowerCase().includes(q));
        return matchCat && matchQ;
      });

      if (filtered.length === 0) {
        container.innerHTML = `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">没有找到匹配的配方，换个关键词或分类试试。</div>`;
        return;
      }

      container.innerHTML = filtered.map(r => {
        const expanded = expandedRecipeId === r.id;
        const variants = getRecipeVariants(r);
        const activeVar = getActiveVariant(r);
        const pillsHtml = variants.map(v => {
          const isActive = v.size === activeVar.size;
          return `<button type="button" data-action="switch-cup-size" data-id="${escapeHtml(r.id)}" data-size="${escapeHtml(v.size)}" class="cup-size-pill ${isActive ? 'is-active' : ''}">${escapeHtml(v.size)}</button>`;
        }).join('');
        return `
          <article class="card glass">
            <div class="p-4 flex items-start justify-between gap-3 relative z-10">
              <div class="min-w-0 flex-1">
                <button type="button" data-action="toggle-recipe" data-id="${escapeHtml(r.id)}" class="w-full text-left flex items-center gap-2 flex-wrap">
                  <h3 class="text-[16px] font-bold tracking-tight truncate">${escapeHtml(r.name)}</h3>
                  <span class="glass-chip text-[11px] px-2.5 py-0.5 rounded-full font-semibold" style="color: var(--accent-deep);">${escapeHtml(r.category)}</span>
                </button>
                <div class="cup-size-row">
                  <span class="cup-size-label">规格：</span>
                  ${pillsHtml}
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-action="toggle-favorite" data-id="${escapeHtml(r.id)}" aria-label="${r.favorite ? '取消收藏' : '收藏配方'}" class="fav-btn btn-tap glass-chip w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${r.favorite ? 'is-fav' : ''}">
                  <i data-lucide="heart" class="w-4 h-4"></i>
                </button>
                <button type="button" data-action="toggle-recipe" data-id="${escapeHtml(r.id)}" aria-label="${expanded ? '收起配方' : '展开配方'}" class="btn-tap glass-chip w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="color: var(--muted);">
                  <i data-lucide="${expanded ? 'chevron-up' : 'chevron-down'}" class="w-4 h-4"></i>
                </button>
              </div>
            </div>
            ${expanded ? `
              <div class="px-4 pb-4 pt-3 border-t space-y-3 relative z-10" style="border-color: rgba(255, 255, 255, 0.62);">
                <div>
                  <p class="text-[11px] font-bold tracking-wide mb-1.5" style="color: var(--accent-deep);">原料配比（${escapeHtml(activeVar.size)}）</p>
                  <div class="recipe-ingredients-box text-[13.5px] leading-relaxed whitespace-pre-line rounded-[18px] p-3.5" style="background: rgba(255, 255, 255, 0.52); border: 1px solid rgba(255, 255, 255, 0.72);">${escapeHtml(activeVar.ingredients)}</div>
                </div>
                <div>
                  <p class="text-[11px] font-bold tracking-wide mb-1.5" style="color: var(--accent-deep);">制作步骤</p>
                  <div class="text-[13.5px] leading-relaxed whitespace-pre-line px-1">${escapeHtml(activeVar.steps)}</div>
                </div>
                <div class="flex justify-end gap-2 pt-1">
                  <button type="button" data-action="edit-recipe" data-id="${escapeHtml(r.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full" style="color: var(--accent-deep);">
                    <i data-lucide="pencil" class="w-3.5 h-3.5"></i> 编辑配方
                  </button>
                  <button type="button" data-action="delete-recipe" data-id="${escapeHtml(r.id)}" class="btn-tap inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full" style="color: #C81E1E; background: rgba(254, 226, 226, 0.72); border: 1px solid rgba(255, 255, 255, 0.75);">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> 删除配方
                  </button>
                </div>
              </div>
            ` : ''}
          </article>
        `;
      }).join('');
    }


    function renderVariantEditorList() {
      const box = document.getElementById('variant-editor-list');
      if (!box) return;
      box.innerHTML = draftVariants.map((v, idx) => `
        <div class="variant-editor-card space-y-2" data-variant-index="${idx}">
          <div class="flex items-center justify-between gap-2">
            <input type="text" data-vfield="size" data-index="${idx}" value="${escapeHtml(v.size)}" required placeholder="杯型名称（如 中杯）" class="glass-input flex-1 px-3 py-2 rounded-xl text-[13px] font-semibold" />
            ${draftVariants.length > 1 ? `<button type="button" data-action="remove-variant" data-index="${idx}" class="btn-tap px-2.5 py-1.5 rounded-full text-[11.5px] font-semibold shrink-0" style="color: #C81E1E; background: rgba(254, 226, 226, 0.72);">移除</button>` : ''}
          </div>
          <div>
            <label class="block text-[11px] font-semibold mb-1" style="color: var(--muted);">原料配比（每行一项） *</label>
            <textarea data-vfield="ingredients" data-index="${idx}" rows="3" required placeholder="红茶汤 150ml&#10;鲜牛奶 200ml&#10;冰块 180g" class="glass-input w-full px-3 py-2 rounded-xl text-[13px]">${escapeHtml(v.ingredients)}</textarea>
          </div>
          <div>
            <label class="block text-[11px] font-semibold mb-1" style="color: var(--muted);">制作步骤</label>
            <textarea data-vfield="steps" data-index="${idx}" rows="2" placeholder="留空则沿用第一个杯型的步骤" class="glass-input w-full px-3 py-2 rounded-xl text-[13px]">${escapeHtml(v.steps)}</textarea>
          </div>
        </div>
      `).join('');
    }

    function openRecipeModal(recipe) {
      const isEdit = Boolean(recipe);
      const modal = document.getElementById('modal');
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      const cats = [...getRecipeCategories()];
      if (isEdit && recipe.category && !cats.includes(recipe.category)) {
        cats.unshift(recipe.category);
      }

      draftVariants = isEdit
        ? getRecipeVariants(recipe).map(v => ({ size: v.size, ingredients: v.ingredients, steps: v.steps }))
        : [{ size: '中杯', ingredients: '', steps: '' }];

      form.dataset.mode = isEdit ? 'edit-recipe' : 'create';
      if (isEdit) {
        form.dataset.editId = recipe.id;
      } else {
        delete form.dataset.editId;
      }

      title.textContent = isEdit ? '编辑配方' : '添加新配方';
      const presetBtns = CUP_SIZE_PRESETS.map(p =>
        `<button type="button" data-action="add-preset-variant" data-size="${escapeHtml(p)}" class="cup-size-pill">+ ${escapeHtml(p)}</button>`
      ).join('');

      form.innerHTML = `
        <div>
          <label class="block text-[12px] font-semibold mb-1.5" style="color: var(--muted);">饮品名称 *</label>
          <input name="name" required value="${isEdit ? escapeHtml(recipe.name) : ''}" placeholder="例如：生椰拿铁" class="glass-input w-full px-3.5 py-2.5 rounded-2xl text-[14px]" />
        </div>
        <div>
          <label class="field-label">分类</label>
          ${renderSelectShell({
            name: 'category',
            selected: isEdit ? recipe.category : (cats[0] || ''),
            options: cats
          })}
        </div>
        <div class="space-y-2">
          <p class="text-[12px] font-semibold" style="color: var(--muted);">杯型规格（可多选或自定义）</p>
          <div class="flex flex-wrap gap-1.5">${presetBtns}</div>
          <div class="flex gap-2">
            <input id="custom-size-input" type="text" placeholder="自定义杯型（如 分享桶 1.5L）" class="glass-input flex-1 px-3 py-2 rounded-xl text-[13px]" />
            <button type="button" data-action="add-custom-variant" class="btn-tap glass-chip px-3 py-2 rounded-xl text-[12.5px] font-semibold shrink-0" style="color: var(--accent-deep);">+ 添加</button>
          </div>
          <div id="variant-editor-list" class="space-y-2.5"></div>
        </div>
        <button type="submit" class="btn-tap glass-pill-btn w-full py-3 rounded-full text-[14px] font-bold text-white">${isEdit ? '保存修改' : '保存配方'}</button>
      `;

      renderVariantEditorList();
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openEditRecipeModal(id) {
      const recipe = state.recipes.find(r => r.id === id);
      if (recipe) openRecipeModal(recipe);
    }

    function addDraftVariant(sizeName) {
      const clean = String(sizeName || '').trim();
      if (!clean) {
        showToast('请输入杯型名称');
        return;
      }
      if (draftVariants.some(v => v.size === clean)) {
        showToast(`已存在「${clean}」杯型`);
        return;
      }
      const ref = draftVariants[draftVariants.length - 1] || { ingredients: '', steps: '' };
      draftVariants.push({ size: clean, ingredients: ref.ingredients, steps: ref.steps });
      renderVariantEditorList();
    }

    function collectDraftVariants() {
      const baseSteps = (draftVariants[0] && draftVariants[0].steps || '').trim();
      return draftVariants
        .map(v => ({
          size: String(v.size || '').trim(),
          ingredients: String(v.ingredients || '').trim(),
          steps: String(v.steps || '').trim() || baseSteps
        }))
        .filter(v => v.size);
    }

        function renderRecipeCategoriesList() {
      const listEl = document.getElementById('recipe-cat-list');
      if (!listEl) return;
      const cats = getRecipeCategories();
      listEl.innerHTML = cats.map((cat, idx) => `
        <div class="variant-editor-card flex items-center gap-1.5" data-cat-index="${idx}">
          <div class="flex flex-col gap-1 shrink-0">
            <button type="button" data-action="move-recipe-cat" data-index="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="上移" class="btn-tap glass-chip w-7 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold" style="opacity: ${idx === 0 ? '0.35' : '1'};">↑</button>
            <button type="button" data-action="move-recipe-cat" data-index="${idx}" data-dir="1" ${idx === cats.length - 1 ? 'disabled' : ''} aria-label="下移" class="btn-tap glass-chip w-7 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold" style="opacity: ${idx === cats.length - 1 ? '0.35' : '1'};">↓</button>
          </div>
          <input type="text" data-cat-input="${idx}" value="${escapeHtml(cat)}" class="glass-input flex-1 min-w-0 px-3 py-2 rounded-xl text-[13.5px] font-medium" />
          <button type="button" data-action="rename-recipe-cat" data-index="${idx}" class="btn-tap glass-chip px-2.5 py-2 rounded-xl text-[12px] font-semibold shrink-0" style="color: var(--accent-deep);">保存</button>
          ${cats.length > 1 ? `<button type="button" data-action="delete-recipe-cat" data-index="${idx}" class="btn-tap px-2.5 py-2 rounded-xl text-[12px] font-semibold shrink-0" style="color: #C81E1E; background: rgba(254, 226, 226, 0.72);">删除</button>` : ''}
        </div>
      `).join('');
    }

    function openRecipeSettingsModal() {
      const modal = document.getElementById('modal');
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');

      form.dataset.mode = 'recipe-settings';
      delete form.dataset.editId;
      title.textContent = '配方设置 · 分类管理';
      form.innerHTML = `
        <p class="text-[12.5px] leading-relaxed" style="color: var(--muted);">点 ↑ / ↓ 可调整显示顺序；默认和自定义分类都可改名，改名后已有配方会自动同步。</p>
        <div class="flex gap-2">
          <input id="new-recipe-cat-input" type="text" placeholder="输入新分类名称（如 特调气泡）" class="glass-input flex-1 min-w-0 px-3 py-2.5 rounded-xl text-[13.5px]" />
          <button type="button" data-action="add-recipe-cat" class="btn-tap glass-pill-btn px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-white shrink-0">+ 添加</button>
        </div>
        <div id="recipe-cat-list" class="space-y-2"></div>
        <button type="submit" class="btn-tap glass-chip w-full py-2.5 rounded-full text-[13.5px] font-semibold">完成</button>
      `;

      renderRecipeCategoriesList();
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

        function renderInventoryCategoriesList() {
      const listEl = document.getElementById('inv-cat-list');
      if (!listEl) return;
      const cats = getInventoryCategories();
      listEl.innerHTML = cats.map((cat, idx) => `
        <div class="variant-editor-card flex items-center gap-1.5" data-inv-cat-index="${idx}">
          <div class="flex flex-col gap-1 shrink-0">
            <button type="button" data-action="move-inv-cat" data-index="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="上移" class="btn-tap glass-chip w-7 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold" style="opacity: ${idx === 0 ? '0.35' : '1'};">↑</button>
            <button type="button" data-action="move-inv-cat" data-index="${idx}" data-dir="1" ${idx === cats.length - 1 ? 'disabled' : ''} aria-label="下移" class="btn-tap glass-chip w-7 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold" style="opacity: ${idx === cats.length - 1 ? '0.35' : '1'};">↓</button>
          </div>
          <input type="text" data-inv-cat-input="${idx}" value="${escapeHtml(cat)}" class="glass-input flex-1 min-w-0 px-3 py-2 rounded-xl text-[13.5px] font-medium" />
          <button type="button" data-action="rename-inv-cat" data-index="${idx}" class="btn-tap glass-chip px-2.5 py-2 rounded-xl text-[12px] font-semibold shrink-0" style="color: var(--accent-deep);">保存</button>
          ${cats.length > 1 ? `<button type="button" data-action="delete-inv-cat" data-index="${idx}" class="btn-tap px-2.5 py-2 rounded-xl text-[12px] font-semibold shrink-0" style="color: #C81E1E; background: rgba(254, 226, 226, 0.72);">删除</button>` : ''}
        </div>
      `).join('');
    }

