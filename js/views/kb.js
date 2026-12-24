/**
 * views/kb.js — SOP 知识库视图与文档编辑弹窗
 */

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

