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

const STORAGE_KEY = 'milktea_manager_v1';

const BG_STORAGE_KEY = 'milktea_manager_bg_v1';

const APP_VERSION = '3.16';

const APP_BUILD_DATE = '2026-12-24';

const DEFAULT_RECIPE_CATEGORIES = ['奶茶系列', '鲜奶系列', '果茶系列', '纯茶奶盖', '季节限定'];

const DEFAULT_INVENTORY_CATEGORIES = ['乳制品', '茶叶', '小料', '果酱', '包材', '糖浆'];

const DEFAULT_SOP_CATEGORIES = ['配方工艺', '开店备料', '清洁消毒', '新人培训', '新品上新', '效期规范'];

const CUP_SIZE_PRESETS = ['中杯', '大杯', '霸王杯'];

function offsetDate(days) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDaysLeft(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr.trim() + 'T00:00:00');
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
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
  sopDocs: [
    {
      id: 'sop1',
      title: '开店泡茶与茶汤备料 SOP',
      category: '开店备料',
      summary: '红茶、茉莉绿茶与四季春标准茶水比及保温时长',
      content: '1. 阿萨姆红茶：茶水比 1:30，95℃ 热水焖泡 12 分钟，过滤后加冰降温至室温，保温不超过 4 小时。\n2. 茉莉绿茶：茶水比 1:35，80℃ 热水焖泡 7 分钟，切勿挤压茶包以免发涩，冷藏/常温保存不超过 4 小时。\n3. 四季春茶汤：茶水比 1:32，85℃ 热水焖泡 8 分钟，滤出后贴好开封与到期效期贴。',
      updatedAt: offsetDate(0)
    },
    {
      id: 'sop2',
      title: '黑糖珍珠熬煮与保温规范',
      category: '配方工艺',
      summary: '水沸下锅、焖煮时间与黑糖拌匀标准',
      content: '1. 水与珍珠比例 6:1，水完全沸腾后分散倒入珍珠，中火搅拌防粘底。\n2. 再次沸腾后转小火加盖煮 25 分钟，每 5 分钟轻搅一次。\n3. 关火焖 25 分钟，捞出过凉直饮水至表面清爽。\n4. 加入黑糖浆与少量温水拌匀，贴效期贴，常温保温最多 4 小时。',
      updatedAt: offsetDate(0)
    },
    {
      id: 'sop3',
      title: '打烊吧台清洁与消毒清单',
      category: '清洁消毒',
      summary: '茶桶、雪克杯、果糖机与操作台闭店标准',
      content: '1. 剩余茶汤与过期小料全部清空报废，并拍照记录。\n2. 茶桶、量杯、雪克杯用食品级洗洁精刷洗后热水烫洗，倒扣晾干。\n3. 果糖机出料口用热毛巾擦拭干净，避免糖渍结晶吸引飞虫。\n4. 冰铲、封口机压盘消毒后归位，检查冷藏/冷冻柜温度（冷藏 2–6℃，冷冻 -18℃ 以下）。',
      updatedAt: offsetDate(0)
    },
    {
      id: 'sop4',
      title: '新员工首日上岗速成指南',
      category: '新人培训',
      summary: '动线熟悉、量杯克重校准与出杯口诀',
      content: '1. 熟悉吧台四大区域：煮茶备料区、冷藏奶制品区、雪克出品区、封口打包区。\n2. 先背 4 款主打配方：黑糖珍珠鲜奶、杨枝甘露、芋泥波波奶茶、四季春奶盖（可在「配方」页点击右上角收藏星标快速复习）。\n3. 牢记先冰后液、轻拿轻放、出杯前核对杯型（中杯 / 大杯 / 霸王杯）与甜度冰量标签。',
      updatedAt: offsetDate(0)
    },
    {
      id: 'sop5',
      title: '原料效期粘贴与临期处理规范',
      category: '效期规范',
      summary: '开封即贴标、先进先出（FIFO）与飞鹅贴纸要求',
      content: '1. 所有开封原料与现制半成品必须在 30 秒内粘贴效期贴（可在「效期」页点击「打印」直接通过飞鹅打印机出标）。\n2. 补货严格执行「先进先出」，新货放后排、临期放前排。\n3. 已过期原料严禁出品，立即移至报废区并在「效期」页点击「已消耗/废弃」核销。',
      updatedAt: offsetDate(0)
    },
    {
      id: 'sop6',
      title: '季节新品上新检查表',
      category: '新品上新',
      summary: '试饮定版、配方录入、物料盘点与全员交底',
      content: '1. 确认新品中杯 / 大杯 / 霸王杯配比定稿，在「配方」页完成录入。\n2. 在「仓库」页核对新增果酱、小料与包材库存及缺货警戒值。\n3. 在「效期」页补充新品专属开封保存天数说明，确保早晚班一致。',
      updatedAt: offsetDate(0)
    }
  ],
  account: {
    loggedIn: true,
    storeName: '南岸奶茶铺（示范店）',
    userName: '小茶',
    role: '店长',
    phone: '138****6620',
    avatar: ''
  },
  settings: {
    expiryWarningDays: 2,
    ambientAnim: true,
    themeMode: 'auto',
    customBg: '',
    recipeCategories: ['奶茶系列', '鲜奶系列', '果茶系列', '纯茶奶盖', '季节限定'],
    inventoryCategories: ['乳制品', '茶叶', '小料', '果酱', '包材', '糖浆'],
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
    }
  }
};

const FILTER_OPTIONS = {
  recipes: ['全部', '仅看收藏', '奶茶系列', '鲜奶系列', '果茶系列', '纯茶奶盖', '季节限定'],
  inventory: ['全部', '仅看缺货', '乳制品', '茶叶', '小料', '果酱', '包材', '糖浆'],
  expiry: ['全部', '已过期', '临期', '正常'],
  kb: ['全部', ...DEFAULT_SOP_CATEGORIES]
};
