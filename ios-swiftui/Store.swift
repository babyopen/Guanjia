import Foundation
import CryptoKit
import Security
import SwiftUI
import UIKit

struct ChatMessage: Identifiable, Equatable {
    let id = UUID()
    let isUser: Bool
    let text: String
    let time: Date = Date()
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
    @Published var messages: [ChatMessage] = [
        ChatMessage(
            isUser: false,
            text: "你好！我是 Tea Space 门店助手。你可以问我：「现在有哪些缺货？」「哪些快过期了？」「黑糖珍珠鲜奶怎么做的？」「有哪些备料标准？」"
        )
    ]

    @Published var customBgImage: UIImage?
    @Published var customBgIsBright: Bool = false

    private let defaults = UserDefaults.standard
    private let bgStorageKey = ShopState.bgStorageKey
    private let printerUKeyAccount = "feieyun_ukey"
    private var lastSavedUKey: String = ""
    private var lastSavedBg: String = ""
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
                // 自动迁移旧版 UserDefaults 中的明文 UKEY 至 Keychain
                KeychainHelper.save(decoded.settings.printer.ukey, account: printerUKeyAccount)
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
            self.lastSavedBg = decoded.settings.customBg
            AppTheme.customAccentHex = decoded.settings.accentColor
            self.state = decoded
        } else {
            AppTheme.customAccentHex = ""
            self.state = ShopState.defaultState
        }
        self.isBootstrapping = false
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
            return
        }
        Task.detached(priority: .userInitiated) { [weak self] in
            let decoded = Base64ImageHelper.decode(trimmed)
            let isBright = decoded.map { Base64ImageHelper.averageLuminance($0) > 0.56 } ?? false
            await MainActor.run { [weak self] in
                guard let self, self.bgDecodeGeneration == generation else { return }
                self.customBgImage = decoded
                self.customBgIsBright = isBright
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

    func upsertRecipe(_ recipe: Recipe) {
        if let idx = state.recipes.firstIndex(where: { $0.id == recipe.id }) {
            state.recipes[idx] = recipe
            showToast("已更新配方「\(recipe.name)」")
        } else {
            state.recipes.insert(recipe, at: 0)
            showToast("已添加配方「\(recipe.name)」")
        }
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
            state.sopDocs[idx] = copy
            showToast("已更新备料「\(copy.title)」")
        } else {
            state.sopDocs.insert(copy, at: 0)
            showToast("已新增备料「\(copy.title)」")
        }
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

    // MARK: - 本地离线 AI 助手（匹配逻辑与 Web 端 buildLocalAiReply 对齐）

    func sendAIMessage(_ query: String) {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        messages.append(ChatMessage(isUser: true, text: trimmed))
        let reply = generateLocalReply(for: trimmed)
        messages.append(ChatMessage(isUser: false, text: reply))
    }

    func clearAIChat() {
        messages = [
            ChatMessage(isUser: false, text: "已清空对话。你可以随时继续查询配方、仓库库存、效期批次或备料标准。")
        ]
    }

    private func generateLocalReply(for query: String) -> String {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        let low = q.lowercased()
        guard !q.isEmpty else {
            return "你想查哪款配方、补货原料、临期批次还是备料？直接告诉我关键词就行。"
        }

        // 1. 效期 / 临期 / 过期
        if matches(low, anyOf: ["效期", "过期", "临期", "到期", "保质", "快坏"]) {
            let warnMins = warnMinutes
            let warnLabel = DateHelper.formatWarnThreshold(warnMins)
            var expired: [String] = []
            var soon: [String] = []
            for b in state.batches {
                let info = DateHelper.expiryInfo(for: b, warnMinutes: warnMins)
                if info.status == .expired {
                    expired.append("\(b.name)（\(info.badgeText)，\(b.storage)）")
                } else if info.status == .soon {
                    soon.append("\(b.name)（\(info.badgeText)，\(b.storage)）")
                }
            }
            var parts: [String] = []
            if !expired.isEmpty {
                parts.append("已过期 \(expired.count) 项（请立即报废）：\n" + expired.map { "• \($0)" }.joined(separator: "\n"))
            }
            if !soon.isEmpty {
                parts.append("临期（≤\(warnLabel)）\(soon.count) 项：\n" + soon.map { "• \($0)" }.joined(separator: "\n"))
            }
            if parts.isEmpty {
                return "当前共 \(state.batches.count) 条效期记录，暂时没有已过期或临期（≤\(warnLabel)）的原料，状态良好。"
            }
            return parts.joined(separator: "\n\n")
        }

        // 2. 缺货 / 补货 / 库存
        if matches(low, anyOf: ["缺货", "补货", "库存", "仓库", "进货", "不够", "买什么"]) {
            let lowItems = state.inventory.filter(\.isLowStock)
            if lowItems.isEmpty {
                return "目前仓库共 \(state.inventory.count) 种原料，全部高于警戒值，暂时无需补货。"
            }
            let lines = lowItems.map { item -> String in
                let suggest = max(1, (item.minQty * 2 - item.qty).rounded())
                return "• \(item.name)：剩 \(item.formattedQty)\(item.unit)（警戒 \(item.formattedMinQty)\(item.unit)，建议补 \(InventoryItem.formatNumber(suggest))\(item.unit)）"
            }
            return "当前共有 \(lowItems.count) 项原料偏低需要补货：\n" + lines.joined(separator: "\n")
        }

        // 3. 收藏配方
        if matches(low, anyOf: ["收藏", "喜欢", "常用", "星标", "红心"]) {
            let favs = state.recipes.filter(\.favorite)
            if favs.isEmpty {
                return "你还没有收藏任何配方。在「配方」页点击饮品卡片右上角的爱心图标即可收藏，筛选栏点「仅看收藏」可快速查看。"
            }
            return "你已收藏 \(favs.count) 款配方：\n" + favs.map { "• \($0.name)（\($0.category)）" }.joined(separator: "\n")
        }

        // 4. 打印机 / 飞鹅
        if matches(low, anyOf: ["打印", "飞鹅", "贴纸", "标签", "小票"]) {
            let cfg = state.settings.printer
            if cfg.isConfigured {
                return "飞鹅标签打印机已配置（SN：\(cfg.sn)，尺寸 \(cfg.paperWidth)×\(cfg.paperHeight)mm，默认 \(cfg.copies) 份）。\n在「效期」页任意批次卡片点击「打印」即可直接出效期贴。"
            }
            return "飞鹅标签打印机尚未配置。请到「我的 → 打印与设备 → 飞鹅标签打印机」填写 USER、UKEY 与 SN 后即可打印效期贴。"
        }

        // 5. 门店统计 / 概况
        if matches(low, anyOf: ["统计", "概况", "汇总", "总览", "多少"]) {
            let favCount = state.recipes.filter(\.favorite).count
            let lowCount = state.inventory.filter(\.isLowStock).count
            let alertCount = state.batches.filter { b in
                let info = DateHelper.expiryInfo(for: b, warnMinutes: warnMinutes)
                return info.status == .expired || info.status == .soon
            }.count
            return "当前门店数据总览：\n• 配方：\(state.recipes.count) 款（收藏 \(favCount) 款）\n• 仓库原料：\(state.inventory.count) 种（需补货 \(lowCount) 项）\n• 效期批次：\(state.batches.count) 条（临期/过期 \(alertCount) 项）\n• 备料：\(state.sopDocs.count) 项"
        }

        // 6. 精准匹配某款配方（名称双向包含）
        let hitRecipe = state.recipes.first { r in
            let name = r.name.lowercased()
            return low.contains(name) || name.contains(low)
        }
        if let hitRecipe = hitRecipe {
            let v = activeVariant(for: hitRecipe)
            return "【\(hitRecipe.name)】· \(hitRecipe.category)（\(v.size)）\n\n原料配比：\n\(v.ingredients)\n\n制作步骤：\n\(v.steps)"
        }

        // 7. 匹配备料（全文包含 + 关键词交叉命中）
        let docs = state.sopDocs
        let docBlob: (SopDoc) -> String = { doc in
            let parts = [
                doc.title, doc.category, doc.summary, doc.storage, doc.shelfLife,
                doc.vessel, doc.utensils, doc.content, doc.tips, doc.yieldInfo
            ] + doc.variants.flatMap { [$0.size, $0.ingredients, $0.yieldInfo] }
            return parts.map { $0.lowercased() }.joined(separator: " ")
        }
        let prepKeywords = [
            "茶汤", "奶底", "奶茶", "乌龙", "绿茶", "红茶", "珍珠", "西米", "芋圆", "芋泥",
            "奶盖", "仙草", "糖度", "糖机", "校准", "小串", "炸鸡", "薯条", "备料", "舀料", "冰量", "温度"
        ]
        let hitDoc = docs.first { docBlob($0).contains(low) } ?? docs.first { doc in
            let blob = docBlob(doc)
            return prepKeywords.contains { kw in low.contains(kw) && blob.contains(kw) }
        }
        if let hitDoc = hitDoc {
            var parts: [String] = ["【备料 · \(hitDoc.category)】\(hitDoc.title)"]
            let meta = [hitDoc.storage, hitDoc.shelfLife.isEmpty ? "" : "保质期：\(hitDoc.shelfLife)"]
                .filter { !$0.isEmpty }
                .joined(separator: " · ")
            if !meta.isEmpty { parts.append(meta) }
            if !hitDoc.variants.isEmpty {
                let chosen = selectedPortions[hitDoc.id]
                let av = hitDoc.variants.first { $0.size == chosen } ?? hitDoc.variants[0]
                parts.append("\n原料配比（\(av.size)）：\n\(av.ingredients)")
                if !av.yieldInfo.isEmpty {
                    parts.append("\n参考杯量：\n\(av.yieldInfo)")
                }
            }
            if !hitDoc.content.isEmpty { parts.append("\n\(hitDoc.content)") }
            if !hitDoc.tips.isEmpty { parts.append("\n注意事项：\n\(hitDoc.tips)") }
            return parts.joined(separator: "\n")
        }

        // 8. 原料或配方模糊匹配
        let fuzzyRecipes = state.recipes.filter { r in
            let blob = ([r.name, r.category] + resolvedVariants(for: r).map(\.ingredients)).joined(separator: " ").lowercased()
            return blob.contains(low)
        }
        if !fuzzyRecipes.isEmpty {
            return "找到 \(fuzzyRecipes.count) 款相关配方：\n" + fuzzyRecipes.map { "• \($0.name)（\($0.category)）" }.joined(separator: "\n") + "\n\n想看具体配比，可以直接输入饮品全称。"
        }

        return "当前为离线本地助手，暂时没找到与「\(q)」直接匹配的数据。\n\n你可以试试问我：\n• 今天哪些快过期？\n• 哪些原料需要补货？\n• 我收藏了哪些配方？\n• 黑糖珍珠鲜奶怎么做？\n• 开店泡茶"
    }

    /// 当前生效的警戒分钟数，非法值回落到 60
    private var warnMinutes: Int {
        let m = state.settings.expiryWarningMinutes
        return m >= 1 ? m : 60
    }

    /// 关键词匹配，语义对齐 Web 端正则 /(kw1|kw2)/.test()
    private func matches(_ text: String, anyOf keywords: [String]) -> Bool {
        keywords.contains { text.contains($0) }
    }

    /// 配方杯型列表，兼容无 variants 的旧数据
    private func resolvedVariants(for recipe: Recipe) -> [CupVariant] {
        if !recipe.variants.isEmpty { return recipe.variants }
        let size = recipe.size.isEmpty ? "中杯" : recipe.size
        return [CupVariant(size: size, ingredients: recipe.ingredients, steps: recipe.steps)]
    }

    /// 当前生效的杯型，优先用户选择，其次默认杯型
    private func activeVariant(for recipe: Recipe) -> CupVariant {
        let variants = resolvedVariants(for: recipe)
        if let chosen = selectedSizes[recipe.id],
           let hit = variants.first(where: { $0.size == chosen }) {
            return hit
        }
        return variants.first { $0.size == recipe.size } ?? variants[0]
    }
}
