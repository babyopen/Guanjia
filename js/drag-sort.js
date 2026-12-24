/**
 * drag-sort.js — 分类卡片按住上下拖拽排序（兼容触屏与鼠标）
 */
(function setupCategoryDragSort() {
  const formEl = document.getElementById('modal-form');
  if (!formEl) return;

  const listConfigs = {
    'recipe-cat-list': {
      get: () => getRecipeCategories(),
      set: (next) => { state.settings.recipeCategories = next; },
      renderList: () => renderRecipeCategoriesList(),
      refreshTab: 'recipes'
    },
    'inv-cat-list': {
      get: () => getInventoryCategories(),
      set: (next) => { state.settings.inventoryCategories = next; },
      renderList: () => renderInventoryCategoriesList(),
      refreshTab: 'inventory'
    },
    'prep-cat-list': {
      get: () => getPrepCategories(),
      set: (next) => { state.settings.prepCategories = next; },
      renderList: () => renderPrepCategoriesList(),
      refreshTab: 'kb'
    }
  };

  let dragState = null;

  function startDrag(item, listEl, cfg, pointerId, clientY) {
    dragState = {
      item,
      listEl,
      cfg,
      pointerId,
      startY: clientY,
      lastY: clientY
    };
    item.classList.add('is-dragging');
    listEl.classList.add('is-reordering');
    document.body.classList.add('cat-dragging-lock');
    try {
      item.setPointerCapture(pointerId);
    } catch (err) {}
  }

  function onPointerMove(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    e.preventDefault();
    const { item, listEl } = dragState;
    const deltaY = e.clientY - dragState.startY;
    item.style.transform = `translateY(${deltaY}px) scale(1.02)`;

    const siblings = Array.from(listEl.querySelectorAll('.cat-drag-item'));
    const curIdx = siblings.indexOf(item);
    const itemRect = item.getBoundingClientRect();
    const itemMid = itemRect.top + itemRect.height / 2;

    for (let i = 0; i < siblings.length; i++) {
      if (i === curIdx) continue;
      const sib = siblings[i];
      const rect = sib.getBoundingClientRect();
      const sibMid = rect.top + rect.height / 2;
      if (i < curIdx && itemMid < sibMid) {
        listEl.insertBefore(item, sib);
        dragState.startY = e.clientY - (itemMid - (rect.top + itemRect.height / 2));
        item.style.transform = `translateY(${e.clientY - dragState.startY}px) scale(1.02)`;
        break;
      }
      if (i > curIdx && itemMid > sibMid) {
        listEl.insertBefore(item, sib.nextSibling);
        dragState.startY = e.clientY - (itemMid - (rect.bottom - itemRect.height / 2));
        item.style.transform = `translateY(${e.clientY - dragState.startY}px) scale(1.02)`;
        break;
      }
    }
  }

  function endDrag(e) {
    if (!dragState) return;
    if (e && e.pointerId !== dragState.pointerId) return;
    const { item, listEl, cfg, pointerId } = dragState;
    dragState = null;

    try {
      if (item.hasPointerCapture(pointerId)) item.releasePointerCapture(pointerId);
    } catch (err) {}

    item.style.transform = '';
    item.classList.remove('is-dragging');
    listEl.classList.remove('is-reordering');
    document.body.classList.remove('cat-dragging-lock');

    const curCats = [...cfg.get()];
    const order = Array.from(listEl.querySelectorAll('.cat-drag-item'))
      .map(el => Number(el.dataset.dragIndex))
      .filter(i => Number.isInteger(i) && i >= 0 && i < curCats.length);

    const changed = order.length === curCats.length && order.some((origIdx, pos) => origIdx !== pos);
    if (changed) {
      const nextCats = order.map(origIdx => curCats[origIdx]);
      cfg.set(nextCats);
      saveState();
      cfg.renderList();
      if (activeTab === cfg.refreshTab) renderFilterBar();
      showToast('分类顺序已更新');
    }
  }

  formEl.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const item = e.target.closest('.cat-drag-item');
    if (!item) return;
    const listEl = item.parentElement;
    const cfg = listEl && listConfigs[listEl.id];
    if (!cfg) return;

    const isHandle = Boolean(e.target.closest('[data-drag-handle]'));
    const isInteractive = Boolean(e.target.closest('input, button, select, textarea'));
    if (!isHandle && isInteractive) return;

    if (isHandle) {
      e.preventDefault();
      startDrag(item, listEl, cfg, e.pointerId, e.clientY);
      return;
    }

    // 在卡片空白处长按 200ms 后启动拖拽，避免误触滚动
    const pid = e.pointerId;
    const startY = e.clientY;
    const timer = setTimeout(() => {
      cleanupHold();
      startDrag(item, listEl, cfg, pid, startY);
    }, 200);

    function cancelOnMove(ev) {
      if (ev.pointerId === pid && Math.abs(ev.clientY - startY) > 8) {
        cleanupHold();
      }
    }
    function cleanupHold() {
      clearTimeout(timer);
      window.removeEventListener('pointermove', cancelOnMove);
      window.removeEventListener('pointerup', cleanupHold);
      window.removeEventListener('pointercancel', cleanupHold);
    }
    window.addEventListener('pointermove', cancelOnMove, { passive: true });
    window.addEventListener('pointerup', cleanupHold);
    window.addEventListener('pointercancel', cleanupHold);
  });

  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
})();
