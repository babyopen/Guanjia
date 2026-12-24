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
let aiMessages = [];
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
      printer: sanitizePrinterSettings(rawSettings.printer)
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
    const blob = new Blob([JSON.stringify(safeExport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tea_shop_backup_${offsetDate(0)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('已导出备份（已脱敏飞鹅 UKEY）');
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
    `<SIZE>${cfg.paperWidth},${cfg.paperHeight}</SIZE>`,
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


/* ========== 本地离线 AI 助手问答引擎（直接读取门店实时数据） ========== */
function getSopDocs() {
  if (!Array.isArray(state.sopDocs)) {
    state.sopDocs = JSON.parse(JSON.stringify(DEFAULT_STATE.sopDocs || []));
  }
  return state.sopDocs;
}

function buildLocalAiReply(rawQuestion) {
  const q = String(rawQuestion || '').trim();
  const low = q.toLowerCase();
  if (!q) {
    return '你想查哪款配方、补货原料、临期批次还是备料？直接告诉我关键词就行。';
  }

  // 1. 效期 / 临期 / 过期
  if (/(效期|过期|临期|到期|保质|快坏)/.test(low)) {
    const warnMins = getWarnMinutes();
    const warnLabel = formatWarnThreshold(warnMins);
    const expired = [];
    const soon = [];
    state.batches.forEach(b => {
      const info = getExpiryInfo(b, warnMins);
      if (info.status === 'expired') expired.push(`${b.name}（${info.badgeText}，${b.storage}）`);
      else if (info.status === 'soon') soon.push(`${b.name}（${info.badgeText}，${b.storage}）`);
    });
    const parts = [];
    if (expired.length > 0) {
      parts.push(`已过期 ${expired.length} 项（请立即报废）：\n${expired.map(x => `• ${x}`).join('\n')}`);
    }
    if (soon.length > 0) {
      parts.push(`临期（≤${warnLabel}）${soon.length} 项：\n${soon.map(x => `• ${x}`).join('\n')}`);
    }
    if (parts.length === 0) {
      return `当前共 ${state.batches.length} 条效期记录，暂时没有已过期或临期（≤${warnLabel}）的原料，状态良好。`;
    }
    return parts.join('\n\n');
  }

  // 2. 缺货 / 补货 / 库存
  if (/(缺货|补货|库存|仓库|进货|不够|买什么)/.test(low)) {
    const lowItems = state.inventory.filter(i => Number(i.qty) <= Number(i.minQty));
    if (lowItems.length === 0) {
      return `目前仓库共 ${state.inventory.length} 种原料，全部高于警戒值，暂时无需补货。`;
    }
    const lines = lowItems.map(i => {
      const suggest = Math.max(1, Number(i.minQty) * 2 - Number(i.qty));
      return `• ${i.name}：剩 ${i.qty}${i.unit}（警戒 ${i.minQty}${i.unit}，建议补 ${suggest}${i.unit}）`;
    });
    return `当前共有 ${lowItems.length} 项原料偏低需要补货：\n${lines.join('\n')}`;
  }

  // 3. 收藏配方
  if (/(收藏|喜欢|常用|星标|红心)/.test(low)) {
    const favs = state.recipes.filter(r => Boolean(r.favorite));
    if (favs.length === 0) {
      return '你还没有收藏任何配方。在「配方」页点击饮品卡片右上角的爱心图标即可收藏，筛选栏点「仅看收藏」可快速查看。';
    }
    return `你已收藏 ${favs.length} 款配方：\n${favs.map(r => `• ${r.name}（${r.category}）`).join('\n')}`;
  }

  // 4. 打印机 / 飞鹅
  if (/(打印|飞鹅|贴纸|标签|小票)/.test(low)) {
    const cfg = getPrinterSettings();
    const ready = Boolean(cfg.user && cfg.ukey && cfg.sn);
    if (ready) {
      return `飞鹅标签打印机已配置（SN：${cfg.sn}，尺寸 ${cfg.paperWidth}×${cfg.paperHeight}mm，默认 ${cfg.copies} 份）。\n在「效期」页任意批次卡片点击「打印」即可直接出效期贴。`;
    }
    return '飞鹅标签打印机尚未配置。请到「我的 → 打印与设备 → 飞鹅标签打印机」填写 USER、UKEY 与 SN 后即可打印效期贴。';
  }

  // 5. 门店统计 / 概况
  if (/(统计|概况|汇总|总览|多少)/.test(low)) {
    const favCount = state.recipes.filter(r => Boolean(r.favorite)).length;
    const lowCount = state.inventory.filter(i => Number(i.qty) <= Number(i.minQty)).length;
    const alertCount = state.batches.filter(b => {
      const info = getExpiryInfo(b, getWarnMinutes());
      return info.status === 'expired' || info.status === 'soon';
    }).length;
    return `当前门店数据总览：\n• 配方：${state.recipes.length} 款（收藏 ${favCount} 款）\n• 仓库原料：${state.inventory.length} 种（需补货 ${lowCount} 项）\n• 效期批次：${state.batches.length} 条（临期/过期 ${alertCount} 项）\n• 备料：${getSopDocs().length} 项`;
  }

  // 6. 精准匹配某款配方
  const hitRecipe = state.recipes.find(r => low.includes(String(r.name || '').toLowerCase()) || String(r.name || '').toLowerCase().includes(low));
  if (hitRecipe) {
    const v = getActiveVariant(hitRecipe);
    return `【${hitRecipe.name}】· ${hitRecipe.category}（${v.size}）\n\n原料配比：\n${v.ingredients}\n\n制作步骤：\n${v.steps}`;
  }

  // 7. 匹配备料
  const docs = getSopDocs();
  const docBlob = (doc) => [
    doc.title, doc.category, doc.summary, doc.storage, doc.shelfLife, doc.vessel, doc.utensils, doc.content, doc.tips, doc.yieldInfo,
    ...(Array.isArray(doc.variants) ? doc.variants.flatMap(v => [v.size, v.ingredients, v.yieldInfo]) : [])
  ].map(x => String(x || '').toLowerCase()).join(' ');
  const hitDoc = docs.find(doc => docBlob(doc).includes(low)) || docs.find(doc => {
    const keywords = ['茶汤', '奶底', '奶茶', '乌龙', '绿茶', '红茶', '珍珠', '西米', '芋圆', '芋泥', '奶盖', '仙草', '糖度', '糖机', '校准', '小串', '炸鸡', '薯条', '备料', '舀料', '冰量', '温度'];
    return keywords.some(kw => low.includes(kw) && docBlob(doc).includes(kw));
  });
  if (hitDoc) {
    const meta = [hitDoc.storage, hitDoc.shelfLife ? `保质期：${hitDoc.shelfLife}` : ''].filter(Boolean).join(' · ');
    const parts = [`【备料 · ${hitDoc.category}】${hitDoc.title}`];
    if (meta) parts.push(meta);
    const vList = Array.isArray(hitDoc.variants) ? hitDoc.variants : [];
    if (vList.length > 0) {
      const chosen = selectedPrepSizes[hitDoc.id];
      const av = vList.find(v => v.size === chosen) || vList[0];
      parts.push(`\n原料配比（${av.size}）：\n${av.ingredients}`);
      if (av.yieldInfo) parts.push(`\n参考杯量：\n${av.yieldInfo}`);
    }
    if (hitDoc.content) parts.push(`\n${hitDoc.content}`);
    if (hitDoc.tips) parts.push(`\n注意事项：\n${hitDoc.tips}`);
    return parts.join('\n');
  }

  // 8. 原料或配方模糊匹配
  const fuzzyRecipes = state.recipes.filter(r => {
    const blob = [r.name, r.category, ...getRecipeVariants(r).map(v => v.ingredients)].join(' ').toLowerCase();
    return blob.includes(low);
  });
  if (fuzzyRecipes.length > 0) {
    return `找到 ${fuzzyRecipes.length} 款相关配方：\n${fuzzyRecipes.map(r => `• ${r.name}（${r.category}）`).join('\n')}\n\n想看具体配比，可以直接输入饮品全称。`;
  }

  return `当前为离线本地助手，暂时没找到与「${q}」直接匹配的数据。\n\n你可以试试问我：\n• 今天哪些快过期？\n• 哪些原料需要补货？\n• 我收藏了哪些配方？\n• 黑糖珍珠鲜奶怎么做？\n• 开店泡茶`;
}
