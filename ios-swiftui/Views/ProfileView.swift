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
                // 账号卡片
                HStack(spacing: 14) {
                    Circle()
                        .fill(AppTheme.brand(for: scheme).opacity(0.18))
                        .frame(width: 56, height: 56)
                        .overlay(
                            Text(String(store.state.account.userName.prefix(1)))
                                .font(.title2.bold())
                                .foregroundStyle(AppTheme.brand(for: scheme))
                        )

                    VStack(alignment: .leading, spacing: 4) {
                        Text(store.state.account.storeName)
                            .font(.headline)
                        Text("\(store.state.account.userName) · \(store.state.account.role)")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    Spacer()
                    Button("编辑") {
                        showAccountSheet = true
                    }
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(AppTheme.brand(for: scheme))
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(AppTheme.brand(for: scheme).opacity(0.12), in: Capsule())
                }
                .padding(16)
                .contentCard(cornerRadius: 22)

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
                        }
                        Spacer()
                        if !store.state.settings.customBg.isEmpty {
                            Button("恢复默认") {
                                store.clearCustomBackground()
                            }
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(AppTheme.brand(for: scheme))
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
        .fileImporter(isPresented: $showImporter, allowedContentTypes: [.json]) { result in
            if case .success(let url) = result,
               url.startAccessingSecurityScopedResource() {
                defer { url.stopAccessingSecurityScopedResource() }
                if let data = try? Data(contentsOf: url) {
                    pendingImportData = data
                    showImportModeDialog = true
                }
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
        }
        .buttonStyle(.plain)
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
    @Environment(\.dismiss) private var dismiss
    @Binding var account: AccountInfo

    var body: some View {
        NavigationStack {
            Form {
                TextField("门店名称", text: $account.storeName)
                TextField("店员昵称", text: $account.userName)
                TextField("职位/角色", text: $account.role)
                TextField("联系电话", text: $account.phone)
            }
            .navigationTitle("门店与账号")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") { dismiss() }
                }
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
