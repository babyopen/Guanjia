import SwiftUI

struct PrepView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    @State private var searchText = ""
    @State private var selectedFilter = "全部"
    @State private var expandedIds: Set<String> = []
    @State private var selectedPortions: [String: String] = [:]
    @State private var editingDoc: SopDoc?
    @State private var showEditor = false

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
            ZStack {
                AmbientBackgroundView()
                ScrollView {
                    VStack(spacing: 12) {
                        HStack(spacing: 8) {
                            HStack(spacing: 8) {
                                Image(systemName: "magnifyingglass")
                                    .foregroundStyle(.secondary)
                                TextField("搜索备料名称、器皿或步骤...", text: $searchText)
                                    .font(.subheadline)
                                    .textInputAutocapitalization(.never)
                                if !searchText.isEmpty {
                                    Button { searchText = "" } label: {
                                        Image(systemName: "xmark.circle.fill")
                                            .foregroundStyle(.secondary)
                                    }
                                }
                            }
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                            .glassControl(in: Capsule(), interactive: false)

                            Button {
                                editingDoc = nil
                                showEditor = true
                            } label: {
                                Image(systemName: "plus")
                                    .font(.subheadline.weight(.bold))
                                    .foregroundStyle(.white)
                                    .frame(width: 40, height: 40)
                                    .background(AppTheme.brand(for: scheme), in: Circle())
                            }
                            .buttonStyle(.plain)
                        }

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
                        }

                        if filteredDocs.isEmpty {
                            VStack(spacing: 8) {
                                Image(systemName: "list.clipboard")
                                    .font(.largeTitle)
                                    .foregroundStyle(.secondary)
                                Text("暂无匹配的备料标准")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 48)
                            .contentCard(cornerRadius: 22)
                        } else {
                            LazyVStack(spacing: 12) {
                                ForEach(filteredDocs) { doc in
                                    prepCard(doc)
                                }
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .padding(.bottom, 32)
                }
            }
            .navigationTitle("备料")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("完成") { dismiss() }
                }
            }
            .sheet(isPresented: $showEditor) {
                PrepEditorSheet(
                    existing: editingDoc,
                    categories: store.state.settings.prepCategories
                ) { saved in
                    store.upsertSop(saved)
                } onDelete: { id in
                    store.deleteSop(id)
                }
                .presentationCornerRadius(32)
            }
        }
    }

    private func prepCard(_ doc: SopDoc) -> some View {
        let isExpanded = expandedIds.contains(doc.id)
        let activePortion = selectedPortions[doc.id] ?? doc.variants.first?.size ?? ""
        let activeVariant = doc.variants.first(where: { $0.size == activePortion }) ?? doc.variants.first

        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .leading, spacing: 6) {
                    HStack(spacing: 8) {
                        Text(doc.title)
                            .font(.headline)
                        Text(doc.category)
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.secondary)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(Color.primary.opacity(0.08), in: Capsule())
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
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(.secondary)
                    .padding(8)
                    .background(Color.primary.opacity(0.06), in: Circle())
            }

            if !doc.variants.isEmpty {
                HStack(spacing: 6) {
                    Text("份量:")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    ForEach(doc.variants) { v in
                        Button {
                            selectedPortions[doc.id] = v.size
                        } label: {
                            Text(v.size)
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(v.size == activePortion ? .white : .primary)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(
                                    v.size == activePortion
                                        ? AppTheme.brand(for: scheme)
                                        : Color.primary.opacity(0.08),
                                    in: Capsule()
                                )
                        }
                        .buttonStyle(.plain)
                    }
                }
            }

            if isExpanded {
                Divider().opacity(0.35)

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
                        editingDoc = doc
                        showEditor = true
                    } label: {
                        Label("编辑", systemImage: "pencil")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(AppTheme.brand(for: scheme))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 6)
                            .background(AppTheme.brand(for: scheme).opacity(0.12), in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(16)
        .contentCard(cornerRadius: 22)
        .onTapGesture {
            withAnimation(.spring(response: 0.3, dampingFraction: 0.85)) {
                if isExpanded { expandedIds.remove(doc.id) } else { expandedIds.insert(doc.id) }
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
        .background(Color.primary.opacity(0.06), in: Capsule())
    }

    private func detailBlock(_ title: String, text: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.caption.weight(.semibold))
                .foregroundStyle(.secondary)
            Text(text)
                .font(.subheadline)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}

struct PrepEditorSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let existing: SopDoc?
    let categories: [String]
    let onSave: (SopDoc) -> Void
    let onDelete: (String) -> Void

    @State private var title = ""
    @State private var category = ""
    @State private var storage = ""
    @State private var shelfLife = ""
    @State private var vessel = ""
    @State private var utensils = ""
    @State private var yieldInfo = ""
    @State private var content = ""
    @State private var tips = ""
    @State private var variants: [PrepVariant] = []
    @State private var activeVariantIndex = 0
    @State private var newPortionName = ""
    @State private var showDeleteConfirm = false

    var body: some View {
        NavigationStack {
            Form {
                Section("基本信息") {
                    TextField("备料标题 *", text: $title)
                    Picker("分类", selection: $category) {
                        ForEach(categories, id: \.self) { cat in
                            Text(cat).tag(cat)
                        }
                    }
                    TextField("保存方式（如：冷藏保存）", text: $storage)
                    TextField("保质期（如：4小时）", text: $shelfLife)
                }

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
                                            .foregroundStyle(activeVariantIndex == idx ? .white : .primary)
                                            .padding(.horizontal, 12)
                                            .padding(.vertical, 6)
                                            .background(
                                                activeVariantIndex == idx
                                                    ? AppTheme.brand(for: scheme)
                                                    : Color.primary.opacity(0.08),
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

                Section("器皿与通用出杯") {
                    TextField("器皿（如：保温桶）", text: $vessel)
                    TextField("器具（如：电子秤、滤网）", text: $utensils)
                    TextField("通用参考出杯", text: $yieldInfo)
                }

                Section("制作步骤") {
                    TextEditor(text: $content)
                        .frame(minHeight: 100)
                }

                Section("注意事项") {
                    TextEditor(text: $tips)
                        .frame(minHeight: 68)
                }

                if existing != nil {
                    Section {
                        Button("删除备料", role: .destructive) {
                            showDeleteConfirm = true
                        }
                    }
                }
            }
            .navigationTitle(existing == nil ? "新增备料" : "编辑备料")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("保存") {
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
            .alert("确认删除该备料？", isPresented: $showDeleteConfirm) {
                Button("取消", role: .cancel) {}
                Button("删除", role: .destructive) {
                    if let existing { onDelete(existing.id) }
                    dismiss()
                }
            }
            .onAppear {
                if let d = existing {
                    title = d.title
                    category = categories.contains(d.category) ? d.category : (categories.first ?? d.category)
                    storage = d.storage
                    shelfLife = d.shelfLife
                    vessel = d.vessel
                    utensils = d.utensils
                    yieldInfo = d.yieldInfo
                    content = d.content
                    tips = d.tips
                    variants = d.variants
                } else {
                    category = categories.first ?? ShopState.defaultPrepCategories[0]
                }
            }
        }
    }
}
