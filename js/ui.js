/**
 * ui.js — 通用 UI 工具、主题切换、Toast 与弹窗控制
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
        searchInput.placeholder = '搜索后厨配方标题、分类或正文...';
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
      if (logoIcon) logoIcon.setAttribute('data-lucide', activeTab === 'ai' ? 'sparkles' : (activeTab === 'kb' ? 'chef-hat' : 'cup-soda'));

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
        subtitle.textContent = `后厨配方 · 共 ${getSopDocs().length} 篇`;
        addBtnText.textContent = '新配方';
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
          kb: 'chef-hat'
        };
        backIcon.setAttribute('data-lucide', iconMap[lastMainTab] || 'book-open');
      }
    }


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


    const __systemDarkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    function applyTheme() {
      const mode = getThemeMode();
      const useDark = mode === 'dark' || (mode === 'auto' && Boolean(__systemDarkQuery && __systemDarkQuery.matches));
      document.documentElement.setAttribute('data-theme', useDark ? 'dark' : 'light');
      document.documentElement.style.colorScheme = useDark ? 'dark' : 'light';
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

