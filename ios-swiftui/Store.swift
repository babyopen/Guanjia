import Foundation
import CryptoKit
import Security
import SwiftUI
import UIKit

struct AIChatCard: Identifiable, Codable, Equatable {
    var id: UUID
    var type: String // "recipe" | "recipeList" | "expiry" | "stock" | "expiryDraft" | "stockDraft"
    var title: String?
    var recipeId: String?
    var size: String?
    var recipeIds: [String]?
    var expiredIds: [String]?
    var soonIds: [String]?
    var itemIds: [String]?
    // expiryDraft
    var name: String?
    var storage: String?
    var expiryMode: String?
    var shelfLifeValue: Int?
    var shelfLifeUnit: String?
    var expiryDate: String?
    var displayExpiry: String?
    // stockDraft
    var itemId: String?
    var unit: String?
    var prevQty: Double?
    var nextQty: Double?
    var opLabel: String?
    // recipeDraft
    var category: String?
    var categoryNeedsPick: Bool?
    var variants: [CupVariant]?
    var done: Bool

    init(
        id: UUID = UUID(),
        type: String,
        title: String? = nil,
        recipeId: String? = nil,
        size: String? = nil,
        recipeIds: [String]? = nil,
        expiredIds: [String]? = nil,
        soonIds: [String]? = nil,
        itemIds: [String]? = nil,
        name: String? = nil,
        storage: String? = nil,
        expiryMode: String? = nil,
        shelfLifeValue: Int? = nil,
        shelfLifeUnit: String? = nil,
        expiryDate: String? = nil,
        displayExpiry: String? = nil,
        itemId: String? = nil,
        unit: String? = nil,
        prevQty: Double? = nil,
        nextQty: Double? = nil,
        opLabel: String? = nil,
        category: String? = nil,
        categoryNeedsPick: Bool? = nil,
        variants: [CupVariant]? = nil,
        done: Bool = false
    ) {
        self.id = id
        self.type = type
        self.title = title
        self.recipeId = recipeId
        self.size = size
        self.recipeIds = recipeIds
        self.expiredIds = expiredIds
        self.soonIds = soonIds
        self.itemIds = itemIds
        self.name = name
        self.storage = storage
        self.expiryMode = expiryMode
        self.shelfLifeValue = shelfLifeValue
        self.shelfLifeUnit = shelfLifeUnit
        self.expiryDate = expiryDate
        self.displayExpiry = displayExpiry
        self.itemId = itemId
        self.unit = unit
        self.prevQty = prevQty
        self.nextQty = nextQty
        self.opLabel = opLabel
        self.category = category
        self.categoryNeedsPick = categoryNeedsPick
        self.variants = variants
        self.done = done
    }
}

struct AIAttachment: Identifiable, Equatable {
    let id = UUID()
    let name: String
    let mimeType: String
    let isImage: Bool
    let isPdf: Bool
    let base64: String?
    let textContent: String?
    let previewImage: UIImage?

    static func == (lhs: AIAttachment, rhs: AIAttachment) -> Bool {
        lhs.id == rhs.id
    }
}

struct ChatMessage: Identifiable, Codable, Equatable {
    var id: UUID
    var isUser: Bool
    var text: String
    var cards: [AIChatCard]
    var source: String // "local" | "cloud"
    var pending: Bool
    var time: Date

    init(
        id: UUID = UUID(),
        isUser: Bool,
        text: String,
        cards: [AIChatCard] = [],
        source: String = "local",
        pending: Bool = false,
        time: Date = Date()
    ) {
        self.id = id
        self.isUser = isUser
        self.text = text
        self.cards = cards
        self.source = source
        self.pending = pending
        self.time = time
    }
}

struct ToastMessage: Identifiable, Equatable {
    let id = UUID()
    let text: String
    let isError: Bool
}

// MARK: - Keychain 安全存储（仅用于飞鹅云 UKEY 等敏感凭证）

private enum KeychainHelper {
    private static let service = "com.teaspace.app.secrets"

    @discardableResult
    static func save(_ value: String, account: String) -> Bool {
        let data = Data(value.utf8)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
        let deleteStatus = SecItemDelete(query as CFDictionary)
        if value.isEmpty {
            return deleteStatus == errSecSuccess || deleteStatus == errSecItemNotFound
        }
        var addQuery = query
        addQuery[kSecValueData as String] = data
        addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        return SecItemAdd(addQuery as CFDictionary, nil) == errSecSuccess
    }

    static func read(account: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              let data = result as? Data,
              let string = String(data: data, encoding: .utf8) else {
            return nil
        }
        return string
    }
}

@MainActor
final class ShopStore: ObservableObject {
    @Published var state: ShopState {
        didSet {
            if oldValue.settings.accentColor != state.settings.accentColor {
                AppTheme.customAccentHex = state.settings.accentColor
            }
            if oldValue.inventory != state.inventory
                || oldValue.batches != state.batches
                || oldValue.settings.expiryWarningMinutes != state.settings.expiryWarningMinutes {
                recomputeBadgeCounts()
            }
            scheduleSave()
        }
    }
    @Published var toast: ToastMessage?
    @Published var messages: [ChatMessage] = []

    @Published var customBgImage: UIImage?
    @Published var customBgIsBright: Bool = false
    @Published var customBgTopIsBright: Bool = false

    private let defaults = UserDefaults.standard
    private let bgStorageKey = ShopState.bgStorageKey
    private let aiChatStorageKey = "teaspace_ai_chat_v1"
    private let printerUKeyAccount = "feieyun_ukey"
    private let aiApiKeyAccount = "ai_api_key"
    private var lastSavedUKey: String = ""
    private var lastSavedAIApiKey: String = ""
    private var lastSavedBg: String = ""
    private var aiLastRecipeId: String? = nil
    private var bgDecodeGeneration: Int = 0
    private var isBootstrapping = true
    private let persistenceQueue = DispatchQueue(label: "com.teaspace.app.persistence", qos: .utility)
    private var saveTask: Task<Void, Never>?
    private var toastTask: Task<Void, Never>?

    /// 配方杯型选择 { [recipeId]: size }，供列表与 AI 助手共享
    @Published var selectedSizes: [String: String] = [:]
    /// 备料份量选择 { [docId]: size }，供列表与 AI 助手共享
    @Published var selectedPortions: [String: String] = [:]

    init() {
        let loadedData = Self.loadStoredState()
        if var decoded = loadedData {
            if let secureKey = KeychainHelper.read(account: printerUKeyAccount), !secureKey.isEmpty {
                decoded.settings.printer.ukey = secureKey
            } else if !decoded.settings.printer.ukey.isEmpty {
                KeychainHelper.save(decoded.settings.printer.ukey, account: printerUKeyAccount)
            }
            if let aiKey = KeychainHelper.read(account: aiApiKeyAccount), !aiKey.isEmpty {
                decoded.settings.ai.apiKey = aiKey
            } else if !decoded.settings.ai.apiKey.isEmpty {
                KeychainHelper.save(decoded.settings.ai.apiKey, account: aiApiKeyAccount)
            }
            // 读取独立的背景图存储键（与 Web 端保持一致，避免每次保存都重写大图）
            if let dedicatedBg = defaults.string(forKey: bgStorageKey), !dedicatedBg.isEmpty {
                decoded.settings.customBg = dedicatedBg
            } else if let legacyBg = Self.legacyBgValue(), !legacyBg.isEmpty {
                defaults.set(legacyBg, forKey: bgStorageKey)
                decoded.settings.customBg = legacyBg
            } else if !decoded.settings.customBg.isEmpty {
                defaults.set(decoded.settings.customBg, forKey: bgStorageKey)
            }
            self.lastSavedUKey = decoded.settings.printer.ukey
            self.lastSavedAIApiKey = decoded.settings.ai.apiKey
            self.lastSavedBg = decoded.settings.customBg
            AppTheme.customAccentHex = decoded.settings.accentColor
            self.state = decoded
        } else {
            AppTheme.customAccentHex = ""
            self.state = ShopState.defaultState
        }
        self.isBootstrapping = false
        self.messages = loadAIMessages()
        recomputeBadgeCounts()
        refreshCustomBgImage(from: self.state.settings.customBg)
    }

    /// 读取主状态：新键优先，其次旧版键（迁移一次后写入新键，旧键保留作兜底）
    private static func loadStoredState() -> ShopState? {
        if let data = UserDefaults.standard.data(forKey: ShopState.storageKey),
           let decoded = try? JSONDecoder().decode(ShopState.self, from: data) {
            return decoded
        }
        for legacyKey in ShopState.legacyStorageKeys where legacyKey != ShopState.storageKey {
            if let data = UserDefaults.standard.data(forKey: legacyKey),
               let decoded = try? JSONDecoder().decode(ShopState.self, from: data) {
                if let migrated = try? JSONEncoder().encode(decoded) {
                    UserDefaults.standard.set(migrated, forKey: ShopState.storageKey)
                }
                return decoded
            }
        }
        return nil
    }

    /// 旧版背景图存储键兜底读取
    private static func legacyBgValue() -> String? {
        for legacyKey in ShopState.legacyBgStorageKeys where legacyKey != ShopState.bgStorageKey {
            if let value = UserDefaults.standard.string(forKey: legacyKey), !value.isEmpty {
                return value
            }
        }
        return nil
    }

    // MARK: - 持久化（防抖保存 + Keychain 与背景图按需写入，消除主线程卡顿）

    private func scheduleSave() {
        guard !isBootstrapping else { return }
        saveTask?.cancel()
        saveTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 220_000_000)
            guard let self, !Task.isCancelled else { return }
            self.saveNow()
        }
    }

    func saveNow() {
        saveTask?.cancel()
        saveTask = nil

        let currentUKey = state.settings.printer.ukey
        if currentUKey != lastSavedUKey {
            if KeychainHelper.save(currentUKey, account: printerUKeyAccount) {
                lastSavedUKey = currentUKey
            } else {
                showToast("打印机密钥保存到 Keychain 失败，请重试", isError: true)
            }
        }

        let currentAIApiKey = state.settings.ai.apiKey
        if currentAIApiKey != lastSavedAIApiKey {
            if KeychainHelper.save(currentAIApiKey, account: aiApiKeyAccount) {
                lastSavedAIApiKey = currentAIApiKey
            } else {
                showToast("AI API Key 保存到 Keychain 失败，请重试", isError: true)
            }
        }

        let currentBg = state.settings.customBg
        if currentBg != lastSavedBg {
            if currentBg.isEmpty {
                defaults.removeObject(forKey: bgStorageKey)
            } else {
                defaults.set(currentBg, forKey: bgStorageKey)
            }
            lastSavedBg = currentBg
        }

        var sanitized = state
        sanitized.settings.printer.ukey = ""
        sanitized.settings.ai.apiKey = ""
        sanitized.settings.customBg = ""
        let payload = sanitized
        let storageKey = ShopState.storageKey
        persistenceQueue.async {
            if let data = try? JSONEncoder().encode(payload) {
                UserDefaults.standard.set(data, forKey: storageKey)
            }
        }
    }

    func refreshCustomBgImage(from raw: String) {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        bgDecodeGeneration += 1
        let generation = bgDecodeGeneration
        guard !trimmed.isEmpty else {
            customBgImage = nil
            customBgIsBright = false
            customBgTopIsBright = false
            return
        }
        Task.detached(priority: .userInitiated) { [weak self] in
            let decoded = Base64ImageHelper.decode(trimmed)
            let isBright = decoded.map { Base64ImageHelper.averageLuminance($0) > 0.56 } ?? false
            let topIsBright = decoded.map { Base64ImageHelper.topRegionLuminance($0) > 0.56 } ?? false
            await MainActor.run { [weak self] in
                guard let self, self.bgDecodeGeneration == generation else { return }
                self.customBgImage = decoded
                self.customBgIsBright = isBright
                self.customBgTopIsBright = topIsBright
            }
        }
    }

    func setCustomBackground(_ imageData: Data) {
        Task.detached(priority: .userInitiated) { [weak self] in
            let dataUrl = Base64ImageHelper.compressToDataURL(imageData, maxSide: 1280, quality: 0.76)
            await self?.applyCustomBackground(dataUrl)
        }
    }

    private func applyCustomBackground(_ dataUrl: String?) {
        if let dataUrl {
            state.settings.customBg = dataUrl
            refreshCustomBgImage(from: dataUrl)
            saveNow()
            showToast("已更换自定义背景")
        } else {
            showToast("背景图片读取失败", isError: true)
        }
    }

    func clearCustomBackground() {
        state.settings.customBg = ""
        refreshCustomBgImage(from: "")
        saveNow()
        showToast("已恢复默认氛围背景")
    }

    func setAccountAvatar(_ imageData: Data) {
        Task.detached(priority: .userInitiated) { [weak self] in
            let dataUrl = Base64ImageHelper.compressToDataURL(imageData, maxSide: 256, quality: 0.82)
            await self?.applyAccountAvatar(dataUrl)
        }
    }

    private func applyAccountAvatar(_ dataUrl: String?) {
        if let dataUrl {
            state.account.avatar = dataUrl
            saveNow()
            showToast("已更新头像")
        } else {
            showToast("头像图片读取失败", isError: true)
        }
    }

    func clearAccountAvatar() {
        state.account.avatar = ""
        saveNow()
        showToast("已恢复默认文字头像")
    }

    func showToast(_ text: String, isError: Bool = false) {
        toastTask?.cancel()
        toast = ToastMessage(text: text, isError: isError)
        toastTask = Task {
            try? await Task.sleep(nanoseconds: 2_600_000_000)
            if !Task.isCancelled {
                toast = nil
            }
        }
    }

    // MARK: - 徽标统计（缓存计算结果，避免视图重绘时反复解析日期）

    private(set) var cachedLowStockCount: Int = 0
    private(set) var cachedExpiryAlertCounts: (expired: Int, soon: Int) = (0, 0)

    func recomputeBadgeCounts() {
        cachedLowStockCount = state.inventory.filter(\.isLowStock).count
        let warn = warnMinutes
        var expired = 0
        var soon = 0
        for batch in state.batches {
            switch DateHelper.expiryInfo(for: batch, warnMinutes: warn).status {
            case .expired: expired += 1
            case .soon: soon += 1
            case .ok, .invalid: break
            }
        }
        cachedExpiryAlertCounts = (expired, soon)
    }

    var lowStockCount: Int { cachedLowStockCount }

    var expiryAlertCounts: (expired: Int, soon: Int) { cachedExpiryAlertCounts }

    var expiredCount: Int { cachedExpiryAlertCounts.expired }

    var soonCount: Int { cachedExpiryAlertCounts.soon }

    var expiryAlertCount: Int { cachedExpiryAlertCounts.expired + cachedExpiryAlertCounts.soon }

    // MARK: - 配方 CRUD

    static let maxRevisions = 20

    func upsertRecipe(_ recipe: Recipe) {
        if let idx = state.recipes.firstIndex(where: { $0.id == recipe.id }) {
            var copy = recipe
            if copy.version == nil { copy.version = state.recipes[idx].version }
            if copy.revisions == nil { copy.revisions = state.recipes[idx].revisions }
            state.recipes[idx] = copy
            showToast("已更新配方「\(copy.name)」")
        } else {
            state.recipes.insert(recipe, at: 0)
            showToast("已添加配方「\(recipe.name)」")
        }
    }

    func saveRecipeNewVersion(_ updated: Recipe, note: String) {
        guard let idx = state.recipes.firstIndex(where: { $0.id == updated.id }) else {
            var fresh = updated
            fresh.version = 1
            upsertRecipe(fresh)
            return
        }
        let current = state.recipes[idx]
        let curVer = current.currentVersion
        let trimmedNote = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let snap = RecipeRevision(
            version: curVer,
            savedAt: DateHelper.formatDateTime(Date()),
            note: trimmedNote.isEmpty ? "保存 v\(curVer + 1) 前快照" : trimmedNote,
            source: "manual",
            name: current.name,
            category: current.category,
            size: current.size,
            ingredients: current.ingredients,
            steps: current.steps,
            variants: current.variants
        )
        var history = current.revisions ?? []
        history.insert(snap, at: 0)
        if history.count > Self.maxRevisions {
            history = Array(history.prefix(Self.maxRevisions))
        }
        var next = updated
        next.version = curVer + 1
        next.revisions = history
        state.recipes[idx] = next
        showToast("已保存新版本 v\(curVer + 1)")
    }

    func restoreRecipeRevision(recipeId: String, revisionId: String) {
        guard let idx = state.recipes.firstIndex(where: { $0.id == recipeId }) else { return }
        let current = state.recipes[idx]
        guard let rev = (current.revisions ?? []).first(where: { $0.id == revisionId }) else { return }
        let curVer = current.currentVersion
        let backup = RecipeRevision(
            version: curVer,
            savedAt: DateHelper.formatDateTime(Date()),
            note: "回滚至 v\(rev.version) 前备份",
            source: "restore",
            name: current.name,
            category: current.category,
            size: current.size,
            ingredients: current.ingredients,
            steps: current.steps,
            variants: current.variants
        )
        var history = current.revisions ?? []
        history.insert(backup, at: 0)
        if history.count > Self.maxRevisions {
            history = Array(history.prefix(Self.maxRevisions))
        }
        var next = current
        next.name = rev.name
        next.category = rev.category
        next.size = rev.size
        next.ingredients = rev.ingredients
        next.steps = rev.steps
        next.variants = rev.variants
        next.version = curVer + 1
        next.revisions = history
        state.recipes[idx] = next
        showToast("已回滚至 v\(rev.version)（当前 v\(curVer + 1)）")
    }

    func deleteRecipe(_ id: String) {
        state.recipes.removeAll { $0.id == id }
        showToast("已删除配方")
    }

    func toggleFavorite(_ id: String) {
        guard let idx = state.recipes.firstIndex(where: { $0.id == id }) else { return }
        state.recipes[idx].favorite.toggle()
        showToast(state.recipes[idx].favorite ? "已收藏配方" : "已取消收藏")
    }

    // MARK: - 配方快捷标签管理

    func addSnippet(_ raw: String, isIngredient: Bool) {
        var trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        if !trimmed.hasSuffix("：") && !trimmed.hasSuffix(":") {
            trimmed += "："
        }
        if isIngredient {
            guard !state.settings.ingredientSnippets.contains(trimmed) else {
                showToast("标签「\(trimmed)」已存在", isError: true)
                return
            }
            state.settings.ingredientSnippets.append(trimmed)
        } else {
            guard !state.settings.stepSnippets.contains(trimmed) else {
                showToast("标签「\(trimmed)」已存在", isError: true)
                return
            }
            state.settings.stepSnippets.append(trimmed)
        }
        showToast("已添加标签「\(trimmed)」")
    }

    func removeSnippet(_ tag: String, isIngredient: Bool) {
        if isIngredient {
            state.settings.ingredientSnippets.removeAll { $0 == tag }
        } else {
            state.settings.stepSnippets.removeAll { $0 == tag }
        }
        showToast("已删除标签「\(tag)」")
    }

    func renameSnippet(from oldTag: String, to rawNew: String, isIngredient: Bool) {
        var trimmed = rawNew.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            showToast("标签名称不能为空", isError: true)
            return
        }
        if !trimmed.hasSuffix("：") && !trimmed.hasSuffix(":") {
            trimmed += "："
        }
        if trimmed == oldTag { return }
        if isIngredient {
            guard !state.settings.ingredientSnippets.contains(trimmed) else {
                showToast("标签「\(trimmed)」已存在", isError: true)
                return
            }
            if let idx = state.settings.ingredientSnippets.firstIndex(of: oldTag) {
                state.settings.ingredientSnippets[idx] = trimmed
                showToast("已将「\(oldTag)」修改为「\(trimmed)」")
            }
        } else {
            guard !state.settings.stepSnippets.contains(trimmed) else {
                showToast("标签「\(trimmed)」已存在", isError: true)
                return
            }
            if let idx = state.settings.stepSnippets.firstIndex(of: oldTag) {
                state.settings.stepSnippets[idx] = trimmed
                showToast("已将「\(oldTag)」修改为「\(trimmed)」")
            }
        }
    }

    // MARK: - 仓库 CRUD

    func upsertInventory(_ item: InventoryItem) {
        if let idx = state.inventory.firstIndex(where: { $0.id == item.id }) {
            state.inventory[idx] = item
            showToast("已更新原料「\(item.name)」")
        } else {
            state.inventory.insert(item, at: 0)
            showToast("已添加原料「\(item.name)」")
        }
    }

    func adjustStock(id: String, delta: Double) {
        guard let idx = state.inventory.firstIndex(where: { $0.id == id }) else { return }
        let next = max(0, ((state.inventory[idx].qty + delta) * 100).rounded() / 100)
        state.inventory[idx].qty = next
    }

    func setStock(id: String, qty: Double) {
        guard let idx = state.inventory.firstIndex(where: { $0.id == id }) else { return }
        let next = max(0, (qty * 100).rounded() / 100)
        state.inventory[idx].qty = next
        showToast("已更新库存为 \(InventoryItem.formatNumber(next)) \(state.inventory[idx].unit)")
    }

    func deleteInventory(_ id: String) {
        state.inventory.removeAll { $0.id == id }
        showToast("已删除原料")
    }

    // MARK: - 仓库盘点记录（上限 30 条）

    static let maxStocktakeLogs = 30

    var stocktakeLogs: [StocktakeRecord] {
        state.stocktakeLogs ?? []
    }

    func addStocktakeLog(_ record: StocktakeRecord) {
        var logs = state.stocktakeLogs ?? []
        logs.insert(record, at: 0)
        if logs.count > Self.maxStocktakeLogs {
            logs = Array(logs.prefix(Self.maxStocktakeLogs))
        }
        state.stocktakeLogs = logs
    }

    func deleteStocktakeLog(_ id: String) {
        guard var logs = state.stocktakeLogs else { return }
        logs.removeAll { $0.id == id }
        state.stocktakeLogs = logs
        showToast("已删除盘点记录")
    }

    // MARK: - 效期批次 CRUD

    func upsertBatch(_ batch: ExpiryBatch) {
        if let idx = state.batches.firstIndex(where: { $0.id == batch.id }) {
            state.batches[idx] = batch
            showToast("已更新效期记录")
        } else {
            state.batches.insert(batch, at: 0)
            showToast("已记录效期批次")
        }
    }

    func deleteBatch(_ id: String) {
        state.batches.removeAll { $0.id == id }
        showToast("已核销/移除批次")
    }

    // MARK: - 备料 / SOP CRUD

    func upsertSop(_ doc: SopDoc) {
        var copy = doc
        copy.updatedAt = DateHelper.offsetDate(0)
        if let idx = state.sopDocs.firstIndex(where: { $0.id == copy.id }) {
            if copy.version == nil { copy.version = state.sopDocs[idx].version }
            if copy.revisions == nil { copy.revisions = state.sopDocs[idx].revisions }
            state.sopDocs[idx] = copy
            showToast("已更新备料「\(copy.title)」")
        } else {
            state.sopDocs.insert(copy, at: 0)
            showToast("已新增备料「\(copy.title)」")
        }
    }

    func saveSopNewVersion(_ updated: SopDoc, note: String) {
        guard let idx = state.sopDocs.firstIndex(where: { $0.id == updated.id }) else {
            var fresh = updated
            fresh.version = 1
            upsertSop(fresh)
            return
        }
        let current = state.sopDocs[idx]
        let curVer = current.currentVersion
        let trimmedNote = note.trimmingCharacters(in: .whitespacesAndNewlines)
        let snap = SopRevision(
            version: curVer,
            savedAt: DateHelper.formatDateTime(Date()),
            note: trimmedNote.isEmpty ? "保存 v\(curVer + 1) 前快照" : trimmedNote,
            source: "manual",
            title: current.title,
            category: current.category,
            storage: current.storage,
            shelfLife: current.shelfLife,
            vessel: current.vessel,
            utensils: current.utensils,
            summary: current.summary,
            content: current.content,
            tips: current.tips,
            yieldInfo: current.yieldInfo,
            variants: current.variants
        )
        var history = current.revisions ?? []
        history.insert(snap, at: 0)
        if history.count > Self.maxRevisions {
            history = Array(history.prefix(Self.maxRevisions))
        }
        var next = updated
        next.updatedAt = DateHelper.offsetDate(0)
        next.version = curVer + 1
        next.revisions = history
        state.sopDocs[idx] = next
        showToast("已保存备料新版本 v\(curVer + 1)")
    }

    func restoreSopRevision(docId: String, revisionId: String) {
        guard let idx = state.sopDocs.firstIndex(where: { $0.id == docId }) else { return }
        let current = state.sopDocs[idx]
        guard let rev = (current.revisions ?? []).first(where: { $0.id == revisionId }) else { return }
        let curVer = current.currentVersion
        let backup = SopRevision(
            version: curVer,
            savedAt: DateHelper.formatDateTime(Date()),
            note: "回滚至 v\(rev.version) 前备份",
            source: "restore",
            title: current.title,
            category: current.category,
            storage: current.storage,
            shelfLife: current.shelfLife,
            vessel: current.vessel,
            utensils: current.utensils,
            summary: current.summary,
            content: current.content,
            tips: current.tips,
            yieldInfo: current.yieldInfo,
            variants: current.variants
        )
        var history = current.revisions ?? []
        history.insert(backup, at: 0)
        if history.count > Self.maxRevisions {
            history = Array(history.prefix(Self.maxRevisions))
        }
        var next = current
        next.title = rev.title
        next.category = rev.category
        next.storage = rev.storage
        next.shelfLife = rev.shelfLife
        next.vessel = rev.vessel
        next.utensils = rev.utensils
        next.summary = rev.summary
        next.content = rev.content
        next.tips = rev.tips
        next.yieldInfo = rev.yieldInfo
        next.variants = rev.variants
        next.updatedAt = DateHelper.offsetDate(0)
        next.version = curVer + 1
        next.revisions = history
        state.sopDocs[idx] = next
        showToast("已回滚至 v\(rev.version)（当前 v\(curVer + 1)）")
    }

    func deleteSop(_ id: String) {
        state.sopDocs.removeAll { $0.id == id }
        showToast("已删除备料项")
    }

    // MARK: - 分类管理（增删改、重排、同步引用项）

    enum CategoryDomain {
        case recipe, inventory, prep
    }

    func categories(for domain: CategoryDomain) -> [String] {
        switch domain {
        case .recipe: return state.settings.recipeCategories
        case .inventory: return state.settings.inventoryCategories
        case .prep: return state.settings.prepCategories
        }
    }

    func addCategory(_ name: String, domain: CategoryDomain) {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        var list = categories(for: domain)
        guard !list.contains(trimmed) else {
            showToast("分类「\(trimmed)」已存在", isError: true)
            return
        }
        list.append(trimmed)
        setCategories(list, domain: domain)
        showToast("已新增分类「\(trimmed)」")
    }

    func renameCategory(from oldName: String, to newName: String, domain: CategoryDomain) {
        let trimmed = newName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, trimmed != oldName else { return }
        var list = categories(for: domain)
        guard !list.contains(trimmed) else {
            showToast("分类「\(trimmed)」已存在", isError: true)
            return
        }
        guard let idx = list.firstIndex(of: oldName) else { return }
        list[idx] = trimmed
        setCategories(list, domain: domain)
        switch domain {
        case .recipe:
            for i in state.recipes.indices where state.recipes[i].category == oldName {
                state.recipes[i].category = trimmed
            }
        case .inventory:
            for i in state.inventory.indices where state.inventory[i].category == oldName {
                state.inventory[i].category = trimmed
            }
        case .prep:
            for i in state.sopDocs.indices where state.sopDocs[i].category == oldName {
                state.sopDocs[i].category = trimmed
            }
        }
        showToast("已重命名为「\(trimmed)」")
    }

    func deleteCategory(_ name: String, domain: CategoryDomain) {
        var list = categories(for: domain)
        guard list.count > 1 else {
            showToast("至少保留一个分类", isError: true)
            return
        }
        list.removeAll { $0 == name }
        let fallback = list[0]
        setCategories(list, domain: domain)
        switch domain {
        case .recipe:
            for i in state.recipes.indices where state.recipes[i].category == name {
                state.recipes[i].category = fallback
            }
        case .inventory:
            for i in state.inventory.indices where state.inventory[i].category == name {
                state.inventory[i].category = fallback
            }
        case .prep:
            for i in state.sopDocs.indices where state.sopDocs[i].category == name {
                state.sopDocs[i].category = fallback
            }
        }
        showToast("已删除分类，原数据已迁至「\(fallback)」")
    }

    func moveCategories(from source: IndexSet, to destination: Int, domain: CategoryDomain) {
        var list = categories(for: domain)
        list.move(fromOffsets: source, toOffset: destination)
        setCategories(list, domain: domain)
    }

    private func setCategories(_ list: [String], domain: CategoryDomain) {
        switch domain {
        case .recipe: state.settings.recipeCategories = list
        case .inventory: state.settings.inventoryCategories = list
        case .prep: state.settings.prepCategories = list
        }
    }

    // MARK: - 备份导出 / 导入 / 合并 / 重置

    func exportJSONString(includePrinterSecret: Bool = false, includeCustomBg: Bool = true) -> String? {
        var exportState = state
        if !includePrinterSecret {
            exportState.settings.printer.ukey = ""
        }
        exportState.settings.ai.apiKey = ""
        if !includeCustomBg {
            exportState.settings.customBg = ""
        }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(exportState) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func importJSON(_ data: Data, merge: Bool) -> Bool {
        let maxImportBytes = 15 * 1024 * 1024
        guard data.count <= maxImportBytes else {
            showToast("备份文件过大（超过 15MB），请检查后重试", isError: true)
            return false
        }
        guard var incoming = try? JSONDecoder().decode(ShopState.self, from: data) else {
            showToast("备份文件格式无效", isError: true)
            return false
        }
        // 安全清洗：仅允许 HTTPS 打印机接口与合法 data:image 背景图
        let trimmedApiUrl = incoming.settings.printer.apiUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmedApiUrl.isEmpty,
           let parsedUrl = URL(string: trimmedApiUrl),
           parsedUrl.scheme?.lowercased() != "https" || (parsedUrl.host ?? "").isEmpty {
            incoming.settings.printer.apiUrl = "https://api.de.feieyun.com:443/Api/Open/"
        }
        let trimmedBg = incoming.settings.customBg.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmedBg.isEmpty && !trimmedBg.hasPrefix("data:image/") {
            incoming.settings.customBg = ""
        }
        if incoming.settings.printer.ukey.isEmpty {
            incoming.settings.printer.ukey = state.settings.printer.ukey
        }
        if !merge {
            state = incoming
            refreshCustomBgImage(from: incoming.settings.customBg)
            saveNow()
            showToast("已覆盖恢复备份数据")
            return true
        }
        let existingRecipeIds = Set(state.recipes.map(\.id))
        state.recipes.append(contentsOf: incoming.recipes.filter { !existingRecipeIds.contains($0.id) })

        let existingInvIds = Set(state.inventory.map(\.id))
        state.inventory.append(contentsOf: incoming.inventory.filter { !existingInvIds.contains($0.id) })

        let existingBatchIds = Set(state.batches.map(\.id))
        state.batches.append(contentsOf: incoming.batches.filter { !existingBatchIds.contains($0.id) })

        let existingSopIds = Set(state.sopDocs.map(\.id))
        state.sopDocs.append(contentsOf: incoming.sopDocs.filter { !existingSopIds.contains($0.id) })

        for cat in incoming.settings.recipeCategories where !state.settings.recipeCategories.contains(cat) {
            state.settings.recipeCategories.append(cat)
        }
        for cat in incoming.settings.inventoryCategories where !state.settings.inventoryCategories.contains(cat) {
            state.settings.inventoryCategories.append(cat)
        }
        for cat in incoming.settings.prepCategories where !state.settings.prepCategories.contains(cat) {
            state.settings.prepCategories.append(cat)
        }
        saveNow()
        showToast("已合并导入备份数据")
        return true
    }

    func resetDemoData() {
        var next = ShopState.defaultState
        next.settings.printer = state.settings.printer
        state = next
        refreshCustomBgImage(from: next.settings.customBg)
        saveNow()
        showToast("已重置为默认示范数据（保留打印机配置）")
    }

    // MARK: - 飞鹅云标签打印（SHA-1 签名 + 严格表单编码）

    func queryPrinterStatus() async -> (ok: Bool, message: String) {
        let p = trimmedPrinter(state.settings.printer)
        guard p.isConfigured else {
            return (false, "请先填写 USER、UKEY 和打印机 SN")
        }
        return await sendFeieyun(apiname: "Open_queryPrinterStatus", sn: p.sn, content: nil, times: nil, printer: p)
    }

    @discardableResult
    func printLabel(_ payload: LabelPrintPayload, copies: Int? = nil) async -> (ok: Bool, message: String) {
        let printer = trimmedPrinter(state.settings.printer)
        guard printer.isConfigured else {
            let msg = "请先在「我的 → 飞鹅云标签打印」填写 USER / UKEY / SN"
            showToast(msg, isError: true)
            return (false, msg)
        }
        let safeTitle = xmlEscape(payload.title)
        let safeStorage = xmlEscape(payload.storage)
        let safeExpiry = xmlEscape(payload.expiryText)
        let safeOpened = xmlEscape(payload.openedText)
        let safeFooter = xmlEscape(String(payload.footerText.prefix(18)))

        let lines = [
            "<DIRECTION>\(printer.direction)</DIRECTION>",
            "<TEXT x=\"16\" y=\"16\" font=\"12\" w=\"1\" h=\"1\" r=\"0\">\(safeTitle)</TEXT>",
            "<TEXT x=\"16\" y=\"56\" font=\"12\" w=\"1\" h=\"1\" r=\"0\">保存：\(safeStorage)</TEXT>",
            "<TEXT x=\"16\" y=\"92\" font=\"12\" w=\"1\" h=\"1\" r=\"0\">到期：\(safeExpiry)</TEXT>",
            "<TEXT x=\"16\" y=\"128\" font=\"12\" w=\"1\" h=\"1\" r=\"0\">开封：\(safeOpened)</TEXT>",
            "<TEXT x=\"16\" y=\"164\" font=\"12\" w=\"1\" h=\"1\" r=\"0\">\(safeFooter)</TEXT>"
        ]
        let times = max(1, copies ?? payload.defaultCopies)
        let result = await sendFeieyun(
            apiname: "Open_printLabelMsg",
            sn: printer.sn,
            content: lines.joined(separator: "\n"),
            times: times,
            printer: printer
        )
        showToast(result.ok ? "已发送打印任务（\(times) 份）" : result.message, isError: !result.ok)
        return result
    }

    @discardableResult
    func printBatchLabel(_ batch: ExpiryBatch, copiesOverride: Int? = nil) async -> (ok: Bool, message: String) {
        let payload = LabelPrintPayload.from(
            batch: batch,
            warnMinutes: state.settings.expiryWarningMinutes,
            storeName: state.account.storeName,
            copies: copiesOverride ?? state.settings.printer.copies
        )
        return await printLabel(payload, copies: copiesOverride)
    }

    @discardableResult
    func printTestLabel() async -> (ok: Bool, message: String) {
        let printer = trimmedPrinter(state.settings.printer)
        guard printer.isConfigured else {
            let msg = "请先填写 USER / UKEY / SN"
            showToast(msg, isError: true)
            return (false, msg)
        }
        let now = DateHelper.formatDateTime(Date())
        let lines = [
            "<SIZE>\(printer.paperWidth),\(printer.paperHeight)</SIZE>",
            "<DIRECTION>\(printer.direction)</DIRECTION>",
            "<TEXT x=\"16\" y=\"16\" font=\"12\" w=\"1\" h=\"1\" r=\"0\">Tea Space 测试贴</TEXT>",
            "<TEXT x=\"16\" y=\"56\" font=\"12\" w=\"1\" h=\"1\" r=\"0\">门店：\(xmlEscape(state.account.storeName))</TEXT>",
            "<TEXT x=\"16\" y=\"92\" font=\"12\" w=\"1\" h=\"1\" r=\"0\">时间：\(now)</TEXT>",
            "<TEXT x=\"16\" y=\"128\" font=\"12\" w=\"1\" h=\"1\" r=\"0\">规格：\(printer.paperWidth)x\(printer.paperHeight)mm</TEXT>"
        ]
        let result = await sendFeieyun(
            apiname: "Open_printLabelMsg",
            sn: printer.sn,
            content: lines.joined(separator: "\n"),
            times: 1,
            printer: printer
        )
        showToast(result.message, isError: !result.ok)
        return result
    }

    private func trimmedPrinter(_ p: PrinterSettings) -> PrinterSettings {
        var copy = p
        copy.apiUrl = p.apiUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        copy.user = p.user.trimmingCharacters(in: .whitespacesAndNewlines)
        copy.ukey = p.ukey.trimmingCharacters(in: .whitespacesAndNewlines)
        copy.sn = p.sn.trimmingCharacters(in: .whitespacesAndNewlines)
        return copy
    }

    private func sendFeieyun(
        apiname: String,
        sn: String,
        content: String?,
        times: Int?,
        printer: PrinterSettings
    ) async -> (ok: Bool, message: String) {
        guard let url = URL(string: printer.apiUrl.trimmingCharacters(in: .whitespacesAndNewlines)),
              url.scheme?.lowercased() == "https",
              !(url.host ?? "").isEmpty else {
            return (false, "打印机 API 地址必须为有效的 https:// 地址")
        }
        let stime = String(Int(Date().timeIntervalSince1970))
        let rawSig = printer.user + printer.ukey + stime
        let sig = Insecure.SHA1.hash(data: Data(rawSig.utf8)).map { String(format: "%02x", $0) }.joined()

        var pairs: [(String, String)] = [
            ("user", printer.user),
            ("stime", stime),
            ("sig", sig),
            ("apiname", apiname),
            ("sn", sn)
        ]
        if let content { pairs.append(("content", content)) }
        if let times { pairs.append(("times", String(times))) }

        let formBody = pairs
            .map { "\(formEncode($0.0))=\(formEncode($0.1))" }
            .joined(separator: "&")

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 12
        req.setValue("application/x-www-form-urlencoded; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = formBody.data(using: .utf8)

        do {
            let (data, response) = try await URLSession.shared.data(for: req)
            let httpStatus = (response as? HTTPURLResponse)?.statusCode ?? 0
            if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let ret = obj["ret"] as? Int {
                let msg = (obj["msg"] as? String) ?? ""
                let respData = (obj["data"] as? String) ?? ""
                if ret == 0 {
                    if apiname == "Open_queryPrinterStatus" {
                        return (true, respData.isEmpty ? "连接正常（返回 ok）" : "连接正常：\(respData)")
                    }
                    return (true, "已发送打印任务到飞鹅云")
                } else {
                    return (false, "飞鹅云返回错误（ret=\(ret)）：\(msg.isEmpty ? "请检查 USER/UKEY/SN 与 API 节点" : msg)")
                }
            } else {
                let rawText = String(data: data, encoding: .utf8) ?? ""
                return (false, "接口响应异常（HTTP \(httpStatus)）：\(String(rawText.prefix(80)))")
            }
        } catch {
            return (false, "网络请求失败：\(error.localizedDescription)")
        }
    }

    private func formEncode(_ s: String) -> String {
        var allowed = CharacterSet.alphanumerics
        allowed.insert(charactersIn: "-._*")
        return (s.addingPercentEncoding(withAllowedCharacters: allowed) ?? s)
            .replacingOccurrences(of: "%20", with: "+")
    }

    private func xmlEscape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
            .replacingOccurrences(of: "'", with: "&apos;")
    }

    // MARK: - 智能 AI 助手（本地结构化卡片 + 自然语言录入 + 可选云端 LLM）

    private func loadAIMessages() -> [ChatMessage] {
        guard let data = defaults.data(forKey: aiChatStorageKey),
              let decoded = try? JSONDecoder().decode([ChatMessage].self, from: data) else {
            return []
        }
        return Array(decoded.suffix(40))
    }

    func saveAIMessages() {
        let payload = Array(messages.suffix(40))
        if let data = try? JSONEncoder().encode(payload) {
            defaults.set(data, forKey: aiChatStorageKey)
        }
    }

    func clearAIChat() {
        messages = []
        aiLastRecipeId = nil
        defaults.removeObject(forKey: aiChatStorageKey)
        showToast("已清空对话记录")
    }

    /// 点击候选配方按钮时直接按配方 ID 展示详情卡片，避免再次走模糊搜索陷入循环
    func showRecipeInAI(_ recipe: Recipe) {
        let current = state.recipes.first(where: { $0.id == recipe.id }) ?? recipe
        let chosen = activeVariant(for: current).size
        aiLastRecipeId = current.id
        messages.append(ChatMessage(isUser: true, text: "\(current.name)怎么做？"))
        messages.append(ChatMessage(
            isUser: false,
            text: "找到配方【\(current.name)】· \(current.category)（可继续问“大杯呢？”切换规格）：",
            cards: [AIChatCard(type: "recipe", recipeId: current.id, size: chosen)],
            source: "local"
        ))
        saveAIMessages()
    }

    func sendAIMessage(_ query: String, attachment: AIAttachment? = nil) {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty || attachment != nil else { return }

        let userText: String
        if let att = attachment {
            userText = trimmed.isEmpty ? "已上传附件：\(att.name)\n请帮我提取里面的饮品配方" : "[\(att.name)] \(trimmed)"
        } else {
            userText = trimmed
        }
        messages.append(ChatMessage(isUser: true, text: userText))

        let aiCfg = state.settings.ai

        // 带附件场景：优先走云端多模态提取；离线时仅支持纯文本文档规则解析
        if let att = attachment {
            if aiCfg.isConfigured {
                let pendingId = UUID()
                messages.append(ChatMessage(id: pendingId, isUser: false, text: "正在识别附件「\(att.name)」中的配方信息…", source: "cloud", pending: true))
                Task {
                    let result = await extractRecipesWithCloudLLM(prompt: trimmed, attachment: att, config: aiCfg)
                    if let idx = messages.firstIndex(where: { $0.id == pendingId }) {
                        if result.ok && !result.cards.isEmpty {
                            let reply = result.text.isEmpty ? "已识别到 \(result.cards.count) 款配方，确认无误后点击「确认添加配方」入库：" : result.text
                            messages[idx] = ChatMessage(id: pendingId, isUser: false, text: reply, cards: result.cards, source: "cloud")
                        } else if result.ok {
                            messages[idx] = ChatMessage(id: pendingId, isUser: false, text: result.text.isEmpty ? "暂未在附件中识别到完整的饮品配方。" : result.text, source: "cloud")
                        } else {
                            if let textDoc = att.textContent, let localDraft = parseNaturalRecipeDraft(textDoc) {
                                messages[idx] = ChatMessage(
                                    id: pendingId,
                                    isUser: false,
                                    text: "云端识别失败（\(result.text)），已改用本地规则为你提取：",
                                    cards: [localDraft],
                                    source: "local"
                                )
                            } else {
                                messages[idx] = ChatMessage(
                                    id: pendingId,
                                    isUser: false,
                                    text: "识别失败：\(result.text)\n\n请检查左上角「AI 设置」中的 API Key、模型名称与网络。",
                                    source: "local"
                                )
                            }
                        }
                        saveAIMessages()
                    }
                }
                return
            }

            if let textDoc = att.textContent {
                if let localDraft = parseNaturalRecipeDraft(textDoc) {
                    messages.append(ChatMessage(
                        isUser: false,
                        text: "已从文档「\(att.name)」离线解析出配方草稿，确认后点击按钮入库（如需识别更复杂排版，可在左上角 AI 设置中启用云端模型）：",
                        cards: [localDraft],
                        source: "local"
                    ))
                } else {
                    messages.append(ChatMessage(
                        isUser: false,
                        text: "离线模式暂未在「\(att.name)」里识别到标准配方格式（建议包含“原料 / 步骤”或带单位配比）。你也可以在左上角「AI 设置」中配置 Gemini / OpenAI 模型以自动提取。",
                        source: "local"
                    ))
                }
                saveAIMessages()
                return
            }

            messages.append(ChatMessage(
                isUser: false,
                text: "图片和 PDF 需要云端多模态模型才能识别。\n\n请点击左上角设置按钮启用「云端大模型」（推荐 Google Gemini 或支持视觉的 OpenAI 兼容接口）后重新发送。",
                source: "local"
            ))
            saveAIMessages()
            return
        }

        let localRes = buildLocalAIResult(for: trimmed)
        let wantsDeep = matches(trimmed, anyOf: ["建议", "总结", "分析", "采购单", "话术", "怎么卖", "如何", "推荐", "规划", "培训"])
        let shouldTryCloud = aiCfg.isConfigured && (!localRes.matched || wantsDeep)

        if !shouldTryCloud {
            messages.append(ChatMessage(isUser: false, text: localRes.text, cards: localRes.cards, source: "local"))
            saveAIMessages()
            return
        }

        let pendingId = UUID()
        messages.append(ChatMessage(id: pendingId, isUser: false, text: "正在结合门店数据思考中…", source: "cloud", pending: true))

        Task {
            let result = await askCloudLLM(question: trimmed, config: aiCfg)
            if let idx = messages.firstIndex(where: { $0.id == pendingId }) {
                if result.ok {
                    messages[idx] = ChatMessage(id: pendingId, isUser: false, text: result.text, source: "cloud")
                } else {
                    messages[idx] = ChatMessage(
                        id: pendingId,
                        isUser: false,
                        text: "\(localRes.text)\n\n（云端模型暂不可用：\(result.text)）",
                        cards: localRes.cards,
                        source: "local"
                    )
                }
                saveAIMessages()
            }
        }
    }

    func switchAICardRecipeSize(messageId: UUID, cardId: UUID, recipeId: String, size: String) {
        selectedSizes[recipeId] = size
        if let mIdx = messages.firstIndex(where: { $0.id == messageId }),
           let cIdx = messages[mIdx].cards.firstIndex(where: { $0.id == cardId }) {
            messages[mIdx].cards[cIdx].size = size
            saveAIMessages()
        }
    }

    func confirmExpiryDraft(messageId: UUID, cardId: UUID) {
        guard let mIdx = messages.firstIndex(where: { $0.id == messageId }),
              let cIdx = messages[mIdx].cards.firstIndex(where: { $0.id == cardId }) else { return }
        let card = messages[mIdx].cards[cIdx]
        guard !card.done, let name = card.name, let expiryDate = card.expiryDate else { return }
        let batch = ExpiryBatch(
            name: name,
            storage: card.storage ?? "冷藏",
            expiryDate: expiryDate,
            expiryMode: card.expiryMode,
            shelfLifeValue: card.shelfLifeValue,
            shelfLifeUnit: card.shelfLifeUnit,
            note: "AI 快捷录入"
        )
        upsertBatch(batch)
        messages[mIdx].cards[cIdx].done = true
        saveAIMessages()
    }

    func confirmStockDraft(messageId: UUID, cardId: UUID) {
        guard let mIdx = messages.firstIndex(where: { $0.id == messageId }),
              let cIdx = messages[mIdx].cards.firstIndex(where: { $0.id == cardId }) else { return }
        let card = messages[mIdx].cards[cIdx]
        guard !card.done, let itemId = card.itemId, let nextQty = card.nextQty else { return }
        setStock(id: itemId, qty: nextQty)
        messages[mIdx].cards[cIdx].done = true
        saveAIMessages()
    }

    func dismissAICard(messageId: UUID, cardId: UUID) {
        guard let mIdx = messages.firstIndex(where: { $0.id == messageId }) else { return }
        messages[mIdx].cards.removeAll { $0.id == cardId }
        saveAIMessages()
    }

    func switchAIDraftRecipeSize(messageId: UUID, cardId: UUID, size: String) {
        guard let mIdx = messages.firstIndex(where: { $0.id == messageId }),
              let cIdx = messages[mIdx].cards.firstIndex(where: { $0.id == cardId }) else { return }
        messages[mIdx].cards[cIdx].size = size
        saveAIMessages()
    }

    func confirmRecipeDraft(messageId: UUID, cardId: UUID, categoryOverride: String? = nil) {
        guard let mIdx = messages.firstIndex(where: { $0.id == messageId }),
              let cIdx = messages[mIdx].cards.firstIndex(where: { $0.id == cardId }) else { return }
        let card = messages[mIdx].cards[cIdx]
        guard !card.done else { return }
        let name = (card.name ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let variants = (card.variants ?? []).filter { !$0.size.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
        guard !name.isEmpty, !variants.isEmpty else {
            showToast("配方草稿缺少名称或杯型规格", isError: true)
            return
        }
        let chosen = (categoryOverride ?? card.category ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let defaultCat = state.settings.recipeCategories.first ?? "经典奶茶"
        let category = chosen.isEmpty ? defaultCat : chosen
        if !state.settings.recipeCategories.contains(category) {
            state.settings.recipeCategories.append(category)
        }
        let primary = variants[0]
        let recipe = Recipe(
            id: "r_\(Int(Date().timeIntervalSince1970 * 1000))_\(Int.random(in: 100...999))",
            name: name,
            category: category,
            size: primary.size,
            favorite: false,
            ingredients: primary.ingredients,
            steps: primary.steps,
            variants: variants
        )
        upsertRecipe(recipe)
        messages[mIdx].cards[cIdx].done = true
        messages[mIdx].cards[cIdx].category = category
        messages[mIdx].cards[cIdx].categoryNeedsPick = false
        messages[mIdx].cards[cIdx].recipeId = recipe.id
        saveAIMessages()
    }

    private func buildLocalAIResult(for query: String) -> (text: String, cards: [AIChatCard], matched: Bool) {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        let low = q.lowercased()
        var cards: [AIChatCard] = []
        var textParts: [String] = []

        // A. 自然语言录入（支持一次粘贴多条文本配方）
        let recipeDrafts = parseNaturalRecipeDrafts(q)
        if !recipeDrafts.isEmpty {
            var outCards: [AIChatCard] = []
            var newNames: [String] = []
            var existingNames: [String] = []
            for draft in recipeDrafts {
                let draftName = (draft.name ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                if !draftName.isEmpty,
                   let existing = state.recipes.first(where: { $0.name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() == draftName }) {
                    let variants = resolvedVariants(for: existing)
                    let chosen = variants.first { $0.size == draft.size }?.size ?? activeVariant(for: existing).size
                    aiLastRecipeId = existing.id
                    existingNames.append(existing.name)
                    outCards.append(AIChatCard(type: "recipe", recipeId: existing.id, size: chosen))
                } else {
                    newNames.append(draft.name ?? "新配方")
                    outCards.append(draft)
                }
            }
            if recipeDrafts.count == 1 {
                if let existingName = existingNames.first {
                    return ("配方库中已存在【\(existingName)】，为你展示当前配方（如需另存请修改名称）：", outCards, true)
                }
                return ("配方库暂未收录【\(newNames.first ?? "新配方")】，已解析草稿，确认无误后点击「确认添加配方」入库：", outCards, true)
            }
            var summaryParts: [String] = ["已识别 \(recipeDrafts.count) 款配方"]
            if !newNames.isEmpty { summaryParts.append("可新增 \(newNames.count) 款（点击下方「确认添加配方」入库）") }
            if !existingNames.isEmpty { summaryParts.append("库内已有 \(existingNames.count) 款（\(existingNames.joined(separator: "、"))）") }
            return (summaryParts.joined(separator: "，") + "：", outCards, true)
        }
        if let expDraft = parseNaturalExpiryDraft(q) {
            return ("已为你解析效期记录，确认无误后点击下方按钮写入：", [expDraft], true)
        }
        if let stockDraft = parseNaturalStockDraft(q) {
            return ("已识别库存调整，确认后立即更新仓库：", [stockDraft], true)
        }

        // B. 追问上一款配方的杯型
        if let prevId = aiLastRecipeId,
           let prevRecipe = state.recipes.first(where: { $0.id == prevId }) {
            let variants = resolvedVariants(for: prevRecipe)
            if let hitVar = variants.first(where: {
                q == $0.size || q.contains("\($0.size)呢") || q.contains("换成\($0.size)") || q.contains("看\($0.size)")
            }) {
                selectedSizes[prevRecipe.id] = hitVar.size
                return (
                    "已切换到【\(prevRecipe.name)】\(hitVar.size)：",
                    [AIChatCard(type: "recipe", recipeId: prevRecipe.id, size: hitVar.size)],
                    true
                )
            }
        }

        // C. 多意图组合查询
        if matches(low, anyOf: ["效期", "过期", "临期", "到期", "保质", "快坏"]) {
            let warnMins = warnMinutes
            let warnLabel = DateHelper.formatWarnThreshold(warnMins)
            var expiredIds: [String] = []
            var soonIds: [String] = []
            for b in state.batches {
                let info = DateHelper.expiryInfo(for: b, warnMinutes: warnMins)
                if info.status == .expired { expiredIds.append(b.id) }
                else if info.status == .soon { soonIds.append(b.id) }
            }
            if expiredIds.isEmpty && soonIds.isEmpty {
                textParts.append("效期状态良好：共 \(state.batches.count) 条记录，暂无已过期或临期（≤\(warnLabel)）原料。")
            } else {
                var sum: [String] = []
                if !expiredIds.isEmpty { sum.append("已过期 \(expiredIds.count) 项") }
                if !soonIds.isEmpty { sum.append("临期 \(soonIds.count) 项") }
                textParts.append("效期预警：\(sum.joined(separator: "，"))（阈值 ≤\(warnLabel)）。")
                cards.append(AIChatCard(type: "expiry", expiredIds: expiredIds, soonIds: soonIds))
            }
        }

        if matches(low, anyOf: ["缺货", "补货", "库存", "仓库", "进货", "不够", "买什么", "采购"]) {
            let lowItems = state.inventory.filter(\.isLowStock)
            if lowItems.isEmpty {
                textParts.append("仓库状态充足：共 \(state.inventory.count) 种原料均高于警戒值，暂时无需补货。")
            } else {
                textParts.append("共有 \(lowItems.count) 项原料偏低，建议及时补货：")
                cards.append(AIChatCard(type: "stock", itemIds: lowItems.map(\.id)))
            }
        }

        if matches(low, anyOf: ["收藏", "喜欢", "常用", "星标", "红心"]) {
            let favs = state.recipes.filter(\.favorite)
            if favs.isEmpty {
                textParts.append("你还没有收藏任何配方。在「配方」页点击爱心图标即可收藏。")
            } else {
                textParts.append("你已收藏 \(favs.count) 款配方：")
                cards.append(AIChatCard(type: "recipeList", title: "已收藏配方", recipeIds: favs.map(\.id)))
            }
        }

        if matches(low, anyOf: ["打印", "飞鹅", "贴纸", "标签", "小票"]) {
            let cfg = state.settings.printer
            textParts.append(cfg.isConfigured
                ? "飞鹅标签打印机已配置（SN：\(cfg.sn)，\(cfg.paperWidth)×\(cfg.paperHeight)mm，默认 \(cfg.copies) 份）。"
                : "飞鹅标签打印机尚未配置，请到「我的 → 打印与 AI → 飞鹅云标签打印」填写 USER / UKEY / SN。")
        }

        if matches(low, anyOf: ["统计", "概况", "汇总", "总览", "多少"]) {
            let favCount = state.recipes.filter(\.favorite).count
            let lowCount = state.inventory.filter(\.isLowStock).count
            let alertCount = expiryAlertCount
            textParts.append("当前门店数据总览：\n• 配方：\(state.recipes.count) 款（收藏 \(favCount) 款）\n• 仓库原料：\(state.inventory.count) 种（需补货 \(lowCount) 项）\n• 效期批次：\(state.batches.count) 条（临期/过期 \(alertCount) 项）\n• 备料：\(state.sopDocs.count) 项")
        }

        if !textParts.isEmpty || !cards.isEmpty {
            return (textParts.joined(separator: "\n\n"), cards, true)
        }

        // D. 加权搜索配方（名称包含关键词时返回全部匹配项）
        let cleanedQuery = q.replacingOccurrences(
            of: #"(怎么做|怎么|配方|配比|制作|步骤|做法|有哪些|有没有|帮我|请问|搜索|查一下|看看|一下|查|找|的|了|吗|呢|[?？!！。，,、；;]+|\s+)"#,
            with: "",
            options: .regularExpression
        )
        let nameKey = (cleanedQuery.isEmpty ? q : cleanedQuery).lowercased()

        let exactMatch = state.recipes.first {
            $0.name.lowercased().trimmingCharacters(in: .whitespaces) == low
            || (!nameKey.isEmpty && $0.name.lowercased().trimmingCharacters(in: .whitespaces) == nameKey)
        }
        if let exact = exactMatch {
            let variants = resolvedVariants(for: exact)
            let chosen = variants.first { q.contains($0.size) }?.size ?? activeVariant(for: exact).size
            aiLastRecipeId = exact.id
            return (
                "找到配方【\(exact.name)】· \(exact.category)（可继续问“大杯呢？”切换规格）：",
                [AIChatCard(type: "recipe", recipeId: exact.id, size: chosen)],
                true
            )
        }

        let nameMatches = state.recipes.filter {
            !nameKey.isEmpty && $0.name.lowercased().contains(nameKey)
        }
        if nameMatches.count == 1, let single = nameMatches.first {
            let variants = resolvedVariants(for: single)
            let chosen = variants.first { q.contains($0.size) }?.size ?? activeVariant(for: single).size
            aiLastRecipeId = single.id
            return (
                "找到配方【\(single.name)】· \(single.category)（可继续问“大杯呢？”切换规格）：",
                [AIChatCard(type: "recipe", recipeId: single.id, size: chosen)],
                true
            )
        } else if nameMatches.count > 1 {
            return (
                "找到 \(nameMatches.count) 款名称包含「\(cleanedQuery.isEmpty ? q : cleanedQuery)」的配方：",
                [AIChatCard(type: "recipeList", title: "匹配配方（\(nameMatches.count)）", recipeIds: nameMatches.map(\.id))],
                true
            )
        }

        let scoredRecipes: [(recipe: Recipe, score: Double)] = state.recipes.compactMap { r in
            let vs = resolvedVariants(for: r)
            let best = max(
                scoreMatch(q, target: r.name),
                scoreMatch(q, target: r.category) * 0.6,
                vs.map { scoreMatch(q, target: $0.ingredients) * 0.5 }.max() ?? 0,
                vs.map { scoreMatch(q, target: $0.steps) * 0.4 }.max() ?? 0
            )
            return best >= 24 ? (r, best) : nil
        }.sorted { $0.score > $1.score }

        if let top = scoredRecipes.first, top.score >= 55, scoredRecipes.count == 1 {
            let variants = resolvedVariants(for: top.recipe)
            let chosen = variants.first { q.contains($0.size) }?.size ?? activeVariant(for: top.recipe).size
            aiLastRecipeId = top.recipe.id
            return (
                "找到配方【\(top.recipe.name)】· \(top.recipe.category)（可继续问“大杯呢？”切换规格）：",
                [AIChatCard(type: "recipe", recipeId: top.recipe.id, size: chosen)],
                true
            )
        }

        // E. 加权搜索备料
        let scoredDocs: [(doc: SopDoc, score: Double)] = state.sopDocs.compactMap { doc in
            let vText = doc.variants.map { "\($0.size) \($0.ingredients) \($0.yieldInfo)" }.joined(separator: " ")
            let best = max(
                scoreMatch(q, target: doc.title),
                scoreMatch(q, target: doc.category) * 0.7,
                scoreMatch(q, target: "\(doc.summary) \(doc.content) \(doc.tips) \(vText)") * 0.45
            )
            return best >= 30 ? (doc, best) : nil
        }.sorted { $0.score > $1.score }

        if let hitDoc = scoredDocs.first?.doc, scoredRecipes.isEmpty {
            var parts: [String] = ["【备料 · \(hitDoc.category)】\(hitDoc.title)"]
            let meta = [hitDoc.storage, hitDoc.shelfLife.isEmpty ? "" : "保质期：\(hitDoc.shelfLife)"].filter { !$0.isEmpty }.joined(separator: " · ")
            if !meta.isEmpty { parts.append(meta) }
            if !hitDoc.variants.isEmpty {
                let av = hitDoc.variants.first { $0.size == selectedPortions[hitDoc.id] } ?? hitDoc.variants[0]
                parts.append("\n原料配比（\(av.size)）：\n\(av.ingredients)")
                if !av.yieldInfo.isEmpty { parts.append("\n参考杯量：\n\(av.yieldInfo)") }
            }
            if !hitDoc.content.isEmpty { parts.append("\n\(hitDoc.content)") }
            if !hitDoc.tips.isEmpty { parts.append("\n注意事项：\n\(hitDoc.tips)") }
            return (parts.joined(separator: "\n"), [], true)
        }

        if !scoredRecipes.isEmpty {
            return (
                "找到 \(scoredRecipes.count) 款相关配方：",
                [AIChatCard(type: "recipeList", title: "相关配方（\(scoredRecipes.count)）", recipeIds: scoredRecipes.map(\.recipe.id))],
                true
            )
        }

        return (
            "离线助手暂未找到与「\(q)」直接匹配的数据。\n\n你可以试试：\n• 今天哪些快过期？\n• 哪些原料需要补货？\n• 开封一盒鲜牛奶，明天过期\n• 黑糖珍珠少了 2 袋",
            [],
            false
        )
    }

    private func splitGluedTitleLine(_ line: String) -> (String, String)? {
        let s = line.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty, s.contains("：") || s.contains(":") else { return nil }
        let patterns = [
            #"^(.+[：:].*?)\s+([^\s：:→。；;（(]{2,24}[（(][^）)]+[）)])\s*$"#,
            #"^(.+[：:].*?)\s+([^\s：:→。；;｜|]{2,20}\s*[｜|]\s*[^\s：:→。；;]{1,10})\s*$"#,
            #"^(.+[：:].*?)\s+([^\s：:→。；;]{2,20})\s*$"#
        ]
        for pat in patterns {
            if let rx = try? NSRegularExpression(pattern: pat),
               let m = rx.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)),
               let r1 = Range(m.range(at: 1), in: s),
               let r2 = Range(m.range(at: 2), in: s) {
                let left = String(s[r1]).trimmingCharacters(in: .whitespacesAndNewlines)
                let right = String(s[r2]).trimmingCharacters(in: .whitespacesAndNewlines)
                if !left.isEmpty && !right.isEmpty {
                    return (left, right)
                }
            }
        }
        return nil
    }

    private func normalizeSingleLineRecipeText(_ raw: String) -> String {
        var text = raw.replacingOccurrences(of: "\r\n", with: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
        let existingLines = text
            .split(separator: "\n", omittingEmptySubsequences: false)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
        if existingLines.count >= 3 { return text }
        let hasCue = matches(text, anyOf: ["原料配比", "原料", "配料", "配比", "用料", "食材", "制作步骤", "步骤", "做法"])
        let hasColon = text.contains("：") || text.contains(":")
        guard hasCue && hasColon else { return text }
        if let rx1 = try? NSRegularExpression(pattern: #"\s+(原料配比|制作步骤|原料|配料|配比|用料|食材|步骤|做法)([：:]?)\s+"#) {
            text = rx1.stringByReplacingMatches(in: text, range: NSRange(text.startIndex..., in: text), withTemplate: "\n$1$2\n")
        }
        if let rx2 = try? NSRegularExpression(pattern: #"\s+([^\s：:]{1,12}[：:])"#) {
            text = rx2.stringByReplacingMatches(in: text, range: NSRange(text.startIndex..., in: text), withTemplate: "\n$1")
        }
        return text
    }

    private func parseNaturalRecipeDrafts(_ raw: String) -> [AIChatCard] {
        let normalized = normalizeSingleLineRecipeText(raw)
        let rawLines = normalized
            .split(separator: "\n", omittingEmptySubsequences: false)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
        guard rawLines.count >= 2 else { return [] }

        let headerPattern = #"^(原料|配料|配比|原料配比|用料|食材)[：:]?$"#
        var lines: [String] = []
        for i in 0..<rawLines.count {
            let cur = rawLines[i]
            let next = (i + 1 < rawLines.count) ? rawLines[i + 1] : ""
            if !next.isEmpty,
               next.range(of: headerPattern, options: .regularExpression) != nil,
               cur.contains("：") || cur.contains(":"),
               let split = splitGluedTitleLine(cur) {
                lines.append(split.0)
                lines.append(split.1)
                continue
            }
            lines.append(cur)
        }

        let headerIndices = lines.indices.filter {
            lines[$0].range(of: headerPattern, options: .regularExpression) != nil
        }
        var starts: [Int] = []
        for idx in headerIndices where idx > 0 {
            let prev = lines[idx - 1]
            let looksLikeStep = prev.range(of: #"^\d+[\.、\)）]"#, options: .regularExpression) != nil
            if !looksLikeStep && prev.count <= 36 && !prev.contains("：") && !prev.contains(":") {
                starts.append(idx - 1)
            }
        }
        if starts.count >= 2 {
            var cards: [AIChatCard] = []
            for i in 0..<starts.count {
                let s = starts[i]
                let e = (i + 1 < starts.count) ? starts[i + 1] : lines.count
                let chunk = lines[s..<e].joined(separator: "\n")
                if let draft = parseNaturalRecipeDraft(chunk) {
                    cards.append(draft)
                }
            }
            if !cards.isEmpty { return cards }
        }
        return parseNaturalRecipeDraft(lines.joined(separator: "\n")).map { [$0] } ?? []
    }

    private func parseNaturalRecipeDraft(_ raw: String) -> AIChatCard? {
        let normalized = normalizeSingleLineRecipeText(raw)
        let lines = normalized
            .split(separator: "\n", omittingEmptySubsequences: false)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
        guard lines.count >= 2 else { return nil }

        let full = lines.joined(separator: "\n")
        let hasRecipeCue = matches(full, anyOf: ["原料", "配料", "配方", "配比", "步骤", "做法", "制作"])
        let unitRegex = try? NSRegularExpression(pattern: #"\d+(?:\.\d+)?\s*(ml|ML|mL|g|G|克|毫升|泵|勺|片|颗|粒|份|oz|OZ|cc)"#)
        let unitMatches = unitRegex?.numberOfMatches(in: full, range: NSRange(full.startIndex..., in: full)) ?? 0
        guard hasRecipeCue || unitMatches >= 2 else { return nil }

        var name = ""
        var category = ""
        var categoryMatched = false
        if let hitCat = state.settings.recipeCategories.first(where: { full.contains($0) }) {
            category = hitCat
            categoryMatched = true
        }
        var size = "中杯"
        var ingredients: [String] = []
        var steps: [String] = []
        var mode = "ing"

        let sizeHintRegex = try? NSRegularExpression(pattern: #"(中杯|大杯|超大杯|霸王杯|标准杯|常规杯|热饮|冰饮)"#)
        let stripHeaderRegex = try? NSRegularExpression(pattern: #"^(配方名称|饮品名称|配方|名称|品名)\s*[:：]\s*"#)
        let stripCatRegex = try? NSRegularExpression(pattern: #"^(分类|系列|类别)\s*[:：]\s*"#)
        let stripSizeRegex = try? NSRegularExpression(pattern: #"^(杯型|规格)\s*[:：]\s*"#)

        func stripRegex(_ rx: NSRegularExpression?, _ text: String) -> String {
            guard let rx else { return text }
            return rx.stringByReplacingMatches(in: text, range: NSRange(text.startIndex..., in: text), withTemplate: "")
        }

        for (idx, line) in lines.enumerated() {
            if line.range(of: #"^(分类|系列|类别)\s*[:：]"#, options: .regularExpression) != nil {
                let c = stripRegex(stripCatRegex, line).trimmingCharacters(in: .whitespacesAndNewlines)
                if !c.isEmpty {
                    category = c
                    categoryMatched = true
                }
                continue
            }
            if line.range(of: #"^(杯型|规格)\s*[:：]"#, options: .regularExpression) != nil {
                let sz = stripRegex(stripSizeRegex, line).trimmingCharacters(in: .whitespacesAndNewlines)
                if !sz.isEmpty { size = sz }
                continue
            }
            if line.range(of: #"^(原料|配料|配比|原料配比|用料|食材)[：:]?$"#, options: .regularExpression) != nil {
                mode = "ing"
                continue
            }
            if line.range(of: #"^(步骤|制作步骤|做法|制作|操作)[：:]?$"#, options: .regularExpression) != nil {
                mode = "step"
                continue
            }
            if idx == 0 && name.isEmpty {
                var candidate = stripRegex(stripHeaderRegex, line)
                    .replacingOccurrences(of: "【", with: "")
                    .replacingOccurrences(of: "】", with: "")
                    .replacingOccurrences(of: "《", with: "")
                    .replacingOccurrences(of: "》", with: "")
                    .replacingOccurrences(of: "「", with: "")
                    .replacingOccurrences(of: "」", with: "")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                if let m = sizeHintRegex?.firstMatch(in: candidate, range: NSRange(candidate.startIndex..., in: candidate)),
                   let r = Range(m.range(at: 1), in: candidate) {
                    size = String(candidate[r])
                    candidate = candidate.replacingOccurrences(of: String(candidate[r]), with: "")
                }
                candidate = candidate.trimmingCharacters(in: CharacterSet(charactersIn: " ·-—｜|/:："))
                if candidate.hasPrefix("(") && candidate.hasSuffix(")") {
                    candidate = String(candidate.dropFirst().dropLast()).trimmingCharacters(in: .whitespacesAndNewlines)
                } else if candidate.hasPrefix("（") && candidate.hasSuffix("）") {
                    candidate = String(candidate.dropFirst().dropLast()).trimmingCharacters(in: .whitespacesAndNewlines)
                }
                let looksLikeIng = (unitRegex?.firstMatch(in: line, range: NSRange(line.startIndex..., in: line)) != nil) && line.count < 24
                if !candidate.isEmpty && candidate.count <= 32 && !looksLikeIng {
                    name = candidate
                    continue
                }
            }
            let stepPrefix = line.range(of: #"^\d+[\.、\)）]\s*"#, options: .regularExpression) != nil
            if mode == "step" || stepPrefix {
                mode = "step"
                steps.append(line)
            } else {
                ingredients.append(line)
            }
        }

        if name.isEmpty {
            name = "未命名配方"
        }
        guard !ingredients.isEmpty || !steps.isEmpty else { return nil }

        let variant = CupVariant(
            size: size,
            ingredients: ingredients.joined(separator: "\n"),
            steps: steps.joined(separator: "\n")
        )
        return AIChatCard(
            type: "recipeDraft",
            size: variant.size,
            name: name,
            category: categoryMatched ? category : "",
            categoryNeedsPick: !categoryMatched,
            variants: [variant],
            done: false
        )
    }

    private func extractRecipesFromJsonText(_ rawText: String) -> [AIChatCard] {
        var cleaned = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        if let start = cleaned.range(of: "```json") {
            cleaned = String(cleaned[start.upperBound...])
            if let end = cleaned.range(of: "```") { cleaned = String(cleaned[..<end.lowerBound]) }
        } else if let start = cleaned.range(of: "```") {
            cleaned = String(cleaned[start.upperBound...])
            if let end = cleaned.range(of: "```") { cleaned = String(cleaned[..<end.lowerBound]) }
        }
        cleaned = cleaned.trimmingCharacters(in: .whitespacesAndNewlines)

        func parseJSON(_ s: String) -> Any? {
            guard let d = s.data(using: .utf8) else { return nil }
            return try? JSONSerialization.jsonObject(with: d)
        }

        var obj = parseJSON(cleaned)
        if obj == nil, let l = cleaned.firstIndex(of: "{"), let r = cleaned.lastIndex(of: "}"), l < r {
            obj = parseJSON(String(cleaned[l...r]))
        }
        if obj == nil, let l = cleaned.firstIndex(of: "["), let r = cleaned.lastIndex(of: "]"), l < r {
            obj = parseJSON(String(cleaned[l...r]))
        }
        guard let root = obj else { return [] }

        let arr: [[String: Any]]
        if let dict = root as? [String: Any], let recipes = dict["recipes"] as? [[String: Any]] {
            arr = recipes
        } else if let dict = root as? [String: Any], dict["name"] != nil {
            arr = [dict]
        } else if let list = root as? [[String: Any]] {
            arr = list
        } else {
            return []
        }

        let defaultCat = state.settings.recipeCategories.first ?? "经典奶茶"
        var cards: [AIChatCard] = []
        for item in arr {
            let name = ((item["name"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !name.isEmpty else { continue }
            let rawCat = ((item["category"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let category = rawCat.isEmpty ? defaultCat : rawCat
            var variants: [CupVariant] = []
            if let vArr = item["variants"] as? [[String: Any]] {
                for v in vArr {
                    let sz = ((v["size"] as? String) ?? "大杯").trimmingCharacters(in: .whitespacesAndNewlines)
                    let ing = ((v["ingredients"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    let st = ((v["steps"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    if !ing.isEmpty || !st.isEmpty {
                        variants.append(CupVariant(size: sz.isEmpty ? "大杯" : sz, ingredients: ing, steps: st))
                    }
                }
            }
            if variants.isEmpty {
                let sz = ((item["size"] as? String) ?? "大杯").trimmingCharacters(in: .whitespacesAndNewlines)
                let ing = ((item["ingredients"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                let st = ((item["steps"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                if !ing.isEmpty || !st.isEmpty {
                    variants.append(CupVariant(size: sz.isEmpty ? "大杯" : sz, ingredients: ing, steps: st))
                }
            }
            guard !variants.isEmpty else { continue }
            cards.append(AIChatCard(
                type: "recipeDraft",
                size: variants[0].size,
                name: name,
                category: category,
                variants: variants,
                done: false
            ))
        }
        return cards
    }

    private func extractRecipesWithCloudLLM(prompt: String, attachment: AIAttachment, config: AISettings) async -> (ok: Bool, text: String, cards: [AIChatCard]) {
        let cats = state.settings.recipeCategories.joined(separator: "、")
        let instruction = """
        你是奶茶店配方录入助手。请从用户提供的图片、PDF 或文本中提取所有饮品配方，并严格只返回如下 JSON（不要附加 Markdown 解释）：
        {"recipes":[{"name":"饮品名","category":"分类（优先从：\(cats) 中选择）","variants":[{"size":"中杯/大杯/霸王杯等","ingredients":"每行一项原料及用量，用\\n分隔","steps":"每行一步制作步骤，用\\n分隔"}]}]}
        要求：保留准确数字与单位（ml/g/泵/勺等）；若只有一种杯型则 variants 仅含 1 项；未提及步骤时 steps 留空字符串。若附件中完全没有饮品配方，返回 {"recipes":[]}。
        \(prompt.isEmpty ? "" : "\n用户补充说明：\(prompt)")
        """

        let key = config.apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        let model = config.model.trimmingCharacters(in: .whitespacesAndNewlines)
        let baseUrl = config.apiUrl.trimmingCharacters(in: .whitespacesAndNewlines)

        if config.provider != "gemini" && attachment.isPdf {
            return (false, "当前 OpenAI 兼容接口不支持直接解析 PDF，请切换为 Google Gemini 或上传图片/文本文件", [])
        }

        guard let url: URL = {
            if config.provider == "gemini" {
                let trimmed = baseUrl.hasSuffix("/") ? String(baseUrl.dropLast()) : baseUrl
                var comps = URLComponents(string: "\(trimmed)/\(model):generateContent")
                comps?.queryItems = [URLQueryItem(name: "key", value: key)]
                return comps?.url
            }
            return URL(string: baseUrl)
        }(), url.scheme?.lowercased() == "https" else {
            return (false, "API 地址无效（需要 HTTPS）", [])
        }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 35
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")

        let bodyObj: [String: Any]
        if config.provider == "gemini" {
            var parts: [[String: Any]] = [["text": instruction]]
            if let b64 = attachment.base64, (attachment.isImage || attachment.isPdf) {
                parts.append(["inlineData": ["mimeType": attachment.mimeType, "data": b64]])
            } else if let text = attachment.textContent {
                parts.append(["text": "文档内容（\(attachment.name)）：\n\(String(text.prefix(12000)))"])
            }
            bodyObj = [
                "contents": [["role": "user", "parts": parts]],
                "generationConfig": ["temperature": 0.1, "responseMimeType": "application/json"]
            ]
        } else {
            req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
            var contentArr: [[String: Any]] = [["type": "text", "text": instruction]]
            if let b64 = attachment.base64, attachment.isImage {
                contentArr.append(["type": "image_url", "image_url": ["url": "data:\(attachment.mimeType);base64,\(b64)"]])
            } else if let text = attachment.textContent {
                contentArr.append(["type": "text", "text": "文档内容（\(attachment.name)）：\n\(String(text.prefix(12000)))"])
            }
            bodyObj = [
                "model": model,
                "messages": [["role": "user", "content": contentArr]],
                "temperature": 0.1
            ]
        }
        req.httpBody = try? JSONSerialization.data(withJSONObject: bodyObj)

        do {
            let (data, response) = try await URLSession.shared.data(for: req)
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                var rawText = ""
                if config.provider == "gemini",
                   let cands = json["candidates"] as? [[String: Any]],
                   let content = cands.first?["content"] as? [String: Any],
                   let parts = content["parts"] as? [[String: Any]] {
                    rawText = parts.compactMap { $0["text"] as? String }.joined()
                } else if config.provider != "gemini",
                          let choices = json["choices"] as? [[String: Any]],
                          let msg = choices.first?["message"] as? [String: Any],
                          let text = msg["content"] as? String {
                    rawText = text
                }
                if !rawText.isEmpty && (200...299).contains(code) {
                    let cards = extractRecipesFromJsonText(rawText)
                    if cards.isEmpty {
                        return (true, "未在附件中识别到完整配方，请确认内容清晰或补充说明。", [])
                    }
                    return (true, "已识别出 \(cards.count) 款配方，确认无误后点击「确认添加配方」入库：", cards)
                }
                if let err = json["error"] as? [String: Any], let msg = err["message"] as? String {
                    return (false, msg, [])
                }
            }
            return (false, "HTTP \(code)", [])
        } catch {
            return (false, error.localizedDescription, [])
        }
    }

    private func parseNaturalExpiryDraft(_ q: String) -> AIChatCard? {
        guard matches(q, anyOf: ["开封", "新增效期", "记录效期", "贴标", "到期", "过期", "打烊", "保质"]),
              !matches(q, anyOf: ["哪些", "什么", "查", "看看", "有没有", "多少", "怎么", "?", "？"]) else {
            return nil
        }
        var mode: ExpiryMode = .duration
        var value = 24
        var unit: ShelfLifeUnit = .hour
        if matches(q, anyOf: ["当天打烊", "今晚打烊", "打烊"]) {
            mode = .closing
        } else if q.contains("后天") {
            value = 2; unit = .day
        } else if q.contains("明天") {
            value = 1; unit = .day
        } else if let regex = try? NSRegularExpression(pattern: #"(\d+)\s*(分钟|分|小时|天)"#),
                  let m = regex.firstMatch(in: q, range: NSRange(q.startIndex..., in: q)),
                  let r1 = Range(m.range(at: 1), in: q),
                  let r2 = Range(m.range(at: 2), in: q) {
            value = max(1, Int(q[r1]) ?? 1)
            let u = String(q[r2])
            unit = u.hasPrefix("分") ? .minute : (u == "小时" ? .hour : .day)
        } else if !q.contains("开封") {
            return nil
        }

        var storage = "冷藏"
        if q.contains("冷冻") { storage = "冷冻" }
        else if q.contains("保温") { storage = "常温保温" }
        else if q.contains("常温") { storage = "常温" }
        else if q.contains("阴凉") || q.contains("干燥") { storage = "阴凉干燥" }

        var cleaned = q
        let stripPatterns = [
            #"^(帮我|请)?\s*(记录|新增|添加|记一下)?\s*(效期|开封了?|开了一?[盒瓶袋桶罐包个份]?|贴标)?\s*"#,
            #"\d+\s*(分钟|分|小时|天)(后|内)?(过期|到期)?"#,
            #"(当天打烊|今晚打烊|打烊|后天|明天)(过期|到期)?"#,
            #"(冷冻|常温保温|保温|常温|阴凉干燥|冷藏)"#,
            #"[，,。；;：:]+"#
        ]
        for pat in stripPatterns {
            if let rx = try? NSRegularExpression(pattern: pat) {
                cleaned = rx.stringByReplacingMatches(in: cleaned, range: NSRange(cleaned.startIndex..., in: cleaned), withTemplate: " ")
            }
        }
        cleaned = cleaned.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        guard cleaned.count >= 2 else { return nil }

        let computed = DateHelper.computeExpiry(mode: mode, value: value, unit: unit)
        return AIChatCard(
            type: "expiryDraft",
            name: cleaned,
            storage: storage,
            expiryMode: computed.mode,
            shelfLifeValue: computed.value,
            shelfLifeUnit: computed.unit,
            expiryDate: computed.expiryDate,
            displayExpiry: computed.display
        )
    }

    private func parseNaturalStockDraft(_ q: String) -> AIChatCard? {
        guard !matches(q, anyOf: ["哪些", "什么", "查", "看看", "有没有", "多少", "需要补", "?", "？"]),
              let item = state.inventory.first(where: { q.lowercased().contains($0.name.lowercased()) }) else {
            return nil
        }
        func firstNum(_ pattern: String) -> Double? {
            guard let rx = try? NSRegularExpression(pattern: pattern),
                  let m = rx.firstMatch(in: q, range: NSRange(q.startIndex..., in: q)),
                  let r = Range(m.range(at: 1), in: q) else { return nil }
            return Double(q[r])
        }
        if let v = firstNum(#"(?:少了?|用了?|消耗了?|减了?|减少|-)\s*([0-9]+(?:\.[0-9]+)?)"#) {
            let next = max(0, ((item.qty - v) * 100).rounded() / 100)
            return AIChatCard(type: "stockDraft", name: item.name, itemId: item.id, unit: item.unit, prevQty: item.qty, nextQty: next, opLabel: "减少 \(InventoryItem.formatNumber(v))\(item.unit)")
        }
        if let v = firstNum(#"(?:加了?|多了?|补了?|进了?|进货|入库|增加|\+)\s*([0-9]+(?:\.[0-9]+)?)"#) {
            let next = max(0, ((item.qty + v) * 100).rounded() / 100)
            return AIChatCard(type: "stockDraft", name: item.name, itemId: item.id, unit: item.unit, prevQty: item.qty, nextQty: next, opLabel: "入库 +\(InventoryItem.formatNumber(v))\(item.unit)")
        }
        if let v = firstNum(#"(?:剩|还有|改成|设为|盘点为?|更新为?)\s*([0-9]+(?:\.[0-9]+)?)"#) {
            let next = max(0, (v * 100).rounded() / 100)
            return AIChatCard(type: "stockDraft", name: item.name, itemId: item.id, unit: item.unit, prevQty: item.qty, nextQty: next, opLabel: "设为 \(InventoryItem.formatNumber(v))\(item.unit)")
        }
        return nil
    }

    private func scoreMatch(_ q: String, target: String) -> Double {
        let lowQ = q.lowercased().trimmingCharacters(in: .whitespaces)
        let lowT = target.lowercased().trimmingCharacters(in: .whitespaces)
        guard !lowQ.isEmpty, !lowT.isEmpty else { return 0 }
        if lowT == lowQ { return 100 }
        if lowT.contains(lowQ) { return 75 }
        if lowQ.contains(lowT) && lowT.count >= 2 { return 65 }
        var score: Double = 0
        let chars = Array(lowQ)
        if chars.count >= 2 {
            for i in 0..<(chars.count - 1) {
                let bg = String(chars[i...i+1])
                if lowT.contains(bg) { score += 12 }
            }
        }
        return score
    }

    private func buildStoreContextText() -> String {
        let rText = state.recipes.prefix(30).map { r -> String in
            let v = activeVariant(for: r)
            return "- \(r.name)(\(r.category)\(r.favorite ? ",收藏" : ""),\(v.size)): \(v.ingredients.replacingOccurrences(of: "\n", with: " / "))"
        }.joined(separator: "\n")
        let iText = state.inventory.map {
            "- \($0.name): \($0.formattedQty)\($0.unit)（警戒\($0.formattedMinQty)\($0.unit)\($0.isLowStock ? ",缺货" : "")）"
        }.joined(separator: "\n")
        let bText = state.batches.map { b -> String in
            let info = DateHelper.expiryInfo(for: b, warnMinutes: warnMinutes)
            return "- \(b.name)(\(b.storage)): \(info.displayExpiry) [\(info.badgeText)]"
        }.joined(separator: "\n")
        return "你是「Tea Space / 茶铺管家」奶茶门店助手，请用简洁中文回答。\n\n【配方】\n\(rText)\n\n【仓库库存】\n\(iText)\n\n【效期批次】\n\(bText)"
    }

    private func askCloudLLM(question: String, config: AISettings) async -> (ok: Bool, text: String) {
        let sysPrompt = buildStoreContextText()
        let key = config.apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        let model = config.model.trimmingCharacters(in: .whitespacesAndNewlines)
        let baseUrl = config.apiUrl.trimmingCharacters(in: .whitespacesAndNewlines)

        guard let url: URL = {
            if config.provider == "gemini" {
                let trimmed = baseUrl.hasSuffix("/") ? String(baseUrl.dropLast()) : baseUrl
                var comps = URLComponents(string: "\(trimmed)/\(model):generateContent")
                comps?.queryItems = [URLQueryItem(name: "key", value: key)]
                return comps?.url
            }
            return URL(string: baseUrl)
        }(), url.scheme?.lowercased() == "https" else {
            return (false, "API 地址无效（需要 HTTPS）")
        }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 20
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")

        let bodyObj: [String: Any]
        if config.provider == "gemini" {
            bodyObj = [
                "systemInstruction": ["parts": [["text": sysPrompt]]],
                "contents": [["role": "user", "parts": [["text": question]]]]
            ]
        } else {
            req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
            bodyObj = [
                "model": model,
                "messages": [
                    ["role": "system", "content": sysPrompt],
                    ["role": "user", "content": question]
                ],
                "temperature": 0.4
            ]
        }
        req.httpBody = try? JSONSerialization.data(withJSONObject: bodyObj)

        do {
            let (data, response) = try await URLSession.shared.data(for: req)
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                if config.provider == "gemini",
                   let cands = json["candidates"] as? [[String: Any]],
                   let content = cands.first?["content"] as? [String: Any],
                   let parts = content["parts"] as? [[String: Any]] {
                    let text = parts.compactMap { $0["text"] as? String }.joined()
                    if !text.isEmpty && (200...299).contains(code) { return (true, text.trimmingCharacters(in: .whitespacesAndNewlines)) }
                } else if config.provider != "gemini",
                          let choices = json["choices"] as? [[String: Any]],
                          let msg = choices.first?["message"] as? [String: Any],
                          let text = msg["content"] as? String,
                          (200...299).contains(code) {
                    return (true, text.trimmingCharacters(in: .whitespacesAndNewlines))
                }
                if let err = json["error"] as? [String: Any], let msg = err["message"] as? String {
                    return (false, msg)
                }
            }
            return (false, "HTTP \(code)")
        } catch {
            return (false, error.localizedDescription)
        }
    }

    private var warnMinutes: Int {
        let m = state.settings.expiryWarningMinutes
        return m >= 1 ? m : 60
    }

    private func matches(_ text: String, anyOf keywords: [String]) -> Bool {
        keywords.contains { text.contains($0) }
    }

    private func resolvedVariants(for recipe: Recipe) -> [CupVariant] {
        if !recipe.variants.isEmpty { return recipe.variants }
        let size = recipe.size.isEmpty ? "中杯" : recipe.size
        return [CupVariant(size: size, ingredients: recipe.ingredients, steps: recipe.steps)]
    }

    private func activeVariant(for recipe: Recipe) -> CupVariant {
        let variants = resolvedVariants(for: recipe)
        if let chosen = selectedSizes[recipe.id],
           let hit = variants.first(where: { $0.size == chosen }) {
            return hit
        }
        return variants.first { $0.size == recipe.size } ?? variants[0]
    }
}
