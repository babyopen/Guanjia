import SwiftUI

private enum ExpiryEditorTarget: Identifiable {
    case create
    case edit(ExpiryBatch)

    var id: String {
        switch self {
        case .create: return "create"
        case .edit(let b): return "edit-\(b.id)"
        }
    }

    var existing: ExpiryBatch? {
        switch self {
        case .create: return nil
        case .edit(let b): return b
        }
    }
}

struct ExpiryView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme
    @Binding var searchText: String
    @Binding var selectedFilter: String

    @State private var editorTarget: ExpiryEditorTarget?
    @State private var printTarget: LabelPrintPayload?
    @State private var showPrinterSettings = false

    private let filters = ["全部", "已过期", "临期", "正常"]

    private var warnMinutes: Int {
        store.state.settings.expiryWarningMinutes
    }

    var body: some View {
        NavigationStack {
            TimelineView(.periodic(from: .now, by: 60)) { _ in
                let snapshot = computeSnapshot()

                List {
                    // 状态汇总与筛选（与「我的」页统一为单层一体化磨砂卡片）
                    Section {
                        VStack(spacing: 0) {
                            HStack(spacing: 10) {
                                summaryColumn("已过期", count: snapshot.expiredCount, color: AppTheme.statusDanger(for: scheme))
                                Rectangle()
                                    .fill(Color.primary.opacity(scheme == .dark ? 0.08 : 0.055))
                                    .frame(width: 0.5, height: 32)
                                summaryColumn("临期 ≤\(DateHelper.formatWarnThreshold(warnMinutes))", count: snapshot.soonCount, color: AppTheme.statusWarning(for: scheme))
                                Rectangle()
                                    .fill(Color.primary.opacity(scheme == .dark ? 0.08 : 0.055))
                                    .frame(width: 0.5, height: 32)
                                summaryColumn("正常", count: snapshot.okCount, color: AppTheme.statusSuccess(for: scheme))
                            }
                            .padding(.horizontal, 16)
                            .padding(.vertical, 14)

                            SoftCardDivider()

                            Picker("状态筛选", selection: $selectedFilter) {
                                ForEach(filters, id: \.self) { f in
                                    Text(f).tag(f)
                                }
                            }
                            .pickerStyle(.segmented)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 10)
                        }
                        .background {
                            UnifiedCardBackground(hasCustomBg: !store.state.settings.customBg.isEmpty)
                        }
                        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                        .listRowInsets(EdgeInsets())
                        .listRowBackground(Color.clear)
                    }

                    // 批次列表
                    if snapshot.filtered.isEmpty {
                        Section {
                            ContentUnavailableView(
                                "暂无匹配的效期记录",
                                systemImage: "checkmark.seal",
                                description: Text("点击右上角「+」记录新的开封/制作批次")
                            )
                            .listRowBackground(Color.clear)
                        }
                    } else {
                        ForEach(snapshot.filtered, id: \.0.id) { batch, info in
                            Section {
                                batchRow(batch, info: info)
                                    .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                        Button(role: .destructive) {
                                            store.deleteBatch(batch.id)
                                        } label: {
                                            Label("已消耗", systemImage: "checkmark")
                                        }
                                        Button {
                                            editorTarget = .edit(batch)
                                        } label: {
                                            Label("编辑", systemImage: "pencil")
                                        }
                                        .tint(AppTheme.brand(for: scheme))
                                    }
                                    .swipeActions(edge: .leading, allowsFullSwipe: false) {
                                        Button {
                                            openPrintPreview(for: batch)
                                        } label: {
                                            Label("打印", systemImage: "printer")
                                        }
                                        .tint(.blue)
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
            }
            .toolbar(.hidden, for: .navigationBar)
            .safeAreaInset(edge: .top, spacing: 0) {
                HStack(spacing: 8) {
                    CompactSearchField(prompt: "搜索批次名、保存方式或备注...", text: $searchText)

                    GlassAddButton(accessibilityLabel: "记效期") {
                        editorTarget = .create
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 12)
                .topBarBackdrop()
            }
        }
        .sheet(item: $editorTarget) { target in
            ExpiryEditorSheet(
                existing: target.existing,
                onSave: { saved, shouldPrint in
                    store.upsertBatch(saved)
                    if shouldPrint {
                        openPrintPreview(for: saved)
                    }
                },
                onDelete: { id in
                    store.deleteBatch(id)
                }
            )
            .environmentObject(store)
            .presentationDetents([.medium, .large])
            .glassSheetStyle()
            .tint(AppTheme.brand(for: scheme))
        }
        .sheet(item: $printTarget) { payload in
            LabelPrintSheet(payload: payload) {
                showPrinterSettings = true
            }
            .presentationDetents([.medium, .large])
            .glassSheetStyle()
            .tint(AppTheme.brand(for: scheme))
        }
        .sheet(isPresented: $showPrinterSettings) {
            PrinterSettingsSheet(printer: $store.state.settings.printer) {
                await store.printTestLabel()
            }
            .glassSheetStyle()
            .tint(AppTheme.brand(for: scheme))
        }
    }

    private func openPrintPreview(for batch: ExpiryBatch) {
        printTarget = LabelPrintPayload.from(
            batch: batch,
            warnMinutes: warnMinutes,
            storeName: store.state.account.storeName,
            copies: store.state.settings.printer.copies
        )
    }

    private struct ExpirySnapshot {
        let filtered: [(ExpiryBatch, ExpiryInfo)]
        let expiredCount: Int
        let soonCount: Int
        let okCount: Int
    }

    private func computeSnapshot() -> ExpirySnapshot {
        let q = searchText.trimmingCharacters(in: .whitespaces).lowercased()
        let warn = warnMinutes
        var expired = 0
        var soon = 0
        var ok = 0
        var filtered: [(ExpiryBatch, ExpiryInfo)] = []
        filtered.reserveCapacity(store.state.batches.count)

        for b in store.state.batches {
            let info = DateHelper.expiryInfo(for: b, warnMinutes: warn)
            switch info.status {
            case .expired: expired += 1
            case .soon: soon += 1
            case .ok: ok += 1
            case .invalid: break
            }

            if selectedFilter == "已过期" && info.status != .expired { continue }
            if selectedFilter == "临期" && info.status != .soon { continue }
            if selectedFilter == "正常" && info.status != .ok { continue }
            if !q.isEmpty {
                let matched = b.name.lowercased().contains(q)
                    || b.storage.lowercased().contains(q)
                    || b.note.lowercased().contains(q)
                if !matched { continue }
            }
            filtered.append((b, info))
        }

        filtered.sort { a, b in
            (a.1.msLeft ?? .greatestFiniteMagnitude) < (b.1.msLeft ?? .greatestFiniteMagnitude)
        }

        return ExpirySnapshot(filtered: filtered, expiredCount: expired, soonCount: soon, okCount: ok)
    }

    private func summaryColumn(_ title: String, count: Int, color: Color) -> some View {
        VStack(spacing: 2) {
            Text(title)
                .font(.caption2)
                .foregroundStyle(.secondary)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
            Text("\(count)")
                .font(.title3.bold())
                .foregroundStyle(color)
        }
        .frame(maxWidth: .infinity)
    }

    private func batchRow(_ batch: ExpiryBatch, info: ExpiryInfo) -> some View {
        let color: Color = {
            switch info.status {
            case .expired: return AppTheme.statusDanger(for: scheme)
            case .soon: return AppTheme.statusWarning(for: scheme)
            case .ok: return AppTheme.statusSuccess(for: scheme)
            case .invalid: return .secondary
            }
        }()

        return VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(batch.name)
                        .font(.headline)
                    Text("到期：\(info.displayExpiry) · \(batch.storage)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                Spacer()
                StatusBadge(text: info.badgeText, color: color)
            }

            if !batch.note.isEmpty {
                Text(batch.note)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            HStack(spacing: 8) {
                Spacer()
                Button {
                    openPrintPreview(for: batch)
                } label: {
                    Label("打印", systemImage: "printer")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(AppTheme.brand(for: scheme))
                        .padding(.horizontal, 11)
                        .padding(.vertical, 6)
                        .glassControl(in: Capsule(), interactive: true)
                }
                .buttonStyle(.plain)

                Button {
                    editorTarget = .edit(batch)
                } label: {
                    Label("编辑", systemImage: "pencil")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(AppTheme.brand(for: scheme))
                        .padding(.horizontal, 11)
                        .padding(.vertical, 6)
                        .glassControl(in: Capsule(), interactive: true)
                }
                .buttonStyle(.plain)

                Button {
                    store.deleteBatch(batch.id)
                } label: {
                    Label("已消耗", systemImage: "checkmark")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(AppTheme.brand(for: scheme))
                        .padding(.horizontal, 11)
                        .padding(.vertical, 6)
                        .glassControl(in: Capsule(), interactive: true)
                }
                .buttonStyle(.plain)
            }
            .padding(.top, 2)
        }
        .padding(.vertical, 3)
    }
}

struct ExpiryEditorSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let existing: ExpiryBatch?
    let onSave: (ExpiryBatch, Bool) -> Void
    let onDelete: (String) -> Void

    @State private var name: String
    @State private var storage: String
    @State private var mode: ExpiryMode
    @State private var durationValue: Int
    @State private var durationUnit: ShelfLifeUnit
    @State private var note: String
    @State private var keepOriginalDate: Bool
    @State private var originalExpiryDate: String
    @State private var customStorageOption: String?
    @State private var lastPickedSopTitle: String = ""

    private var availableStorageOptions: [String] {
        var opts = ShopState.storageOptions
        if let custom = customStorageOption, !custom.isEmpty, !opts.contains(custom) {
            opts.append(custom)
        }
        if !storage.isEmpty, !opts.contains(storage) {
            opts.append(storage)
        }
        return opts
    }

    private var sopSuggestions: [SopDoc] {
        let q = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty, q != lastPickedSopTitle else { return [] }
        return Array(
            store.state.sopDocs
                .filter { $0.title.localizedCaseInsensitiveContains(q) }
                .prefix(6)
        )
    }

    private var isDirty: Bool {
        if let existing {
            return name != existing.name
                || storage != existing.storage
                || note != existing.note
                || (!keepOriginalDate && preview.expiryDate != existing.expiryDate)
        }
        return !name.trimmingCharacters(in: .whitespaces).isEmpty
            || !note.trimmingCharacters(in: .whitespaces).isEmpty
    }

    init(
        existing: ExpiryBatch?,
        onSave: @escaping (ExpiryBatch, Bool) -> Void,
        onDelete: @escaping (String) -> Void
    ) {
        self.existing = existing
        self.onSave = onSave
        self.onDelete = onDelete

        if let b = existing {
            _name = State(initialValue: b.name)
            _storage = State(initialValue: b.storage)
            _note = State(initialValue: b.note)
            _originalExpiryDate = State(initialValue: b.expiryDate)
            _lastPickedSopTitle = State(initialValue: b.name)
            if b.expiryMode == ExpiryMode.closing.rawValue {
                _mode = State(initialValue: .closing)
                _durationValue = State(initialValue: 4)
                _durationUnit = State(initialValue: .hour)
                _keepOriginalDate = State(initialValue: false)
            } else if b.shelfLifeValue != nil && b.shelfLifeUnit != nil {
                _mode = State(initialValue: .duration)
                _durationValue = State(initialValue: b.shelfLifeValue ?? 4)
                _durationUnit = State(initialValue: ShelfLifeUnit(rawValue: b.shelfLifeUnit ?? "hour") ?? .hour)
                _keepOriginalDate = State(initialValue: false)
            } else {
                _mode = State(initialValue: .duration)
                _durationValue = State(initialValue: 4)
                _durationUnit = State(initialValue: .hour)
                _keepOriginalDate = State(initialValue: true)
            }
        } else {
            _name = State(initialValue: "")
            _storage = State(initialValue: "冷藏")
            _mode = State(initialValue: .duration)
            _durationValue = State(initialValue: 4)
            _durationUnit = State(initialValue: .hour)
            _note = State(initialValue: "")
            _keepOriginalDate = State(initialValue: false)
            _originalExpiryDate = State(initialValue: "")
        }
    }

    private var preview: (expiryDate: String, display: String, mode: String, value: Int?, unit: String?) {
        if keepOriginalDate, let b = existing {
            return (
                originalExpiryDate,
                originalExpiryDate,
                b.expiryMode ?? ExpiryMode.duration.rawValue,
                b.shelfLifeValue,
                b.shelfLifeUnit
            )
        }
        return DateHelper.computeExpiry(mode: mode, value: durationValue, unit: durationUnit)
    }

    var body: some View {
        GlassEditorSheet(
            title: existing == nil ? "记录效期批次" : "编辑效期批次",
            saveLabel: existing == nil ? "保存" : "保存修改",
            saveDisabled: name.trimmingCharacters(in: .whitespaces).isEmpty,
            isDirty: isDirty,
            deleteTitle: existing != nil ? "删除该批次" : nil,
            deleteConfirmTitle: "确认删除该效期批次？",
            onSave: { submit(shouldPrint: false) },
            onDelete: existing.map { b in { onDelete(b.id) } }
        ) {
                Section("物品/批次名称") {
                    TextField("例如：已开封椰乳（2号），输入单字可联想备料", text: $name)
                        .onChange(of: name) { _, newValue in
                            if !lastPickedSopTitle.isEmpty && newValue.trimmingCharacters(in: .whitespacesAndNewlines) != lastPickedSopTitle {
                                lastPickedSopTitle = ""
                            }
                        }

                    ForEach(sopSuggestions) { doc in
                        suggestionRow(doc)
                    }
                }
                .glassSheetRowBackground()

                Section("到期时间") {
                    if existing != nil && !originalExpiryDate.isEmpty {
                        Toggle("保留原到期时间（\(originalExpiryDate)）", isOn: $keepOriginalDate)
                    }

                    if !keepOriginalDate {
                        Picker("计算方式", selection: $mode) {
                            Text("保质时长").tag(ExpiryMode.duration)
                            Text("当天打烊").tag(ExpiryMode.closing)
                        }
                        .pickerStyle(.segmented)

                        if mode == .duration {
                            Stepper(value: $durationValue, in: 1...999) {
                                HStack {
                                    Text("时长数值")
                                    Spacer()
                                    Text("\(durationValue)")
                                        .fontWeight(.semibold)
                                }
                            }

                            Picker("单位", selection: $durationUnit) {
                                ForEach(ShelfLifeUnit.allCases) { u in
                                    Text(u.label).tag(u)
                                }
                            }
                            .pickerStyle(.segmented)
                        }
                    }

                    HStack {
                        Text("预计到期")
                            .foregroundStyle(.secondary)
                        Spacer()
                        Text(preview.display)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(AppTheme.brand(for: scheme))
                    }
                }

                .glassSheetRowBackground()

                Section("保存方式与备注") {
                    Picker("保存方式", selection: $storage) {
                        ForEach(availableStorageOptions, id: \.self) { opt in
                            Text(opt).tag(opt)
                        }
                    }
                    .id(availableStorageOptions.count)
                    TextField("备注（例如：晚班记得检查）", text: $note)
                }
                .glassSheetRowBackground()

                Section {
                    Button {
                        submit(shouldPrint: true)
                    } label: {
                        Label("保存并打印标签", systemImage: "printer")
                            .frame(maxWidth: .infinity)
                    }
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                }

                .glassSheetRowBackground()
        }
    }

    private func suggestionRow(_ doc: SopDoc) -> some View {
        let meta = [doc.storage, doc.shelfLife]
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
            .joined(separator: " · ")

        return Button {
            applySopDoc(doc)
        } label: {
            HStack(spacing: 8) {
                Image(systemName: "link")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(AppTheme.brand(for: scheme))
                Text(doc.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                Spacer(minLength: 6)
                if !meta.isEmpty {
                    Text(meta)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func applySopDoc(_ doc: SopDoc) {
        lastPickedSopTitle = doc.title.trimmingCharacters(in: .whitespacesAndNewlines)
        name = lastPickedSopTitle

        var filled: [String] = []
        let mappedStorage = normalizeStorage(doc.storage)
        if !mappedStorage.isEmpty {
            if !ShopState.storageOptions.contains(mappedStorage) {
                customStorageOption = mappedStorage
            }
            storage = mappedStorage
            filled.append("保存方式")
        }

        if let parsed = parseShelfLife(doc.shelfLife) {
            keepOriginalDate = false
            mode = parsed.mode
            if let v = parsed.value, let u = parsed.unit {
                durationValue = v
                durationUnit = u
            }
            filled.append("保质时长")
        }

        if !filled.isEmpty {
            store.showToast("已从备料带入\(filled.joined(separator: "与"))")
        } else {
            store.showToast("已关联「\(lastPickedSopTitle)」，该备料暂未填写可识别的保存方式或保质时长")
        }
    }

    private func normalizeStorage(_ raw: String) -> String {
        raw.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func parseChineseNumber(_ raw: String) -> Int? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty else { return nil }
        let map: [Character: Int] = ["零": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9]
        if s == "十" { return 10 }
        if s.contains("十") {
            let parts = s.split(separator: "十", omittingEmptySubsequences: false)
            guard parts.count == 2 else { return nil }
            let tens = parts[0].isEmpty ? 1 : (parts[0].count == 1 ? map[parts[0].first!] : nil)
            let ones = parts[1].isEmpty ? 0 : (parts[1].count == 1 ? map[parts[1].first!] : nil)
            guard let t = tens, let o = ones else { return nil }
            return t * 10 + o
        }
        if s.count == 1, let ch = s.first {
            return map[ch]
        }
        return nil
    }

    private func parseShelfLife(_ raw: String) -> (mode: ExpiryMode, value: Int?, unit: ShelfLifeUnit?)? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty else { return nil }
        let closingKeywords = ["当天打烊", "今晚打烊", "当日打烊", "打烊", "闭店", "营业结束", "不过夜", "当日", "当天", "当晚", "今晚"]
        if closingKeywords.contains(where: { s.contains($0) }) {
            return (.closing, nil, nil)
        }
        if s.range(of: #"半\s*小时"#, options: .regularExpression) != nil {
            return (.duration, 30, .minute)
        }
        if s.range(of: #"半\s*天"#, options: .regularExpression) != nil {
            return (.duration, 12, .hour)
        }
        if let rx = try? NSRegularExpression(pattern: #"(\d+(?:\.\d+)?)\s*个?\s*(分钟|分|小时|hrs?|h|H|天|日)"#),
           let m = rx.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)),
           let r1 = Range(m.range(at: 1), in: s),
           let r2 = Range(m.range(at: 2), in: s),
           let num = Double(s[r1]), num > 0 {
            let rawUnit = String(s[r2])
            if rawUnit.hasPrefix("分") {
                return (.duration, max(1, Int(num.rounded())), .minute)
            }
            if rawUnit == "天" || rawUnit == "日" {
                if num.rounded() != num {
                    return (.duration, max(1, Int((num * 24).rounded())), .hour)
                }
                return (.duration, max(1, Int(num)), .day)
            }
            if num.rounded() != num {
                return (.duration, max(1, Int((num * 60).rounded())), .minute)
            }
            return (.duration, max(1, Int(num)), .hour)
        }
        if let crx = try? NSRegularExpression(pattern: #"([一二两三四五六七八九十]{1,3})\s*个?\s*(分钟|分|小时|天|日)"#),
           let m = crx.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)),
           let r1 = Range(m.range(at: 1), in: s),
           let r2 = Range(m.range(at: 2), in: s),
           let num = parseChineseNumber(String(s[r1])), num > 0 {
            let rawUnit = String(s[r2])
            if rawUnit.hasPrefix("分") {
                return (.duration, num, .minute)
            }
            if rawUnit == "天" || rawUnit == "日" {
                return (.duration, num, .day)
            }
            return (.duration, num, .hour)
        }
        return nil
    }

    private func submit(shouldPrint: Bool) {
        let p = preview
        let batch = ExpiryBatch(
            id: existing?.id ?? "b_\(UUID().uuidString.prefix(8))",
            name: name.trimmingCharacters(in: .whitespaces),
            storage: storage,
            expiryDate: p.expiryDate,
            expiryMode: p.mode,
            shelfLifeValue: p.value,
            shelfLifeUnit: p.unit,
            note: note.trimmingCharacters(in: .whitespaces)
        )
        onSave(batch, shouldPrint)
        dismiss()
    }
}
