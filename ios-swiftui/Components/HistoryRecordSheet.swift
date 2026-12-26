import SwiftUI

/// 通用历史记录弹窗外壳（配方版本 / 备料版本 / 盘点记录共用）
/// 遵循 Apple HIG：NavigationStack + insetGrouped List + ContentUnavailableView 空状态 + 原生确认/滑动操作
struct HistoryRecordSheet<Item: Identifiable, Header: View, RowSummary: View, Detail: View>: View {
    @Environment(\.dismiss) private var dismiss

    let title: String
    let sectionTitle: String
    let items: [Item]
    let emptyTitle: String
    let emptySystemImage: String
    let emptyDescription: String
    var onSwipeDelete: ((Item) -> Void)? = nil
    @ViewBuilder var header: () -> Header
    @ViewBuilder var rowSummary: (Item) -> RowSummary
    @ViewBuilder var detail: (Item) -> Detail

    @State private var expandedId: Item.ID?

    var body: some View {
        NavigationStack {
            List {
                header()

                Section(sectionTitle) {
                    if items.isEmpty {
                        ContentUnavailableView(
                            emptyTitle,
                            systemImage: emptySystemImage,
                            description: Text(emptyDescription)
                        )
                        .listRowBackground(Color.clear)
                    } else {
                        ForEach(items) { item in
                            let isExpanded = expandedId == item.id
                            VStack(alignment: .leading, spacing: 8) {
                                Button {
                                    withAnimation(.spring(response: 0.25, dampingFraction: 0.85)) {
                                        expandedId = isExpanded ? nil : item.id
                                    }
                                } label: {
                                    HStack(alignment: .top, spacing: 8) {
                                        rowSummary(item)
                                            .frame(maxWidth: .infinity, alignment: .leading)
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
                                    detail(item)
                                }
                            }
                            .padding(.vertical, 4)
                            .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                                if let onSwipeDelete {
                                    Button(role: .destructive) {
                                        onSwipeDelete(item)
                                    } label: {
                                        Label("删除", systemImage: "trash")
                                    }
                                }
                            }
                        }
                        .glassSheetRowBackground()
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("完成") { dismiss() }
                        .fontWeight(.semibold)
                }
            }
        }
    }
}

extension HistoryRecordSheet where Header == EmptyView {
    init(
        title: String,
        sectionTitle: String,
        items: [Item],
        emptyTitle: String,
        emptySystemImage: String,
        emptyDescription: String,
        onSwipeDelete: ((Item) -> Void)? = nil,
        @ViewBuilder rowSummary: @escaping (Item) -> RowSummary,
        @ViewBuilder detail: @escaping (Item) -> Detail
    ) {
        self.title = title
        self.sectionTitle = sectionTitle
        self.items = items
        self.emptyTitle = emptyTitle
        self.emptySystemImage = emptySystemImage
        self.emptyDescription = emptyDescription
        self.onSwipeDelete = onSwipeDelete
        self.header = { EmptyView() }
        self.rowSummary = rowSummary
        self.detail = detail
    }
}
