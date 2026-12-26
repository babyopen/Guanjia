/**
 * store.js — 状态管理与本地存储适配层
 * --------------------------------------------------
 * 后期接入后端或原生 App 时，只需替换本层的 loadState / saveState：
 *   - Web / Android WebView: localStorage
 *   - iOS SwiftUI: SwiftData / UserDefaults / 云端 API
 *   - Android 原生: Room / DataStore / 云端 API
 */


const LEGACY_SIZE_MAP = {
  '中杯 500ml': '中杯',
  '大杯 700ml': '大杯',
  '霸王杯 1000ml': '霸王杯'
};

let state = loadState();
// 启动后立即并行发起 IndexedDB 背景图读取，避免等全部视图脚本加载完才开始
const __earlyBgPromise = (state.settings && state.settings.customBgCleared)
  ? Promise.resolve('')
  : readCustomBgFromIDB().catch((err) => {
      console.warn('[teaspace] 预读取 IndexedDB 背景图失败:', err);
      return '';
    });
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
        favorite: Boolean(r.favorite),
        version: Number.isFinite(Number(r.version)) && Number(r.version) >= 1 ? Math.round(Number(r.version)) : undefined,
        revisions: Array.isArray(r.revisions) ? sanitizeRecipeRevisions(r.revisions) : undefined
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
            updatedAt: String(doc.updatedAt || offsetDate(0)).trim(),
        version: Number.isFinite(Number(doc.version)) && Number(doc.version) >= 1 ? Math.round(Number(doc.version)) : undefined,
        revisions: Array.isArray(doc.revisions) ? sanitizeSopRevisions(doc.revisions) : undefined
      }))
      : JSON.parse(JSON.stringify(DEFAULT_STATE.sopDocs || [])),
    stocktakeLogs: Array.isArray(parsed.stocktakeLogs) ? sanitizeStocktakeLogs(parsed.stocktakeLogs) : [],
    account: {
      loggedIn: Boolean(rawAccount.loggedIn),
      storeName: String(rawAccount.storeName || DEFAULT_STATE.account.storeName).trim(),
      userName: String(rawAccount.userName || DEFAULT_STATE.account.userName).trim(),
      role: String(rawAccount.role || DEFAULT_STATE.account.role).trim(),
      phone: String(rawAccount.phone || '').trim(),
      avatar: (() => {
        const av = sanitizeAvatarDataUrl(rawAccount.avatar);
        return av && av.length <= 200 * 1024 ? av : '';
      })()
    },
    settings: {
      expiryWarningMinutes: Number.isFinite(warnMinRaw) && warnMinRaw >= 1 ? Math.round(warnMinRaw) : DEFAULT_STATE.settings.expiryWarningMinutes,
      expiryWarningDays: Number.isFinite(warnRaw) && warnRaw >= 1 ? Math.round(warnRaw) : DEFAULT_STATE.settings.expiryWarningDays,
      ambientAnim: rawSettings.ambientAnim !== false,
      themeMode: themeRaw === 'light' || themeRaw === 'dark' || themeRaw === 'auto' ? themeRaw : 'auto',
      accentColor: sanitizeAccentColor(rawSettings.accentColor),
      customBg: sanitizeAvatarDataUrl(rawSettings.customBg),
      customBgCleared: Boolean(rawSettings.customBgCleared),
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



function loadState() {
  let loaded = null;
  try {
    if (typeof window !== 'undefined' && window.__initialParsedState) {
      const preParsed = window.__initialParsedState;
      window.__initialParsedState = null;
      const preClean = sanitizeState(preParsed);
      if (preClean) loaded = preClean;
    }
    if (!loaded) {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const clean = sanitizeState(parsed);
        if (clean) loaded = clean;
      }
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
  if (result.settings && result.settings.customBgCleared) {
    result.settings.customBg = '';
    return result;
  }
  const legacyBg = sanitizeAvatarDataUrl(result.settings && result.settings.customBg);
  const dedicatedBg = readCustomBgFromLocalStorage();
  if (dedicatedBg) {
    result.settings.customBg = dedicatedBg;
  } else if (legacyBg) {
    result.settings.customBg = legacyBg;
    if (legacyBg.length <= 1.2 * 1024 * 1024) {
      try {
        localStorage.setItem(BG_STORAGE_KEY, legacyBg);
      } catch (e) {}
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
    window.__saveErrorLockUntil = Date.now() + 2500;
    if (typeof showToast === 'function') {
      const errName = e && e.name ? e.name : '';
      if (errName === 'QuotaExceededError' || errName === 'NS_ERROR_DOM_QUOTA_REACHED') {
        showToast('本地存储空间不足，保存失败，请清理头像或备份后重试', true);
      } else if (errName === 'SecurityError') {
        showToast('当前环境禁止写入本地存储（如无痕模式或 file://），刷新后数据会丢失', true);
      } else {
        showToast('本地存储写入异常，刷新后改动可能无法保留', true);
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
    if (safeExport.settings) {
      safeExport.settings.customBg = '';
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
    showToast('已导出备份（已脱敏密钥与 AI Key，不含背景图）');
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


/* ========== 智能 AI 助手引擎（本地结构化卡片 + 自然语言录入 + 可选云端 LLM） ========== */
function getSopDocs() {
  if (!Array.isArray(state.sopDocs)) {
    state.sopDocs = JSON.parse(JSON.stringify(DEFAULT_STATE.sopDocs || []));
  }
  return state.sopDocs;
}
