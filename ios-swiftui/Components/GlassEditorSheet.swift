import SwiftUI

/// 统一毛玻璃编辑弹窗外壳：透明 Form + 取消/保存工具栏 + 未保存防误关 + 可选删除二次确认
struct GlassEditorSheet<Content: View>: View {
    @Environment(\.dismiss) private var dismiss

    let title: String
    let saveLabel: String
    let saveDisabled: Bool
    let isDirty: Bool
    var deleteTitle: String? = nil
    var deleteConfirmTitle: String? = nil
    var deleteMessage: String? = nil
    var onSave: () -> Void
    var onDelete: (() -> Void)? = nil
    var dismissKeyboardAction: (() -> Void)? = nil
    @ViewBuilder var content: () -> Content

    @State private var showDeleteConfirm = false

    var body: some View {
        NavigationStack {
            Form {
                content()

                if let deleteTitle, onDelete != nil {
                    Section {
                        Button(deleteTitle, role: .destructive) {
                            showDeleteConfirm = true
                        }
                    }
                    .glassSheetRowBackground()
                }
            }
            .scrollContentBackground(.hidden)
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("取消") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(saveLabel) {
                        onSave()
                    }
                    .fontWeight(.semibold)
                    .disabled(saveDisabled)
                }
                if let dismissKeyboardAction {
                    ToolbarItemGroup(placement: .keyboard) {
                        Spacer()
                        Button("完成") {
                            dismissKeyboardAction()
                        }
                        .fontWeight(.semibold)
                    }
                }
            }
            .confirmationDialog(
                deleteConfirmTitle ?? "确认删除？",
                isPresented: $showDeleteConfirm,
                titleVisibility: .visible
            ) {
                Button(deleteTitle ?? "删除", role: .destructive) {
                    onDelete?()
                    dismiss()
                }
                Button("取消", role: .cancel) {}
            } message: {
                if let deleteMessage, !deleteMessage.isEmpty {
                    Text(deleteMessage)
                }
            }
        }
        .interactiveDismissDisabled(isDirty)
    }
}
