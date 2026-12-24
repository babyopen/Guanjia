import Foundation

/// 与网页端 js/data.js 中 DEFAULT_STATE 结构完全一一对应，可直接导入/导出 JSON 备份
struct ShopState: Codable {
    var recipes: [Recipe]
    var inventory: [InventoryItem]
    var batches: [ExpiryBatch]
    /// 门店 SOP 知识库文档，可选值兼容旧版 JSON 备份
    var sopDocs: [SopDoc]? = nil
    var account: AccountInfo
    var settings: AppSettings
}

struct CupVariant: Codable, Equatable {
    var size: String
    var ingredients: String
    var steps: String
}

struct Recipe: Codable, Identifiable, Equatable {
    var id: String
    var name: String
    var category: String
    var size: String
    var ingredients: String
    var steps: String
    /// 同类品名多杯型（中杯 / 大杯 / 霸王杯 / 自定义），可选值兼容旧版 JSON 备份
    var variants: [CupVariant]? = nil
    /// 收藏标记，可选值兼容旧版 JSON 备份
    var favorite: Bool? = nil

    var resolvedVariants: [CupVariant] {
        if let variants, !variants.isEmpty { return variants }
        return [CupVariant(size: size, ingredients: ingredients, steps: steps)]
    }
}

/// 门店 SOP 知识库文档
struct SopDoc: Codable, Identifiable, Equatable {
    var id: String
    var title: String
    var category: String
    var summary: String
    var content: String
    /// 保存方式
    var storage: String? = nil
    /// 保质期
    var shelfLife: String? = nil
    /// 器皿器具
    var vessel: String? = nil
    /// 所需工具
    var utensils: String? = nil
    /// 注意事项
    var tips: String? = nil
    /// 出杯参考
    var yieldInfo: String? = nil
    /// 多份量配比（1 份 / 2 份 / …），可选值兼容旧版 JSON 备份
    var variants: [PrepVariant]? = nil
    /// YYYY-MM-DD
    var updatedAt: String
}

/// 备料多份量配比
struct PrepVariant: Codable, Equatable {
    var size: String
    var ingredients: String
    /// 该份量下的参考杯量
    var yieldInfo: String? = nil
}

struct InventoryItem: Codable, Identifiable, Equatable {
    var id: String
    var name: String
    var category: String
    var qty: Int
    var unit: String
    var minQty: Int

    var isLowStock: Bool { qty <= minQty }
}

struct ExpiryBatch: Codable, Identifiable, Equatable {
    var id: String
    var name: String
    var storage: String
    var expiryDate: String   // YYYY-MM-DD
    var note: String

    func daysLeft(from reference: Date = Date()) -> Int {
        let cal = Calendar.current
        let today = cal.startOfDay(for: reference)
        let fmt = DateFormatter()
        fmt.calendar = cal
        fmt.dateFormat = "yyyy-MM-dd"
        guard let target = fmt.date(from: expiryDate) else { return 0 }
        return cal.dateComponents([.day], from: today, to: cal.startOfDay(for: target)).day ?? 0
    }
}

struct AccountInfo: Codable, Equatable {
    var loggedIn: Bool
    var storeName: String
    var userName: String
    var role: String
    var phone: String
    /// 自定义头像 Data URL（base64 图片），可选值兼容旧版 JSON 备份
    var avatar: String? = nil
}

struct AppSettings: Codable, Equatable {
    var expiryWarningDays: Int
    var ambientAnim: Bool
    /// "auto" | "light" | "dark"，可选值保证兼容旧版 JSON 备份
    var themeMode: String? = "auto"
    /// 自定义全局背景图 Data URL，可选值兼容旧版 JSON 备份
    var customBg: String? = nil
    /// 飞鹅云标签打印机配置，可选值兼容旧版 JSON 备份
    var printer: PrinterSettings? = nil
    /// 自定义配方分类列表（默认分类也可改名），可选值兼容旧版 JSON 备份
    var recipeCategories: [String]? = nil
    /// 自定义仓库原料分类列表（默认分类也可改名），可选值兼容旧版 JSON 备份
    var inventoryCategories: [String]? = nil

    var resolvedThemeMode: String {
        switch themeMode {
        case "light", "dark", "auto": return themeMode!
        default: return "auto"
        }
    }

    var resolvedRecipeCategories: [String] {
        let fallback = ["奶茶系列", "鲜奶系列", "果茶系列", "纯茶奶盖", "季节限定"]
        guard let list = recipeCategories, !list.isEmpty else { return fallback }
        return list
    }

    var resolvedInventoryCategories: [String] {
        let fallback = ["乳制品", "茶叶", "小料", "果酱", "包材", "糖浆"]
        guard let list = inventoryCategories, !list.isEmpty else { return fallback }
        return list
    }
}

/// 飞鹅云标签打印机配置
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
}
