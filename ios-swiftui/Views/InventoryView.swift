import SwiftUI

private enum InventoryEditorTarget: Identifiable {
    case create
    case edit(InventoryItem)

    var id: String {
        switch self {
        case .create: return "create"
        case .edit(let item): return "edit-\(item.id)"
        }
    }

    var existing: InventoryItem? {
        switch self {
        case .create: return nil
        case .edit(let item): return item
        }
    }
}

struct InventoryView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme
    @Binding var searchText: String
    @Binding var selectedFilter: String

    @State private var editorTarget: InventoryEditorTarget?
    @State private var showStocktake = false
    @State private var showStocktakeHistory = false
    @State private var inlineEditId: String?
    @State private var inlineQtyText = ""
    @State private var hapticTick = 0
    @FocusState private var qtyFieldFocused: Bool

    private var filters: [String] {
        ["全部", "仅看缺货"] + store.state.settings.inventoryCategories
    }

    private var filteredItems: [InventoryItem] {
        let q = searchText.trimmingCharacters(in: .whitespaces).lowercased()
        return store.state.inventory.filter { item in
            if selectedFilter == "仅看缺货" && !item.isLowStock { return false }
            if selectedFilter != "全部" && selectedFilter != "仅看缺货" && item.category != selectedFilter { return false }
            if q.isEmpty { return true }
            return item.name.lowercased().contains(q) || item.category.lowercased().contains(q)
        }
    }

    var body: some View {
        NavigationStack {
            List {
                // 概览统计与筛选（与「我的」页统一为单层一体化磨砂卡片）
                Section {
                    VStack(spacing: 0) {
                        HStack(spacing: 12) {
                            VStack(alignment: .center, spacing: 2) {
                                Text("原料总种类")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                HStack(alignment: .firstTextBaseline, spacing: 4) {
                                    Text("\(store.state.inventory.count)")
                                        .font(.title2.bold())
                                    Text("种")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .center)

                            Rectangle()
                                .fill(Color.primary.opacity(scheme == .dark ? 0.08 : 0.055))
                                .frame(width: 0.5, height: 34)

                            VStack(alignment: .center, spacing: 2) {
                                Text("库存偏低")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                HStack(alignment: .firstTextBaseline, spacing: 4) {
                                    Text("\(store.lowStockCount)")
                                        .font(.title2.bold())
                                        .foregroundStyle(store.lowStockCount > 0 ? AppTheme.statusDanger(for: scheme) : .primary)
                                    Text("项")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .center)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 14)

                        SoftCardDivider()

                        FilterBarView(options: filters, selection: $selectedFilter)
                            .padding(.horizontal, 16)
                            .padding(.vertical, 10)

                        SoftCardDivider()

                        HStack(spacing: 12) {
                            if !filteredItems.isEmpty {
                                Button {
                                    showStocktake = true
                                } label: {
                                    HStack(spacing: 5) {
                                        Image(systemName: "checklist")
                                            .font(.subheadline.weight(.semibold))
                                        Text(selectedFilter == "全部" && searchText.trimmingCharacters(in: .whitespaces).isEmpty
                                             ? "开始盘点（\(filteredItems.count)）"
                                             : "盘点筛选（\(filteredItems.count)）")
                                            .font(.subheadline.weight(.semibold))
                                    }
                                    .foregroundStyle(AppTheme.brand(for: scheme))
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 6)
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)

                                Rectangle()
                                    .fill(Color.primary.opacity(scheme == .dark ? 0.08 : 0.055))
                                    .frame(width: 0.5, height: 22)
                            }

                            Button {
                                showStocktakeHistory = true
                            } label: {
                                HStack(spacing: 5) {
                                    Image(systemName: "clock.arrow.circlepath")
                                        .font(.subheadline.weight(.semibold))
                                    Text(store.stocktakeLogs.isEmpty ? "盘点记录" : "盘点记录（\(store.stocktakeLogs.count)）")
                                        .font(.subheadline.weight(.semibold))
                                }
                                .foregroundStyle(.secondary)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 6)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)
                    }
                    .background {
                        UnifiedCardBackground(hasCustomBg: !store.state.settings.customBg.isEmpty)
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)
                }

                // 原料清单
                if filteredItems.isEmpty {
                    Section {
                        ContentUnavailableView(
                            store.state.inventory.isEmpty ? "还没有原料" : "没有匹配的原料",
                            systemImage: "shippingbox",
                            description: Text(store.state.inventory.isEmpty ? "点击右上角「+」添加库存原料" : "换个关键词或筛选条件试试")
                        )
                        .listRowBackground(Color.clear)
                    }
                } else {
                    ForEach(filteredItems) { item in
                        Section {
                            inventoryRow(item)
                                .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                                    Button(role: .destructive) {
                                        store.deleteInventory(item.id)
                                    } label: {
                                        Label("删除", systemImage: "trash")
                                    }
                                    Button {
                                        editorTarget = .edit(item)
                                    } label: {
                                        Label("编辑", systemImage: "pencil")
                                    }
                                    .tint(AppTheme.brand(for: scheme))
                                }
                                .adaptiveRowBackground(!store.state.settings.customBg.isEmpty)
                        }
                    }
                }
            }
            .listStyle(.insetGrouped)
            .listSectionSpacing(10)
            .contentMargins(.top, 4, for: .scrollContent)
            .customBackgroundIfNeeded(!store.state.settings.customBg.isEmpty)
            .toolbar(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .top, spacing: 0) {
                HStack(spacing: 8) {
                    CompactSearchField(prompt: "搜索原料名或分类...", text: $searchText)

                    GlassAddButton(accessibilityLabel: "新增原料") {
                        editorTarget = .create
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 12)
                .topBarBackdrop()
            }
            .toolbar {
                ToolbarItemGroup(placement: .keyboard) {
                    if let id = inlineEditId,
                       let item = store.state.inventory.first(where: { $0.id == id }) {
                        Button("取消") {
                            inlineEditId = nil
                            qtyFieldFocused = false
                        }
                        Spacer()
                        Button("完成") {
                            commitInlineEdit(item)
                        }
                        .fontWeight(.semibold)
                    }
                }
            }
        }
        .sensoryFeedback(.impact(flexibility: .soft), trigger: hapticTick)
        .sheet(item: $editorTarget) { target in
            InventoryEditorSheet(
                existing: target.existing,
                categories: store.state.settings.inventoryCategories
            ) { saved in
                store.upsertInventory(saved)
            } onDelete: { id in
                store.deleteInventory(id)
            }
            .presentationDetents([.medium, .large])
            .glassSheetStyle()
            .tint(AppTheme.brand(for: scheme))
        }
        .sheet(isPresented: $showStocktake) {
            StocktakeSheet(
                allItems: store.state.inventory,
                categories: store.state.settings.inventoryCategories,
                initialCategory: (selectedFilter == "全部" || selectedFilter == "仅看缺货") ? "全部" : selectedFilter
            )
            .environmentObject(store)
            .glassSheetStyle()
            .tint(AppTheme.brand(for: scheme))
        }
        .sheet(isPresented: $showStocktakeHistory) {
            StocktakeHistorySheet()
                .environmentObject(store)
                .glassSheetStyle()
                .tint(AppTheme.brand(for: scheme))
        }
    }

    private func inventoryRow(_ item: InventoryItem) -> some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text(item.name)
                        .font(.headline)
                        .lineLimit(1)
                    if item.isLowStock {
                        StatusBadge(text: "需补货", color: AppTheme.statusDanger(for: scheme))
                    }
                }
                HStack(spacing: 6) {
                    Text(item.category)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Text("·")
                        .font(.caption)
                        .foregroundStyle(.tertiary)
                    Text("警戒 ≤ \(item.formattedMinQty) \(item.unit)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .contentShape(Rectangle())
            .onTapGesture {
                editorTarget = .edit(item)
            }

            Spacer(minLength: 4)

            HStack(spacing: 6) {
                Button {
                    hapticTick += 1
                    store.adjustStock(id: item.id, delta: -1)
                } label: {
                    Image(systemName: "minus")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(.primary)
                        .frame(width: 34, height: 34)
                        .glassControl(in: Circle(), interactive: true)
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("减少\(item.name)库存")

                if inlineEditId == item.id {
                    TextField("", text: $inlineQtyText)
                        .keyboardType(.decimalPad)
                        .multilineTextAlignment(.center)
                        .font(.subheadline.bold())
                        .frame(width: 54)
                        .padding(.vertical, 6)
                        .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 8))
                        .focused($qtyFieldFocused)
                        .onSubmit {
                            commitInlineEdit(item)
                        }
                        .onChange(of: qtyFieldFocused) { _, focused in
                            if !focused && inlineEditId == item.id {
                                commitInlineEdit(item)
                            }
                        }
                } else {
                    Button {
                        inlineQtyText = item.formattedQty
                        inlineEditId = item.id
                        qtyFieldFocused = true
                    } label: {
                        HStack(alignment: .firstTextBaseline, spacing: 2) {
                            Text(item.formattedQty)
                                .font(.headline.bold())
                                .foregroundStyle(item.isLowStock ? AppTheme.statusDanger(for: scheme) : .primary)
                            Text(item.unit)
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                        }
                        .frame(minWidth: 44, minHeight: 34)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("修改\(item.name)库存数量，当前\(item.formattedQty)\(item.unit)")
                }

                Button {
                    hapticTick += 1
                    store.adjustStock(id: item.id, delta: 1)
                } label: {
                    Image(systemName: "plus")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(AppTheme.onBrand(for: scheme))
                        .frame(width: 34, height: 34)
                        .background(AppTheme.brand(for: scheme), in: Circle())
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("增加\(item.name)库存")
            }
        }
        .padding(.vertical, 2)
    }

    private func commitInlineEdit(_ item: InventoryItem) {
        let cleaned = inlineQtyText.trimmingCharacters(in: .whitespaces)
        if let value = Double(cleaned), value >= 0 {
            store.setStock(id: item.id, qty: value)
        }
        inlineEditId = nil
        qtyFieldFocused = false
    }
}

struct InventoryEditorSheet: View {
    @Environment(\.dismiss) private var dismiss

    let existing: InventoryItem?
    let categories: [String]
    let onSave: (InventoryItem) -> Void
    let onDelete: (String) -> Void

    @State private var name: String
    @State private var category: String
    @State private var qtyText: String
    @State private var unit: String
    @State private var minQtyText: String
    

    private var isDirty: Bool {
        if let existing {
            return name != existing.name
                || category != existing.category
                || qtyText != existing.formattedQty
                || unit != existing.unit
                || minQtyText != existing.formattedMinQty
        }
        return !name.trimmingCharacters(in: .whitespaces).isEmpty
    }

    private var displayCategories: [String] {
        if let existing, !existing.category.isEmpty, !categories.contains(existing.category) {
            return [existing.category] + categories
        }
        return categories.isEmpty ? ["小料"] : categories
    }

    init(
        existing: InventoryItem?,
        categories: [String],
        onSave: @escaping (InventoryItem) -> Void,
        onDelete: @escaping (String) -> Void
    ) {
        self.existing = existing
        self.categories = categories
        self.onSave = onSave
        self.onDelete = onDelete

        if let item = existing {
            _name = State(initialValue: item.name)
            _category = State(initialValue: categories.contains(item.category) ? item.category : item.category)
            _qtyText = State(initialValue: item.formattedQty)
            _unit = State(initialValue: item.unit)
            _minQtyText = State(initialValue: item.formattedMinQty)
        } else {
            _name = State(initialValue: "")
            _category = State(initialValue: categories.first ?? "小料")
            _qtyText = State(initialValue: "0")
            _unit = State(initialValue: "个")
            _minQtyText = State(initialValue: "2")
        }
    }

    var body: some View {
        GlassEditorSheet(
            title: existing == nil ? "新增原料" : "编辑原料",
            saveLabel: existing == nil ? "保存" : "保存修改",
            saveDisabled: name.trimmingCharacters(in: .whitespaces).isEmpty,
            isDirty: isDirty,
            deleteTitle: existing != nil ? "删除原料" : nil,
            deleteConfirmTitle: "确认删除原料？",
            onSave: submitSave,
            onDelete: existing.map { item in { onDelete(item.id) } }
        ) {
                Section("原料信息") {
                    TextField("原料名称 *", text: $name)
                    Picker("分类", selection: $category) {
                        ForEach(displayCategories, id: \.self) { cat in
                            Text(cat).tag(cat)
                        }
                    }
                    TextField("单位（如：盒/袋/个）", text: $unit)
                }
                .glassSheetRowBackground()

                Section("库存数量（支持小数）") {
                    HStack {
                        Text("当前库存")
                        Spacer()
                        TextField("0", text: $qtyText)
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                    }
                    HStack {
                        Text("补货警戒值")
                        Spacer()
                        TextField("2", text: $minQtyText)
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                    }
                }

                .glassSheetRowBackground()
        }
    }

    private func submitSave() {
        let q = max(0, Double(qtyText) ?? 0)
        let m = max(0, Double(minQtyText) ?? 0)
        let item = InventoryItem(
            id: existing?.id ?? "i_\(UUID().uuidString.prefix(8))",
            name: name.trimmingCharacters(in: .whitespaces),
            category: category,
            qty: (q * 100).rounded() / 100,
            unit: unit.trimmingCharacters(in: .whitespaces).isEmpty ? "个" : unit.trimmingCharacters(in: .whitespaces),
            minQty: (m * 100).rounded() / 100
        )
        onSave(item)
        dismiss()
    }
}

private struct StocktakeSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let allItems: [InventoryItem]
    let categories: [String]

    @State private var selectedCategory: String
    @State private var counts: [String: String] = [:]
    @State private var filterMode = "全部"
    @State private var showSubmitConfirm = false
    @FocusState private var focusedItemId: String?

    private let filterModes = ["全部", "待盘", "差异"]

    init(allItems: [InventoryItem], categories: [String], initialCategory: String = "全部") {
        self.allItems = allItems
        self.categories = categories
        _selectedCategory = State(initialValue: initialCategory)
    }

    private var categoryOptions: [String] {
        ["全部"] + categories
    }

    private var scopedItems: [InventoryItem] {
        if selectedCategory == "全部" { return allItems }
        return allItems.filter { $0.category == selectedCategory }
    }

    private var currentScopeLabel: String {
        selectedCategory == "全部" ? "全部原料" : selectedCategory
    }

    private func round2(_ v: Double) -> Double {
        (v * 100).rounded() / 100
    }

    private func formatNum(_ v: Double) -> String {
        let r = round2(v)
        return r.truncatingRemainder(dividingBy: 1) == 0 ? String(Int(r)) : String(format: "%g", r)
    }

    private func parsedCount(_ id: String) -> Double? {
        guard let raw = counts[id]?.trimmingCharacters(in: .whitespaces), !raw.isEmpty,
              let val = Double(raw), val >= 0 else { return nil }
        return round2(val)
    }

    private var stats: (counted: Int, diff: Int, gain: Int, loss: Int) {
        var counted = 0, diff = 0, gain = 0, loss = 0
        for item in scopedItems {
            guard let actual = parsedCount(item.id) else { continue }
            counted += 1
            let d = round2(actual - round2(item.qty))
            if d != 0 {
                diff += 1
                if d > 0 { gain += 1 } else { loss += 1 }
            }
        }
        return (counted, diff, gain, loss)
    }

    private var visibleItems: [InventoryItem] {
        scopedItems.filter { item in
            let actual = parsedCount(item.id)
            if filterMode == "待盘" { return actual == nil }
            if filterMode == "差异" {
                guard let actual else { return false }
                return round2(actual - round2(item.qty)) != 0
            }
            return true
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack(spacing: 12) {
                        VStack(spacing: 2) {
                            Text("已核对")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            Text("\(stats.counted)/\(scopedItems.count)")
                                .font(.title3.bold())
                        }
                        .frame(maxWidth: .infinity)
                        Divider()
                        VStack(spacing: 2) {
                            Text("盘盈")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            Text("\(stats.gain)")
                                .font(.title3.bold())
                                .foregroundStyle(stats.gain > 0 ? AppTheme.statusSuccess(for: scheme) : .primary)
                        }
                        .frame(maxWidth: .infinity)
                        Divider()
                        VStack(spacing: 2) {
                            Text("盘亏")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            Text("\(stats.loss)")
                                .font(.title3.bold())
                                .foregroundStyle(stats.loss > 0 ? AppTheme.statusDanger(for: scheme) : .primary)
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .padding(.vertical, 4)

                    FilterBarView(options: categoryOptions, selection: $selectedCategory)

                    Picker("盘点筛选", selection: $filterMode) {
                        ForEach(filterModes, id: \.self) { m in
                            Text(m).tag(m)
                        }
                    }
                    .pickerStyle(.segmented)

                    Button {
                        UIPasteboard.general.string = buildReport()
                        store.showToast("已复制盘点报告")
                    } label: {
                        Label("复制盘点报告（\(currentScopeLabel)）", systemImage: "doc.on.doc")
                            .font(.subheadline.weight(.medium))
                            .frame(maxWidth: .infinity)
                    }
                }
                .glassSheetRowBackground()

                if visibleItems.isEmpty {
                    Section {
                        ContentUnavailableView(
                            "当前筛选下无盘点项",
                            systemImage: "checkmark.circle"
                        )
                        .listRowBackground(Color.clear)
                    }
                } else {
                    Section("原料清单（\(currentScopeLabel)）") {
                        ForEach(visibleItems) { item in
                            stocktakeRow(item)
                        }
                    }
                    .glassSheetRowBackground()
                }
            }
            .scrollContentBackground(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle("仓库盘点")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(stats.diff > 0 ? "提交(\(stats.diff))" : "完成") {
                        showSubmitConfirm = true
                    }
                    .fontWeight(.semibold)
                    .disabled(stats.counted == 0)
                }
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("完成") {
                        focusedItemId = nil
                    }
                    .fontWeight(.semibold)
                }
            }
            .confirmationDialog(
                "确认提交盘点结果？",
                isPresented: $showSubmitConfirm,
                titleVisibility: .visible
            ) {
                Button("确认提交") {
                    commitStocktake()
                }
                Button("取消", role: .cancel) {}
            } message: {
                Text(stats.diff > 0
                     ? "范围「\(currentScopeLabel)」已核对 \(stats.counted)/\(scopedItems.count) 项，将更新 \(stats.diff) 项有差异原料（盘盈 \(stats.gain) / 盘亏 \(stats.loss)）。"
                     : "范围「\(currentScopeLabel)」已核对 \(stats.counted)/\(scopedItems.count) 项，全部账实相符，无需调整库存。")
            }
        }
        .interactiveDismissDisabled(stats.counted > 0)
    }

    private func stocktakeRow(_ item: InventoryItem) -> some View {
        let actual = parsedCount(item.id)
        let diff = actual.map { round2($0 - round2(item.qty)) }
        let badgeText: String = {
            guard let diff else { return "待盘" }
            if diff == 0 { return "无差异" }
            return diff > 0 ? "盘盈 +\(formatNum(diff))" : "盘亏 \(formatNum(diff))"
        }()
        let badgeColor: Color = {
            guard let diff else { return .secondary }
            if diff == 0 { return AppTheme.statusSuccess(for: scheme) }
            return diff > 0 ? AppTheme.statusSuccess(for: scheme) : AppTheme.statusDanger(for: scheme)
        }()

        return HStack(spacing: 8) {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(item.name)
                        .font(.subheadline.weight(.semibold))
                        .lineLimit(1)
                    Text(item.category)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                HStack(spacing: 6) {
                    Text("账面 \(item.formattedQty) \(item.unit)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    StatusBadge(text: badgeText, color: badgeColor)
                }
            }

            Spacer(minLength: 4)

            Button("= 账面") {
                counts[item.id] = item.formattedQty
            }
            .font(.caption.weight(.semibold))
            .foregroundStyle(AppTheme.brand(for: scheme))
            .padding(.horizontal, 8)
            .padding(.vertical, 6)
            .glassControl(in: RoundedRectangle(cornerRadius: 8), interactive: true)
            .buttonStyle(.plain)

            TextField("实盘", text: Binding(
                get: { counts[item.id] ?? "" },
                set: { counts[item.id] = $0 }
            ))
            .keyboardType(.decimalPad)
            .multilineTextAlignment(.center)
            .font(.subheadline.bold())
            .frame(width: 62)
            .padding(.vertical, 6)
            .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 8))
            .focused($focusedItemId, equals: item.id)
        }
        .padding(.vertical, 2)
    }

    private func buildReport() -> String {
        let s = stats
        var lines = [
            "仓库盘点报告（\(DateHelper.offsetDate(0))）",
            "范围：\(currentScopeLabel)",
            "已核对：\(s.counted)/\(scopedItems.count) 项 · 有差异：\(s.diff) 项（盘盈 \(s.gain) / 盘亏 \(s.loss)）"
        ]
        var diffLines: [String] = []
        for item in scopedItems {
            guard let actual = parsedCount(item.id) else { continue }
            let d = round2(actual - round2(item.qty))
            guard d != 0 else { continue }
            let sign = d > 0 ? "+\(formatNum(d))" : formatNum(d)
            diffLines.append("• \(item.name)：账面 \(item.formattedQty)\(item.unit) → 实盘 \(formatNum(actual))\(item.unit)（\(sign)）")
        }
        if !diffLines.isEmpty {
            lines.append("")
            lines.append("差异明细：")
            lines.append(contentsOf: diffLines)
        } else if s.counted > 0 {
            lines.append("")
            lines.append("所有已核对原料均账实相符。")
        }
        return lines.joined(separator: "\n")
    }

    private func commitStocktake() {
        let s = stats
        var diffs: [StocktakeDiffItem] = []
        for item in scopedItems {
            guard let actual = parsedCount(item.id) else { continue }
            let book = round2(item.qty)
            let d = round2(actual - book)
            if d != 0 {
                diffs.append(StocktakeDiffItem(
                    name: item.name,
                    category: item.category,
                    unit: item.unit,
                    bookQty: book,
                    actualQty: actual,
                    diffQty: d
                ))
            }
            store.setStock(id: item.id, qty: actual)
        }
        let record = StocktakeRecord(
            scopeLabel: currentScopeLabel,
            total: scopedItems.count,
            counted: s.counted,
            diffCount: s.diff,
            gainCount: s.gain,
            lossCount: s.loss,
            diffs: diffs
        )
        store.addStocktakeLog(record)
        store.showToast(s.diff > 0
            ? "盘点完成：核对 \(s.counted) 项，更新 \(s.diff) 项（已留档）"
            : "盘点完成：核对 \(s.counted) 项，账实相符（已留档）")
        dismiss()
    }
}

private struct StocktakeHistorySheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme

    @State private var pendingDelete: StocktakeRecord?

    var body: some View {
        HistoryRecordSheet(
            title: "盘点记录",
            sectionTitle: store.stocktakeLogs.isEmpty ? "历史记录" : "共 \(store.stocktakeLogs.count) 条（最多保留 30 条）",
            items: store.stocktakeLogs,
            emptyTitle: "暂无盘点记录",
            emptySystemImage: "clock.arrow.circlepath",
            emptyDescription: "提交仓库盘点后会自动保存，最多保留最近 30 条。",
            onSwipeDelete: { rec in
                pendingDelete = rec
            },
            rowSummary: { rec in
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Text(rec.savedAt)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.primary)
                        StatusBadge(text: rec.scopeLabel, color: .secondary)
                    }
                    HStack(spacing: 8) {
                        Text("已核对 \(rec.counted)/\(rec.total)")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        if rec.diffCount == 0 {
                            Text("账实相符")
                                .font(.caption.weight(.medium))
                                .foregroundStyle(AppTheme.statusSuccess(for: scheme))
                        } else {
                            Text("盘盈 \(rec.gainCount) · 盘亏 \(rec.lossCount)")
                                .font(.caption.weight(.medium))
                                .foregroundStyle(AppTheme.statusDanger(for: scheme))
                        }
                    }
                }
            },
            detail: { rec in
                VStack(alignment: .leading, spacing: 8) {
                    if rec.diffs.isEmpty {
                        Text("所有已核对原料均账实相符。")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(10)
                            .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 10))
                    } else {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(rec.diffs) { d in
                                HStack(spacing: 6) {
                                    Text(d.name)
                                        .font(.caption.weight(.semibold))
                                    Spacer()
                                    Text("\(InventoryItem.formatNumber(d.bookQty)) → \(InventoryItem.formatNumber(d.actualQty))\(d.unit)")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                    Text(d.formattedDiff)
                                        .font(.caption.bold())
                                        .foregroundStyle(d.diffQty > 0 ? AppTheme.statusSuccess(for: scheme) : AppTheme.statusDanger(for: scheme))
                                }
                            }
                        }
                        .padding(10)
                        .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 10))
                    }

                    HStack(spacing: 8) {
                        Button {
                            UIPasteboard.general.string = rec.reportText
                            store.showToast("已复制盘点报告")
                        } label: {
                            Label("复制报告", systemImage: "doc.on.doc")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(AppTheme.brand(for: scheme))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 6)
                                .glassControl(in: Capsule(), interactive: true)
                        }
                        .buttonStyle(.plain)

                        Spacer()

                        Button(role: .destructive) {
                            pendingDelete = rec
                        } label: {
                            Label("删除", systemImage: "trash")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(AppTheme.statusDanger(for: scheme))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 6)
                                .glassControl(in: Capsule(), interactive: true)
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(.top, 2)
                }
            }
        )
        .confirmationDialog(
            "确认删除这条盘点记录？",
            isPresented: Binding(
                get: { pendingDelete != nil },
                set: { if !$0 { pendingDelete = nil } }
            ),
            titleVisibility: .visible
        ) {
            Button("删除记录", role: .destructive) {
                if let target = pendingDelete {
                    store.deleteStocktakeLog(target.id)
                }
                pendingDelete = nil
            }
            Button("取消", role: .cancel) {
                pendingDelete = nil
            }
        } message: {
            if let target = pendingDelete {
                Text("\(target.savedAt) · \(target.scopeLabel)")
            }
        }
    }
}
