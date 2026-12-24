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
      inventoryCategories: sanitizeInventoryCategories(rawSettings.inventoryCategories),
      printer: sanitizePrinterSettings(rawSettings.printer)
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

/* ========== 飞鹅云标签打印机接口（Open_printLabelMsg） ========== */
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
    apiUrl: String(src.apiUrl || base.apiUrl).trim() || base.apiUrl,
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
  const expiryDate = escapeFeieXml((batch && batch.expiryDate) || offsetDate(2));
  const note = escapeFeieXml((batch && batch.note) || '');
  const storeName = escapeFeieXml((state.account && state.account.storeName) || '茶铺管家');
  const nowStr = escapeFeieXml(offsetDate(0));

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
      console.warn('[chapu] 飞鹅接口请求失败:', err);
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
