import SwiftUI

struct RecipesView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme
    @Binding var showPrep: Bool

    @State private var searchText = ""
    @State private var selectedFilter = "全部"
    @State private var expandedIds: Set<String> = []
    @State private var selectedSizes: [String: String] = [:]
    @State private var editingRecipe: Recipe?
    @State private var showEditor = false

    private var filters: [String] {
        ["全部", "仅看收藏"] + store.state.settings.recipeCategories
    }

    private var filteredRecipes: [Recipe] {
        store.state.recipes.filter { r in
            if selectedFilter == "仅看收藏" && !r.favorite { return false }
            if selectedFilter != "全部" && selectedFilter != "仅看收藏" && r.category != selectedFilter { return false }
            let q = searchText.trimmingCharacters(in: .whitespaces).lowercased()
            if q.isEmpty { return true }
            return r.name.lowercased().contains(q)
                || r.category.lowercased().contains(q)
                || r.ingredients.lowercased().contains(q)
                || r.steps.lowercased().contains(q)
                || r.variants.contains { $0.ingredients.lowercased().contains(q) || $0.steps.lowercased().contains(q) }
        }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                // 内联搜索 + 功能按钮（无顶部厚重标题栏）
                HStack(spacing: 8) {
                    HStack(spacing: 8) {
                        Image(systemName: "magnifyingglass")
                            .foregroundStyle(.secondary)
                        TextField("搜索饮品名、原料或步骤...", text: $searchText)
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
                        showPrep = true
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "list.clipboard")
                            Text("备料")
                        }
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.primary)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 10)
                    }
                    .buttonStyle(.plain)
                    .glassControl(in: Capsule(), interactive: true)

                    Button {
                        editingRecipe = nil
                        showEditor = true
                    } label: {
                        Image(systemName: "plus")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(.white)
                            .frame(width: 40, height: 40)
                            .background(AppTheme.brand(for: scheme), in: Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("新增配方")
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
                                    .padding(.vertical, 7)
                                    .filterChip(selected: selectedFilter == f)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }

                // 列表
                if filteredRecipes.isEmpty {
                    emptyView
                } else {
                    LazyVStack(spacing: 12) {
                        ForEach(filteredRecipes) { recipe in
                            recipeCard(recipe)
                        }
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 10)
            .padding(.bottom, 96)
        }
        .sheet(isPresented: $showEditor) {
            RecipeEditorSheet(
                existing: editingRecipe,
                categories: store.state.settings.recipeCategories
            ) { saved in
                store.upsertRecipe(saved)
            } onDelete: { id in
                store.deleteRecipe(id)
            }
            .presentationCornerRadius(32)
        }
    }

    private func recipeCard(_ recipe: Recipe) -> some View {
        let isExpanded = expandedIds.contains(recipe.id)
        let activeSize = selectedSizes[recipe.id] ?? recipe.variants.first?.size ?? recipe.size
        let activeVariant = recipe.variants.first(where: { $0.size == activeSize }) ?? recipe.variants.first
        let ingredients = activeVariant?.ingredients ?? recipe.ingredients
        let steps = activeVariant?.steps ?? recipe.steps

        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 8) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        Text(recipe.name)
                            .font(.headline)
                            .foregroundStyle(.primary)
                        Text(recipe.category)
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.secondary)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(Color.primary.opacity(0.08), in: Capsule())
                    }

                    if !recipe.variants.isEmpty {
                        HStack(spacing: 6) {
                            Text("规格:")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            ForEach(recipe.variants) { v in
                                Button {
                                    selectedSizes[recipe.id] = v.size
                                } label: {
                                    Text(v.size)
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(v.size == activeSize ? .white : .primary)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 4)
                                        .background(
                                            v.size == activeSize
                                                ? AppTheme.brand(for: scheme)
                                                : Color.primary.opacity(0.07),
                                            in: Capsule()
                                        )
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }

                Spacer()

                Button {
                    store.toggleFavorite(recipe.id)
                } label: {
                    Image(systemName: recipe.favorite ? "heart.fill" : "heart")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(recipe.favorite ? .pink : .secondary)
                        .frame(width: 34, height: 34)
                        .background(Color.primary.opacity(0.06), in: Circle())
                }
                .buttonStyle(.plain)

                Button {
                    withAnimation(.spring(response: 0.3, dampingFraction: 0.85)) {
                        if isExpanded { expandedIds.remove(recipe.id) } else { expandedIds.insert(recipe.id) }
                    }
                } label: {
                    Image(systemName: isExpanded ? "chevron.up" : "chevron.down")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(.secondary)
                        .frame(width: 34, height: 34)
                        .background(Color.primary.opacity(0.06), in: Circle())
                }
                .buttonStyle(.plain)
            }

            if isExpanded {
                Divider().opacity(0.4)

                VStack(alignment: .leading, spacing: 6) {
                    Text("原料配比")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(ingredients.isEmpty ? "暂未填写" : ingredients)
                        .font(.subheadline)
                        .foregroundStyle(.primary)
                        .fixedSize(horizontal: false, vertical: true)
                }

                VStack(alignment: .leading, spacing: 6) {
                    Text("制作步骤")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(steps.isEmpty ? "暂未填写" : steps)
                        .font(.subheadline)
                        .foregroundStyle(.primary)
                        .fixedSize(horizontal: false, vertical: true)
                }

                HStack {
                    Spacer()
                    Button {
                        editingRecipe = recipe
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
                if isExpanded { expandedIds.remove(recipe.id) } else { expandedIds.insert(recipe.id) }
            }
        }
    }

    private var emptyView: some View {
        VStack(spacing: 8) {
            Image(systemName: "cup.and.saucer")
                .font(.largeTitle)
                .foregroundStyle(.secondary)
            Text("没有匹配的配方")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 48)
        .contentCard(cornerRadius: 22)
    }
}

struct RecipeEditorSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let existing: Recipe?
    let categories: [String]
    let onSave: (Recipe) -> Void
    let onDelete: (String) -> Void

    @State private var name = ""
    @State private var category = ""
    @State private var favorite = false
    @State private var variants: [CupVariant] = []
    @State private var activeVariantIndex = 0
    @State private var customSizeName = ""
    @State private var showDeleteConfirm = false

    var body: some View {
        NavigationStack {
            Form {
                Section("基本信息") {
                    TextField("饮品名称 *", text: $name)
                    Picker("分类", selection: $category) {
                        ForEach(categories, id: \.self) { cat in
                            Text(cat).tag(cat)
                        }
                    }
                    Toggle("标为收藏", isOn: $favorite)
                }

                Section("杯型规格与配比") {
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

                    HStack {
                        TextField("新增规格（如：大杯）", text: $customSizeName)
                        Button("添加") {
                            let s = customSizeName.trimmingCharacters(in: .whitespaces)
                            guard !s.isEmpty, !variants.contains(where: { $0.size == s }) else { return }
                            variants.append(CupVariant(size: s, ingredients: "", steps: ""))
                            activeVariantIndex = variants.count - 1
                            customSizeName = ""
                        }
                    }

                    if variants.indices.contains(activeVariantIndex) {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text("【\(variants[activeVariantIndex].size)】原料配比")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(.secondary)
                                Spacer()
                                if variants.count > 1 {
                                    Button("移除该规格", role: .destructive) {
                                        variants.remove(at: activeVariantIndex)
                                        activeVariantIndex = max(0, activeVariantIndex - 1)
                                    }
                                    .font(.caption)
                                }
                            }
                            TextEditor(text: $variants[activeVariantIndex].ingredients)
                                .frame(minHeight: 88)
                        }

                        VStack(alignment: .leading, spacing: 6) {
                            Text("【\(variants[activeVariantIndex].size)】制作步骤")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.secondary)
                            TextEditor(text: $variants[activeVariantIndex].steps)
                                .frame(minHeight: 88)
                        }
                    }
                }

                if existing != nil {
                    Section {
                        Button("删除配方", role: .destructive) {
                            showDeleteConfirm = true
                        }
                    }
                }
            }
            .navigationTitle(existing == nil ? "新增配方" : "编辑配方")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("保存") {
                        save()
                    }
                    .fontWeight(.semibold)
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .alert("确认删除配方？", isPresented: $showDeleteConfirm) {
                Button("取消", role: .cancel) {}
                Button("删除", role: .destructive) {
                    if let existing { onDelete(existing.id) }
                    dismiss()
                }
            }
            .onAppear {
                if let r = existing {
                    name = r.name
                    category = categories.contains(r.category) ? r.category : (categories.first ?? r.category)
                    favorite = r.favorite
                    variants = r.variants.isEmpty
                        ? [CupVariant(size: r.size, ingredients: r.ingredients, steps: r.steps)]
                        : r.variants
                } else {
                    category = categories.first ?? "奶茶系列"
                    variants = [CupVariant(size: "中杯", ingredients: "", steps: "")]
                }
            }
        }
    }

    private func save() {
        let primary = variants.first ?? CupVariant(size: "中杯", ingredients: "", steps: "")
        let recipe = Recipe(
            id: existing?.id ?? "r_\(UUID().uuidString.prefix(8))",
            name: name.trimmingCharacters(in: .whitespaces),
            category: category,
            size: primary.size,
            favorite: favorite,
            ingredients: primary.ingredients,
            steps: primary.steps,
            variants: variants
        )
        onSave(recipe)
        dismiss()
    }
}
