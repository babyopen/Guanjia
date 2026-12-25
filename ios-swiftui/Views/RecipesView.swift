import SwiftUI

private enum RecipeEditorTarget: Identifiable {
    case create
    case edit(Recipe)

    var id: String {
        switch self {
        case .create: return "create"
        case .edit(let r): return "edit-\(r.id)"
        }
    }

    var existing: Recipe? {
        switch self {
        case .create: return nil
        case .edit(let r): return r
        }
    }
}

struct RecipesView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme
    @Binding var showPrep: Bool
    @Binding var searchText: String
    @Binding var selectedFilter: String

    @State private var expandedIds: Set<String> = []
    @State private var editorTarget: RecipeEditorTarget?
    @State private var pendingDeleteRecipe: Recipe?
    @State private var historyRecipeId: String?

    private var filters: [String] {
        ["全部", "仅看收藏"] + store.state.settings.recipeCategories
    }

    private var filteredRecipes: [Recipe] {
        let q = searchText.trimmingCharacters(in: .whitespaces).lowercased()
        return store.state.recipes.filter { r in
            if selectedFilter == "仅看收藏" && !r.favorite { return false }
            if selectedFilter != "全部" && selectedFilter != "仅看收藏" && r.category != selectedFilter { return false }
            if q.isEmpty { return true }
            return r.name.lowercased().contains(q)
                || r.category.lowercased().contains(q)
                || r.size.lowercased().contains(q)
                || r.ingredients.lowercased().contains(q)
                || r.steps.lowercased().contains(q)
                || r.variants.contains {
                    $0.size.lowercased().contains(q)
                        || $0.ingredients.lowercased().contains(q)
                        || $0.steps.lowercased().contains(q)
                }
        }
    }

    var body: some View {
        NavigationStack {
            List {
                // 分类筛选栏
                Section {
                    FilterBarView(options: filters, selection: $selectedFilter)
                    .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
                    .listRowBackground(Color.clear)
                }

                // 配方列表
                if filteredRecipes.isEmpty {
                    Section {
                        ContentUnavailableView(
                            store.state.recipes.isEmpty ? "还没有配方" : "没有匹配的配方",
                            systemImage: "cup.and.saucer",
                            description: Text(store.state.recipes.isEmpty ? "点击右上角「+」开始添加第一杯配方" : "换个关键词或分类试试")
                        )
                        .listRowBackground(Color.clear)
                    }
                } else {
                    ForEach(filteredRecipes) { recipe in
                        Section {
                            recipeRow(recipe)
                                .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                                    Button(role: .destructive) {
                                        pendingDeleteRecipe = recipe
                                    } label: {
                                        Label("删除", systemImage: "trash")
                                    }
                                    Button {
                                        editorTarget = .edit(recipe)
                                    } label: {
                                        Label("编辑", systemImage: "pencil")
                                    }
                                    .tint(AppTheme.brand(for: scheme))
                                }
                                .swipeActions(edge: .leading, allowsFullSwipe: true) {
                                    Button {
                                        store.toggleFavorite(recipe.id)
                                    } label: {
                                        Label(
                                            recipe.favorite ? "取消收藏" : "收藏",
                                            systemImage: recipe.favorite ? "heart.slash" : "heart"
                                        )
                                    }
                                    .tint(.pink)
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
                    CompactSearchField(prompt: "搜索饮品、原料或步骤...", text: $searchText)

                    Button {
                        showPrep = true
                    } label: {
                        Label("备料", systemImage: "list.clipboard")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.primary)
                            .padding(.horizontal, 12)
                            .frame(height: 40)
                            .glassControl(in: Capsule(), interactive: true)
                    }
                    .buttonStyle(.plain)

                    GlassAddButton(accessibilityLabel: "新增配方") {
                        editorTarget = .create
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 12)
                .topBarBackdrop()
            }
            .navigationDestination(isPresented: $showPrep) {
                PrepView()
            }
        }
        .sheet(item: $editorTarget) { target in
            RecipeEditorSheet(
                existing: target.existing,
                categories: store.state.settings.recipeCategories
            ) { saved in
                store.upsertRecipe(saved)
            } onDelete: { id in
                store.deleteRecipe(id)
            }
            .glassSheetStyle()
            .tint(AppTheme.brand(for: scheme))
        }
        .sheet(isPresented: Binding(
            get: { historyRecipeId != nil },
            set: { if !$0 { historyRecipeId = nil } }
        )) {
            if let rid = historyRecipeId,
               let liveRecipe = store.state.recipes.first(where: { $0.id == rid }) {
                RecipeHistorySheet(recipe: liveRecipe) { revId in
                    store.restoreRecipeRevision(recipeId: liveRecipe.id, revisionId: revId)
                }
                .glassSheetStyle()
                .tint(AppTheme.brand(for: scheme))
            }
        }
        .confirmationDialog(
            "确认删除「\(pendingDeleteRecipe?.name ?? "")」？",
            isPresented: Binding(
                get: { pendingDeleteRecipe != nil },
                set: { if !$0 { pendingDeleteRecipe = nil } }
            ),
            titleVisibility: .visible
        ) {
            Button("删除配方", role: .destructive) {
                if let r = pendingDeleteRecipe {
                    store.deleteRecipe(r.id)
                    expandedIds.remove(r.id)
                }
                pendingDeleteRecipe = nil
            }
            Button("取消", role: .cancel) {
                pendingDeleteRecipe = nil
            }
        } message: {
            Text("删除后将无法撤销，建议先备份数据。")
        }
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

    private func recipeRow(_ recipe: Recipe) -> some View {
        let isExpanded = expandedIds.contains(recipe.id)
        let activeSize = store.selectedSizes[recipe.id] ?? recipe.variants.first?.size ?? recipe.size
        let activeVariant = recipe.variants.first(where: { $0.size == activeSize }) ?? recipe.variants.first
        let ingredients = activeVariant?.ingredients ?? recipe.ingredients
        let steps = activeVariant?.steps ?? recipe.steps

        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 8) {
                VStack(alignment: .leading, spacing: 6) {
                    Button {
                        toggleExpand(recipe.id)
                    } label: {
                        HStack(spacing: 8) {
                            Text(recipe.name)
                                .font(.title3.weight(.bold))
                                .foregroundStyle(.primary)
                            Text(recipe.category)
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

                    if !recipe.variants.isEmpty {
                        PillSelectorView(
                            label: "规格",
                            options: recipe.variants.map(\.size),
                            selection: Binding(
                                get: { activeSize },
                                set: { store.selectedSizes[recipe.id] = $0 }
                            )
                        )
                    }
                }

                Button {
                    store.toggleFavorite(recipe.id)
                } label: {
                    Image(systemName: recipe.favorite ? "heart.fill" : "heart")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(recipe.favorite ? .pink : .secondary)
                        .frame(width: 34, height: 34)
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(recipe.favorite ? "取消收藏\(recipe.name)" : "收藏\(recipe.name)")

                Button {
                    toggleExpand(recipe.id)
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

                VStack(alignment: .leading, spacing: 10) {
                    Label("原料配比（\(activeSize)）", systemImage: "leaf.fill")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.secondary)
                    if ingredients.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        Text("暂未填写")
                            .font(.body)
                            .foregroundStyle(.tertiary)
                    } else {
                        StructuredRecipeIngredientsView(rawText: ingredients)
                    }
                }

                VStack(alignment: .leading, spacing: 10) {
                    Label("制作步骤", systemImage: "list.number")
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.secondary)
                    if steps.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                        Text("暂未填写")
                            .font(.body)
                            .foregroundStyle(.tertiary)
                    } else {
                        StructuredRecipeStepsView(rawText: steps)
                    }
                }
                .padding(.top, 4)

                HStack(spacing: 8) {
                    Spacer()
                    let revCount = recipe.revisions?.count ?? 0
                    Button {
                        historyRecipeId = recipe.id
                    } label: {
                        Label(
                            revCount > 0 ? "v\(recipe.currentVersion) · 历史 (\(revCount))" : "v\(recipe.currentVersion) · 历史",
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
}

struct RecipeEditorSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let existing: Recipe?
    let categories: [String]
    let onSave: (Recipe) -> Void
    let onDelete: (String) -> Void

    private let presetSizes = ["中杯", "大杯", "霸王杯"]

    @State private var name: String
    @State private var category: String
    @State private var favorite: Bool
    @State private var variants: [CupVariant]
    @State private var activeVariantIndex = 0
    @State private var customSizeName = ""
    @State private var showAddCustomSize = false
    @State private var newSnippetName = ""
    @State private var snippetAlertTarget: SnippetTarget?
    @State private var editingSnippet: SnippetEditTarget?
    @State private var editingSnippetText = ""
    @State private var pendingDeleteSnippet: SnippetEditTarget?
    @State private var showDeleteConfirm = false
    @State private var showSaveVersionAlert = false
    @State private var newVersionNote = ""
    @FocusState private var focusedField: EditorFocus?

    private enum EditorFocus: Hashable {
        case name, variantName, ingredients, steps
    }

    private enum SnippetTarget {
        case ingredient, step
    }

    private struct SnippetEditTarget {
        let tag: String
        let isIngredient: Bool
    }

    private var isDirty: Bool {
        if let existing {
            let origVariants = existing.variants.isEmpty
                ? [CupVariant(size: existing.size, ingredients: existing.ingredients, steps: existing.steps)]
                : existing.variants
            return name != existing.name
                || category != existing.category
                || favorite != existing.favorite
                || variants != origVariants
        }
        return !name.trimmingCharacters(in: .whitespaces).isEmpty
            || variants.contains { !$0.ingredients.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !$0.steps.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    }

    private var displayCategories: [String] {
        if let existing, !existing.category.isEmpty, !categories.contains(existing.category) {
            return [existing.category] + categories
        }
        return categories.isEmpty ? ["奶茶系列"] : categories
    }

    init(
        existing: Recipe?,
        categories: [String],
        onSave: @escaping (Recipe) -> Void,
        onDelete: @escaping (String) -> Void
    ) {
        self.existing = existing
        self.categories = categories
        self.onSave = onSave
        self.onDelete = onDelete

        if let r = existing {
            let initialCats = categories.isEmpty ? [r.category] : categories
            _name = State(initialValue: r.name)
            _category = State(initialValue: initialCats.contains(r.category) ? r.category : r.category)
            _favorite = State(initialValue: r.favorite)
            _variants = State(
                initialValue: r.variants.isEmpty
                    ? [CupVariant(size: r.size, ingredients: r.ingredients, steps: r.steps)]
                    : r.variants
            )
        } else {
            _name = State(initialValue: "")
            _category = State(initialValue: categories.first ?? "奶茶系列")
            _favorite = State(initialValue: false)
            _variants = State(initialValue: [CupVariant(size: "中杯", ingredients: "", steps: "")])
        }
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("基本信息") {
                    TextField("饮品名称 *", text: $name)
                        .focused($focusedField, equals: .name)
                    Picker("分类", selection: $category) {
                        ForEach(displayCategories, id: \.self) { cat in
                            Text(cat).tag(cat)
                        }
                    }
                    Toggle("标为收藏", isOn: $favorite)
                }
                .glassSheetRowBackground()

                Section("杯型规格") {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(variants.indices, id: \.self) { idx in
                                let isActive = activeVariantIndex == idx
                                Button {
                                    activeVariantIndex = idx
                                } label: {
                                    Text(variants[idx].size.isEmpty ? "未命名" : variants[idx].size)
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(isActive ? AppTheme.onBrand(for: scheme) : .primary)
                                        .padding(.horizontal, 14)
                                        .padding(.vertical, 7)
                                        .background {
                                            if isActive {
                                                Capsule().fill(AppTheme.brand(for: scheme))
                                            }
                                        }
                                        .modifier(ConditionalGlassPill(enabled: !isActive))
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.vertical, 2)
                    }

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(presetSizes, id: \.self) { preset in
                                let exists = variants.contains(where: { $0.size == preset })
                                Button {
                                    addVariant(preset)
                                } label: {
                                    Text("+ \(preset)")
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(exists ? Color.secondary : AppTheme.brand(for: scheme))
                                        .padding(.horizontal, 11)
                                        .padding(.vertical, 6)
                                        .glassControl(in: Capsule(), interactive: !exists)
                                        .opacity(exists ? 0.55 : 1)
                                }
                                .buttonStyle(.plain)
                                .disabled(exists)
                            }

                            Button {
                                customSizeName = ""
                                showAddCustomSize = true
                            } label: {
                                Image(systemName: "plus")
                                    .font(.caption.weight(.bold))
                                    .foregroundStyle(AppTheme.brand(for: scheme))
                                    .frame(width: 28, height: 28)
                                    .glassControl(in: Circle(), interactive: true)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("添加自定义杯型")
                        }
                        .padding(.vertical, 2)
                    }

                    if variants.indices.contains(activeVariantIndex) {
                        HStack {
                            Text("当前规格名")
                                .foregroundStyle(.secondary)
                            TextField("杯型名称（如 中杯）", text: $variants[activeVariantIndex].size)
                                .multilineTextAlignment(.trailing)
                                .focused($focusedField, equals: .variantName)
                            if variants.count > 1 {
                                Button(role: .destructive) {
                                    variants.remove(at: activeVariantIndex)
                                    activeVariantIndex = max(0, activeVariantIndex - 1)
                                } label: {
                                    Image(systemName: "trash")
                                }
                                .buttonStyle(.plain)
                                .padding(.leading, 6)
                            }
                        }
                    }
                }

                .glassSheetRowBackground()

                if variants.indices.contains(activeVariantIndex) {
                    Section("【\(variants[activeVariantIndex].size)】原料配比") {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(store.state.settings.ingredientSnippets, id: \.self) { tag in
                                    Button {
                                        appendSnippet(tag, toIngredients: true)
                                    } label: {
                                        Text("+ \(tag)")
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(AppTheme.brand(for: scheme))
                                            .padding(.horizontal, 11)
                                            .padding(.vertical, 6)
                                            .glassControl(in: Capsule(), interactive: true)
                                    }
                                    .buttonStyle(.plain)
                                    .contextMenu {
                                        Section("标签「\(tag)」") {
                                            Button {
                                                editingSnippetText = tag.trimmingCharacters(in: CharacterSet(charactersIn: "：:"))
                                                editingSnippet = SnippetEditTarget(tag: tag, isIngredient: true)
                                            } label: {
                                                Label("修改「\(tag)」", systemImage: "pencil")
                                            }
                                            Button(role: .destructive) {
                                                pendingDeleteSnippet = SnippetEditTarget(tag: tag, isIngredient: true)
                                            } label: {
                                                Label("删除「\(tag)」", systemImage: "trash")
                                            }
                                        }
                                    }
                                }
                                Button {
                                    newSnippetName = ""
                                    snippetAlertTarget = .ingredient
                                } label: {
                                    Image(systemName: "plus")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(AppTheme.brand(for: scheme))
                                        .frame(width: 28, height: 28)
                                        .glassControl(in: Circle(), interactive: true)
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel("添加原料配比标签")
                            }
                            .padding(.vertical, 2)
                        }

                        ZStack(alignment: .topLeading) {
                            if variants[activeVariantIndex].ingredients.isEmpty {
                                Text("例如：\n冰沙版：\n冰糖：45ml\n茉莉：100ml\n加料：桑甚原浆 60ml")
                                    .font(.body)
                                    .foregroundStyle(.tertiary)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 12)
                                    .allowsHitTesting(false)
                            }
                            TextEditor(text: $variants[activeVariantIndex].ingredients)
                                .font(.body)
                                .focused($focusedField, equals: .ingredients)
                                .scrollContentBackground(.hidden)
                                .padding(6)
                                .frame(minHeight: 132)
                        }
                        .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }

                    .glassSheetRowBackground()

                    Section("【\(variants[activeVariantIndex].size)】制作步骤（留空沿用首杯型）") {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(store.state.settings.stepSnippets, id: \.self) { tag in
                                    Button {
                                        appendSnippet(tag, toIngredients: false)
                                    } label: {
                                        Text("+ \(tag)")
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(AppTheme.brand(for: scheme))
                                            .padding(.horizontal, 11)
                                            .padding(.vertical, 6)
                                            .glassControl(in: Capsule(), interactive: true)
                                    }
                                    .buttonStyle(.plain)
                                    .contextMenu {
                                        Section("标签「\(tag)」") {
                                            Button {
                                                editingSnippetText = tag.trimmingCharacters(in: CharacterSet(charactersIn: "：:"))
                                                editingSnippet = SnippetEditTarget(tag: tag, isIngredient: false)
                                            } label: {
                                                Label("修改「\(tag)」", systemImage: "pencil")
                                            }
                                            Button(role: .destructive) {
                                                pendingDeleteSnippet = SnippetEditTarget(tag: tag, isIngredient: false)
                                            } label: {
                                                Label("删除「\(tag)」", systemImage: "trash")
                                            }
                                        }
                                    }
                                }
                                Button {
                                    newSnippetName = ""
                                    snippetAlertTarget = .step
                                } label: {
                                    Image(systemName: "plus")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(AppTheme.brand(for: scheme))
                                        .frame(width: 28, height: 28)
                                        .glassControl(in: Circle(), interactive: true)
                                }
                                .buttonStyle(.plain)
                                .accessibilityLabel("添加制作步骤标签")
                            }
                            .padding(.vertical, 2)
                        }

                        ZStack(alignment: .topLeading) {
                            if variants[activeVariantIndex].steps.isEmpty {
                                Text("例如：\n冰饮：纸杯中加料→摇杯加冰糖、茶汤→加冰块摇匀\n去冰：…\n注：可提前备料冷藏")
                                    .font(.body)
                                    .foregroundStyle(.tertiary)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 12)
                                    .allowsHitTesting(false)
                            }
                            TextEditor(text: $variants[activeVariantIndex].steps)
                                .font(.body)
                                .focused($focusedField, equals: .steps)
                                .scrollContentBackground(.hidden)
                                .padding(6)
                                .frame(minHeight: 132)
                        }
                        .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                    .glassSheetRowBackground()
                }

                if existing != nil {
                    Section("版本管理") {
                        Button {
                            newVersionNote = ""
                            showSaveVersionAlert = true
                        } label: {
                            Label("保存为新版本（当前 v\(existing?.currentVersion ?? 1) → v\((existing?.currentVersion ?? 1) + 1)）", systemImage: "clock.badge.plus")
                        }
                        .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                    .glassSheetRowBackground()

                    Section {
                        Button("删除配方", role: .destructive) {
                            showDeleteConfirm = true
                        }
                    }
                    .glassSheetRowBackground()
                }
            }
            .scrollContentBackground(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle(existing == nil ? "新增配方" : "编辑配方")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(existing == nil ? "保存" : "保存修改") {
                        save()
                    }
                    .fontWeight(.semibold)
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("完成") {
                        focusedField = nil
                    }
                    .fontWeight(.semibold)
                }
            }
            .alert("保存为新版本", isPresented: $showSaveVersionAlert) {
                TextField("修改备注（选填，如：冰糖减 5ml）", text: $newVersionNote)
                Button("保存新版本") {
                    let recipe = buildRecipe()
                    store.saveRecipeNewVersion(recipe, note: newVersionNote)
                    newVersionNote = ""
                    dismiss()
                }
                Button("取消", role: .cancel) {
                    newVersionNote = ""
                }
            } message: {
                Text("将先把当前已保存的 v\(existing?.currentVersion ?? 1) 存入历史，再写入新内容为 v\((existing?.currentVersion ?? 1) + 1)。")
            }
            .confirmationDialog("确认删除配方？", isPresented: $showDeleteConfirm, titleVisibility: .visible) {
                Button("删除配方", role: .destructive) {
                    if let existing { onDelete(existing.id) }
                    dismiss()
                }
                Button("取消", role: .cancel) {}
            } message: {
                Text("删除后将无法撤销，建议先备份数据。")
            }
            .alert("新增自定义杯型", isPresented: $showAddCustomSize) {
                TextField("如：分享桶 1.5L", text: $customSizeName)
                Button("添加") {
                    addVariant(customSizeName)
                    customSizeName = ""
                }
                Button("取消", role: .cancel) {
                    customSizeName = ""
                }
            } message: {
                Text("输入杯型名称后点击添加，将自动复制当前配比。")
            }
            .alert(
                snippetAlertTarget == .ingredient ? "新增原料配比标签" : "新增制作步骤标签",
                isPresented: Binding(
                    get: { snippetAlertTarget != nil },
                    set: { if !$0 { snippetAlertTarget = nil } }
                )
            ) {
                TextField("如：少冰版", text: $newSnippetName)
                Button("添加") {
                    if let target = snippetAlertTarget {
                        store.addSnippet(newSnippetName, isIngredient: target == .ingredient)
                    }
                    newSnippetName = ""
                    snippetAlertTarget = nil
                }
                Button("取消", role: .cancel) {
                    newSnippetName = ""
                    snippetAlertTarget = nil
                }
            } message: {
                Text("自动在末尾补全冒号，长按任意标签可修改或删除。")
            }
            .alert(
                "修改标签「\(editingSnippet?.tag ?? "")」",
                isPresented: Binding(
                    get: { editingSnippet != nil },
                    set: { if !$0 { editingSnippet = nil } }
                )
            ) {
                TextField("输入新标签名称", text: $editingSnippetText)
                Button("保存") {
                    if let target = editingSnippet {
                        store.renameSnippet(from: target.tag, to: editingSnippetText, isIngredient: target.isIngredient)
                    }
                    editingSnippetText = ""
                    editingSnippet = nil
                }
                Button("取消", role: .cancel) {
                    editingSnippetText = ""
                    editingSnippet = nil
                }
            } message: {
                Text("保存后将自动在末尾补全冒号。")
            }
            .confirmationDialog(
                "确认删除标签「\(pendingDeleteSnippet?.tag ?? "")」？",
                isPresented: Binding(
                    get: { pendingDeleteSnippet != nil },
                    set: { if !$0 { pendingDeleteSnippet = nil } }
                ),
                titleVisibility: .visible
            ) {
                Button("删除「\(pendingDeleteSnippet?.tag ?? "")」", role: .destructive) {
                    if let target = pendingDeleteSnippet {
                        store.removeSnippet(target.tag, isIngredient: target.isIngredient)
                    }
                    pendingDeleteSnippet = nil
                }
                Button("取消", role: .cancel) {
                    pendingDeleteSnippet = nil
                }
            } message: {
                Text("删除后仅移除快捷标签，不影响已保存配方中的内容。")
            }
        }
        .interactiveDismissDisabled(isDirty)
    }

    private func appendSnippet(_ tag: String, toIngredients: Bool) {
        guard variants.indices.contains(activeVariantIndex) else { return }
        if toIngredients {
            let current = variants[activeVariantIndex].ingredients
            variants[activeVariantIndex].ingredients = current.isEmpty ? "\(tag)\n" : (current.hasSuffix("\n") ? "\(current)\n\(tag)\n" : "\(current)\n\n\(tag)\n")
            focusedField = .ingredients
        } else {
            let current = variants[activeVariantIndex].steps
            variants[activeVariantIndex].steps = current.isEmpty ? "\(tag)" : (current.hasSuffix("\n") ? "\(current)\(tag)" : "\(current)\n\(tag)")
            focusedField = .steps
        }
    }

    private func addVariant(_ rawName: String) {
        let s = rawName.trimmingCharacters(in: .whitespaces)
        guard !s.isEmpty, !variants.contains(where: { $0.size == s }) else { return }
        let ref = variants.last ?? CupVariant(size: "中杯", ingredients: "", steps: "")
        variants.append(CupVariant(size: s, ingredients: ref.ingredients, steps: ref.steps))
        activeVariantIndex = variants.count - 1
    }

    private func buildRecipe() -> Recipe {
        let baseSteps = (variants.first?.steps ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanedVariants = variants
            .map { v in
                let trimmedSteps = v.steps.trimmingCharacters(in: .whitespacesAndNewlines)
                return CupVariant(
                    size: v.size.trimmingCharacters(in: .whitespaces),
                    ingredients: v.ingredients.trimmingCharacters(in: .whitespacesAndNewlines),
                    steps: trimmedSteps.isEmpty ? baseSteps : trimmedSteps
                )
            }
            .filter { !$0.size.isEmpty }
        let finalVariants = cleanedVariants.isEmpty
            ? [CupVariant(size: "中杯", ingredients: "", steps: "")]
            : cleanedVariants
        let primary = finalVariants[0]
        return Recipe(
            id: existing?.id ?? "r_\(UUID().uuidString.prefix(8))",
            name: name.trimmingCharacters(in: .whitespaces),
            category: category,
            size: primary.size,
            favorite: favorite,
            ingredients: primary.ingredients,
            steps: primary.steps,
            variants: finalVariants,
            version: existing?.version,
            revisions: existing?.revisions
        )
    }

    private func save() {
        onSave(buildRecipe())
        dismiss()
    }
}

private struct RecipeHistorySheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let recipe: Recipe
    let onRestore: (String) -> Void

    @State private var expandedRevId: String?
    @State private var pendingRestore: RecipeRevision?

    private var revisions: [RecipeRevision] {
        recipe.revisions ?? []
    }

    var body: some View {
        NavigationStack {
            List {
                Section("当前版本") {
                    HStack {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack(spacing: 6) {
                                Text("v\(recipe.currentVersion)")
                                    .font(.headline.weight(.bold))
                                Text("使用中")
                                    .font(.caption2.weight(.semibold))
                                    .foregroundStyle(AppTheme.brand(for: scheme))
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 2)
                                    .background(AppTheme.brand(for: scheme).opacity(0.14), in: Capsule())
                            }
                            Text("\(recipe.name) · \(recipe.category)")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                        Spacer()
                        Text("\(recipe.variants.count) 种杯型")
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
                            description: Text("在「编辑配方」底部点击「保存为新版本」即可留档。")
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
                                    let previewVars = rev.variants.isEmpty
                                        ? [CupVariant(size: rev.size, ingredients: rev.ingredients, steps: rev.steps)]
                                        : rev.variants
                                    ForEach(previewVars) { v in
                                        VStack(alignment: .leading, spacing: 4) {
                                            Text("【\(v.size)】原料配比")
                                                .font(.caption.weight(.semibold))
                                                .foregroundStyle(.secondary)
                                            Text(v.ingredients.isEmpty ? "暂未填写" : v.ingredients)
                                                .font(.callout)
                                                .foregroundStyle(.primary)
                                                .frame(maxWidth: .infinity, alignment: .leading)
                                                .padding(8)
                                                .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                                            if !v.steps.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                                                Text("【\(v.size)】制作步骤")
                                                    .font(.caption.weight(.semibold))
                                                    .foregroundStyle(.secondary)
                                                    .padding(.top, 2)
                                                Text(v.steps)
                                                    .font(.callout)
                                                    .foregroundStyle(.primary)
                                                    .frame(maxWidth: .infinity, alignment: .leading)
                                                    .padding(8)
                                                    .background(Color(.tertiarySystemFill), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                                            }
                                        }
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
            .navigationTitle("版本历史")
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


// MARK: - 配方内容智能分组与可读排版（零数据结构改动，直接解析多版本与步骤）

private enum RecipeBlockStyle {
    case slush    // 冰沙 / 冰饮 / 冷饮
    case noIce    // 去冰 / 常温
    case hot      // 热饮 / 温热
    case note     // 备注 / 提示
    case neutral

    var tint: Color {
        switch self {
        case .slush: return .cyan
        case .noIce: return .blue
        case .hot: return .orange
        case .note: return .yellow
        case .neutral: return .secondary
        }
    }

    var icon: String {
        switch self {
        case .slush: return "snowflake"
        case .noIce: return "drop.fill"
        case .hot: return "flame.fill"
        case .note: return "info.circle.fill"
        case .neutral: return "tag.fill"
        }
    }

    static func classify(_ title: String) -> RecipeBlockStyle {
        let t = title.trimmingCharacters(in: .whitespacesAndNewlines)
        if t.hasPrefix("注") || t.hasPrefix("备注") || t.hasPrefix("提示") || t.hasPrefix("小贴士") {
            return .note
        }
        if t.contains("去冰") || t.contains("少冰") || t.contains("常温") {
            return .noIce
        }
        if t.contains("冰沙") || t.contains("冰饮") || t.contains("冷") || t.contains("正常冰") {
            return .slush
        }
        if t.contains("热") || t.contains("温") {
            return .hot
        }
        return .neutral
    }
}

private struct ParsedBlock: Identifiable {
    let id = UUID()
    let title: String?
    let style: RecipeBlockStyle
    let lines: [String]
}

private func parseRecipeBlocks(_ raw: String) -> [ParsedBlock] {
    let normalized = raw
        .replacingOccurrences(of: "\r\n", with: "\n")
        .replacingOccurrences(of: "\r", with: "\n")
    let rawGroups = normalized
        .components(separatedBy: "\n\n")
        .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
        .filter { !$0.isEmpty }

    return rawGroups.map { group in
        let lines = group
            .components(separatedBy: "\n")
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        guard let first = lines.first else {
            return ParsedBlock(title: nil, style: .neutral, lines: [])
        }
        if (first.hasSuffix("：") || first.hasSuffix(":")) && lines.count > 1 {
            let cleanTitle = String(first.dropLast()).trimmingCharacters(in: .whitespaces)
            return ParsedBlock(
                title: cleanTitle,
                style: RecipeBlockStyle.classify(cleanTitle),
                lines: Array(lines.dropFirst())
            )
        }
        if let split = splitKeyValue(first) {
            let style = RecipeBlockStyle.classify(split.key)
            if style != .neutral && lines.count == 1 {
                return ParsedBlock(title: split.key, style: style, lines: [split.value])
            }
        }
        return ParsedBlock(title: nil, style: .neutral, lines: lines)
    }
}

private func splitKeyValue(_ line: String) -> (key: String, value: String)? {
    if let range = line.range(of: "：") {
        let k = String(line[..<range.lowerBound]).trimmingCharacters(in: .whitespaces)
        let v = String(line[range.upperBound...]).trimmingCharacters(in: .whitespaces)
        if !k.isEmpty && !v.isEmpty && k.count <= 8 {
            return (k, v)
        }
    }
    if let range = line.range(of: ":") {
        let k = String(line[..<range.lowerBound]).trimmingCharacters(in: .whitespaces)
        let v = String(line[range.upperBound...]).trimmingCharacters(in: .whitespaces)
        if !k.isEmpty && !v.isEmpty && k.count <= 8 {
            return (k, v)
        }
    }
    return nil
}

private struct StructuredRecipeIngredientsView: View {
    @Environment(\.colorScheme) private var scheme
    let rawText: String

    private func sectionHeaderInfo(for line: String) -> (title: String, style: RecipeBlockStyle)? {
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.hasSuffix("：") || trimmed.hasSuffix(":") else { return nil }
        let title = String(trimmed.dropLast()).trimmingCharacters(in: .whitespaces)
        guard !title.isEmpty, title.count <= 8 else { return nil }
        let style = RecipeBlockStyle.classify(title)
        guard style != .neutral else { return nil }
        return (title, style)
    }

    var body: some View {
        let blocks = parseRecipeBlocks(rawText)
        VStack(alignment: .leading, spacing: 12) {
            ForEach(blocks) { block in
                VStack(alignment: .leading, spacing: 8) {
                    if let title = block.title {
                        HStack(spacing: 5) {
                            Image(systemName: block.style.icon)
                                .font(.caption.weight(.semibold))
                            Text(title)
                                .font(.subheadline.weight(.bold))
                        }
                        .foregroundStyle(block.style == .neutral ? AppTheme.brand(for: scheme) : block.style.tint)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(
                            (block.style == .neutral ? AppTheme.brand(for: scheme) : block.style.tint).opacity(scheme == .dark ? 0.22 : 0.14),
                            in: Capsule()
                        )
                    }

                    VStack(alignment: .leading, spacing: 7) {
                        ForEach(Array(block.lines.enumerated()), id: \.offset) { idx, line in
                            if let header = sectionHeaderInfo(for: line) {
                                HStack(spacing: 5) {
                                    Image(systemName: header.style.icon)
                                        .font(.caption.weight(.semibold))
                                    Text(header.title)
                                        .font(.subheadline.weight(.bold))
                                }
                                .foregroundStyle(header.style.tint)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(
                                    header.style.tint.opacity(scheme == .dark ? 0.22 : 0.14),
                                    in: Capsule()
                                )
                                .padding(.top, idx > 0 ? 6 : 0)
                            } else if line.hasPrefix("（") || line.hasPrefix("(") {
                                HStack(alignment: .top, spacing: 6) {
                                    Image(systemName: "lightbulb.fill")
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                        .padding(.top, 3)
                                    Text(line)
                                        .font(.callout)
                                        .foregroundStyle(.secondary)
                                        .fixedSize(horizontal: false, vertical: true)
                                }
                                .padding(.top, 2)
                            } else if let kv = splitKeyValue(line) {
                                HStack(alignment: .firstTextBaseline, spacing: 10) {
                                    Text(kv.key)
                                        .font(.callout.weight(.medium))
                                        .foregroundStyle(.secondary)
                                        .frame(minWidth: 52, alignment: .leading)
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
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    (block.style == .neutral ? Color(.tertiarySystemFill) : block.style.tint.opacity(scheme == .dark ? 0.12 : 0.08)),
                    in: RoundedRectangle(cornerRadius: 14, style: .continuous)
                )
            }
        }
    }
}

private struct StructuredRecipeStepsView: View {
    @Environment(\.colorScheme) private var scheme
    let rawText: String

    private let keywordRules: [(String, Color)] = [
        ("冰沙版", .cyan),
        ("冰沙", .cyan),
        ("冰心", .cyan),
        ("冰饮", .cyan),
        ("去冰版", .blue),
        ("去冰", .blue),
        ("少冰", .teal),
        ("常温版", .teal),
        ("常温", .teal),
        ("热饮版", .orange),
        ("热饮", .orange),
        ("温热", .orange),
        ("冰糖", .pink),
        ("糖度", .pink),
        ("甜度", .pink),
        ("茶汤", .teal),
        ("茶底", .teal),
        ("奶底", .teal),
        ("基底", .teal),
        ("加料", .purple),
        ("配料", .purple),
        ("餐具", .green),
        ("冰", .cyan),
        ("热", .orange),
        ("小贴士", .yellow),
        ("注意", .yellow),
        ("备注", .yellow),
        ("提示", .yellow),
        ("注：", .yellow),
        ("注:", .yellow)
    ]

    var body: some View {
        let blocks = parseRecipeBlocks(rawText)
        VStack(alignment: .leading, spacing: 12) {
            ForEach(blocks) { block in
                let isNote = block.style == .note
                let accentColor = block.style == .neutral ? AppTheme.brand(for: scheme) : (isNote ? .orange : block.style.tint)

                VStack(alignment: .leading, spacing: 8) {
                    if let title = block.title {
                        HStack(spacing: 5) {
                            Image(systemName: block.style.icon)
                                .font(.caption.weight(.semibold))
                            Text(title)
                                .font(.subheadline.weight(.bold))
                        }
                        .foregroundStyle(accentColor)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(
                            accentColor.opacity(scheme == .dark ? 0.22 : 0.14),
                            in: Capsule()
                        )
                    }

                    ForEach(Array(block.lines.enumerated()), id: \.offset) { idx, line in
                        if idx > 0 && isVariantLineStart(line) {
                            Divider()
                                .opacity(0.45)
                                .padding(.vertical, 2)
                        }
                        Text(highlightedLine(line))
                            .font(.body)
                            .lineSpacing(5)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    (isNote ? Color.orange.opacity(scheme == .dark ? 0.16 : 0.10) : (block.style == .neutral ? Color(.tertiarySystemFill) : block.style.tint.opacity(scheme == .dark ? 0.12 : 0.08))),
                    in: RoundedRectangle(cornerRadius: 14, style: .continuous)
                )
            }
        }
    }

    private func isVariantLineStart(_ line: String) -> Bool {
        let trimmed = line.trimmingCharacters(in: .whitespaces)
        return keywordRules.contains { rule in
            let kw = rule.0
            if kw.hasSuffix("：") || kw.hasSuffix(":") {
                return trimmed.hasPrefix(kw)
            }
            return trimmed.hasPrefix("\(kw)：") || trimmed.hasPrefix("\(kw):")
        }
    }

    private func highlightedLine(_ line: String) -> AttributedString {
        var attributed = AttributedString(line)
        attributed.foregroundColor = .primary

        let trimmed = line.trimmingCharacters(in: .whitespaces)
        for (keyword, color) in keywordRules {
            let cleanKeyword = keyword.trimmingCharacters(in: CharacterSet(charactersIn: "：:"))
            let matchedPrefix: String?
            if trimmed.hasPrefix("\(cleanKeyword)：") || trimmed.hasPrefix("\(cleanKeyword):") {
                matchedPrefix = cleanKeyword
            } else {
                matchedPrefix = nil
            }
            if let prefix = matchedPrefix,
               let range = attributed.range(of: prefix) {
                attributed[range].foregroundColor = color
                attributed[range].font = .body.weight(.bold)
                break
            }
        }
        return attributed
    }
}
