import SwiftUI

/// 通用规格 / 杯型 / 份量胶囊切换条（配方、备料列表与编辑表单共用）
struct PillSelectorView: View {
    @Environment(\.colorScheme) private var scheme

    let label: String?
    let options: [String]
    @Binding var selection: String
    var compact: Bool = true
    var scrollable: Bool = false

    init(
        label: String? = nil,
        options: [String],
        selection: Binding<String>,
        compact: Bool = true,
        scrollable: Bool = false
    ) {
        self.label = label
        self.options = options
        self._selection = selection
        self.compact = compact
        self.scrollable = scrollable
    }

    var body: some View {
        if scrollable {
            ScrollView(.horizontal, showsIndicators: false) {
                contentRow
            }
        } else {
            contentRow
        }
    }

    private var contentRow: some View {
        HStack(spacing: compact ? 6 : 8) {
            if let label, !label.isEmpty {
                Text(label)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            ForEach(options, id: \.self) { option in
                let isSelected = option == selection
                Button {
                    selection = option
                } label: {
                    Text(option.isEmpty ? "未命名" : option)
                        .font((compact ? Font.caption : Font.subheadline).weight(.semibold))
                        .foregroundStyle(isSelected ? AppTheme.onBrand(for: scheme) : .primary)
                        .padding(.horizontal, compact ? 10 : 14)
                        .padding(.vertical, compact ? 4 : 7)
                        .background(
                            isSelected ? AppTheme.brand(for: scheme) : Color(.tertiarySystemFill),
                            in: Capsule()
                        )
                        .contentShape(Capsule())
                }
                .buttonStyle(.plain)
            }
        }
    }
}
