import SwiftUI

// MARK: - 主题色板与设计令牌（对齐 DESIGN_GUIDELINES.md）

enum AppTheme {
    static func brand(for scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.878, green: 0.541, blue: 0.282) // #E08A48
            : Color(red: 0.784, green: 0.427, blue: 0.176) // #C86D2D
    }

    static func canvasBase(for scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.071, green: 0.055, blue: 0.047) // #120E0C
            : Color(red: 0.957, green: 0.929, blue: 0.902) // #F4EDE6
    }

    static func statusDanger(for scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(red: 1.0, green: 0.42, blue: 0.42) : Color(red: 0.82, green: 0.18, blue: 0.18)
    }

    static func statusWarning(for scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(red: 0.96, green: 0.70, blue: 0.26) : Color(red: 0.78, green: 0.45, blue: 0.05)
    }

    static func statusSuccess(for scheme: ColorScheme) -> Color {
        scheme == .dark ? Color(red: 0.38, green: 0.82, blue: 0.56) : Color(red: 0.13, green: 0.54, blue: 0.31)
    }
}

// MARK: - 环境背景（支持极光渐变 / 静态纯色 / 自定义照片）

struct AmbientBackgroundView: View {
    @Environment(\.colorScheme) private var scheme
    @EnvironmentObject private var store: ShopStore
    @State private var animate = false

    var body: some View {
        ZStack {
            AppTheme.canvasBase(for: scheme)
                .ignoresSafeArea()

            if let uiImage = loadCustomBackground() {
                Image(uiImage: uiImage)
                    .resizable()
                    .scaledToFill()
                    .ignoresSafeArea()
            } else {
                // 柔和茶饮氛围光晕（内容层之外的底层画布）
                Circle()
                    .fill(AppTheme.brand(for: scheme).opacity(scheme == .dark ? 0.22 : 0.20))
                    .frame(width: 340, height: 340)
                    .blur(radius: 90)
                    .offset(x: animate ? -70 : -110, y: animate ? -220 : -260)

                Circle()
                    .fill(Color.mint.opacity(scheme == .dark ? 0.14 : 0.18))
                    .frame(width: 300, height: 300)
                    .blur(radius: 90)
                    .offset(x: animate ? 120 : 90, y: animate ? -100 : -40)

                Circle()
                    .fill(Color.orange.opacity(scheme == .dark ? 0.12 : 0.16))
                    .frame(width: 280, height: 280)
                    .blur(radius: 90)
                    .offset(x: animate ? -40 : 40, y: animate ? 260 : 220)
            }
        }
        .onAppear {
            if store.state.settings.ambientAnim {
                withAnimation(.easeInOut(duration: 9).repeatForever(autoreverses: true)) {
                    animate = true
                }
            }
        }
    }

    private func loadCustomBackground() -> UIImage? {
        let raw = store.state.settings.customBg.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty else { return nil }
        let base64String: String
        if let comma = raw.firstIndex(of: ","), raw.hasPrefix("data:image") {
            base64String = String(raw[raw.index(after: comma)...])
        } else {
            base64String = raw
        }
        guard let data = Data(base64Encoded: base64String) else { return nil }
        return UIImage(data: data)
    }
}

// MARK: - HIG + Liquid Glass 分层修饰器
// 控制层（浮动按钮、搜索栏、筛选胶囊、底部工具栏）优先使用 iOS 26 Liquid Glass，旧版回退 Material。
// 内容层（列表卡片、配方/库存/效期/备料正文）使用语义半透明材质卡片，避免重度玻璃套娃。

struct GlassControlModifier<S: Shape>: ViewModifier {
    let shape: S
    let interactive: Bool

    func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content.glassEffect(
                interactive ? .regular.interactive() : .regular,
                in: shape
            )
        } else {
            fallbackGlass(content)
        }
        #else
        fallbackGlass(content)
        #endif
    }

    private func fallbackGlass(_ content: Content) -> some View {
        content
            .background(.ultraThinMaterial, in: shape)
            .shadow(color: .black.opacity(0.08), radius: 10, x: 0, y: 4)
    }
}

struct ContentCardModifier: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    var cornerRadius: CGFloat = 22

    func body(content: Content) -> some View {
        content
            .background(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(
                        scheme == .dark
                            ? Color(white: 0.14).opacity(0.72)
                            : Color.white.opacity(0.70)
                    )
                    .background(.thinMaterial, in: RoundedRectangle(cornerRadius: cornerRadius, style: .continuous))
            )
            .shadow(color: .black.opacity(scheme == .dark ? 0.28 : 0.05), radius: 12, x: 0, y: 4)
    }
}

struct FilterChipModifier: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    let selected: Bool

    func body(content: Content) -> some View {
        if selected {
            content
                .foregroundStyle(.white)
                .background(AppTheme.brand(for: scheme), in: Capsule())
        } else {
            content
                .foregroundStyle(.primary)
                .modifier(GlassControlModifier(shape: Capsule(), interactive: true))
        }
    }
}

extension View {
    func glassControl<S: Shape>(in shape: S = Capsule(), interactive: Bool = true) -> some View {
        modifier(GlassControlModifier(shape: shape, interactive: interactive))
    }

    func contentCard(cornerRadius: CGFloat = 22) -> some View {
        modifier(ContentCardModifier(cornerRadius: cornerRadius))
    }

    func filterChip(selected: Bool) -> some View {
        modifier(FilterChipModifier(selected: selected))
    }
}

// MARK: - 通用徽章

struct StatusBadge: View {
    let text: String
    let color: Color

    var body: some View {
        Text(text)
            .font(.caption.weight(.semibold))
            .foregroundStyle(color)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(color.opacity(0.14), in: Capsule())
    }
}
