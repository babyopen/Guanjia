import SwiftUI

enum MainTab: Int, CaseIterable, Identifiable {
    case recipes = 0
    case inventory = 1
    case expiry = 2
    case profile = 3

    var id: Int { rawValue }

    var title: String {
        switch self {
        case .recipes: return "配方"
        case .inventory: return "仓库"
        case .expiry: return "效期"
        case .profile: return "我的"
        }
    }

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
    @State private var dragX: CGFloat? = nil
    @State private var showAI = false
    @State private var showPrep = false

    var body: some View {
        ZStack(alignment: .bottom) {
            AmbientBackgroundView()

            // 保活 4 个页面，切换瞬间完成且保留各自滚动位置与筛选状态
            ZStack {
                RecipesView(showPrep: $showPrep)
                    .opacity(selectedTab == .recipes ? 1 : 0)
                    .allowsHitTesting(selectedTab == .recipes)
                    .accessibilityHidden(selectedTab != .recipes)

                InventoryView()
                    .opacity(selectedTab == .inventory ? 1 : 0)
                    .allowsHitTesting(selectedTab == .inventory)
                    .accessibilityHidden(selectedTab != .inventory)

                ExpiryView()
                    .opacity(selectedTab == .expiry ? 1 : 0)
                    .allowsHitTesting(selectedTab == .expiry)
                    .accessibilityHidden(selectedTab != .expiry)

                ProfileView(showPrep: $showPrep, showAI: $showAI)
                    .opacity(selectedTab == .profile ? 1 : 0)
                    .allowsHitTesting(selectedTab == .profile)
                    .accessibilityHidden(selectedTab != .profile)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)

            // 悬浮 Liquid Glass 可点击 + 左右滑动底部导航栏 + 右侧 AI 按钮
            HStack(spacing: 12) {
                SlidingGlassTabBar(
                    selectedTab: $selectedTab,
                    dragX: $dragX,
                    badgeForTab: badgeCount(for:)
                )

                Button {
                    showAI = true
                } label: {
                    Image(systemName: "sparkles")
                        .font(.system(size: 19, weight: .semibold))
                        .foregroundStyle(.white)
                        .frame(width: 56, height: 56)
                        .background(
                            scheme == .dark ? Color.white.opacity(0.20) : Color(red: 0.12, green: 0.10, blue: 0.09),
                            in: Circle()
                        )
                        .contentShape(Circle())
                }
                .buttonStyle(.plain)
                .glassControl(in: Circle(), interactive: false)
                .accessibilityLabel("AI 门店助手")
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 10)
            .ignoresSafeArea(.keyboard, edges: .bottom)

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
                        .shadow(color: .black.opacity(0.2), radius: 10, y: 4)
                        .padding(.top, 12)
                    Spacer()
                }
                .allowsHitTesting(false)
                .transition(.move(edge: .top).combined(with: .opacity))
                .animation(.spring(response: 0.35, dampingFraction: 0.8), value: store.toast)
                .zIndex(99)
            }
        }
        .ignoresSafeArea(.keyboard, edges: .bottom)
        .sheet(isPresented: $showAI) {
            AIAssistantView()
                .presentationCornerRadius(32)
        }
        .sheet(isPresented: $showPrep) {
            PrepView()
                .presentationCornerRadius(32)
        }
    }

    private func badgeCount(for tab: MainTab) -> Int {
        switch tab {
        case .inventory: return store.lowStockCount
        case .expiry: return store.expiryAlertCount
        default: return 0
        }
    }
}

// MARK: - 支持全槽位点击与按住左右滑动的 Liquid Glass 导航栏

private struct SlidingGlassTabBar: View {
    @Environment(\.colorScheme) private var scheme
    @Binding var selectedTab: MainTab
    @Binding var dragX: CGFloat?
    let badgeForTab: (MainTab) -> Int

    private let tabs = MainTab.allCases
    private let barPadding: CGFloat = 5
    private let barHeight: CGFloat = 56

    var body: some View {
        GeometryReader { geo in
            let innerWidth = max(1, geo.size.width - barPadding * 2)
            let slotWidth = innerWidth / CGFloat(tabs.count)
            let activeOffset = indicatorOffset(slotWidth: slotWidth, innerWidth: innerWidth)

            ZStack(alignment: .leading) {
                // 滑动选中胶囊（跟随手指实时移动）
                Capsule()
                    .fill(
                        scheme == .dark
                            ? Color.white.opacity(0.18)
                            : Color.white.opacity(0.92)
                    )
                    .shadow(color: .black.opacity(scheme == .dark ? 0.25 : 0.08), radius: 6, x: 0, y: 2)
                    .frame(width: slotWidth, height: barHeight - barPadding * 2)
                    .offset(x: barPadding + activeOffset)
                    .animation(dragX == nil ? .spring(response: 0.28, dampingFraction: 0.80) : nil, value: selectedTab)

                // 4 个等宽标签项（全槽位命中测试）
                HStack(spacing: 0) {
                    ForEach(tabs) { tab in
                        let isSelected = tab == selectedTab
                        let badge = badgeForTab(tab)

                        ZStack(alignment: .topTrailing) {
                            VStack(spacing: 2) {
                                Image(systemName: tab.systemImage)
                                    .font(.system(size: 16, weight: isSelected ? .semibold : .regular))
                                Text(tab.title)
                                    .font(.system(size: 11, weight: isSelected ? .semibold : .medium))
                            }
                            .foregroundStyle(isSelected ? AppTheme.brand(for: scheme) : .primary.opacity(0.76))
                            .frame(maxWidth: .infinity, maxHeight: .infinity)

                            if badge > 0 {
                                Text(badge > 99 ? "99+" : "\(badge)")
                                    .font(.system(size: 10, weight: .bold))
                                    .foregroundStyle(.white)
                                    .padding(.horizontal, 5)
                                    .frame(minWidth: 16, minHeight: 16)
                                    .background(
                                        tab == .expiry
                                            ? AppTheme.statusWarning(for: scheme)
                                            : AppTheme.statusDanger(for: scheme),
                                        in: Capsule()
                                    )
                                    .offset(x: -10, y: 4)
                                    .allowsHitTesting(false)
                            }
                        }
                        .frame(width: slotWidth, height: barHeight)
                    }
                }
                .padding(.horizontal, barPadding)
            }
            .frame(width: geo.size.width, height: barHeight)
            .contentShape(Capsule())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { value in
                        let localX = min(max(0, value.location.x - barPadding), innerWidth - 1)
                        dragX = localX
                        let idx = min(tabs.count - 1, max(0, Int(localX / slotWidth)))
                        if let target = MainTab(rawValue: idx), target != selectedTab {
                            selectedTab = target
                        }
                    }
                    .onEnded { value in
                        let localX = min(max(0, value.location.x - barPadding), innerWidth - 1)
                        let idx = min(tabs.count - 1, max(0, Int(localX / slotWidth)))
                        if let target = MainTab(rawValue: idx) {
                            selectedTab = target
                        }
                        withAnimation(.spring(response: 0.28, dampingFraction: 0.80)) {
                            dragX = nil
                        }
                    }
            )
            .sensoryFeedback(.selection, trigger: selectedTab)
        }
        .frame(height: barHeight)
        .glassControl(in: Capsule(), interactive: false)
    }

    private func indicatorOffset(slotWidth: CGFloat, innerWidth: CGFloat) -> CGFloat {
        if let dragX {
            let clamped = min(max(0, dragX - slotWidth / 2), innerWidth - slotWidth)
            return clamped
        }
        return CGFloat(selectedTab.rawValue) * slotWidth
    }
}
