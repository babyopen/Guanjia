/**
 * store.js — 状态管理与本地存储适配层
 * --------------------------------------------------
 * 后期接入后端或原生 App 时，只需替换本层的 loadState / saveState：
 *   - Web / Android WebView: localStorage
 *   - iOS SwiftUI: SwiftData / UserDefaults / 云端 API
 *   - Android 原生: Room / DataStore / 云端 API
 */

const BG_DB_NAME = 'chapu_assets_db';
const BG_DB_STORE = 'assets';
const BG_DB_KEY = 'customBg';

const LEGACY_SIZE_MAP = {
  '中杯 500ml': '中杯',
  '大杯 700ml': '大杯',
  '霸王杯 1000ml': '霸王杯'
};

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

function cleanCupSizeLabel(raw) {
  const s = String(raw || '').trim();
  return LEGACY_SIZE_MAP[s] || s;
}

function normalizeRecipe(r) {
  const baseSize = cleanCupSizeLabel((r && r.size) || '中杯') || '中杯';
  const baseIng = String((r && r.ingredients) || '');
  const baseSteps = String((r && r.steps) || '');
  const rawVariants = Array.isArray(r && r.variants) ? r.variants : [];
  const variants = rawVariants
    .filter(v => v && String(v.size || '').trim())
    .map(v => ({
      size: cleanCupSizeLabel(v.size),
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
    size: cleanCupSizeLabel((recipe && recipe.size) || '中杯') || '中杯',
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

function sanitizeAvatarDataUrl(src) {
  const val = String(src || '').trim();
  return /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(val) ? val : '';
}

function sanitizeState(parsed) {
  if (!parsed || !Array.isArray(parsed.recipes) || !Array.isArray(parsed.inventory) || !Array.isArray(parsed.batches)) {
    return null;
  }
  const base = JSON.parse(JSON.stringify(DEFAULT_STATE));
  const rawAccount = parsed.account && typeof parsed.account === 'object' ? parsed.account : {};
  const rawSettings = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {};
  const warnRaw = Number(rawSettings.expiryWarningDays);
  const themeRaw = rawSettings.themeMode;

  return {
    ...base,
    recipes: parsed.recipes
      .filter(r => r && typeof r === 'object')
      .map(r => ({
        ...normalizeRecipe(r),
        id: String(r.id || createId('r')),
        name: String(r.name || '').trim() || '未命名配方',
        category: String(r.category || '奶茶系列').trim() || '奶茶系列'
      })),
    inventory: parsed.inventory
      .filter(item => item && typeof item === 'object')
      .map(item => ({
        id: String(item.id || createId('i')),
        name: String(item.name || '').trim() || '未命名原料',
        category: String(item.category || '乳制品').trim() || '乳制品',
        qty: Math.max(0, Number.isFinite(Number(item.qty)) ? Number(item.qty) : 0),
        unit: String(item.unit || '').trim() || '个',
        minQty: Math.max(0, Number.isFinite(Number(item.minQty)) ? Number(item.minQty) : 0)
      })),
    batches: parsed.batches
      .filter(b => b && typeof b === 'object')
      .map(b => ({
        id: String(b.id || createId('b')),
        name: String(b.name || '').trim() || '未命名批次',
        storage: String(b.storage || '冷藏').trim() || '冷藏',
        expiryDate: String(b.expiryDate || '').trim(),
        note: String(b.note || '').trim()
      })),
    account: {
      ...DEFAULT_STATE.account,
      ...rawAccount,
      loggedIn: Boolean(rawAccount.loggedIn),
      storeName: String(rawAccount.storeName || DEFAULT_STATE.account.storeName).trim(),
      userName: String(rawAccount.userName || DEFAULT_STATE.account.userName).trim(),
      role: String(rawAccount.role || DEFAULT_STATE.account.role).trim(),
      phone: String(rawAccount.phone || '').trim(),
      avatar: sanitizeAvatarDataUrl(rawAccount.avatar)
    },
    settings: {
      ...DEFAULT_STATE.settings,
      ...rawSettings,
      expiryWarningDays: Number.isFinite(warnRaw) && warnRaw >= 1 ? Math.round(warnRaw) : DEFAULT_STATE.settings.expiryWarningDays,
      ambientAnim: rawSettings.ambientAnim !== false,
      themeMode: themeRaw === 'light' || themeRaw === 'dark' || themeRaw === 'auto' ? themeRaw : 'auto',
      customBg: sanitizeAvatarDataUrl(rawSettings.customBg),
      recipeCategories: sanitizeRecipeCategories(rawSettings.recipeCategories),
      inventoryCategories: sanitizeInventoryCategories(rawSettings.inventoryCategories)
    }
  };
}

function openBgDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    try {
      const req = indexedDB.open(BG_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BG_DB_STORE)) {
          db.createObjectStore(BG_DB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    } catch (err) {
      reject(err);
    }
  });
}

function writeCustomBgToIDB(dataUrl) {
  return openBgDb().then(db => new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(BG_DB_STORE, 'readwrite');
      const store = tx.objectStore(BG_DB_STORE);
      if (dataUrl) {
        store.put(dataUrl, BG_DB_KEY);
      } else {
        store.delete(BG_DB_KEY);
      }
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('IndexedDB write failed'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  }));
}

function readCustomBgFromIDB() {
  return openBgDb().then(db => new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(BG_DB_STORE, 'readonly');
      const req = tx.objectStore(BG_DB_STORE).get(BG_DB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve(sanitizeAvatarDataUrl(req.result));
      };
      req.onerror = () => {
        db.close();
        reject(req.error || new Error('IndexedDB read failed'));
      };
    } catch (err) {
      db.close();
      reject(err);
    }
  }));
}

function readCustomBgFromLocalStorage() {
  try {
    return sanitizeAvatarDataUrl(localStorage.getItem(BG_STORAGE_KEY));
  } catch (e) {
    console.warn('[chapu] 读取背景图缓存失败:', e);
    return '';
  }
}

function saveCustomBg(dataUrl) {
  const safe = sanitizeAvatarDataUrl(dataUrl);
  let lsOk = false;
  try {
    if (safe) {
      localStorage.setItem(BG_STORAGE_KEY, safe);
      lsOk = localStorage.getItem(BG_STORAGE_KEY) === safe;
    } else {
      localStorage.removeItem(BG_STORAGE_KEY);
      lsOk = true;
    }
  } catch (e) {
    console.warn('[chapu] 背景图写入 localStorage 失败:', e);
  }

  return writeCustomBgToIDB(safe)
    .then(() => ({ ok: true, localStorageOk: lsOk, idbOk: true }))
    .catch((err) => {
      console.warn('[chapu] 背景图写入 IndexedDB 失败:', err);
      return { ok: lsOk, localStorageOk: lsOk, idbOk: false };
    });
}

function loadState() {
  let loaded = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const clean = sanitizeState(parsed);
      if (clean) loaded = clean;
    }
  } catch (e) {
    console.warn('[chapu] 读取本地状态失败，已回退默认数据:', e);
  }
  const result = loaded || JSON.parse(JSON.stringify(DEFAULT_STATE));
  const legacyBg = sanitizeAvatarDataUrl(result.settings && result.settings.customBg);
  const dedicatedBg = readCustomBgFromLocalStorage();
  if (dedicatedBg) {
    result.settings.customBg = dedicatedBg;
  } else if (legacyBg) {
    result.settings.customBg = legacyBg;
    try {
      localStorage.setItem(BG_STORAGE_KEY, legacyBg);
    } catch (e) {
      console.warn('[chapu] 迁移旧背景图到独立存储键失败:', e);
    }
    writeCustomBgToIDB(legacyBg).catch(() => {});
  }
  return result;
}

function saveState() {
  try {
    const payload = {
      ...state,
      settings: {
        ...state.settings,
        customBg: ''
      }
    };
    const serialized = JSON.stringify(payload);
    localStorage.setItem(STORAGE_KEY, serialized);
    if (localStorage.getItem(STORAGE_KEY) !== serialized) {
      throw new Error('localStorage read-back mismatch');
    }
    return true;
  } catch (e) {
    console.warn('[chapu] saveState 失败:', e);
    if (typeof showToast === 'function') {
      const errName = e && e.name ? e.name : '';
      if (errName === 'QuotaExceededError' || errName === 'NS_ERROR_DOM_QUOTA_REACHED') {
        showToast('本地存储空间不足，保存失败，请清理头像或备份后重试');
      } else if (errName === 'SecurityError') {
        showToast('当前环境禁止写入本地存储（如无痕模式或 file://），刷新后数据会丢失');
      } else {
        showToast('本地存储写入异常，刷新后改动可能无法保留');
      }
    }
    return false;
  }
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
