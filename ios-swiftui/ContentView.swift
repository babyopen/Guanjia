import SwiftUI

enum MainTab: String, CaseIterable, Identifiable {
    case recipes = "配方"
    case inventory = "仓库"
    case expiry = "效期"
    case profile = "我的"

    var id: String { rawValue }

    var systemImage: String {
        switch self {
        case .recipes: return "book.closed"
        case .inventory: return "shippingbox"
        case .expiry: return "calendar.badge.clock"
        case .profile: return "person"
        }
    }
}

struct ContentView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme
    @State private var selectedTab: MainTab = .recipes
    @State private var showAI = false
    @State private var showPrep = false

    var body: some View {
        ZStack(alignment: .bottom) {
            AmbientBackgroundView()

            Group {
                switch selectedTab {
                case .recipes:
                    RecipesView(showPrep: $showPrep)
                case .inventory:
                    InventoryView()
                case .expiry:
                    ExpiryView()
                case .profile:
                    ProfileView(showPrep: $showPrep, showAI: $showAI)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)

            // 悬浮 Liquid Glass 底部 Tab + 右侧 AI 按钮
            HStack(spacing: 12) {
                HStack(spacing: 4) {
                    ForEach(MainTab.allCases) { tab in
                        tabButton(tab)
                    }
                }
                .padding(6)
                .glassControl(in: Capsule(), interactive: true)

                Button {
                    showAI = true
                } label: {
                    Image(systemName: "sparkles")
                        .font(.system(size: 19, weight: .semibold))
                        .foregroundStyle(.white)
                        .frame(width: 54, height: 54)
                        .background(
                            scheme == .dark ? Color.white.opacity(0.18) : Color(red: 0.12, green: 0.10, blue: 0.09),
                            in: Circle()
                        )
                }
                .buttonStyle(.plain)
                .glassControl(in: Circle(), interactive: true)
                .accessibilityLabel("AI 门店助手")
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 10)

            // Toast 通知
            if let toast = store.toast {
                VStack {
                    Text(toast.text)
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 18)
                        .padding(.vertical, 10)
                        .background(
                            toast.isError
                                ? AppTheme.statusDanger(for: scheme)
                                : Color.black.opacity(0.82),
                            in: Capsule()
                        )
                        .shadow(color: .black.opacity(0.2), radius: 12, y: 4)
                        .padding(.top, 12)
                    Spacer()
                }
                .transition(.move(edge: .top).combined(with: .opacity))
                .animation(.spring(response: 0.35, dampingFraction: 0.8), value: store.toast)
                .zIndex(99)
            }
        }
        .sheet(isPresented: $showAI) {
            AIAssistantView()
                .presentationCornerRadius(32)
        }
        .sheet(isPresented: $showPrep) {
            PrepView()
                .presentationCornerRadius(32)
        }
    }

    private func tabButton(_ tab: MainTab) -> some View {
        let isSelected = selectedTab == tab
        let badge = badgeCount(for: tab)
        return Button {
            withAnimation(.spring(response: 0.28, dampingFraction: 0.82)) {
                selectedTab = tab
            }
        } label: {
            ZStack(alignment: .topTrailing) {
                VStack(spacing: 3) {
                    Image(systemName: tab.systemImage)
                        .font(.system(size: 16, weight: isSelected ? .semibold : .regular))
                    Text(tab.rawValue)
                        .font(.system(size: 11, weight: isSelected ? .semibold : .medium))
                }
                .foregroundStyle(isSelected ? AppTheme.brand(for: scheme) : .primary.opacity(0.75))
                .frame(maxWidth: .infinity)
                .padding(.vertical, 8)
                .background(
                    isSelected
                        ? (scheme == .dark ? Color.white.opacity(0.14) : Color.white.opacity(0.85))
                        : Color.clear,
                    in: Capsule()
                )

                if badge > 0 {
                    Text(badge > 99 ? "99+" : "\(badge)")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 5)
                        .frame(minWidth: 17, minHeight: 17)
                        .background(
                            tab == .expiry
                                ? AppTheme.statusWarning(for: scheme)
                                : AppTheme.statusDanger(for: scheme),
                            in: Capsule()
                        )
                        .offset(x: -6, y: 1)
                }
            }
        }
        .buttonStyle(.plain)
    }

    private func badgeCount(for tab: MainTab) -> Int {
        switch tab {
        case .inventory: return store.lowStockCount
        case .expiry: return store.expiryAlertCount
        default: return 0
        }
    }
}
