/**
 * store.js — 状态管理与本地存储适配层
 * --------------------------------------------------
 * 后期接入后端或原生 App 时，只需替换本层的 loadState / saveState：
 *   - Web / Android WebView: localStorage
 *   - iOS SwiftUI: SwiftData / UserDefaults / 云端 API
 *   - Android 原生: Room / DataStore / 云端 API
 */

const BG_DB_NAME = 'teaspace_assets_db';
const BG_DB_STORE = 'assets';
const BG_DB_KEY = 'customBg';

// 旧版 IndexedDB 库名（茶铺管家时期），仅用于背景图读取兜底
const LEGACY_BG_DB_NAMES = ['chapu_assets_db'];

const LEGACY_SIZE_MAP = {
  '中杯 500ml': '中杯',
  '大杯 700ml': '大杯',
  '霸王杯 1000ml': '霸王杯'
};

let state = loadState();
let activeTab = 'recipes';
let lastMainTab = 'recipes';
let expandedRecipeId = 'r1';
let expandedKbId = 'bl_demo_1';
let searchQuery = '';
let selectedSizes = {}; // { [recipeId]: variant.size } 仅用于当前界面切换，不破坏旧备份结构
let selectedPrepSizes = {}; // { [docId]: variant.size } 备料份量切换
const AI_CHAT_STORAGE_KEY = 'teaspace_ai_chat_v1';
let aiMessages = loadAiMessages();
let aiLastRecipeId = null;
let filters = {
  recipes: '全部',
  inventory: '全部',
  expiry: '全部',
  kb: '全部'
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

function sanitizeAccentColor(raw) {
  const val = String(raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val.toUpperCase() : '';
}

function sanitizeState(parsed) {
  if (!parsed || !Array.isArray(parsed.recipes) || !Array.isArray(parsed.inventory) || !Array.isArray(parsed.batches)) {
    return null;
  }
  const base = JSON.parse(JSON.stringify(DEFAULT_STATE));
  const rawAccount = parsed.account && typeof parsed.account === 'object' ? parsed.account : {};
  const rawSettings = parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {};
  const warnMinRaw = Number(rawSettings.expiryWarningMinutes);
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
        category: String(r.category || '奶茶系列').trim() || '奶茶系列',
        favorite: Boolean(r.favorite)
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
        expiryMode: b.expiryMode === 'closing' ? 'closing' : 'duration',
        shelfLifeValue: Number.isFinite(Number(b.shelfLifeValue)) && Number(b.shelfLifeValue) > 0 ? Math.round(Number(b.shelfLifeValue)) : null,
        shelfLifeUnit: b.shelfLifeUnit === 'minute' || b.shelfLifeUnit === 'hour' || b.shelfLifeUnit === 'day' ? b.shelfLifeUnit : null,
        note: String(b.note || '').trim()
      })),
    sopDocs: Array.isArray(parsed.sopDocs)
      ? parsed.sopDocs
          .filter(doc => doc && typeof doc === 'object')
          .map(doc => ({
            id: String(doc.id || createId('sop')),
            title: String(doc.title || '').trim() || '未命名备料',
            category: String(doc.category || DEFAULT_SOP_CATEGORIES[0]).trim() || DEFAULT_SOP_CATEGORIES[0],
            summary: String(doc.summary || '').trim(),
            content: String(doc.content || '').trim(),
            storage: String(doc.storage || '').trim(),
            shelfLife: String(doc.shelfLife || '').trim(),
            vessel: String(doc.vessel || '').trim(),
            utensils: String(doc.utensils || '').trim(),
            tips: String(doc.tips || '').trim(),
            yieldInfo: String(doc.yieldInfo || '').trim(),
            variants: Array.isArray(doc.variants)
              ? doc.variants
                  .filter(v => v && typeof v === 'object' && String(v.size || '').trim())
                  .map(v => ({
                    size: String(v.size || '').trim(),
                    ingredients: String(v.ingredients || '').trim(),
                    yieldInfo: String(v.yieldInfo || '').trim()
                  }))
              : [],
            updatedAt: String(doc.updatedAt || offsetDate(0)).trim()
          }))
      : JSON.parse(JSON.stringify(DEFAULT_STATE.sopDocs || [])),
    account: {
      loggedIn: Boolean(rawAccount.loggedIn),
      storeName: String(rawAccount.storeName || DEFAULT_STATE.account.storeName).trim(),
      userName: String(rawAccount.userName || DEFAULT_STATE.account.userName).trim(),
      role: String(rawAccount.role || DEFAULT_STATE.account.role).trim(),
      phone: String(rawAccount.phone || '').trim(),
      avatar: sanitizeAvatarDataUrl(rawAccount.avatar)
    },
    settings: {
      expiryWarningMinutes: Number.isFinite(warnMinRaw) && warnMinRaw >= 1 ? Math.round(warnMinRaw) : DEFAULT_STATE.settings.expiryWarningMinutes,
      expiryWarningDays: Number.isFinite(warnRaw) && warnRaw >= 1 ? Math.round(warnRaw) : DEFAULT_STATE.settings.expiryWarningDays,
      ambientAnim: rawSettings.ambientAnim !== false,
      themeMode: themeRaw === 'light' || themeRaw === 'dark' || themeRaw === 'auto' ? themeRaw : 'auto',
      accentColor: sanitizeAccentColor(rawSettings.accentColor),
      customBg: sanitizeAvatarDataUrl(rawSettings.customBg),
      recipeCategories: sanitizeRecipeCategories(rawSettings.recipeCategories),
      inventoryCategories: sanitizeInventoryCategories(rawSettings.inventoryCategories),
      prepCategories: sanitizePrepCategories(rawSettings.prepCategories),
      ingredientSnippets: sanitizeSnippets(rawSettings.ingredientSnippets, DEFAULT_INGREDIENT_SNIPPETS),
      stepSnippets: sanitizeSnippets(rawSettings.stepSnippets, DEFAULT_STEP_SNIPPETS),
      printer: sanitizePrinterSettings(rawSettings.printer),
      ai: sanitizeAiSettings(rawSettings.ai)
    }
  };
}

function openBgDb(dbName) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    try {
      const req = indexedDB.open(dbName || BG_DB_NAME, 1);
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
  const readFrom = (dbName) => new Promise((resolve, reject) => {
    openBgDb(dbName).then(db => new Promise((res, rej) => {
      try {
        const tx = db.transaction(BG_DB_STORE, 'readonly');
        const req = tx.objectStore(BG_DB_STORE).get(BG_DB_KEY);
        req.onsuccess = () => {
          db.close();
          res(sanitizeAvatarDataUrl(req.result));
        };
        req.onerror = () => {
          db.close();
          rej(req.error || new Error('IndexedDB read failed'));
        };
      } catch (err) {
        db.close();
        rej(err);
      }
    })).then(resolve, reject);
  });

  return readFrom(BG_DB_NAME).then(result => {
    if (result) return result;
    // 旧库兜底：茶铺管家时期的 chapu_assets_db
    const legacyNames = LEGACY_BG_DB_NAMES || [];
    let chain = Promise.resolve('');
    for (const legacyName of legacyNames) {
      if (!legacyName || legacyName === BG_DB_NAME) continue;
      chain = chain.then(prev => (prev ? prev : readFrom(legacyName).catch(() => '')));
    }
    return chain;
  });
}

function readCustomBgFromLocalStorage() {
  try {
    const current = sanitizeAvatarDataUrl(localStorage.getItem(BG_STORAGE_KEY));
    if (current) return current;
    // 旧版背景图键迁移
    for (const legacyKey of LEGACY_BG_STORAGE_KEYS || []) {
      if (!legacyKey || legacyKey === BG_STORAGE_KEY) continue;
      const legacy = sanitizeAvatarDataUrl(localStorage.getItem(legacyKey));
      if (legacy) {
        try {
          localStorage.setItem(BG_STORAGE_KEY, legacy);
        } catch (e) {
          console.warn('[teaspace] 迁移旧版背景图失败:', e);
        }
        return legacy;
      }
    }
    return '';
  } catch (e) {
    console.warn('[teaspace] 读取背景图缓存失败:', e);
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
    console.warn('[teaspace] 背景图写入 localStorage 失败:', e);
  }

  return writeCustomBgToIDB(safe)
    .then(() => ({ ok: true, localStorageOk: lsOk, idbOk: true }))
    .catch((err) => {
      console.warn('[teaspace] 背景图写入 IndexedDB 失败:', err);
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
    console.warn('[teaspace] 读取本地状态失败，已回退默认数据:', e);
  }
  // 旧版键迁移：茶铺管家时期的 milktea_manager_v1 读取一次并写入新键，原键保留作兜底
  if (!loaded) {
    for (const legacyKey of LEGACY_STORAGE_KEYS || []) {
      if (!legacyKey || legacyKey === STORAGE_KEY) continue;
      try {
        const legacyRaw = localStorage.getItem(legacyKey);
        if (!legacyRaw) continue;
        const legacyParsed = JSON.parse(legacyRaw);
        const legacyClean = sanitizeState(legacyParsed);
        if (legacyClean) {
          loaded = legacyClean;
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(loaded));
          } catch (e) {
            console.warn('[teaspace] 迁移旧版主数据失败:', e);
          }
          break;
        }
      } catch (e) {
        console.warn('[teaspace] 读取旧版主数据失败:', e);
      }
    }
  }
  const result = loaded || JSON.parse(JSON.stringify(DEFAULT_STATE));
  if (!Array.isArray(result.sopDocs)) {
    result.sopDocs = JSON.parse(JSON.stringify(DEFAULT_STATE.sopDocs || []));
  } else if (
    typeof DEFAULT_BEILIAO_DOCS !== 'undefined' &&
    result.sopDocs.length > 0 &&
    result.sopDocs.every(d => /^sop[1-6]$/.test(String(d && d.id || '')))
  ) {
    // 自动升级未修改过的旧版示例 sop1~sop6 为新版备料架构
    result.sopDocs = JSON.parse(JSON.stringify(DEFAULT_BEILIAO_DOCS));
  }
  const legacyBg = sanitizeAvatarDataUrl(result.settings && result.settings.customBg);
  const dedicatedBg = readCustomBgFromLocalStorage();
  if (dedicatedBg) {
    result.settings.customBg = dedicatedBg;
  } else if (legacyBg) {
    result.settings.customBg = legacyBg;
    try {
      localStorage.setItem(BG_STORAGE_KEY, legacyBg);
    } catch (e) {
      console.warn('[teaspace] 迁移旧背景图到独立存储键失败:', e);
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
    console.warn('[teaspace] saveState 失败:', e);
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

function getWarnMinutes() {
  const m = Number(state.settings && state.settings.expiryWarningMinutes);
  return Number.isFinite(m) && m >= 1 ? Math.round(m) : 60;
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

function sanitizePrepCategories(list) {
  const raw = Array.isArray(list) ? list : DEFAULT_SOP_CATEGORIES;
  const seen = new Set();
  const out = [];
  raw.forEach(item => {
    const clean = String(item || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  });
  return out.length > 0 ? out : [...DEFAULT_SOP_CATEGORIES];
}

function getPrepCategories() {
  return sanitizePrepCategories(state.settings && state.settings.prepCategories);
}

function sanitizeSnippets(list, defaults) {
  if (!Array.isArray(list)) return [...(defaults || [])];
  const seen = new Set();
  const out = [];
  list.forEach(item => {
    const clean = String(item || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  });
  return out;
}

function getIngredientSnippets() {
  return sanitizeSnippets(state.settings && state.settings.ingredientSnippets, DEFAULT_INGREDIENT_SNIPPETS);
}

function getStepSnippets() {
  return sanitizeSnippets(state.settings && state.settings.stepSnippets, DEFAULT_STEP_SNIPPETS);
}

function addRecipeSnippet(raw, isIngredient) {
  let clean = String(raw || '').trim();
  if (!clean) return { ok: false, msg: '请输入标签名称' };
  if (!clean.endsWith('：') && !clean.endsWith(':')) {
    clean += '：';
  }
  const key = isIngredient ? 'ingredientSnippets' : 'stepSnippets';
  const current = isIngredient ? getIngredientSnippets() : getStepSnippets();
  if (current.includes(clean)) {
    return { ok: false, msg: `标签「${clean}」已存在` };
  }
  state.settings[key] = [...current, clean];
  saveState();
  return { ok: true, tag: clean };
}

function removeRecipeSnippet(tag, isIngredient) {
  const key = isIngredient ? 'ingredientSnippets' : 'stepSnippets';
  const current = isIngredient ? getIngredientSnippets() : getStepSnippets();
  state.settings[key] = current.filter(t => t !== tag);
  saveState();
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

function exportBackupJson() {
  try {
    const safeExport = JSON.parse(JSON.stringify(state));
    if (safeExport.settings && safeExport.settings.printer) {
      safeExport.settings.printer.ukey = '';
    }
    if (safeExport.settings && safeExport.settings.ai) {
      safeExport.settings.ai.apiKey = '';
    }
    const blob = new Blob([JSON.stringify(safeExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tea_shop_backup_${offsetDate(0)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('已导出备份（已脱敏打印密钥与 AI Key）');
  } catch (e) {
    showToast('导出失败，请重试');
  }
}

function mergeImportState(current, incomingRaw) {
  const cleanIn = sanitizeState(incomingRaw);
  if (!cleanIn) return null;
  const next = JSON.parse(JSON.stringify(current));
  const added = { recipes: 0, inventory: 0, batches: 0, sopDocs: 0 };

  const recipeNames = new Set(next.recipes.map(r => r.name));
  cleanIn.recipes.forEach(r => {
    if (!recipeNames.has(r.name)) {
      next.recipes.push(r);
      recipeNames.add(r.name);
      added.recipes += 1;
    }
  });

  const invNames = new Set(next.inventory.map(i => i.name));
  cleanIn.inventory.forEach(i => {
    if (!invNames.has(i.name)) {
      next.inventory.push(i);
      invNames.add(i.name);
      added.inventory += 1;
    }
  });

  const batchKeys = new Set(next.batches.map(b => `${b.name}|${b.expiryDate}`));
  cleanIn.batches.forEach(b => {
    const key = `${b.name}|${b.expiryDate}`;
    if (!batchKeys.has(key)) {
      next.batches.push(b);
      batchKeys.add(key);
      added.batches += 1;
    }
  });

  if (!Array.isArray(next.sopDocs)) next.sopDocs = [];
  const sopTitles = new Set(next.sopDocs.map(d => d.title));
  cleanIn.sopDocs.forEach(d => {
    if (!sopTitles.has(d.title)) {
      next.sopDocs.push(d);
      sopTitles.add(d.title);
      added.sopDocs += 1;
    }
  });

  const nextRecipeCats = sanitizeRecipeCategories(next.settings && next.settings.recipeCategories);
  cleanIn.settings.recipeCategories.forEach(c => {
    if (!nextRecipeCats.includes(c)) nextRecipeCats.push(c);
  });
  next.settings.recipeCategories = nextRecipeCats;

  const nextInvCats = sanitizeInventoryCategories(next.settings && next.settings.inventoryCategories);
  cleanIn.settings.inventoryCategories.forEach(c => {
    if (!nextInvCats.includes(c)) nextInvCats.push(c);
  });
  next.settings.inventoryCategories = nextInvCats;

  const nextPrepCats = sanitizePrepCategories(next.settings && next.settings.prepCategories);
  cleanIn.settings.prepCategories.forEach(c => {
    if (!nextPrepCats.includes(c)) nextPrepCats.push(c);
  });
  next.settings.prepCategories = nextPrepCats;

  const nextIngSnippets = sanitizeSnippets(next.settings && next.settings.ingredientSnippets, DEFAULT_INGREDIENT_SNIPPETS);
  sanitizeSnippets(cleanIn.settings && cleanIn.settings.ingredientSnippets, DEFAULT_INGREDIENT_SNIPPETS).forEach(t => {
    if (!nextIngSnippets.includes(t)) nextIngSnippets.push(t);
  });
  next.settings.ingredientSnippets = nextIngSnippets;

  const nextStepSnippets = sanitizeSnippets(next.settings && next.settings.stepSnippets, DEFAULT_STEP_SNIPPETS);
  sanitizeSnippets(cleanIn.settings && cleanIn.settings.stepSnippets, DEFAULT_STEP_SNIPPETS).forEach(t => {
    if (!nextStepSnippets.includes(t)) nextStepSnippets.push(t);
  });
  next.settings.stepSnippets = nextStepSnippets;

  return { state: next, added };
}

/* ========== 飞鹅云标签打印机接口（Open_printLabelMsg） ========== */
function sanitizePrinterApiUrl(rawUrl, fallback) {
  const candidate = String(rawUrl || '').trim();
  if (!candidate) return fallback;
  if (/^https:\/\//i.test(candidate)) return candidate;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(candidate)) return candidate;
  return fallback;
}

function sanitizePrinterSettings(raw) {
  const base = DEFAULT_STATE.settings.printer || {
    enabled: false,
    apiUrl: 'https://api.de.feieyun.com:443/Api/Open/',
    user: '',
    ukey: '',
    sn: '',
    paperWidth: 40,
    paperHeight: 30,
    direction: 1,
    copies: 1
  };
  const src = raw && typeof raw === 'object' ? raw : {};
  const w = Number(src.paperWidth);
  const h = Number(src.paperHeight);
  const copies = Number(src.copies);
  return {
    enabled: Boolean(src.enabled),
    apiUrl: sanitizePrinterApiUrl(src.apiUrl, base.apiUrl),
    user: String(src.user || '').trim(),
    ukey: String(src.ukey || '').trim(),
    sn: String(src.sn || '').trim(),
    paperWidth: Number.isFinite(w) && w >= 20 && w <= 120 ? Math.round(w) : 40,
    paperHeight: Number.isFinite(h) && h >= 15 && h <= 120 ? Math.round(h) : 30,
    direction: Number(src.direction) === 0 ? 0 : 1,
    copies: Number.isFinite(copies) && copies >= 1 ? Math.min(20, Math.round(copies)) : 1
  };
}

function getPrinterSettings() {
  return sanitizePrinterSettings(state.settings && state.settings.printer);
}

function escapeFeieXml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// 纯 JS SHA-1（40 位小写十六进制），确保 file:// 与所有 WebView 下均可生成飞鹅 sig 签名
function sha1Hex(input) {
  const utf8 = unescape(encodeURIComponent(String(input ?? '')));
  const words = [];
  for (let i = 0; i < utf8.length; i++) {
    words[i >> 2] |= (utf8.charCodeAt(i) & 0xff) << (24 - (i % 4) * 8);
  }
  words[utf8.length >> 2] |= 0x80 << (24 - (utf8.length % 4) * 8);
  words[(((utf8.length + 8) >> 6) << 4) + 15] = utf8.length * 8;

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Array(80);
  const rotl = (n, s) => (n << s) | (n >>> (32 - s));

  for (let i = 0; i < words.length; i += 16) {
    for (let j = 0; j < 16; j++) w[j] = words[i + j] | 0;
    for (let j = 16; j < 80; j++) w[j] = rotl(w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16], 1);

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let j = 0; j < 80; j++) {
      let f;
      let k;
      if (j < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (j < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (j < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (rotl(a, 5) + f + e + k + w[j]) | 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = temp;
    }
    h0 = (h0 + a) | 0;
    h1 = (h1 + b) | 0;
    h2 = (h2 + c) | 0;
    h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0;
  }

  return [h0, h1, h2, h3, h4]
    .map(v => (v >>> 0).toString(16).padStart(8, '0'))
    .join('');
}

function buildExpiryLabelContent(batch, printerInput) {
  const cfg = sanitizePrinterSettings(printerInput || getPrinterSettings());
  const name = escapeFeieXml((batch && batch.name) || '效期物品');
  const storage = escapeFeieXml((batch && batch.storage) || '冷藏');
  const expInfo = getExpiryInfo(batch, getWarnMinutes());
  const expiryDate = escapeFeieXml(expInfo.labelExpiry || (batch && batch.expiryDate) || offsetDate(2));
  const note = escapeFeieXml((batch && batch.note) || '');
  const storeName = escapeFeieXml((state.account && state.account.storeName) || 'Tea Space');
  const nowStr = escapeFeieXml(formatDateTime(new Date()));

  const lines = [
    `<DIRECTION>${cfg.direction}</DIRECTION>`,
    `<TEXT x="16" y="16" font="12" w="1" h="1" r="0">${name}</TEXT>`,
    `<TEXT x="16" y="56" font="12" w="1" h="1" r="0">保存：${storage}</TEXT>`,
    `<TEXT x="16" y="92" font="12" w="1" h="1" r="0">到期：${expiryDate}</TEXT>`,
    `<TEXT x="16" y="128" font="12" w="1" h="1" r="0">开封：${nowStr}</TEXT>`
  ];
  if (note) {
    lines.push(`<TEXT x="16" y="164" font="12" w="1" h="1" r="0">备注：${note.slice(0, 14)}</TEXT>`);
  } else {
    lines.push(`<TEXT x="16" y="164" font="12" w="1" h="1" r="0">${storeName.slice(0, 14)}</TEXT>`);
  }
  return lines.join('\n');
}

function feieRequest(apiname, extraParams, printerInput) {
  const cfg = sanitizePrinterSettings(printerInput || getPrinterSettings());
  if (!cfg.user || !cfg.ukey || !cfg.sn) {
    return Promise.resolve({
      ok: false,
      msg: '请先填写飞鹅 USER、UKEY 和打印机 SN'
    });
  }
  const stime = String(Math.floor(Date.now() / 1000));
  const sig = sha1Hex(cfg.user + cfg.ukey + stime);
  const body = new URLSearchParams({
    user: cfg.user,
    stime,
    sig,
    apiname,
    ...(extraParams || {})
  });
  return fetch(cfg.apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  })
    .then(async (res) => {
      const json = await res.json();
      if (json && json.ret === 0) {
        return { ok: true, data: json.data, msg: json.msg || 'ok' };
      }
      return { ok: false, msg: (json && json.msg) || `返回码 ${json ? json.ret : res.status}`, raw: json };
    })
    .catch((err) => {
      console.warn('[teaspace] 飞鹅接口请求失败:', err);
      return {
        ok: false,
        msg: '请求失败（纯网页可能触发 CORS 跨域限制，可在接口地址填写代理网关或打包到 App 中使用）'
      };
    });
}

function queryFeiePrinterStatus(printerInput) {
  const cfg = sanitizePrinterSettings(printerInput || getPrinterSettings());
  return feieRequest('Open_queryPrinterStatus', { sn: cfg.sn }, cfg);
}

function printExpiryLabel(batch, printerInput, copiesOverride) {
  const cfg = sanitizePrinterSettings(printerInput || getPrinterSettings());
  const content = buildExpiryLabelContent(batch, cfg);
  const times = Math.max(1, Math.min(20, Number(copiesOverride || cfg.copies) || 1));
  return feieRequest('Open_printLabelMsg', {
    sn: cfg.sn,
    content,
    times: String(times)
  }, cfg);
}


/* ========== 智能 AI 助手引擎（本地结构化卡片 + 自然语言录入 + 可选云端 LLM） ========== */
function getSopDocs() {
  if (!Array.isArray(state.sopDocs)) {
    state.sopDocs = JSON.parse(JSON.stringify(DEFAULT_STATE.sopDocs || []));
  }
  return state.sopDocs;
}

function sanitizeAiSettings(raw) {
  const base = (DEFAULT_STATE.settings && DEFAULT_STATE.settings.ai) || {
    enabled: false,
    provider: 'gemini',
    apiUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    apiKey: '',
    model: 'gemini-2.5-flash'
  };
  const src = raw && typeof raw === 'object' ? raw : {};
  const provider = src.provider === 'openai' ? 'openai' : 'gemini';
  const defaultUrl = provider === 'openai'
    ? 'https://api.openai.com/v1/chat/completions'
    : 'https://generativelanguage.googleapis.com/v1beta/models';
  const defaultModel = provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash';
  return {
    enabled: Boolean(src.enabled),
    provider,
    apiUrl: sanitizePrinterApiUrl(src.apiUrl, defaultUrl),
    apiKey: String(src.apiKey || '').trim(),
    model: String(src.model || '').trim() || defaultModel
  };
}

function getAiSettings() {
  return sanitizeAiSettings(state.settings && state.settings.ai);
}

function loadAiMessages() {
  try {
    const raw = localStorage.getItem(AI_CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(m => m && (m.role === 'user' || m.role === 'ai') && typeof m.text === 'string')
      .slice(-40);
  } catch (e) {
    return [];
  }
}

function saveAiMessages() {
  try {
    localStorage.setItem(AI_CHAT_STORAGE_KEY, JSON.stringify(aiMessages.slice(-40)));
  } catch (e) {
    console.warn('[teaspace] 保存 AI 对话失败:', e);
  }
}

function parseChineseNum(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const n = Number(s);
  if (Number.isFinite(n)) return n;
  const map = { '零': 0, '一': 1, '两': 2, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10, '半': 0.5 };
  if (s in map) return map[s];
  if (s === '十二') return 12;
  if (s.startsWith('十') && s.length === 2 && map[s[1]] != null) return 10 + map[s[1]];
  return null;
}

function parseNaturalExpiryDraft(q) {
  const trigger = /(开封|新增效期|记录效期|贴标|到期|过期|打烊|保质)/.test(q);
  const isQuery = /(哪些|什么|查|看看|有没有|多少|怎么|\?|？)/.test(q);
  if (!trigger || isQuery) return null;

  let expiryMode = 'duration';
  let shelfLifeValue = 24;
  let shelfLifeUnit = 'hour';

  if (/当天打烊|今晚打烊|打烊/.test(q)) {
    expiryMode = 'closing';
    shelfLifeValue = null;
    shelfLifeUnit = null;
  } else if (/后天/.test(q)) {
    shelfLifeValue = 2;
    shelfLifeUnit = 'day';
  } else if (/明天/.test(q)) {
    shelfLifeValue = 1;
    shelfLifeUnit = 'day';
  } else {
    const durMatch = q.match(/([0-9]+(?:\.[0-9]+)?|[一二两三四五六七八九十]+)\s*(分钟|分|小时|天)/);
    if (durMatch) {
      const val = Math.max(1, Math.round(parseChineseNum(durMatch[1]) || 1));
      const u = durMatch[2];
      shelfLifeValue = val;
      shelfLifeUnit = u.startsWith('分') ? 'minute' : (u === '小时' ? 'hour' : 'day');
    } else if (!/开封/.test(q)) {
      return null;
    }
  }

  let storage = '冷藏';
  if (/冷冻/.test(q)) storage = '冷冻';
  else if (/常温保温|保温/.test(q)) storage = '常温保温';
  else if (/常温/.test(q)) storage = '常温';
  else if (/阴凉|干燥/.test(q)) storage = '阴凉干燥';

  let name = q
    .replace(/^(帮我|请)?\s*(记录|新增|添加|记一下)?\s*(效期|开封了?|开了一?[盒瓶袋桶罐包个份]?|贴标)?\s*/g, '')
    .replace(/([0-9]+(?:\.[0-9]+)?|[一二两三四五六七八九十]+)\s*(分钟|分|小时|天)(后|内)?(过期|到期)?/g, '')
    .replace(/(当天打烊|今晚打烊|打烊|后天|明天)(过期|到期)?/g, '')
    .replace(/(冷冻|常温保温|保温|常温|阴凉干燥|冷藏)/g, '')
    .replace(/[，,。；;：:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!name || name.length < 2) return null;
  const computed = computeExpiryFromShelfLife(expiryMode, shelfLifeValue, shelfLifeUnit);
  return {
    type: 'expiryDraft',
    name,
    storage,
    expiryMode: computed.expiryMode,
    shelfLifeValue: computed.shelfLifeValue,
    shelfLifeUnit: computed.shelfLifeUnit,
    expiryDate: computed.expiryDate,
    displayExpiry: computed.display,
    note: 'AI 快捷录入',
    done: false
  };
}

function parseNaturalStockDraft(q) {
  const isQuery = /(哪些|什么|查|看看|有没有|多少|需要补|\?|？)/.test(q);
  if (isQuery) return null;

  const hitItem = state.inventory.find(i => q.toLowerCase().includes(String(i.name || '').toLowerCase()));
  if (!hitItem) return null;

  const mSet = q.match(/(?:剩|还有|改成|设为|盘点为?|更新为?)\s*([0-9]+(?:\.[0-9]+)?|[一二两三四五六七八九十半]+)/);
  const mSub = q.match(/(?:少了?|用了?|消耗了?|减了?|减少|-)\s*([0-9]+(?:\.[0-9]+)?|[一二两三四五六七八九十半]+)/);
  const mAdd = q.match(/(?:加了?|多了?|补了?|进了?|进货|入库|增加|\+)\s*([0-9]+(?:\.[0-9]+)?|[一二两三四五六七八九十半]+)/);

  let nextQty = null;
  let opLabel = '';
  if (mSub) {
    const val = parseChineseNum(mSub[1]);
    if (val != null) {
      nextQty = Math.max(0, Math.round((Number(hitItem.qty) - val) * 100) / 100);
      opLabel = `减少 ${val}${hitItem.unit}`;
    }
  } else if (mAdd) {
    const val = parseChineseNum(mAdd[1]);
    if (val != null) {
      nextQty = Math.max(0, Math.round((Number(hitItem.qty) + val) * 100) / 100);
      opLabel = `入库 +${val}${hitItem.unit}`;
    }
  } else if (mSet) {
    const val = parseChineseNum(mSet[1]);
    if (val != null) {
      nextQty = Math.max(0, Math.round(val * 100) / 100);
      opLabel = `设为 ${val}${hitItem.unit}`;
    }
  }
  if (nextQty === null) return null;
  return {
    type: 'stockDraft',
    itemId: hitItem.id,
    name: hitItem.name,
    unit: hitItem.unit,
    prevQty: Number(hitItem.qty),
    nextQty,
    opLabel,
    done: false
  };
}

function scoreMatch(q, target) {
  const lowQ = String(q || '').toLowerCase().trim();
  const lowT = String(target || '').toLowerCase().trim();
  if (!lowQ || !lowT) return 0;
  if (lowT === lowQ) return 100;
  if (lowT.includes(lowQ)) return 75;
  if (lowQ.includes(lowT) && lowT.length >= 2) return 65;
  // 双字切分模糊匹配
  let score = 0;
  const cleaned = lowQ.replace(/(怎么做|怎么|配方|配比|制作|步骤|做法|的|了|吗|呢|一下|查|看看|帮我|请问|一下|\s+)/g, '');
  if (cleaned.length >= 2 && lowT.includes(cleaned)) return 60;
  for (let i = 0; i < cleaned.length - 1; i++) {
    const bg = cleaned.slice(i, i + 2);
    if (lowT.includes(bg)) score += 12;
  }
  return score;
}

function buildLocalAiResult(rawQuestion) {
  const q = String(rawQuestion || '').trim();
  const low = q.toLowerCase();
  const cards = [];
  const textParts = [];

  if (!q) {
    return {
      text: '你想查哪款配方、补货原料、临期批次还是备料？也可以直接说“开封一盒鲜牛奶，明天过期”快速录入。',
      cards: [],
      source: 'local',
      matched: true
    };
  }

  // A. 自然语言动作识别（优先于普通查询）
  const expiryDraft = parseNaturalExpiryDraft(q);
  if (expiryDraft) {
    return {
      text: `已为你解析效期记录，确认无误后点击下方按钮即可写入：`,
      cards: [expiryDraft],
      source: 'local',
      matched: true
    };
  }

  const stockDraft = parseNaturalStockDraft(q);
  if (stockDraft) {
    return {
      text: `已识别库存调整，确认后立即更新仓库：`,
      cards: [stockDraft],
      source: 'local',
      matched: true
    };
  }

  const recipeDraft = parseNaturalRecipeDraft(q);
  if (recipeDraft) {
    return {
      text: `已识别配方「${recipeDraft.name}」，核对无误后点下方按钮即可加入配方库：`,
      cards: [recipeDraft],
      source: 'local',
      matched: true
    };
  }

  // B. 追问上一款配方的杯型（如 "大杯呢？" / "霸王杯"）
  const sizeAskMatch = q.match(/^(换成|看下?|查一下?|那)?\s*(中杯|大杯|霸王杯|[\u4e00-\u9fa5A-Za-z0-9.]+杯)\s*(呢|吗|怎么做|配比|配方)?[?？]?$/);
  if (sizeAskMatch && aiLastRecipeId) {
    const prevRecipe = state.recipes.find(r => r.id === aiLastRecipeId);
    if (prevRecipe) {
      const wantSize = sizeAskMatch[2];
      const variants = getRecipeVariants(prevRecipe);
      const hitVar = variants.find(v => v.size === wantSize || v.size.includes(wantSize));
      if (hitVar) {
        selectedSizes[prevRecipe.id] = hitVar.size;
        return {
          text: `已切换到【${prevRecipe.name}】${hitVar.size}：`,
          cards: [{ type: 'recipe', recipeId: prevRecipe.id, size: hitVar.size }],
          source: 'local',
          matched: true
        };
      }
      return {
        text: `【${prevRecipe.name}】目前只有这些规格：${variants.map(v => v.size).join('、')}，没有「${wantSize}」。`,
        cards: [{ type: 'recipe', recipeId: prevRecipe.id, size: getActiveVariant(prevRecipe).size }],
        source: 'local',
        matched: true
      };
    }
  }

  // C. 多意图组合查询（效期 + 缺货 + 收藏 + 打印 + 总览）
  if (/(效期|过期|临期|到期|保质|快坏)/.test(low)) {
    const warnMins = getWarnMinutes();
    const warnLabel = formatWarnThreshold(warnMins);
    const expired = [];
    const soon = [];
    state.batches.forEach(b => {
      const info = getExpiryInfo(b, warnMins);
      if (info.status === 'expired') expired.push(b.id);
      else if (info.status === 'soon') soon.push(b.id);
    });
    if (expired.length === 0 && soon.length === 0) {
      textParts.push(`效期状态良好：共 ${state.batches.length} 条记录，暂无已过期或临期（≤${warnLabel}）原料。`);
    } else {
      const summary = [];
      if (expired.length > 0) summary.push(`已过期 ${expired.length} 项`);
      if (soon.length > 0) summary.push(`临期 ${soon.length} 项`);
      textParts.push(`效期预警：${summary.join('，')}（阈值 ≤${warnLabel}）。`);
      cards.push({ type: 'expiry', expiredIds: expired, soonIds: soon });
    }
  }

  if (/(缺货|补货|库存|仓库|进货|不够|买什么|采买|采购)/.test(low)) {
    const lowItems = state.inventory.filter(i => Number(i.qty) <= Number(i.minQty));
    if (lowItems.length === 0) {
      textParts.push(`仓库状态充足：共 ${state.inventory.length} 种原料均高于警戒值，暂时无需补货。`);
    } else {
      textParts.push(`共有 ${lowItems.length} 项原料偏低，建议及时补货：`);
      cards.push({ type: 'stock', itemIds: lowItems.map(i => i.id) });
    }
  }

  if (/(收藏|喜欢|常用|星标|红心)/.test(low)) {
    const favs = state.recipes.filter(r => Boolean(r.favorite));
    if (favs.length === 0) {
      textParts.push('你还没有收藏任何配方。在「配方」页点击爱心图标即可收藏。');
    } else {
      textParts.push(`你已收藏 ${favs.length} 款配方：`);
      cards.push({ type: 'recipeList', recipeIds: favs.map(r => r.id), title: '已收藏配方' });
    }
  }

  if (/(打印|飞鹅|贴纸|标签|小票)/.test(low)) {
    const cfg = getPrinterSettings();
    const ready = Boolean(cfg.user && cfg.ukey && cfg.sn);
    textParts.push(ready
      ? `飞鹅标签打印机已配置（SN：${cfg.sn}，${cfg.paperWidth}×${cfg.paperHeight}mm，默认 ${cfg.copies} 份）。在「效期」页点「打印」即可直接出贴。`
      : '飞鹅标签打印机尚未配置。请到「我的 → 打印与设备 → 飞鹅标签打印机」填写 USER、UKEY 与 SN。');
  }

  if (/(统计|概况|汇总|总览|多少)/.test(low)) {
    const favCount = state.recipes.filter(r => Boolean(r.favorite)).length;
    const lowCount = state.inventory.filter(i => Number(i.qty) <= Number(i.minQty)).length;
    const alertCount = state.batches.filter(b => {
      const info = getExpiryInfo(b, getWarnMinutes());
      return info.status === 'expired' || info.status === 'soon';
    }).length;
    textParts.push(`当前门店数据总览：\n• 配方：${state.recipes.length} 款（收藏 ${favCount} 款）\n• 仓库原料：${state.inventory.length} 种（需补货 ${lowCount} 项）\n• 效期批次：${state.batches.length} 条（临期/过期 ${alertCount} 项）\n• 备料：${getSopDocs().length} 项`);
  }

  if (textParts.length > 0 || cards.length > 0) {
    return {
      text: textParts.join('\n\n'),
      cards,
      source: 'local',
      matched: true
    };
  }

  // D. 加权搜索配方
  const scoredRecipes = state.recipes.map(r => {
    const vs = getRecipeVariants(r);
    const s = Math.max(
      scoreMatch(q, r.name),
      scoreMatch(q, r.category) * 0.6,
      ...vs.map(v => scoreMatch(q, v.ingredients) * 0.5),
      ...vs.map(v => scoreMatch(q, v.steps) * 0.4)
    );
    return { recipe: r, score: s };
  }).filter(x => x.score >= 24).sort((a, b) => b.score - a.score);

  if (scoredRecipes.length > 0 && scoredRecipes[0].score >= 55) {
    const top = scoredRecipes[0].recipe;
    const variants = getRecipeVariants(top);
    const mentionedVar = variants.find(v => q.includes(v.size));
    const chosenSize = mentionedVar ? mentionedVar.size : getActiveVariant(top).size;
    aiLastRecipeId = top.id;
    return {
      text: `找到配方【${top.name}】· ${top.category}（你可以继续问“大杯呢？”切换规格）：`,
      cards: [{ type: 'recipe', recipeId: top.id, size: chosenSize }],
      source: 'local',
      matched: true
    };
  }

  // E. 加权搜索备料（不再使用容易误匹配的死板关键词兜底）
  const docs = getSopDocs();
  const scoredDocs = docs.map(doc => {
    const vText = Array.isArray(doc.variants)
      ? doc.variants.map(v => `${v.size} ${v.ingredients} ${v.yieldInfo}`).join(' ')
      : '';
    const s = Math.max(
      scoreMatch(q, doc.title),
      scoreMatch(q, doc.category) * 0.7,
      scoreMatch(q, `${doc.summary} ${doc.content} ${doc.tips} ${vText}`) * 0.45
    );
    return { doc, score: s };
  }).filter(x => x.score >= 30).sort((a, b) => b.score - a.score);

  if (scoredDocs.length > 0) {
    const hitDoc = scoredDocs[0].doc;
    const meta = [hitDoc.storage, hitDoc.shelfLife ? `保质期：${hitDoc.shelfLife}` : ''].filter(Boolean).join(' · ');
    const parts = [`【备料 · ${hitDoc.category}】${hitDoc.title}`];
    if (meta) parts.push(meta);
    const vList = Array.isArray(hitDoc.variants) ? hitDoc.variants : [];
    if (vList.length > 0) {
      const av = vList.find(v => v.size === selectedPrepSizes[hitDoc.id]) || vList[0];
      parts.push(`\n原料配比（${av.size}）：\n${av.ingredients}`);
      if (av.yieldInfo) parts.push(`\n参考杯量：\n${av.yieldInfo}`);
    }
    if (hitDoc.content) parts.push(`\n${hitDoc.content}`);
    if (hitDoc.tips) parts.push(`\n注意事项：\n${hitDoc.tips}`);
    return {
      text: parts.join('\n'),
      cards: [],
      source: 'local',
      matched: true
    };
  }

  if (scoredRecipes.length > 0) {
    return {
      text: `找到 ${scoredRecipes.length} 款相关配方，点卡片可展开或切换杯型：`,
      cards: [{ type: 'recipeList', recipeIds: scoredRecipes.slice(0, 6).map(x => x.recipe.id), title: '相关配方' }],
      source: 'local',
      matched: true
    };
  }

  return {
    text: `离线助手暂未找到与「${q}」直接匹配的数据。\n\n你可以试试：\n• 今天哪些快过期？\n• 哪些原料需要补货？\n• 开封一盒鲜牛奶，明天过期\n• 黑糖珍珠少了 2 袋`,
    cards: [],
    source: 'local',
    matched: false
  };
}

function buildLocalAiReply(rawQuestion) {
  return buildLocalAiResult(rawQuestion).text;
}

function buildStoreContextText() {
  const warnMins = getWarnMinutes();
  const recipesSummary = state.recipes.slice(0, 30).map(r => {
    const v = getActiveVariant(r);
    return `- ${r.name}(${r.category}${r.favorite ? ',收藏' : ''},${v.size}): ${String(v.ingredients || '').replace(/\n/g, ' / ')}`;
  }).join('\n');
  const invSummary = state.inventory.map(i =>
    `- ${i.name}: ${i.qty}${i.unit}（警戒${i.minQty}${i.unit}${Number(i.qty) <= Number(i.minQty) ? ',缺货' : ''}）`
  ).join('\n');
  const batchSummary = state.batches.map(b => {
    const info = getExpiryInfo(b, warnMins);
    return `- ${b.name}(${b.storage}): ${info.displayExpiry} [${info.badgeText}]`;
  }).join('\n');
  return `你是「Tea Space / 茶铺管家」奶茶门店助手，请用简洁中文回答。\n\n【配方】\n${recipesSummary || '无'}\n\n【仓库库存】\n${invSummary || '无'}\n\n【效期批次】\n${batchSummary || '无'}`;
}

function askCloudLlm(question, aiCfg) {
  const cfg = sanitizeAiSettings(aiCfg || getAiSettings());
  if (!cfg.enabled || !cfg.apiKey) {
    return Promise.resolve({ ok: false, msg: '未启用或未填写 API Key' });
  }
  const sysPrompt = buildStoreContextText();
  if (cfg.provider === 'gemini') {
    const baseUrl = cfg.apiUrl.replace(/\/$/, '');
    const url = `${baseUrl}/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents: [{ role: 'user', parts: [{ text: question }] }]
      })
    }).then(async res => {
      const json = await res.json();
      const text = json && json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts
        ? json.candidates[0].content.parts.map(p => p.text || '').join('')
        : '';
      if (res.ok && text) return { ok: true, text: text.trim() };
      return { ok: false, msg: (json && json.error && json.error.message) || `HTTP ${res.status}` };
    }).catch(err => ({ ok: false, msg: err && err.message ? err.message : '网络请求失败' }));
  }

  return fetch(cfg.apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: question }
      ],
      temperature: 0.4
    })
  }).then(async res => {
    const json = await res.json();
    const text = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (res.ok && text) return { ok: true, text: String(text).trim() };
    return { ok: false, msg: (json && json.error && json.error.message) || `HTTP ${res.status}` };
  }).catch(err => ({ ok: false, msg: err && err.message ? err.message : '网络请求失败' }));
}


function parseNaturalRecipeDraft(raw) {
  const text = String(raw || '').replace(/\r\n/g, '\n').trim();
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length < 3) return null;

  const hasRecipeCue = /(原料|配料|配比|食材|用料|步骤|做法|制作)/.test(text);
  const hasUnits = /(ml|ML|g|G|克|毫升|勺|颗|片|滴|份|泵)/.test(text);
  if (!hasRecipeCue && !(lines.length >= 4 && hasUnits)) return null;

  // 第一行作为饮品名称（去除常见前缀与书名号）
  let name = lines[0]
    .replace(/^(配方|饮品|菜谱|新增配方|导入配方)[：:\s]*/g, '')
    .replace(/[【】《》「」]/g, '')
    .trim();
  if (!name || name.length > 24 || /^(原料|配料|配比|步骤|做法)/.test(name)) {
    name = '未命名配方';
  }

  // 匹配现有分类
  const cats = getRecipeCategories();
  let category = cats[0] || '奶茶系列';
  const hitCat = cats.find(c => text.includes(c));
  if (hitCat) category = hitCat;

  // 匹配杯型
  let size = '中杯';
  if (/霸王杯|1000ml/i.test(text)) size = '霸王杯';
  else if (/大杯|700ml/i.test(text)) size = '大杯';

  const ingLines = [];
  const stepLines = [];
  let section = 'ing';

  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i];
    if (/^(分类|类别)[：:]/.test(ln)) {
      const cVal = ln.replace(/^(分类|类别)[：:]\s*/, '').trim();
      if (cVal) category = cVal;
      continue;
    }
    if (/^(杯型|规格)[：:]/.test(ln)) {
      const sVal = ln.replace(/^(杯型|规格)[：:]\s*/, '').trim();
      if (sVal) size = sVal;
      continue;
    }
    if (/^(原料|配料|配比|用料|食材)[：:]?$/.test(ln)) {
      section = 'ing';
      continue;
    }
    if (/^(步骤|制作步骤|做法|制作|操作)[：:]?$/.test(ln)) {
      section = 'step';
      continue;
    }
    if (/^\d+[.、)）]/.test(ln)) {
      section = 'step';
    }
    if (section === 'step') stepLines.push(ln);
    else ingLines.push(ln);
  }

  if (ingLines.length === 0 && stepLines.length === 0) return null;

  return {
    type: 'recipeDraft',
    name,
    category,
    activeSize: size,
    variants: [{
      size,
      ingredients: ingLines.join('\n'),
      steps: stepLines.join('\n')
    }],
    done: false
  };
}

function extractRecipesFromJsonText(rawText) {
  let clean = String(rawText || '').trim();
  clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const startObj = clean.indexOf('{');
  const endObj = clean.lastIndexOf('}');
  if (startObj === -1 || endObj === -1 || endObj <= startObj) return [];
  try {
    const parsed = JSON.parse(clean.slice(startObj, endObj + 1));
    const list = Array.isArray(parsed && parsed.recipes) ? parsed.recipes : (parsed && parsed.name ? [parsed] : []);
    const cats = getRecipeCategories();
    return list
      .filter(r => r && typeof r === 'object' && String(r.name || '').trim())
      .map(r => {
        const rawVars = Array.isArray(r.variants) && r.variants.length > 0
          ? r.variants
          : [{ size: r.size || '中杯', ingredients: r.ingredients || '', steps: r.steps || '' }];
        const variants = rawVars
          .filter(v => v && typeof v === 'object')
          .map(v => ({
            size: cleanCupSizeLabel(v.size || '中杯') || '中杯',
            ingredients: String(v.ingredients || '').trim(),
            steps: String(v.steps || '').trim()
          }));
        if (variants.length === 0) {
          variants.push({ size: '中杯', ingredients: '', steps: '' });
        }
        const rawCat = String(r.category || '').trim();
        const category = rawCat && cats.includes(rawCat) ? rawCat : (rawCat || cats[0] || '奶茶系列');
        return {
          type: 'recipeDraft',
          name: String(r.name).trim(),
          category,
          activeSize: variants[0].size,
          variants,
          done: false
        };
      });
  } catch (e) {
    return [];
  }
}

function extractRecipesWithCloudLlm(userPrompt, attachment, aiCfg) {
  const cfg = sanitizeAiSettings(aiCfg || getAiSettings());
  if (!cfg.enabled || !cfg.apiKey) {
    return Promise.resolve({ ok: false, msg: '未启用云端模型或未填写 API Key' });
  }
  const cats = getRecipeCategories().join('、');
  const sysPrompt = `你是奶茶门店配方结构化提取助手。请从用户提供的文字、图片或文档中提取所有饮品配方，并严格只返回合法 JSON，不要包含解释文字或多余代码块。
输出格式：
{"recipes":[{"name":"饮品名","category":"从[${cats}]中选择最合适的分类","variants":[{"size":"中杯","ingredients":"每行一项原料与用量","steps":"制作步骤"}]}]}`;

  const textPart = userPrompt || '请提取附件中的全部饮品配方并按 JSON 格式输出。';

  if (cfg.provider === 'gemini') {
    const baseUrl = cfg.apiUrl.replace(/\/$/, '');
    const url = `${baseUrl}/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const parts = [{ text: textPart }];
    if (attachment && attachment.base64 && attachment.mimeType) {
      parts.push({
        inlineData: {
          mimeType: attachment.mimeType,
          data: attachment.base64
        }
      });
    } else if (attachment && attachment.textContent) {
      parts.push({ text: `【文档：${attachment.name || '附件'}】\n${attachment.textContent}` });
    }
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    }).then(async res => {
      const json = await res.json();
      const rawText = json && json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts
        ? json.candidates[0].content.parts.map(p => p.text || '').join('')
        : '';
      if (!res.ok || !rawText) {
        return { ok: false, msg: (json && json.error && json.error.message) || `HTTP ${res.status}` };
      }
      const cards = extractRecipesFromJsonText(rawText);
      if (cards.length > 0) return { ok: true, cards };
      return { ok: false, msg: '模型返回内容未能解析为配方结构', raw: rawText };
    }).catch(err => ({ ok: false, msg: err && err.message ? err.message : '网络请求失败' }));
  }

  // OpenAI compatible
  const content = [{ type: 'text', text: attachment && attachment.textContent ? `${textPart}\n\n【文档：${attachment.name || '附件'}】\n${attachment.textContent}` : textPart }];
  if (attachment && attachment.dataUrl && attachment.isImage) {
    content.push({ type: 'image_url', image_url: { url: attachment.dataUrl } });
  }
  return fetch(cfg.apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'user', content }
      ],
      temperature: 0.2
    })
  }).then(async res => {
    const json = await res.json();
    const rawText = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (!res.ok || !rawText) {
      return { ok: false, msg: (json && json.error && json.error.message) || `HTTP ${res.status}` };
    }
    const cards = extractRecipesFromJsonText(rawText);
    if (cards.length > 0) return { ok: true, cards };
    return { ok: false, msg: '模型返回内容未能解析为配方结构', raw: String(rawText) };
  }).catch(err => ({ ok: false, msg: err && err.message ? err.message : '网络请求失败' }));
}
