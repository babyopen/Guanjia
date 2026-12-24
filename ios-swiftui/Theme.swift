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

// MARK: - 高性能环境背景（使用 RadialGradient 替代大半径实时 blur，避免 GPU 掉帧）

struct AmbientBackgroundView: View {
    @Environment(\.colorScheme) private var scheme
    @EnvironmentObject private var store: ShopStore
    @State private var phase = false
    @State private var cachedImageRaw: String = ""
    @State private var cachedImage: UIImage?

    var body: some View {
        ZStack {
            AppTheme.canvasBase(for: scheme)
                .ignoresSafeArea()

            if let uiImage = cachedImage {
                Image(uiImage: uiImage)
                    .resizable()
                    .scaledToFill()
                    .ignoresSafeArea()
            } else {
                // 使用 GPU 友好的 RadialGradient 渲染氛围光晕，零实时高斯模糊开销
                ZStack {
                    RadialGradient(
                        colors: [
                            AppTheme.brand(for: scheme).opacity(scheme == .dark ? 0.24 : 0.22),
                            .clear
                        ],
                        center: phase ? UnitPoint(x: 0.22, y: 0.18) : UnitPoint(x: 0.12, y: 0.12),
                        startRadius: 10,
                        endRadius: 340
                    )

                    RadialGradient(
                        colors: [
                            Color.mint.opacity(scheme == .dark ? 0.14 : 0.18),
                            .clear
                        ],
                        center: phase ? UnitPoint(x: 0.86, y: 0.36) : UnitPoint(x: 0.78, y: 0.46),
                        startRadius: 10,
                        endRadius: 320
                    )

                    RadialGradient(
                        colors: [
                            Color.orange.opacity(scheme == .dark ? 0.12 : 0.16),
                            .clear
                        ],
                        center: phase ? UnitPoint(x: 0.42, y: 0.88) : UnitPoint(x: 0.58, y: 0.82),
                        startRadius: 10,
                        endRadius: 320
                    )
                }
                .ignoresSafeArea()
                .drawingGroup()
            }
        }
        .onAppear {
            updateCachedImage()
            if store.state.settings.ambientAnim && cachedImage == nil {
                withAnimation(.easeInOut(duration: 12).repeatForever(autoreverses: true)) {
                    phase = true
                }
            }
        }
        .onChange(of: store.state.settings.customBg) { _, _ in
            updateCachedImage()
        }
    }

    private func updateCachedImage() {
        let raw = store.state.settings.customBg.trimmingCharacters(in: .whitespacesAndNewlines)
        guard raw != cachedImageRaw else { return }
        cachedImageRaw = raw
        guard !raw.isEmpty else {
            cachedImage = nil
            return
        }
        let base64String: String
        if let comma = raw.firstIndex(of: ","), raw.hasPrefix("data:image") {
            base64String = String(raw[raw.index(after: comma)...])
        } else {
            base64String = raw
        }
        guard let data = Data(base64Encoded: base64String) else {
            cachedImage = nil
            return
        }
        cachedImage = UIImage(data: data)
    }
}

// MARK: - HIG + Liquid Glass 分层修饰器
// 控制层（悬浮导航栏、AI 按钮、搜索框）使用 Liquid Glass（iOS 26+ 原生，低版本回退 Material）。
// 内容层（列表卡片、筛选胶囊）使用轻量半透明材质，避免滚动时每帧离屏重绘模糊导致卡顿。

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
            .shadow(color: .black.opacity(0.08), radius: 8, x: 0, y: 3)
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
                            ? Color(red: 0.14, green: 0.12, blue: 0.11).opacity(0.84)
                            : Color.white.opacity(0.82)
                    )
            )
            .shadow(color: .black.opacity(scheme == .dark ? 0.22 : 0.04), radius: 6, x: 0, y: 2)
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
                .background(
                    scheme == .dark
                        ? Color.white.opacity(0.12)
                        : Color.white.opacity(0.72),
                    in: Capsule()
                )
        }
    }
}

extension View {
    func glassControl<S: Shape>(in shape: S = Capsule(), interactive: Bool = false) -> some View {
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
