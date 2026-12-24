/**
 * views/inventory.js — 仓库视图、原料表单与仓库分类设置
 */

    function renderInventory() {
      const container = document.getElementById('view-inventory');
      if (state.inventory.length === 0) {
        container.innerHTML = `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">仓库是空的，点击右上角「新原料」入库第一项。</div>`;
        return;
      }

      const lowCount = state.inventory.filter(i => Number(i.qty) <= Number(i.minQty)).length;
      const summaryHtml = `
        <div class="grid grid-cols-2 gap-3">
          <div class="card glass p-4">
            <p class="text-[12px] font-medium" style="color: var(--muted);">原料总种类</p>
            <p class="text-[24px] font-bold tracking-tight mt-0.5">${state.inventory.length} <span class="text-[12px] font-medium" style="color: var(--muted);">种</span></p>
          </div>
          <div class="card glass p-4">
            <p class="text-[12px] font-medium" style="color: var(--muted);">库存偏低</p>
            <p class="text-[24px] font-bold tracking-tight mt-0.5" style="color: ${lowCount > 0 ? '#C81E1E' : '#1E7A50'};">${lowCount} <span class="text-[12px] font-medium" style="color: var(--muted);">项</span></p>
          </div>
        </div>
        <button type="button" data-action="copy-restock" class="btn-tap card glass w-full px-4 py-3 flex items-center justify-between gap-2 text-left">
          <div class="flex items-center gap-2.5 min-w-0 relative z-10">
            <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: ${lowCount > 0 ? 'rgba(254, 226, 226, 0.82)' : 'rgba(220, 245, 232, 0.82)'}; color: ${lowCount > 0 ? '#C81E1E' : '#1E7A50'};">
              <i data-lucide="clipboard-list" class="w-4 h-4"></i>
            </div>
            <div class="min-w-0">
              <p class="text-[13.5px] font-bold truncate">一键复制缺货补货清单</p>
              <p class="text-[11.5px] truncate" style="color: var(--muted);">${lowCount > 0 ? `已汇总 ${lowCount} 项缺货原料，可直接粘到微信` : '库存充足，暂无需要补货的原料'}</p>
            </div>
          </div>
          <span class="glass-chip relative z-10 shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-semibold" style="color: var(--accent-deep);">
            <i data-lucide="copy" class="w-3.5 h-3.5"></i> 复制
          </span>
        </button>
      `;

      const q = searchQuery.trim().toLowerCase();
      const cat = filters.inventory;
      const filteredInv = state.inventory.filter(item => {
        const isLow = Number(item.qty) <= Number(item.minQty);
        const matchCat = cat === '全部' || (cat === '仅看缺货' ? isLow : item.category === cat);
        const matchQ = !q || [item.name, item.category, item.unit].some(v => String(v || '').toLowerCase().includes(q));
        return matchCat && matchQ;
      });

      const listHtml = filteredInv.length === 0
        ? `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">没有找到匹配的原料，换个关键词或筛选试试。</div>`
        : filteredInv.map(item => {
        const isLow = Number(item.qty) <= Number(item.minQty);
        return `
          <article class="card glass p-4 flex items-center justify-between gap-3">
            <div class="min-w-0 flex-1 relative z-10">
              <div class="flex items-center gap-1.5 flex-wrap">
                <h3 class="text-[15px] font-bold truncate">${escapeHtml(item.name)}</h3>
                <span class="glass-chip text-[11px] px-2 py-0.5 rounded-full font-medium" style="color: var(--muted);">${escapeHtml(item.category)}</span>
                ${isLow ? `<span class="text-[11px] px-2 py-0.5 rounded-full font-semibold" style="background: rgba(254, 226, 226, 0.78); border: 1px solid rgba(255,255,255,0.75); color: #C81E1E;">需补货</span>` : ''}
              </div>
              <div class="flex items-center gap-2 mt-1.5 flex-wrap">
                <p class="text-[12px]" style="color: var(--muted);">警戒值：≤ ${escapeHtml(item.minQty)} ${escapeHtml(item.unit)}</p>
                <button type="button" data-action="edit-inventory" data-id="${escapeHtml(item.id)}" class="btn-tap inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full glass-chip" style="color: var(--accent-deep);">
                  <i data-lucide="pencil" class="w-3 h-3"></i> 编辑
                </button>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0 relative z-10">
              <button type="button" data-action="dec-stock" data-id="${escapeHtml(item.id)}" class="btn-tap glass-chip w-9 h-9 rounded-full flex items-center justify-center font-bold text-[16px]">−</button>
              <div class="min-w-[54px] text-center">
                <span class="text-[16px] font-bold" style="color: ${isLow ? '#C81E1E' : 'var(--ink)'};">${escapeHtml(item.qty)}</span>
                <span class="text-[11px]" style="color: var(--muted);">${escapeHtml(item.unit)}</span>
              </div>
              <button type="button" data-action="inc-stock" data-id="${escapeHtml(item.id)}" class="btn-tap glass-pill-btn w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-[16px]">+</button>
            </div>
          </article>
        `;
      }).join('');

      container.innerHTML = summaryHtml + listHtml;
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

    function openInventorySettingsModal() {
      const modal = document.getElementById('modal');
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');

      form.dataset.mode = 'inventory-settings';
      delete form.dataset.editId;
      title.textContent = '仓库设置 · 原料分类';
      form.innerHTML = `
        <p class="text-[12.5px] leading-relaxed" style="color: var(--muted);">点 ↑ / ↓ 可调整显示顺序；默认和自定义分类都可改名，改名后已有原料会自动同步。</p>
        <div class="flex gap-2">
          <input id="new-inv-cat-input" type="text" placeholder="输入新原料分类（如 鲜果类）" class="glass-input flex-1 min-w-0 px-3 py-2.5 rounded-xl text-[13.5px]" />
          <button type="button" data-action="add-inv-cat" class="btn-tap glass-pill-btn px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-white shrink-0">+ 添加</button>
        </div>
        <div id="inv-cat-list" class="space-y-2"></div>
        <button type="submit" class="btn-tap glass-chip w-full py-2.5 rounded-full text-[13.5px] font-semibold">完成</button>
      `;

      renderInventoryCategoriesList();
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    let __confirmCloseTimer = null;
    let __confirmCallback = null;


    function openInventoryModal(item) {
      const isEdit = Boolean(item);
      const modal = document.getElementById('modal');
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      const cats = [...getInventoryCategories()];
      if (isEdit && item.category && !cats.includes(item.category)) {
        cats.unshift(item.category);
      }

      form.dataset.mode = isEdit ? 'edit-inventory' : 'create';
      if (isEdit) {
        form.dataset.editId = item.id;
      } else {
        delete form.dataset.editId;
      }

      title.textContent = isEdit ? '编辑原料' : '原料入库';
      form.innerHTML = `
        <div>
          <label class="field-label">原料名称 *</label>
          <input name="name" required value="${isEdit ? escapeHtml(item.name) : ''}" placeholder="例如：茉莉花茶叶" class="glass-input w-full" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="field-label">分类</label>
            ${renderSelectShell({
              name: 'category',
              selected: isEdit ? item.category : (cats[0] || ''),
              options: cats
            })}
          </div>
          <div>
            <label class="field-label">单位</label>
            <input name="unit" required value="${isEdit ? escapeHtml(item.unit) : '袋'}" placeholder="盒/袋/瓶/个" class="glass-input w-full" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="field-label">当前数量 *</label>
            <input name="qty" type="number" min="0" step="1" required value="${isEdit ? escapeHtml(item.qty) : '10'}" class="glass-input w-full" />
          </div>
          <div>
            <label class="field-label">缺货警戒值</label>
            <input name="minQty" type="number" min="0" step="1" required value="${isEdit ? escapeHtml(item.minQty) : '3'}" class="glass-input w-full" />
          </div>
        </div>
        <div class="${isEdit ? 'grid grid-cols-3 gap-2.5 pt-1' : ''}">
          ${isEdit ? `<button type="button" data-action="delete-inventory-modal" data-id="${escapeHtml(item.id)}" class="btn-tap py-3 rounded-full text-[13.5px] font-semibold" style="color: #C81E1E; background: rgba(254, 226, 226, 0.78); border: 1px solid rgba(255, 255, 255, 0.75);">删除原料</button>` : ''}
          <button type="submit" class="btn-tap glass-pill-btn ${isEdit ? 'col-span-2' : 'w-full'} py-3 rounded-full text-[14px] font-bold text-white">${isEdit ? '保存修改' : '保存原料'}</button>
        </div>
      `;
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openEditInventoryModal(id) {
      const item = state.inventory.find(i => i.id === id);
      if (item) openInventoryModal(item);
    }

