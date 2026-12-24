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
        <div>
          <label class="field-label">物品/批次名称 *</label>
          <input name="name" required value="${isEdit ? escapeHtml(batch.name) : ''}" placeholder="例如：已开封椰乳（2号）" class="glass-input w-full" />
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
        <div class="grid ${isEdit ? 'grid-cols-3' : 'grid-cols-2'} gap-2.5 pt-1">
          ${isEdit ? `<button type="button" data-action="delete-expiry-modal" data-id="${escapeHtml(batch.id)}" class="btn-tap btn-danger-soft py-3 rounded-full text-[13.5px] font-semibold">删除</button>` : ''}
          <button type="button" data-action="save-and-print-expiry" class="btn-tap glass-chip inline-flex items-center justify-center gap-1.5 py-3 rounded-full text-[14px] font-bold" style="color: var(--accent-deep);">
            <i data-lucide="printer" class="w-4 h-4"></i> 打印
          </button>
          <button type="submit" class="btn-tap glass-pill-btn py-3 rounded-full text-[14px] font-bold text-white">${isEdit ? '保存修改' : '保存记录'}</button>
        </div>
      `;
      syncExpiryModeUI();
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openEditExpiryModal(id) {
      const batch = state.batches.find(b => b.id === id);
      if (batch) openExpiryModal(batch);
    }
