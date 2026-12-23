import SwiftUI

/// iOS SwiftUI 原生入口框架（对应网页端 4 个标签页：配方 / 仓库 / 效期 / 我的）
/// 液态玻璃质感使用 SwiftUI 原生 Material（.ultraThinMaterial / .regularMaterial）实现
struct ContentView: View {
    @State private var selectedTab: Tab = .recipes

    enum Tab: Hashable {
        case recipes, inventory, expiry, profile
    }

    var body: some View {
        ZStack {
            // 柔光环境渐变背景（对应 css/styles.css .ambient-bg）
            LinearGradient(
                colors: [
                    Color(red: 0.98, green: 0.96, blue: 0.94),
                    Color(red: 0.95, green: 0.91, blue: 0.87),
                    Color(red: 0.92, green: 0.89, blue: 0.93)
                ],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
            .ignoresSafeArea()

            TabView(selection: $selectedTab) {
                NavigationStack {
                    placeholderList(title: "配方", subtitle: "接入 ShopState.recipes 后显示奶茶配方卡片")
                }
                .tabItem { Label("配方", systemImage: "book.closed") }
                .tag(Tab.recipes)

                NavigationStack {
                    placeholderList(title: "仓库", subtitle: "接入 ShopState.inventory 后支持增减与补货清单")
                }
                .tabItem { Label("仓库", systemImage: "shippingbox") }
                .tag(Tab.inventory)

                NavigationStack {
                    placeholderList(title: "效期", subtitle: "接入 ShopState.batches 后按到期天数排序提醒")
                }
                .tabItem { Label("效期", systemImage: "calendar.badge.clock") }
                .tag(Tab.expiry)

                NavigationStack {
                    placeholderList(title: "我的", subtitle: "登录信息、临期阈值设置与 JSON 备份恢复")
                }
                .tabItem { Label("我的", systemImage: "person.crop.circle") }
                .tag(Tab.profile)
            }
            .tint(Color(red: 0.78, green: 0.43, blue: 0.18))
        }
    }

    @ViewBuilder
    private func placeholderList(title: String, subtitle: String) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(subtitle)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .padding()
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: 22, style: .continuous)
                            .strokeBorder(.white.opacity(0.7), lineWidth: 1)
                    )
            }
            .padding()
        }
        .navigationTitle(title)
        .background(Color.clear)
    }
}

#Preview {
    ContentView()
}
