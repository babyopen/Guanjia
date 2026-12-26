import Foundation

// MARK: - 配方与规格

struct CupVariant: Identifiable, Codable, Equatable, Hashable {
    var id: String { size }
    var size: String
    var ingredients: String
    var steps: String
}

struct RecipeRevision: Identifiable, Codable, Equatable {
    var id: String
    var version: Int
    var savedAt: String
    var note: String
    var source: String?
    var name: String
    var category: String
    var size: String
    var ingredients: String
    var steps: String
    var variants: [CupVariant]

    init(
        id: String = "rv_\(UUID().uuidString.prefix(8))",
        version: Int,
        savedAt: String = DateHelper.formatDateTime(Date()),
        note: String = "",
        source: String? = "manual",
        name: String,
        category: String,
        size: String,
        ingredients: String,
        steps: String,
        variants: [CupVariant]
    ) {
        self.id = id
        self.version = version
        self.savedAt = savedAt
        self.note = note
        self.source = source
        self.name = name
        self.category = category
        self.size = size
        self.ingredients = ingredients
        self.steps = steps
        self.variants = variants
    }
}

struct Recipe: Identifiable, Codable, Equatable {
    var id: String
    var name: String
    var category: String
    var size: String
    var favorite: Bool
    var ingredients: String
    var steps: String
    var variants: [CupVariant]
    var version: Int?
    var revisions: [RecipeRevision]?

    init(
        id: String = "r_\(UUID().uuidString.prefix(8))",
        name: String,
        category: String,
        size: String = "中杯",
        favorite: Bool = false,
        ingredients: String = "",
        steps: String = "",
        variants: [CupVariant] = [],
        version: Int? = nil,
        revisions: [RecipeRevision]? = nil
    ) {
        self.id = id
        self.name = name
        self.category = category
        self.size = size
        self.favorite = favorite
        self.ingredients = ingredients
        self.steps = steps
        self.variants = variants
        self.version = version
        self.revisions = revisions
    }

    var currentVersion: Int {
        max(1, version ?? 1)
    }

    enum CodingKeys: String, CodingKey {
        case id, name, category, size, favorite, ingredients, steps, variants, version, revisions
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(String.self, forKey: .id) ?? "r_\(UUID().uuidString.prefix(8))"
        name = try c.decodeIfPresent(String.self, forKey: .name) ?? ""
        category = try c.decodeIfPresent(String.self, forKey: .category) ?? "奶茶系列"
        size = try c.decodeIfPresent(String.self, forKey: .size) ?? "中杯"
        favorite = try c.decodeIfPresent(Bool.self, forKey: .favorite) ?? false
        ingredients = try c.decodeIfPresent(String.self, forKey: .ingredients) ?? ""
        steps = try c.decodeIfPresent(String.self, forKey: .steps) ?? ""
        variants = try c.decodeIfPresent([CupVariant].self, forKey: .variants) ?? []
        version = try c.decodeIfPresent(Int.self, forKey: .version)
        revisions = try c.decodeIfPresent([RecipeRevision].self, forKey: .revisions)
    }
}

// MARK: - 仓库库存（支持小数）

struct InventoryItem: Identifiable, Codable, Equatable {
    var id: String
    var name: String
    var category: String
    var qty: Double
    var unit: String
    var minQty: Double

    init(
        id: String = "i_\(UUID().uuidString.prefix(8))",
        name: String,
        category: String,
        qty: Double,
        unit: String,
        minQty: Double
    ) {
        self.id = id
        self.name = name
        self.category = category
        self.qty = qty
        self.unit = unit
        self.minQty = minQty
    }

    var isLowStock: Bool { qty <= minQty }

    var formattedQty: String {
        Self.formatNumber(qty)
    }

    var formattedMinQty: String {
        Self.formatNumber(minQty)
    }

    static func formatNumber(_ value: Double) -> String {
        let rounded = (value * 100).rounded() / 100
        if rounded.truncatingRemainder(dividingBy: 1) == 0 {
            return String(Int(rounded))
        }
        return String(format: "%g", rounded)
    }

    enum CodingKeys: String, CodingKey {
        case id, name, category, qty, unit, minQty
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(String.self, forKey: .id) ?? "i_\(UUID().uuidString.prefix(8))"
        name = try c.decodeIfPresent(String.self, forKey: .name) ?? ""
        category = try c.decodeIfPresent(String.self, forKey: .category) ?? "小料"
        qty = try c.decodeIfPresent(Double.self, forKey: .qty) ?? 0
        unit = try c.decodeIfPresent(String.self, forKey: .unit) ?? "个"
        minQty = try c.decodeIfPresent(Double.self, forKey: .minQty) ?? 0
    }
}

// MARK: - 效期批次（支持时长与当天打烊）

enum ExpiryMode: String, Codable, CaseIterable, Identifiable {
    case duration
    case closing

    var id: String { rawValue }
}

enum ShelfLifeUnit: String, Codable, CaseIterable, Identifiable {
    case minute
    case hour
    case day

    var id: String { rawValue }

    var label: String {
        switch self {
        case .minute: return "分钟"
        case .hour: return "小时"
        case .day: return "天"
        }
    }
}

struct ExpiryBatch: Identifiable, Codable, Equatable {
    var id: String
    var name: String
    var storage: String
    var expiryDate: String
    var expiryMode: String?
    var shelfLifeValue: Int?
    var shelfLifeUnit: String?
    var note: String

    init(
        id: String = "b_\(UUID().uuidString.prefix(8))",
        name: String,
        storage: String = "冷藏",
        expiryDate: String,
        expiryMode: String? = "duration",
        shelfLifeValue: Int? = nil,
        shelfLifeUnit: String? = nil,
        note: String = ""
    ) {
        self.id = id
        self.name = name
        self.storage = storage
        self.expiryDate = expiryDate
        self.expiryMode = expiryMode
        self.shelfLifeValue = shelfLifeValue
        self.shelfLifeUnit = shelfLifeUnit
        self.note = note
    }

    enum CodingKeys: String, CodingKey {
        case id, name, storage, expiryDate, expiryMode, shelfLifeValue, shelfLifeUnit, note
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(String.self, forKey: .id) ?? "b_\(UUID().uuidString.prefix(8))"
        name = try c.decodeIfPresent(String.self, forKey: .name) ?? ""
        storage = try c.decodeIfPresent(String.self, forKey: .storage) ?? "冷藏"
        expiryDate = try c.decodeIfPresent(String.self, forKey: .expiryDate) ?? ""
        expiryMode = try c.decodeIfPresent(String.self, forKey: .expiryMode)
        shelfLifeValue = try c.decodeIfPresent(Int.self, forKey: .shelfLifeValue)
        shelfLifeUnit = try c.decodeIfPresent(String.self, forKey: .shelfLifeUnit)
        note = try c.decodeIfPresent(String.self, forKey: .note) ?? ""
    }
}

enum ExpiryStatus: String {
    case expired
    case soon
    case ok
    case invalid
}

struct ExpiryInfo {
    let msLeft: TimeInterval?
    let daysLeft: Int?
    let status: ExpiryStatus
    let badgeText: String
    let displayExpiry: String
    let labelExpiry: String
}

// MARK: - 备料 / SOP

struct PrepVariant: Identifiable, Codable, Equatable, Hashable {
    var id: String { size }
    var size: String
    var ingredients: String
    var yieldInfo: String

    init(size: String, ingredients: String = "", yieldInfo: String = "") {
        self.size = size
        self.ingredients = ingredients
        self.yieldInfo = yieldInfo
    }
}

struct SopRevision: Identifiable, Codable, Equatable {
    var id: String
    var version: Int
    var savedAt: String
    var note: String
    var source: String?
    var title: String
    var category: String
    var storage: String
    var shelfLife: String
    var vessel: String
    var utensils: String
    var summary: String
    var content: String
    var tips: String
    var yieldInfo: String
    var variants: [PrepVariant]

    init(
        id: String = "sv_\(UUID().uuidString.prefix(8))",
        version: Int,
        savedAt: String = DateHelper.formatDateTime(Date()),
        note: String = "",
        source: String? = "manual",
        title: String,
        category: String,
        storage: String,
        shelfLife: String,
        vessel: String,
        utensils: String,
        summary: String,
        content: String,
        tips: String,
        yieldInfo: String,
        variants: [PrepVariant]
    ) {
        self.id = id
        self.version = version
        self.savedAt = savedAt
        self.note = note
        self.source = source
        self.title = title
        self.category = category
        self.storage = storage
        self.shelfLife = shelfLife
        self.vessel = vessel
        self.utensils = utensils
        self.summary = summary
        self.content = content
        self.tips = tips
        self.yieldInfo = yieldInfo
        self.variants = variants
    }
}

struct SopDoc: Identifiable, Codable, Equatable {
    var id: String
    var title: String
    var category: String
    var storage: String
    var shelfLife: String
    var vessel: String
    var utensils: String
    var summary: String
    var content: String
    var tips: String
    var yieldInfo: String
    var variants: [PrepVariant]
    var updatedAt: String
    var version: Int?
    var revisions: [SopRevision]?

    init(
        id: String = "bl_\(UUID().uuidString.prefix(8))",
        title: String,
        category: String,
        storage: String = "",
        shelfLife: String = "",
        vessel: String = "",
        utensils: String = "",
        summary: String = "",
        content: String = "",
        tips: String = "",
        yieldInfo: String = "",
        variants: [PrepVariant] = [],
        updatedAt: String = DateHelper.offsetDate(0),
        version: Int? = nil,
        revisions: [SopRevision]? = nil
    ) {
        self.id = id
        self.title = title
        self.category = category
        self.storage = storage
        self.shelfLife = shelfLife
        self.vessel = vessel
        self.utensils = utensils
        self.summary = summary
        self.content = content
        self.tips = tips
        self.yieldInfo = yieldInfo
        self.variants = variants
        self.updatedAt = updatedAt
        self.version = version
        self.revisions = revisions
    }

    var currentVersion: Int {
        max(1, version ?? 1)
    }

    enum CodingKeys: String, CodingKey {
        case id, title, category, storage, shelfLife, vessel, utensils
        case summary, content, tips, yieldInfo, variants, updatedAt, version, revisions
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decodeIfPresent(String.self, forKey: .id) ?? "bl_\(UUID().uuidString.prefix(8))"
        title = try c.decodeIfPresent(String.self, forKey: .title) ?? ""
        category = try c.decodeIfPresent(String.self, forKey: .category) ?? ShopState.defaultPrepCategories[0]
        storage = try c.decodeIfPresent(String.self, forKey: .storage) ?? ""
        shelfLife = try c.decodeIfPresent(String.self, forKey: .shelfLife) ?? ""
        vessel = try c.decodeIfPresent(String.self, forKey: .vessel) ?? ""
        utensils = try c.decodeIfPresent(String.self, forKey: .utensils) ?? ""
        summary = try c.decodeIfPresent(String.self, forKey: .summary) ?? ""
        content = try c.decodeIfPresent(String.self, forKey: .content) ?? ""
        tips = try c.decodeIfPresent(String.self, forKey: .tips) ?? ""
        yieldInfo = try c.decodeIfPresent(String.self, forKey: .yieldInfo) ?? ""
        variants = try c.decodeIfPresent([PrepVariant].self, forKey: .variants) ?? []
        updatedAt = try c.decodeIfPresent(String.self, forKey: .updatedAt) ?? DateHelper.offsetDate(0)
        version = try c.decodeIfPresent(Int.self, forKey: .version)
        revisions = try c.decodeIfPresent([SopRevision].self, forKey: .revisions)
    }
}

// MARK: - 账号与设置

struct AccountInfo: Codable, Equatable {
    var loggedIn: Bool
    var storeName: String
    var userName: String
    var role: String
    var phone: String
    var avatar: String

    init(
        loggedIn: Bool = true,
        storeName: String = "南岸奶茶铺（示范店）",
        userName: String = "小茶",
        role: String = "店长",
        phone: String = "138****6620",
        avatar: String = ""
    ) {
        self.loggedIn = loggedIn
        self.storeName = storeName
        self.userName = userName
        self.role = role
        self.phone = phone
        self.avatar = avatar
    }
}

struct PrinterSettings: Codable, Equatable {
    var enabled: Bool
    var apiUrl: String
    var user: String
    var ukey: String
    var sn: String
    var paperWidth: Int
    var paperHeight: Int
    var direction: Int
    var copies: Int

    init(
        enabled: Bool = false,
        apiUrl: String = "https://api.de.feieyun.com:443/Api/Open/",
        user: String = "",
        ukey: String = "",
        sn: String = "",
        paperWidth: Int = 40,
        paperHeight: Int = 30,
        direction: Int = 1,
        copies: Int = 1
    ) {
        self.enabled = enabled
        self.apiUrl = apiUrl
        self.user = user
        self.ukey = ukey
        self.sn = sn
        self.paperWidth = paperWidth
        self.paperHeight = paperHeight
        self.direction = direction
        self.copies = copies
    }

    var isConfigured: Bool {
        !user.trimmingCharacters(in: .whitespaces).isEmpty &&
        !ukey.trimmingCharacters(in: .whitespaces).isEmpty &&
        !sn.trimmingCharacters(in: .whitespaces).isEmpty
    }
}

struct AISettings: Codable, Equatable {
    var enabled: Bool
    var provider: String // "gemini" | "openai"
    var apiUrl: String
    var apiKey: String
    var model: String

    init(
        enabled: Bool = false,
        provider: String = "gemini",
        apiUrl: String = "https://generativelanguage.googleapis.com/v1beta/models",
        apiKey: String = "",
        model: String = "gemini-2.5-flash"
    ) {
        self.enabled = enabled
        self.provider = provider
        self.apiUrl = apiUrl
        self.apiKey = apiKey
        self.model = model
    }

    var isConfigured: Bool {
        enabled && !apiKey.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    enum CodingKeys: String, CodingKey {
        case enabled, provider, apiUrl, apiKey, model
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        enabled = try c.decodeIfPresent(Bool.self, forKey: .enabled) ?? false
        let prov = try c.decodeIfPresent(String.self, forKey: .provider) ?? "gemini"
        provider = prov == "openai" ? "openai" : "gemini"
        let defaultUrl = provider == "openai"
            ? "https://api.openai.com/v1/chat/completions"
            : "https://generativelanguage.googleapis.com/v1beta/models"
        let defaultModel = provider == "openai" ? "gpt-4o-mini" : "gemini-2.5-flash"
        apiUrl = try c.decodeIfPresent(String.self, forKey: .apiUrl) ?? defaultUrl
        apiKey = try c.decodeIfPresent(String.self, forKey: .apiKey) ?? ""
        model = try c.decodeIfPresent(String.self, forKey: .model) ?? defaultModel
    }
}

struct AppSettings: Codable, Equatable {
    var expiryWarningMinutes: Int
    var expiryWarningDays: Int
    var ambientAnim: Bool
    var themeMode: String // "auto" | "light" | "dark"
    var accentColor: String
    var customBg: String
    var recipeCategories: [String]
    var inventoryCategories: [String]
    var prepCategories: [String]
    var ingredientSnippets: [String]
    var stepSnippets: [String]
    var printer: PrinterSettings
    var ai: AISettings

    init(
        expiryWarningMinutes: Int = 60,
        expiryWarningDays: Int = 2,
        ambientAnim: Bool = true,
        themeMode: String = "auto",
        accentColor: String = "",
        customBg: String = "",
        recipeCategories: [String] = ShopState.defaultRecipeCategories,
        inventoryCategories: [String] = ShopState.defaultInventoryCategories,
        prepCategories: [String] = ShopState.defaultPrepCategories,
        ingredientSnippets: [String] = ShopState.defaultIngredientSnippets,
        stepSnippets: [String] = ShopState.defaultStepSnippets,
        printer: PrinterSettings = PrinterSettings(),
        ai: AISettings = AISettings()
    ) {
        self.expiryWarningMinutes = expiryWarningMinutes
        self.expiryWarningDays = expiryWarningDays
        self.ambientAnim = ambientAnim
        self.themeMode = themeMode
        self.accentColor = accentColor
        self.customBg = customBg
        self.recipeCategories = recipeCategories
        self.inventoryCategories = inventoryCategories
        self.prepCategories = prepCategories
        self.ingredientSnippets = ingredientSnippets
        self.stepSnippets = stepSnippets
        self.printer = printer
        self.ai = ai
    }

    enum CodingKeys: String, CodingKey {
        case expiryWarningMinutes, expiryWarningDays, ambientAnim, themeMode, accentColor
        case customBg, recipeCategories, inventoryCategories, prepCategories
        case ingredientSnippets, stepSnippets, printer, ai
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let legacyDays = try c.decodeIfPresent(Int.self, forKey: .expiryWarningDays) ?? 2
        expiryWarningDays = legacyDays
        expiryWarningMinutes = try c.decodeIfPresent(Int.self, forKey: .expiryWarningMinutes) ?? 60
        ambientAnim = try c.decodeIfPresent(Bool.self, forKey: .ambientAnim) ?? true
        themeMode = try c.decodeIfPresent(String.self, forKey: .themeMode) ?? "auto"
        accentColor = try c.decodeIfPresent(String.self, forKey: .accentColor) ?? ""
        customBg = try c.decodeIfPresent(String.self, forKey: .customBg) ?? ""
        recipeCategories = try c.decodeIfPresent([String].self, forKey: .recipeCategories) ?? ShopState.defaultRecipeCategories
        inventoryCategories = try c.decodeIfPresent([String].self, forKey: .inventoryCategories) ?? ShopState.defaultInventoryCategories
        prepCategories = try c.decodeIfPresent([String].self, forKey: .prepCategories) ?? ShopState.defaultPrepCategories
        ingredientSnippets = try c.decodeIfPresent([String].self, forKey: .ingredientSnippets) ?? ShopState.defaultIngredientSnippets
        stepSnippets = try c.decodeIfPresent([String].self, forKey: .stepSnippets) ?? ShopState.defaultStepSnippets
        printer = try c.decodeIfPresent(PrinterSettings.self, forKey: .printer) ?? PrinterSettings()
        ai = try c.decodeIfPresent(AISettings.self, forKey: .ai) ?? AISettings()
    }
}

// MARK: - 门店完整状态

// MARK: - 仓库盘点记录

struct StocktakeDiffItem: Identifiable, Codable, Equatable {
    var id: String { "\(name)|\(unit)" }
    var name: String
    var category: String
    var unit: String
    var bookQty: Double
    var actualQty: Double
    var diffQty: Double

    var formattedDiff: String {
        let sign = diffQty > 0 ? "+" : ""
        return "\(sign)\(InventoryItem.formatNumber(diffQty))"
    }
}

struct StocktakeRecord: Identifiable, Codable, Equatable {
    var id: String
    var savedAt: String
    var scopeLabel: String
    var total: Int
    var counted: Int
    var diffCount: Int
    var gainCount: Int
    var lossCount: Int
    var diffs: [StocktakeDiffItem]

    init(
        id: String = "st_\(UUID().uuidString.prefix(8))",
        savedAt: String = DateHelper.formatDateTime(Date()),
        scopeLabel: String,
        total: Int,
        counted: Int,
        diffCount: Int,
        gainCount: Int,
        lossCount: Int,
        diffs: [StocktakeDiffItem]
    ) {
        self.id = id
        self.savedAt = savedAt
        self.scopeLabel = scopeLabel
        self.total = total
        self.counted = counted
        self.diffCount = diffCount
        self.gainCount = gainCount
        self.lossCount = lossCount
        self.diffs = diffs
    }

    var reportText: String {
        var lines = [
            "仓库盘点报告（\(savedAt)）",
            "范围：\(scopeLabel)",
            "已核对：\(counted)/\(total) 项 · 有差异：\(diffCount) 项（盘盈 \(gainCount) / 盘亏 \(lossCount)）"
        ]
        if !diffs.isEmpty {
            lines.append("")
            lines.append("差异明细：")
            for d in diffs {
                lines.append("• \(d.name)：账面 \(InventoryItem.formatNumber(d.bookQty))\(d.unit) → 实盘 \(InventoryItem.formatNumber(d.actualQty))\(d.unit)（\(d.formattedDiff)）")
            }
        } else if counted > 0 {
            lines.append("")
            lines.append("所有已核对原料均账实相符。")
        }
        return lines.joined(separator: "\n")
    }
}

struct ShopState: Codable, Equatable {
    var recipes: [Recipe]
    var inventory: [InventoryItem]
    var batches: [ExpiryBatch]
    var sopDocs: [SopDoc]
    var stocktakeLogs: [StocktakeRecord]?
    var account: AccountInfo
    var settings: AppSettings

    static let storageKey = "teaspace_manager_v1"
    static let bgStorageKey = "teaspace_manager_bg_v1"
    /// 旧版存储键（茶铺管家时期），仅用于一次性数据迁移
    static let legacyStorageKeys = ["milktea_manager_v1"]
    /// 旧版背景图存储键（茶铺管家时期），仅用于一次性数据迁移
    static let legacyBgStorageKeys = ["milktea_manager_bg_v1"]
    static let appVersion = "3.22"
    static let appBuildDate = "2026-12-26"
    static let cupSizePresets = ["中杯", "大杯", "霸王杯"]
    static let storageOptions = ["冷藏", "常温", "常温保温", "冷冻", "阴凉干燥"]

    static let defaultRecipeCategories = ["奶茶系列", "鲜奶系列", "果茶系列", "纯茶奶盖", "季节限定"]
    static let defaultInventoryCategories = ["乳制品", "茶叶", "小料", "果酱", "包材", "糖浆"]
    static let defaultPrepCategories = ["茶汤与奶底", "小料与奶盖", "备料制作表", "现炸小食与小串", "注意事项与糖机"]
    static let defaultIngredientSnippets = ["冰沙版：", "去冰版：", "常温版：", "热饮版："]
    static let defaultStepSnippets = ["冰饮：", "去冰：", "常温：", "热饮：", "注："]

    static var defaultState: ShopState {
        ShopState(
            recipes: [
                Recipe(
                    id: "r1",
                    name: "黑糖珍珠鲜奶",
                    category: "鲜奶系列",
                    size: "中杯",
                    favorite: true,
                    ingredients: "黑糖珍珠 60g\n黑糖浆 25g\n冰块 180g\n冷藏鲜牛奶 220ml",
                    steps: "1. 杯壁挂黑糖浆装饰。\n2. 倒入温热黑糖珍珠。\n3. 加冰块至八分满，缓缓倒入鲜奶。",
                    variants: [
                        CupVariant(
                            size: "中杯",
                            ingredients: "黑糖珍珠 60g\n黑糖浆 25g\n冰块 180g\n冷藏鲜牛奶 220ml",
                            steps: "1. 杯壁挂黑糖浆装饰。\n2. 倒入温热黑糖珍珠。\n3. 加冰块至八分满，缓缓倒入鲜奶。"
                        ),
                        CupVariant(
                            size: "大杯",
                            ingredients: "黑糖珍珠 80g\n黑糖浆 35g\n冰块 240g\n冷藏鲜牛奶 300ml",
                            steps: "1. 大杯杯壁挂黑糖浆装饰。\n2. 倒入温热黑糖珍珠。\n3. 加冰块至八分满，缓缓倒入鲜奶。"
                        ),
                        CupVariant(
                            size: "霸王杯",
                            ingredients: "黑糖珍珠 110g\n黑糖浆 45g\n冰块 320g\n冷藏鲜牛奶 420ml",
                            steps: "1. 霸王杯杯壁挂厚黑糖浆。\n2. 倒入温热黑糖珍珠。\n3. 加冰块至八分满，缓缓倒入鲜奶至满杯。"
                        )
                    ]
                ),
                Recipe(
                    id: "r2",
                    name: "杨枝甘露",
                    category: "果茶系列",
                    size: "大杯",
                    favorite: false,
                    ingredients: "芒果泥 80g\n西柚粒 35g\n西米 50g\n椰浆 60ml\n茉莉绿茶汤 120ml\n冰块 200g",
                    steps: "1. 杯底放入西米与西柚粒。\n2. 芒果泥、椰浆、茶汤与冰块雪克均匀。\n3. 倒入杯中，顶部点缀少量西柚粒。",
                    variants: [
                        CupVariant(
                            size: "中杯",
                            ingredients: "芒果泥 60g\n西柚粒 25g\n西米 40g\n椰浆 45ml\n茉莉绿茶汤 90ml\n冰块 150g",
                            steps: "1. 杯底放入西米与西柚粒。\n2. 芒果泥、椰浆、茶汤与冰块雪克均匀。\n3. 倒入中杯，顶部点缀少量西柚粒。"
                        ),
                        CupVariant(
                            size: "大杯",
                            ingredients: "芒果泥 80g\n西柚粒 35g\n西米 50g\n椰浆 60ml\n茉莉绿茶汤 120ml\n冰块 200g",
                            steps: "1. 杯底放入西米与西柚粒。\n2. 芒果泥、椰浆、茶汤与冰块雪克均匀。\n3. 倒入杯中，顶部点缀少量西柚粒。"
                        ),
                        CupVariant(
                            size: "霸王杯",
                            ingredients: "芒果泥 115g\n西柚粒 50g\n西米 75g\n椰浆 85ml\n茉莉绿茶汤 170ml\n冰块 280g",
                            steps: "1. 霸王杯底铺西米与西柚粒。\n2. 芒果泥、椰浆、茶汤与冰块分两次雪克均匀。\n3. 倒入霸王杯，顶部铺满西柚粒。"
                        )
                    ]
                ),
                Recipe(
                    id: "r3",
                    name: "芋泥波波奶茶",
                    category: "奶茶系列",
                    size: "中杯",
                    favorite: false,
                    ingredients: "绵密芋泥 70g\n原味波波 40g\n阿萨姆红茶汤 150ml\n植脂末/厚乳 50ml\n糖浆 15g",
                    steps: "1. 杯底铺芋泥并略微压平挂壁。\n2. 加入波波。\n3. 红茶汤、厚乳与糖浆摇匀倒入。",
                    variants: [
                        CupVariant(
                            size: "中杯",
                            ingredients: "绵密芋泥 70g\n原味波波 40g\n阿萨姆红茶汤 150ml\n植脂末/厚乳 50ml\n糖浆 15g",
                            steps: "1. 杯底铺芋泥并略微压平挂壁。\n2. 加入波波。\n3. 红茶汤、厚乳与糖浆摇匀倒入。"
                        ),
                        CupVariant(
                            size: "大杯",
                            ingredients: "绵密芋泥 95g\n原味波波 55g\n阿萨姆红茶汤 210ml\n植脂末/厚乳 70ml\n糖浆 22g",
                            steps: "1. 大杯杯底铺芋泥并略微压平挂壁。\n2. 加入波波。\n3. 红茶汤、厚乳与糖浆摇匀倒入。"
                        )
                    ]
                ),
                Recipe(
                    id: "r4",
                    name: "四季春奶盖",
                    category: "纯茶奶盖",
                    size: "中杯",
                    favorite: false,
                    ingredients: "四季春茶汤 280ml\n糖浆 20g\n冰块 150g\n海盐奶盖 70ml",
                    steps: "1. 四季春茶汤加糖浆与冰块雪克。\n2. 倒入出品杯至八分满。\n3. 顶层缓慢盖上厚海盐奶盖。",
                    variants: [
                        CupVariant(
                            size: "中杯",
                            ingredients: "四季春茶汤 280ml\n糖浆 20g\n冰块 150g\n海盐奶盖 70ml",
                            steps: "1. 四季春茶汤加糖浆与冰块雪克。\n2. 倒入出品杯至八分满。\n3. 顶层缓慢盖上厚海盐奶盖。"
                        ),
                        CupVariant(
                            size: "大杯",
                            ingredients: "四季春茶汤 360ml\n糖浆 28g\n冰块 210g\n海盐奶盖 95ml",
                            steps: "1. 四季春茶汤加糖浆与冰块雪克。\n2. 倒入大杯至八分满。\n3. 顶层缓慢盖上厚海盐奶盖。"
                        )
                    ]
                )
            ],
            inventory: [
                InventoryItem(id: "i1", name: "冷藏鲜牛奶", category: "乳制品", qty: 4, unit: "盒", minQty: 6),
                InventoryItem(id: "i2", name: "阿萨姆红茶叶", category: "茶叶", qty: 8, unit: "包", minQty: 3),
                InventoryItem(id: "i3", name: "黑糖珍珠", category: "小料", qty: 2, unit: "袋", minQty: 4),
                InventoryItem(id: "i4", name: "芒果果酱", category: "果酱", qty: 5, unit: "罐", minQty: 2),
                InventoryItem(id: "i5", name: "500ml 出品杯", category: "包材", qty: 120, unit: "个", minQty: 150),
                InventoryItem(id: "i6", name: "厚芋泥酱", category: "小料", qty: 3, unit: "盒", minQty: 2)
            ],
            batches: [
                ExpiryBatch(id: "b1", name: "已开封鲜牛奶（吧台）", storage: "冷藏", expiryDate: DateHelper.offsetDate(1), note: "今日需优先使用"),
                ExpiryBatch(id: "b2", name: "现煮黑糖珍珠（A锅）", storage: "常温保温", expiryDate: DateHelper.offsetDate(0), note: "建议4小时内售完"),
                ExpiryBatch(id: "b3", name: "开封海盐奶盖", storage: "冷藏", expiryDate: DateHelper.offsetDate(-1), note: "请立即报废处理"),
                ExpiryBatch(id: "b4", name: "四季春冷萃茶汤", storage: "冷藏", expiryDate: DateHelper.offsetDate(2), note: "贴标日期需核对"),
                ExpiryBatch(id: "b5", name: "芒果果酱（未开封）", storage: "常温", expiryDate: DateHelper.offsetDate(45), note: "仓库2号货架")
            ],
            sopDocs: [
                SopDoc(
                    id: "bl_demo_1",
                    title: "示例茶汤（演示）",
                    category: "茶汤与奶底",
                    storage: "保温桶密封保存",
                    shelfLife: "4小时",
                    vessel: "保温桶",
                    utensils: "电子秤、过滤网、量壶",
                    summary: "演示多份量配比切换与参考出杯展示",
                    content: "1. 将饮用水烧至标准温度后关火。\n2. 倒入示例茶叶轻搅匀，加盖焖泡定时。\n3. 时间到后过滤至空茶桶，按比例加入降温冰块拌匀贴标。",
                    tips: "本条为演示示例数据，可点击「编辑」或直接「删除」并录入门店实际标准。",
                    yieldInfo: "",
                    variants: [
                        PrepVariant(
                            size: "1份",
                            ingredients: "示例茶叶：50g\n热水：1500g\n降温冰块：800g",
                            yieldInfo: "示例茶饮（中杯）：约 8 杯\n示例茶饮（大杯）：约 6 杯"
                        ),
                        PrepVariant(
                            size: "2份",
                            ingredients: "示例茶叶：100g\n热水：3000g\n降温冰块：1600g",
                            yieldInfo: "示例茶饮（中杯）：约 16 杯\n示例茶饮（大杯）：约 12 杯"
                        )
                    ],
                    updatedAt: "2026-12-24"
                ),
                SopDoc(
                    id: "bl_demo_2",
                    title: "示例果料切配（演示）",
                    category: "备料制作表",
                    storage: "冷藏保存",
                    shelfLife: "24小时",
                    vessel: "份数盒/保鲜盒",
                    utensils: "0.5cm漏勺、水果刀",
                    summary: "器皿：份数盒/保鲜盒 · 器具：0.5cm漏勺、水果刀",
                    content: "1. 挑选新鲜示例水果清洗并沥干表面水分。\n2. 去皮去核后切丁至不堵吸管的尺寸。\n3. 装入份数盒加盖贴好效期贴，冷藏待用。",
                    tips: "本条为演示示例数据，未处理与切配后的保存时长请以门店实际标准为准。",
                    yieldInfo: "500g/盒 · 约 8 份",
                    variants: [],
                    updatedAt: "2026-12-24"
                )
            ],
            account: AccountInfo(),
            settings: AppSettings()
        )
    }

    enum CodingKeys: String, CodingKey {
        case recipes, inventory, batches, sopDocs, stocktakeLogs, account, settings
    }

    init(
        recipes: [Recipe],
        inventory: [InventoryItem],
        batches: [ExpiryBatch],
        sopDocs: [SopDoc],
        stocktakeLogs: [StocktakeRecord]? = nil,
        account: AccountInfo,
        settings: AppSettings
    ) {
        self.recipes = recipes
        self.inventory = inventory
        self.batches = batches
        self.sopDocs = sopDocs
        self.stocktakeLogs = stocktakeLogs
        self.account = account
        self.settings = settings
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        recipes = try c.decodeIfPresent([Recipe].self, forKey: .recipes) ?? []
        inventory = try c.decodeIfPresent([InventoryItem].self, forKey: .inventory) ?? []
        batches = try c.decodeIfPresent([ExpiryBatch].self, forKey: .batches) ?? []
        sopDocs = try c.decodeIfPresent([SopDoc].self, forKey: .sopDocs) ?? []
        stocktakeLogs = try c.decodeIfPresent([StocktakeRecord].self, forKey: .stocktakeLogs)
        account = try c.decodeIfPresent(AccountInfo.self, forKey: .account) ?? AccountInfo()
        settings = try c.decodeIfPresent(AppSettings.self, forKey: .settings) ?? AppSettings()
    }
}

// MARK: - 日期与效期计算工具

enum DateHelper {
    private static let dateFormatter: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()

    private static let dateTimeFormatter: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd HH:mm"
        return f
    }()

    private static let dateTimeSecFormatter: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd HH:mm:ss"
        return f
    }()

    static func offsetDate(_ days: Int) -> String {
        let start = Calendar.current.startOfDay(for: Date())
        let target = Calendar.current.date(byAdding: .day, value: days, to: start) ?? Date()
        return dateFormatter.string(from: target)
    }

    static func formatDateTime(_ date: Date) -> String {
        dateTimeFormatter.string(from: date)
    }

    static func daysLeft(from dateStr: String) -> Int? {
        let part = String(dateStr.trimmingCharacters(in: .whitespaces).prefix(10))
        guard let target = dateFormatter.date(from: part) else { return nil }
        let today = Calendar.current.startOfDay(for: Date())
        let comps = Calendar.current.dateComponents([.day], from: today, to: Calendar.current.startOfDay(for: target))
        return comps.day
    }

    static func parseExpiryTarget(_ batch: ExpiryBatch) -> Date? {
        let raw = batch.expiryDate.trimmingCharacters(in: .whitespaces)
        guard !raw.isEmpty else { return nil }
        let datePart = String(raw.prefix(10))
        if batch.expiryMode == ExpiryMode.closing.rawValue {
            return dateTimeSecFormatter.date(from: "\(datePart) 23:59:59")
        }
        let normalized = raw.replacingOccurrences(of: "T", with: " ")
        if normalized.count >= 19, let dt = dateTimeSecFormatter.date(from: String(normalized.prefix(19))) {
            return dt
        }
        if normalized.count >= 16, let dt = dateTimeFormatter.date(from: String(normalized.prefix(16))) {
            return dt
        }
        return dateTimeSecFormatter.date(from: "\(datePart) 23:59:59")
    }

    static func computeExpiry(mode: ExpiryMode, value: Int, unit: ShelfLifeUnit) -> (expiryDate: String, display: String, mode: String, value: Int?, unit: String?) {
        if mode == .closing {
            let today = offsetDate(0)
            return (today, "当天打烊（\(today)）", ExpiryMode.closing.rawValue, nil, nil)
        }
        let safeVal = max(1, value)
        let now = Date()
        switch unit {
        case .minute:
            let target = Calendar.current.date(byAdding: .minute, value: safeVal, to: now) ?? now
            let s = formatDateTime(target)
            return (s, s, ExpiryMode.duration.rawValue, safeVal, unit.rawValue)
        case .hour:
            let target = Calendar.current.date(byAdding: .hour, value: safeVal, to: now) ?? now
            let s = formatDateTime(target)
            return (s, s, ExpiryMode.duration.rawValue, safeVal, unit.rawValue)
        case .day:
            let target = Calendar.current.date(byAdding: .day, value: safeVal, to: now) ?? now
            let s = formatDateTime(target)
            return (s, s, ExpiryMode.duration.rawValue, safeVal, unit.rawValue)
        }
    }

    static func formatWarnThreshold(_ minutes: Int) -> String {
        let mins = max(1, minutes)
        if mins < 60 { return "\(mins) 分钟" }
        let hrs = mins / 60
        let rem = mins % 60
        return rem > 0 ? "\(hrs) 小时 \(rem) 分钟" : "\(hrs) 小时"
    }

    static func expiryInfo(for batch: ExpiryBatch, warnMinutes: Int) -> ExpiryInfo {
        let safeWarnMin = max(1, warnMinutes)
        let warnSeconds = TimeInterval(safeWarnMin * 60)
        let raw = batch.expiryDate.trimmingCharacters(in: .whitespaces)
        let isClosing = batch.expiryMode == ExpiryMode.closing.rawValue
        let hasTime = raw.count >= 16 && (raw.contains(":") )

        guard let target = parseExpiryTarget(batch) else {
            return ExpiryInfo(
                msLeft: nil,
                daysLeft: nil,
                status: .invalid,
                badgeText: "日期异常",
                displayExpiry: raw.isEmpty ? "未设置" : raw,
                labelExpiry: raw.isEmpty ? "未设置" : raw
            )
        }

        let secLeft = target.timeIntervalSinceNow
        let dLeft = daysLeft(from: raw)
        let datePart = String(raw.prefix(10))
        let displayExpiry = isClosing ? "当天打烊（\(datePart)）" : raw
        let labelExpiry = isClosing ? "当天打烊(\(datePart))" : raw

        if secLeft < 0 {
            let absMin = max(1, Int(floor(abs(secLeft) / 60.0)))
            var text = "已过期 \(max(1, abs(dLeft ?? 0))) 天"
            if hasTime && absMin < 60 {
                text = "已过期 \(absMin) 分钟"
            } else if hasTime && absMin < 1440 {
                text = "已过期 \(absMin / 60) 小时"
            } else if dLeft == 0 {
                text = isClosing ? "已打烊过期" : "已过期"
            }
            return ExpiryInfo(msLeft: secLeft * 1000, daysLeft: dLeft, status: .expired, badgeText: text, displayExpiry: displayExpiry, labelExpiry: labelExpiry)
        }

        let minsLeft = max(1, Int(ceil(secLeft / 60.0)))
        let isSoon = secLeft <= warnSeconds
        let status: ExpiryStatus = isSoon ? .soon : .ok

        if isClosing && dLeft == 0 {
            let text = (isSoon && minsLeft < 60) ? "打烊剩 \(minsLeft) 分钟" : "当天打烊"
            return ExpiryInfo(msLeft: secLeft * 1000, daysLeft: dLeft, status: status, badgeText: text, displayExpiry: displayExpiry, labelExpiry: labelExpiry)
        }

        if hasTime {
            if minsLeft < 60 {
                return ExpiryInfo(msLeft: secLeft * 1000, daysLeft: dLeft, status: status, badgeText: "剩 \(minsLeft) 分钟", displayExpiry: displayExpiry, labelExpiry: labelExpiry)
            }
            if minsLeft < 1440 {
                let hrs = minsLeft / 60
                let rem = minsLeft % 60
                let text = rem > 0 ? "剩 \(hrs) 小时 \(rem) 分" : "剩 \(hrs) 小时"
                return ExpiryInfo(msLeft: secLeft * 1000, daysLeft: dLeft, status: status, badgeText: text, displayExpiry: displayExpiry, labelExpiry: labelExpiry)
            }
        }

        if dLeft == 0 {
            return ExpiryInfo(msLeft: secLeft * 1000, daysLeft: dLeft, status: status, badgeText: "今天到期", displayExpiry: displayExpiry, labelExpiry: labelExpiry)
        }
        return ExpiryInfo(msLeft: secLeft * 1000, daysLeft: dLeft, status: status, badgeText: "剩 \(dLeft ?? 0) 天", displayExpiry: displayExpiry, labelExpiry: labelExpiry)
    }
}
