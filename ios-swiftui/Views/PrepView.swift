import SwiftUI

private enum PrepEditorTarget: Identifiable {
    case create
    case edit(SopDoc)

    var id: String {
        switch self {
        case .create: return "create"
        case .edit(let d): return "edit-\(d.id)"
        }
    }

    var existing: SopDoc? {
        switch self {
        case .create: return nil
        case .edit(let d): return d
        }
    }
}

struct PrepView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    @State private var searchText = ""
    @State private var selectedFilter = "全部"
    @State private var expandedIds: Set<String> = []
    @State private var editorTarget: PrepEditorTarget?

    private var filters: [String] {
        ["全部"] + store.state.settings.prepCategories
    }

    private var filteredDocs: [SopDoc] {
        store.state.sopDocs.filter { doc in
            if selectedFilter != "全部" && doc.category != selectedFilter { return false }
            let q = searchText.trimmingCharacters(in: .whitespaces).lowercased()
            if q.isEmpty { return true }
            return doc.title.lowercased().contains(q)
                || doc.category.lowercased().contains(q)
                || doc.content.lowercased().contains(q)
                || doc.tips.lowercased().contains(q)
                || doc.variants.contains { $0.ingredients.lowercased().contains(q) }
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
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
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.vertical, 2)
                    }
                    .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
                    .listRowBackground(Color.clear)
                }

                if filteredDocs.isEmpty {
                    Section {
                        ContentUnavailableView(
                            "暂无匹配的备料标准",
                            systemImage: "list.clipboard",
                            description: Text("点击右上角「+」添加新的备料标准")
                        )
                        .listRowBackground(Color.clear)
                    }
                } else {
                    ForEach(filteredDocs) { doc in
                        Section {
                            prepRow(doc)
                                .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                                    Button(role: .destructive) {
                                        store.deleteSop(doc.id)
                                    } label: {
                                        Label("删除", systemImage: "trash")
                                    }
                                    Button {
                                        editorTarget = .edit(doc)
                                    } label: {
                                        Label("编辑", systemImage: "pencil")
                                    }
                                    .tint(AppTheme.brand(for: scheme))
                                }
                                .glassSheetRowBackground()
                        }
                    }
                }
            }
            .listStyle(.insetGrouped)
            .listSectionSpacing(10)
            .scrollContentBackground(.hidden)
            .contentMargins(.top, 4, for: .scrollContent)
            .toolbar(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .top, spacing: 0) {
                HStack(spacing: 8) {
                    Button("完成") { dismiss() }
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.primary)
                        .padding(.horizontal, 12)
                        .frame(height: 40)
                        .glassControl(in: Capsule(), interactive: true)
                        .buttonStyle(.plain)

                    CompactSearchField(prompt: "搜索备料名称或步骤...", text: $searchText)

                    GlassAddButton(accessibilityLabel: "新增备料") {
                        editorTarget = .create
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 12)
                .topBarBackdrop()
            }
            .sheet(item: $editorTarget) { target in
                PrepEditorSheet(
                    existing: target.existing,
                    categories: store.state.settings.prepCategories
                ) { saved in
                    store.upsertSop(saved)
                } onDelete: { id in
                    store.deleteSop(id)
                }
                .glassSheetStyle()
                .tint(AppTheme.brand(for: scheme))
            }
        }
    }

    private func prepRow(_ doc: SopDoc) -> some View {
        let isExpanded = expandedIds.contains(doc.id)
        let activePortion = store.selectedPortions[doc.id] ?? doc.variants.first?.size ?? ""
        let activeVariant = doc.variants.first(where: { $0.size == activePortion }) ?? doc.variants.first

        return VStack(alignment: .leading, spacing: 10) {
            Button {
                toggleExpand(doc.id)
            } label: {
                HStack(alignment: .top, spacing: 8) {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(spacing: 8) {
                            Text(doc.title)
                                .font(.headline)
                                .foregroundStyle(.primary)
                            Text(doc.category)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(.secondary)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 3)
                                .background(Color(.tertiarySystemFill), in: Capsule())
                        }

                        HStack(spacing: 6) {
                            if !doc.storage.isEmpty {
                                metaChip(doc.storage, icon: "snowflake")
                            }
                            if !doc.shelfLife.isEmpty {
                                metaChip(doc.shelfLife, icon: "clock")
                            }
                        }
                    }
                    Spacer()
                    Image(systemName: isExpanded ? "chevron.up" : "chevron.down")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.tertiary)
                        .frame(width: 28, height: 34)
                        .contentShape(Rectangle())
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            if !doc.variants.isEmpty {
                HStack(spacing: 6) {
                    Text("份量")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    ForEach(doc.variants) { v in
                        Button {
                            store.selectedPortions[doc.id] = v.size
                        } label: {
                            Text(v.size)
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(v.size == activePortion ? AppTheme.onBrand(for: scheme) : .primary)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(
                                    v.size == activePortion
                                        ? AppTheme.brand(for: scheme)
                                        : Color(.tertiarySystemFill),
                                    in: Capsule()
                                )
                                .contentShape(Capsule())
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            if isExpanded {
                Divider()

                if let v = activeVariant {
                    if !v.ingredients.isEmpty {
                        detailBlock("配比（\(v.size)）", text: v.ingredients)
                    }
                    if !v.yieldInfo.isEmpty {
                        detailBlock("参考出杯", text: v.yieldInfo)
                    }
                } else if !doc.yieldInfo.isEmpty {
                    detailBlock("参考出杯", text: doc.yieldInfo)
                }

                if !doc.vessel.isEmpty || !doc.utensils.isEmpty {
                    detailBlock("器皿与器具", text: [doc.vessel, doc.utensils].filter { !$0.isEmpty }.joined(separator: " · "))
                }
                if !doc.content.isEmpty {
                    detailBlock("操作步骤", text: doc.content)
                }
                if !doc.tips.isEmpty {
                    detailBlock("注意事项", text: doc.tips)
                }

                HStack {
                    Spacer()
                    Button {
                        editorTarget = .edit(doc)
                    } label: {
                        Label("编辑", systemImage: "pencil")
                            .font(.caption.weight(.semibold))
                    }
                    .buttonStyle(.bordered)
                }
            }
        }
        .padding(.vertical, 4)
    }

    private func toggleExpand(_ id: String) {
        withAnimation(.spring(response: 0.3, dampingFraction: 0.85)) {
            if expandedIds.contains(id) {
                expandedIds.remove(id)
            } else {
                expandedIds.insert(id)
            }
        }
    }

    private func metaChip(_ text: String, icon: String) -> some View {
        HStack(spacing: 3) {
            Image(systemName: icon)
            Text(text)
        }
        .font(.caption2)
        .foregroundStyle(.secondary)
        .padding(.horizontal, 8)
        .padding(.vertical, 3)
        .background(Color(.tertiarySystemFill), in: Capsule())
    }

    private func detailBlock(_ title: String, text: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            Text(text)
                .font(.body)
                .lineSpacing(4)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

struct PrepEditorSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let existing: SopDoc?
    let categories: [String]
    let onSave: (SopDoc) -> Void
    let onDelete: (String) -> Void

    @State private var title: String
    @State private var category: String
    @State private var storage: String
    @State private var shelfLife: String
    @State private var vessel: String
    @State private var utensils: String
    @State private var yieldInfo: String
    @State private var content: String
    @State private var tips: String
    @State private var variants: [PrepVariant]
    @State private var activeVariantIndex = 0
    @State private var newPortionName = ""
    @State private var showDeleteConfirm = false

    private var isDirty: Bool {
        if let existing {
            return title != existing.title
                || category != existing.category
                || content != existing.content
                || tips != existing.tips
                || vessel != existing.vessel
                || utensils != existing.utensils
        }
        return !title.trimmingCharacters(in: .whitespaces).isEmpty
            || !content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var displayCategories: [String] {
        if let existing, !existing.category.isEmpty, !categories.contains(existing.category) {
            return [existing.category] + categories
        }
        return categories.isEmpty ? ShopState.defaultPrepCategories : categories
    }

    init(
        existing: SopDoc?,
        categories: [String],
        onSave: @escaping (SopDoc) -> Void,
        onDelete: @escaping (String) -> Void
    ) {
        self.existing = existing
        self.categories = categories
        self.onSave = onSave
        self.onDelete = onDelete

        if let d = existing {
            _title = State(initialValue: d.title)
            _category = State(initialValue: categories.contains(d.category) ? d.category : d.category)
            _storage = State(initialValue: d.storage)
            _shelfLife = State(initialValue: d.shelfLife)
            _vessel = State(initialValue: d.vessel)
            _utensils = State(initialValue: d.utensils)
            _yieldInfo = State(initialValue: d.yieldInfo)
            _content = State(initialValue: d.content)
            _tips = State(initialValue: d.tips)
            _variants = State(initialValue: d.variants)
        } else {
            _title = State(initialValue: "")
            _category = State(initialValue: categories.first ?? ShopState.defaultPrepCategories[0])
            _storage = State(initialValue: "")
            _shelfLife = State(initialValue: "")
            _vessel = State(initialValue: "")
            _utensils = State(initialValue: "")
            _yieldInfo = State(initialValue: "")
            _content = State(initialValue: "")
            _tips = State(initialValue: "")
            _variants = State(initialValue: [])
        }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("基本信息") {
                    TextField("备料标题 *", text: $title)
                    Picker("分类", selection: $category) {
                        ForEach(displayCategories, id: \.self) { cat in
                            Text(cat).tag(cat)
                        }
                    }
                    TextField("保存方式（如：冷藏保存）", text: $storage)
                    TextField("保质期（如：4小时）", text: $shelfLife)
                }
                .glassSheetRowBackground()

                Section("多份量配比（可选）") {
                    if !variants.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(variants.indices, id: \.self) { idx in
                                    Button {
                                        activeVariantIndex = idx
                                    } label: {
                                        Text(variants[idx].size)
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(activeVariantIndex == idx ? AppTheme.onBrand(for: scheme) : .primary)
                                            .padding(.horizontal, 12)
                                            .padding(.vertical, 6)
                                            .background(
                                                activeVariantIndex == idx
                                                    ? AppTheme.brand(for: scheme)
                                                    : Color(.tertiarySystemFill),
                                                in: Capsule()
                                            )
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    }

                    HStack {
                        TextField("新增份量（如：1份 / 2份）", text: $newPortionName)
                        Button("添加") {
                            let s = newPortionName.trimmingCharacters(in: .whitespaces)
                            guard !s.isEmpty, !variants.contains(where: { $0.size == s }) else { return }
                            variants.append(PrepVariant(size: s, ingredients: "", yieldInfo: ""))
                            activeVariantIndex = variants.count - 1
                            newPortionName = ""
                        }
                        .disabled(newPortionName.trimmingCharacters(in: .whitespaces).isEmpty)
                    }

                    if variants.indices.contains(activeVariantIndex) {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text("【\(variants[activeVariantIndex].size)】配比明细")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(.secondary)
                                Spacer()
                                Button("移除该份量", role: .destructive) {
                                    variants.remove(at: activeVariantIndex)
                                    activeVariantIndex = max(0, activeVariantIndex - 1)
                                }
                                .font(.caption)
                            }
                            TextEditor(text: $variants[activeVariantIndex].ingredients)
                                .frame(minHeight: 72)
                        }

                        VStack(alignment: .leading, spacing: 6) {
                            Text("【\(variants[activeVariantIndex].size)】参考出杯")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                            TextEditor(text: $variants[activeVariantIndex].yieldInfo)
                                .frame(minHeight: 54)
                        }
                    }
                }

                .glassSheetRowBackground()

                Section("器皿与通用出杯") {
                    TextField("器皿（如：保温桶）", text: $vessel)
                    TextField("器具（如：电子秤、滤网）", text: $utensils)
                    TextField("通用参考出杯", text: $yieldInfo)
                }

                .glassSheetRowBackground()

                Section("制作步骤") {
                    TextEditor(text: $content)
                        .frame(minHeight: 100)
                }

                .glassSheetRowBackground()

                Section("注意事项") {
                    TextEditor(text: $tips)
                        .frame(minHeight: 68)
                }

                .glassSheetRowBackground()

                if existing != nil {
                    Section {
                        Button("删除备料", role: .destructive) {
                            showDeleteConfirm = true
                        }
                    }
                    .glassSheetRowBackground()
                }
            }
            .scrollContentBackground(.hidden)
            .navigationTitle(existing == nil ? "新增备料" : "编辑备料")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(existing == nil ? "保存" : "保存修改") {
                        let doc = SopDoc(
                            id: existing?.id ?? "bl_\(UUID().uuidString.prefix(8))",
                            title: title.trimmingCharacters(in: .whitespaces),
                            category: category,
                            storage: storage,
                            shelfLife: shelfLife,
                            vessel: vessel,
                            utensils: utensils,
                            summary: existing?.summary ?? "",
                            content: content,
                            tips: tips,
                            yieldInfo: yieldInfo,
                            variants: variants
                        )
                        onSave(doc)
                        dismiss()
                    }
                    .fontWeight(.semibold)
                    .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .confirmationDialog("确认删除该备料？", isPresented: $showDeleteConfirm, titleVisibility: .visible) {
                Button("删除备料", role: .destructive) {
                    if let existing { onDelete(existing.id) }
                    dismiss()
                }
                Button("取消", role: .cancel) {}
            }
        }
        .interactiveDismissDisabled(isDirty)
    }
}
