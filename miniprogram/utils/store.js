const {
  STORAGE_KEY,
  DEFAULT_RECIPE_CATEGORIES,
  DEFAULT_INVENTORY_CATEGORIES,
  DEFAULT_SOP_CATEGORIES,
  DEFAULT_STATE,
  offsetDate,
  getDaysLeft,
  createId
} = require('./data');

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function sanitizeRecipe(r, index) {
  const variants = Array.isArray(r.variants) && r.variants.length
    ? r.variants.map((v) => ({
        size: String(v.size || '中杯'),
        ingredients: String(v.ingredients || ''),
        steps: String(v.steps || '')
      }))
    : [{
        size: String(r.size || '中杯'),
        ingredients: String(r.ingredients || ''),
        steps: String(r.steps || '')
      }];
  return {
    id: String(r.id || createId(`r${index}`)),
    name: String(r.name || '未命名配方').trim(),
    category: String(r.category || '奶茶系列'),
    size: String(r.size || variants[0].size),
    favorite: Boolean(r.favorite),
    ingredients: String(r.ingredients || variants[0].ingredients),
    steps: String(r.steps || variants[0].steps),
    variants
  };
}

function sanitizeState(raw) {
  const base = clone(DEFAULT_STATE);
  if (!raw || typeof raw !== 'object') return base;

  const recipes = Array.isArray(raw.recipes)
    ? raw.recipes.map((r, i) => sanitizeRecipe(r, i))
    : base.recipes;

  const inventory = Array.isArray(raw.inventory)
    ? raw.inventory.map((it, i) => ({
        id: String(it.id || createId(`i${i}`)),
        name: String(it.name || '未命名原料').trim(),
        category: String(it.category || '小料'),
        qty: Number.isFinite(Number(it.qty)) ? Number(it.qty) : 0,
        unit: String(it.unit || '件'),
        minQty: Number.isFinite(Number(it.minQty)) ? Number(it.minQty) : 0
      }))
    : base.inventory;

  const batches = Array.isArray(raw.batches)
    ? raw.batches.map((b, i) => ({
        id: String(b.id || createId(`b${i}`)),
        name: String(b.name || '未命名批次').trim(),
        storage: String(b.storage || '冷藏'),
        expiryDate: String(b.expiryDate || offsetDate(1)),
        note: String(b.note || '')
      }))
    : base.batches;

  const sopDocs = Array.isArray(raw.sopDocs)
    ? raw.sopDocs.map((d, i) => ({
        id: String(d.id || createId(`sop${i}`)),
        title: String(d.title || '未命名文档').trim(),
        category: String(d.category || DEFAULT_SOP_CATEGORIES[0]),
        summary: String(d.summary || ''),
        content: String(d.content || ''),
        updatedAt: String(d.updatedAt || offsetDate(0))
      }))
    : base.sopDocs;

  const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  const account = raw.account && typeof raw.account === 'object' ? raw.account : {};

  return {
    recipes,
    inventory,
    batches,
    sopDocs,
    account: Object.assign({}, base.account, account),
    settings: {
      expiryWarningDays: Number.isFinite(Number(settings.expiryWarningDays))
        ? Math.max(0, Number(settings.expiryWarningDays))
        : 2,
      ambientAnim: settings.ambientAnim !== false,
      themeMode: settings.themeMode || 'dark',
      customBg: String(settings.customBg || ''),
      recipeCategories: Array.isArray(settings.recipeCategories) && settings.recipeCategories.length
        ? settings.recipeCategories.map(String)
        : [...DEFAULT_RECIPE_CATEGORIES],
      inventoryCategories: Array.isArray(settings.inventoryCategories) && settings.inventoryCategories.length
        ? settings.inventoryCategories.map(String)
        : [...DEFAULT_INVENTORY_CATEGORIES],
      printer: Object.assign({}, base.settings.printer, settings.printer || {})
    }
  };
}

function loadState() {
  try {
    const raw = wx.getStorageSync(STORAGE_KEY);
    if (!raw) return clone(DEFAULT_STATE);
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return sanitizeState(parsed);
  } catch (err) {
    return clone(DEFAULT_STATE);
  }
}

function saveState(state) {
  try {
    wx.setStorageSync(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    wx.showToast({ title: '本地保存失败', icon: 'none' });
  }
}

function mergeImportState(current, incoming) {
  const next = clone(current);
  const cleanIn = sanitizeState(incoming);
  const added = { recipes: 0, inventory: 0, batches: 0, sopDocs: 0 };

  const recipeNames = new Set(next.recipes.map((r) => r.name));
  cleanIn.recipes.forEach((r) => {
    if (!recipeNames.has(r.name)) {
      next.recipes.push(r);
      recipeNames.add(r.name);
      added.recipes += 1;
    }
  });

  const invNames = new Set(next.inventory.map((i) => i.name));
  cleanIn.inventory.forEach((i) => {
    if (!invNames.has(i.name)) {
      next.inventory.push(i);
      invNames.add(i.name);
      added.inventory += 1;
    }
  });

  const batchKeys = new Set(next.batches.map((b) => `${b.name}|${b.expiryDate}`));
  cleanIn.batches.forEach((b) => {
    const k = `${b.name}|${b.expiryDate}`;
    if (!batchKeys.has(k)) {
      next.batches.push(b);
      batchKeys.add(k);
      added.batches += 1;
    }
  });

  const sopTitles = new Set(next.sopDocs.map((d) => d.title));
  cleanIn.sopDocs.forEach((d) => {
    if (!sopTitles.has(d.title)) {
      next.sopDocs.push(d);
      sopTitles.add(d.title);
      added.sopDocs += 1;
    }
  });

  cleanIn.settings.recipeCategories.forEach((c) => {
    if (!next.settings.recipeCategories.includes(c)) next.settings.recipeCategories.push(c);
  });
  cleanIn.settings.inventoryCategories.forEach((c) => {
    if (!next.settings.inventoryCategories.includes(c)) next.settings.inventoryCategories.push(c);
  });

  return { state: next, added };
}

function getBadgeCounts(state) {
  const warnDays = Number(state.settings && state.settings.expiryWarningDays) || 2;
  const lowStock = (state.inventory || []).filter((it) => Number(it.qty) <= Number(it.minQty)).length;
  const expiryAlert = (state.batches || []).filter((b) => {
    const days = getDaysLeft(b.expiryDate);
    return days !== null && days <= warnDays;
  }).length;
  return { lowStock, expiryAlert };
}

function buildLocalAiReply(state, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return '请输入你想查的饮品名、原料、效期或 SOP 关键词。';

  if (q.includes('缺货') || q.includes('补货') || q.includes('低库存')) {
    const lows = state.inventory.filter((it) => Number(it.qty) <= Number(it.minQty));
    if (!lows.length) return '当前仓库没有缺货原料，库存状态正常。';
    return `当前共 ${lows.length} 项缺货：\n` + lows.map((it) => `• ${it.name}：剩 ${it.qty}${it.unit}（警戒值 ≤${it.minQty}${it.unit}）`).join('\n');
  }

  if (q.includes('过期') || q.includes('临期') || q.includes('效期')) {
    const warnDays = Number(state.settings.expiryWarningDays) || 2;
    const alerts = state.batches
      .map((b) => ({ b, days: getDaysLeft(b.expiryDate) }))
      .filter((x) => x.days !== null && x.days <= warnDays)
      .sort((a, b) => a.days - b.days);
    if (!alerts.length) return '目前没有过期或临期批次。';
    return `需要关注的批次（${alerts.length} 项）：\n` + alerts.map((x) => {
      const label = x.days < 0 ? `已过期 ${Math.abs(x.days)} 天` : x.days === 0 ? '今日到期' : `剩 ${x.days} 天`;
      return `• ${x.b.name}（${x.b.storage}）：${label}`;
    }).join('\n');
  }

  const matchedRecipes = state.recipes.filter(
    (r) => r.name.toLowerCase().includes(q) || r.ingredients.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)
  );
  if (matchedRecipes.length) {
    const r = matchedRecipes[0];
    const v = (r.variants && r.variants[0]) || r;
    return `找到配方【${r.name} · ${v.size}】（${r.category}）\n原料：\n${v.ingredients}\n步骤：\n${v.steps}` +
      (matchedRecipes.length > 1 ? `\n\n另匹配到 ${matchedRecipes.length - 1} 款相关饮品。` : '');
  }

  const matchedSop = state.sopDocs.filter(
    (d) => d.title.toLowerCase().includes(q) || d.summary.toLowerCase().includes(q) || d.content.toLowerCase().includes(q)
  );
  if (matchedSop.length) {
    const d = matchedSop[0];
    return `找到 SOP【${d.title}】（${d.category}）\n${d.content.slice(0, 280)}${d.content.length > 280 ? '...' : ''}`;
  }

  const matchedInv = state.inventory.filter((it) => it.name.toLowerCase().includes(q));
  if (matchedInv.length) {
    return matchedInv.slice(0, 5).map((it) => `• ${it.name}：${it.qty}${it.unit}（警戒值 ≤${it.minQty}${it.unit}）`).join('\n');
  }

  return `本地未找到“${query}”相关记录。可以试试问“缺货清单”“临期批次”，或直接输入饮品名/原料名。`;
}

module.exports = {
  sanitizeState,
  loadState,
  saveState,
  mergeImportState,
  getBadgeCounts,
  buildLocalAiReply
};
