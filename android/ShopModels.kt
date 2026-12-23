package com.chapumanager.app.model

/**
 * 与网页端 js/data.js 中 DEFAULT_STATE 字段完全一一对应
 * 后续可直接使用 kotlinx.serialization 或 Gson 与导出的 JSON 备份互通
 */
data class ShopState(
    val recipes: List<Recipe>,
    val inventory: List<InventoryItem>,
    val batches: List<ExpiryBatch>,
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
    val variants: List<CupVariant>? = null // 中杯 / 大杯 / 霸王杯 / 自定义，兼容旧版备份
) {
    val resolvedVariants: List<CupVariant>
        get() = if (!variants.isNullOrEmpty()) variants else listOf(CupVariant(size, ingredients, steps))
}

data class InventoryItem(
    val id: String,
    val name: String,
    val category: String,
    val qty: Int,
    val unit: String,
    val minQty: Int
) {
    val isLowStock: Boolean get() = qty <= minQty
}

data class ExpiryBatch(
    val id: String,
    val name: String,
    val storage: String,
    val expiryDate: String, // YYYY-MM-DD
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
    val expiryWarningDays: Int,
    val ambientAnim: Boolean,
    val themeMode: String = "auto", // "auto" | "light" | "dark"
    val recipeCategories: List<String>? = null, // 自定义配方分类（默认分类也可改名）
    val inventoryCategories: List<String>? = null // 自定义仓库原料分类（默认分类也可改名）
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
}
