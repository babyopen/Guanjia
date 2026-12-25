import SwiftUI

/// 通用横滑筛选胶囊栏（配方 / 仓库 / 备料共用）
struct FilterBarView: View {
    let options: [String]
    @Binding var selection: String
    var verticalPadding: CGFloat = 2

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(options, id: \.self) { option in
                    Button {
                        selection = option
                    } label: {
                        Text(option)
                            .font(.caption.weight(.semibold))
                            .padding(.horizontal, 14)
                            .padding(.vertical, 7)
                            .filterChip(selected: selection == option)
                            .contentShape(Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.vertical, verticalPadding)
        }
    }
}
