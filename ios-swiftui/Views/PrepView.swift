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
    @State private var historyDocId: String?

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
        List {
            Section {
                FilterBarView(options: filters, selection: $selectedFilter)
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
                Button {
                    dismiss()
                } label: {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(.primary)
                        .frame(width: 40, height: 40)
                        .contentShape(Circle())
                }
                .glassControl(in: Circle(), interactive: true)
                .buttonStyle(.plain)
                .accessibilityLabel("返回配方")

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
        .sheet(isPresented: Binding(
            get: { historyDocId != nil },
            set: { if !$0 { historyDocId = nil } }
        )) {
            if let did = historyDocId,
               let liveDoc = store.state.sopDocs.first(where: { $0.id == did }) {
                PrepHistorySheet(doc: liveDoc) { revId in
                    store.restoreSopRevision(docId: liveDoc.id, revisionId: revId)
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
            HStack(alignment: .center, spacing: 8) {
                VStack(alignment: .leading, spacing: 6) {
                    Button {
                        toggleExpand(doc.id)
                    } label: {
                        HStack(spacing: 8) {
                            Text(doc.title)
                                .font(.title3.weight(.bold))
                                .foregroundStyle(.primary)
                            Text(doc.category)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(.secondary)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 3)
                                .background(Color(.tertiarySystemFill), in: Capsule())
                            Spacer(minLength: 0)
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)

                    if !doc.storage.isEmpty || !doc.shelfLife.isEmpty {
                        HStack(spacing: 6) {
                            if !doc.storage.isEmpty {
                                metaChip(doc.storage, icon: "snowflake")
                            }
                            if !doc.shelfLife.isEmpty {
                                metaChip(doc.shelfLife, icon: "clock")
                            }
                        }
                    }

                    if !doc.variants.isEmpty {
                        PillSelectorView(
                            label: "份量",
                            options: doc.variants.map(\.size),
                            selection: Binding(
                                get: { activePortion },
                                set: { store.selectedPortions[doc.id] = $0 }
                            )
                        )
                    }
                }

                Button {
                    toggleExpand(doc.id)
                } label: {
                    Image(systemName: isExpanded ? "chevron.up" : "chevron.down")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.tertiary)
                        .frame(width: 28, height: 34)
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(isExpanded ? "收起详情" : "展开详情")
            }

            if isExpanded {
                Divider()
                    .padding(.vertical, 2)

                if let v = activeVariant {
                    if !v.ingredients.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        prepSection("配比（\(v.size)）", icon: "leaf.fill") {
                            prepKeyValueBox(v.ingredients)
                        }
                    }
                    if !v.yieldInfo.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        prepSection("参考出杯", icon: "cup.and.saucer.fill") {
                            prepKeyValueBox(v.yieldInfo)
                        }
                    }
                } else if !doc.yieldInfo.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    prepSection("参考出杯", icon: "cup.and.saucer.fill") {
                        prepKeyValueBox(doc.yieldInfo)
                    }
                }

                if !doc.vessel.isEmpty || !doc.utensils.isEmpty {
                    prepSection("器皿与器具", icon: "wrench.and.screwdriver.fill") {
                        prepTextBox([doc.vessel, doc.utensils].filter { !$0.isEmpty }.joined(separator: " · "))
                    }
                }

                if !doc.content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    prepSection("操作步骤", icon: "list.number") {
                        prepTextBox(doc.content, lineSpacing: 5)
                    }
                }

                if !doc.tips.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    prepSection("注意事项", icon: "info.circle.fill", accent: .orange) {
                        prepTextBox(doc.tips, lineSpacing: 4, isNote: true)
                    }
                }

                HStack(spacing: 8) {
                    Spacer()
                    let revCount = doc.revisions?.count ?? 0
                    Button {
                        historyDocId = doc.id
                    } label: {
                        Label(
                            revCount > 0 ? "v\(doc.currentVersion) · 历史 (\(revCount))" : "v\(doc.currentVersion) · 历史",
                            systemImage: "clock.arrow.circlepath"
                        )
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .glassControl(in: Capsule(), interactive: true)
                    }
                    .buttonStyle(.plain)
                }
                .padding(.top, 4)
            }
        }
        .padding(.vertical, 4)
    }

    private func toggleExpand(_ id: String) {
        withAnimation(.spring(response: 0.28, dampingFraction: 0.85)) {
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

    private func prepSection<Content: View>(
        _ title: String,
        icon: String,
        accent: Color = .secondary,
        @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(title, systemImage: icon)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(accent)
            content()
        }
        .padding(.top, 2)
    }

    private func prepKeyValueBox(_ rawText: String) -> some View {
        let lines = rawText
            .replacingOccurrences(of: "\r\n", with: "\n")
            .replacingOccurrences(of: "\r", with: "\n")
            .components(separatedBy: "\n")
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }

        return VStack(alignment: .leading, spacing: 7) {
            ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
                if let kv = splitPrepKeyValue(line) {
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Text(kv.key)
                            .font(.callout.weight(.medium))
                            .foregroundStyle(.secondary)
                            .frame(minWidth: 64, alignment: .leading)
                        Text(kv.value)
                            .font(.body.weight(.medium))
                            .foregroundStyle(.primary)
                            .fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 0)
                    }
                } else {
                    Text(line)
                        .font(.body)
                        .foregroundStyle(.primary)
                        .lineSpacing(4)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func prepTextBox(_ text: String, lineSpacing: CGFloat = 4, isNote: Bool = false) -> some View {
        Text(text.trimmingCharacters(in: .whitespacesAndNewlines))
            .font(.body)
            .foregroundStyle(.primary)
            .lineSpacing(lineSpacing)
            .fixedSize(horizontal: false, vertical: true)
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                isNote
                    ? Color.orange.opacity(scheme == .dark ? 0.16 : 0.10)
                    : Color(.tertiarySystemFill),
                in: RoundedRectangle(cornerRadius: 14, style: .continuous)
            )
    }

    private func splitPrepKeyValue(_ line: String) -> (key: String, value: String)? {
        for sep in ["：", ":"] {
            if let range = line.range(of: sep) {
                let k = String(line[..<range.lowerBound]).trimmingCharacters(in: .whitespaces)
                let v = String(line[range.upperBound...]).trimmingCharacters(in: .whitespaces)
                if !k.isEmpty && !v.isEmpty && k.count <= 14 {
                    return (k, v)
                }
            }
        }
        return nil
    }
}

struct PrepEditorSheet: View {
    @EnvironmentObject private var store: ShopStore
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
    @State private var showSaveVersionAlert = false
    @State private var newVersionNote = ""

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
                                    let isActive = activeVariantIndex == idx
                                    Button {
                                        activeVariantIndex = idx
                                    } label: {
                                        Text(variants[idx].size)
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(isActive ? AppTheme.onBrand(for: scheme) : .primary)
                                            .padding(.horizontal, 12)
                                            .padding(.vertical, 6)
                                            .background {
                                                if isActive {
                                                    Capsule().fill(AppTheme.brand(for: scheme))
                                                }
                                            }
                                            .conditionalGlassPill(!isActive)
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
                    Section("版本管理") {
                        Button {
                            newVersionNote = ""
                            showSaveVersionAlert = true
                        } label: {
                            Label("保存为新版本（当前 v\(existing?.currentVersion ?? 1) → v\((existing?.currentVersion ?? 1) + 1)）", systemImage: "clock.badge.plus")
                        }
                        .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                    .glassSheetRowBackground()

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
                        onSave(buildDoc())
                        dismiss()
                    }
                    .fontWeight(.semibold)
                    .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .alert("保存为新版本", isPresented: $showSaveVersionAlert) {
                TextField("修改备注（选填，如：浸泡时间调整）", text: $newVersionNote)
                Button("保存新版本") {
                    store.saveSopNewVersion(buildDoc(), note: newVersionNote)
                    newVersionNote = ""
                    dismiss()
                }
                Button("取消", role: .cancel) {
                    newVersionNote = ""
                }
            } message: {
                Text("将先把当前已保存的 v\(existing?.currentVersion ?? 1) 存入历史，再写入新内容为 v\((existing?.currentVersion ?? 1) + 1)。")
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

    private func buildDoc() -> SopDoc {
        SopDoc(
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
            variants: variants,
            version: existing?.version,
            revisions: existing?.revisions
        )
    }
}

private struct PrepHistorySheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let doc: SopDoc
    let onRestore: (String) -> Void

    @State private var expandedRevId: String?
    @State private var pendingRestore: SopRevision?

    private var revisions: [SopRevision] {
        doc.revisions ?? []
    }

    var body: some View {
        NavigationStack {
            List {
                Section("当前版本") {
                    HStack {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(spacing: 6) {
                                Text("v\(doc.currentVersion)")
                                    .font(.headline.weight(.bold))
                                Text("使用中")
                                    .font(.caption2.weight(.semibold))
                                    .foregroundStyle(AppTheme.brand(for: scheme))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 2)
                                    .background(AppTheme.brand(for: scheme).opacity(0.14), in: Capsule())
                            }
                            Text("\(doc.title) · \(doc.category)")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        Spacer()
                        Text(doc.updatedAt)
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 2)
                }
                .glassSheetRowBackground()

                Section("历史快照（共 \(revisions.count) 条）") {
                    if revisions.isEmpty {
                        ContentUnavailableView(
                            "暂无历史版本",
                            systemImage: "clock",
                            description: Text("在「编辑备料」底部点击「保存为新版本」即可留档。")
                        )
                        .listRowBackground(Color.clear)
                    } else {
                        ForEach(revisions) { rev in
                            let isExpanded = expandedRevId == rev.id
                            VStack(alignment: .leading, spacing: 8) {
                                Button {
                                    withAnimation(.spring(response: 0.25, dampingFraction: 0.85)) {
                                        expandedRevId = isExpanded ? nil : rev.id
                                    }
                                } label: {
                                    HStack(alignment: .top, spacing: 8) {
                                        VStack(alignment: .leading, spacing: 3) {
                                            HStack(spacing: 6) {
                                                Text("v\(rev.version)")
                                                    .font(.subheadline.weight(.bold))
                                                    .foregroundStyle(.primary)
                                                Text(rev.source == "restore" ? "回滚备份" : "手动保存")
                                                    .font(.caption2.weight(.medium))
                                                    .foregroundStyle(.secondary)
                                                    .padding(.horizontal, 6)
                                                    .padding(.vertical, 2)
                                                    .background(Color(.tertiarySystemFill), in: Capsule())
                                            }
                                            if !rev.note.isEmpty {
                                                Text(rev.note)
                                                    .font(.callout)
                                                    .foregroundStyle(.primary)
                                            }
                                            Text(rev.savedAt)
                                                .font(.caption2)
                                                .foregroundStyle(.tertiary)
                                        }
                                        Spacer()
                                        Image(systemName: isExpanded ? "chevron.up" : "chevron.down")
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(.tertiary)
                                            .padding(.top, 4)
                                    }
                                    .contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)

                                if isExpanded {
                                    Divider()
                                    if !rev.variants.isEmpty {
                                        ForEach(rev.variants) { v in
                                            VStack(alignment: .leading, spacing: 4) {
                                                Text("【\(v.size)】配比明细")
                                                    .font(.caption.weight(.semibold))
                                                    .foregroundStyle(.secondary)
                                                Text(v.ingredients.isEmpty ? "暂未填写" : v.ingredients)
                                                    .font(.callout)
                                                    .foregroundStyle(.primary)
                                                    .frame(maxWidth: .infinity, alignment: .leading)
                                                    .padding(8)
                                                    .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                                            }
                                        }
                                    }
                                    if !rev.content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                                        Text("操作步骤")
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(.secondary)
                                        Text(rev.content)
                                            .font(.callout)
                                            .foregroundStyle(.primary)
                                            .frame(maxWidth: .infinity, alignment: .leading)
                                            .padding(8)
                                            .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                                    }
                                    if !rev.tips.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                                        Text("注意事项")
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(.orange)
                                        Text(rev.tips)
                                            .font(.callout)
                                            .foregroundStyle(.primary)
                                            .frame(maxWidth: .infinity, alignment: .leading)
                                            .padding(8)
                                            .background(Color.orange.opacity(scheme == .dark ? 0.16 : 0.10), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                                    }

                                    HStack {
                                        Spacer()
                                        Button {
                                            pendingRestore = rev
                                        } label: {
                                            Label("恢复此版本", systemImage: "arrow.uturn.backward")
                                                .font(.caption.weight(.semibold))
                                                .foregroundStyle(AppTheme.brand(for: scheme))
                                                .padding(.horizontal, 12)
                                                .padding(.vertical, 6)
                                                .glassControl(in: Capsule(), interactive: true)
                                        }
                                        .buttonStyle(.plain)
                                    }
                                    .padding(.top, 4)
                                }
                            }
                            .padding(.vertical, 4)
                        }
                        .glassSheetRowBackground()
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .navigationTitle("备料版本历史")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") { dismiss() }
                }
            }
            .confirmationDialog(
                "确认恢复到 v\(pendingRestore?.version ?? 1)？",
                isPresented: Binding(
                    get: { pendingRestore != nil },
                    set: { if !$0 { pendingRestore = nil } }
                ),
                titleVisibility: .visible
            ) {
                Button("恢复此版本") {
                    if let rev = pendingRestore {
                        onRestore(rev.id)
                    }
                    pendingRestore = nil
                    dismiss()
                }
                Button("取消", role: .cancel) {
                    pendingRestore = nil
                }
            } message: {
                Text("当前版本会先自动备份到历史记录，不会丢失。")
            }
        }
    }
}
