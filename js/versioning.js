/**
 * versioning.js — 配方/备料 SOP 版本管理与仓库盘点记录
 * --------------------------------------------------
 * 需在 js/store.js 之前加载（sanitizeState 依赖本文件提供的 sanitize 函数与上限常量）。
 */

const MAX_REVISIONS = 20;
const MAX_STOCKTAKE_LOGS = 30;

/* ========== 配方与备料 SOP 版本管理（手动保存快照 / 查看旧版 / 一键回滚） ========== */

function formatRevisionTime() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getItemVersion(item) {
  const v = Number(item && item.version);
  return Number.isFinite(v) && v >= 1 ? Math.round(v) : 1;
}

function sanitizeRecipeRevisions(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(r => r && typeof r === 'object')
    .slice(0, MAX_REVISIONS)
    .map(r => ({
      id: String(r.id || createId('rv')),
      version: Number.isFinite(Number(r.version)) && Number(r.version) >= 1 ? Math.round(Number(r.version)) : 1,
      savedAt: String(r.savedAt || '').trim(),
      note: String(r.note || '').trim(),
      source: r.source === 'restore' ? 'restore' : 'manual',
      name: String(r.name || '').trim(),
      category: String(r.category || '').trim(),
      size: String(r.size || '中杯').trim(),
      ingredients: String(r.ingredients || ''),
      steps: String(r.steps || ''),
      variants: Array.isArray(r.variants)
        ? r.variants
            .filter(v => v && String(v.size || '').trim())
            .map(v => ({
              size: String(v.size || '').trim(),
              ingredients: String(v.ingredients || ''),
              steps: String(v.steps || '')
            }))
        : []
    }));
}

function sanitizeSopRevisions(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(r => r && typeof r === 'object')
    .slice(0, MAX_REVISIONS)
    .map(r => ({
      id: String(r.id || createId('sv')),
      version: Number.isFinite(Number(r.version)) && Number(r.version) >= 1 ? Math.round(Number(r.version)) : 1,
      savedAt: String(r.savedAt || '').trim(),
      note: String(r.note || '').trim(),
      source: r.source === 'restore' ? 'restore' : 'manual',
      title: String(r.title || '').trim(),
      category: String(r.category || '').trim(),
      storage: String(r.storage || '').trim(),
      shelfLife: String(r.shelfLife || '').trim(),
      vessel: String(r.vessel || '').trim(),
      utensils: String(r.utensils || '').trim(),
      summary: String(r.summary || '').trim(),
      content: String(r.content || '').trim(),
      tips: String(r.tips || '').trim(),
      yieldInfo: String(r.yieldInfo || '').trim(),
      variants: Array.isArray(r.variants)
        ? r.variants
            .filter(v => v && String(v.size || '').trim())
            .map(v => ({
              size: String(v.size || '').trim(),
              ingredients: String(v.ingredients || ''),
              yieldInfo: String(v.yieldInfo || '')
            }))
        : []
    }));
}

function saveRecipeNewVersion(recipeId, payload, note) {
  const target = state.recipes.find(r => r.id === recipeId);
  if (!target) return null;
  const curVer = getItemVersion(target);
  const trimmedNote = String(note || '').trim();
  const snap = {
    id: createId('rv'),
    version: curVer,
    savedAt: formatRevisionTime(),
    note: trimmedNote || `保存 v${curVer + 1} 前快照`,
    source: 'manual',
    name: target.name,
    category: target.category,
    size: target.size,
    ingredients: target.ingredients,
    steps: target.steps,
    variants: getRecipeVariants(target).map(v => ({ size: v.size, ingredients: v.ingredients, steps: v.steps }))
  };
  const history = [snap, ...(Array.isArray(target.revisions) ? target.revisions : [])].slice(0, MAX_REVISIONS);
  target.name = payload.name;
  target.category = payload.category;
  target.favorite = Boolean(payload.favorite);
  target.size = payload.variants[0].size;
  target.ingredients = payload.variants[0].ingredients;
  target.steps = payload.variants[0].steps;
  target.variants = payload.variants;
  target.version = curVer + 1;
  target.revisions = history;
  return curVer + 1;
}

function restoreRecipeRevision(recipeId, revId) {
  const target = state.recipes.find(r => r.id === recipeId);
  if (!target) return null;
  const history = Array.isArray(target.revisions) ? target.revisions : [];
  const rev = history.find(x => x.id === revId);
  if (!rev) return null;
  const curVer = getItemVersion(target);
  const backup = {
    id: createId('rv'),
    version: curVer,
    savedAt: formatRevisionTime(),
    note: `回滚至 v${rev.version} 前备份`,
    source: 'restore',
    name: target.name,
    category: target.category,
    size: target.size,
    ingredients: target.ingredients,
    steps: target.steps,
    variants: getRecipeVariants(target).map(v => ({ size: v.size, ingredients: v.ingredients, steps: v.steps }))
  };
  target.name = rev.name || target.name;
  target.category = rev.category || target.category;
  target.size = rev.size || (rev.variants[0] && rev.variants[0].size) || target.size;
  target.ingredients = rev.ingredients;
  target.steps = rev.steps;
  target.variants = (Array.isArray(rev.variants) && rev.variants.length > 0)
    ? rev.variants.map(v => ({ size: v.size, ingredients: v.ingredients, steps: v.steps }))
    : [{ size: target.size, ingredients: target.ingredients, steps: target.steps }];
  target.version = curVer + 1;
  target.revisions = [backup, ...history].slice(0, MAX_REVISIONS);
  return { restoredFrom: rev.version, nextVersion: curVer + 1 };
}

function saveSopNewVersion(docId, payload, note) {
  const target = getSopDocs().find(d => d.id === docId);
  if (!target) return null;
  const curVer = getItemVersion(target);
  const trimmedNote = String(note || '').trim();
  const snap = {
    id: createId('sv'),
    version: curVer,
    savedAt: formatRevisionTime(),
    note: trimmedNote || `保存 v${curVer + 1} 前快照`,
    source: 'manual',
    title: target.title,
    category: target.category,
    storage: target.storage || '',
    shelfLife: target.shelfLife || '',
    vessel: target.vessel || '',
    utensils: target.utensils || '',
    summary: target.summary || '',
    content: target.content || '',
    tips: target.tips || '',
    yieldInfo: target.yieldInfo || '',
    variants: Array.isArray(target.variants) ? target.variants.map(v => ({ size: v.size, ingredients: v.ingredients, yieldInfo: v.yieldInfo })) : []
  };
  const history = [snap, ...(Array.isArray(target.revisions) ? target.revisions : [])].slice(0, MAX_REVISIONS);
  Object.assign(target, payload, {
    updatedAt: offsetDate(0),
    version: curVer + 1,
    revisions: history
  });
  return curVer + 1;
}

function restoreSopRevision(docId, revId) {
  const target = getSopDocs().find(d => d.id === docId);
  if (!target) return null;
  const history = Array.isArray(target.revisions) ? target.revisions : [];
  const rev = history.find(x => x.id === revId);
  if (!rev) return null;
  const curVer = getItemVersion(target);
  const backup = {
    id: createId('sv'),
    version: curVer,
    savedAt: formatRevisionTime(),
    note: `回滚至 v${rev.version} 前备份`,
    source: 'restore',
    title: target.title,
    category: target.category,
    storage: target.storage || '',
    shelfLife: target.shelfLife || '',
    vessel: target.vessel || '',
    utensils: target.utensils || '',
    summary: target.summary || '',
    content: target.content || '',
    tips: target.tips || '',
    yieldInfo: target.yieldInfo || '',
    variants: Array.isArray(target.variants) ? target.variants.map(v => ({ size: v.size, ingredients: v.ingredients, yieldInfo: v.yieldInfo })) : []
  };
  target.title = rev.title || target.title;
  target.category = rev.category || target.category;
  target.storage = rev.storage || '';
  target.shelfLife = rev.shelfLife || '';
  target.vessel = rev.vessel || '';
  target.utensils = rev.utensils || '';
  target.summary = rev.summary || '';
  target.content = rev.content || '';
  target.tips = rev.tips || '';
  target.yieldInfo = rev.yieldInfo || '';
  target.variants = Array.isArray(rev.variants) ? rev.variants.map(v => ({ size: v.size, ingredients: v.ingredients, yieldInfo: v.yieldInfo })) : [];
  target.updatedAt = offsetDate(0);
  target.version = curVer + 1;
  target.revisions = [backup, ...history].slice(0, MAX_REVISIONS);
  return { restoredFrom: rev.version, nextVersion: curVer + 1 };
}

/* ========== 仓库盘点记录（上限 30 条） ========== */

function sanitizeStocktakeLogs(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter(rec => rec && typeof rec === 'object')
    .slice(0, MAX_STOCKTAKE_LOGS)
    .map(rec => ({
      id: String(rec.id || createId('st')),
      savedAt: String(rec.savedAt || '').trim(),
      scopeLabel: String(rec.scopeLabel || '全部原料').trim(),
      total: Math.max(0, Math.round(Number(rec.total) || 0)),
      counted: Math.max(0, Math.round(Number(rec.counted) || 0)),
      diffCount: Math.max(0, Math.round(Number(rec.diffCount) || 0)),
      gainCount: Math.max(0, Math.round(Number(rec.gainCount) || 0)),
      lossCount: Math.max(0, Math.round(Number(rec.lossCount) || 0)),
      diffs: Array.isArray(rec.diffs)
        ? rec.diffs
            .filter(d => d && typeof d === 'object' && String(d.name || '').trim())
            .map(d => ({
              name: String(d.name || '').trim(),
              category: String(d.category || '').trim(),
              unit: String(d.unit || '').trim(),
              bookQty: Number.isFinite(Number(d.bookQty)) ? Math.round(Number(d.bookQty) * 100) / 100 : 0,
              actualQty: Number.isFinite(Number(d.actualQty)) ? Math.round(Number(d.actualQty) * 100) / 100 : 0,
              diffQty: Number.isFinite(Number(d.diffQty)) ? Math.round(Number(d.diffQty) * 100) / 100 : 0
            }))
        : []
    }));
}

function getStocktakeLogs() {
  if (!Array.isArray(state.stocktakeLogs)) state.stocktakeLogs = [];
  return state.stocktakeLogs;
}

function addStocktakeLog(record) {
  const logs = getStocktakeLogs();
  logs.unshift(record);
  if (logs.length > MAX_STOCKTAKE_LOGS) {
    logs.length = MAX_STOCKTAKE_LOGS;
  }
  state.stocktakeLogs = logs;
}

function deleteStocktakeLog(id) {
  state.stocktakeLogs = getStocktakeLogs().filter(r => r.id !== id);
}

function buildStocktakeLogReportText(rec) {
  if (!rec) return '';
  const lines = [
    `仓库盘点报告（${rec.savedAt || ''}）`,
    `范围：${rec.scopeLabel || '全部原料'}`,
    `已核对：${rec.counted}/${rec.total} 项 · 有差异：${rec.diffCount} 项（盘盈 ${rec.gainCount} / 盘亏 ${rec.lossCount}）`
  ];
  const diffs = Array.isArray(rec.diffs) ? rec.diffs : [];
  if (diffs.length > 0) {
    lines.push('', '差异明细：');
    diffs.forEach(d => {
      const sign = d.diffQty > 0 ? `+${d.diffQty}` : String(d.diffQty);
      lines.push(`• ${d.name}：账面 ${d.bookQty}${d.unit} → 实盘 ${d.actualQty}${d.unit}（${sign}）`);
    });
  } else if (rec.counted > 0) {
    lines.push('', '所有已核对原料均账实相符。');
  }
  return lines.join('\n');
}
