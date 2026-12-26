/**
 * views/profile.js — 「我的」设置页、账号弹窗、打印机与数据维护弹窗
 */

    function renderProfile() {
      const container = document.getElementById('view-profile');
      const acc = state.account || DEFAULT_STATE.account;
      const warnMins = getWarnMinutes();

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
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="indigo">
                  <i data-lucide="contrast" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">外观主题</p>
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
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="amber">
                  <i data-lucide="bell-ring" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">临期提醒阈值</p>
                </div>
              </div>
              ${renderSelectShell({
                id: 'setting-warn-minutes',
                compact: true,
                selected: String(warnMins),
                options: [
                  { value: '15', label: '提前 15 分钟' },
                  { value: '30', label: '提前 30 分钟' },
                  { value: '60', label: '提前 1 小时' },
                  { value: '120', label: '提前 2 小时' },
                  { value: '180', label: '提前 3 小时' },
                  { value: '360', label: '提前 6 小时' },
                  { value: '720', label: '提前 12 小时' },
                  { value: '1440', label: '提前 24 小时' }
                ]
              })}
            </div>

            <div class="settings-row relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="pink">
                  <i data-lucide="image" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">自定义背景图</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                ${sanitizeAvatarUrl(state.settings && state.settings.customBg) ? `<button type="button" data-action="clear-bg-image" class="btn-tap glass-chip px-2.5 py-1.5 rounded-full text-[12px] font-semibold" style="color: var(--muted);">恢复默认</button>` : ''}
                <button type="button" data-action="pick-bg-image" class="btn-tap glass-chip px-2.5 py-1.5 rounded-full text-[12px] font-semibold" style="color: var(--accent-deep);">选择图片</button>
              </div>
            </div>

            <div class="settings-row relative z-10 flex-wrap">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="accent">
                  <i data-lucide="palette" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">自定义主题色</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 flex-wrap justify-end shrink-0">
                ${[
                  { hex: '', color: '#C86D2D', label: '默认琥珀' },
                  { hex: '#2F7D5B', color: '#2F7D5B', label: '茶韵青' },
                  { hex: '#3B6FD8', color: '#3B6FD8', label: '海盐蓝' },
                  { hex: '#C2416C', color: '#C2416C', label: '洛神粉' },
                  { hex: '#6D4CC2', color: '#6D4CC2', label: '香芋紫' },
                  { hex: '#4A433D', color: '#4A433D', label: '焙茶灰' }
                ].map(p => {
                  const cur = sanitizeAccentColor(state.settings && state.settings.accentColor);
                  const active = cur === p.hex;
                  return `<button type="button" data-accent-preset="${p.hex}" title="${p.label}" aria-label="${p.label}" class="accent-swatch btn-tap ${active ? 'is-active' : ''}" style="background:${p.color};"></button>`;
                }).join('')}
                <div class="accent-picker-btn btn-tap glass-chip px-2 py-1 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer relative overflow-hidden" style="color: var(--accent-deep);" title="自选颜色">
                  <span class="pointer-events-none">自选</span>
                  <input id="setting-accent-color" type="color" aria-label="自选主题色" value="${sanitizeAccentColor(state.settings && state.settings.accentColor) || '#C86D2D'}" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0;margin:0;" />
                </div>
                <button type="button" id="reset-accent-btn" class="btn-tap glass-chip px-2 py-1 rounded-full text-[11.5px] font-semibold ${sanitizeAccentColor(state.settings && state.settings.accentColor) ? '' : 'hidden'}" style="color: var(--muted);">恢复默认</button>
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
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="accent">
                  <i data-lucide="tags" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">配方设置</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>

            <button type="button" data-action="open-inventory-settings" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="emerald">
                  <i data-lucide="boxes" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">仓库设置</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>

            <button type="button" data-action="open-prep-settings" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="amber">
                  <i data-lucide="chef-hat" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">备料设置</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>
          </div>
        </div>
      `;

      const printerCfg = getPrinterSettings();
      const printerReady = Boolean(printerCfg.user && printerCfg.ukey && printerCfg.sn);

      const aiCfg = getAiSettings();
      const aiReady = aiCfg.enabled && Boolean(aiCfg.apiKey);

      const printerGroup = `
        <div class="profile-group-printer space-y-1.5">
          <p class="profile-section-title">打印与 AI</p>
          <div class="card glass overflow-hidden">
            <button type="button" data-action="open-printer-settings" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="amber">
                  <i data-lucide="printer" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">飞鹅标签打印机</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="glass-chip px-2 py-0.5 rounded-full text-[11px] font-semibold ${printerReady ? 'num-ok' : ''}" ${printerReady ? '' : 'style="color: var(--muted);"'}>${printerReady ? '已配置' : '未配置'}</span>
                <i data-lucide="chevron-right" class="w-4 h-4" style="color: var(--muted);"></i>
              </div>
            </button>

            <button type="button" data-action="open-ai-settings" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="purple">
                  <i data-lucide="sparkles" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">AI 助手与模型</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <span class="glass-chip px-2 py-0.5 rounded-full text-[11px] font-semibold ${aiReady ? 'num-ok' : ''}" ${aiReady ? '' : 'style="color: var(--muted);"'}>${aiReady ? '混合模式' : '离线模式'}</span>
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
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="blue">
                  <i data-lucide="download" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">导出数据备份</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>

            <button type="button" data-action="import-merge-data" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="emerald">
                  <i data-lucide="file-plus-2" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">增量导入数据</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>

            <button type="button" data-action="import-data" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="purple">
                  <i data-lucide="upload" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">恢复数据备份（覆盖）</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>

            <button type="button" data-action="confirm-reset" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="red">
                  <i data-lucide="rotate-ccw" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold num-danger">重置为示例数据</p>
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
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="accent">
                  <i data-lucide="info" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">Tea Space</p>
                </div>
              </div>
              <span class="glass-chip shrink-0 px-2.5 py-1 rounded-full text-[12px] font-semibold" style="color: var(--accent-deep);">v${escapeHtml(APP_VERSION)}</span>
            </div>

            <button type="button" data-action="check-update" class="settings-row w-full text-left btn-tap relative z-10">
              <div class="flex items-center gap-2.5 min-w-0">
                <div class="profile-icon-badge w-8 h-8 rounded-full flex items-center justify-center shrink-0" data-tone="green">
                  <i data-lucide="refresh-cw" class="w-4 h-4"></i>
                </div>
                <div class="min-w-0">
                  <p class="text-[14px] font-semibold">检查更新</p>
                </div>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 shrink-0" style="color: var(--muted);"></i>
            </button>
          </div>
        </div>
      `;

      container.innerHTML = accountCard + statsCard + generalSettingsGroup + categorySettingsGroup + printerGroup + dataSettingsGroup + aboutGroup;

      const syncAccentUI = (hex) => {
        const clean = sanitizeAccentColor(hex);
        container.querySelectorAll('[data-accent-preset]').forEach(el => {
          el.classList.toggle('is-active', sanitizeAccentColor(el.getAttribute('data-accent-preset')) === clean);
        });
        const picker = document.getElementById('setting-accent-color');
        if (picker && picker.value.toUpperCase() !== (clean || '#C86D2D')) {
          picker.value = clean || '#C86D2D';
        }
        const resetBtn = document.getElementById('reset-accent-btn');
        if (resetBtn) resetBtn.classList.toggle('hidden', !clean);
      };

      container.querySelectorAll('[data-accent-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          const hex = sanitizeAccentColor(btn.getAttribute('data-accent-preset'));
          state.settings.accentColor = hex;
          saveState();
          applyTheme();
          syncAccentUI(hex);
          showToast(hex ? '已更换主题色' : '已恢复默认主题色');
        });
      });

      const accentInput = document.getElementById('setting-accent-color');
      if (accentInput) {
        accentInput.addEventListener('input', (e) => {
          const hex = sanitizeAccentColor(e.target.value);
          if (!hex) return;
          state.settings.accentColor = hex;
          applyTheme();
          syncAccentUI(hex);
        });
        accentInput.addEventListener('change', (e) => {
          const hex = sanitizeAccentColor(e.target.value);
          if (!hex) return;
          state.settings.accentColor = hex;
          saveState();
          applyTheme();
          syncAccentUI(hex);
          showToast('已更换主题色');
        });
      }

      const resetAccentBtn = document.getElementById('reset-accent-btn');
      if (resetAccentBtn) {
        resetAccentBtn.addEventListener('click', () => {
          state.settings.accentColor = '';
          saveState();
          applyTheme();
          syncAccentUI('');
          showToast('已恢复默认主题色');
        });
      }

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

      const warnSelect = document.getElementById('setting-warn-minutes');
      if (warnSelect) {
        warnSelect.addEventListener('change', (e) => {
          state.settings.expiryWarningMinutes = Number(e.target.value) || 60;
          saveState();
          render();
          showToast(`已设为到期前 ${formatWarnThreshold(state.settings.expiryWarningMinutes)} 提醒`);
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
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      const acc = state.account || DEFAULT_STATE.account;

      draftAvatar = sanitizeAvatarUrl(acc.avatar);
      form.dataset.mode = 'account';
      title.textContent = isEdit ? '门店与账号' : '登录 / 绑定门店';
      const subtitleText = `${acc.storeName || '未绑定门店'} · ${acc.phone || '未绑定账号'}`;
      form.innerHTML = `
        <div class="account-hero">
          <button type="button" data-action="pick-avatar" class="account-avatar-btn btn-tap" aria-label="更换头像">
            <div id="account-avatar-preview" class="account-avatar-lg glass-icon-badge">${renderAvatarContent({ userName: acc.userName, avatar: draftAvatar })}</div>
            <span class="account-avatar-cam-badge">
              <i data-lucide="camera" class="w-3.5 h-3.5"></i>
            </span>
          </button>
          <input id="avatar-file-input" type="file" accept="image/*" class="hidden" />
          <h3 id="account-hero-name" class="text-[20px] font-bold tracking-tight mt-3">${escapeHtml(acc.userName || '未设置昵称')}</h3>
          <p id="account-hero-subtitle" class="text-[13px] mt-0.5 truncate max-w-full" style="color: var(--muted);">${escapeHtml(subtitleText)}</p>
          <button id="clear-avatar-btn" type="button" data-action="clear-avatar" class="btn-tap glass-chip px-3 py-1 rounded-full text-[11.5px] font-semibold mt-2 ${draftAvatar ? '' : 'hidden'}" style="color: var(--muted);">恢复默认头像</button>
        </div>

        <div class="account-group-card">
          <div class="account-group-row">
            <div class="account-row-label-wrap">
              <span class="account-row-icon" style="background: #3B82F6;">
                <i data-lucide="store" class="w-4 h-4"></i>
              </span>
              <span class="text-[14px] font-semibold">门店名称</span>
            </div>
            <input id="account-store-input" name="storeName" required value="${escapeHtml(acc.storeName || '')}" placeholder="例如：南岸奶茶铺" class="account-row-input" />
          </div>

          <div class="account-group-row">
            <div class="account-row-label-wrap">
              <span class="account-row-icon" style="background: #10B981;">
                <i data-lucide="user-round" class="w-4 h-4"></i>
              </span>
              <span class="text-[14px] font-semibold">员工昵称</span>
            </div>
            <input id="account-username-input" name="userName" required value="${escapeHtml(acc.userName || '')}" placeholder="例如：小茶" class="account-row-input" />
          </div>

          <div class="account-group-row">
            <div class="account-row-label-wrap">
              <span class="account-row-icon" style="background: #8B5CF6;">
                <i data-lucide="badge-check" class="w-4 h-4"></i>
              </span>
              <span class="text-[14px] font-semibold">岗位角色</span>
            </div>
            <div class="account-row-select-wrap">
              ${renderSelectShell({
                name: 'role',
                compact: true,
                selected: acc.role,
                options: ['店长', '调茶师', '仓管员', '兼职']
              })}
            </div>
          </div>

          <div class="account-group-row">
            <div class="account-row-label-wrap">
              <span class="account-row-icon" style="background: #F59E0B;">
                <i data-lucide="phone" class="w-4 h-4"></i>
              </span>
              <span class="text-[14px] font-semibold">手机号</span>
            </div>
            <input id="account-phone-input" name="phone" value="${escapeHtml(acc.phone || '')}" placeholder="例如：138****6620" class="account-row-input" />
          </div>
        </div>

        <button type="submit" class="btn-tap glass-pill-btn w-full py-3 rounded-full text-[14px] font-bold text-white">${isEdit ? '保存资料' : '确认登录'}</button>
        ${isEdit ? `<button type="button" data-action="logout-modal" class="btn-tap account-logout-link">退出登录</button>` : ''}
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
      const storeInput = document.getElementById('account-store-input');
      const phoneInput = document.getElementById('account-phone-input');
      const heroName = document.getElementById('account-hero-name');
      const heroSub = document.getElementById('account-hero-subtitle');
      const syncHero = () => {
        if (heroName) heroName.textContent = (nameInput && nameInput.value.trim()) || '未设置昵称';
        if (heroSub) {
          const st = (storeInput && storeInput.value.trim()) || '未绑定门店';
          const ph = (phoneInput && phoneInput.value.trim()) || '未绑定账号';
          heroSub.textContent = `${st} · ${ph}`;
        }
      };
      if (nameInput) {
        nameInput.addEventListener('input', () => {
          syncHero();
          if (!sanitizeAvatarUrl(draftAvatar)) {
            updateAvatarPreview(nameInput.value);
          }
        });
      }
      if (storeInput) storeInput.addEventListener('input', syncHero);
      if (phoneInput) phoneInput.addEventListener('input', syncHero);

      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    let draftVariants = [];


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
          render();
          showToast('已恢复初始示例数据');
        }
      });
    }

    function openCheckUpdateModal() {
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      if (!title || !form) return;

      const isNative = typeof isOtaNativeSupported === 'function' && isOtaNativeSupported();
      const savedUrl = typeof otaGetManifestUrl === 'function' ? otaGetManifestUrl() : '';
      const applied = typeof otaGetAppliedMeta === 'function' ? otaGetAppliedMeta() : { sha256: '', version: '' };

      form.dataset.mode = 'check-update';
      delete form.dataset.editId;
      title.textContent = '关于与检查更新';
      form.innerHTML = `
        <div class="text-center space-y-2.5 pt-1">
          <div class="glass-icon-badge w-14 h-14 mx-auto rounded-[18px] flex items-center justify-center text-white">
            <i data-lucide="cup-soda" class="w-7 h-7"></i>
          </div>
          <div>
            <h3 class="text-[17px] font-bold tracking-tight">Tea Space</h3>
            <span class="glass-chip inline-block mt-1 px-2.5 py-0.5 rounded-full text-[12px] font-semibold" style="color: var(--accent-deep);">当前版本 v${escapeHtml(APP_VERSION)} · ${escapeHtml(APP_BUILD_DATE)}</span>
            <p id="ota-bundle-meta" class="text-[11.5px] mt-1" style="color: var(--muted);">${isNative ? '正在读取当前资源包信息…' : '当前为浏览器预览模式（热更新仅在 Capacitor App 内生效）'}</p>
            ${applied.version ? `<p class="text-[11px] mt-0.5" style="color: var(--muted);">已记录热更新：${escapeHtml(applied.version)}${applied.sha256 ? ` · ${escapeHtml(applied.sha256.slice(0, 8))}` : ''}</p>` : ''}
          </div>
        </div>
        <div class="variant-editor-card space-y-2">
          <label class="field-label" style="margin-bottom: 0;">热更新清单地址（HTTPS）</label>
          <input id="ota-manifest-url-input" type="url" value="${escapeHtml(savedUrl)}" placeholder="粘贴 update-manifest.json 的 HTTPS 地址" autocomplete="off" class="glass-input w-full text-[12.5px]" />
          <div class="flex items-center gap-2">
            <button type="button" data-action="ota-save-and-check" class="btn-tap glass-chip flex-1 py-2 rounded-full text-[13px] font-semibold inline-flex items-center justify-center gap-1.5" style="color: var(--accent-deep);">
              <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> 保存并检查更新
            </button>
            ${isNative ? `<button type="button" data-action="ota-reset-builtin" id="ota-reset-btn" class="btn-tap glass-chip hidden px-3 py-2 rounded-full text-[12.5px] font-semibold" style="color: var(--muted);">恢复内置</button>` : ''}
          </div>
        </div>
        <div id="ota-status-box" class="variant-editor-card space-y-2 text-[13px] leading-relaxed">
          <p class="font-semibold" style="color: var(--ink);">热更新说明</p>
          <p style="color: var(--muted);">${isNative ? '已接入 Capacitor Updater 自托管热更新（手动模式，含 SHA-256 校验与启动异常自动回滚）。填入 update-manifest.json 地址即可检查并应用新版 Web 资源包。' : '当前处于普通浏览器中，仍可测试读取 update-manifest.json 检查是否有新版本；实际下载与切换热更新包需在 Android / Legacy iOS Capacitor 安装包内执行。'}</p>
        </div>
        <button type="button" data-action="ota-download-apply" id="ota-apply-btn" class="hidden btn-tap glass-pill-btn w-full py-3 rounded-full text-[14px] font-bold text-white">下载并应用热更新</button>
        <button type="submit" class="btn-tap glass-chip w-full py-2.5 rounded-full text-[13.5px] font-semibold" style="color: var(--ink);">关闭</button>
      `;
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
      if (isNative && typeof otaGetCurrentBundle === 'function') {
        otaGetCurrentBundle().then((info) => {
          const metaEl = document.getElementById('ota-bundle-meta');
          const resetBtn = document.getElementById('ota-reset-btn');
          if (metaEl) {
            metaEl.textContent = info.isBuiltin
              ? '当前运行：内置资源包（builtin）'
              : `当前运行：热更新包 ${info.version || info.id}`;
          }
          if (resetBtn) resetBtn.classList.toggle('hidden', info.isBuiltin);
        });
      }
      if (savedUrl && typeof runOtaCheckUI === 'function') {
        runOtaCheckUI(savedUrl);
      }
    }

    async function runOtaCheckUI(url) {
      const box = document.getElementById('ota-status-box');
      const applyBtn = document.getElementById('ota-apply-btn');
      if (applyBtn) applyBtn.classList.add('hidden');
      if (box) {
        box.innerHTML = `<p style="color: var(--muted);">正在检查新版本…</p>`;
      }
      const res = await otaCheckForUpdate(url);
      if (!box) return;
      if (!res.ok) {
        box.innerHTML = `<p class="font-semibold" style="color: var(--ink);">检查结果</p><p style="color: var(--muted);">${escapeHtml(res.reason || '检查失败')}</p>`;
        return;
      }
      const m = res.manifest;
      const verLabel = m.bundleVersion || m.appVersion;
      if (!res.hasUpdate) {
        box.innerHTML = `
          <p class="font-semibold num-ok">已是最新版本（${escapeHtml(verLabel)}）</p>
          ${m.publishedAt ? `<p class="text-[12px]" style="color: var(--muted);">发布时间：${escapeHtml(m.publishedAt)}</p>` : ''}
        `;
        return;
      }
      const isNative = typeof isOtaNativeSupported === 'function' && isOtaNativeSupported();
      box.innerHTML = `
        <p class="font-semibold" style="color: var(--accent-deep);">发现可用热更新：${escapeHtml(verLabel)}</p>
        ${m.publishedAt ? `<p class="text-[12px]" style="color: var(--muted);">发布时间：${escapeHtml(m.publishedAt)}</p>` : ''}
        ${m.sha256 ? `<p class="text-[11.5px] font-mono break-all" style="color: var(--muted);">SHA-256：${escapeHtml(m.sha256.slice(0, 16))}…</p>` : ''}
        ${!isNative ? `<p class="text-[12px]" style="color: var(--muted);">请在 Capacitor App 内点击下载并应用。</p>` : ''}
      `;
      if (applyBtn && isNative) {
        applyBtn.textContent = `下载并应用 ${verLabel}`;
        applyBtn.classList.remove('hidden');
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

    



    function openAiSettingsModal() {
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      if (!title || !form) return;
      const cfg = getAiSettings();

      form.dataset.mode = 'ai-settings';
      delete form.dataset.editId;
      title.textContent = 'AI 助手与模型设置';
      form.innerHTML = `
        <div class="variant-editor-card space-y-1 text-[12px] leading-relaxed" style="color: var(--muted);">
          <p class="font-semibold" style="color: var(--ink);">离线 + 云端混合模式</p>
          <p>默认离线可用（本地秒回配方、库存、效期与快捷录入）。启用云端模型并填写 API Key 后，复杂问答会自动带上门店数据交给大模型回答。API Key 仅保存在本机。</p>
        </div>
        <div class="flex items-center justify-between px-3.5 py-2.5 rounded-2xl" style="background: rgba(120, 120, 128, 0.12);">
          <span class="text-[13.5px] font-semibold">启用云端大模型</span>
          <input id="ai-enabled-input" type="hidden" name="enabled" value="${cfg.enabled ? '1' : '0'}" />
          <button type="button" role="switch" aria-checked="${cfg.enabled ? 'true' : 'false'}" data-action="toggle-ai-enabled" class="ios-switch ${cfg.enabled ? 'is-on' : ''}">
            <span class="ios-switch-thumb"></span>
          </button>
        </div>
        <div>
          <label class="field-label">回复模式</label>
          ${renderSelectShell({
            name: 'replyMode',
            selected: cfg.replyMode,
            options: [
              { value: 'auto', label: '自动模式（默认）' },
              { value: 'local', label: '仅本地离线' },
              { value: 'cloud', label: '优先云端模型' }
            ]
          })}
        </div>
        <div>
          <label class="field-label">接口协议</label>
          ${renderSelectShell({
            name: 'provider',
            selected: cfg.provider,
            options: [
              { value: 'gemini', label: 'Google Gemini' },
              { value: 'openai', label: 'OpenAI 兼容接口' }
            ]
          })}
        </div>
        <div>
          <label class="field-label">API 地址（HTTPS）</label>
          <input name="apiUrl" type="url" value="${escapeHtml(cfg.apiUrl)}" placeholder="https://generativelanguage.googleapis.com/v1beta/models" class="glass-input w-full" />
        </div>
        <div>
          <label class="field-label">模型名称</label>
          <input name="model" value="${escapeHtml(cfg.model)}" placeholder="gemini-2.5-flash / gpt-4o-mini" class="glass-input w-full" />
        </div>
        <div>
          <label class="field-label">API Key</label>
          <input name="apiKey" type="password" value="${escapeHtml(cfg.apiKey)}" placeholder="sk-... / AIza..." autocomplete="off" class="glass-input w-full" />
        </div>
        <button type="submit" class="btn-tap glass-pill-btn w-full py-3 rounded-full text-[14px] font-bold text-white">保存 AI 设置</button>
      `;
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }
