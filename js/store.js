/**
 * store.js — 状态管理与本地存储适配层
 * --------------------------------------------------
 * 后期接入后端或原生 App 时，只需替换本层的 loadState / saveState：
 *   - Web / Android WebView: localStorage
 *   - iOS SwiftUI: SwiftData / UserDefaults / 云端 API
 *   - Android 原生: Room / DataStore / 云端 API
 */

let state = loadState();
let activeTab = 'recipes';
let expandedRecipeId = 'r1';
let searchQuery = '';
let selectedSizes = {}; // { [recipeId]: variant.size } 仅用于当前界面切换，不破坏旧备份结构
let filters = {
  recipes: '全部',
  inventory: '全部',
  expiry: '全部'
};

function normalizeRecipe(r) {
  const baseSize = String((r && r.size) || '中杯 500ml').trim() || '中杯 500ml';
  const baseIng = String((r && r.ingredients) || '');
  const baseSteps = String((r && r.steps) || '');
  const rawVariants = Array.isArray(r && r.variants) ? r.variants : [];
  const variants = rawVariants
    .filter(v => v && String(v.size || '').trim())
    .map(v => ({
      size: String(v.size).trim(),
      ingredients: String(v.ingredients ?? baseIng),
      steps: String(v.steps ?? baseSteps)
    }));
  if (variants.length === 0) {
    return {
      ...r,
      size: baseSize,
      ingredients: baseIng,
      steps: baseSteps,
      variants: [{ size: baseSize, ingredients: baseIng, steps: baseSteps }]
    };
  }
  return {
    ...r,
    size: variants[0].size,
    ingredients: variants[0].ingredients,
    steps: variants[0].steps,
    variants
  };
}

function getRecipeVariants(recipe) {
  if (recipe && Array.isArray(recipe.variants) && recipe.variants.length > 0) {
    return recipe.variants;
  }
  return [{
    size: (recipe && recipe.size) || '中杯 500ml',
    ingredients: (recipe && recipe.ingredients) || '',
    steps: (recipe && recipe.steps) || ''
  }];
}

function getActiveVariant(recipe) {
  const variants = getRecipeVariants(recipe);
  const chosen = recipe && selectedSizes[recipe.id];
  if (chosen) {
    const hit = variants.find(v => v.size === chosen);
    if (hit) return hit;
  }
  const defaultHit = variants.find(v => v.size === (recipe && recipe.size));
  return defaultHit || variants[0];
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.recipes) && Array.isArray(parsed.inventory) && Array.isArray(parsed.batches)) {
        return {
          ...JSON.parse(JSON.stringify(DEFAULT_STATE)),
          ...parsed,
          recipes: parsed.recipes.map(normalizeRecipe),
          account: { ...DEFAULT_STATE.account, ...(parsed.account || {}) },
          settings: {
            ...DEFAULT_STATE.settings,
            ...(parsed.settings || {}),
            recipeCategories: sanitizeRecipeCategories(parsed.settings && parsed.settings.recipeCategories),
            inventoryCategories: sanitizeInventoryCategories(parsed.settings && parsed.settings.inventoryCategories)
          }
        };
      }
    }
  } catch (e) {}
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function getWarnDays() {
  const d = Number(state.settings && state.settings.expiryWarningDays);
  return Number.isFinite(d) && d >= 1 ? d : 2;
}

function getThemeMode() {
  const mode = state.settings && state.settings.themeMode;
  return mode === 'light' || mode === 'dark' || mode === 'auto' ? mode : 'auto';
}

function sanitizeRecipeCategories(list) {
  const raw = Array.isArray(list) ? list : DEFAULT_RECIPE_CATEGORIES;
  const seen = new Set();
  const out = [];
  raw.forEach(item => {
    const clean = String(item || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  });
  return out.length > 0 ? out : [...DEFAULT_RECIPE_CATEGORIES];
}

function getRecipeCategories() {
  return sanitizeRecipeCategories(state.settings && state.settings.recipeCategories);
}

function sanitizeInventoryCategories(list) {
  const raw = Array.isArray(list) ? list : DEFAULT_INVENTORY_CATEGORIES;
  const seen = new Set();
  const out = [];
  raw.forEach(item => {
    const clean = String(item || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  });
  return out.length > 0 ? out : [...DEFAULT_INVENTORY_CATEGORIES];
}

function getInventoryCategories() {
  return sanitizeInventoryCategories(state.settings && state.settings.inventoryCategories);
}

function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  }
  return fallbackCopy(text);
}

function fallbackCopy(text) {
  return new Promise((resolve) => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand('copy');
    } catch (e) {}
    document.body.removeChild(ta);
    resolve();
  });
}

function copyRestockList() {
  const lowItems = state.inventory.filter(i => Number(i.qty) <= Number(i.minQty));
  if (lowItems.length === 0) {
    showToast('当前没有缺货原料，无需补货');
    return;
  }
  const today = offsetDate(0);
  const lines = [
    `【茶铺管家 · 缺货补货清单】(${today})`,
    `共 ${lowItems.length} 项待补货：`,
    ...lowItems.map((i, idx) => {
      const suggest = Math.max(1, Number(i.minQty) * 2 - Number(i.qty));
      return `${idx + 1}. ${i.name}（${i.category}）：当前 ${i.qty}${i.unit} / 警戒 ${i.minQty}${i.unit}，建议补 ${suggest}${i.unit}`;
    })
  ];
  copyTextToClipboard(lines.join('\n')).then(() => {
    showToast(`已复制 ${lowItems.length} 项补货清单`);
  });
}

function exportBackupJson() {
  try {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tea_shop_backup_${offsetDate(0)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('已导出 JSON 备份文件');
  } catch (e) {
    showToast('导出失败，请重试');
  }
}
