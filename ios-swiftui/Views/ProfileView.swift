import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

struct ProfileView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme
    @Binding var showPrep: Bool
    @Binding var showAI: Bool

    @State private var showAccountSheet = false
    @State private var showPrinterSheet = false
    @State private var activeCategoryDomain: CategoryDomainSheet?
    @State private var showExportSheet = false
    @State private var includePrinterSecret = false
    @State private var showImporter = false
    @State private var showImportModeDialog = false
    @State private var pendingImportData: Data?
    @State private var showResetConfirm = false
    @State private var showAbout = false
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

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                // 账号卡片（对齐 Web：全卡片可点 + 头像图片 + 角色胶囊 + 电话 + 未登录态）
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
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(.tertiary)
                        }
                        .padding(16)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    }
                    .buttonStyle(.plain)
                    .contentCard(cornerRadius: 22)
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
                                .foregroundStyle(.white)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .background(AppTheme.brand(for: scheme), in: Capsule())
                                .contentShape(Capsule())
                        }
                        .buttonStyle(.plain)
                    }
                    .padding(18)
                    .contentCard(cornerRadius: 22)
                }

                // 门店数据概览（对齐 Web：配方数 / 原料种数 / 效期批次）
                HStack(spacing: 10) {
                    statCard(label: "配方数", value: store.state.recipes.count)
                    statCard(label: "原料种数", value: store.state.inventory.count)
                    statCard(label: "效期批次", value: store.state.batches.count)
                }

                // 门店工具
                VStack(spacing: 0) {
                    menuRow(icon: "list.clipboard", color: .orange, title: "备料", subtitle: "茶汤奶底、小料与糖机标准（共 \(store.state.sopDocs.count) 项）") {
                        showPrep = true
                    }
                    Divider().padding(.leading, 56).opacity(0.35)
                    menuRow(icon: "sparkles", color: .purple, title: "AI 门店助手", subtitle: "查询配方、缺货清单、临期批次与备料") {
                        showAI = true
                    }
                }
                .contentCard(cornerRadius: 22)

                // 常规与外观
                VStack(spacing: 0) {
                    HStack {
                        Label("外观主题", systemImage: "paintbrush")
                            .font(.subheadline.weight(.medium))
                        Spacer()
                        Picker("", selection: $store.state.settings.themeMode) {
                            Text("自动").tag("auto")
                            Text("浅色").tag("light")
                            Text("深色").tag("dark")
                        }
                        .pickerStyle(.segmented)
                        .frame(width: 170)
                    }
                    .padding(14)

                    Divider().padding(.leading, 44).opacity(0.35)

                    HStack {
                        Label("临期提醒阈值", systemImage: "bell.badge")
                            .font(.subheadline.weight(.medium))
                        Spacer()
                        Picker("", selection: $store.state.settings.expiryWarningMinutes) {
                            ForEach(warnOptions, id: \.minutes) { opt in
                                Text(opt.label).tag(opt.minutes)
                            }
                        }
                        .tint(AppTheme.brand(for: scheme))
                    }
                    .padding(14)

                    Divider().padding(.leading, 44).opacity(0.35)

                    Toggle(isOn: $store.state.settings.ambientAnim) {
                        Label("背景极光动态", systemImage: "sparkles.tv")
                            .font(.subheadline.weight(.medium))
                    }
                    .tint(AppTheme.brand(for: scheme))
                    .padding(14)

                    Divider().padding(.leading, 44).opacity(0.35)

                    HStack(spacing: 10) {
                        PhotosPicker(selection: $pickedPhoto, matching: .images) {
                            Label("更换背景照片", systemImage: "photo")
                                .font(.subheadline.weight(.medium))
                                .foregroundStyle(.primary)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .contentShape(Rectangle())
                        }
                        if !store.state.settings.customBg.isEmpty {
                            Button("恢复默认") {
                                store.clearCustomBackground()
                            }
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(AppTheme.brand(for: scheme))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(AppTheme.brand(for: scheme).opacity(0.12), in: Capsule())
                        }
                    }
                    .padding(14)
                }
                .contentCard(cornerRadius: 22)

                // 分类设置（支持原生拖拽排序）
                VStack(spacing: 0) {
                    menuRow(icon: "book.closed", color: .brown, title: "配方设置 · 分类管理", subtitle: "\(store.state.settings.recipeCategories.count) 个分类（支持排序与编辑）") {
                        activeCategoryDomain = CategoryDomainSheet(domain: .recipe, title: "配方分类管理")
                    }
                    Divider().padding(.leading, 56).opacity(0.35)
                    menuRow(icon: "shippingbox", color: .teal, title: "仓库设置 · 分类管理", subtitle: "\(store.state.settings.inventoryCategories.count) 个分类（支持排序与编辑）") {
                        activeCategoryDomain = CategoryDomainSheet(domain: .inventory, title: "仓库分类管理")
                    }
                    Divider().padding(.leading, 56).opacity(0.35)
                    menuRow(icon: "tray.full", color: .indigo, title: "备料设置 · 分类管理", subtitle: "\(store.state.settings.prepCategories.count) 个分类（支持排序与编辑）") {
                        activeCategoryDomain = CategoryDomainSheet(domain: .prep, title: "备料分类管理")
                    }
                }
                .contentCard(cornerRadius: 22)

                // 打印与数据备份
                VStack(spacing: 0) {
                    menuRow(
                        icon: "printer",
                        color: .blue,
                        title: "飞鹅云标签打印",
                        subtitle: store.state.settings.printer.isConfigured ? "已配置 · \(store.state.settings.printer.paperWidth)×\(store.state.settings.printer.paperHeight)mm" : "未配置"
                    ) {
                        showPrinterSheet = true
                    }
                    Divider().padding(.leading, 56).opacity(0.35)
                    menuRow(icon: "square.and.arrow.up", color: .green, title: "导出 JSON 备份", subtitle: "支持脱敏分享 .json 文件") {
                        includePrinterSecret = false
                        showExportSheet = true
                    }
                    Divider().padding(.leading, 56).opacity(0.35)
                    menuRow(icon: "square.and.arrow.down", color: .cyan, title: "导入 JSON 备份", subtitle: "支持合并或覆盖恢复") {
                        showImporter = true
                    }
                    Divider().padding(.leading, 56).opacity(0.35)
                    menuRow(icon: "arrow.counterclockwise", color: .red, title: "重置为默认示范数据", subtitle: "保留飞鹅云打印机配置") {
                        showResetConfirm = true
                    }
                    Divider().padding(.leading, 56).opacity(0.35)
                    menuRow(icon: "info.circle", color: .gray, title: "关于茶铺管家", subtitle: "v\(ShopState.appVersion) · 原生 SwiftUI") {
                        showAbout = true
                    }
                }
                .contentCard(cornerRadius: 22)
            }
            .padding(.horizontal, 16)
            .padding(.top, 10)
            .padding(.bottom, 96)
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
                .presentationCornerRadius(32)
        }
        .sheet(isPresented: $showPrinterSheet) {
            PrinterSettingsSheet(printer: $store.state.settings.printer) {
                await store.printTestLabel()
            }
            .presentationCornerRadius(32)
        }
        .sheet(item: $activeCategoryDomain) { item in
            CategoryManagerSheet(domain: item.domain, title: item.title)
                .presentationCornerRadius(32)
        }
        .sheet(isPresented: $showExportSheet) {
            ExportBackupSheet(includePrinterSecret: $includePrinterSecret)
                .presentationCornerRadius(32)
        }
        .fileImporter(
            isPresented: $showImporter,
            allowedContentTypes: [.json, .plainText, .text, .data],
            allowsMultipleSelection: false
        ) { result in
            switch result {
            case .success(let urls):
                guard let url = urls.first else {
                    store.showToast("未选中任何文件", isError: true)
                    return
                }
                let didAccess = url.startAccessingSecurityScopedResource()
                defer { if didAccess { url.stopAccessingSecurityScopedResource() } }
                do {
                    let data = try Data(contentsOf: url)
                    pendingImportData = data
                    // 等待系统文件选择器收起动画结束后再弹出确认框，避免弹窗被吞掉
                    Task { @MainActor in
                        try? await Task.sleep(nanoseconds: 250_000_000)
                        showImportModeDialog = true
                    }
                } catch {
                    store.showToast("读取文件失败：\(error.localizedDescription)", isError: true)
                }
            case .failure(let error):
                store.showToast("选择文件失败：\(error.localizedDescription)", isError: true)
            }
        }
        .confirmationDialog("选择导入方式", isPresented: $showImportModeDialog) {
            Button("合并导入（保留本地已有项）") {
                if let data = pendingImportData { _ = store.importJSON(data, merge: true) }
            }
            Button("覆盖恢复（替换为备份内容）", role: .destructive) {
                if let data = pendingImportData { _ = store.importJSON(data, merge: false) }
            }
            Button("取消", role: .cancel) {}
        }
        .alert("确定重置为默认示范数据？", isPresented: $showResetConfirm) {
            Button("取消", role: .cancel) {}
            Button("重置", role: .destructive) {
                store.resetDemoData()
            }
        }
        .alert("茶铺管家", isPresented: $showAbout) {
            Button("知道了", role: .cancel) {}
        } message: {
            Text("版本 v\(ShopState.appVersion)（\(ShopState.appBuildDate)）\n纯原生 SwiftUI · HIG & Liquid Glass 分层设计\n飞鹅云 UKEY 已启用 Keychain 安全存储\n数据键：\(ShopState.storageKey)")
        }
    }

    private func statCard(label: String, value: Int) -> some View {
        VStack(spacing: 3) {
            Text(label)
                .font(.caption2.weight(.medium))
                .foregroundStyle(.secondary)
            Text("\(value)")
                .font(.title3.weight(.bold))
                .foregroundStyle(.primary)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 12)
        .contentCard(cornerRadius: 18)
    }

    private func menuRow(icon: String, color: Color, title: String, subtitle: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(color)
                    .frame(width: 34, height: 34)
                    .background(color.opacity(0.14), in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.primary)
                    Text(subtitle)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.tertiary)
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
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
                            .foregroundStyle(.white)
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
                        preview: SharePreview("chapu-backup.json")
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
            }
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
    @Binding var account: AccountInfo

    @State private var pickedAvatar: PhotosPickerItem?
    @State private var showLogoutConfirm = false

    var body: some View {
        NavigationStack {
            Form {
                Section("头像") {
                    HStack(spacing: 14) {
                        AccountAvatarView(
                            avatarRaw: account.avatar,
                            fallbackName: account.userName,
                            size: 64
                        )

                        VStack(alignment: .leading, spacing: 8) {
                            PhotosPicker(selection: $pickedAvatar, matching: .images) {
                                Label("上传头像图片", systemImage: "photo.badge.plus")
                                    .font(.subheadline.weight(.semibold))
                            }
                            if !account.avatar.isEmpty {
                                Button("恢复默认文字头像", role: .destructive) {
                                    store.clearAccountAvatar()
                                }
                                .font(.caption)
                            }
                        }
                    }
                    .padding(.vertical, 4)
                }

                Section("门店与身份") {
                    TextField("门店名称", text: $account.storeName)
                    TextField("店员昵称", text: $account.userName)
                    TextField("职位/角色", text: $account.role)
                    TextField("联系电话 / 员工账号", text: $account.phone)
                }

                Section {
                    Button("退出登录", role: .destructive) {
                        showLogoutConfirm = true
                    }
                }
            }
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
            .alert("确定退出当前门店账号？", isPresented: $showLogoutConfirm) {
                Button("取消", role: .cancel) {}
                Button("退出登录", role: .destructive) {
                    account.loggedIn = false
                    store.saveNow()
                    dismiss()
                }
            } message: {
                Text("本机保存的配方、仓库与效期数据不会被删除。")
            }
        }
    }
}

struct PrinterSettingsSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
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
                        Button("国际节点") {
                            printer.apiUrl = "https://api.de.feieyun.com:443/Api/Open/"
                        }
                        .font(.caption.weight(.medium))
                        .buttonStyle(.bordered)
                        Button("国内节点") {
                            printer.apiUrl = "https://api.feieyun.cn/Api/Open/"
                        }
                        .font(.caption.weight(.medium))
                        .buttonStyle(.bordered)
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

                Section("标签纸规格") {
                    Stepper("纸宽：\(printer.paperWidth) mm", value: $printer.paperWidth, in: 20...120, step: 5)
                    Stepper("纸高：\(printer.paperHeight) mm", value: $printer.paperHeight, in: 15...120, step: 5)
                    Stepper("打印份数：\(printer.copies)", value: $printer.copies, in: 1...20)
                    Picker("方向", selection: $printer.direction) {
                        Text("正向（1）").tag(1)
                        Text("反向（0）").tag(0)
                    }
                }

                if let result = testResult {
                    Section("检测结果") {
                        Label(
                            result.message,
                            systemImage: result.ok ? "checkmark.circle.fill" : "exclamationmark.triangle.fill"
                        )
                        .font(.subheadline)
                        .foregroundStyle(result.ok ? .green : .red)
                    }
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
            }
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
