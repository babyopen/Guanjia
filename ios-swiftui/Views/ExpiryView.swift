import SwiftUI

struct ExpiryView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme

    @State private var searchText = ""
    @State private var selectedFilter = "全部"
    @State private var editingBatch: ExpiryBatch?
    @State private var showEditor = false

    private let filters = ["全部", "已过期", "临期", "正常"]

    private var warnMinutes: Int {
        store.state.settings.expiryWarningMinutes
    }

    private var enrichedBatches: [(ExpiryBatch, ExpiryInfo)] {
        store.state.batches
            .map { ($0, DateHelper.expiryInfo(for: $0, warnMinutes: warnMinutes)) }
            .filter { pair in
                let (b, info) = pair
                if selectedFilter == "已过期" && info.status != .expired { return false }
                if selectedFilter == "临期" && info.status != .soon { return false }
                if selectedFilter == "正常" && info.status != .ok { return false }
                let q = searchText.trimmingCharacters(in: .whitespaces).lowercased()
                if q.isEmpty { return true }
                return b.name.lowercased().contains(q)
                    || b.storage.lowercased().contains(q)
                    || b.note.lowercased().contains(q)
            }
            .sorted { a, b in
                (a.1.msLeft ?? .greatestFiniteMagnitude) < (b.1.msLeft ?? .greatestFiniteMagnitude)
            }
    }

    private var okCount: Int {
        store.state.batches.filter { DateHelper.expiryInfo(for: $0, warnMinutes: warnMinutes).status == .ok }.count
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                // 内联搜索 + 记效期按钮
                HStack(spacing: 8) {
                    HStack(spacing: 8) {
                        Image(systemName: "magnifyingglass")
                            .foregroundStyle(.secondary)
                        TextField("搜索批次名、保存方式或备注...", text: $searchText)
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
                        editingBatch = nil
                        showEditor = true
                    } label: {
                        Image(systemName: "plus")
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(.white)
                            .frame(width: 40, height: 40)
                            .background(AppTheme.brand(for: scheme), in: Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("记效期")
                }

                // 状态筛选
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

                // 统计栏
                HStack(spacing: 10) {
                    summaryCard("已过期", count: store.expiredCount, color: AppTheme.statusDanger(for: scheme))
                    summaryCard("临期 ≤\(DateHelper.formatWarnThreshold(warnMinutes))", count: store.soonCount, color: AppTheme.statusWarning(for: scheme))
                    summaryCard("正常", count: okCount, color: AppTheme.statusSuccess(for: scheme))
                }

                // 批次卡片
                if enrichedBatches.isEmpty {
                    VStack(spacing: 8) {
                        Image(systemName: "checkmark.seal")
                            .font(.largeTitle)
                            .foregroundStyle(.secondary)
                        Text("暂无匹配的效期记录")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 48)
                    .contentCard(cornerRadius: 22)
                } else {
                    LazyVStack(spacing: 12) {
                        ForEach(enrichedBatches, id: \.0.id) { batch, info in
                            batchCard(batch, info: info)
                        }
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 10)
            .padding(.bottom, 96)
        }
        .sheet(isPresented: $showEditor) {
            ExpiryEditorSheet(
                existing: editingBatch,
                onSave: { saved, shouldPrint in
                    store.upsertBatch(saved)
                    if shouldPrint {
                        Task { await store.printBatchLabel(saved) }
                    }
                },
                onDelete: { id in
                    store.deleteBatch(id)
                }
            )
            .presentationCornerRadius(32)
        }
    }

    private func summaryCard(_ title: String, count: Int, color: Color) -> some View {
        VStack(spacing: 4) {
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
        .padding(.vertical, 12)
        .padding(.horizontal, 6)
        .contentCard(cornerRadius: 18)
    }

    private func batchCard(_ batch: ExpiryBatch, info: ExpiryInfo) -> some View {
        let color: Color = {
            switch info.status {
            case .expired: return AppTheme.statusDanger(for: scheme)
            case .soon: return AppTheme.statusWarning(for: scheme)
            case .ok: return AppTheme.statusSuccess(for: scheme)
            case .invalid: return .secondary
            }
        }()

        return VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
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

            Divider().opacity(0.35)

            HStack(spacing: 8) {
                Spacer()
                Button {
                    Task { await store.printBatchLabel(batch) }
                } label: {
                    Label("打印", systemImage: "printer")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(AppTheme.brand(for: scheme))
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(AppTheme.brand(for: scheme).opacity(0.12), in: Capsule())
                }
                .buttonStyle(.plain)

                Button {
                    editingBatch = batch
                    showEditor = true
                } label: {
                    Label("编辑", systemImage: "pencil")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.primary)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(Color.primary.opacity(0.08), in: Capsule())
                }
                .buttonStyle(.plain)

                Button {
                    store.deleteBatch(batch.id)
                } label: {
                    Label("已消耗/废弃", systemImage: "checkmark")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.primary)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(Color.primary.opacity(0.08), in: Capsule())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(16)
        .contentCard(cornerRadius: 22)
    }
}

struct ExpiryEditorSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let existing: ExpiryBatch?
    let onSave: (ExpiryBatch, Bool) -> Void
    let onDelete: (String) -> Void

    @State private var name = ""
    @State private var storage = "冷藏"
    @State private var mode: ExpiryMode = .duration
    @State private var durationValue = 4
    @State private var durationUnit: ShelfLifeUnit = .hour
    @State private var note = ""
    @State private var keepOriginalDate = false
    @State private var originalExpiryDate = ""
    @State private var showDeleteConfirm = false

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
        NavigationStack {
            Form {
                Section("物品/批次名称") {
                    TextField("例如：已开封椰乳（2号）", text: $name)
                }

                Section("到期时间") {
                    if existing != nil && !originalExpiryDate.isEmpty {
                        Toggle("保留原到期时间（\(originalExpiryDate)）", isOn: $keepOriginalDate)
                            .tint(AppTheme.brand(for: scheme))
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

                Section("保存方式与备注") {
                    Picker("保存方式", selection: $storage) {
                        ForEach(ShopState.storageOptions, id: \.self) { opt in
                            Text(opt).tag(opt)
                        }
                    }
                    TextField("备注（例如：晚班记得检查）", text: $note)
                }

                Section {
                    HStack(spacing: 12) {
                        Button {
                            submit(shouldPrint: false)
                        } label: {
                            Text(existing == nil ? "保存记录" : "保存修改")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(.white)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 12)
                                .background(AppTheme.brand(for: scheme), in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)

                        Button {
                            submit(shouldPrint: true)
                        } label: {
                            Label("打印", systemImage: "printer")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(AppTheme.brand(for: scheme))
                                .padding(.horizontal, 18)
                                .padding(.vertical, 12)
                                .background(AppTheme.brand(for: scheme).opacity(0.14), in: Capsule())
                        }
                        .buttonStyle(.plain)
                        .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())
                }

                if existing != nil {
                    Section {
                        Button("删除该批次", role: .destructive) {
                            showDeleteConfirm = true
                        }
                    }
                }
            }
            .navigationTitle(existing == nil ? "记录效期批次" : "编辑效期批次")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
            }
            .alert("确认删除该效期批次？", isPresented: $showDeleteConfirm) {
                Button("取消", role: .cancel) {}
                Button("删除", role: .destructive) {
                    if let existing { onDelete(existing.id) }
                    dismiss()
                }
            }
            .onAppear {
                if let b = existing {
                    name = b.name
                    storage = b.storage
                    note = b.note
                    originalExpiryDate = b.expiryDate
                    if b.expiryMode == ExpiryMode.closing.rawValue {
                        mode = .closing
                        keepOriginalDate = false
                    } else if b.shelfLifeValue != nil && b.shelfLifeUnit != nil {
                        mode = .duration
                        durationValue = b.shelfLifeValue ?? 4
                        durationUnit = ShelfLifeUnit(rawValue: b.shelfLifeUnit ?? "hour") ?? .hour
                        keepOriginalDate = false
                    } else {
                        // 旧批次或示范批次无时长字段：默认保留原到期日，避免误改
                        mode = .duration
                        keepOriginalDate = true
                    }
                }
            }
        }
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
