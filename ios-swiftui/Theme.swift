import SwiftUI

// MARK: - 主题色板与设计令牌（对齐 DESIGN_GUIDELINES.md）

enum AppTheme {
    static var customAccentHex: String = ""

    static func sanitizeHex(_ raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard trimmed.count == 7, trimmed.hasPrefix("#") else { return "" }
        let hexPart = trimmed.dropFirst()
        guard hexPart.allSatisfy({ $0.isHexDigit }) else { return "" }
        return trimmed
    }

    static func brand(for scheme: ColorScheme) -> Color {
        let clean = sanitizeHex(customAccentHex)
        if !clean.isEmpty, let custom = Color(hex: clean, scheme: scheme) {
            return custom
        }
        return scheme == .dark
            ? Color(red: 0.878, green: 0.541, blue: 0.282) // #E08A48
            : Color(red: 0.784, green: 0.427, blue: 0.176) // #C86D2D
    }

    static func onBrand(for scheme: ColorScheme) -> Color {
        let color = brand(for: scheme)
        return color.relativeLuminance > 0.48 ? Color(red: 0.118, green: 0.090, blue: 0.075) : .white
    }

    static func canvasBase(for scheme: ColorScheme) -> Color {
        scheme == .dark
            ? Color(red: 0.0, green: 0.0, blue: 0.0) // #000000（iOS 27 纯黑风格）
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

extension Color {
    var relativeLuminance: Double {
        let uiColor = UIColor(self)
        var r: CGFloat = 0
        var g: CGFloat = 0
        var b: CGFloat = 0
        var a: CGFloat = 0
        guard uiColor.getRed(&r, green: &g, blue: &b, alpha: &a) else { return 0.5 }
        func toLinear(_ c: CGFloat) -> Double {
            let s = Double(c)
            return s <= 0.03928 ? s / 12.92 : pow((s + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
    }

    init?(hex: String, scheme: ColorScheme = .light) {
        let clean = AppTheme.sanitizeHex(hex)
        guard !clean.isEmpty, let value = UInt64(clean.dropFirst(), radix: 16) else { return nil }
        var r = Double((value >> 16) & 0xFF) / 255.0
        var g = Double((value >> 8) & 0xFF) / 255.0
        var b = Double(value & 0xFF) / 255.0
        if scheme == .dark {
            let toLinear: (Double) -> Double = { $0 <= 0.03928 ? $0 / 12.92 : pow(($0 + 0.055) / 1.055, 2.4) }
            let lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
            // 深色模式下根据亮度自适应提亮，极深色提亮更多以保障对比度
            let mix = lum < 0.08 ? 0.34 : 0.16
            r = r + (1.0 - r) * mix
            g = g + (1.0 - g) * mix
            b = b + (1.0 - b) * mix
        }
        self.init(red: r, green: g, blue: b)
    }

    var toHexString: String {
        let uiColor = UIColor(self)
        var r: CGFloat = 0
        var g: CGFloat = 0
        var b: CGFloat = 0
        var a: CGFloat = 0
        guard uiColor.getRed(&r, green: &g, blue: &b, alpha: &a) else { return "" }
        return String(format: "#%02X%02X%02X", Int(round(r * 255)), Int(round(g * 255)), Int(round(b * 255)))
    }
}

// MARK: - Base64 图片解码与内存缓存（避免主线程反复解码导致掉帧）

enum Base64ImageHelper {
    private static let cache = NSCache<NSString, UIImage>()

    static func decode(_ raw: String) -> UIImage? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        let key = trimmed as NSString
        if let hit = cache.object(forKey: key) {
            return hit
        }
        let base64String: String
        if let comma = trimmed.firstIndex(of: ","), trimmed.hasPrefix("data:image") {
            base64String = String(trimmed[trimmed.index(after: comma)...])
        } else {
            base64String = trimmed
        }
        guard let data = Data(base64Encoded: base64String),
              let image = UIImage(data: data) else {
            return nil
        }
        cache.setObject(image, forKey: key)
        return image
    }

    static func decodeAsync(_ raw: String) async -> UIImage? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        if let hit = cache.object(forKey: trimmed as NSString) {
            return hit
        }
        return await Task.detached(priority: .userInitiated) {
            decode(trimmed)
        }.value
    }

    static func compressToDataURL(_ imageData: Data, maxSide: CGFloat, quality: CGFloat) -> String? {
        guard let uiImage = UIImage(data: imageData) else { return nil }
        let maxDim = max(uiImage.size.width, uiImage.size.height)
        guard maxDim > 0 else { return nil }
        let scale = min(1.0, maxSide / maxDim)
        let newSize = CGSize(width: uiImage.size.width * scale, height: uiImage.size.height * scale)
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1.0
        let renderer = UIGraphicsImageRenderer(size: newSize, format: format)
        let resized = renderer.image { _ in
            uiImage.draw(in: CGRect(origin: .zero, size: newSize))
        }
        guard let jpeg = resized.jpegData(compressionQuality: quality) else { return nil }
        return "data:image/jpeg;base64," + jpeg.base64EncodedString()
    }
}

// MARK: - 高性能环境背景（GeometryReader 严格裁剪，绝不撑开父容器或截断底部导航）

struct AmbientBackgroundView: View {
    @Environment(\.colorScheme) private var scheme
    @EnvironmentObject private var store: ShopStore
    @State private var cachedImageRaw: String = ""
    @State private var cachedImage: UIImage?

    var body: some View {
        GeometryReader { geo in
            ZStack {
                AppTheme.canvasBase(for: scheme)

                if let uiImage = cachedImage {
                    Image(uiImage: uiImage)
                        .resizable()
                        .scaledToFill()
                        .frame(width: geo.size.width, height: geo.size.height)
                        .clipped()

                    // 背景图轻度压暗遮罩，保证卡片边缘与小标题在亮图上清晰可读
                    Color(red: 0.02, green: 0.02, blue: 0.02)
                        .opacity(scheme == .dark ? 0.30 : 0.22)
                        .frame(width: geo.size.width, height: geo.size.height)
                }
            }
            .frame(width: geo.size.width, height: geo.size.height)
            .clipped()
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .task(id: store.state.settings.customBg) {
            await refreshCachedImage()
        }
    }

    private func refreshCachedImage() async {
        let raw = store.state.settings.customBg.trimmingCharacters(in: .whitespacesAndNewlines)
        guard raw != cachedImageRaw else { return }
        cachedImageRaw = raw
        guard !raw.isEmpty else {
            cachedImage = nil
            return
        }
        let img = await Base64ImageHelper.decodeAsync(raw)
        if !Task.isCancelled && raw == cachedImageRaw {
            cachedImage = img
        }
    }
}

// MARK: - HIG + Liquid Glass 分层修饰器

struct GlassControlModifier<S: Shape>: ViewModifier {
    @Environment(\.colorScheme) private var scheme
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
            .background(
                scheme == .dark
                    ? Color(red: 0.118, green: 0.118, blue: 0.125).opacity(0.65) // rgba(30,30,32,0.65)
                    : Color.clear,
                in: shape
            )
            .shadow(color: .black.opacity(scheme == .dark ? 0.34 : 0.08), radius: 8, x: 0, y: 3)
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
                            ? Color(red: 0.086, green: 0.086, blue: 0.094).opacity(0.55) // rgba(22,22,24,0.55)
                            : Color.white.opacity(0.82)
                    )
            )
            .background(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(.ultraThinMaterial)
                    .opacity(scheme == .dark ? 0.55 : 0)
            )
            .shadow(color: .black.opacity(scheme == .dark ? 0.26 : 0.04), radius: 6, x: 0, y: 2)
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
