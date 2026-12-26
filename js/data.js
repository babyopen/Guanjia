/**
 * data.js — 数据结构、初始示例数据与日期工具
 * --------------------------------------------------
 * 字段命名严格对齐 iOS (Models.swift) 与 Android (ShopModels.kt)：
 *   recipes:   Recipe[]  （支持可选 variants: CupVariant[] 及 favorite 收藏状态）
 *   inventory: InventoryItem[]
 *   batches:   ExpiryBatch[]
 *   sopDocs:   SopDoc[]  （门店 SOP 知识库文档）
 *   account:   AccountInfo
 *   settings:  AppSettings
 */

const STORAGE_KEY = 'teaspace_manager_v1';

// 旧版存储键（茶铺管家时期），仅用于一次性数据迁移，迁移后不再写入
const LEGACY_STORAGE_KEYS = ['milktea_manager_v1'];

const BG_STORAGE_KEY = 'teaspace_manager_bg_v1';

const LEGACY_BG_STORAGE_KEYS = ['milktea_manager_bg_v1'];

const APP_VERSION = '3.22';

const APP_BUILD_DATE = '2026-12-26';

const DEFAULT_RECIPE_CATEGORIES = ['奶茶系列', '鲜奶系列', '果茶系列', '纯茶奶盖', '季节限定'];

const DEFAULT_INVENTORY_CATEGORIES = ['乳制品', '茶叶', '小料', '果酱', '包材', '糖浆'];

// DEFAULT_SOP_CATEGORIES 与 DEFAULT_BEILIAO_DOCS 已拆分至 js/beiliao-data.js

const CUP_SIZE_PRESETS = ['中杯', '大杯', '霸王杯'];

const DEFAULT_INGREDIENT_SNIPPETS = ['冰沙版：', '去冰版：', '常温版：', '热饮版：'];

const DEFAULT_STEP_SNIPPETS = ['冰饮：', '去冰：', '常温：', '热饮：', '注：'];

function offsetDate(days) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateTime(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function getDaysLeft(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const datePart = dateStr.trim().slice(0, 10);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(datePart + 'T00:00:00');
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function parseExpiryTarget(batch) {
  if (!batch) return null;
  const raw = String(batch.expiryDate || '').trim();
  if (!raw) return null;
  const datePart = raw.slice(0, 10);
  if (batch.expiryMode === 'closing') {
    const dt = new Date(datePart + 'T23:59:59');
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const timeMatch = raw.match(/^\d{4}-\d{2}-\d{2}[ T](\d{2}:\d{2})(?::(\d{2}))?$/);
  if (timeMatch) {
    const sec = timeMatch[2] || '00';
    const dt = new Date(`${datePart}T${timeMatch[1]}:${sec}`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(datePart + 'T23:59:59');
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function computeExpiryFromShelfLife(mode, value, unit) {
  const safeMode = mode === 'closing' ? 'closing' : 'duration';
  if (safeMode === 'closing') {
    const todayStr = offsetDate(0);
    return {
      expiryMode: 'closing',
      shelfLifeValue: null,
      shelfLifeUnit: null,
      expiryDate: todayStr,
      display: `当天打烊（${todayStr}）`
    };
  }
  const safeUnit = unit === 'minute' || unit === 'hour' || unit === 'day' ? unit : 'hour';
  const safeVal = Math.max(1, Math.round(Number(value) || 1));
  const now = new Date();
  if (safeUnit === 'minute') {
    now.setMinutes(now.getMinutes() + safeVal);
    const dtStr = formatDateTime(now);
    return {
      expiryMode: 'duration',
      shelfLifeValue: safeVal,
      shelfLifeUnit: 'minute',
      expiryDate: dtStr,
      display: dtStr
    };
  }
  if (safeUnit === 'hour') {
    now.setHours(now.getHours() + safeVal);
    const dtStr = formatDateTime(now);
    return {
      expiryMode: 'duration',
      shelfLifeValue: safeVal,
      shelfLifeUnit: 'hour',
      expiryDate: dtStr,
      display: dtStr
    };
  }
  now.setDate(now.getDate() + safeVal);
  const dtStr = formatDateTime(now);
  return {
    expiryMode: 'duration',
    shelfLifeValue: safeVal,
    shelfLifeUnit: 'day',
    expiryDate: dtStr,
    display: dtStr
  };
}

function formatWarnThreshold(minutesInput) {
  const mins = Math.max(1, Math.round(Number(minutesInput) || 60));
  if (mins < 60) return `${mins} 分钟`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} 小时 ${rem} 分钟` : `${hrs} 小时`;
}

function getExpiryInfo(batch, warnMinutesInput) {
  const warnMinutes = Number.isFinite(Number(warnMinutesInput)) && Number(warnMinutesInput) >= 1 ? Math.round(Number(warnMinutesInput)) : 60;
  const warnMs = warnMinutes * 60000;
  const raw = String((batch && batch.expiryDate) || '').trim();
  const isClosing = Boolean(batch && batch.expiryMode === 'closing');
  const hasTime = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(raw);
  const target = parseExpiryTarget(batch);
  if (!target) {
    return {
      msLeft: null,
      daysLeft: null,
      status: 'invalid',
      badgeText: '日期异常',
      badgeCls: 'status-muted',
      displayExpiry: raw || '未设置',
      labelExpiry: raw || '未设置'
    };
  }
  const now = new Date();
  const msLeft = target.getTime() - now.getTime();
  const daysLeft = getDaysLeft(raw);
  const datePart = raw.slice(0, 10);
  const displayExpiry = isClosing ? `当天打烊（${datePart}）` : raw;
  const labelExpiry = isClosing ? `当天打烊(${datePart})` : raw;

  if (msLeft < 0) {
    const absMin = Math.max(1, Math.floor(Math.abs(msLeft) / 60000));
    let badgeText = `已过期 ${Math.max(1, Math.abs(daysLeft || 0))} 天`;
    if (hasTime && absMin < 60) {
      badgeText = `已过期 ${absMin} 分钟`;
    } else if (hasTime && absMin < 1440) {
      badgeText = `已过期 ${Math.floor(absMin / 60)} 小时`;
    } else if (daysLeft === 0) {
      badgeText = isClosing ? '已打烊过期' : '已过期';
    }
    return { msLeft, daysLeft, status: 'expired', badgeText, badgeCls: 'status-danger', displayExpiry, labelExpiry };
  }

  const minsLeft = Math.max(1, Math.ceil(msLeft / 60000));
  const isSoon = msLeft <= warnMs;
  const badgeCls = isSoon ? 'status-warning' : 'status-ok';

  if (isClosing && daysLeft === 0) {
    const badgeText = isSoon && minsLeft < 60
      ? `打烊剩 ${minsLeft} 分钟`
      : '当天打烊';
    return { msLeft, daysLeft, status: isSoon ? 'soon' : 'ok', badgeText, badgeCls, displayExpiry, labelExpiry };
  }

  if (hasTime) {
    if (minsLeft < 60) {
      return { msLeft, daysLeft, status: isSoon ? 'soon' : 'ok', badgeText: `剩 ${minsLeft} 分钟`, badgeCls, displayExpiry, labelExpiry };
    }
    if (minsLeft < 1440) {
      const hrs = Math.floor(minsLeft / 60);
      const remMins = minsLeft % 60;
      const badgeText = remMins > 0 ? `剩 ${hrs} 小时 ${remMins} 分` : `剩 ${hrs} 小时`;
      return { msLeft, daysLeft, status: isSoon ? 'soon' : 'ok', badgeText, badgeCls, displayExpiry, labelExpiry };
    }
  }

  if (daysLeft !== null && daysLeft === 0) {
    return { msLeft, daysLeft, status: isSoon ? 'soon' : 'ok', badgeText: '今天到期', badgeCls, displayExpiry, labelExpiry };
  }
  return { msLeft, daysLeft, status: isSoon ? 'soon' : 'ok', badgeText: `剩 ${daysLeft} 天`, badgeCls, displayExpiry, labelExpiry };
}

function createId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const DEFAULT_STATE = {
  recipes: [
    {
      id: 'r1',
      name: '黑糖珍珠鲜奶',
      category: '鲜奶系列',
      size: '中杯',
      favorite: true,
      ingredients: '黑糖珍珠 60g\n黑糖浆 25g\n冰块 180g\n冷藏鲜牛奶 220ml',
      steps: '1. 杯壁挂黑糖浆装饰。\n2. 倒入温热黑糖珍珠。\n3. 加冰块至八分满，缓缓倒入鲜奶。',
      variants: [
        {
          size: '中杯',
          ingredients: '黑糖珍珠 60g\n黑糖浆 25g\n冰块 180g\n冷藏鲜牛奶 220ml',
          steps: '1. 杯壁挂黑糖浆装饰。\n2. 倒入温热黑糖珍珠。\n3. 加冰块至八分满，缓缓倒入鲜奶。'
        },
        {
          size: '大杯',
          ingredients: '黑糖珍珠 80g\n黑糖浆 35g\n冰块 240g\n冷藏鲜牛奶 300ml',
          steps: '1. 大杯杯壁挂黑糖浆装饰。\n2. 倒入温热黑糖珍珠。\n3. 加冰块至八分满，缓缓倒入鲜奶。'
        },
        {
          size: '霸王杯',
          ingredients: '黑糖珍珠 110g\n黑糖浆 45g\n冰块 320g\n冷藏鲜牛奶 420ml',
          steps: '1. 霸王杯杯壁挂厚黑糖浆。\n2. 倒入温热黑糖珍珠。\n3. 加冰块至八分满，缓缓倒入鲜奶至满杯。'
        }
      ]
    },
    {
      id: 'r2',
      name: '杨枝甘露',
      category: '果茶系列',
      size: '大杯',
      favorite: false,
      ingredients: '芒果泥 80g\n西柚粒 35g\n西米 50g\n椰浆 60ml\n茉莉绿茶汤 120ml\n冰块 200g',
      steps: '1. 杯底放入西米与西柚粒。\n2. 芒果泥、椰浆、茶汤与冰块雪克均匀。\n3. 倒入杯中，顶部点缀少量西柚粒。',
      variants: [
        {
          size: '中杯',
          ingredients: '芒果泥 60g\n西柚粒 25g\n西米 40g\n椰浆 45ml\n茉莉绿茶汤 90ml\n冰块 150g',
          steps: '1. 杯底放入西米与西柚粒。\n2. 芒果泥、椰浆、茶汤与冰块雪克均匀。\n3. 倒入中杯，顶部点缀少量西柚粒。'
        },
        {
          size: '大杯',
          ingredients: '芒果泥 80g\n西柚粒 35g\n西米 50g\n椰浆 60ml\n茉莉绿茶汤 120ml\n冰块 200g',
          steps: '1. 杯底放入西米与西柚粒。\n2. 芒果泥、椰浆、茶汤与冰块雪克均匀。\n3. 倒入杯中，顶部点缀少量西柚粒。'
        },
        {
          size: '霸王杯',
          ingredients: '芒果泥 115g\n西柚粒 50g\n西米 75g\n椰浆 85ml\n茉莉绿茶汤 170ml\n冰块 280g',
          steps: '1. 霸王杯底铺西米与西柚粒。\n2. 芒果泥、椰浆、茶汤与冰块分两次雪克均匀。\n3. 倒入霸王杯，顶部铺满西柚粒。'
        }
      ]
    },
    {
      id: 'r3',
      name: '芋泥波波奶茶',
      category: '奶茶系列',
      size: '中杯',
      favorite: false,
      ingredients: '绵密芋泥 70g\n原味波波 40g\n阿萨姆红茶汤 150ml\n植脂末/厚乳 50ml\n糖浆 15g',
      steps: '1. 杯底铺芋泥并略微压平挂壁。\n2. 加入波波。\n3. 红茶汤、厚乳与糖浆摇匀倒入。',
      variants: [
        {
          size: '中杯',
          ingredients: '绵密芋泥 70g\n原味波波 40g\n阿萨姆红茶汤 150ml\n植脂末/厚乳 50ml\n糖浆 15g',
          steps: '1. 杯底铺芋泥并略微压平挂壁。\n2. 加入波波。\n3. 红茶汤、厚乳与糖浆摇匀倒入。'
        },
        {
          size: '大杯',
          ingredients: '绵密芋泥 95g\n原味波波 55g\n阿萨姆红茶汤 210ml\n植脂末/厚乳 70ml\n糖浆 22g',
          steps: '1. 大杯杯底铺芋泥并略微压平挂壁。\n2. 加入波波。\n3. 红茶汤、厚乳与糖浆摇匀倒入。'
        }
      ]
    },
    {
      id: 'r4',
      name: '四季春奶盖',
      category: '纯茶奶盖',
      size: '中杯',
      favorite: false,
      ingredients: '四季春茶汤 280ml\n糖浆 20g\n冰块 150g\n海盐奶盖 70ml',
      steps: '1. 四季春茶汤加糖浆与冰块雪克。\n2. 倒入出品杯至八分满。\n3. 顶层缓慢盖上厚海盐奶盖。',
      variants: [
        {
          size: '中杯',
          ingredients: '四季春茶汤 280ml\n糖浆 20g\n冰块 150g\n海盐奶盖 70ml',
          steps: '1. 四季春茶汤加糖浆与冰块雪克。\n2. 倒入出品杯至八分满。\n3. 顶层缓慢盖上厚海盐奶盖。'
        },
        {
          size: '大杯',
          ingredients: '四季春茶汤 360ml\n糖浆 28g\n冰块 210g\n海盐奶盖 95ml',
          steps: '1. 四季春茶汤加糖浆与冰块雪克。\n2. 倒入大杯至八分满。\n3. 顶层缓慢盖上厚海盐奶盖。'
        }
      ]
    }
  ],
  inventory: [
    { id: 'i1', name: '冷藏鲜牛奶', category: '乳制品', qty: 4, unit: '盒', minQty: 6 },
    { id: 'i2', name: '阿萨姆红茶叶', category: '茶叶', qty: 8, unit: '包', minQty: 3 },
    { id: 'i3', name: '黑糖珍珠', category: '小料', qty: 2, unit: '袋', minQty: 4 },
    { id: 'i4', name: '芒果果酱', category: '果酱', qty: 5, unit: '罐', minQty: 2 },
    { id: 'i5', name: '500ml 出品杯', category: '包材', qty: 120, unit: '个', minQty: 150 },
    { id: 'i6', name: '厚芋泥酱', category: '小料', qty: 3, unit: '盒', minQty: 2 }
  ],
  batches: [
    { id: 'b1', name: '已开封鲜牛奶（吧台）', storage: '冷藏', expiryDate: offsetDate(1), note: '今日需优先使用' },
    { id: 'b2', name: '现煮黑糖珍珠（A锅）', storage: '常温保温', expiryDate: offsetDate(0), note: '建议4小时内售完' },
    { id: 'b3', name: '开封海盐奶盖', storage: '冷藏', expiryDate: offsetDate(-1), note: '请立即报废处理' },
    { id: 'b4', name: '四季春冷萃茶汤', storage: '冷藏', expiryDate: offsetDate(2), note: '贴标日期需核对' },
    { id: 'b5', name: '芒果果酱（未开封）', storage: '常温', expiryDate: offsetDate(45), note: '仓库2号货架' }
  ],
  sopDocs: JSON.parse(JSON.stringify(DEFAULT_BEILIAO_DOCS)),
  account: {
    loggedIn: true,
    storeName: '南岸奶茶铺（示范店）',
    userName: '小茶',
    role: '店长',
    phone: '138****6620',
    avatar: ''
  },
  settings: {
    expiryWarningMinutes: 60,
    expiryWarningDays: 2,
    ambientAnim: true,
    themeMode: 'auto',
    accentColor: '',
    customBg: '',
    recipeCategories: ['奶茶系列', '鲜奶系列', '果茶系列', '纯茶奶盖', '季节限定'],
    inventoryCategories: ['乳制品', '茶叶', '小料', '果酱', '包材', '糖浆'],
    prepCategories: [...DEFAULT_SOP_CATEGORIES],
    ingredientSnippets: [...DEFAULT_INGREDIENT_SNIPPETS],
    stepSnippets: [...DEFAULT_STEP_SNIPPETS],
    printer: {
      enabled: false,
      apiUrl: 'https://api.de.feieyun.com:443/Api/Open/',
      user: '',
      ukey: '',
      sn: '',
      paperWidth: 40,
      paperHeight: 30,
      direction: 1,
      copies: 1
    },
    ai: {
      enabled: false,
      replyMode: 'auto',
      provider: 'gemini',
      apiUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
      apiKey: '',
      model: 'gemini-2.5-flash'
    }
  }
};

const FILTER_OPTIONS = {
  recipes: ['全部', '仅看收藏', '奶茶系列', '鲜奶系列', '果茶系列', '纯茶奶盖', '季节限定'],
  inventory: ['全部', '仅看缺货', '乳制品', '茶叶', '小料', '果酱', '包材', '糖浆'],
  expiry: ['全部', '已过期', '临期', '正常'],
  kb: ['全部', ...DEFAULT_SOP_CATEGORIES]
};
