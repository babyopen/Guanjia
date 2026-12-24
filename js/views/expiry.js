/**
 * views/expiry.js — 效期看板视图与效期批次表单
 */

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

