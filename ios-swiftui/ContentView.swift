import SwiftUI

enum MainTab: Int, CaseIterable, Identifiable, Hashable {
    case recipes = 0
    case inventory = 1
    case expiry = 2
    case profile = 3
    case ai = 4

    static let mainTabs: [MainTab] = [.recipes, .inventory, .expiry, .profile]

    var id: Int { rawValue }

    var title: String {
        switch self {
        case .recipes: return "配方"
        case .inventory: return "仓库"
        case .expiry: return "效期"
        case .profile: return "我的"
        case .ai: return "AI 助手"
        }
    }

    var systemImage: String {
        switch self {
        case .recipes: return "book.closed"
        case .inventory: return "shippingbox"
        case .expiry: return "calendar.badge.clock"
        case .profile: return "person"
        case .ai: return "sparkles"
        }
    }
}

struct ContentView: View {
    @EnvironmentObject private var store: ShopStore
    @Environment(\.colorScheme) private var scheme
    @State private var selectedTab: MainTab = .recipes
    @State private var lastMainTab: MainTab = .recipes
    @State private var dragX: CGFloat? = nil
    @State private var showAI = false
    @State private var showPrep = false

    // 保留各页面搜索与筛选状态，配合单页渲染既流畅又不丢失浏览位置状态
    @State private var recipeSearch = ""
    @State private var recipeFilter = "全部"
    @State private var inventorySearch = ""
    @State private var inventoryFilter = "全部"
    @State private var expirySearch = ""
    @State private var expiryFilter = "全部"

    var body: some View {
        ZStack(alignment: .top) {
            mainTabContainer

            // Toast 通知（顶层悬浮，不拦截点击）
            if let toast = store.toast {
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
                    .allowsHitTesting(false)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .animation(.spring(response: 0.35, dampingFraction: 0.8), value: store.toast)
                    .zIndex(99)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background {
            // 将背景放在 .background 中，绝不参与前景布局计算，彻底杜绝顶栏被顶出安全区与底栏被截断
            AmbientBackgroundView()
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

    @ViewBuilder
    private var mainTabContainer: some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            nativeLiquidGlassTabView
        } else {
            legacyFloatingTabContainer
        }
        #else
        legacyFloatingTabContainer
        #endif
    }

    // MARK: - iOS 26+ 原生 TabView + 系统悬浮胶囊 + 滚动自动最小化 + 分离式 AI 圆形按钮

    #if compiler(>=6.2)
    @available(iOS 26.0, *)
    private var nativeLiquidGlassTabView: some View {
        TabView(selection: $selectedTab) {
            Tab(MainTab.recipes.title, systemImage: MainTab.recipes.systemImage, value: MainTab.recipes) {
                RecipesView(showPrep: $showPrep, searchText: $recipeSearch, selectedFilter: $recipeFilter)
                    .background { AmbientBackgroundView() }
            }

            Tab(MainTab.inventory.title, systemImage: MainTab.inventory.systemImage, value: MainTab.inventory) {
                InventoryView(searchText: $inventorySearch, selectedFilter: $inventoryFilter)
                    .background { AmbientBackgroundView() }
            }
            .badge(store.lowStockCount)

            Tab(MainTab.expiry.title, systemImage: MainTab.expiry.systemImage, value: MainTab.expiry) {
                ExpiryView(searchText: $expirySearch, selectedFilter: $expiryFilter)
                    .background { AmbientBackgroundView() }
            }
            .badge(store.expiryAlertCount)

            Tab(MainTab.profile.title, systemImage: MainTab.profile.systemImage, value: MainTab.profile) {
                ProfileView(showPrep: $showPrep, showAI: $showAI)
                    .background { AmbientBackgroundView() }
            }

            // 利用原生 role: .search 在悬浮胶囊右侧生成系统级分离圆形 Liquid Glass 按钮
            Tab(value: MainTab.ai, role: .search) {
                Color.clear
                    .background { AmbientBackgroundView() }
            } label: {
                Label(MainTab.ai.title, systemImage: MainTab.ai.systemImage)
            }
        }
        .tint(AppTheme.brand(for: scheme))
        .tabBarMinimizeBehavior(.onScrollDown)
        .onChange(of: selectedTab) { _, next in
            if next == .ai {
                selectedTab = lastMainTab
                showAI = true
            } else {
                lastMainTab = next
            }
        }
    }
    #endif

    // MARK: - iOS 17–25 及旧版 SDK 平滑回退：自定义悬浮胶囊导航栏

    private var legacyFloatingTabContainer: some View {
        ZStack(alignment: .bottom) {
            Group {
                switch selectedTab {
                case .recipes:
                    RecipesView(showPrep: $showPrep, searchText: $recipeSearch, selectedFilter: $recipeFilter)
                case .inventory:
                    InventoryView(searchText: $inventorySearch, selectedFilter: $inventoryFilter)
                case .expiry:
                    ExpiryView(searchText: $expirySearch, selectedFilter: $expiryFilter)
                case .profile, .ai:
                    ProfileView(showPrep: $showPrep, showAI: $showAI)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)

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
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func badgeCount(for tab: MainTab) -> Int {
        switch tab {
        case .inventory: return store.lowStockCount
        case .expiry: return store.expiryAlertCount
        default: return 0
        }
    }
}

// MARK: - 回退方案：支持全槽位点击与按住左右滑动的 Liquid Glass 导航栏

private struct SlidingGlassTabBar: View {
    @Environment(\.colorScheme) private var scheme
    @Binding var selectedTab: MainTab
    @Binding var dragX: CGFloat?
    let badgeForTab: (MainTab) -> Int

    private let tabs = MainTab.mainTabs
    private let barPadding: CGFloat = 5
    private let barHeight: CGFloat = 56

    var body: some View {
        GeometryReader { geo in
            let innerWidth = max(1, geo.size.width - barPadding * 2)
            let slotWidth = innerWidth / CGFloat(tabs.count)
            let activeOffset = indicatorOffset(slotWidth: slotWidth, innerWidth: innerWidth)

            ZStack(alignment: .leading) {
                Capsule()
                    .fill(
                        scheme == .dark
                            ? Color.white.opacity(0.18)
                            : Color.white.opacity(0.92)
                    )
                    .shadow(color: .black.opacity(scheme == .dark ? 0.25 : 0.08), radius: 6, x: 0, y: 2)
                    .frame(width: slotWidth, height: barHeight - barPadding * 2)
                    .offset(x: barPadding + activeOffset)
                    .animation(dragX == nil ? .spring(response: 0.26, dampingFraction: 0.82) : nil, value: selectedTab)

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
                        .contentShape(Rectangle())
                        .accessibilityLabel(badge > 0 ? "\(tab.title)，\(badge) 项提醒" : tab.title)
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
                        if let target = tabs[safe: idx], target != selectedTab {
                            selectedTab = target
                        }
                    }
                    .onEnded { value in
                        let localX = min(max(0, value.location.x - barPadding), innerWidth - 1)
                        let idx = min(tabs.count - 1, max(0, Int(localX / slotWidth)))
                        if let target = tabs[safe: idx] {
                            selectedTab = target
                        }
                        withAnimation(.spring(response: 0.26, dampingFraction: 0.82)) {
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

private extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
