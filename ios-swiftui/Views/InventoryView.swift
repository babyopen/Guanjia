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
        ScrollView {
            VStack(spacing: 12) {
                // 内联搜索 + 新原料按钮
                HStack(spacing: 8) {
                    HStack(spacing: 8) {
                        Image(systemName: "magnifyingglass")
                            .foregroundStyle(.secondary)
                        TextField("搜索原料名或分类...", text: $searchText)
                            .font(.subheadline)
                            .textInputAutocapitalization(.never)
                        if !searchText.isEmpty {
                            Button { searchText = "" } label: {
                                Image(systemName: "xmark.circle.fill")
                                    .foregroundStyle(.secondary)
                                    .frame(width: 28, height: 28)
                                    .contentShape(Circle())
                            }
                            .accessibilityLabel("清空搜索")
                        }
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .glassControl(in: Capsule(), interactive: false)

                    Button {
                        editorTarget = .create
                    } label: {
                        Image(systemName: "plus")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(.white)
                            .frame(width: 42, height: 42)
                            .background(AppTheme.brand(for: scheme), in: Circle())
                            .contentShape(Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("新增原料")
                }

                // 分类筛选胶囊
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(filters, id: \.self) { f in
                            Button {
                                selectedFilter = f
                            } label: {
                                Text(f)
                                    .font(.caption.weight(.semibold))
                                    .padding(.horizontal, 14)
                                    .padding(.vertical, 8)
                                    .filterChip(selected: selectedFilter == f)
                                    .contentShape(Capsule())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }

                // 统计卡片
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 4) {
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
                    .padding(14)
                    .contentCard(cornerRadius: 18)

                    VStack(alignment: .leading, spacing: 4) {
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
                    .padding(14)
                    .contentCard(cornerRadius: 18)
                }

                // 库存列表
                if filteredItems.isEmpty {
                    VStack(spacing: 8) {
                        Image(systemName: "shippingbox")
                            .font(.largeTitle)
                            .foregroundStyle(.secondary)
                        Text("没有匹配的原料")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 48)
                    .contentCard(cornerRadius: 22)
                } else {
                    LazyVStack(spacing: 10) {
                        ForEach(filteredItems) { item in
                            inventoryCard(item)
                        }
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 10)
            .padding(.bottom, 104)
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
            .presentationCornerRadius(32)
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

    private func inventoryCard(_ item: InventoryItem) -> some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 6) {
                    Text(item.name)
                        .font(.headline)
                        .lineLimit(1)
                    Text(item.category)
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 2)
                        .background(Color.primary.opacity(0.08), in: Capsule())
                    if item.isLowStock {
                        StatusBadge(text: "需补货", color: AppTheme.statusDanger(for: scheme))
                    }
                }
                HStack(spacing: 8) {
                    Text("警戒值: ≤ \(item.formattedMinQty) \(item.unit)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Button {
                        editorTarget = .edit(item)
                    } label: {
                        Label("编辑", systemImage: "pencil")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(AppTheme.brand(for: scheme))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(AppTheme.brand(for: scheme).opacity(0.12), in: Capsule())
                            .contentShape(Capsule())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("编辑\(item.name)")
                }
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
                        .frame(width: 40, height: 40)
                        .background(Color.primary.opacity(0.09), in: Circle())
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("减少\(item.name)库存")

                if inlineEditId == item.id {
                    TextField("", text: $inlineQtyText)
                        .keyboardType(.decimalPad)
                        .multilineTextAlignment(.center)
                        .font(.subheadline.bold())
                        .frame(width: 58)
                        .padding(.vertical, 7)
                        .background(Color.primary.opacity(0.08), in: RoundedRectangle(cornerRadius: 10))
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
                        .frame(minWidth: 46, minHeight: 40)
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
                        .foregroundStyle(.white)
                        .frame(width: 40, height: 40)
                        .background(AppTheme.brand(for: scheme), in: Circle())
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("增加\(item.name)库存")
            }
        }
        .padding(14)
        .contentCard(cornerRadius: 20)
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
            .alert("确认删除原料？", isPresented: $showDeleteConfirm) {
                Button("取消", role: .cancel) {}
                Button("删除", role: .destructive) {
                    if let existing { onDelete(existing.id) }
                    dismiss()
                }
            }
        }
    }
}
