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
                // 概览统计与筛选
                Section {
                    HStack(spacing: 12) {
                        VStack(alignment: .leading, spacing: 2) {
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
                        .frame(maxWidth: .infinity, alignment: .leading)

                        Divider()

                        VStack(alignment: .leading, spacing: 2) {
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
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.vertical, 4)
                    .adaptiveRowBackground(!store.state.settings.customBg.isEmpty)

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(filters, id: \.self) { f in
                                Button {
                                    selectedFilter = f
                                } label: {
                                    Text(f)
                                        .font(.caption.weight(.semibold))
                                        .padding(.horizontal, 14)
                                        .padding(.vertical, 7)
                                        .filterChip(selected: selectedFilter == f)
                                        .contentShape(Capsule())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.vertical, 2)
                    }
                    .adaptiveRowBackground(!store.state.settings.customBg.isEmpty)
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
                    Section {
                        ForEach(filteredItems) { item in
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
            .contentMargins(.top, 4, for: .scrollContent)
            .customBackgroundIfNeeded(!store.state.settings.customBg.isEmpty)
            .toolbar(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .top, spacing: 0) {
                HStack(spacing: 8) {
                    CompactSearchField(prompt: "搜索原料名或分类...", text: $searchText)

                    Button {
                        editorTarget = .create
                    } label: {
                        Image(systemName: "plus")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundStyle(AppTheme.onBrand(for: scheme))
                            .frame(width: 40, height: 40)
                            .background(AppTheme.brand(for: scheme), in: Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("新增原料")
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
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
            .presentationDragIndicator(.visible)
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
                        .background(Color(.tertiarySystemFill), in: Circle())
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
    @State private var showDeleteConfirm = false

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
        NavigationStack {
            Form {
                Section("原料信息") {
                    TextField("原料名称 *", text: $name)
                    Picker("分类", selection: $category) {
                        ForEach(displayCategories, id: \.self) { cat in
                            Text(cat).tag(cat)
                        }
                    }
                    TextField("单位（如：盒/袋/个）", text: $unit)
                }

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

                if existing != nil {
                    Section {
                        Button("删除原料", role: .destructive) {
                            showDeleteConfirm = true
                        }
                    }
                }
            }
            .navigationTitle(existing == nil ? "新增原料" : "编辑原料")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(existing == nil ? "保存" : "保存修改") {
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
                    .fontWeight(.semibold)
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .confirmationDialog("确认删除原料？", isPresented: $showDeleteConfirm, titleVisibility: .visible) {
                Button("删除原料", role: .destructive) {
                    if let existing { onDelete(existing.id) }
                    dismiss()
                }
                Button("取消", role: .cancel) {}
            }
        }
        .interactiveDismissDisabled(isDirty)
    }
}
