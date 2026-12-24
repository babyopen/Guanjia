/**
 * app.js — 视图渲染、弹窗表单与交互事件
 * --------------------------------------------------
 * 负责将 store.js 的状态渲染为 iOS 27 液态玻璃界面，
 * 并处理所有按钮点击、搜索筛选、表单提交与 JSON 导入。
 */

function escapeHtml(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function renderSelectShell({ id = '', name = '', options = [], selected = '', compact = false } = {}) {
      const safeSelected = String(selected ?? '');
      const match = options.find(opt => {
        const val = typeof opt === 'object' ? String(opt.value) : String(opt);
        return val === safeSelected;
      }) || options[0];
      const currentLabel = match
        ? (typeof match === 'object' ? match.label : match)
        : '';
      const optsHtml = options.map(opt => {
        const val = typeof opt === 'object' ? String(opt.value) : String(opt);
        const label = typeof opt === 'object' ? opt.label : opt;
        return `<option value="${escapeHtml(val)}"${val === safeSelected ? ' selected' : ''}>${escapeHtml(label)}</option>`;
      }).join('');
      const idAttr = id ? ` id="${escapeHtml(id)}"` : '';
      const nameAttr = name ? ` name="${escapeHtml(name)}"` : '';
      return `<div class="glass-input select-shell${compact ? ' is-compact' : ''}"><span class="select-shell-label">${escapeHtml(currentLabel)}</span><svg class="select-shell-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg><select${idAttr}${nameAttr}>${optsHtml}</select></div>`;
    }

    document.addEventListener('change', (e) => {
      const sel = e.target;
      if (sel && sel.tagName === 'SELECT' && sel.parentElement && sel.parentElement.classList.contains('select-shell')) {
        const labelEl = sel.parentElement.querySelector('.select-shell-label');
        const chosen = sel.options[sel.selectedIndex];
        if (labelEl && chosen) {
          labelEl.textContent = chosen.textContent;
        }
      }
    });

    let draftAvatar = '';

    function sanitizeAvatarUrl(src) {
      const val = String(src || '').trim();
      return /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(val) ? val : '';
    }

    function renderAvatarContent(acc) {
      const safeAvatar = sanitizeAvatarUrl(acc && acc.avatar);
      if (safeAvatar) {
        return `<img src="${safeAvatar}" alt="头像" class="w-full h-full object-cover" />`;
      }
      return escapeHtml(((acc && acc.userName) || '茶').slice(0, 1));
    }

    function showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(window.__toastTimer);
      window.__toastTimer = setTimeout(() => {
        el.classList.add('hidden');
      }, 2200);
    }

    

    function renderFilterBar() {
      const bar = document.getElementById('filter-bar');
      const searchInput = document.getElementById('search-input');
      const clearBtn = document.getElementById('search-clear');

      if (activeTab === 'recipes') {
        searchInput.placeholder = '搜索饮品名、原料或制作步骤...';
      } else if (activeTab === 'inventory') {
        searchInput.placeholder = '搜索原料名或分类...';
      } else if (activeTab === 'kb') {
        searchInput.placeholder = '搜索 SOP 标题、分类或正文...';
      } else {
        searchInput.placeholder = '搜索批次名、保存方式或备注...';
      }
      clearBtn.classList.toggle('hidden', !searchQuery);

      const options = activeTab === 'recipes'
        ? ['全部', '仅看收藏', ...getRecipeCategories()]
        : (activeTab === 'inventory'
          ? ['全部', '仅看缺货', ...getInventoryCategories()]
          : (activeTab === 'kb'
            ? ['全部', ...DEFAULT_SOP_CATEGORIES]
            : (FILTER_OPTIONS[activeTab] || ['全部'])));
      const current = filters[activeTab] || '全部';
      bar.innerHTML = options.map(opt => {
        const isActive = opt === current;
        return `<button type="button" data-filter="${escapeHtml(opt)}" class="filter-pill btn-tap ${isActive ? 'is-active' : ''}">${escapeHtml(opt)}</button>`;
      }).join('');
    }

    

    function updateBadgesAndHeader() {
      const warnDays = getWarnDays();
      const lowStockCount = state.inventory.filter(item => Number(item.qty) <= Number(item.minQty)).length;
      const alertExpiryCount = state.batches.filter(b => {
        const d = getDaysLeft(b.expiryDate);
        return d !== null && d <= warnDays;
      }).length;

      const invBadge = document.getElementById('badge-inventory');
      if (lowStockCount > 0) {
        invBadge.textContent = lowStockCount;
        invBadge.classList.remove('hidden');
      } else {
        invBadge.classList.add('hidden');
      }

      const expBadge = document.getElementById('badge-expiry');
      if (alertExpiryCount > 0) {
        expBadge.textContent = alertExpiryCount;
        expBadge.classList.remove('hidden');
      } else {
        expBadge.classList.add('hidden');
      }

      const subtitle = document.getElementById('header-subtitle');
      const addBtn = document.getElementById('add-btn');
      const addBtnText = document.getElementById('add-btn-text');
      const addBtnIcon = addBtn.querySelector('i');
      const kbEntryBtn = document.getElementById('kb-entry-btn');
      const clearAiBtn = document.getElementById('clear-ai-btn');
      const logoIcon = document.getElementById('header-logo-icon');

      if (kbEntryBtn) kbEntryBtn.classList.toggle('hidden', activeTab !== 'recipes');
      if (clearAiBtn) clearAiBtn.classList.toggle('hidden', activeTab !== 'ai' || aiMessages.length === 0);
      if (logoIcon) logoIcon.setAttribute('data-lucide', activeTab === 'ai' ? 'sparkles' : (activeTab === 'kb' ? 'library' : 'cup-soda'));

      if (activeTab === 'recipes') {
        const favCount = state.recipes.filter(r => Boolean(r.favorite)).length;
        subtitle.textContent = `奶茶配方 · 共 ${state.recipes.length} 款${favCount > 0 ? ` · 收藏 ${favCount}` : ''}`;
        addBtnText.textContent = '新配方';
        addBtn.classList.remove('hidden');
        if (addBtnIcon) addBtnIcon.setAttribute('data-lucide', 'plus');
      } else if (activeTab === 'inventory') {
        subtitle.textContent = `仓库原料 · 缺货预警 ${lowStockCount} 项`;
        addBtnText.textContent = '新原料';
        addBtn.classList.remove('hidden');
        if (addBtnIcon) addBtnIcon.setAttribute('data-lucide', 'plus');
      } else if (activeTab === 'expiry') {
        subtitle.textContent = `效期提醒 · 临期/过期 ${alertExpiryCount} 项`;
        addBtnText.textContent = '记效期';
        addBtn.classList.remove('hidden');
        if (addBtnIcon) addBtnIcon.setAttribute('data-lucide', 'plus');
      } else if (activeTab === 'kb') {
        subtitle.textContent = `SOP 知识库 · 共 ${getSopDocs().length} 篇`;
        addBtnText.textContent = '新文档';
        addBtn.classList.remove('hidden');
        if (addBtnIcon) addBtnIcon.setAttribute('data-lucide', 'plus');
      } else if (activeTab === 'ai') {
        subtitle.textContent = 'AI 助手 · 本地实时读取门店数据';
        addBtn.classList.add('hidden');
      } else {
        subtitle.textContent = state.account.loggedIn ? `${state.account.storeName} · ${state.account.role}` : '未登录 · 点击卡片登录';
        addBtn.classList.add('hidden');
      }

      document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.tab === activeTab);
      });

      const navWrap = document.getElementById('bottom-nav-wrap');
      if (navWrap) {
        navWrap.classList.toggle('is-ai-mode', activeTab === 'ai');
      }
      const backIcon = document.getElementById('ai-back-icon');
      if (backIcon) {
        const iconMap = {
          recipes: 'book-open',
          inventory: 'package',
          expiry: 'calendar-clock',
          profile: 'user-round',
          kb: 'library'
        };
        backIcon.setAttribute('data-lucide', iconMap[lastMainTab] || 'book-open');
      }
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

    function renderExpiry() {
      const container = document.getElementById('view-expiry');
      if (state.batches.length === 0) {
        container.innerHTML = `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">暂无效期记录，点击右上角「记效期」添加。</div>`;
        return;
      }

      const sorted = [...state.batches].sort((a, b) => {
        const da = getDaysLeft(a.expiryDate);
        const db = getDaysLeft(b.expiryDate);
        if (da === null && db === null) return 0;
        if (da === null) return 1;
        if (db === null) return -1;
        return da - db;
      });
      const warnDays = getWarnDays();
      let expiredCount = 0;
      let soonCount = 0;
      let safeCount = 0;
      sorted.forEach(b => {
        const d = getDaysLeft(b.expiryDate);
        if (d === null) return;
        if (d < 0) expiredCount++;
        else if (d <= warnDays) soonCount++;
        else safeCount++;
      });

      const summaryHtml = `
        <div class="grid grid-cols-3 gap-2.5">
          <div class="card glass p-3.5 text-center">
            <p class="text-[11px] font-medium" style="color: var(--muted);">已过期</p>
            <p class="text-[22px] font-bold mt-0.5" style="color: #C81E1E;">${expiredCount}</p>
          </div>
          <div class="card glass p-3.5 text-center">
            <p class="text-[11px] font-medium" style="color: var(--muted);">临期 ≤${warnDays}天</p>
            <p class="text-[22px] font-bold mt-0.5" style="color: #B45309;">${soonCount}</p>
          </div>
          <div class="card glass p-3.5 text-center">
            <p class="text-[11px] font-medium" style="color: var(--muted);">正常</p>
            <p class="text-[22px] font-bold mt-0.5" style="color: #1E7A50;">${safeCount}</p>
          </div>
        </div>
      `;

      const q = searchQuery.trim().toLowerCase();
      const statusFilter = filters.expiry;
      const filteredBatches = sorted.filter(b => {
        const d = getDaysLeft(b.expiryDate);
        const matchStatus =
          statusFilter === '全部' ||
          (d !== null && statusFilter === '已过期' && d < 0) ||
          (d !== null && statusFilter === '临期' && d >= 0 && d <= warnDays) ||
          (d !== null && statusFilter === '正常' && d > warnDays);
        const matchQ = !q || [b.name, b.storage, b.note, b.expiryDate].some(v => String(v || '').toLowerCase().includes(q));
        return matchStatus && matchQ;
      });

      const listHtml = filteredBatches.length === 0
        ? `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">没有找到匹配的效期批次。</div>`
        : filteredBatches.map(b => {
        const days = getDaysLeft(b.expiryDate);
        let statusText = days === null ? '日期异常' : `剩 ${days} 天`;
        let badgeBg = days === null ? 'rgba(229, 231, 235, 0.80)' : 'rgba(220, 245, 232, 0.78)';
        let badgeColor = days === null ? '#4B5563' : '#1E7A50';
        if (days !== null && days < 0) {
          statusText = `已过期 ${Math.abs(days)} 天`;
          badgeBg = 'rgba(254, 226, 226, 0.80)';
          badgeColor = '#C81E1E';
        } else if (days === 0) {
          statusText = '今天到期';
          badgeBg = 'rgba(255, 237, 213, 0.84)';
          badgeColor = '#B45309';
        } else if (days !== null && days <= warnDays) {
          statusText = `剩 ${days} 天`;
          badgeBg = 'rgba(255, 237, 213, 0.84)';
          badgeColor = '#B45309';
        }

        return `
          <article class="card glass p-4 space-y-2.5">
            <div class="flex items-start justify-between gap-2 relative z-10">
              <div class="min-w-0">
                <h3 class="text-[15px] font-bold truncate">${escapeHtml(b.name)}</h3>
                <p class="text-[12px] mt-0.5" style="color: var(--muted);">到期日：${escapeHtml(b.expiryDate)} · ${escapeHtml(b.storage)}</p>
              </div>
              <span class="shrink-0 text-[12px] font-semibold px-2.5 py-1 rounded-full" style="background: ${badgeBg}; border: 1px solid rgba(255,255,255,0.75); color: ${badgeColor};">${statusText}</span>
            </div>
            <div class="flex items-center justify-between gap-2 pt-2.5 border-t relative z-10" style="border-color: rgba(255, 255, 255, 0.62);">
              <p class="text-[12px] truncate min-w-0 flex-1" style="color: var(--muted);">${escapeHtml(b.note || '无备注')}</p>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-action="print-expiry" data-id="${escapeHtml(b.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-1.5 rounded-full" style="color: var(--accent-deep);">
                  <i data-lucide="printer" class="w-3.5 h-3.5"></i> 打印
                </button>
                <button type="button" data-action="edit-expiry" data-id="${escapeHtml(b.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-1.5 rounded-full" style="color: var(--accent-deep);">
                  <i data-lucide="pencil" class="w-3.5 h-3.5"></i> 编辑
                </button>
                <button type="button" data-action="remove-batch" data-id="${escapeHtml(b.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full" style="color: var(--ink);">
                  <i data-lucide="check" class="w-3.5 h-3.5"></i> 已消耗/废弃
                </button>
              </div>
            </div>
          </article>
        `;
      }).join('');

      container.innerHTML = summaryHtml + listHtml;
    }

    function renderProfile() {
      const container = document.getElementById('view-profile');
      const acc = state.account || DEFAULT_STATE.account;
      const warnDays = getWarnDays();
      const animOn = state.settings.ambientAnim !== false;

      const accountCard = acc.loggedIn
        ? `
          <button type="button" data-action="edit-account" class="card glass-strong p-4 w-full text-left btn-tap flex items-center gap-3.5 relative">
            <div class="glass-icon-badge w-14 h-14 rounded-full flex items-center justify-center text-white text-xl font-bold shrink-0 overflow-hidden relative z-10">${renderAvatarContent(acc)}</div>
            <div class="min-w-0 flex-1 relative z-10">
              <div class="flex items-center gap-2 flex-wrap">
                <h2 class="text-[17px] font-bold truncate">${escapeHtml(acc.userName)}</h2>
                <span class="glass-chip text-[11px] px-2 py-0.5 rounded-full font-semibold" style="color: var(--accent-deep);">${escapeHtml(acc.role)}</span>
              </div>
              <p class="text-[12.5px] truncate mt-0.5" style="color: var(--muted);">${escapeHtml(acc.storeName)}</p>
              <p class="text-[11.5px] truncate mt-0.5" style="color: var(--muted);">账号：${escapeHtml(acc.phone || '未绑定')}</p>
            </div>
            <i data-lucide="chevron-right" class="w-5 h-5 shrink-0 relative z-10" style="color: var(--muted);"></i>
          </button>
        `
        : `
          <div class="card glass-strong p-5 text-center space-y-3">
            <div class="w-14 h-14 mx-auto rounded-full flex items-center justify-center glass-chip relative z-10" style="color: var(--muted);">
              <i data-lucide="user-round" class="w-7 h-7"></i>
            </div>
            <div class="relative z-10">
              <h2 class="text-[16px] font-bold">当前未登录</h2>
              <p class="text-[12px] mt-1" style="color: var(--muted);">登录后可显示门店与员工身份，便于交接班管理。</p>
            </div>
            <button type="button" data-action="open-login" class="btn-tap glass-pill-btn relative z-10 w-full py-2.5 rounded-full text-[14px] font-bold text-white">立即登录 / 绑定门店</button>
          </div>
        `;

      const statsCard = `
        <div class="grid grid-cols-3 gap-2.5">
          <div class="card glass p-3.5 text-center">
            <p class="text-[11px] font-medium" style="color: var(--muted);">配方数</p>
            <p class="text-[20px] font-bold mt-0.5">${state.recipes.length}</p>
          </div>
          <div class="card glass p-3.5 text-center">
            <p class="text-[11px] font-medium" style="color: var(--muted);">原料种数</p>
            <p class="text-[20px] font-bold mt-0.5">${state.inventory.length}</p>
          </div>
          <div class="card glass p-3.5 text-center">
            <p class="text-[11px] font-medium" style="color: var(--muted);">效期批次</p>
            <p class="text-[20px] font-bold mt-0.5">${state.batches.length}</p>
          </div>
        </div>
      `;

      const generalSettingsGroup = `
        <div class="profile-group-general space-y-1.5">
          <p class="profile-section-title">常规与外观</p>
          <div class="card glass overflow-hidden">
            <div class="settings-row relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(224, 231, 255, 0.85); color: #4338CA;">
                  <i data-lucide="contrast" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">外观主题</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">${getThemeMode() === 'auto' ? '自适应系统浅色 / 深色' : (getThemeMode() === 'dark' ? '已固定为深色液态玻璃' : '已固定为浅色液态玻璃')}</p>
                </div>
              </div>
              ${renderSelectShell({
                id: 'setting-theme-mode',
                compact: true,
                selected: getThemeMode(),
                options: [
                  { value: 'auto', label: '跟随系统' },
                  { value: 'light', label: '浅色' },
                  { value: 'dark', label: '深色' }
                ]
              })}
            </div>

            <div class="settings-row relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(255, 237, 213, 0.85); color: #B45309;">
                  <i data-lucide="bell-ring" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">临期提醒阈值</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">到期前 ${warnDays} 天标为临期并亮角标</p>
                </div>
              </div>
              ${renderSelectShell({
                id: 'setting-warn-days',
                compact: true,
                selected: String(warnDays),
                options: [
                  { value: '1', label: '提前 1 天' },
                  { value: '2', label: '提前 2 天' },
                  { value: '3', label: '提前 3 天' },
                  { value: '5', label: '提前 5 天' },
                  { value: '7', label: '提前 7 天' }
                ]
              })}
            </div>

            <div class="settings-row relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(220, 245, 232, 0.85); color: #1E7A50;">
                  <i data-lucide="sparkles" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">柔光背景流动</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">关闭后背景静止，更加省电</p>
                </div>
              </div>
              <button type="button" data-action="toggle-ambient" class="ios-switch ${animOn ? 'is-on' : ''}" aria-label="切换柔光背景流动">
                <div class="ios-switch-thumb"></div>
              </button>
            </div>

            <div class="settings-row relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(252, 231, 243, 0.85); color: #BE185D;">
                  <i data-lucide="image" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">自定义背景图</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">${sanitizeAvatarUrl(state.settings && state.settings.customBg) ? '已启用本地背景图，自动柔光提可读性' : '上传图片作为全局液态玻璃背景'}</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${sanitizeAvatarUrl(state.settings && state.settings.customBg) ? `<button type="button" data-action="clear-bg-image" class="btn-tap glass-chip px-2.5 py-1.5 rounded-full text-[12px] font-semibold" style="color: var(--muted);">恢复默认</button>` : ''}
                <button type="button" data-action="pick-bg-image" class="btn-tap glass-chip px-2.5 py-1.5 rounded-full text-[12px] font-semibold" style="color: var(--accent-deep);">选择图片</button>
              </div>
            </div>
          </div>
        </div>
      `;

      const categorySettingsGroup = `
        <div class="profile-group-category space-y-1.5">
          <p class="profile-section-title">分类设置</p>
          <div class="card glass overflow-hidden">
            <button type="button" data-action="open-recipe-settings" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(243, 229, 216, 0.88); color: var(--accent-deep);">
                  <i data-lucide="tags" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">配方设置</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">自定义配方分类与默认分类名称（共 ${getRecipeCategories().length} 个）</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>

            <button type="button" data-action="open-inventory-settings" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(209, 250, 229, 0.85); color: #047857;">
                  <i data-lucide="boxes" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">仓库设置</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">自定义原料分类与默认分类名称（共 ${getInventoryCategories().length} 个）</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>
          </div>
        </div>
      `;

      const printerCfg = getPrinterSettings();
      const printerReady = Boolean(printerCfg.user && printerCfg.ukey && printerCfg.sn);
      const printerSubtitle = printerReady
        ? `SN ${escapeHtml(printerCfg.sn)} · ${escapeHtml(printerCfg.paperWidth)}×${escapeHtml(printerCfg.paperHeight)}mm · 默认 ${escapeHtml(printerCfg.copies)} 份`
        : '未配置飞鹅云标签打印机，点击绑定 USER / UKEY / SN';

      const printerGroup = `
        <div class="profile-group-printer space-y-1.5">
          <p class="profile-section-title">打印与设备</p>
          <div class="card glass overflow-hidden">
            <button type="button" data-action="open-printer-settings" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(254, 243, 199, 0.88); color: #B45309;">
                  <i data-lucide="printer" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">飞鹅标签打印机</p>
                  <p class="text-[11.5px] truncate" style="color: var(--muted);">${printerSubtitle}</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="glass-chip px-2 py-0.5 rounded-full text-[11px] font-semibold" style="color: ${printerReady ? '#1E7A50' : 'var(--muted)'};">${printerReady ? '已配置' : '未配置'}</span>
                <i data-lucide="chevron-right" class="w-4 h-4" style="color: var(--muted);"></i>
              </div>
            </button>
          </div>
        </div>
      `;

      const dataSettingsGroup = `
        <div class="profile-group-data space-y-1.5">
          <p class="profile-section-title">数据管理</p>
          <div class="card glass overflow-hidden">
            <button type="button" data-action="export-data" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(219, 234, 254, 0.85); color: #1D4ED8;">
                  <i data-lucide="download" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">导出数据备份</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">下载 JSON 文件保存到设备</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>

            <button type="button" data-action="import-data" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(237, 233, 254, 0.85); color: #6D28D9;">
                  <i data-lucide="upload" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">恢复数据备份</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">选择之前导出的 JSON 文件</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>

            <button type="button" data-action="confirm-reset" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(254, 226, 226, 0.85); color: #C81E1E;">
                  <i data-lucide="rotate-ccw" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold" style="color: #C81E1E;">重置为示例数据</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">清空当前改动并恢复初始演示内容</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>
          </div>
        </div>
      `;

      const aboutGroup = `
        <div class="profile-group-about space-y-1.5">
          <p class="profile-section-title">关于</p>
          <div class="card glass overflow-hidden">
            <div class="settings-row relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(243, 229, 216, 0.88); color: var(--accent-deep);">
                  <i data-lucide="info" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">茶铺管家</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">本地优先 · Liquid Glass 界面</p>
                </div>
              </div>
              <span class="glass-chip shrink-0 px-2.5 py-1 rounded-full text-[12px] font-semibold" style="color: var(--accent-deep);">v${escapeHtml(APP_VERSION)}</span>
            </div>

            <button type="button" data-action="check-update" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(220, 245, 232, 0.85); color: #1E7A50;">
                  <i data-lucide="refresh-cw" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">检查更新</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">当前版本 v${escapeHtml(APP_VERSION)}（更新于 ${escapeHtml(APP_BUILD_DATE)}）</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>
          </div>
        </div>
      `;

      const toolsGroup = `
        <div class="profile-group-tools space-y-1.5">
          <p class="profile-section-title">门店工具</p>
          <div class="card glass overflow-hidden">
            <button type="button" data-action="open-kb" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(254, 243, 199, 0.88); color: #B45309;">
                  <i data-lucide="library" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">SOP 知识库</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">泡茶、备料、清洁消毒与新人培训规范（共 ${getSopDocs().length} 篇）</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>

            <button type="button" data-action="open-ai" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="background: rgba(237, 233, 254, 0.88); color: #6D28D9;">
                  <i data-lucide="sparkles" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">AI 门店助手</p>
                  <p class="text-[11.5px]" style="color: var(--muted);">随时查询配方、缺货清单、临期批次与 SOP 流程</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>
          </div>
        </div>
      `;

      const profileHintNote = `
        <p class="profile-hint-note text-[11.5px] px-2 leading-relaxed" style="color: var(--muted);">
          提示：当前版本所有登录信息与业务数据均保存在本机浏览器中（演示模式，无云端密码校验）。后续接入云端后即可支持多台手机实时同步。
        </p>
      `;

      container.innerHTML = accountCard + statsCard + toolsGroup + generalSettingsGroup + categorySettingsGroup + printerGroup + dataSettingsGroup + aboutGroup + profileHintNote;

      const themeSelect = document.getElementById('setting-theme-mode');
      if (themeSelect) {
        themeSelect.addEventListener('change', (e) => {
          const mode = e.target.value;
          state.settings.themeMode = (mode === 'light' || mode === 'dark') ? mode : 'auto';
          saveState();
          applyTheme();
          render();
          const label = state.settings.themeMode === 'auto' ? '跟随系统' : (state.settings.themeMode === 'dark' ? '深色模式' : '浅色模式');
          showToast(`外观已切换为：${label}`);
        });
      }

      const warnSelect = document.getElementById('setting-warn-days');
      if (warnSelect) {
        warnSelect.addEventListener('change', (e) => {
          state.settings.expiryWarningDays = Number(e.target.value) || 2;
          saveState();
          render();
          showToast(`已设为到期前 ${state.settings.expiryWarningDays} 天提醒`);
        });
      }
    }

    function updateAvatarPreview(userNameFallback) {
      const box = document.getElementById('account-avatar-preview');
      const clearBtn = document.getElementById('clear-avatar-btn');
      const safeAvatar = sanitizeAvatarUrl(draftAvatar);
      if (box) {
        if (safeAvatar) {
          box.innerHTML = `<img src="${safeAvatar}" alt="头像预览" class="w-full h-full object-cover" />`;
        } else {
          box.textContent = String(userNameFallback || '茶').slice(0, 1);
        }
      }
      if (clearBtn) {
        clearBtn.classList.toggle('hidden', !safeAvatar);
      }
    }

    function openAccountModal(mode) {
      const isEdit = mode !== 'login';
      const modal = document.getElementById('modal');
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      const acc = state.account || DEFAULT_STATE.account;

      draftAvatar = sanitizeAvatarUrl(acc.avatar);
      form.dataset.mode = 'account';
      title.textContent = isEdit ? '编辑资料' : '登录 / 绑定门店';
      form.innerHTML = `
        <div class="flex items-center gap-3.5 p-3 rounded-2xl" style="background: rgba(255, 255, 255, 0.24); border: 1px solid rgba(255, 255, 255, 0.36);">
          <div id="account-avatar-preview" class="glass-icon-badge w-16 h-16 rounded-full flex items-center justify-center text-white text-2xl font-bold shrink-0 overflow-hidden">${renderAvatarContent({ userName: acc.userName, avatar: draftAvatar })}</div>
          <div class="flex-1 min-w-0 space-y-1.5">
            <p class="text-[13px] font-semibold">自定义头像</p>
            <div class="flex items-center gap-2 flex-wrap">
              <button type="button" data-action="pick-avatar" class="btn-tap glass-chip px-3 py-1.5 rounded-full text-[12px] font-semibold" style="color: var(--accent-deep);">选择图片</button>
              <button id="clear-avatar-btn" type="button" data-action="clear-avatar" class="btn-tap glass-chip px-3 py-1.5 rounded-full text-[12px] font-semibold ${draftAvatar ? '' : 'hidden'}" style="color: var(--muted);">恢复默认</button>
            </div>
            <input id="avatar-file-input" type="file" accept="image/*" class="hidden" />
          </div>
        </div>
        <div>
          <label class="block text-[12px] font-semibold mb-1.5" style="color: var(--muted);">门店名称 *</label>
          <input name="storeName" required value="${escapeHtml(acc.storeName || '')}" placeholder="例如：南岸奶茶铺" class="glass-input w-full px-3.5 py-2.5 rounded-2xl text-[14px]" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="field-label">员工昵称 *</label>
            <input id="account-username-input" name="userName" required value="${escapeHtml(acc.userName || '')}" placeholder="例如：小茶" class="glass-input w-full" />
          </div>
          <div>
            <label class="field-label">角色</label>
            ${renderSelectShell({
              name: 'role',
              selected: acc.role,
              options: ['店长', '调茶师', '仓管员', '兼职']
            })}
          </div>
        </div>
        <div>
          <label class="block text-[12px] font-semibold mb-1.5" style="color: var(--muted);">手机号 / 员工账号</label>
          <input name="phone" value="${escapeHtml(acc.phone || '')}" placeholder="例如：138****6620" class="glass-input w-full px-3.5 py-2.5 rounded-2xl text-[14px]" />
        </div>
        <div class="${isEdit ? 'grid grid-cols-3 gap-2.5 pt-1' : ''}">
          ${isEdit ? `<button type="button" data-action="logout-modal" class="btn-tap py-3 rounded-full text-[13.5px] font-semibold flex items-center justify-center gap-1" style="color: #C81E1E; background: rgba(254, 226, 226, 0.78); border: 1px solid rgba(255, 255, 255, 0.75);">退出登录</button>` : ''}
          <button type="submit" class="btn-tap glass-pill-btn ${isEdit ? 'col-span-2' : 'w-full'} py-3 rounded-full text-[14px] font-bold text-white">${isEdit ? '保存资料' : '确认登录'}</button>
        </div>
      `;

      const fileInput = document.getElementById('avatar-file-input');
      if (fileInput) {
        fileInput.addEventListener('change', (ev) => {
          const file = ev.target.files && ev.target.files[0];
          if (!file || !file.type.startsWith('image/')) {
            showToast('请选择图片文件');
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const size = 160;
              const canvas = document.createElement('canvas');
              canvas.width = size;
              canvas.height = size;
              const ctx = canvas.getContext('2d');
              const minSide = Math.min(img.width, img.height);
              const sx = (img.width - minSide) / 2;
              const sy = (img.height - minSide) / 2;
              ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
              draftAvatar = sanitizeAvatarUrl(canvas.toDataURL('image/jpeg', 0.82));
              const nameInput = document.getElementById('account-username-input');
              updateAvatarPreview(nameInput ? nameInput.value : acc.userName);
              showToast('头像已选取，记得点击保存资料');
            };
            img.onerror = () => {
              showToast('图片读取失败，请换一张');
            };
            img.src = String(reader.result || '');
          };
          reader.readAsDataURL(file);
        });
      }

      const nameInput = document.getElementById('account-username-input');
      if (nameInput) {
        nameInput.addEventListener('input', () => {
          if (!sanitizeAvatarUrl(draftAvatar)) {
            updateAvatarPreview(nameInput.value);
          }
        });
      }

      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    let draftVariants = [];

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

    function openConfirmDialog({ title = '确认操作', message = '确定要继续吗？', confirmText = '确认', cancelText = '取消', icon = 'alert-triangle', onConfirm = null } = {}) {
      const modal = document.getElementById('confirm-modal');
      if (!modal) {
        if (typeof onConfirm === 'function') onConfirm();
        return;
      }
      const titleEl = document.getElementById('confirm-title');
      const msgEl = document.getElementById('confirm-message');
      const okBtn = document.getElementById('confirm-ok-btn');
      const cancelBtn = document.getElementById('confirm-cancel-btn');
      const iconEl = document.getElementById('confirm-icon');
      if (titleEl) titleEl.textContent = title;
      if (msgEl) msgEl.textContent = message;
      if (okBtn) okBtn.textContent = confirmText;
      if (cancelBtn) cancelBtn.textContent = cancelText;
      if (iconEl) iconEl.setAttribute('data-lucide', icon);

      __confirmCallback = typeof onConfirm === 'function' ? onConfirm : null;
      clearTimeout(__confirmCloseTimer);
      modal.classList.remove('hidden', 'is-closing');
      void modal.offsetWidth;
      modal.classList.add('is-open');
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function closeConfirmDialog() {
      const modal = document.getElementById('confirm-modal');
      if (!modal || modal.classList.contains('hidden')) return;
      __confirmCallback = null;
      clearTimeout(__confirmCloseTimer);
      modal.classList.remove('is-open');
      modal.classList.add('is-closing');
      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      __confirmCloseTimer = setTimeout(() => {
        modal.classList.add('hidden');
        modal.classList.remove('is-closing');
      }, prefersReduced ? 0 : 170);
    }

    function openResetConfirmModal() {
      openConfirmDialog({
        title: '确认重置数据',
        message: '重置后，你新增或修改的配方、仓库数量和效期记录都会恢复为初始示例数据，建议先导出备份。',
        confirmText: '确认重置',
        cancelText: '取消',
        icon: 'rotate-ccw',
        onConfirm: () => {
          state = JSON.parse(JSON.stringify(DEFAULT_STATE));
          selectedSizes = {};
          expandedRecipeId = 'r1';
          searchQuery = '';
          filters = { recipes: '全部', inventory: '全部', expiry: '全部' };
          document.getElementById('search-input').value = '';
          saveState();
          render();
          showToast('已恢复初始示例数据');
        }
      });
    }

    function openCheckUpdateModal() {
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      if (!title || !form) return;

      form.dataset.mode = 'check-update';
      delete form.dataset.editId;
      title.textContent = '关于与检查更新';
      form.innerHTML = `
        <div class="text-center space-y-2.5 pt-1">
          <div class="glass-icon-badge w-14 h-14 mx-auto rounded-[18px] flex items-center justify-center text-white">
            <i data-lucide="cup-soda" class="w-7 h-7"></i>
          </div>
          <div>
            <h3 class="text-[17px] font-bold tracking-tight">茶铺管家</h3>
            <span class="glass-chip inline-block mt-1 px-2.5 py-0.5 rounded-full text-[12px] font-semibold" style="color: var(--accent-deep);">当前版本 v${escapeHtml(APP_VERSION)} · ${escapeHtml(APP_BUILD_DATE)}</span>
          </div>
        </div>
        <div class="variant-editor-card space-y-1.5 text-[13px] leading-relaxed">
          <p class="font-semibold" style="color: var(--ink);">检查更新说明</p>
          <p style="color: var(--muted);">当前为本地离线版本，尚未接入远程自动更新服务；如需升级，请刷新托管页面或覆盖安装新版。</p>
        </div>
        <div class="variant-editor-card space-y-1 text-[12.5px] leading-relaxed" style="color: var(--muted);">
          <p class="font-semibold mb-1" style="color: var(--ink);">近期更新</p>
          <p>• 新增「关于」、版本号展示与检查更新弹窗</p>
          <p>• 新增自定义背景图，支持本地压缩与一键恢复默认</p>
          <p>• 精简杯型显示为「中杯 / 大杯 / 霸王杯」</p>
          <p>• 为删除、退出、重置与导入覆盖补充二次确认弹窗</p>
        </div>
        <button type="submit" class="btn-tap glass-pill-btn w-full py-3 rounded-full text-[14px] font-bold text-white">知道了</button>
      `;
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function readDraftPrinterFromForm() {
      const form = document.getElementById('modal-form');
      if (!form) return getPrinterSettings();
      const fd = new FormData(form);
      return sanitizePrinterSettings({
        enabled: true,
        apiUrl: fd.get('apiUrl'),
        user: fd.get('user'),
        ukey: fd.get('ukey'),
        sn: fd.get('sn'),
        paperWidth: fd.get('paperWidth'),
        paperHeight: fd.get('paperHeight'),
        direction: fd.get('direction'),
        copies: fd.get('copies')
      });
    }

    function openPrinterSettingsModal() {
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      if (!title || !form) return;
      const cfg = getPrinterSettings();

      form.dataset.mode = 'printer-settings';
      delete form.dataset.editId;
      title.textContent = '飞鹅标签打印机';
      form.innerHTML = `
        <div class="variant-editor-card space-y-1 text-[12px] leading-relaxed" style="color: var(--muted);">
          <p class="font-semibold" style="color: var(--ink);">效期贴打印说明（Open_printLabelMsg）</p>
          <p>参数仅保存在当前浏览器本地，不会上传到第三方。纯网页直接请求飞鹅接口可能触发 CORS 跨域限制，如遇报错可在下方填写代理网关地址，或打包为 App 后使用。</p>
        </div>
        <div>
          <label class="field-label">接口地址（支持代理网关）</label>
          <input name="apiUrl" type="url" required value="${escapeHtml(cfg.apiUrl)}" placeholder="https://api.de.feieyun.com:443/Api/Open/" class="glass-input w-full" />
        </div>
        <div>
          <label class="field-label">飞鹅开发者 USER *</label>
          <input name="user" required value="${escapeHtml(cfg.user)}" placeholder="飞鹅云后台注册邮箱/用户名" autocomplete="off" class="glass-input w-full" />
        </div>
        <div>
          <label class="field-label">飞鹅开发者 UKEY *</label>
          <input name="ukey" type="password" required value="${escapeHtml(cfg.ukey)}" placeholder="飞鹅云后台获取的 UKEY" autocomplete="off" class="glass-input w-full" />
        </div>
        <div>
          <label class="field-label">打印机编号 SN *</label>
          <input name="sn" required value="${escapeHtml(cfg.sn)}" placeholder="例如：921500001" autocomplete="off" class="glass-input w-full" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="field-label">标签宽度 (mm)</label>
            <input name="paperWidth" type="number" min="20" max="120" step="1" required value="${escapeHtml(cfg.paperWidth)}" class="glass-input w-full" />
          </div>
          <div>
            <label class="field-label">标签高度 (mm)</label>
            <input name="paperHeight" type="number" min="15" max="120" step="1" required value="${escapeHtml(cfg.paperHeight)}" class="glass-input w-full" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="field-label">出纸方向</label>
            ${renderSelectShell({
              name: 'direction',
              selected: String(cfg.direction),
              options: [
                { value: '1', label: '正向出纸' },
                { value: '0', label: '反向出纸' }
              ]
            })}
          </div>
          <div>
            <label class="field-label">默认打印份数</label>
            <input name="copies" type="number" min="1" max="20" step="1" required value="${escapeHtml(cfg.copies)}" class="glass-input w-full" />
          </div>
        </div>
        <div id="printer-test-result" class="hidden variant-editor-card text-[12.5px] leading-relaxed"></div>
        <div class="grid grid-cols-2 gap-2.5">
          <button type="button" data-action="test-printer-status" class="btn-tap glass-chip py-2.5 rounded-full text-[13px] font-semibold inline-flex items-center justify-center gap-1" style="color: var(--accent-deep);">
            <i data-lucide="wifi" class="w-3.5 h-3.5"></i> 测试连接
          </button>
          <button type="button" data-action="test-printer-label" class="btn-tap glass-chip py-2.5 rounded-full text-[13px] font-semibold inline-flex items-center justify-center gap-1" style="color: var(--ink);">
            <i data-lucide="printer" class="w-3.5 h-3.5"></i> 打印测试贴
          </button>
        </div>
        <button type="submit" class="btn-tap glass-pill-btn w-full py-3 rounded-full text-[14px] font-bold text-white">保存配置</button>
      `;
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    

    const __systemDarkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    function applyTheme() {
      const mode = getThemeMode();
      const useDark = mode === 'dark' || (mode === 'auto' && Boolean(__systemDarkQuery && __systemDarkQuery.matches));
      document.documentElement.setAttribute('data-theme', useDark ? 'dark' : 'light');
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', useDark ? '#120E0C' : '#F4EDE6');
      }
      const bgLayer = document.getElementById('custom-bg-layer');
      const safeBg = sanitizeAvatarUrl(state.settings && state.settings.customBg);
      if (bgLayer) {
        bgLayer.style.backgroundImage = safeBg ? `url("${safeBg}")` : '';
      }
      document.body.classList.toggle('has-custom-bg', Boolean(safeBg));
    }

    if (__systemDarkQuery) {
      const onSystemThemeChange = () => {
        if (getThemeMode() === 'auto') {
          applyTheme();
        }
      };
      if (typeof __systemDarkQuery.addEventListener === 'function') {
        __systemDarkQuery.addEventListener('change', onSystemThemeChange);
      } else if (typeof __systemDarkQuery.addListener === 'function') {
        __systemDarkQuery.addListener(onSystemThemeChange);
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

    function renderKb() {
      const container = document.getElementById('view-kb');
      if (!container) return;
      const docs = getSopDocs();
      if (docs.length === 0) {
        container.innerHTML = `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">还没有 SOP 文档，点击右上角「新文档」开始沉淀吧。</div>`;
        return;
      }
      const q = searchQuery.trim().toLowerCase();
      const cat = filters.kb || '全部';
      const filtered = docs.filter(doc => {
        const matchCat = cat === '全部' || doc.category === cat;
        const matchQ = !q || [doc.title, doc.category, doc.summary, doc.content].some(v => String(v || '').toLowerCase().includes(q));
        return matchCat && matchQ;
      });
      if (filtered.length === 0) {
        container.innerHTML = `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">没有找到匹配的 SOP 文档，换个关键词试试。</div>`;
        return;
      }
      container.innerHTML = filtered.map(doc => {
        const expanded = expandedKbId === doc.id;
        return `
          <article class="card glass">
            <div class="p-4 flex items-start justify-between gap-3 relative z-10">
              <button type="button" data-action="toggle-kb" data-id="${escapeHtml(doc.id)}" class="min-w-0 flex-1 text-left">
                <div class="flex items-center gap-2 flex-wrap">
                  <h3 class="text-[15.5px] font-bold tracking-tight">${escapeHtml(doc.title)}</h3>
                  <span class="glass-chip text-[11px] px-2.5 py-0.5 rounded-full font-semibold" style="color: var(--accent-deep);">${escapeHtml(doc.category)}</span>
                </div>
                ${doc.summary ? `<p class="text-[12.5px] mt-1 leading-relaxed" style="color: var(--muted);">${escapeHtml(doc.summary)}</p>` : ''}
              </button>
              <button type="button" data-action="toggle-kb" data-id="${escapeHtml(doc.id)}" aria-label="${expanded ? '收起文档' : '展开文档'}" class="btn-tap glass-chip w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="color: var(--muted);">
                <i data-lucide="${expanded ? 'chevron-up' : 'chevron-down'}" class="w-4 h-4"></i>
              </button>
            </div>
            ${expanded ? `
              <div class="px-4 pb-4 pt-3 border-t space-y-3 relative z-10" style="border-color: rgba(255, 255, 255, 0.62);">
                <div class="recipe-ingredients-box text-[13.5px] leading-relaxed whitespace-pre-line rounded-[18px] p-3.5" style="background: rgba(255, 255, 255, 0.52); border: 1px solid rgba(255, 255, 255, 0.72);">${escapeHtml(doc.content)}</div>
                <div class="flex items-center justify-between gap-2 pt-1">
                  <span class="text-[11.5px]" style="color: var(--muted);">更新于 ${escapeHtml(doc.updatedAt || offsetDate(0))}</span>
                  <div class="flex items-center gap-2">
                    <button type="button" data-action="edit-kb" data-id="${escapeHtml(doc.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full" style="color: var(--accent-deep);">
                      <i data-lucide="pencil" class="w-3.5 h-3.5"></i> 编辑
                    </button>
                    <button type="button" data-action="delete-kb" data-id="${escapeHtml(doc.id)}" class="btn-tap inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full" style="color: #C81E1E; background: rgba(254, 226, 226, 0.72); border: 1px solid rgba(255, 255, 255, 0.75);">
                      <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> 删除
                    </button>
                  </div>
                </div>
              </div>
            ` : ''}
          </article>
        `;
      }).join('');
    }

    function openKbModal(doc) {
      const isEdit = Boolean(doc);
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      if (!title || !form) return;

      form.dataset.mode = isEdit ? 'edit-kb' : 'create-kb';
      if (isEdit) {
        form.dataset.editId = doc.id;
      } else {
        delete form.dataset.editId;
      }
      title.textContent = isEdit ? '编辑 SOP 文档' : '新建 SOP 文档';
      form.innerHTML = `
        <div>
          <label class="field-label">文档标题 *</label>
          <input name="title" required value="${isEdit ? escapeHtml(doc.title) : ''}" placeholder="例如：芒果切配与冷藏规范" class="glass-input w-full" />
        </div>
        <div>
          <label class="field-label">所属分类</label>
          ${renderSelectShell({
            name: 'category',
            selected: isEdit ? doc.category : DEFAULT_SOP_CATEGORIES[0],
            options: DEFAULT_SOP_CATEGORIES
          })}
        </div>
        <div>
          <label class="field-label">摘要说明</label>
          <input name="summary" value="${isEdit ? escapeHtml(doc.summary || '') : ''}" placeholder="一句话概括本篇 SOP 重点" class="glass-input w-full" />
        </div>
        <div>
          <label class="field-label">操作步骤 / 正文 *</label>
          <textarea name="content" rows="6" required placeholder="1. ...
2. ...
3. ..." class="glass-input w-full px-3.5 py-2.5 rounded-2xl text-[13.5px]">${isEdit ? escapeHtml(doc.content || '') : ''}</textarea>
        </div>
        <button type="submit" class="btn-tap glass-pill-btn w-full py-3 rounded-full text-[14px] font-bold text-white">${isEdit ? '保存修改' : '保存文档'}</button>
      `;
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openEditKbModal(id) {
      const doc = getSopDocs().find(d => d.id === id);
      if (doc) openKbModal(doc);
    }

    function renderAi() {
      const container = document.getElementById('view-ai');
      if (!container) return;
      const quickList = [
        '今天哪些快过期？',
        '哪些原料需要补货？',
        '我收藏了哪些配方？',
        '门店数据总览',
        '清洁消毒 SOP',
        '黑糖珍珠熬煮规范'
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
                <p class="text-[12px] mt-0.5" style="color: var(--muted);">直接读取本机配方、仓库、效期与 SOP（离线可用）</p>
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
        <div class="ai-quick-row">${quickHtml}</div>
        ${msgsHtml}
      `;
    }

    function render() {
      applyTheme();
      document.body.classList.toggle('no-ambient-anim', state.settings && state.settings.ambientAnim === false);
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
      renderRecipes();
      renderInventory();
      renderExpiry();
      renderKb();
      renderAi();
      renderProfile();
      updateBadgesAndHeader();

      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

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

    function openExpiryModal(batch) {
      const isEdit = Boolean(batch);
      const modal = document.getElementById('modal');
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      const storageOpts = ['冷藏', '常温', '冷冻', '常温保温'];
      if (isEdit && batch.storage && !storageOpts.includes(batch.storage)) {
        storageOpts.unshift(batch.storage);
      }

      form.dataset.mode = isEdit ? 'edit-expiry' : 'create';
      if (isEdit) {
        form.dataset.editId = batch.id;
      } else {
        delete form.dataset.editId;
      }

      title.textContent = isEdit ? '编辑效期批次' : '记录效期批次';
      form.innerHTML = `
        <div>
          <label class="field-label">物品/批次名称 *</label>
          <input name="name" required value="${isEdit ? escapeHtml(batch.name) : ''}" placeholder="例如：已开封椰乳（2号）" class="glass-input w-full" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="field-label">到期日期 *</label>
            <input name="expiryDate" type="date" required value="${isEdit ? escapeHtml(batch.expiryDate) : offsetDate(2)}" class="glass-input w-full" />
          </div>
          <div>
            <label class="field-label">保存方式</label>
            ${renderSelectShell({
              name: 'storage',
              selected: isEdit ? batch.storage : (storageOpts[0] || ''),
              options: storageOpts
            })}
          </div>
        </div>
        <div>
          <label class="field-label">备注</label>
          <input name="note" value="${isEdit ? escapeHtml(batch.note || '') : ''}" placeholder="例如：晚班记得检查" class="glass-input w-full" />
        </div>
        <div class="${isEdit ? 'grid grid-cols-3 gap-2.5 pt-1' : ''}">
          ${isEdit ? `<button type="button" data-action="delete-expiry-modal" data-id="${escapeHtml(batch.id)}" class="btn-tap py-3 rounded-full text-[13.5px] font-semibold" style="color: #C81E1E; background: rgba(254, 226, 226, 0.78); border: 1px solid rgba(255, 255, 255, 0.75);">删除记录</button>` : ''}
          <button type="submit" class="btn-tap glass-pill-btn ${isEdit ? 'col-span-2' : 'w-full'} py-3 rounded-full text-[14px] font-bold text-white">${isEdit ? '保存修改' : '保存记录'}</button>
        </div>
      `;
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openEditExpiryModal(id) {
      const batch = state.batches.find(b => b.id === id);
      if (batch) openExpiryModal(batch);
    }

    function openModal() {
      const form = document.getElementById('modal-form');
      form.dataset.mode = 'create';

      if (activeTab === 'recipes') {
        openRecipeModal(null);
        return;
      } else if (activeTab === 'inventory') {
        openInventoryModal(null);
        return;
      } else if (activeTab === 'kb') {
        openKbModal(null);
        return;
      } else {
        openExpiryModal(null);
        return;
      }
    }

    let __modalCloseTimer = null;

    function showModal() {
      const modal = document.getElementById('modal');
      if (!modal) return;
      clearTimeout(__modalCloseTimer);
      modal.classList.remove('hidden', 'is-closing');
      void modal.offsetWidth;
      modal.classList.add('is-open');
    }

    function closeModal() {
      const modal = document.getElementById('modal');
      if (!modal || modal.classList.contains('hidden')) return;
      clearTimeout(__modalCloseTimer);
      modal.classList.remove('is-open');
      modal.classList.add('is-closing');
      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      __modalCloseTimer = setTimeout(() => {
        modal.classList.add('hidden');
        modal.classList.remove('is-closing');
      }, prefersReduced ? 0 : 210);
    }

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        lastMainTab = activeTab;
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    const __kbEntryBtn = document.getElementById('kb-entry-btn');
    if (__kbEntryBtn) {
      __kbEntryBtn.addEventListener('click', () => {
        lastMainTab = activeTab !== 'ai' && activeTab !== 'kb' ? activeTab : lastMainTab;
        activeTab = 'kb';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    const __clearAiBtn = document.getElementById('clear-ai-btn');
    if (__clearAiBtn) {
      __clearAiBtn.addEventListener('click', () => {
        aiMessages = [];
        render();
        showToast('已清空对话记录');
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

    const __aiBottomForm = document.getElementById('ai-bottom-form');
    if (__aiBottomForm) {
      __aiBottomForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('ai-bottom-input');
        if (!input) return;
        const text = String(input.value || '').trim();
        if (!text) return;
        input.value = '';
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
      const field = e.target.dataset && e.target.dataset.vfield;
      const idx = Number(e.target.dataset && e.target.dataset.index);
      if (field && Number.isInteger(idx) && draftVariants[idx]) {
        draftVariants[idx][field] = e.target.value;
      }
    });

    document.getElementById('modal-form').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'add-preset-variant') {
        addDraftVariant(btn.dataset.size);
      } else if (action === 'add-custom-variant') {
        const input = document.getElementById('custom-size-input');
        if (input) {
          addDraftVariant(input.value);
          input.value = '';
        }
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
          note: '茶铺管家测试'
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

      if (mode === 'check-update') {
        closeModal();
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

      if (mode === 'edit-kb') {
        const editId = e.target.dataset.editId;
        const target = getSopDocs().find(d => d.id === editId);
        const docTitle = String(fd.get('title') || '').trim();
        if (!docTitle) {
          showToast('文档标题不能为空');
          return;
        }
        if (target) {
          target.title = docTitle;
          target.category = String(fd.get('category') || target.category);
          target.summary = String(fd.get('summary') || '').trim();
          target.content = String(fd.get('content') || '').trim();
          target.updatedAt = offsetDate(0);
          expandedKbId = target.id;
          saveState();
          closeModal();
          render();
          showToast('SOP 文档已更新');
        }
        delete e.target.dataset.editId;
        return;
      }

      if (mode === 'create-kb') {
        const docTitle = String(fd.get('title') || '').trim();
        if (!docTitle) {
          showToast('文档标题不能为空');
          return;
        }
        const docId = createId('sop');
        getSopDocs().unshift({
          id: docId,
          title: docTitle,
          category: String(fd.get('category') || DEFAULT_SOP_CATEGORIES[0]),
          summary: String(fd.get('summary') || '').trim(),
          content: String(fd.get('content') || '').trim(),
          updatedAt: offsetDate(0)
        });
        expandedKbId = docId;
        saveState();
        closeModal();
        render();
        showToast('已添加 SOP 文档');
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
        const editId = e.target.dataset.editId;
        const target = state.batches.find(b => b.id === editId);
        const name = String(fd.get('name') || '').trim();
        if (!name) {
          showToast('物品/批次名称不能为空');
          return;
        }
        if (target) {
          target.name = name;
          target.expiryDate = String(fd.get('expiryDate') || target.expiryDate);
          target.storage = String(fd.get('storage') || target.storage);
          target.note = String(fd.get('note') || '').trim();
          saveState();
          closeModal();
          render();
          showToast('效期批次已更新');
        }
        delete e.target.dataset.editId;
        return;
      }

      if (mode === 'reset') {
        state = JSON.parse(JSON.stringify(DEFAULT_STATE));
        selectedSizes = {};
        expandedRecipeId = 'r1';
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
        state.batches.push({
          id,
          name,
          expiryDate: String(fd.get('expiryDate') || ''),
          storage: String(fd.get('storage') || ''),
          note: String(fd.get('note') || '').trim()
        });
        showToast('已记录效期批次');
      }

      saveState();
      closeModal();
      render();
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
      } else if (action === 'toggle-kb') {
        expandedKbId = expandedKbId === id ? null : id;
        render();
      } else if (action === 'edit-kb') {
        openEditKbModal(id);
      } else if (action === 'delete-kb') {
        const target = getSopDocs().find(d => d.id === id);
        openConfirmDialog({
          title: '删除 SOP 文档',
          message: target ? `确定删除「${target.title}」吗？删除后无法恢复。` : '确定删除这篇文档吗？',
          confirmText: '确认删除',
          icon: 'trash-2',
          onConfirm: () => {
            state.sopDocs = getSopDocs().filter(d => d.id !== id);
            if (expandedKbId === id) expandedKbId = null;
            saveState();
            render();
            showToast('已删除 SOP 文档');
          }
        });
      } else if (action === 'open-kb') {
        lastMainTab = activeTab !== 'ai' && activeTab !== 'kb' ? activeTab : lastMainTab;
        activeTab = 'kb';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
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
      } else if (action === 'copy-restock') {
        copyRestockList();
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
      } else if (action === 'toggle-ambient') {
        state.settings.ambientAnim = state.settings.ambientAnim === false;
        saveState();
        render();
        showToast(state.settings.ambientAnim ? '已开启柔光流动背景' : '已切换为静止背景');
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
      } else if (action === 'export-data') {
        exportBackupJson();
      } else if (action === 'import-data') {
        document.getElementById('import-file-input').click();
      } else if (action === 'confirm-reset') {
        openResetConfirmModal();
      } else if (action === 'check-update') {
        openCheckUpdateModal();
      } else if (action === 'open-printer-settings') {
        openPrinterSettingsModal();
      } else if (action === 'print-expiry') {
        const target = state.batches.find(b => b.id === id);
        if (!target) return;
        const cfg = getPrinterSettings();
        if (!cfg.user || !cfg.ukey || !cfg.sn) {
          showToast('请先配置飞鹅打印机');
          openPrinterSettingsModal();
          return;
        }
        showToast(`正在打印「${target.name}」...`);
        printExpiryLabel(target, cfg, cfg.copies).then((res) => {
          showToast(res.ok ? `已发送打印（${cfg.copies} 份）` : `打印失败：${res.msg}`);
        });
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
      render();
    });

    document.getElementById('search-clear').addEventListener('click', () => {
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
      if (file.size > 2 * 1024 * 1024) {
        showToast('备份文件过大（超过 2MB）');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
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
      console.warn('[chapu] 从 IndexedDB 恢复背景图失败:', err);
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
