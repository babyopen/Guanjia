import SwiftUI

/// 通用标签打印载荷，供效期批次与后续备料贴纸共用
struct LabelPrintPayload: Identifiable, Equatable {
    let id: String
    let title: String
    let storage: String
    let expiryText: String
    let openedText: String
    let footerText: String
    let defaultCopies: Int

    static func from(batch: ExpiryBatch, warnMinutes: Int, storeName: String, copies: Int) -> LabelPrintPayload {
        let info = DateHelper.expiryInfo(for: batch, warnMinutes: warnMinutes)
        let footer = batch.note.isEmpty ? storeName : "备注：\(String(batch.note.prefix(14)))"
        return LabelPrintPayload(
            id: batch.id,
            title: batch.name,
            storage: batch.storage,
            expiryText: info.labelExpiry,
            openedText: DateHelper.formatDateTime(Date()),
            footerText: footer,
            defaultCopies: max(1, copies)
        )
    }
}

/// 统一毛玻璃标签打印预览与确认弹窗
struct LabelPrintSheet: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var scheme

    let payload: LabelPrintPayload
    var onOpenPrinterSettings: (() -> Void)? = nil

    @State private var copies: Int
    @State private var isPrinting = false
    @State private var errorMessage: String?

    init(payload: LabelPrintPayload, onOpenPrinterSettings: (() -> Void)? = nil) {
        self.payload = payload
        self.onOpenPrinterSettings = onOpenPrinterSettings
        _copies = State(initialValue: max(1, min(20, payload.defaultCopies)))
    }

    private var printer: PrinterSettings {
        store.state.settings.printer
    }

    private var previewAspect: CGFloat {
        let w = max(20, CGFloat(printer.paperWidth))
        let h = max(15, CGFloat(printer.paperHeight))
        return max(1.1, min(2.4, w / h))
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("标签预览（\(printer.paperWidth)×\(printer.paperHeight)mm）") {
                    labelPreviewCard
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                }
                .glassSheetRowBackground()

                Section("打印设置") {
                    Stepper(value: $copies, in: 1...20) {
                        HStack {
                            Text("打印份数")
                            Spacer()
                            Text("\(copies) 份")
                                .fontWeight(.semibold)
                                .foregroundStyle(AppTheme.brand(for: scheme))
                        }
                    }

                    HStack {
                        Text("出纸方向")
                            .foregroundStyle(.secondary)
                        Spacer()
                        Text(printer.direction == 0 ? "反向（0）" : "正向（1）")
                    }

                    if !printer.isConfigured {
                        VStack(alignment: .leading, spacing: 8) {
                            Label("尚未配置飞鹅云打印机（USER / UKEY / SN）", systemImage: "exclamationmark.triangle.fill")
                                .font(.caption)
                                .foregroundStyle(AppTheme.statusWarning(for: scheme))
                            if let onOpenPrinterSettings {
                                Button("去配置打印机") {
                                    dismiss()
                                    onOpenPrinterSettings()
                                }
                                .font(.caption.weight(.semibold))
                            }
                        }
                        .padding(.top, 2)
                    }
                }
                .glassSheetRowBackground()

                if let errorMessage {
                    Section {
                        Label(errorMessage, systemImage: "xmark.circle.fill")
                            .font(.subheadline)
                            .foregroundStyle(AppTheme.statusDanger(for: scheme))
                    }
                    .glassSheetRowBackground()
                }

                Section {
                    Button {
                        submitPrint()
                    } label: {
                        HStack(spacing: 8) {
                            Spacer()
                            if isPrinting {
                                ProgressView()
                            } else {
                                Image(systemName: "printer.fill")
                            }
                            Text(isPrinting ? "正在发送打印…" : "确认打印（\(copies) 份）")
                                .fontWeight(.semibold)
                            Spacer()
                        }
                    }
                    .disabled(isPrinting || !printer.isConfigured)
                }
                .glassSheetRowBackground()
            }
            .scrollContentBackground(.hidden)
            .navigationTitle("打印标签")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
            }
        }
    }

    private var labelPreviewCard: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(payload.title)
                .font(.headline.weight(.bold))
                .foregroundStyle(.black)
                .lineLimit(1)
            Text("保存：\(payload.storage)")
                .font(.caption.weight(.medium))
                .foregroundStyle(.black.opacity(0.82))
            Text("到期：\(payload.expiryText)")
                .font(.caption.weight(.semibold))
                .foregroundStyle(.black.opacity(0.9))
            Text("开封：\(payload.openedText)")
                .font(.caption2)
                .foregroundStyle(.black.opacity(0.72))
            Spacer(minLength: 0)
            Text(payload.footerText)
                .font(.caption2)
                .foregroundStyle(.black.opacity(0.68))
                .lineLimit(1)
        }
        .padding(14)
        .frame(maxWidth: 260, alignment: .leading)
        .aspectRatio(previewAspect, contentMode: .fit)
        .background(Color.white, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 12, style: .continuous)
                .strokeBorder(Color.black.opacity(0.14), lineWidth: 1)
        )
        .shadow(color: .black.opacity(0.12), radius: 8, y: 3)
    }

    private func submitPrint() {
        errorMessage = nil
        isPrinting = true
        Task {
            let result = await store.printLabel(payload, copies: copies)
            await MainActor.run {
                isPrinting = false
                if result.ok {
                    dismiss()
                } else {
                    errorMessage = result.message
                }
            }
        }
    }
}
