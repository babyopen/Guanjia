/**
 * views/recipes.js — 配方视图、多杯型页签编辑器（对齐 iOS）与配方分类设置
 */

    let activeDraftVariantIndex = 0;
    let draftFavorite = false;
    let showCustomSizeRow = false;
    let snippetInputTarget = null; // 'ingredient' | 'step' | null

    const RECIPE_LABEL_RULES = [
      { kw: '冷饮版', cls: 'step-kw-cyan' },
      { kw: '冷饮', cls: 'step-kw-cyan' },
      { kw: '冰饮版', cls: 'step-kw-cyan' },
      { kw: '冰饮', cls: 'step-kw-cyan' },
      { kw: '冰沙版', cls: 'step-kw-cyan' },
      { kw: '冰沙', cls: 'step-kw-cyan' },
      { kw: '去冰版', cls: 'step-kw-blue' },
      { kw: '去冰', cls: 'step-kw-blue' },
      { kw: '少冰版', cls: 'step-kw-blue' },
      { kw: '少冰', cls: 'step-kw-blue' },
      { kw: '常温版', cls: 'step-kw-cyan' },
      { kw: '常温', cls: 'step-kw-cyan' },
      { kw: '热饮版', cls: 'step-kw-orange' },
      { kw: '热饮', cls: 'step-kw-orange' },
      { kw: '温热', cls: 'step-kw-orange' },
      { kw: '注意', cls: 'step-kw-amber' },
      { kw: '备注', cls: 'step-kw-amber' },
      { kw: '小贴士', cls: 'step-kw-green' },
      { kw: '提示', cls: 'step-kw-green' },
      { kw: '加料', cls: 'step-kw-purple' },
      { kw: '配料', cls: 'step-kw-purple' },
      { kw: '小料', cls: 'step-kw-purple' },
      { kw: '顶料', cls: 'step-kw-purple' },
      { kw: '冰糖', cls: 'step-kw-pink' },
      { kw: '糖度', cls: 'step-kw-pink' },
      { kw: '甜度', cls: 'step-kw-pink' },
      { kw: '糖浆', cls: 'step-kw-pink' },
      { kw: '茶汤', cls: 'step-kw-cyan' },
      { kw: '茶底', cls: 'step-kw-cyan' },
      { kw: '奶底', cls: 'step-kw-cyan' },
      { kw: '基底', cls: 'step-kw-cyan' },
      { kw: '餐具', cls: 'step-kw-green' },
      { kw: '包材', cls: 'step-kw-green' },
      { kw: '吸管', cls: 'step-kw-green' },
      { kw: '冰', cls: 'step-kw-cyan' },
      { kw: '热', cls: 'step-kw-orange' },
      { kw: '注', cls: 'step-kw-amber' }
    ];

    function classifyRecipeLabelClass(key) {
      const k = String(key || '').trim();
      for (let i = 0; i < RECIPE_LABEL_RULES.length; i += 1) {
        const { kw, cls } = RECIPE_LABEL_RULES[i];
        if (k === kw || k.startsWith(kw)) return cls;
      }
      return '';
    }

    function classifyRecipeBlockStyle(title) {
      const t = String(title || '').trim();
      if (t.startsWith('注') || t.startsWith('备注') || t.startsWith('提示') || t.startsWith('小贴士')) {
        return { kind: 'note', icon: 'info', cls: 'recipe-block-note' };
      }
      if (t.includes('去冰') || t.includes('少冰') || t.includes('常温')) {
        return { kind: 'noIce', icon: 'droplet', cls: 'recipe-block-noice' };
      }
      if (t.includes('冰沙') || t.includes('冰饮') || t.includes('冷') || t.includes('正常冰')) {
        return { kind: 'slush', icon: 'snowflake', cls: 'recipe-block-slush' };
      }
      if (t.includes('热') || t.includes('温')) {
        return { kind: 'hot', icon: 'flame', cls: 'recipe-block-hot' };
      }
      return { kind: 'neutral', icon: 'tag', cls: 'recipe-block-neutral' };
    }

    function splitRecipeKeyValue(line) {
      const s = String(line || '').trim();
      const m = s.match(/^([^：:]{1,8})([：:])\s*(.+)$/);
      if (!m) return null;
      return { key: m[1].trim(), sep: m[2], value: m[3].trim() };
    }

    function parseRecipeBlocks(rawText) {
      const normalized = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      const rawGroups = normalized
        .split('\n\n')
        .map(g => g.trim())
        .filter(Boolean);

      return rawGroups.map(group => {
        const lines = group.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length === 0) return { title: null, style: classifyRecipeBlockStyle(''), lines: [] };
        const first = lines[0];
        if ((first.endsWith('：') || first.endsWith(':')) && lines.length > 1) {
          const cleanTitle = first.slice(0, -1).trim();
          return {
            title: cleanTitle,
            style: classifyRecipeBlockStyle(cleanTitle),
            lines: lines.slice(1)
          };
        }
        const kv = splitRecipeKeyValue(first);
        if (kv && lines.length === 1) {
          const style = classifyRecipeBlockStyle(kv.key);
          if (style.kind !== 'neutral') {
            return { title: kv.key, style, lines: [kv.value] };
          }
        }
        return { title: null, style: classifyRecipeBlockStyle(''), lines };
      });
    }

    function getIngredientSectionHeader(line) {
      const trimmed = String(line || '').trim();
      if (!trimmed.endsWith('：') && !trimmed.endsWith(':')) return null;
      const title = trimmed.slice(0, -1).trim();
      if (!title || title.length > 8) return null;
      const style = classifyRecipeBlockStyle(title);
      if (style.kind === 'neutral') return null;
      return { title, style };
    }

    function renderRecipePillBadgeHtml(title, style, extraClass) {
      return `<span class="recipe-block-pill ${style.cls}${extraClass ? ` ${extraClass}` : ''}"><i data-lucide="${style.icon}" class="w-3 h-3 shrink-0"></i><span>${escapeHtml(title)}</span></span>`;
    }

    function renderStructuredIngredientsHtml(rawText) {
      const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
      if (!text) return '<div class="recipe-block recipe-block-neutral text-[13px]" style="color: var(--muted);">暂未填写</div>';

      const blocks = parseRecipeBlocks(text);
      return `<div class="recipe-blocks">${blocks.map(block => {
        const headerHtml = block.title
          ? `<div class="recipe-block-header">${renderRecipePillBadgeHtml(block.title, block.style)}</div>`
          : '';
        const linesHtml = block.lines.map((line, idx) => {
          const inlineHeader = getIngredientSectionHeader(line);
          if (inlineHeader) {
            return `<div class="recipe-block-header${idx > 0 ? ' is-inline-next' : ''}">${renderRecipePillBadgeHtml(inlineHeader.title, inlineHeader.style)}</div>`;
          }
          if (line.startsWith('（') || line.startsWith('(')) {
            return `<div class="recipe-ing-tip"><i data-lucide="lightbulb" class="w-3.5 h-3.5 shrink-0"></i><span>${escapeHtml(line)}</span></div>`;
          }
          const kv = splitRecipeKeyValue(line);
          if (kv) {
            return `<div class="recipe-ing-row"><span class="recipe-ing-key">${escapeHtml(kv.key)}</span><span class="recipe-ing-val">${escapeHtml(kv.value)}</span></div>`;
          }
          return `<div class="recipe-ing-plain">${escapeHtml(line)}</div>`;
        }).join('');
        return `<div class="recipe-block ${block.style.cls}">${headerHtml}<div class="recipe-ing-list">${linesHtml}</div></div>`;
      }).join('')}</div>`;
    }

    function getCustomStepHighlightRules() {
      const tags = typeof getStepSnippets === 'function' ? getStepSnippets() : [];
      const seen = new Set(RECIPE_LABEL_RULES.map(r => r.kw));
      const custom = [];
      tags.forEach(rawTag => {
        const kw = String(rawTag || '').replace(/[：:]+$/, '').trim();
        if (!kw || seen.has(kw)) return;
        seen.add(kw);
        custom.push({ kw, cls: classifyRecipeLabelClass(kw) || 'step-kw-accent' });
      });
      return custom.sort((a, b) => b.kw.length - a.kw.length);
    }

    function renderHighlightedStepsHtml(rawSteps) {
      const text = String(rawSteps || '');
      if (!text) return '';
      const allRules = [...RECIPE_LABEL_RULES, ...getCustomStepHighlightRules()];
      return text.split('\n').map(line => {
        const leadingMatch = line.match(/^(\s*)/);
        const leading = leadingMatch ? leadingMatch[1] : '';
        const rest = line.slice(leading.length);
        for (let i = 0; i < allRules.length; i += 1) {
          const { kw, cls } = allRules[i];
          if (rest.startsWith(kw + '：') || rest.startsWith(kw + ':')) {
            const sep = rest.charAt(kw.length);
            const after = rest.slice(kw.length + 1);
            return `${escapeHtml(leading)}<span class="step-kw ${cls}">${escapeHtml(kw)}${escapeHtml(sep)}</span>${escapeHtml(after)}`;
          }
        }
        return escapeHtml(line);
      }).join('\n');
    }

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
        const pillsHtml = renderPillSelector({
          label: '规格：',
          options: variants.map(v => v.size),
          active: activeVar.size,
          action: 'switch-cup-size',
          id: r.id,
          extraClass: 'cup-size-row',
          pillClass: 'cup-size-pill'
        });
        return `
          <article class="card glass">
            <div class="p-4 flex items-start justify-between gap-3 relative z-10">
              <div class="min-w-0 flex-1">
                <button type="button" data-action="toggle-recipe" data-id="${escapeHtml(r.id)}" class="w-full text-left flex items-center gap-2 flex-wrap">
                  <h3 class="text-[16px] font-bold tracking-tight truncate">${escapeHtml(r.name)}</h3>
                  <span class="glass-chip text-[11px] px-2.5 py-0.5 rounded-full font-semibold" style="color: var(--accent-deep);">${escapeHtml(r.category)}</span>
                </button>
                ${pillsHtml}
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
              <div class="px-4 pb-4 pt-3 border-t space-y-3 relative z-10" style="border-color: var(--divider);">
                <div>
                  <p class="prep-section-label mb-2"><i data-lucide="leaf" class="w-3.5 h-3.5"></i><span>原料配比（${escapeHtml(activeVar.size)}）</span></p>
                  ${renderStructuredIngredientsHtml(activeVar.ingredients)}
                </div>
                <div>
                  <p class="prep-section-label mb-2"><i data-lucide="list-ordered" class="w-3.5 h-3.5"></i><span>制作步骤</span></p>
                  <div class="text-[13.5px] leading-relaxed whitespace-pre-line px-1">${renderHighlightedStepsHtml(activeVar.steps)}</div>
                </div>
                <div class="flex justify-end gap-2 pt-1 flex-wrap">
                  <button type="button" data-action="recipe-history" data-id="${escapeHtml(r.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full" style="color: var(--muted);">
                    <i data-lucide="history" class="w-3.5 h-3.5"></i> v${getItemVersion(r)} · 历史${Array.isArray(r.revisions) && r.revisions.length > 0 ? ` (${r.revisions.length})` : ''}
                  </button>
                  <button type="button" data-action="edit-recipe" data-id="${escapeHtml(r.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full" style="color: var(--accent-deep);">
                    <i data-lucide="pencil" class="w-3.5 h-3.5"></i> 编辑配方
                  </button>
                  <button type="button" data-action="delete-recipe" data-id="${escapeHtml(r.id)}" class="btn-tap btn-danger-soft inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> 删除配方
                  </button>
                </div>
              </div>
            ` : ''}
          </article>
        `;
      }).join('');
    }

    function renderSnippetBarHtml(target) {
      const isIng = target === 'ingredient';
      const tags = isIng ? getIngredientSnippets() : getStepSnippets();
      const inputOpen = snippetInputTarget === target;
      const tagsHtml = tags.map(tag => `
        <span class="inline-flex items-center rounded-full shrink-0 glass-chip overflow-hidden" style="border-width: 1px;">
          <button type="button" data-action="insert-recipe-snippet" data-target="${target}" data-tag="${escapeHtml(tag)}" class="btn-tap px-2.5 py-1 text-[11.5px] font-semibold" style="color: var(--accent-deep);">+ ${escapeHtml(tag)}</button>
          <button type="button" data-action="remove-recipe-snippet" data-target="${target}" data-tag="${escapeHtml(tag)}" aria-label="删除标签 ${escapeHtml(tag)}" class="btn-tap pr-2 pl-0.5 py-1 text-[11px] opacity-60 hover:opacity-100" style="color: var(--muted);">×</button>
        </span>
      `).join('');

      const addInputHtml = inputOpen ? `
        <div class="flex gap-2 mt-2">
          <input id="new-snippet-input-${target}" type="text" placeholder="${isIng ? '如：少冰版' : '如：摇晃'}" class="glass-input flex-1 min-w-0 px-3 py-1.5 rounded-xl text-[12.5px]" />
          <button type="button" data-action="confirm-add-snippet" data-target="${target}" class="btn-tap glass-pill-btn px-3 py-1.5 rounded-xl text-[12px] font-semibold text-white shrink-0">添加</button>
          <button type="button" data-action="cancel-snippet-input" class="btn-tap glass-chip px-2.5 py-1.5 rounded-xl text-[12px] font-semibold shrink-0" style="color: var(--muted);">取消</button>
        </div>
      ` : '';

      return `
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          ${tagsHtml}
          <button type="button" data-action="toggle-snippet-input" data-target="${target}" aria-label="${isIng ? '添加原料配比标签' : '添加制作步骤标签'}" class="btn-tap glass-chip w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 font-bold text-[14px]" style="color: var(--accent-deep);">+</button>
        </div>
        ${addInputHtml}
      `;
    }

    function renderVariantEditorList() {
      if (draftVariants.length === 0) {
        draftVariants = [{ size: '中杯', ingredients: '', steps: '' }];
      }
      if (activeDraftVariantIndex >= draftVariants.length || activeDraftVariantIndex < 0) {
        activeDraftVariantIndex = 0;
      }

      const tabsEl = document.getElementById('variant-tabs-row');
      if (tabsEl) {
        tabsEl.innerHTML = renderPillSelector({
          options: draftVariants.map((v, idx) => ({ value: idx, label: String(v.size || '').trim() || '未命名' })),
          active: activeDraftVariantIndex,
          action: 'switch-draft-variant',
          dataAttr: 'data-index',
          pillClass: 'cup-size-pill shrink-0',
          extraClass: 'flex-nowrap'
        });
      }

      const presetsEl = document.getElementById('variant-preset-row');
      if (presetsEl) {
        const presetBtns = renderPillSelector({
          options: CUP_SIZE_PRESETS.map(p => ({ value: p, label: `+ ${p}`, disabled: draftVariants.some(v => v.size === p) })),
          active: null,
          action: 'add-preset-variant',
          pillClass: 'cup-size-pill shrink-0',
          extraClass: 'flex-nowrap'
        });
        presetsEl.innerHTML = `
          ${presetBtns}
          <button type="button" data-action="toggle-custom-variant-row" aria-label="添加自定义杯型" class="cup-size-pill shrink-0 inline-flex items-center justify-center" style="min-width: 30px; color: var(--accent-deep);">+</button>
        `;
      }

      const customRowEl = document.getElementById('custom-size-row');
      if (customRowEl) {
        customRowEl.classList.toggle('hidden', !showCustomSizeRow);
      }

      const box = document.getElementById('variant-editor-list');
      if (!box) return;
      const idx = activeDraftVariantIndex;
      const v = draftVariants[idx];
      const sizeLabel = String(v.size || '').trim() || '未命名';

      box.innerHTML = `
        <div class="variant-editor-card space-y-3" data-variant-index="${idx}">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[12px] font-semibold shrink-0" style="color: var(--muted);">当前规格名</span>
            <input type="text" data-vfield="size" data-index="${idx}" value="${escapeHtml(v.size)}" required placeholder="杯型名称（如 中杯）" class="glass-input flex-1 min-w-0 px-3 py-2 rounded-xl text-[13px] font-semibold text-right" />
            ${draftVariants.length > 1 ? `<button type="button" data-action="remove-variant" data-index="${idx}" aria-label="移除当前杯型" class="btn-tap btn-danger-soft w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>` : ''}
          </div>

          <div class="space-y-1.5">
            <p class="text-[11.5px] font-bold" style="color: var(--accent-deep);">【${escapeHtml(sizeLabel)}】原料配比 *</p>
            ${renderSnippetBarHtml('ingredient')}
            <textarea id="recipe-ingredients-textarea" data-vfield="ingredients" data-index="${idx}" rows="4" required placeholder="例如：&#10;冰沙版：&#10;冰糖：45ml&#10;茉莉：100ml&#10;加料：桑甚原浆 60ml" class="glass-input w-full px-3 py-2 rounded-xl text-[13px] leading-relaxed">${escapeHtml(v.ingredients)}</textarea>
          </div>

          <div class="space-y-1.5">
            <p class="text-[11.5px] font-bold" style="color: var(--accent-deep);">【${escapeHtml(sizeLabel)}】制作步骤（留空沿用首杯型）</p>
            ${renderSnippetBarHtml('step')}
            <textarea id="recipe-steps-textarea" data-vfield="steps" data-index="${idx}" rows="4" placeholder="例如：&#10;冰饮：纸杯中加料→摇杯加冰糖、茶汤→加冰块摇匀&#10;去冰：…&#10;注：可提前备料冷藏" class="glass-input w-full px-3 py-2 rounded-xl text-[13px] leading-relaxed">${escapeHtml(v.steps)}</textarea>
          </div>
        </div>
      `;

      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openRecipeModal(recipe) {
      const isEdit = Boolean(recipe);
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      const cats = [...getRecipeCategories()];
      if (isEdit && recipe.category && !cats.includes(recipe.category)) {
        cats.unshift(recipe.category);
      }

      draftVariants = isEdit
        ? getRecipeVariants(recipe).map(v => ({ size: v.size, ingredients: v.ingredients, steps: v.steps }))
        : [{ size: '中杯', ingredients: '', steps: '' }];
      activeDraftVariantIndex = 0;
      draftFavorite = isEdit ? Boolean(recipe.favorite) : false;
      showCustomSizeRow = false;
      snippetInputTarget = null;

      form.dataset.mode = isEdit ? 'edit-recipe' : 'create';
      if (isEdit) {
        form.dataset.editId = recipe.id;
      } else {
        delete form.dataset.editId;
      }

      title.textContent = isEdit ? '编辑配方' : '新增配方';

      form.innerHTML = `
        <div class="space-y-3">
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
          <div class="flex items-center justify-between px-3.5 py-2.5 rounded-2xl" style="background: rgba(120, 120, 128, 0.12);">
            <span class="text-[13.5px] font-semibold">标为收藏</span>
            <input id="recipe-favorite-input" type="hidden" name="favorite" value="${draftFavorite ? '1' : '0'}" />
            <button id="recipe-favorite-switch" type="button" role="switch" aria-checked="${draftFavorite ? 'true' : 'false'}" data-action="toggle-recipe-favorite" class="ios-switch ${draftFavorite ? 'is-on' : ''}">
              <span class="ios-switch-thumb"></span>
            </button>
          </div>
        </div>

        <div class="space-y-2.5">
          <p class="text-[12px] font-semibold" style="color: var(--muted);">杯型规格</p>
          <div id="variant-tabs-row" class="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"></div>
          <div id="variant-preset-row" class="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"></div>
          <div id="custom-size-row" class="hidden flex gap-2">
            <input id="custom-size-input" type="text" placeholder="自定义杯型（如 分享桶 1.5L）" class="glass-input flex-1 min-w-0 px-3 py-2 rounded-xl text-[13px]" />
            <button type="button" data-action="add-custom-variant" class="btn-tap glass-pill-btn px-3 py-2 rounded-xl text-[12.5px] font-semibold text-white shrink-0">添加</button>
            <button type="button" data-action="cancel-custom-variant-row" class="btn-tap glass-chip px-2.5 py-2 rounded-xl text-[12.5px] font-semibold shrink-0" style="color: var(--muted);">取消</button>
          </div>
          <div id="variant-editor-list"></div>
        </div>

        <div class="space-y-2 pt-1">
          <button type="submit" class="btn-tap glass-pill-btn w-full py-3 rounded-full text-[14px] font-bold text-white">${isEdit ? '保存修改' : '保存配方'}</button>
          ${isEdit ? `
            <div class="variant-editor-card space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-[12px] font-semibold" style="color: var(--muted);">版本留档（当前 v${getItemVersion(recipe)}）</span>
                <span class="text-[11px]" style="color: var(--muted);">存后变为 v${getItemVersion(recipe) + 1}</span>
              </div>
              <input id="recipe-version-note-input" type="text" placeholder="修改备注（选填，如：冰糖减 5ml）" class="glass-input w-full px-3 py-2 rounded-xl text-[12.5px]" />
              <button type="button" data-action="save-recipe-new-version" data-id="${escapeHtml(recipe.id)}" class="btn-tap glass-chip w-full py-2.5 rounded-full text-[13px] font-semibold" style="color: var(--accent-deep);">保存为新版本</button>
            </div>
            <button type="button" data-action="delete-recipe-modal" data-id="${escapeHtml(recipe.id)}" class="btn-tap btn-danger-soft w-full py-2.5 rounded-full text-[13px] font-semibold">删除配方</button>
          ` : ''}
        </div>
      `;

      renderVariantEditorList();
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openRecipeHistoryModal(id) {
      const recipe = state.recipes.find(r => r.id === id);
      if (!recipe) return;
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      if (!title || !form) return;

      const curVer = getItemVersion(recipe);
      const revisions = Array.isArray(recipe.revisions) ? recipe.revisions : [];
      form.dataset.mode = 'recipe-history';
      delete form.dataset.editId;
      title.textContent = `版本历史 · ${recipe.name}`;

      const listHtml = revisions.map(rev => {
            const previewVars = (Array.isArray(rev.variants) && rev.variants.length > 0)
              ? rev.variants
              : [{ size: rev.size || '中杯', ingredients: rev.ingredients || '', steps: rev.steps || '' }];
            const previewHtml = previewVars.map(v => `
              <div class="space-y-1">
                <p class="text-[11px] font-bold" style="color: var(--accent-deep);">【${escapeHtml(v.size)}】原料配比</p>
                <div class="recipe-ingredients-box text-[12.5px] rounded-xl p-2.5 whitespace-pre-line">${escapeHtml(v.ingredients || '暂未填写')}</div>
                ${String(v.steps || '').trim() ? `
                  <p class="text-[11px] font-bold pt-1" style="color: var(--accent-deep);">【${escapeHtml(v.size)}】制作步骤</p>
                  <div class="recipe-ingredients-box text-[12.5px] rounded-xl p-2.5 whitespace-pre-line">${escapeHtml(v.steps)}</div>
                ` : ''}
              </div>
            `).join('');
            return `
              <div class="variant-editor-card space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="text-[14px] font-bold">v${rev.version}</span>
                      <span class="glass-chip text-[10.5px] px-2 py-0.5 rounded-full" style="color: var(--muted);">${rev.source === 'restore' ? '回滚备份' : '手动保存'}</span>
                    </div>
                    ${rev.note ? `<p class="text-[12.5px] mt-1">${escapeHtml(rev.note)}</p>` : ''}
                    <p class="text-[11px] mt-0.5" style="color: var(--muted);">${escapeHtml(rev.savedAt || '')}</p>
                  </div>
                  <button type="button" data-action="toggle-rev-preview" data-rev="${escapeHtml(rev.id)}" class="btn-tap glass-chip px-2.5 py-1 rounded-full text-[11.5px] font-semibold shrink-0" style="color: var(--muted);">查看</button>
                </div>
                <div id="rev-preview-${escapeHtml(rev.id)}" class="hidden pt-2 border-t space-y-2" style="border-color: var(--divider);">
                  ${previewHtml}
                  <div class="flex justify-end pt-1">
                    <button type="button" data-action="restore-recipe-rev" data-id="${escapeHtml(recipe.id)}" data-rev="${escapeHtml(rev.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-semibold" style="color: var(--accent-deep);">
                      <i data-lucide="undo-2" class="w-3.5 h-3.5"></i> 恢复此版本
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join('');

      const headerHtml = `
        <div class="variant-editor-card flex items-center justify-between">
          <div>
            <div class="flex items-center gap-1.5">
              <span class="text-[15px] font-bold">v${curVer}</span>
              <span class="glass-chip text-[10.5px] px-2 py-0.5 rounded-full font-semibold" style="color: var(--accent-deep);">使用中</span>
            </div>
            <p class="text-[12px] mt-0.5" style="color: var(--muted);">${escapeHtml(recipe.category)} · ${getRecipeVariants(recipe).length} 种杯型</p>
          </div>
          <span class="text-[11.5px]" style="color: var(--muted);">共 ${revisions.length} 条快照</span>
        </div>`;
      form.innerHTML = renderHistoryModalBody({
        headerHtml,
        emptyText: '暂无历史版本，在「编辑配方」里点击「保存为新版本」即可留档。',
        itemsHtml: listHtml
      });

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
      activeDraftVariantIndex = draftVariants.length - 1;
      showCustomSizeRow = false;
      renderVariantEditorList();
    }

    function insertRecipeSnippet(tag, isIngredient) {
      const idx = activeDraftVariantIndex;
      if (!draftVariants[idx]) return;
      if (isIngredient) {
        const cur = String(draftVariants[idx].ingredients || '');
        draftVariants[idx].ingredients = !cur
          ? `${tag}\n`
          : (cur.endsWith('\n') ? `${cur}\n${tag}\n` : `${cur}\n\n${tag}\n`);
      } else {
        const cur = String(draftVariants[idx].steps || '');
        draftVariants[idx].steps = !cur
          ? `${tag}`
          : (cur.endsWith('\n') ? `${cur}${tag}` : `${cur}\n${tag}`);
      }
      const taId = isIngredient ? 'recipe-ingredients-textarea' : 'recipe-steps-textarea';
      const ta = document.getElementById(taId);
      if (ta) {
        ta.value = isIngredient ? draftVariants[idx].ingredients : draftVariants[idx].steps;
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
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
      listEl.innerHTML = renderDraggableCategoryList({
        categories: cats,
        indexAttr: 'data-cat-index',
        inputAttr: 'data-cat-input',
        renameAction: 'rename-recipe-cat',
        deleteAction: 'delete-recipe-cat'
      });
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openRecipeSettingsModal() {
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');

      form.dataset.mode = 'recipe-settings';
      delete form.dataset.editId;
      title.textContent = '配方设置 · 分类管理';
      form.innerHTML = `
        <p class="text-[12.5px] leading-relaxed" style="color: var(--muted);">按住卡片或左侧手柄上下拖动可调整顺序；默认和自定义分类都可改名，改名后已有配方会自动同步。</p>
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
