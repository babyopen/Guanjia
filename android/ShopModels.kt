package com.teaspace.app.model

/**
 * 与网页端 js/data.js 及 iOS ios-swiftui/Models.swift 字段完全一一对应
 * 后续可直接使用 kotlinx.serialization 或 Gson 与导出的 JSON 备份互通
 */
data class ShopState(
    val recipes: List<Recipe>,
    val inventory: List<InventoryItem>,
    val batches: List<ExpiryBatch>,
    val sopDocs: List<SopDoc>? = null, // 门店备料 / SOP 知识库文档，兼容旧版备份
    val account: AccountInfo,
    val settings: AppSettings
)

data class CupVariant(
    val size: String,
    val ingredients: String,
    val steps: String
)

data class Recipe(
    val id: String,
    val name: String,
    val category: String,
    val size: String,
    val ingredients: String,
    val steps: String,
    val variants: List<CupVariant>? = null, // 中杯 / 大杯 / 霸王杯 / 自定义，兼容旧版备份
    val favorite: Boolean? = null // 收藏标记，兼容旧版备份
) {
    val resolvedVariants: List<CupVariant>
        get() = if (!variants.isNullOrEmpty()) variants else listOf(CupVariant(size, ingredients, steps))
}

/** 门店备料 / SOP 知识库文档 */
data class SopDoc(
    val id: String,
    val title: String,
    val category: String,
    val summary: String,
    val content: String,
    val storage: String? = null, // 保存方式
    val shelfLife: String? = null, // 保质期
    val vessel: String? = null, // 器皿器具
    val utensils: String? = null, // 所需工具
    val tips: String? = null, // 注意事项
    val yieldInfo: String? = null, // 出杯参考
    val variants: List<PrepVariant>? = null, // 多份量配比，兼容旧版备份
    val updatedAt: String // YYYY-MM-DD
)

/** 备料多份量配比 */
data class PrepVariant(
    val size: String,
    val ingredients: String,
    val yieldInfo: String? = null // 该份量下的参考杯量
)

data class InventoryItem(
    val id: String,
    val name: String,
    val category: String,
    val qty: Double, // 支持小数库存，与 Web / iOS 保持一致
    val unit: String,
    val minQty: Double
) {
    val isLowStock: Boolean get() = qty <= minQty
}

data class ExpiryBatch(
    val id: String,
    val name: String,
    val storage: String,
    val expiryDate: String, // YYYY-MM-DD 或 YYYY-MM-DD HH:mm
    val expiryMode: String? = "duration", // "duration" | "closing"（当天打烊），兼容旧版备份
    val shelfLifeValue: Int? = null, // 时长数值，兼容旧版备份
    val shelfLifeUnit: String? = null, // "minute" | "hour" | "day"，兼容旧版备份
    val note: String
)

data class AccountInfo(
    val loggedIn: Boolean,
    val storeName: String,
    val userName: String,
    val role: String,
    val phone: String,
    val avatar: String? = null // 自定义头像 Data URL（base64 图片），兼容旧版 JSON 备份
)

data class AppSettings(
    val expiryWarningMinutes: Int = 60, // 分钟级临期提醒阈值，兼容旧版备份
    val expiryWarningDays: Int = 2,
    val ambientAnim: Boolean = true,
    val themeMode: String = "auto", // "auto" | "light" | "dark"
    val accentColor: String? = null, // 自定义主题色 #RRGGBB，兼容旧版备份
    val customBg: String? = null, // 自定义全局背景图 Data URL，兼容旧版备份
    val printer: PrinterSettings? = null, // 飞鹅云标签打印机配置，兼容旧版备份
    val recipeCategories: List<String>? = null, // 自定义配方分类（默认分类也可改名）
    val inventoryCategories: List<String>? = null, // 自定义仓库原料分类（默认分类也可改名）
    val prepCategories: List<String>? = null, // 自定义备料分类（默认分类也可改名）
    val ingredientSnippets: List<String>? = null, // 配方用料快捷前缀，兼容旧版备份
    val stepSnippets: List<String>? = null, // 配方步骤快捷前缀，兼容旧版备份
    val ai: AISettings? = null // AI 助手配置，兼容旧版备份
) {
    val resolvedRecipeCategories: List<String>
        get() = if (!recipeCategories.isNullOrEmpty()) {
            recipeCategories
        } else {
            listOf("奶茶系列", "鲜奶系列", "果茶系列", "纯茶奶盖", "季节限定")
        }

    val resolvedInventoryCategories: List<String>
        get() = if (!inventoryCategories.isNullOrEmpty()) {
            inventoryCategories
        } else {
            listOf("乳制品", "茶叶", "小料", "果酱", "包材", "糖浆")
        }

    val resolvedPrepCategories: List<String>
        get() = if (!prepCategories.isNullOrEmpty()) {
            prepCategories
        } else {
            listOf("茶汤与奶底", "小料与奶盖", "备料制作表", "现炸小食与小串", "注意事项与糖机")
        }

    val resolvedIngredientSnippets: List<String>
        get() = if (!ingredientSnippets.isNullOrEmpty()) {
            ingredientSnippets
        } else {
            listOf("冰沙版：", "去冰版：", "常温版：", "热饮版：")
        }

    val resolvedStepSnippets: List<String>
        get() = if (!stepSnippets.isNullOrEmpty()) {
            stepSnippets
        } else {
            listOf("冰饮：", "去冰：", "常温：", "热饮：", "注：")
        }
}

/** 飞鹅云标签打印机配置 */
data class PrinterSettings(
    val enabled: Boolean,
    val apiUrl: String,
    val user: String,
    val ukey: String,
    val sn: String,
    val paperWidth: Int,
    val paperHeight: Int,
    val direction: Int,
    val copies: Int
)

/** AI 助手配置 */
data class AISettings(
    val enabled: Boolean = false,
    val provider: String = "gemini", // "gemini" | "openai"
    val apiUrl: String = "https://generativelanguage.googleapis.com/v1beta/models",
    val apiKey: String = "",
    val model: String = "gemini-2.5-flash"
) {
    val isConfigured: Boolean
        get() = enabled && apiKey.isNotBlank()
}
