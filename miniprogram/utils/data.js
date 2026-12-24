const STORAGE_KEY = 'milktea_manager_v1';
const APP_VERSION = '3.16';

const DEFAULT_RECIPE_CATEGORIES = ['奶茶系列', '鲜奶系列', '果茶系列', '纯茶奶盖', '季节限定'];
const DEFAULT_INVENTORY_CATEGORIES = ['乳制品', '茶叶', '小料', '果酱', '包材', '糖浆'];
const DEFAULT_SOP_CATEGORIES = ['配方工艺', '开店备料', '清洁消毒', '新人培训', '新品上新', '效期规范'];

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
  const target = new Date(`${dateStr.trim()}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function createId(prefix = 'id') {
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
        }
      ]
    }
  ],
  inventory: [
    { id: 'i1', name: '冷藏鲜牛奶', category: '乳制品', qty: 4, unit: '盒', minQty: 6 },
    { id: 'i2', name: '阿萨姆红茶叶', category: '茶叶', qty: 8, unit: '包', minQty: 3 },
    { id: 'i3', name: '黑糖珍珠', category: '小料', qty: 2, unit: '袋', minQty: 4 },
    { id: 'i4', name: '芒果果酱', category: '果酱', qty: 5, unit: '罐', minQty: 2 },
    { id: 'i5', name: '500ml 出品杯', category: '包材', qty: 120, unit: '个', minQty: 150 }
  ],
  batches: [
    { id: 'b1', name: '已开封鲜牛奶（吧台）', storage: '冷藏', expiryDate: offsetDate(1), note: '今日需优先使用' },
    { id: 'b2', name: '现煮黑糖珍珠（A锅）', storage: '常温保温', expiryDate: offsetDate(0), note: '建议4小时内售完' },
    { id: 'b3', name: '开封海盐奶盖', storage: '冷藏', expiryDate: offsetDate(-1), note: '请立即报废处理' }
  ],
  sopDocs: [
    {
      id: 'sop1',
      title: '开店泡茶与茶汤备料 SOP',
      category: '开店备料',
      summary: '红茶、茉莉绿茶与四季春标准茶水比及保温时长',
      content: '1. 阿萨姆红茶：茶水比 1:30，95℃ 热水焖泡 12 分钟，过滤后加冰降温，保温不超过 4 小时。\n2. 茉莉绿茶：茶水比 1:35，80℃ 热水焖泡 7 分钟，切勿挤压茶包，保存不超过 4 小时。',
      updatedAt: offsetDate(0)
    },
    {
      id: 'sop2',
      title: '原料效期粘贴与临期处理规范',
      category: '效期规范',
      summary: '开封即贴标、先进先出（FIFO）与临期报废标准',
      content: '1. 所有开封原料与现制半成品须在 30 秒内粘贴效期贴。\n2. 补货严格执行先进先出，新货放后排、临期放前排。\n3. 已过期原料严禁出品，立即移至报废区。',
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
    themeMode: 'dark',
    customBg: '',
    recipeCategories: [...DEFAULT_RECIPE_CATEGORIES],
    inventoryCategories: [...DEFAULT_INVENTORY_CATEGORIES],
    printer: {
      enabled: false,
      apiUrl: 'https://api.de.feieyun.com:443/Api/Open/',
      user: '',
      ukey: '',
      sn: '',
      copies: 1
    }
  }
};

module.exports = {
  STORAGE_KEY,
  APP_VERSION,
  DEFAULT_RECIPE_CATEGORIES,
  DEFAULT_INVENTORY_CATEGORIES,
  DEFAULT_SOP_CATEGORIES,
  DEFAULT_STATE,
  offsetDate,
  getDaysLeft,
  createId
};
