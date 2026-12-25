import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

struct ProfileView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme

    @State private var showAccountSheet = false
    @State private var showPrinterSheet = false
    @State private var showAISettingsSheet = false
    @State private var activeCategoryDomain: CategoryDomainSheet?
    @State private var showExportSheet = false
    @State private var includePrinterSecret = false
    @State private var showImporter = false
    @State private var importMode: ImportMode = .merge
    @State private var showImportModeDialog = false
    @State private var pendingImport: PendingImportFile?
    @State private var pendingImportError: String?

    private enum ImportMode {
        case merge
        case replace
    }
    @State private var showResetConfirm = false
    @State private var showAbout = false
    @State private var showUpdateSheet = false
    @State private var pickedPhoto: PhotosPickerItem?

    private let warnOptions: [(label: String, minutes: Int)] = [
        ("15 分钟", 15),
        ("30 分钟", 30),
        ("1 小时", 60),
        ("2 小时", 120),
        ("4 小时", 240),
        ("8 小时", 480),
        ("12 小时", 720),
        ("24 小时", 1440)
    ]

    private let accentPresets: [(hex: String, color: Color, label: String)] = [
        (hex: "", color: Color(red: 0.784, green: 0.427, blue: 0.176), label: "默认琥珀"),
        (hex: "#2F7D5B", color: Color(red: 0.184, green: 0.490, blue: 0.357), label: "茶韵青"),
        (hex: "#3B6FD8", color: Color(red: 0.231, green: 0.435, blue: 0.847), label: "海盐蓝"),
        (hex: "#C2416C", color: Color(red: 0.761, green: 0.255, blue: 0.424), label: "洛神粉"),
        (hex: "#6D4CC2", color: Color(red: 0.427, green: 0.298, blue: 0.761), label: "香芋紫"),
        (hex: "#4A433D", color: Color(red: 0.290, green: 0.263, blue: 0.239), label: "焙茶灰")
    ]

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 18) {
                    // 账号卡片
                    profileSection {
                        if store.state.account.loggedIn {
                            Button {
                                showAccountSheet = true
                            } label: {
                                HStack(spacing: 14) {
                                    AccountAvatarView(
                                        avatarRaw: store.state.account.avatar,
                                        fallbackName: store.state.account.userName,
                                        size: 56
                                    )

                                    VStack(alignment: .leading, spacing: 3) {
                                        HStack(spacing: 8) {
                                            Text(store.state.account.userName.isEmpty ? "店长" : store.state.account.userName)
                                                .font(.headline.weight(.bold))
                                                .foregroundStyle(.primary)
                                                .lineLimit(1)
                                            Text(store.state.account.role.isEmpty ? "店长" : store.state.account.role)
                                                .font(.caption2.weight(.semibold))
                                                .foregroundStyle(AppTheme.brand(for: scheme))
                                                .padding(.horizontal, 8)
                                                .padding(.vertical, 2)
                                                .background(AppTheme.brand(for: scheme).opacity(0.14), in: Capsule())
                                        }
                                        Text(store.state.account.storeName)
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                            .lineLimit(1)
                                        Text("账号：\(store.state.account.phone.isEmpty ? "未绑定" : store.state.account.phone)")
                                            .font(.caption2)
                                            .foregroundStyle(.secondary)
                                            .lineLimit(1)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right")
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(.tertiary)
                                }
                                .padding(.horizontal, 16)
                                .padding(.vertical, 14)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                        } else {
                            VStack(spacing: 10) {
                                Image(systemName: "person.circle")
                                    .font(.system(size: 44))
                                    .foregroundStyle(.secondary)
                                Text("当前未登录")
                                    .font(.headline)
                                Text("登录后可显示门店与员工身份，便于交接班管理。")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .multilineTextAlignment(.center)
                                Button {
                                    store.state.account.loggedIn = true
                                    showAccountSheet = true
                                } label: {
                                    Text("立即登录 / 绑定门店")
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(AppTheme.onBrand(for: scheme))
                                        .frame(maxWidth: .infinity)
                                        .padding(.vertical, 10)
                                        .background(AppTheme.brand(for: scheme), in: Capsule())
                                }
                                .buttonStyle(.plain)
                            }
                            .padding(.horizontal, 16)
                            .padding(.vertical, 16)
                        }
                    }

                    // 门店数据概览
                    profileSection {
                        HStack(spacing: 10) {
                            statColumn(label: "配方数", value: store.state.recipes.count)
                            Rectangle()
                                .fill(Color.primary.opacity(scheme == .dark ? 0.08 : 0.06))
                                .frame(width: 0.5, height: 32)
                            statColumn(label: "原料种数", value: store.state.inventory.count)
                            Rectangle()
                                .fill(Color.primary.opacity(scheme == .dark ? 0.08 : 0.06))
                                .frame(width: 0.5, height: 32)
                            statColumn(label: "效期批次", value: store.state.batches.count)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 14)
                    }

                    // 常规与外观
                    profileSection("常规与外观") {
                        HStack {
                            Label("外观主题", systemImage: "paintbrush")
                            Spacer()
                            Picker("", selection: $store.state.settings.themeMode) {
                                Text("自动").tag("auto")
                                Text("浅色").tag("light")
                                Text("深色").tag("dark")
                            }
                            .pickerStyle(.segmented)
                            .frame(width: 170)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 11)

                        softDivider

                        HStack {
                            Label("临期提醒阈值", systemImage: "bell.badge")
                            Spacer()
                            Picker("", selection: $store.state.settings.expiryWarningMinutes) {
                                ForEach(warnOptions, id: \.minutes) { opt in
                                    Text(opt.label).tag(opt.minutes)
                                }
                            }
                            .pickerStyle(.menu)
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 8)

                        softDivider

                        HStack {
                            PhotosPicker(selection: $pickedPhoto, matching: .images) {
                                Label("更换背景照片", systemImage: "photo")
                                    .foregroundStyle(.primary)
                            }
                            Spacer()
                            if !store.state.settings.customBg.isEmpty {
                                Button("恢复默认") {
                                    store.clearCustomBackground()
                                }
                                .font(.caption.weight(.semibold))
                            }
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 12)

                        softDivider

                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                Label("自定义主题色", systemImage: "paintpalette")
                                Spacer()
                                if !store.state.settings.accentColor.isEmpty {
                                    Button("恢复默认") {
                                        store.state.settings.accentColor = ""
                                        store.showToast("已恢复默认主题色")
                                    }
                                    .font(.caption.weight(.semibold))
                                }
                                ColorPicker(
                                    "",
                                    selection: Binding(
                                        get: { AppTheme.brand(for: scheme) },
                                        set: { newColor in
                                            let hex = newColor.toHexString
                                            if !hex.isEmpty {
                                                store.state.settings.accentColor = hex
                                            }
                                        }
                                    ),
                                    supportsOpacity: false
                                )
                                .labelsHidden()
                            }

                            HStack(spacing: 10) {
                                ForEach(accentPresets, id: \.hex) { preset in
                                    let isSelected = AppTheme.sanitizeHex(store.state.settings.accentColor) == preset.hex
                                    Button {
                                        store.state.settings.accentColor = preset.hex
                                        store.showToast(preset.hex.isEmpty ? "已恢复默认主题色" : "已更换主题色")
                                    } label: {
                                        Circle()
                                            .fill(preset.color)
                                            .frame(width: 24, height: 24)
                                            .overlay(
                                                Circle()
                                                    .strokeBorder(
                                                        scheme == .dark ? Color.white : Color.primary.opacity(0.65),
                                                        lineWidth: isSelected ? 2 : 0
                                                    )
                                            )
                                            .overlay(
                                                Circle()
                                                    .stroke(preset.color.opacity(0.65), lineWidth: isSelected ? 2 : 0)
                                                    .padding(-3)
                                            )
                                    }
                                    .buttonStyle(.plain)
                                    .accessibilityLabel(preset.label)
                                }
                                Spacer()
                            }
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 12)
                    }

                    // 分类设置
                    profileSection("分类设置") {
                        menuRow(icon: "book.closed", color: .brown, title: "配方设置 · 分类管理") {
                            activeCategoryDomain = CategoryDomainSheet(domain: .recipe, title: "配方分类管理")
                        }
                        softDivider
                        menuRow(icon: "shippingbox", color: .teal, title: "仓库设置 · 分类管理") {
                            activeCategoryDomain = CategoryDomainSheet(domain: .inventory, title: "仓库分类管理")
                        }
                        softDivider
                        menuRow(icon: "tray.full", color: .indigo, title: "备料设置 · 分类管理") {
                            activeCategoryDomain = CategoryDomainSheet(domain: .prep, title: "备料分类管理")
                        }
                    }

                    // 打印与 AI
                    profileSection("打印与 AI") {
                        menuRow(icon: "printer", color: .blue, title: "飞鹅云标签打印") {
                            showPrinterSheet = true
                        }
                        softDivider
                        menuRow(icon: "sparkles", color: .purple, title: "AI 助手与模型") {
                            showAISettingsSheet = true
                        }
                    }

                    // 数据管理
                    profileSection("数据管理") {
                        menuRow(icon: "square.and.arrow.up", color: .green, title: "导出 JSON 备份") {
                            includePrinterSecret = false
                            showExportSheet = true
                        }
                        softDivider
                        menuRow(icon: "doc.badge.plus", color: .green, title: "增量导入数据") {
                            pendingImport = nil
                            pendingImportError = nil
                            showImportModeDialog = false
                            importMode = .merge
                            showImporter = true
                        }
                        softDivider
                        menuRow(icon: "square.and.arrow.down", color: .purple, title: "恢复数据备份（覆盖）") {
                            pendingImport = nil
                            pendingImportError = nil
                            showImportModeDialog = false
                            importMode = .replace
                            showImporter = true
                        }
                        softDivider
                        menuRow(icon: "arrow.counterclockwise", color: .red, title: "重置为默认示范数据", isDestructive: true) {
                            showResetConfirm = true
                        }
                    }

                    // 关于
                    profileSection("关于") {
                        menuRow(icon: "arrow.triangle.2.circlepath", color: .mint, title: "检查新版本") {
                            showUpdateSheet = true
                        }
                        softDivider
                        menuRow(icon: "info.circle", color: .gray, title: "关于茶铺管家") {
                            showAbout = true
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 24)
            }
            .background { AmbientBackgroundView() }
            .navigationTitle("我的")
        }
        .onChange(of: pickedPhoto) { _, item in
            guard let item else { return }
            Task {
                if let data = try? await item.loadTransferable(type: Data.self) {
                    store.setCustomBackground(data)
                }
                pickedPhoto = nil
            }
        }
        .sheet(isPresented: $showAccountSheet) {
            AccountEditorSheet(account: $store.state.account)
                .glassSheetStyle()
                .tint(AppTheme.brand(for: scheme))
        }
        .sheet(isPresented: $showPrinterSheet) {
            PrinterSettingsSheet(printer: $store.state.settings.printer) {
                await store.printTestLabel()
            }
            .glassSheetStyle()
            .tint(AppTheme.brand(for: scheme))
        }
        .sheet(isPresented: $showAISettingsSheet) {
            AISettingsSheet(ai: $store.state.settings.ai)
                .glassSheetStyle()
                .tint(AppTheme.brand(for: scheme))
        }
        .sheet(item: $activeCategoryDomain) { item in
            CategoryManagerSheet(domain: item.domain, title: item.title)
                .glassSheetStyle()
                .tint(AppTheme.brand(for: scheme))
        }
        .sheet(isPresented: $showExportSheet) {
            ExportBackupSheet(includePrinterSecret: $includePrinterSecret)
                .presentationDetents([.medium, .large])
                .glassSheetStyle()
                .tint(AppTheme.brand(for: scheme))
        }
        .sheet(isPresented: $showUpdateSheet) {
            AppUpdateSheet()
                .presentationDetents([.medium, .large])
                .glassSheetStyle()
                .tint(AppTheme.brand(for: scheme))
        }
        .sheet(isPresented: $showImporter, onDismiss: {
            // 等待 sheet 转场动画彻底结束再弹 alert，避免 SwiftUI 首次导入吞掉弹窗
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.28) {
                if let err = pendingImportError {
                    pendingImportError = nil
                    store.showToast(err, isError: true)
                } else if pendingImport != nil {
                    showImportModeDialog = true
                }
            }
        }) {
            JSONDocumentPicker { result in
                switch result {
                case .success(let file):
                    pendingImport = file
                    pendingImportError = nil
                case .failure(let error):
                    pendingImport = nil
                    pendingImportError = "读取文件失败：\(error.localizedDescription)"
                }
                showImporter = false
            } onCancel: {
                pendingImport = nil
                pendingImportError = nil
                showImporter = false
            }
            .ignoresSafeArea()
        }
        .alert(
            importMode == .merge ? "增量合并数据" : "覆盖恢复数据",
            isPresented: $showImportModeDialog,
            presenting: pendingImport
        ) { file in
            if importMode == .merge {
                Button("确认合并") {
                    _ = store.importJSON(file.data, merge: true)
                    pendingImport = nil
                }
            } else {
                Button("确认覆盖", role: .destructive) {
                    _ = store.importJSON(file.data, merge: false)
                    pendingImport = nil
                }
            }
            Button("取消", role: .cancel) {
                pendingImport = nil
            }
        } message: { file in
            if importMode == .merge {
                Text("已读取「\(file.name)」（\(file.formattedSize)）。将保留本地已有内容，仅合并新增的配方、原料、效期批次、备料和分类。")
            } else {
                Text("已读取「\(file.name)」（\(file.formattedSize)）。将用备份文件内容覆盖当前数据，未导出的改动会被替换。")
            }
        }
        .confirmationDialog("确定重置为默认示范数据？", isPresented: $showResetConfirm, titleVisibility: .visible) {
            Button("重置为示范数据", role: .destructive) {
                store.resetDemoData()
            }
            Button("取消", role: .cancel) {}
        } message: {
            Text("当前自定义配方、库存与效期记录将被示范数据覆盖。")
        }
        .alert("茶铺管家", isPresented: $showAbout) {
            Button("知道了", role: .cancel) {}
        } message: {
            Text("版本 v\(ShopState.appVersion)（\(ShopState.appBuildDate)）\n纯原生 SwiftUI · Apple HIG & Liquid Glass\n飞鹅云 UKEY 已启用 Keychain 安全存储\n数据键：\(ShopState.storageKey)")
        }
    }

    private func statColumn(label: String, value: Int) -> some View {
        VStack(spacing: 2) {
            Text(label)
                .font(.caption2.weight(.medium))
                .foregroundStyle(.secondary)
            Text("\(value)")
                .font(.title3.weight(.bold))
                .foregroundStyle(.primary)
        }
        .frame(maxWidth: .infinity)
    }

    private func profileSection<Content: View>(
        _ title: String? = nil,
        @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if let title {
                Text(title)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 14)
            }
            VStack(spacing: 0) {
                content()
            }
            .background {
                ProfileUnifiedCardBackground(hasCustomBg: !store.state.settings.customBg.isEmpty)
            }
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
    }

    private var softDivider: some View {
        Rectangle()
            .fill(Color.primary.opacity(scheme == .dark ? 0.08 : 0.055))
            .frame(height: 0.5)
            .padding(.leading, 56)
            .padding(.trailing, 16)
    }

    private func menuRow(
        icon: String,
        color: Color,
        title: String,
        isDestructive: Bool = false,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(color)
                    .frame(width: 28, height: 28)
                    .background(color.opacity(0.14), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                Text(title)
                    .foregroundStyle(isDestructive ? Color(.systemRed) : .primary)
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

// MARK: - 通用头像渲染组件（缓存解码 Base64 图片或回退首字）

struct AccountAvatarView: View {
    @Environment(\.colorScheme) private var scheme
    let avatarRaw: String
    let fallbackName: String
    let size: CGFloat

    @State private var avatarImage: UIImage?

    var body: some View {
        Group {
            if let avatarImage {
                Image(uiImage: avatarImage)
                    .resizable()
                    .scaledToFill()
                    .frame(width: size, height: size)
                    .clipShape(Circle())
            } else {
                Circle()
                    .fill(AppTheme.brand(for: scheme))
                    .frame(width: size, height: size)
                    .overlay(
                        Text(String((fallbackName.isEmpty ? "茶" : fallbackName).prefix(1)))
                            .font(.system(size: size * 0.42, weight: .bold))
                            .foregroundStyle(AppTheme.onBrand(for: scheme))
                    )
            }
        }
        .task(id: avatarRaw) {
            let trimmed = avatarRaw.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.isEmpty {
                avatarImage = nil
            } else {
                avatarImage = await Base64ImageHelper.decodeAsync(trimmed)
            }
        }
    }
}

struct ExportBackupSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Binding var includePrinterSecret: Bool

    private var jsonText: String {
        store.exportJSONString(includePrinterSecret: includePrinterSecret) ?? ""
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Toggle("包含飞鹅云打印机密钥（UKEY）", isOn: $includePrinterSecret)
                    .font(.subheadline)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)

                Text("备份已包含账号头像与自定义背景图数据（Base64），默认不包含飞鹅云 UKEY。")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 16)
                    .padding(.bottom, 10)

                Divider()

                ScrollView {
                    Text(jsonText)
                        .font(.system(.caption, design: .monospaced))
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding()
                        .textSelection(.enabled)
                }
            }
            .navigationTitle("导出 JSON 备份")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("关闭") { dismiss() }
                }
                ToolbarItemGroup(placement: .primaryAction) {
                    Button("复制") {
                        UIPasteboard.general.string = jsonText
                        store.showToast("已复制 JSON 备份")
                    }
                    ShareLink(
                        item: jsonText,
                        preview: SharePreview("teaspace-backup.json")
                    ) {
                        Image(systemName: "square.and.arrow.up")
                    }
                }
            }
        }
    }
}

struct CategoryDomainSheet: Identifiable {
    let id = UUID()
    let domain: ShopStore.CategoryDomain
    let title: String
}

struct CategoryManagerSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss

    let domain: ShopStore.CategoryDomain
    let title: String

    @State private var newName = ""
    @State private var renamingOld: String?
    @State private var renamingText = ""
    @State private var editMode: EditMode = .inactive

    private var list: [String] {
        store.categories(for: domain)
    }

    var body: some View {
        NavigationStack {
            List {
                Section("新增分类") {
                    HStack {
                        TextField("输入新分类名称...", text: $newName)
                        Button("添加") {
                            store.addCategory(newName, domain: domain)
                            newName = ""
                        }
                        .disabled(newName.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
                .glassSheetRowBackground()

                Section(editMode == .active ? "按住右侧手柄上下拖动排序" : "左滑重命名/删除，或点击右上角「排序」") {
                    ForEach(list, id: \.self) { cat in
                        HStack {
                            Text(cat)
                                .font(.body)
                            Spacer()
                        }
                        .contentShape(Rectangle())
                        .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                            Button(role: .destructive) {
                                store.deleteCategory(cat, domain: domain)
                            } label: {
                                Label("删除", systemImage: "trash")
                            }
                            Button {
                                renamingOld = cat
                                renamingText = cat
                            } label: {
                                Label("重命名", systemImage: "pencil")
                            }
                            .tint(.orange)
                        }
                    }
                    .onMove { source, destination in
                        store.moveCategories(from: source, to: destination, domain: domain)
                    }
                    .onDelete { offsets in
                        for idx in offsets {
                            store.deleteCategory(list[idx], domain: domain)
                        }
                    }
                }
                .glassSheetRowBackground()
            }
            .scrollContentBackground(.hidden)
            .environment(\.editMode, $editMode)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(editMode == .active ? "完成排序" : "排序") {
                        withAnimation {
                            editMode = (editMode == .active) ? .inactive : .active
                        }
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") { dismiss() }
                }
            }
            .alert("重命名分类", isPresented: Binding(
                get: { renamingOld != nil },
                set: { if !$0 { renamingOld = nil } }
            )) {
                TextField("新名称", text: $renamingText)
                Button("取消", role: .cancel) { renamingOld = nil }
                Button("确定") {
                    if let old = renamingOld {
                        store.renameCategory(from: old, to: renamingText, domain: domain)
                    }
                    renamingOld = nil
                }
            }
        }
    }
}

struct AccountEditorSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    @Binding var account: AccountInfo

    @State private var pickedAvatar: PhotosPickerItem?
    @State private var showLogoutConfirm = false

    private var displayName: String {
        let trimmed = account.userName.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? "店长" : trimmed
    }

    private var subtitleText: String {
        let parts = [account.storeName, account.phone]
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
        return parts.isEmpty ? "未绑定门店与账号" : parts.joined(separator: " · ")
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(spacing: 10) {
                        PhotosPicker(selection: $pickedAvatar, matching: .images) {
                            ZStack(alignment: .bottomTrailing) {
                                AccountAvatarView(
                                    avatarRaw: account.avatar,
                                    fallbackName: account.userName,
                                    size: 92
                                )
                                Image(systemName: "camera.fill")
                                    .font(.system(size: 12, weight: .semibold))
                                    .foregroundStyle(.primary)
                                    .frame(width: 28, height: 28)
                                    .background(.regularMaterial, in: Circle())
                                    .overlay(
                                        Circle()
                                            .strokeBorder(Color.primary.opacity(scheme == .dark ? 0.2 : 0.12), lineWidth: 0.75)
                                    )
                                    .offset(x: 2, y: 2)
                            }
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("更换头像图片")

                        VStack(spacing: 4) {
                            Text(displayName)
                                .font(.title2.weight(.bold))
                                .foregroundStyle(.primary)
                                .multilineTextAlignment(.center)
                            Text(subtitleText)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                                .multilineTextAlignment(.center)
                        }

                        if !account.avatar.isEmpty {
                            Button("恢复默认文字头像", role: .destructive) {
                                store.clearAccountAvatar()
                            }
                            .font(.caption.weight(.medium))
                            .padding(.top, 2)
                        }
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 10, trailing: 16))
                }

                Section {
                    accountFieldRow(
                        icon: "storefront.fill",
                        title: "门店名称",
                        placeholder: "输入门店名称",
                        text: $account.storeName
                    )
                    accountFieldRow(
                        icon: "person.text.rectangle.fill",
                        title: "店员昵称",
                        placeholder: "输入昵称",
                        text: $account.userName
                    )
                    accountFieldRow(
                        icon: "briefcase.fill",
                        title: "职位/角色",
                        placeholder: "如：店长",
                        text: $account.role
                    )
                    accountFieldRow(
                        icon: "phone.fill",
                        title: "联系电话",
                        placeholder: "电话 / 员工账号",
                        text: $account.phone,
                        keyboardType: .phonePad
                    )
                }
                .glassSheetRowBackground()

                Section {
                    Button(role: .destructive) {
                        showLogoutConfirm = true
                    } label: {
                        Text("退出登录")
                            .font(.body.weight(.medium))
                            .frame(maxWidth: .infinity, alignment: .center)
                    }
                }
                .glassSheetRowBackground()
            }
            .scrollContentBackground(.hidden)
            .navigationTitle("门店与账号")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") {
                        store.saveNow()
                        dismiss()
                    }
                }
            }
            .onChange(of: pickedAvatar) { _, item in
                guard let item else { return }
                Task {
                    if let data = try? await item.loadTransferable(type: Data.self) {
                        store.setAccountAvatar(data)
                    }
                    pickedAvatar = nil
                }
            }
            .confirmationDialog("确定退出当前门店账号？", isPresented: $showLogoutConfirm, titleVisibility: .visible) {
                Button("退出登录", role: .destructive) {
                    account.loggedIn = false
                    store.saveNow()
                    dismiss()
                }
                Button("取消", role: .cancel) {}
            } message: {
                Text("本机保存的配方、仓库与效期数据不会被删除。")
            }
        }
    }

    private func accountFieldRow(
        icon: String,
        title: String,
        placeholder: String,
        text: Binding<String>,
        keyboardType: UIKeyboardType = .default
    ) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(.secondary)
                .frame(width: 28, height: 28)
                .background(
                    Color.primary.opacity(scheme == .dark ? 0.14 : 0.07),
                    in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                )
            Text(title)
                .foregroundStyle(.primary)
            Spacer(minLength: 12)
            TextField(placeholder, text: text)
                .multilineTextAlignment(.trailing)
                .foregroundStyle(.secondary)
                .keyboardType(keyboardType)
        }
    }
}

struct PrinterSettingsSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme
    @Binding var printer: PrinterSettings
    let onTestPrint: () async -> (ok: Bool, message: String)

    @State private var isTesting = false
    @State private var testResult: (ok: Bool, message: String)? = nil

    var body: some View {
        NavigationStack {
            Form {
                Section("飞鹅云 API 凭证（UKEY 存储于 Keychain）") {
                    Toggle("启用标签打印", isOn: $printer.enabled)
                    TextField("API 地址", text: $printer.apiUrl)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    HStack(spacing: 8) {
                        Button {
                            printer.apiUrl = "https://api.de.feieyun.com:443/Api/Open/"
                        } label: {
                            Text("国际节点")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(AppTheme.brand(for: scheme))
                                .padding(.horizontal, 11)
                                .padding(.vertical, 6)
                                .glassControl(in: Capsule(), interactive: true)
                        }
                        .buttonStyle(.plain)
                        Button {
                            printer.apiUrl = "https://api.feieyun.cn/Api/Open/"
                        } label: {
                            Text("国内节点")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(AppTheme.brand(for: scheme))
                                .padding(.horizontal, 11)
                                .padding(.vertical, 6)
                                .glassControl(in: Capsule(), interactive: true)
                        }
                        .buttonStyle(.plain)
                    }
                    TextField("USER（账号/邮箱）", text: $printer.user)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    SecureField("UKEY（密钥）", text: $printer.ukey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    TextField("SN（打印机编号）", text: $printer.sn)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                }

                .glassSheetRowBackground()

                Section("标签纸规格") {
                    Stepper("纸宽：\(printer.paperWidth) mm", value: $printer.paperWidth, in: 20...120, step: 5)
                    Stepper("纸高：\(printer.paperHeight) mm", value: $printer.paperHeight, in: 15...120, step: 5)
                    Stepper("打印份数：\(printer.copies)", value: $printer.copies, in: 1...20)
                    Picker("方向", selection: $printer.direction) {
                        Text("正向（1）").tag(1)
                        Text("反向（0）").tag(0)
                    }
                }

                .glassSheetRowBackground()

                if let result = testResult {
                    Section("检测结果") {
                        Label(
                            result.message,
                            systemImage: result.ok ? "checkmark.circle.fill" : "exclamationmark.triangle.fill"
                        )
                        .font(.subheadline)
                        .foregroundStyle(result.ok ? .green : .red)
                    }
                    .glassSheetRowBackground()
                }

                Section {
                    Button {
                        runTest(isStatus: true)
                    } label: {
                        HStack {
                            Label("测试连接（查询状态）", systemImage: "wifi")
                            if isTesting {
                                Spacer()
                                ProgressView()
                            }
                        }
                    }
                    .disabled(isTesting || !printer.isConfigured)

                    Button {
                        runTest(isStatus: false)
                    } label: {
                        Label("发送测试标签", systemImage: "printer")
                    }
                    .disabled(isTesting || !printer.isConfigured)
                }
                .glassSheetRowBackground()
            }
            .scrollContentBackground(.hidden)
            .navigationTitle("飞鹅云标签打印")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") {
                        trimFields()
                        store.saveNow()
                        dismiss()
                    }
                }
            }
        }
    }

    private func trimFields() {
        printer.apiUrl = printer.apiUrl.trimmingCharacters(in: .whitespacesAndNewlines)
        printer.user = printer.user.trimmingCharacters(in: .whitespacesAndNewlines)
        printer.ukey = printer.ukey.trimmingCharacters(in: .whitespacesAndNewlines)
        printer.sn = printer.sn.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func runTest(isStatus: Bool) {
        trimFields()
        isTesting = true
        testResult = nil
        Task {
            let res = isStatus ? await store.queryPrinterStatus() : await onTestPrint()
            await MainActor.run {
                testResult = res
                isTesting = false
            }
        }
    }
}


struct AppUpdateSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    private enum UpdateState {
        case checking
        case upToDate(remoteVersion: String, build: Int?)
        case available(remoteVersion: String, build: Int?, notes: String, releaseURL: URL?, ipaURL: URL?)
        case failed(String)
    }

    @State private var state: UpdateState = .checking
    @State private var apiURLText: String = UserDefaults.standard.string(forKey: "teaspace_release_api_url") ?? ""

    private var currentVersion: String { ShopState.appVersion }
    private var currentBuild: Int {
        Int(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "0") ?? 0
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("当前版本") {
                    HStack {
                        Text("Tea Space iOS")
                        Spacer()
                        Text("v\(currentVersion)\(currentBuild > 0 ? " (b\(currentBuild))" : "")")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(AppTheme.brand(for: scheme))
                    }
                }

                .glassSheetRowBackground()

                Section("更新接口（可选自定义）") {
                    TextField("粘贴 GitHub Releases latest API 地址", text: $apiURLText)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .font(.caption)
                    Button("保存并重新检查") {
                        let cleaned = apiURLText.trimmingCharacters(in: .whitespacesAndNewlines)
                        if !cleaned.isEmpty,
                           (URL(string: cleaned)?.scheme?.lowercased() != "https" || (URL(string: cleaned)?.host ?? "").isEmpty) {
                            state = .failed("更新接口必须为有效的 https:// 地址")
                            return
                        }
                        UserDefaults.standard.set(cleaned, forKey: "teaspace_release_api_url")
                        Task { await checkForUpdate() }
                    }
                }

                .glassSheetRowBackground()

                Section("检查结果") {
                    switch state {
                    case .checking:
                        HStack(spacing: 10) {
                            ProgressView()
                            Text("正在检查新版本…")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                    case .upToDate(let v, let b):
                        Label("已是最新版本 v\(v)\(b.map { " (b\($0))" } ?? "")", systemImage: "checkmark.circle.fill")
                            .foregroundStyle(.green)
                    case .available(let v, let b, let notes, let releaseURL, let ipaURL):
                        VStack(alignment: .leading, spacing: 8) {
                            Label("发现新版本 v\(v)\(b.map { " (b\($0))" } ?? "")", systemImage: "arrow.down.circle.fill")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(AppTheme.brand(for: scheme))
                            if !notes.isEmpty {
                                Text(notes)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .lineLimit(6)
                            }
                            if let ipaURL {
                                Link(destination: ipaURL) {
                                    Label("下载最新 IPA", systemImage: "arrow.down.doc")
                                        .font(.subheadline.weight(.semibold))
                                }
                            } else if let releaseURL {
                                Link(destination: releaseURL) {
                                    Label("前往 Release 页面下载", systemImage: "safari")
                                        .font(.subheadline.weight(.semibold))
                                }
                            }
                            Text("提示：iOS 原生 SwiftUI 无法在 App 内热更新界面代码，下载 IPA 后仍需重新签名安装。")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                        }
                        .padding(.vertical, 4)
                    case .failed(let message):
                        Label(message, systemImage: "info.circle")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                }
                .glassSheetRowBackground()
            }
            .scrollContentBackground(.hidden)
            .navigationTitle("检查新版本")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("关闭") { dismiss() }
                }
            }
            .task {
                await checkForUpdate()
            }
        }
    }

    private func compareSemver(_ a: String, _ b: String) -> Int {
        let pa = a.trimmingCharacters(in: CharacterSet(charactersIn: "vV")).split(separator: ".").map { Int($0) ?? 0 }
        let pb = b.trimmingCharacters(in: CharacterSet(charactersIn: "vV")).split(separator: ".").map { Int($0) ?? 0 }
        let count = max(pa.count, pb.count)
        for i in 0..<count {
            let da = i < pa.count ? pa[i] : 0
            let db = i < pb.count ? pb[i] : 0
            if da != db { return da - db }
        }
        return 0
    }

    private func checkForUpdate() async {
        let rawURL = apiURLText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !rawURL.isEmpty, let url = URL(string: rawURL), url.scheme == "https" else {
            state = .failed("请先在上方填入仓库的 GitHub Releases latest API 地址后再检查更新。")
            return
        }

        state = .checking
        do {
            var request = URLRequest(url: url)
            request.timeoutInterval = 8
            request.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
                state = .failed("更新接口返回异常状态，请稍后再试。")
                return
            }

            guard let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                state = .failed("更新信息解析失败。")
                return
            }

            let tag = (json["tag_name"] as? String) ?? ""
            let notes = (json["body"] as? String) ?? ""
            let htmlURL = (json["html_url"] as? String).flatMap { URL(string: $0) }
            let assets = (json["assets"] as? [[String: Any]]) ?? []

            var latestBuild: Int? = nil
            var ipaURL: URL? = nil
            for asset in assets {
                let name = (asset["name"] as? String) ?? ""
                if name.lowercased().hasSuffix(".ipa") {
                    if let dl = asset["browser_download_url"] as? String, let u = URL(string: dl) {
                        ipaURL = u
                    }
                    if let range = name.range(of: #"-b(\d+)-"#, options: .regularExpression) {
                        let digits = name[range].filter(\.isNumber)
                        if let n = Int(digits) {
                            latestBuild = max(latestBuild ?? 0, n)
                        }
                    }
                }
            }

            let cleanRemote = tag.trimmingCharacters(in: CharacterSet(charactersIn: "vV"))
            let cmp = compareSemver(cleanRemote, currentVersion)
            let hasNew = cmp > 0 || (cmp == 0 && (latestBuild ?? 0) > currentBuild && (latestBuild ?? 0) > 0)

            if hasNew {
                state = .available(
                    remoteVersion: cleanRemote.isEmpty ? currentVersion : cleanRemote,
                    build: latestBuild,
                    notes: notes,
                    releaseURL: htmlURL,
                    ipaURL: ipaURL
                )
            } else {
                state = .upToDate(remoteVersion: cleanRemote.isEmpty ? currentVersion : cleanRemote, build: latestBuild)
            }
        } catch {
            state = .failed("无法连接更新服务：\(error.localizedDescription)")
        }
    }
}

// MARK: - 原生 UIDocumentPicker（asCopy: true 规避 iOS 26 最近项目与侧载权限问题）

private struct PendingImportFile {
    let name: String
    let data: Data

    var formattedSize: String {
        ByteCountFormatter.string(fromByteCount: Int64(data.count), countStyle: .file)
    }
}

private struct JSONDocumentPicker: UIViewControllerRepresentable {
    let onComplete: (Result<PendingImportFile, Error>) -> Void
    let onCancel: () -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onComplete: onComplete, onCancel: onCancel)
    }

    func makeUIViewController(context: Context) -> UIDocumentPickerViewController {
        var types: [UTType] = [.json, .plainText, .text]
        if let jsonExt = UTType(filenameExtension: "json"), !types.contains(jsonExt) {
            types.insert(jsonExt, at: 0)
        }
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: true)
        picker.allowsMultipleSelection = false
        picker.shouldShowFileExtensions = true
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ uiViewController: UIDocumentPickerViewController, context: Context) {}

    final class Coordinator: NSObject, UIDocumentPickerDelegate {
        let onComplete: (Result<PendingImportFile, Error>) -> Void
        let onCancel: () -> Void
        private var didFinish = false

        init(onComplete: @escaping (Result<PendingImportFile, Error>) -> Void, onCancel: @escaping () -> Void) {
            self.onComplete = onComplete
            self.onCancel = onCancel
        }

        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
            guard !didFinish else { return }
            didFinish = true
            guard let url = urls.first else {
                onComplete(.failure(NSError(domain: "TeaSpaceImport", code: -1, userInfo: [NSLocalizedDescriptionKey: "未选中任何文件"])))
                return
            }
            let fileName = url.lastPathComponent
            let didAccess = url.startAccessingSecurityScopedResource()
            DispatchQueue.global(qos: .userInitiated).async { [onComplete] in
                defer { if didAccess { url.stopAccessingSecurityScopedResource() } }
                do {
                    let data = try Data(contentsOf: url)
                    DispatchQueue.main.async {
                        onComplete(.success(PendingImportFile(name: fileName, data: data)))
                    }
                } catch {
                    DispatchQueue.main.async {
                        onComplete(.failure(error))
                    }
                }
            }
        }

        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
            guard !didFinish else { return }
            didFinish = true
            onCancel()
        }
    }
}


// MARK: - 「我的」页一体化磨砂卡片背景（整张卡片共享同一层材质模糊）

private struct ProfileUnifiedCardBackground: View {
    @Environment(\.colorScheme) private var scheme
    let hasCustomBg: Bool

    var body: some View {
        if hasCustomBg {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(.ultraThinMaterial)
                .overlay(
                    RoundedRectangle(cornerRadius: 22, style: .continuous)
                        .fill(scheme == .dark ? Color.black.opacity(0.14) : Color.white.opacity(0.24))
                )
        } else {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(AppTheme.surfaceCard(for: scheme))
        }
    }
}
