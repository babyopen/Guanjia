/**
 * views/expiry.js — 效期看板视图与效期批次表单
 */

    function renderExpiry() {
      const container = document.getElementById('view-expiry');
      if (state.batches.length === 0) {
        container.innerHTML = `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">暂无效期记录，点击右上角「记效期」添加。</div>`;
        return;
      }

      const warnMins = getWarnMinutes();
      const sorted = [...state.batches].sort((a, b) => {
        const ia = getExpiryInfo(a, warnMins);
        const ib = getExpiryInfo(b, warnMins);
        if (ia.msLeft === null && ib.msLeft === null) return 0;
        if (ia.msLeft === null) return 1;
        if (ib.msLeft === null) return -1;
        return ia.msLeft - ib.msLeft;
      });
      let expiredCount = 0;
      let soonCount = 0;
      let safeCount = 0;
      sorted.forEach(b => {
        const info = getExpiryInfo(b, warnMins);
        if (info.status === 'expired') expiredCount++;
        else if (info.status === 'soon') soonCount++;
        else if (info.status === 'ok') safeCount++;
      });

      const summaryHtml = `
        <div class="grid grid-cols-3 gap-2.5">
          <div class="card glass p-3.5 text-center">
            <p class="text-[11px] font-medium" style="color: var(--muted);">已过期</p>
            <p class="text-[22px] font-bold mt-0.5 num-danger">${expiredCount}</p>
          </div>
          <div class="card glass p-3.5 text-center">
            <p class="text-[11px] font-medium" style="color: var(--muted);">临期 ≤${escapeHtml(formatWarnThreshold(warnMins))}</p>
            <p class="text-[22px] font-bold mt-0.5 num-warning">${soonCount}</p>
          </div>
          <div class="card glass p-3.5 text-center">
            <p class="text-[11px] font-medium" style="color: var(--muted);">正常</p>
            <p class="text-[22px] font-bold mt-0.5 num-ok">${safeCount}</p>
          </div>
        </div>
      `;

      const q = searchQuery.trim().toLowerCase();
      const statusFilter = filters.expiry;
      const filteredBatches = sorted.filter(b => {
        const info = getExpiryInfo(b, warnMins);
        const matchStatus =
          statusFilter === '全部' ||
          (statusFilter === '已过期' && info.status === 'expired') ||
          (statusFilter === '临期' && info.status === 'soon') ||
          (statusFilter === '正常' && info.status === 'ok');
        const matchQ = !q || [b.name, b.storage, b.note, b.expiryDate, info.displayExpiry].some(v => String(v || '').toLowerCase().includes(q));
        return matchStatus && matchQ;
      });

      const listHtml = filteredBatches.length === 0
        ? `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">没有找到匹配的效期批次。</div>`
        : filteredBatches.map(b => {
        const info = getExpiryInfo(b, warnMins);

        return `
          <article class="card glass p-4 space-y-2.5">
            <div class="flex items-start justify-between gap-2.5 relative z-10">
              <div class="min-w-0 flex-1">
                <h3 class="text-[15px] font-bold truncate">${escapeHtml(b.name)}</h3>
                <p class="text-[12px] mt-0.5" style="color: var(--muted);">到期：${escapeHtml(info.displayExpiry)} · ${escapeHtml(b.storage)}</p>
              </div>
              <span class="status-badge ${info.badgeCls} shrink-0 text-[11.5px] font-semibold px-2.5 py-1">${escapeHtml(info.badgeText)}</span>
            </div>
            ${b.note ? `<p class="text-[12px] leading-relaxed relative z-10" style="color: var(--muted);">${escapeHtml(b.note)}</p>` : ''}
            <div class="flex items-center justify-end gap-1.5 pt-2.5 border-t relative z-10" style="border-color: var(--divider);">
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
          </article>
        `;
      }).join('');

      container.innerHTML = summaryHtml + listHtml;
    }

    function updateExpiryPreview() {
      const form = document.getElementById('modal-form');
      if (!form) return;
      const modeInput = form.querySelector('input[name="expiryMode"]');
      const unitInput = form.querySelector('input[name="shelfLifeUnit"]');
      const valInput = form.querySelector('input[name="shelfLifeValue"]');
      const previewEl = document.getElementById('expiry-live-preview');
      if (!modeInput || !previewEl) return;
      const mode = modeInput.value === 'closing' ? 'closing' : 'duration';
      const unit = unitInput ? unitInput.value : 'hour';
      const val = valInput ? valInput.value : 1;
      const computed = computeExpiryFromShelfLife(mode, val, unit);
      previewEl.textContent = `预计到期：${computed.display}`;
    }

    function syncExpiryModeUI() {
      const form = document.getElementById('modal-form');
      if (!form) return;
      const modeInput = form.querySelector('input[name="expiryMode"]');
      const unitInput = form.querySelector('input[name="shelfLifeUnit"]');
      const durationControls = document.getElementById('expiry-duration-controls');
      const mode = modeInput && modeInput.value === 'closing' ? 'closing' : 'duration';
      const unit = unitInput ? unitInput.value : 'hour';

      form.querySelectorAll('[data-action="expiry-mode"]').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.mode === mode);
      });
      form.querySelectorAll('[data-action="expiry-unit"]').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.unit === unit);
      });
      if (durationControls) {
        durationControls.classList.toggle('is-disabled', mode === 'closing');
      }
      updateExpiryPreview();
    }

    function parseChineseNumber(str) {
      const s = String(str || '').trim();
      if (!s) return NaN;
      const map = { '零': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
      if (s === '十') return 10;
      if (s.includes('十')) {
        const parts = s.split('十');
        const tens = parts[0] === '' ? 1 : map[parts[0]];
        const ones = parts[1] === '' ? 0 : map[parts[1]];
        if (tens === undefined || ones === undefined) return NaN;
        return tens * 10 + ones;
      }
      if (map[s] !== undefined) return map[s];
      return NaN;
    }

    function parseSopShelfLife(raw) {
      const s = String(raw || '').trim();
      if (!s) return null;
      if (/当天打烊|今晚打烊|当日打烊|打烊|闭店|营业结束|不过夜|当日|当天|当晚|今晚/.test(s)) {
        return { mode: 'closing', value: null, unit: null };
      }
      if (/半\s*小时/.test(s)) {
        return { mode: 'duration', value: 30, unit: 'minute' };
      }
      if (/半\s*天/.test(s)) {
        return { mode: 'duration', value: 12, unit: 'hour' };
      }
      const m = s.match(/(\d+(?:\.\d+)?)\s*个?\s*(分钟|分|小时|hrs?|h|H|天|日)/);
      if (m) {
        const num = parseFloat(m[1]);
        if (!Number.isFinite(num) || num <= 0) return null;
        const rawUnit = m[2];
        if (rawUnit.startsWith('分')) {
          return { mode: 'duration', value: Math.max(1, Math.round(num)), unit: 'minute' };
        }
        if (rawUnit === '天' || rawUnit === '日') {
          if (!Number.isInteger(num)) {
            return { mode: 'duration', value: Math.max(1, Math.round(num * 24)), unit: 'hour' };
          }
          return { mode: 'duration', value: Math.max(1, num), unit: 'day' };
        }
        if (!Number.isInteger(num)) {
          return { mode: 'duration', value: Math.max(1, Math.round(num * 60)), unit: 'minute' };
        }
        return { mode: 'duration', value: Math.max(1, num), unit: 'hour' };
      }
      const cm = s.match(/([一二两三四五六七八九十]{1,3})\s*个?\s*(分钟|分|小时|天|日)/);
      if (cm) {
        const num = parseChineseNumber(cm[1]);
        if (!Number.isFinite(num) || num <= 0) return null;
        const rawUnit = cm[2];
        if (rawUnit.startsWith('分')) return { mode: 'duration', value: num, unit: 'minute' };
        if (rawUnit === '天' || rawUnit === '日') return { mode: 'duration', value: num, unit: 'day' };
        return { mode: 'duration', value: num, unit: 'hour' };
      }
      return null;
    }

    function normalizeSopStorage(raw) {
      return String(raw || '').trim();
    }

    function openExpiryModal(batch) {
      const isEdit = Boolean(batch);
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      const storageOpts = ['冷藏', '常温', '冷冻', '常温保温'];
      if (isEdit && batch.storage && !storageOpts.includes(batch.storage)) {
        storageOpts.unshift(batch.storage);
      }

      let initMode = 'duration';
      let initUnit = 'hour';
      let initVal = 4;
      if (isEdit) {
        if (batch.expiryMode === 'closing') {
          initMode = 'closing';
        } else if (batch.shelfLifeUnit && batch.shelfLifeValue) {
          initUnit = batch.shelfLifeUnit;
          initVal = batch.shelfLifeValue;
        } else {
          const dLeft = getDaysLeft(batch.expiryDate);
          initUnit = 'day';
          initVal = dLeft !== null && dLeft > 0 ? dLeft : 1;
        }
      }

      form.dataset.mode = isEdit ? 'edit-expiry' : 'create';
      if (isEdit) {
        form.dataset.editId = batch.id;
      } else {
        delete form.dataset.editId;
      }

      title.textContent = isEdit ? '编辑效期批次' : '记录效期批次';
      form.innerHTML = `
        <div class="relative">
          <label class="field-label">物品/批次名称 *</label>
          <input name="name" required autocomplete="off" value="${isEdit ? escapeHtml(batch.name) : ''}" placeholder="例如：已开封椰乳（2号），输入单字可联想备料" class="glass-input w-full" />
          <div id="expiry-sop-suggestions" class="expiry-sop-suggestions hidden"></div>
        </div>
        <div>
          <label class="field-label">到期时间 *</label>
          <input type="hidden" name="expiryMode" value="${initMode}" />
          <input type="hidden" name="shelfLifeUnit" value="${initUnit}" />
          <div class="expiry-panel space-y-3">
            <button type="button" data-action="expiry-mode" data-mode="duration" class="expiry-radio-row btn-tap">
              <span class="expiry-radio-dot" aria-hidden="true"></span>
              <span class="text-[13.5px] font-semibold">保质时长</span>
            </button>
            <div id="expiry-duration-controls" class="flex items-center gap-2 pl-7">
              <input name="shelfLifeValue" type="number" min="1" max="9999" inputmode="numeric" value="${initVal}" class="glass-input text-center font-semibold" style="width: 78px; padding: 0 10px;" />
              <div class="flex items-center gap-1.5 flex-1">
                <button type="button" data-action="expiry-unit" data-unit="minute" class="expiry-unit-pill btn-tap flex-1">分钟</button>
                <button type="button" data-action="expiry-unit" data-unit="hour" class="expiry-unit-pill btn-tap flex-1">小时</button>
                <button type="button" data-action="expiry-unit" data-unit="day" class="expiry-unit-pill btn-tap flex-1">天</button>
              </div>
            </div>
            <div class="border-t pt-2.5" style="border-color: var(--divider);">
              <button type="button" data-action="expiry-mode" data-mode="closing" class="expiry-radio-row btn-tap">
                <span class="expiry-radio-dot" aria-hidden="true"></span>
                <span class="text-[13.5px] font-semibold">当天打烊</span>
              </button>
            </div>
            <p id="expiry-live-preview" class="text-[12px] font-medium pl-7" style="color: var(--accent-deep);"></p>
          </div>
        </div>
        <div>
          <label class="field-label">保存方式</label>
          ${renderSelectShell({
            name: 'storage',
            selected: isEdit ? batch.storage : (storageOpts[0] || ''),
            options: storageOpts
          })}
        </div>
        <div>
          <label class="field-label">备注</label>
          <input name="note" value="${isEdit ? escapeHtml(batch.note || '') : ''}" placeholder="例如：晚班记得检查" class="glass-input w-full" />
        </div>
        ${renderModalFooter({
          isEdit,
          deleteAction: 'delete-expiry-modal',
          deleteId: isEdit ? batch.id : '',
          extraHtml: `<button type="button" data-action="save-and-print-expiry" class="btn-tap glass-chip inline-flex items-center justify-center gap-1.5 py-3 rounded-full text-[14px] font-bold" style="color: var(--accent-deep);"><i data-lucide="printer" class="w-4 h-4"></i> 打印</button>`,
          submitText: isEdit ? '保存修改' : '保存记录'
        })}
      `;
      syncExpiryModeUI();

      // 关联备料联想：输入单字即匹配备料标题，选中自动回填名称、保存方式与保质时长
      const nameInput = form.querySelector('input[name="name"]');
      const suggestBox = document.getElementById('expiry-sop-suggestions');

      if (nameInput && suggestBox) {
        let lastPickedTitle = '';
        let blurHideTimer = null;

        const hideSuggestions = () => {
          clearTimeout(blurHideTimer);
          suggestBox.classList.add('hidden');
        };

        const renderSuggestions = () => {
          const q = String(nameInput.value || '').trim().toLowerCase();
          if (!q || (lastPickedTitle && q === lastPickedTitle.toLowerCase())) {
            hideSuggestions();
            return;
          }
          const docs = typeof getSopDocs === 'function' ? getSopDocs() : [];
          const matches = docs
            .filter(d => d && String(d.title || '').toLowerCase().includes(q))
            .slice(0, 6);
          if (matches.length === 0) {
            hideSuggestions();
            return;
          }
          suggestBox.innerHTML = matches.map(d => {
            const meta = [d.storage, d.shelfLife].map(v => String(v || '').trim()).filter(Boolean).join(' · ');
            return `
              <button type="button" data-sop-id="${escapeHtml(d.id)}" class="expiry-sop-item btn-tap">
                <span class="expiry-sop-title">${escapeHtml(d.title)}</span>
                ${meta ? `<span class="expiry-sop-meta">${escapeHtml(meta)}</span>` : ''}
              </button>
            `;
          }).join('');
          suggestBox.classList.remove('hidden');
        };

        const applySopSuggestion = (docId) => {
          const docs = typeof getSopDocs === 'function' ? getSopDocs() : [];
          const doc = docs.find(d => d && String(d.id) === String(docId));
          if (!doc) return;

          const storageSelect = form.querySelector('select[name="storage"]');
          const modeInput = form.querySelector('input[name="expiryMode"]');
          const unitInput = form.querySelector('input[name="shelfLifeUnit"]');
          const valInput = form.querySelector('input[name="shelfLifeValue"]');

          lastPickedTitle = String(doc.title || '').trim();
          nameInput.value = lastPickedTitle;

          const filledParts = [];
          const mappedStorage = normalizeSopStorage(doc.storage);
          if (mappedStorage && storageSelect) {
            const exists = Array.from(storageSelect.options).some(o => o.value === mappedStorage);
            if (!exists) {
              const opt = document.createElement('option');
              opt.value = mappedStorage;
              opt.textContent = mappedStorage;
              storageSelect.appendChild(opt);
            }
            storageSelect.value = mappedStorage;
            const labelEl = storageSelect.closest('.select-shell')?.querySelector('.select-shell-label');
            if (labelEl) labelEl.textContent = mappedStorage;
            storageSelect.dispatchEvent(new Event('change', { bubbles: true }));
            filledParts.push('保存方式');
          }

          const parsedLife = parseSopShelfLife(doc.shelfLife);
          if (parsedLife && modeInput) {
            modeInput.value = parsedLife.mode;
            if (parsedLife.mode === 'duration') {
              if (valInput && parsedLife.value) valInput.value = String(parsedLife.value);
              if (unitInput && parsedLife.unit) unitInput.value = parsedLife.unit;
            }
            syncExpiryModeUI();
            filledParts.push('保质时长');
          }

          hideSuggestions();
          if (filledParts.length > 0) {
            showToast(`已从备料带入${filledParts.join('与')}`);
          } else {
            showToast(`已关联「${lastPickedTitle}」，该备料暂未填写可识别的保存方式或保质时长`);
          }
        };

        nameInput.addEventListener('input', () => {
          if (lastPickedTitle && nameInput.value.trim() !== lastPickedTitle) {
            lastPickedTitle = '';
          }
          renderSuggestions();
        });
        nameInput.addEventListener('focus', () => {
          clearTimeout(blurHideTimer);
          renderSuggestions();
        });
        nameInput.addEventListener('blur', () => {
          clearTimeout(blurHideTimer);
          blurHideTimer = setTimeout(() => {
            if (!suggestBox.contains(document.activeElement)) {
              hideSuggestions();
            }
          }, 260);
        });

        // 触屏与鼠标按下时先阻止失焦定时隐藏，避免点击尚未触发列表就被收起
        ['mousedown', 'pointerdown', 'touchstart'].forEach(evtName => {
          suggestBox.addEventListener(evtName, (ev) => {
            if (ev.target.closest('[data-sop-id]')) {
              clearTimeout(blurHideTimer);
              if (evtName === 'mousedown') ev.preventDefault();
            }
          }, evtName === 'touchstart' ? { passive: true } : undefined);
        });

        suggestBox.addEventListener('click', (ev) => {
          const itemBtn = ev.target.closest('[data-sop-id]');
          if (!itemBtn) return;
          ev.preventDefault();
          ev.stopPropagation();
          applySopSuggestion(itemBtn.dataset.sopId);
        });
      }

      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openEditExpiryModal(id) {
      const batch = state.batches.find(b => b.id === id);
      if (batch) openExpiryModal(batch);
    }
