import Foundation
import CryptoKit
import SwiftUI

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

@MainActor
final class ShopStore: ObservableObject {
    @Published var state: ShopState {
        didSet { save() }
    }
    @Published var toast: ToastMessage?
    @Published var messages: [ChatMessage] = [
        ChatMessage(
            isUser: false,
            text: "你好！我是茶铺管家门店助手。你可以问我：「现在有哪些缺货？」「哪些快过期了？」「黑糖珍珠鲜奶怎么做的？」「有哪些备料标准？」"
        )
    ]

    private let defaults = UserDefaults.standard
    private var toastTask: Task<Void, Never>?

    init() {
        if let data = defaults.data(forKey: ShopState.storageKey),
           let decoded = try? JSONDecoder().decode(ShopState.self, from: data) {
            self.state = decoded
        } else {
            self.state = ShopState.defaultState
        }
    }

    // MARK: - 持久化

    func save() {
        if let data = try? JSONEncoder().encode(state) {
            defaults.set(data, forKey: ShopState.storageKey)
        }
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

    // MARK: - 徽标统计

    var lowStockCount: Int {
        state.inventory.filter(\.isLowStock).count
    }

    var expiredCount: Int {
        let warn = state.settings.expiryWarningMinutes
        return state.batches.filter { DateHelper.expiryInfo(for: $0, warnMinutes: warn).status == .expired }.count
    }

    var soonCount: Int {
        let warn = state.settings.expiryWarningMinutes
        return state.batches.filter { DateHelper.expiryInfo(for: $0, warnMinutes: warn).status == .soon }.count
    }

    var expiryAlertCount: Int {
        expiredCount + soonCount
    }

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

    func exportJSONString() -> String? {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        guard let data = try? encoder.encode(state) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func importJSON(_ data: Data, merge: Bool) -> Bool {
        guard let incoming = try? JSONDecoder().decode(ShopState.self, from: data) else {
            showToast("备份文件格式无效", isError: true)
            return false
        }
        if !merge {
            state = incoming
            showToast("已覆盖恢复备份数据")
            return true
        }
        // 合并：按 id 去重追加，保留本地已有修改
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
        showToast("已合并导入备份数据")
        return true
    }

    func resetDemoData() {
        state = ShopState.defaultState
        showToast("已重置为默认示范数据")
    }

    // MARK: - 飞鹅云标签打印（SHA-1 签名）

    func printBatchLabel(_ batch: ExpiryBatch) async {
        let printer = state.settings.printer
        guard printer.isConfigured else {
            showToast("请先在「我的 → 标签打印」配置飞鹅云参数", isError: true)
            return
        }
        let info = DateHelper.expiryInfo(for: batch, warnMinutes: state.settings.expiryWarningMinutes)
        let w = printer.paperWidth
        let h = printer.paperHeight
        let dir = printer.direction
        let safeName = xmlEscape(batch.name)
        let safeStorage = xmlEscape(batch.storage)
        let safeExpiry = xmlEscape(info.labelExpiry)
        let safeNote = xmlEscape(batch.note)
        let storeName = xmlEscape(state.account.storeName)

        let content = """
        <DIRECTION>\(dir)</DIRECTION>
        <TEXT x="16" y="16" font="12" w="1" h="2" r="0">\(safeName)</TEXT>
        <TEXT x="16" y="76" font="12" w="1" h="1" r="0">保存：\(safeStorage)</TEXT>
        <TEXT x="16" y="112" font="12" w="1" h="1" r="0">到期：\(safeExpiry)</TEXT>
        \(safeNote.isEmpty ? "" : "<TEXT x=\"16\" y=\"148\" font=\"12\" w=\"1\" h=\"1\" r=\"0\">备注：\(safeNote)</TEXT>")
        <TEXT x="16" y="190" font="12" w="1" h="1" r="0">\(storeName) · \(w)x\(h)mm</TEXT>
        """

        await sendFeieyun(apiname: "Open_printLabelMsg", content: content, times: max(1, printer.copies))
    }

    func printTestLabel() async {
        let printer = state.settings.printer
        guard printer.isConfigured else {
            showToast("请先填写 USER / UKEY / SN", isError: true)
            return
        }
        let now = DateHelper.formatDateTime(Date())
        let content = """
        <DIRECTION>\(printer.direction)</DIRECTION>
        <TEXT x="16" y="18" font="12" w="1" h="2" r="0">茶铺管家 测试贴</TEXT>
        <TEXT x="16" y="80" font="12" w="1" h="1" r="0">门店：\(xmlEscape(state.account.storeName))</TEXT>
        <TEXT x="16" y="116" font="12" w="1" h="1" r="0">时间：\(now)</TEXT>
        <TEXT x="16" y="152" font="12" w="1" h="1" r="0">规格：\(printer.paperWidth)x\(printer.paperHeight)mm</TEXT>
        """
        await sendFeieyun(apiname: "Open_printLabelMsg", content: content, times: 1)
    }

    private func sendFeieyun(apiname: String, content: String, times: Int) async {
        let printer = state.settings.printer
        guard let url = URL(string: printer.apiUrl.trimmingCharacters(in: .whitespaces)) else {
            showToast("打印机 API 地址无效", isError: true)
            return
        }
        let stime = String(Int(Date().timeIntervalSince1970))
        let rawSig = printer.user + printer.ukey + stime
        let sig = Insecure.SHA1.hash(data: Data(rawSig.utf8)).map { String(format: "%02x", $0) }.joined()

        var comps = URLComponents()
        comps.queryItems = [
            URLQueryItem(name: "user", value: printer.user),
            URLQueryItem(name: "stime", value: stime),
            URLQueryItem(name: "sig", value: sig),
            URLQueryItem(name: "apiname", value: apiname),
            URLQueryItem(name: "sn", value: printer.sn),
            URLQueryItem(name: "content", value: content),
            URLQueryItem(name: "times", value: String(times))
        ]
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = comps.percentEncodedQuery?.data(using: .utf8)

        do {
            let (data, _) = try await URLSession.shared.data(for: req)
            if let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let ret = obj["ret"] as? Int {
                if ret == 0 {
                    showToast("已发送打印任务到飞鹅云")
                } else {
                    let msg = obj["msg"] as? String ?? "错误码 \(ret)"
                    showToast("打印失败：\(msg)", isError: true)
                }
            } else {
                showToast("已提交打印请求")
            }
        } catch {
            showToast("网络请求失败：\(error.localizedDescription)", isError: true)
        }
    }

    private func xmlEscape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
    }

    // MARK: - 本地离线 AI 助手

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
        let q = query.lowercased()

        if q.contains("缺货") || q.contains("补货") || q.contains("库存") {
            let lows = state.inventory.filter(\.isLowStock)
            if lows.isEmpty { return "目前仓库全部原料库存充足，没有低于警戒值的项目。" }
            let lines = lows.map { "• \($0.name)：剩 \($0.formattedQty) \($0.unit)（警戒 ≤ \($0.formattedMinQty)）" }
            return "当前有 \(lows.count) 项原料需要补货：\n" + lines.joined(separator: "\n")
        }

        if q.contains("过期") || q.contains("效期") || q.contains("临期") {
            let warn = state.settings.expiryWarningMinutes
            let alerts = state.batches.compactMap { b -> (ExpiryBatch, ExpiryInfo)? in
                let info = DateHelper.expiryInfo(for: b, warnMinutes: warn)
                return (info.status == .expired || info.status == .soon) ? (b, info) : nil
            }
            if alerts.isEmpty {
                return "当前没有过期或临期（≤ \(DateHelper.formatWarnThreshold(warn))）批次，状态很健康！"
            }
            let lines = alerts.map { "• \($0.0.name)：\($0.1.badgeText)（\($0.1.displayExpiry)）" }
            return "当前有 \(alerts.count) 条过期/临期批次：\n" + lines.joined(separator: "\n")
        }

        if let recipe = state.recipes.first(where: { q.contains($0.name.lowercased()) }) {
            let vText: String
            if let v = recipe.variants.first(where: { $0.size == recipe.size }) ?? recipe.variants.first {
                vText = "【\(v.size)】\n原料：\n\(v.ingredients)\n步骤：\n\(v.steps)"
            } else {
                vText = "原料：\n\(recipe.ingredients)\n步骤：\n\(recipe.steps)"
            }
            return "配方「\(recipe.name)」（\(recipe.category)）：\n\(vText)"
        }

        if let sop = state.sopDocs.first(where: { q.contains($0.title.lowercased()) }) {
            return "备料「\(sop.title)」（\(sop.category)）\n保存：\(sop.storage) · 保质期：\(sop.shelfLife)\n\(sop.content)"
        }

        if q.contains("备料") {
            if state.sopDocs.isEmpty { return "当前暂无备料标准文档。" }
            let lines = state.sopDocs.prefix(6).map { "• \($0.title)（\($0.category) · \($0.shelfLife)）" }
            return "当前共有 \(state.sopDocs.count) 项备料标准：\n" + lines.joined(separator: "\n")
        }

        if q.contains("配方") || q.contains("收藏") {
            let list = q.contains("收藏") ? state.recipes.filter(\.favorite) : state.recipes
            if list.isEmpty { return "没有找到匹配的配方。" }
            let lines = list.map { "• \($0.name)（\($0.category)\($0.favorite ? " · 已收藏" : "")）" }
            return "共有 \(list.count) 款配方：\n" + lines.joined(separator: "\n")
        }

        return "我已读取当前门店数据：共 \(state.recipes.count) 款配方、\(state.inventory.count) 种原料（缺货 \(lowStockCount) 项）、\(state.batches.count) 条效期记录（提醒 \(expiryAlertCount) 项）、\(state.sopDocs.count) 项备料。你可以直接输入饮品名、原料名或问「缺货」「临期」。"
    }
}
