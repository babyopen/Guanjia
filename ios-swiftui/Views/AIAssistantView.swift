import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

struct AIAssistantView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme

    var returnTab: MainTab = .recipes
    var onReturn: (() -> Void)? = nil

    @State private var inputText = ""
    @State private var showAISettings = false
    @State private var categoryPickerTarget: RecipeCategoryPickerTarget?
    @State private var pendingAttachment: AIAttachment?
    @State private var showPhotoPicker = false
    @State private var photoItem: PhotosPickerItem?
    @State private var showFileImporter = false

    private var canSend: Bool {
        !inputText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || pendingAttachment != nil
    }

    private var dynamicPrompts: [(label: String, query: String, tint: Color)] {
        let counts = store.expiryAlertCounts
        let lowCount = store.lowStockCount
        var list: [(String, String, Color)] = []
        if counts.expired > 0 {
            list.append(("已过期 \(counts.expired) 项", "今天哪些快过期？", .red))
        } else if counts.soon > 0 {
            list.append(("临期 \(counts.soon) 项", "今天哪些快过期？", .orange))
        } else {
            list.append(("查看效期预警", "今天哪些快过期？", .primary))
        }
        if lowCount > 0 {
            list.append(("补货清单 (\(lowCount))", "哪些原料需要补货？", .orange))
        } else {
            list.append(("检查仓库库存", "哪些原料需要补货？", .primary))
        }
        list.append(("收藏配方", "我收藏了哪些配方？", .primary))
        list.append(("门店总览", "门店数据总览", .primary))
        if let first = store.state.recipes.first {
            list.append(("\(first.name)怎么做？", "\(first.name)怎么做？", .primary))
        }
        return list
    }

    var body: some View {
        NavigationStack {
            ScrollViewReader { proxy in
                ScrollView {
                    LazyVStack(spacing: 12) {
                        if store.messages.isEmpty {
                            welcomeCard
                        } else {
                            ForEach(store.messages) { msg in
                                messageRow(msg)
                                    .id(msg.id)
                            }
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                }
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: store.messages.count) { _, _ in
                    if let last = store.messages.last {
                        withAnimation {
                            proxy.scrollTo(last.id, anchor: .bottom)
                        }
                    }
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) {
                aiBottomDock
            }
            .background {
                AmbientBackgroundView()
            }
            .navigationTitle("AI 门店助手")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar(.hidden, for: .tabBar)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        showAISettings = true
                    } label: {
                        Image(systemName: "slider.horizontal.3")
                    }
                    .accessibilityLabel("AI 设置")
                }
                ToolbarItem(placement: .primaryAction) {
                    Button("清空") {
                        store.clearAIChat()
                    }
                    .disabled(store.messages.isEmpty)
                }
            }
            .sheet(isPresented: $showAISettings) {
                AISettingsSheet(ai: $store.state.settings.ai)
                    .glassSheetStyle()
                    .tint(AppTheme.brand(for: scheme))
            }
            .sheet(item: $categoryPickerTarget) { target in
                AIRecipeCategoryPickerSheet(
                    recipeName: target.recipeName,
                    categories: store.state.settings.recipeCategories
                ) { chosenCategory in
                    store.confirmRecipeDraft(
                        messageId: target.messageId,
                        cardId: target.cardId,
                        categoryOverride: chosenCategory
                    )
                }
                .glassSheetStyle()
                .tint(AppTheme.brand(for: scheme))
            }
            .photosPicker(isPresented: $showPhotoPicker, selection: $photoItem, matching: .images)
            .onChange(of: photoItem) { _, newItem in
                guard let newItem else { return }
                Task {
                    await handlePickedPhoto(newItem)
                    photoItem = nil
                }
            }
            .fileImporter(
                isPresented: $showFileImporter,
                allowedContentTypes: [.pdf, .plainText, .text, .commaSeparatedText, .json],
                allowsMultipleSelection: false
            ) { result in
                handleImportedFile(result)
            }
        }
    }

    private var aiBottomDock: some View {
        VStack(spacing: 8) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(dynamicPrompts, id: \.label) { item in
                        Button {
                            store.sendAIMessage(item.query)
                        } label: {
                            Text(item.label)
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(item.tint)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                                .glassControl(in: Capsule(), interactive: true)
                        }
                        .buttonStyle(.plain)
                    }

                    Button {
                        inputText = """
品名：
分类：
规格：中杯
原料配比：

制作步骤：

"""
                    } label: {
                        Label("导入模板", systemImage: "doc.badge.plus")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(AppTheme.brand(for: scheme))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 7)
                            .glassControl(in: Capsule(), interactive: true)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("插入配方导入模板")
                }
                .padding(.horizontal, 16)
            }

            if let att = pendingAttachment {
                HStack(spacing: 8) {
                    if let img = att.previewImage {
                        Image(uiImage: img)
                            .resizable()
                            .scaledToFill()
                            .frame(width: 28, height: 28)
                            .clipShape(RoundedRectangle(cornerRadius: 7, style: .continuous))
                    } else {
                        Image(systemName: att.isPdf ? "doc.richtext" : "doc.text")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(AppTheme.brand(for: scheme))
                            .frame(width: 28, height: 28)
                            .background(Color.primary.opacity(scheme == .dark ? 0.12 : 0.06), in: RoundedRectangle(cornerRadius: 7, style: .continuous))
                    }
                    Text(att.name)
                        .font(.caption.weight(.medium))
                        .lineLimit(1)
                        .truncationMode(.middle)
                    Spacer(minLength: 4)
                    Button {
                        pendingAttachment = nil
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    .buttonStyle(.plain)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 6)
                .glassControl(in: RoundedRectangle(cornerRadius: 14, style: .continuous), interactive: false)
                .padding(.horizontal, 16)
            }

            HStack(spacing: 10) {
                Button {
                    onReturn?()
                } label: {
                    Image(systemName: returnTab.systemImage)
                        .font(.system(size: 19, weight: .semibold))
                        .foregroundStyle(.primary)
                        .frame(width: 52, height: 52)
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .glassControl(in: Circle(), interactive: true)
                .accessibilityLabel("返回\(returnTab.title)")

                HStack(alignment: .bottom, spacing: 6) {
                    Menu {
                        Button {
                            showPhotoPicker = true
                        } label: {
                            Label("选择配方图片", systemImage: "photo")
                        }
                        Button {
                            showFileImporter = true
                        } label: {
                            Label("选择配方文档 / PDF", systemImage: "doc")
                        }
                    } label: {
                        Image(systemName: "plus")
                            .font(.system(size: 18, weight: .semibold))
                            .foregroundStyle(AppTheme.brand(for: scheme))
                            .frame(width: 34, height: 38)
                            .contentShape(Circle())
                    }
                    .accessibilityLabel("添加图片或文档")

                    TextField("提问，或点 + 上传图片/文档...", text: $inputText, axis: .vertical)
                        .font(.body)
                        .textFieldStyle(.plain)
                        .lineLimit(1...5)
                        .padding(.vertical, 8)
                        .frame(minHeight: 38)

                    Button(action: send) {
                        Image(systemName: "arrow.up")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundStyle(AppTheme.onBrand(for: scheme))
                            .frame(width: 38, height: 38)
                            .background(
                                AppTheme.brand(for: scheme).opacity(canSend ? 1 : 0.42),
                                in: Circle()
                            )
                    }
                    .buttonStyle(.plain)
                    .disabled(!canSend)
                    .accessibilityLabel("发送问题")
                }
                .padding(.leading, 8)
                .padding(.trailing, 7)
                .padding(.vertical, 7)
                .frame(minHeight: 52)
                .glassControl(in: RoundedRectangle(cornerRadius: 26, style: .continuous), interactive: true)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 8)
        }
        .padding(.top, 6)
    }

    private var welcomeCard: some View {
        let alertCount = store.expiryAlertCount
        let lowCount = store.lowStockCount
        let favCount = store.state.recipes.filter(\.favorite).count
        let isHybrid = store.state.settings.ai.isConfigured

        return VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                Image(systemName: "sparkles")
                    .font(.system(size: 20, weight: .semibold))
                    .foregroundStyle(.white)
                    .frame(width: 44, height: 44)
                    .background(AppTheme.brand(for: scheme), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                VStack(alignment: .leading, spacing: 2) {
                    Text("Tea Space 门店助手")
                        .font(.headline.weight(.bold))
                    Text(isHybrid ? "混合模式：本地秒回 + 云端大模型" : "离线模式：本地秒回 + 快捷录入")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
            }

            HStack(spacing: 8) {
                statBtn(label: "临期/过期", value: alertCount, tint: alertCount > 0 ? .red : .primary, query: "今天哪些快过期？")
                statBtn(label: "需补货", value: lowCount, tint: lowCount > 0 ? .orange : .primary, query: "哪些原料需要补货？")
                statBtn(label: "收藏配方", value: favCount, tint: .primary, query: "我收藏了哪些配方？")
            }

            VStack(alignment: .leading, spacing: 8) {
                Text("试试这样说（直接录入 / 调整）")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
                exampleRow("开封一盒鲜牛奶，明天过期")
                exampleRow("黑糖珍珠少了 2 袋")
                exampleRow("看看缺货和今天临期的")
            }
        }
        .padding(16)
        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private func statBtn(label: String, value: Int, tint: Color, query: String) -> some View {
        Button {
            store.sendAIMessage(query)
        } label: {
            VStack(spacing: 2) {
                Text("\(value)")
                    .font(.title3.weight(.bold))
                    .foregroundStyle(tint)
                Text(label)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 10)
            .background(Color.primary.opacity(scheme == .dark ? 0.08 : 0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(.plain)
    }

    private func exampleRow(_ text: String) -> some View {
        Button {
            store.sendAIMessage(text)
        } label: {
            Text("“\(text)”")
                .font(.subheadline)
                .foregroundStyle(.primary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 12)
                .padding(.vertical, 9)
                .background(Color.primary.opacity(scheme == .dark ? 0.08 : 0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
    }

    private func send() {
        let q = inputText.trimmingCharacters(in: .whitespacesAndNewlines)
        let att = pendingAttachment
        guard !q.isEmpty || att != nil else { return }
        store.sendAIMessage(q, attachment: att)
        inputText = ""
        pendingAttachment = nil
    }

    private func handlePickedPhoto(_ item: PhotosPickerItem) async {
        guard let data = try? await item.loadTransferable(type: Data.self),
              let uiImage = UIImage(data: data) else {
            store.showToast("读取图片失败", isError: true)
            return
        }
        let maxSide: CGFloat = 1280
        let size = uiImage.size
        let scale = min(1, maxSide / max(size.width, size.height))
        let targetSize = CGSize(width: max(1, (size.width * scale).rounded()), height: max(1, (size.height * scale).rounded()))
        let renderer = UIGraphicsImageRenderer(size: targetSize)
        let compressed = renderer.jpegData(withCompressionQuality: 0.8) { _ in
            uiImage.draw(in: CGRect(origin: .zero, size: targetSize))
        }
        let preview = UIImage(data: compressed) ?? uiImage
        pendingAttachment = AIAttachment(
            name: "配方图片.jpg",
            mimeType: "image/jpeg",
            isImage: true,
            isPdf: false,
            base64: compressed.base64EncodedString(),
            textContent: nil,
            previewImage: preview
        )
    }

    private func handleImportedFile(_ result: Result<[URL], Error>) {
        guard case .success(let urls) = result, let url = urls.first else { return }
        let secured = url.startAccessingSecurityScopedResource()
        defer { if secured { url.stopAccessingSecurityScopedResource() } }

        guard let data = try? Data(contentsOf: url) else {
            store.showToast("读取文件失败", isError: true)
            return
        }
        if data.count > 8 * 1024 * 1024 {
            store.showToast("文件过大，请控制在 8MB 以内", isError: true)
            return
        }
        let name = url.lastPathComponent
        if url.pathExtension.lowercased() == "pdf" {
            pendingAttachment = AIAttachment(
                name: name,
                mimeType: "application/pdf",
                isImage: false,
                isPdf: true,
                base64: data.base64EncodedString(),
                textContent: nil,
                previewImage: nil
            )
            return
        }
        guard let text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .utf16) else {
            store.showToast("无法识别文档编码，请使用 UTF-8 文本", isError: true)
            return
        }
        pendingAttachment = AIAttachment(
            name: name,
            mimeType: "text/plain",
            isImage: false,
            isPdf: false,
            base64: nil,
            textContent: String(text.prefix(12000)),
            previewImage: nil
        )
    }

    private func messageRow(_ msg: ChatMessage) -> some View {
        HStack {
            if msg.isUser { Spacer(minLength: 48) }
            VStack(alignment: .leading, spacing: 8) {
                Text(msg.text)
                    .font(.subheadline)
                    .foregroundStyle(msg.isUser ? AppTheme.onBrand(for: scheme) : .primary)

                if !msg.isUser {
                    ForEach(msg.cards) { card in
                        cardView(card, messageId: msg.id)
                    }

                    if !msg.pending {
                        Divider().opacity(0.4)
                        HStack {
                            Text(msg.source == "cloud" ? "云端模型" : "本地离线")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                            Spacer()
                            Button {
                                UIPasteboard.general.string = msg.text
                                store.showToast("已复制回答")
                            } label: {
                                Text("复制")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(AppTheme.brand(for: scheme))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            .background(
                msg.isUser
                    ? AnyShapeStyle(AppTheme.brand(for: scheme))
                    : AnyShapeStyle(.ultraThinMaterial),
                in: RoundedRectangle(cornerRadius: 18, style: .continuous)
            )
            if !msg.isUser { Spacer(minLength: 24) }
        }
    }

    @ViewBuilder
    private func cardView(_ card: AIChatCard, messageId: UUID) -> some View {
        switch card.type {
        case "recipe":
            if let rId = card.recipeId, let recipe = store.state.recipes.first(where: { $0.id == rId }) {
                let variants = recipe.variants.isEmpty
                    ? [CupVariant(size: recipe.size, ingredients: recipe.ingredients, steps: recipe.steps)]
                    : recipe.variants
                let activeSize = card.size ?? store.selectedSizes[recipe.id] ?? variants[0].size
                let activeVar = variants.first { $0.size == activeSize } ?? variants[0]
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text(recipe.name).font(.subheadline.weight(.bold))
                        Spacer()
                        Text(recipe.category).font(.caption2).foregroundStyle(.secondary)
                    }
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(variants, id: \.size) { v in
                                let isActive = v.size == activeVar.size
                                Button {
                                    store.switchAICardRecipeSize(messageId: messageId, cardId: card.id, recipeId: recipe.id, size: v.size)
                                } label: {
                                    Text(v.size)
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(isActive ? AppTheme.onBrand(for: scheme) : .primary)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 4)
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
                    Text(activeVar.ingredients.isEmpty ? "暂未填写原料" : activeVar.ingredients)
                        .font(.caption)
                        .padding(8)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.primary.opacity(scheme == .dark ? 0.08 : 0.05), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                    if !activeVar.steps.isEmpty {
                        Text(activeVar.steps).font(.caption).foregroundStyle(.secondary)
                    }
                }
                .padding(10)
                .background(Color.primary.opacity(scheme == .dark ? 0.06 : 0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }

        case "recipeList":
            let ids = card.recipeIds ?? []
            let list = ids.compactMap { id in store.state.recipes.first { $0.id == id } }
            if !list.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) {
                        ForEach(list) { r in
                            Button {
                                store.sendAIMessage("\(r.name)怎么做？")
                            } label: {
                                Text(r.name)
                                    .font(.caption.weight(.semibold))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 5)
                                    .glassControl(in: Capsule(), interactive: true)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }

        case "expiry":
            let ids = (card.expiredIds ?? []) + (card.soonIds ?? [])
            let batches = ids.compactMap { id in store.state.batches.first { $0.id == id } }
            if !batches.isEmpty {
                VStack(spacing: 6) {
                    ForEach(batches) { b in
                        let info = DateHelper.expiryInfo(for: b, warnMinutes: store.state.settings.expiryWarningMinutes)
                        HStack {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(b.name).font(.caption.weight(.semibold))
                                Text("\(b.storage) · \(info.badgeText)").font(.caption2).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Button("核销") {
                                store.deleteBatch(b.id)
                            }
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.red)
                        }
                    }
                }
                .padding(10)
                .background(Color.primary.opacity(scheme == .dark ? 0.06 : 0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }

        case "stock":
            let ids = card.itemIds ?? []
            let items = ids.compactMap { id in store.state.inventory.first { $0.id == id } }
            if !items.isEmpty {
                VStack(spacing: 6) {
                    ForEach(items) { item in
                        let suggest = max(1, (item.minQty * 2 - item.qty).rounded())
                        HStack {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(item.name).font(.caption.weight(.semibold))
                                Text("剩 \(item.formattedQty)\(item.unit) · 建议补 \(InventoryItem.formatNumber(suggest))\(item.unit)")
                                    .font(.caption2).foregroundStyle(.secondary)
                            }
                            Spacer()
                            Button("+1 入库") {
                                store.adjustStock(id: item.id, delta: 1)
                            }
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(AppTheme.brand(for: scheme))
                        }
                    }
                    HStack {
                        Spacer()
                        Button("复制补货清单") {
                            let text = "补货清单：\n" + items.map { item in
                                let suggest = max(1, (item.minQty * 2 - item.qty).rounded())
                                return "• \(item.name)：剩 \(item.formattedQty)\(item.unit)，建议补 \(InventoryItem.formatNumber(suggest))\(item.unit)"
                            }.joined(separator: "\n")
                            UIPasteboard.general.string = text
                            store.showToast("已复制补货清单")
                        }
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(AppTheme.brand(for: scheme))
                    }
                }
                .padding(10)
                .background(Color.primary.opacity(scheme == .dark ? 0.06 : 0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }

        case "expiryDraft":
            VStack(alignment: .leading, spacing: 8) {
                if card.done {
                    Text("✓ 已写入效期：\(card.name ?? "")（\(card.displayExpiry ?? "")）")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.green)
                } else {
                    Text(card.name ?? "").font(.subheadline.weight(.bold))
                    Text("保存：\(card.storage ?? "冷藏") · 到期：\(card.displayExpiry ?? "")")
                        .font(.caption).foregroundStyle(.secondary)
                    HStack {
                        Button("确认记录") {
                            store.confirmExpiryDraft(messageId: messageId, cardId: card.id)
                        }
                        .font(.caption.weight(.bold))
                        .foregroundStyle(AppTheme.onBrand(for: scheme))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 6)
                        .background(AppTheme.brand(for: scheme), in: Capsule())
                        Button("取消") {
                            store.dismissAICard(messageId: messageId, cardId: card.id)
                        }
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    }
                }
            }
            .padding(10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.primary.opacity(scheme == .dark ? 0.06 : 0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))

        case "stockDraft":
            VStack(alignment: .leading, spacing: 8) {
                if card.done {
                    Text("✓ 已更新库存：\(card.name ?? "")（\(InventoryItem.formatNumber(card.nextQty ?? 0))\(card.unit ?? "")）")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.green)
                } else {
                    Text("\(card.name ?? "") · \(card.opLabel ?? "")").font(.subheadline.weight(.bold))
                    Text("当前 \(InventoryItem.formatNumber(card.prevQty ?? 0))\(card.unit ?? "") → 更新后 \(InventoryItem.formatNumber(card.nextQty ?? 0))\(card.unit ?? "")")
                        .font(.caption).foregroundStyle(.secondary)
                    HStack {
                        Button("确认更新") {
                            store.confirmStockDraft(messageId: messageId, cardId: card.id)
                        }
                        .font(.caption.weight(.bold))
                        .foregroundStyle(AppTheme.onBrand(for: scheme))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 6)
                        .background(AppTheme.brand(for: scheme), in: Capsule())
                        Button("取消") {
                            store.dismissAICard(messageId: messageId, cardId: card.id)
                        }
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    }
                }
            }
            .padding(10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.primary.opacity(scheme == .dark ? 0.06 : 0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))

        case "recipeDraft":
            let variants = card.variants ?? []
            let activeSize = card.size ?? variants.first?.size ?? "大杯"
            let activeVar = variants.first { $0.size == activeSize } ?? variants.first
            let trimmedCat = (card.category ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let needsCategoryPick = (card.categoryNeedsPick == true) || trimmedCat.isEmpty
            VStack(alignment: .leading, spacing: 8) {
                if card.done {
                    Text("✓ 已添加到配方库：\(card.name ?? "")（\(trimmedCat.isEmpty ? (store.state.settings.recipeCategories.first ?? "经典奶茶") : trimmedCat)）")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.green)
                } else {
                    HStack {
                        Text(card.name ?? "未命名配方").font(.subheadline.weight(.bold))
                        Spacer()
                        Text(needsCategoryPick ? "待选择分类" : trimmedCat)
                            .font(.caption2.weight(needsCategoryPick ? .semibold : .regular))
                            .foregroundStyle(needsCategoryPick ? Color.orange : .secondary)
                    }
                    if variants.count > 1 {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 6) {
                                ForEach(variants, id: \.size) { v in
                                    let isActive = v.size == activeVar?.size
                                    Button {
                                        store.switchAIDraftRecipeSize(messageId: messageId, cardId: card.id, size: v.size)
                                    } label: {
                                        Text(v.size)
                                            .font(.caption.weight(.semibold))
                                            .foregroundStyle(isActive ? AppTheme.onBrand(for: scheme) : .primary)
                                            .padding(.horizontal, 10)
                                            .padding(.vertical, 4)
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
                    } else if let sz = activeVar?.size {
                        Text("规格：\(sz)")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.secondary)
                    }
                    if let av = activeVar {
                        Text(av.ingredients.isEmpty ? "暂未填写原料" : av.ingredients)
                            .font(.caption)
                            .padding(8)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.primary.opacity(scheme == .dark ? 0.08 : 0.05), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                        if !av.steps.isEmpty {
                            Text(av.steps).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                    HStack {
                        Button("确认添加配方") {
                            if needsCategoryPick {
                                categoryPickerTarget = RecipeCategoryPickerTarget(
                                    messageId: messageId,
                                    cardId: card.id,
                                    recipeName: card.name ?? "未命名配方"
                                )
                            } else {
                                store.confirmRecipeDraft(messageId: messageId, cardId: card.id)
                            }
                        }
                        .font(.caption.weight(.bold))
                        .foregroundStyle(AppTheme.onBrand(for: scheme))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 6)
                        .background(AppTheme.brand(for: scheme), in: Capsule())
                        Button("取消") {
                            store.dismissAICard(messageId: messageId, cardId: card.id)
                        }
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    }
                }
            }
            .padding(10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.primary.opacity(scheme == .dark ? 0.06 : 0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))

        default:
            EmptyView()
        }
    }
}

struct AISettingsSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Binding var ai: AISettings

    var body: some View {
        NavigationStack {
            Form {
                Section("混合模式（Keychain 安全存储）") {
                    Toggle("启用云端大模型", isOn: $ai.enabled)
                    Picker("接口协议", selection: $ai.provider) {
                        Text("Google Gemini").tag("gemini")
                        Text("OpenAI 兼容接口").tag("openai")
                    }
                    .onChange(of: ai.provider) { _, newProv in
                        if newProv == "openai" && ai.apiUrl.contains("googleapis.com") {
                            ai.apiUrl = "https://api.openai.com/v1/chat/completions"
                            ai.model = "gpt-4o-mini"
                        } else if newProv == "gemini" && ai.apiUrl.contains("openai.com") {
                            ai.apiUrl = "https://generativelanguage.googleapis.com/v1beta/models"
                            ai.model = "gemini-2.5-flash"
                        }
                    }
                }
                .glassSheetRowBackground()

                Section("模型参数") {
                    TextField("API 地址（HTTPS）", text: $ai.apiUrl)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    TextField("模型名称", text: $ai.model)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    SecureField("API Key", text: $ai.apiKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }
                .glassSheetRowBackground()
            }
            .scrollContentBackground(.hidden)
            .navigationTitle("AI 助手与模型")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") {
                        ai.apiUrl = ai.apiUrl.trimmingCharacters(in: .whitespacesAndNewlines)
                        ai.model = ai.model.trimmingCharacters(in: .whitespacesAndNewlines)
                        ai.apiKey = ai.apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
                        store.saveNow()
                        dismiss()
                    }
                }
            }
        }
    }
}

private struct RecipeCategoryPickerTarget: Identifiable {
    let messageId: UUID
    let cardId: UUID
    let recipeName: String

    var id: UUID { cardId }
}

private struct AIRecipeCategoryPickerSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let recipeName: String
    let categories: [String]
    let onSelect: (String) -> Void

    @State private var customCategory = ""

    private var trimmedCustom: String {
        customCategory.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("未能自动识别「\(recipeName)」所属分类，请选择已有分类或新建分类后入库。")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                .glassSheetRowBackground()

                if !categories.isEmpty {
                    Section("已有分类") {
                        ForEach(categories, id: \.self) { cat in
                            Button {
                                onSelect(cat)
                                dismiss()
                            } label: {
                                HStack {
                                    Text(cat)
                                        .foregroundStyle(.primary)
                                    Spacer()
                                    Image(systemName: "chevron.right")
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(.tertiary)
                                }
                            }
                        }
                    }
                    .glassSheetRowBackground()
                }

                Section("或新建分类") {
                    TextField("输入新分类名称（如 季节限定）", text: $customCategory)
                    Button {
                        guard !trimmedCustom.isEmpty else { return }
                        onSelect(trimmedCustom)
                        dismiss()
                    } label: {
                        HStack {
                            Spacer()
                            Text("使用新分类并添加")
                                .font(.body.weight(.semibold))
                                .foregroundStyle(trimmedCustom.isEmpty ? .secondary : AppTheme.brand(for: scheme))
                            Spacer()
                        }
                    }
                    .disabled(trimmedCustom.isEmpty)
                }
                .glassSheetRowBackground()
            }
            .scrollContentBackground(.hidden)
            .navigationTitle("选择配方分类")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}
