/**
 * views/kb.js — 备料视图与编辑弹窗（对齐配方页快速检索与多规格切换）
 */

    function getActivePrepVariant(doc) {
      const list = Array.isArray(doc && doc.variants) ? doc.variants : [];
      if (list.length === 0) return null;
      const chosen = doc && selectedPrepSizes[doc.id];
      if (chosen) {
        const hit = list.find(v => v.size === chosen);
        if (hit) return hit;
      }
      return list[0];
    }

    function splitPrepKeyValue(line) {
      const text = String(line || '');
      const idxCn = text.indexOf('：');
      const idxEn = text.indexOf(':');
      let sepIdx = -1;
      if (idxCn >= 0 && idxEn >= 0) sepIdx = Math.min(idxCn, idxEn);
      else sepIdx = idxCn >= 0 ? idxCn : idxEn;
      if (sepIdx <= 0) return null;
      const key = text.slice(0, sepIdx).trim();
      const val = text.slice(sepIdx + 1).trim();
      if (!key || key.length > 14) return null;
      return { key, val };
    }

    function renderPrepKeyValueLines(raw) {
      const lines = String(raw || '').split('\n').map(l => l.trim()).filter(Boolean);
      if (lines.length === 0) return '';
      return lines.map(line => {
        const kv = splitPrepKeyValue(line);
        if (!kv) {
          return `<div class="prep-kv-plain">${escapeHtml(line)}</div>`;
        }
        return `<div class="prep-kv-row"><span class="prep-kv-key">${escapeHtml(kv.key)}</span><span class="prep-kv-val">${escapeHtml(kv.val)}</span></div>`;
      }).join('');
    }

    function renderKb() {
      const container = document.getElementById('view-kb');
      if (!container) return;
      const docs = getSopDocs();
      if (docs.length === 0) {
        container.innerHTML = `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">还没有备料条目，点击右上角「新备料」开始添加吧。</div>`;
        return;
      }
      const q = searchQuery.trim().toLowerCase();
      const cat = filters.kb || '全部';
      const filtered = docs.filter(doc => {
        const matchCat = cat === '全部' || doc.category === cat;
        if (!matchCat) return false;
        if (!q) return true;
        const vList = Array.isArray(doc.variants) ? doc.variants : [];
        const fields = [
          doc.title, doc.category, doc.summary, doc.storage, doc.shelfLife,
          doc.vessel, doc.utensils, doc.content, doc.tips, doc.yieldInfo,
          ...vList.flatMap(v => [v.size, v.ingredients, v.yieldInfo])
        ];
        return fields.some(v => String(v || '').toLowerCase().includes(q));
      });
      if (filtered.length === 0) {
        container.innerHTML = `<div class="card glass p-7 text-center text-sm" style="color: var(--muted);">没有找到匹配的备料条目，换个关键词或分类试试。</div>`;
        return;
      }
      container.innerHTML = filtered.map(doc => {
        const expanded = expandedKbId === doc.id;
        const variants = Array.isArray(doc.variants) ? doc.variants : [];
        const activeVar = getActivePrepVariant(doc);
        const pillsHtml = variants.length > 0
          ? `<div class="cup-size-row">
              <span class="cup-size-label">份量：</span>
              ${variants.map(v => {
                const isActive = activeVar && v.size === activeVar.size;
                return `<button type="button" data-action="switch-prep-size" data-id="${escapeHtml(doc.id)}" data-size="${escapeHtml(v.size)}" class="cup-size-pill ${isActive ? 'is-active' : ''}">${escapeHtml(v.size)}</button>`;
              }).join('')}
            </div>`
          : '';
        const metaChips = [];
        if (doc.shelfLife) metaChips.push(`<span class="glass-chip num-warning text-[10.5px] px-2 py-0.5 rounded-full font-semibold">${escapeHtml(doc.shelfLife)}</span>`);
        if (doc.storage && doc.storage !== '现炸出品') metaChips.push(`<span class="glass-chip text-[10.5px] px-2 py-0.5 rounded-full font-medium" style="color: var(--muted);">${escapeHtml(doc.storage)}</span>`);
        const utensilsLine = [
          doc.vessel ? `器皿：${doc.vessel}` : '',
          doc.utensils && doc.utensils !== '/' ? `器具：${doc.utensils}` : ''
        ].filter(Boolean).join(' · ');
        const yieldText = (activeVar && activeVar.yieldInfo) ? activeVar.yieldInfo : (doc.yieldInfo || '');
        const stepsHtml = typeof renderHighlightedStepsHtml === 'function'
          ? renderHighlightedStepsHtml(doc.content)
          : escapeHtml(doc.content);

        return `
          <article class="card glass">
            <div class="p-4 flex items-center justify-between gap-3 relative z-10">
              <div class="min-w-0 flex-1">
                <button type="button" data-action="toggle-kb" data-id="${escapeHtml(doc.id)}" class="w-full text-left">
                  <div class="flex items-center gap-2 flex-wrap">
                    <h3 class="text-[17px] font-bold tracking-tight">${escapeHtml(doc.title)}</h3>
                    <span class="glass-chip text-[11px] px-2.5 py-0.5 rounded-full font-semibold" style="color: var(--accent-deep);">${escapeHtml(doc.category)}</span>
                  </div>
                  ${metaChips.length > 0 ? `<div class="flex items-center gap-1.5 flex-wrap mt-1.5">${metaChips.join('')}</div>` : ''}
                  ${(!variants.length && doc.summary) ? `<p class="text-[12px] mt-1 leading-relaxed" style="color: var(--muted);">${escapeHtml(doc.summary)}</p>` : ''}
                </button>
                ${pillsHtml}
              </div>
              <button type="button" data-action="toggle-kb" data-id="${escapeHtml(doc.id)}" aria-label="${expanded ? '收起备料' : '展开备料'}" class="btn-tap glass-chip w-8 h-8 rounded-full flex items-center justify-center shrink-0" style="color: var(--muted);">
                <i data-lucide="${expanded ? 'chevron-up' : 'chevron-down'}" class="w-4 h-4"></i>
              </button>
            </div>
            ${expanded ? `
              <div class="px-4 pb-4 pt-3 border-t space-y-3 relative z-10" style="border-color: var(--divider);">
                ${activeVar ? `
                  <div>
                    <p class="prep-section-label"><i data-lucide="flask-conical" class="w-3.5 h-3.5"></i><span>原料配比（${escapeHtml(activeVar.size)}）</span></p>
                    <div class="recipe-ingredients-box text-[13.5px] leading-relaxed rounded-[18px] p-3.5 space-y-1.5">${renderPrepKeyValueLines(activeVar.ingredients)}</div>
                  </div>
                ` : ''}
                ${utensilsLine ? `
                  <div>
                    <p class="prep-section-label"><i data-lucide="wrench" class="w-3.5 h-3.5"></i><span>器皿与器具</span></p>
                    <div class="recipe-ingredients-box text-[13px] leading-relaxed rounded-[16px] px-3.5 py-2.5" style="color: var(--muted);">${escapeHtml(utensilsLine)}</div>
                  </div>
                ` : ''}
                ${doc.content ? `
                  <div>
                    <p class="prep-section-label"><i data-lucide="list-ordered" class="w-3.5 h-3.5"></i><span>${activeVar ? '制作步骤' : '备料与操作说明'}</span></p>
                    <div class="recipe-ingredients-box text-[13.5px] leading-[1.68] whitespace-pre-line rounded-[18px] p-3.5">${stepsHtml}</div>
                  </div>
                ` : ''}
                ${yieldText ? `
                  <div>
                    <p class="prep-section-label num-ok"><i data-lucide="cup-soda" class="w-3.5 h-3.5"></i><span>参考出杯 / 份量</span></p>
                    <div class="kb-yield-box text-[13px] leading-relaxed rounded-[16px] p-3 space-y-1">${renderPrepKeyValueLines(yieldText)}</div>
                  </div>
                ` : ''}
                ${doc.tips ? `
                  <div>
                    <p class="prep-section-label num-warning"><i data-lucide="alert-triangle" class="w-3.5 h-3.5"></i><span>注意事项</span></p>
                    <div class="kb-tips-box text-[13px] leading-relaxed whitespace-pre-line rounded-[16px] p-3">${escapeHtml(doc.tips)}</div>
                  </div>
                ` : ''}
                <div class="flex items-center justify-between gap-2 pt-1 flex-wrap">
                  <span class="text-[11.5px]" style="color: var(--muted);">更新于 ${escapeHtml(doc.updatedAt || offsetDate(0))}</span>
                  <div class="flex items-center gap-2 flex-wrap">
                    <button type="button" data-action="kb-history" data-id="${escapeHtml(doc.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full" style="color: var(--muted);">
                      <i data-lucide="history" class="w-3.5 h-3.5"></i> v${getItemVersion(doc)} · 历史${Array.isArray(doc.revisions) && doc.revisions.length > 0 ? ` (${doc.revisions.length})` : ''}
                    </button>
                    <button type="button" data-action="edit-kb" data-id="${escapeHtml(doc.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full" style="color: var(--accent-deep);">
                      <i data-lucide="pencil" class="w-3.5 h-3.5"></i> 编辑
                    </button>
                    <button type="button" data-action="delete-kb" data-id="${escapeHtml(doc.id)}" class="btn-tap btn-danger-soft inline-flex items-center gap-1 text-[12px] font-semibold px-3 py-1.5 rounded-full">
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

      const cats = [...getPrepCategories()];
      if (isEdit && doc.category && !cats.includes(doc.category)) {
        cats.unshift(doc.category);
      }
      form.dataset.mode = isEdit ? 'edit-kb' : 'create-kb';
      if (isEdit) {
        form.dataset.editId = doc.id;
      } else {
        delete form.dataset.editId;
      }
      title.textContent = isEdit ? '编辑备料' : '新建备料';
      form.innerHTML = `
        <div>
          <label class="field-label">备料名称 *</label>
          <input name="title" required value="${isEdit ? escapeHtml(doc.title) : ''}" placeholder="例如：摇美味奶茶 / 黄金珍珠" class="glass-input w-full" />
        </div>
        <div>
          <label class="field-label">所属分类</label>
          ${renderSelectShell({
            name: 'category',
            selected: isEdit ? doc.category : (cats[0] || DEFAULT_SOP_CATEGORIES[0]),
            options: cats
          })}
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label class="field-label">保存方式</label>
            <input name="storage" value="${isEdit ? escapeHtml(doc.storage || '') : ''}" placeholder="如：冷藏 / 保温桶" class="glass-input w-full" />
          </div>
          <div>
            <label class="field-label">保质期 / 时长</label>
            <input name="shelfLife" value="${isEdit ? escapeHtml(doc.shelfLife || '') : ''}" placeholder="如：4小时 / 3天" class="glass-input w-full" />
          </div>
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label class="field-label">存储器皿</label>
            <input name="vessel" value="${isEdit ? escapeHtml(doc.vessel || '') : ''}" placeholder="如：量壶 / 份数盒" class="glass-input w-full" />
          </div>
          <div>
            <label class="field-label">取用器具</label>
            <input name="utensils" value="${isEdit ? escapeHtml(doc.utensils || '') : ''}" placeholder="如：0.5cm漏勺" class="glass-input w-full" />
          </div>
        </div>
        <div>
          <label class="field-label">摘要说明</label>
          <input name="summary" value="${isEdit ? escapeHtml(doc.summary || '') : ''}" placeholder="一句话概括本项备料重点" class="glass-input w-full" />
        </div>
        <div>
          <label class="field-label">制作步骤 / 操作说明 *</label>
          <textarea name="content" rows="5" required placeholder="1. ...\n2. ...\n3. ..." class="glass-input w-full px-3.5 py-2.5 rounded-2xl text-[13.5px]">${isEdit ? escapeHtml(doc.content || '') : ''}</textarea>
        </div>
        <div>
          <label class="field-label">参考出杯 / 份量（可选）</label>
          <textarea name="yieldInfo" rows="2" placeholder="如：1L/瓶 · 某饮品 5 杯" class="glass-input w-full px-3.5 py-2 rounded-2xl text-[13px]">${isEdit ? escapeHtml(doc.yieldInfo || '') : ''}</textarea>
        </div>
        <div>
          <label class="field-label">注意事项 / 补救方法（可选）</label>
          <textarea name="tips" rows="2" placeholder="如：不能用热水解冻 / 开封后冷藏3天" class="glass-input w-full px-3.5 py-2 rounded-2xl text-[13px]">${isEdit ? escapeHtml(doc.tips || '') : ''}</textarea>
        </div>
        <div class="space-y-2 pt-1">
          <button type="submit" class="btn-tap glass-pill-btn w-full py-3 rounded-full text-[14px] font-bold text-white">${isEdit ? '保存修改' : '保存备料'}</button>
          ${isEdit ? `
            <div class="variant-editor-card space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-[12px] font-semibold" style="color: var(--muted);">版本留档（当前 v${getItemVersion(doc)}）</span>
                <span class="text-[11px]" style="color: var(--muted);">存后变为 v${getItemVersion(doc) + 1}</span>
              </div>
              <input id="kb-version-note-input" type="text" placeholder="修改备注（选填，如：煮制时间缩短 2 分钟）" class="glass-input w-full px-3 py-2 rounded-xl text-[12.5px]" />
              <button type="button" data-action="save-kb-new-version" data-id="${escapeHtml(doc.id)}" class="btn-tap glass-chip w-full py-2.5 rounded-full text-[13px] font-semibold" style="color: var(--accent-deep);">保存为新版本</button>
            </div>
          ` : ''}
        </div>
      `;
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openKbHistoryModal(id) {
      const doc = getSopDocs().find(d => d.id === id);
      if (!doc) return;
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      if (!title || !form) return;

      const curVer = getItemVersion(doc);
      const revisions = Array.isArray(doc.revisions) ? doc.revisions : [];
      form.dataset.mode = 'kb-history';
      delete form.dataset.editId;
      title.textContent = `版本历史 · ${doc.title}`;

      const listHtml = revisions.length === 0
        ? `<div class="variant-editor-card text-center py-6 text-[13px]" style="color: var(--muted);">暂无历史版本，在「编辑」里点击「保存为新版本」即可留档。</div>`
        : revisions.map(rev => {
            const metaLine = [
              rev.storage ? `保存：${rev.storage}` : '',
              rev.shelfLife ? `效期：${rev.shelfLife}` : '',
              rev.vessel ? `器皿：${rev.vessel}` : '',
              rev.utensils ? `器具：${rev.utensils}` : ''
            ].filter(Boolean).join(' · ');
            const variants = Array.isArray(rev.variants) ? rev.variants : [];
            const varsHtml = variants.map(v => `
              <div class="space-y-1">
                <p class="text-[11px] font-bold" style="color: var(--accent-deep);">【${escapeHtml(v.size)}】原料配比</p>
                <div class="recipe-ingredients-box text-[12.5px] rounded-xl p-2.5 whitespace-pre-line">${escapeHtml(v.ingredients || '暂未填写')}</div>
                ${String(v.yieldInfo || '').trim() ? `<div class="text-[11.5px]" style="color: var(--muted);">参考出杯：${escapeHtml(v.yieldInfo)}</div>` : ''}
              </div>
            `).join('');
            return `
              <div class="variant-editor-card space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="text-[14px] font-bold">v${rev.version}</span>
                      <span class="glass-chip text-[10.5px] px-2 py-0.5 rounded-full" style="color: var(--muted);">${rev.source === 'restore' ? '回滚备份' : '手动保存'}</span>
                    </div>
                    ${rev.note ? `<p class="text-[12.5px] mt-1">${escapeHtml(rev.note)}</p>` : ''}
                    <p class="text-[11px] mt-0.5" style="color: var(--muted);">${escapeHtml(rev.savedAt || '')}</p>
                  </div>
                  <button type="button" data-action="toggle-rev-preview" data-rev="${escapeHtml(rev.id)}" class="btn-tap glass-chip px-2.5 py-1 rounded-full text-[11.5px] font-semibold shrink-0" style="color: var(--muted);">查看</button>
                </div>
                <div id="rev-preview-${escapeHtml(rev.id)}" class="hidden pt-2 border-t space-y-2" style="border-color: var(--divider);">
                  ${metaLine ? `<div class="text-[12px]" style="color: var(--muted);">${escapeHtml(metaLine)}</div>` : ''}
                  ${varsHtml}
                  ${rev.content ? `
                    <div class="space-y-1">
                      <p class="text-[11px] font-bold" style="color: var(--accent-deep);">制作步骤 / 操作说明</p>
                      <div class="recipe-ingredients-box text-[12.5px] rounded-xl p-2.5 whitespace-pre-line">${escapeHtml(rev.content)}</div>
                    </div>
                  ` : ''}
                  ${rev.yieldInfo ? `
                    <div class="text-[12px]" style="color: var(--muted);">参考出杯 / 份量：${escapeHtml(rev.yieldInfo)}</div>
                  ` : ''}
                  ${rev.tips ? `
                    <div class="text-[12px]" style="color: var(--muted);">注意事项：${escapeHtml(rev.tips)}</div>
                  ` : ''}
                  <div class="flex justify-end pt-1">
                    <button type="button" data-action="restore-kb-rev" data-id="${escapeHtml(doc.id)}" data-rev="${escapeHtml(rev.id)}" class="btn-tap glass-chip inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-semibold" style="color: var(--accent-deep);">
                      <i data-lucide="undo-2" class="w-3.5 h-3.5"></i> 恢复此版本
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join('');

      form.innerHTML = `
        <div class="variant-editor-card flex items-center justify-between">
          <div>
            <div class="flex items-center gap-1.5">
              <span class="text-[15px] font-bold">v${curVer}</span>
              <span class="glass-chip text-[10.5px] px-2 py-0.5 rounded-full font-semibold" style="color: var(--accent-deep);">使用中</span>
            </div>
            <p class="text-[12px] mt-0.5" style="color: var(--muted);">${escapeHtml(doc.category)}${doc.updatedAt ? ` · 更新于 ${escapeHtml(doc.updatedAt)}` : ''}</p>
          </div>
          <span class="text-[11.5px]" style="color: var(--muted);">共 ${revisions.length} 条快照</span>
        </div>
        <div class="space-y-2">${listHtml}</div>
        <button type="button" data-action="close-modal-btn" class="btn-tap glass-chip w-full py-2.5 rounded-full text-[13.5px] font-semibold">完成</button>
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

    function renderPrepCategoriesList() {
      const listEl = document.getElementById('prep-cat-list');
      if (!listEl) return;
      const cats = getPrepCategories();
      listEl.innerHTML = cats.map((cat, idx) => `
        <div class="variant-editor-card cat-drag-item flex items-center gap-1.5" data-prep-cat-index="${idx}" data-drag-index="${idx}">
          <span class="cat-drag-handle shrink-0" data-drag-handle aria-label="按住拖动排序">
            <i data-lucide="grip-vertical" class="w-4 h-4"></i>
          </span>
          <input type="text" data-prep-cat-input="${idx}" value="${escapeHtml(cat)}" class="glass-input flex-1 min-w-0 px-3 py-2 rounded-xl text-[13.5px] font-medium" />
          <button type="button" data-action="rename-prep-cat" data-index="${idx}" class="btn-tap glass-chip px-2.5 py-2 rounded-xl text-[12px] font-semibold shrink-0" style="color: var(--accent-deep);">保存</button>
          ${cats.length > 1 ? `<button type="button" data-action="delete-prep-cat" data-index="${idx}" class="btn-tap btn-danger-soft px-2.5 py-2 rounded-xl text-[12px] font-semibold shrink-0">删除</button>` : ''}
        </div>
      `).join('');
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    function openPrepSettingsModal() {
      const title = document.getElementById('modal-title');
      const form = document.getElementById('modal-form');
      if (!title || !form) return;

      form.dataset.mode = 'prep-settings';
      delete form.dataset.editId;
      title.textContent = '备料设置 · 分类管理';
      form.innerHTML = `
        <p class="text-[12.5px] leading-relaxed" style="color: var(--muted);">按住卡片或左侧手柄上下拖动可调整顺序；默认和自定义分类都可改名，改名后已有备料会自动同步。</p>
        <div class="flex gap-2">
          <input id="new-prep-cat-input" type="text" placeholder="输入新备料分类（如 糖浆预调）" class="glass-input flex-1 min-w-0 px-3 py-2.5 rounded-xl text-[13.5px]" />
          <button type="button" data-action="add-prep-cat" class="btn-tap glass-pill-btn px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-white shrink-0">+ 添加</button>
        </div>
        <div id="prep-cat-list" class="space-y-2"></div>
        <button type="submit" class="btn-tap glass-chip w-full py-2.5 rounded-full text-[13.5px] font-semibold">完成</button>
      `;

      renderPrepCategoriesList();
      showModal();
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }
