/**
 * components.js — 通用 UI 封装组件：筛选胶囊栏、规格/份量选择器、表单底部栏、统一标签打印弹窗
 */

function renderFilterPills({ options = [], active = '全部', dataAttr = 'data-filter' } = {}) {
  return options.map(opt => {
    const isActive = opt === active;
    return `<button type="button" ${dataAttr}="${escapeHtml(opt)}" class="filter-pill btn-tap ${isActive ? 'is-active' : ''}">${escapeHtml(opt)}</button>`;
  }).join('');
}

function renderPillSelector({
  label = '',
  options = [],
  active = '',
  action = '',
  id = '',
  dataAttr = 'data-size',
  extraClass = '',
  pillClass = 'cup-size-pill btn-tap',
  msgIdx = null,
  cardIdx = null,
  showLabel = true
} = {}) {
  const labelHtml = (showLabel && label)
    ? `<span class="cup-size-label">${escapeHtml(label)}</span>`
    : '';
  const extraData = [
    id !== '' && id !== null && id !== undefined ? `data-id="${escapeHtml(id)}"` : '',
    msgIdx !== null && msgIdx !== undefined ? `data-msg="${escapeHtml(msgIdx)}"` : '',
    cardIdx !== null && cardIdx !== undefined ? `data-card="${escapeHtml(cardIdx)}"` : ''
  ].filter(Boolean).join(' ');
  const pillsHtml = options.map(opt => {
    const value = typeof opt === 'object' && opt !== null ? opt.value : opt;
    const text = typeof opt === 'object' && opt !== null ? (opt.label ?? opt.value) : opt;
    const disabled = typeof opt === 'object' && opt !== null ? Boolean(opt.disabled) : false;
    const cls = typeof opt === 'object' && opt !== null && opt.extraClass ? opt.extraClass : '';
    const isActive = value === active;
    return `<button type="button" data-action="${escapeHtml(action)}" ${extraData} ${dataAttr}="${escapeHtml(value)}" ${disabled ? 'disabled' : ''} class="${pillClass} ${cls} ${isActive ? 'is-active' : ''} ${disabled ? 'opacity-45' : ''}">${escapeHtml(text)}</button>`;
  }).join('');
  return `<div class="flex items-center gap-1.5 flex-wrap ${extraClass}">${labelHtml}${pillsHtml}</div>`;
}

function renderHistoryModalBody({
  headerHtml = '',
  sectionMeta = '',
  emptyText = '暂无历史记录。',
  itemsHtml = ''
} = {}) {
  const bodyHtml = itemsHtml
    ? `<div class="space-y-2">${itemsHtml}</div>`
    : `<div class="variant-editor-card text-center py-6 text-[13px]" style="color: var(--muted);">${escapeHtml(emptyText)}</div>`;
  return `
    ${headerHtml}
    ${sectionMeta ? `<p class="text-[12px]" style="color: var(--muted);">${escapeHtml(sectionMeta)}</p>` : ''}
    ${bodyHtml}
    <button type="button" data-action="close-modal-btn" class="btn-tap glass-chip w-full py-2.5 rounded-full text-[13.5px] font-semibold">完成</button>
  `;
}

function renderDraggableCategoryList({
  categories = [],
  indexAttr = 'data-cat-index',
  inputAttr = 'data-cat-input',
  renameAction = '',
  deleteAction = ''
} = {}) {
  return categories.map((cat, idx) => `
    <div class="variant-editor-card cat-drag-item flex items-center gap-1.5" ${indexAttr}="${idx}" data-drag-index="${idx}">
      <span class="cat-drag-handle shrink-0" data-drag-handle aria-label="按住拖动排序">
        <i data-lucide="grip-vertical" class="w-4 h-4"></i>
      </span>
      <input type="text" ${inputAttr}="${idx}" value="${escapeHtml(cat)}" class="glass-input flex-1 min-w-0 px-3 py-2 rounded-xl text-[13.5px] font-medium" />
      <button type="button" data-action="${escapeHtml(renameAction)}" data-index="${idx}" class="btn-tap glass-chip px-2.5 py-2 rounded-xl text-[12px] font-semibold shrink-0" style="color: var(--accent-deep);">保存</button>
      ${categories.length > 1 ? `<button type="button" data-action="${escapeHtml(deleteAction)}" data-index="${idx}" class="btn-tap btn-danger-soft px-2.5 py-2 rounded-xl text-[12px] font-semibold shrink-0">删除</button>` : ''}
    </div>
  `).join('');
}

function renderModalFooter({ isEdit = false, deleteAction = '', deleteId = '', extraHtml = '', submitText = '' } = {}) {
  const deleteBtn = isEdit && deleteAction
    ? `<button type="button" data-action="${escapeHtml(deleteAction)}" data-id="${escapeHtml(deleteId)}" class="btn-tap btn-danger-soft py-3 rounded-full text-[13.5px] font-semibold">删除</button>`
    : '';
  const cols = (isEdit && deleteAction ? 1 : 0) + (extraHtml ? 1 : 0) + 1;
  const gridCls = cols === 3 ? 'grid-cols-3' : (cols === 2 ? 'grid-cols-2' : 'grid-cols-1');
  const label = submitText || (isEdit ? '保存修改' : '保存');
  return `<div class="grid ${gridCls} gap-2.5 pt-1">${deleteBtn}${extraHtml}<button type="submit" class="btn-tap glass-pill-btn py-3 rounded-full text-[14px] font-bold text-white">${escapeHtml(label)}</button></div>`;
}

let __activePrintBatch = null;

function openLabelPrintModal(batch) {
  if (!batch) return;
  __activePrintBatch = batch;
  const cfg = getPrinterSettings();
  const ready = Boolean(cfg.user && cfg.ukey && cfg.sn);
  const info = getExpiryInfo(batch, getWarnMinutes());
  const openedAt = formatDateTime ? formatDateTime(new Date()) : '';
  const footerText = batch.note ? `备注：${String(batch.note).slice(0, 14)}` : ((state.account && state.account.storeName) || 'Tea Space');
  const copies = Math.max(1, Math.min(20, Number(cfg.copies) || 1));
  const w = Math.max(20, Number(cfg.paperWidth) || 40);
  const h = Math.max(15, Number(cfg.paperHeight) || 30);
  const aspect = Math.max(1.1, Math.min(2.4, w / h)).toFixed(2);

  const title = document.getElementById('modal-title');
  const form = document.getElementById('modal-form');
  form.dataset.mode = 'print-label';
  delete form.dataset.editId;

  title.textContent = '打印标签';
  form.innerHTML = `
    <div>
      <label class="field-label">标签预览（${w}×${h}mm）</label>
      <div class="flex justify-center py-2">
        <div style="width: 100%; max-width: 260px; aspect-ratio: ${aspect}; background: #ffffff; color: #18181b; border-radius: 12px; border: 1px solid rgba(0,0,0,0.12); padding: 14px; display: flex; flex-direction: column; gap: 4px; box-shadow: 0 8px 20px rgba(0,0,0,0.12);">
          <div style="font-size: 16px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(batch.name)}</div>
          <div style="font-size: 12px; opacity: 0.82;">保存：${escapeHtml(batch.storage || '冷藏')}</div>
          <div style="font-size: 12px; font-weight: 600; opacity: 0.92;">到期：${escapeHtml(info.labelExpiry || info.displayExpiry || '')}</div>
          ${openedAt ? `<div style="font-size: 11px; opacity: 0.72;">开封：${escapeHtml(openedAt)}</div>` : ''}
          <div style="margin-top: auto; font-size: 11px; opacity: 0.68; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(footerText)}</div>
        </div>
      </div>
    </div>
    <div class="variant-editor-card space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-[13.5px] font-semibold">打印份数</span>
        <div class="flex items-center gap-2">
          <button type="button" data-action="print-copies-step" data-delta="-1" class="btn-tap glass-chip w-8 h-8 rounded-full flex items-center justify-center font-bold">−</button>
          <input id="print-copies-input" name="copies" type="number" min="1" max="20" value="${copies}" class="glass-input text-center font-bold" style="width: 56px; height: 34px; padding: 0 6px;" />
          <button type="button" data-action="print-copies-step" data-delta="1" class="btn-tap glass-chip w-8 h-8 rounded-full flex items-center justify-center font-bold">+</button>
        </div>
      </div>
      <div class="flex items-center justify-between text-[12.5px]" style="color: var(--muted);">
        <span>出纸方向</span>
        <span>${cfg.direction === 0 ? '反向（0）' : '正向（1）'}</span>
      </div>
      ${ready ? '' : `
        <div class="pt-2 border-t flex items-center justify-between gap-2" style="border-color: var(--divider);">
          <span class="text-[12px] font-medium" style="color: #D97706;">尚未配置飞鹅云打印机</span>
          <button type="button" data-action="goto-printer-settings" class="btn-tap glass-chip px-3 py-1 rounded-full text-[12px] font-semibold" style="color: var(--accent-deep);">去配置</button>
        </div>
      `}
    </div>
    <div id="print-modal-result" class="hidden variant-editor-card text-[12.5px] leading-relaxed"></div>
    <div class="grid grid-cols-2 gap-2.5 pt-1">
      <button type="button" data-action="close-modal-btn" class="btn-tap glass-chip py-3 rounded-full text-[14px] font-semibold">取消</button>
      <button id="print-modal-submit" type="submit" ${ready ? '' : 'disabled'} class="btn-tap glass-pill-btn py-3 rounded-full text-[14px] font-bold text-white" style="${ready ? '' : 'opacity: 0.5;'}">确认打印（${copies} 份）</button>
    </div>
  `;
  showModal();
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

function syncPrintCopiesUI(nextVal) {
  const clamped = Math.max(1, Math.min(20, Math.round(Number(nextVal) || 1)));
  const input = document.getElementById('print-copies-input');
  const submitBtn = document.getElementById('print-modal-submit');
  if (input) input.value = String(clamped);
  if (submitBtn) submitBtn.textContent = `确认打印（${clamped} 份）`;
  return clamped;
}
