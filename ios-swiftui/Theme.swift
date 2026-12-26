import SwiftUI

// MARK: - 主题色板与设计令牌（严格遵循 Apple HIG 语义色与 Liquid Glass 分层规范）

enum AppTheme {
    static var customAccentHex: String = "" {
        didSet {
            if oldValue != customAccentHex {
                cachedBrandLight = nil
                cachedBrandDark = nil
                cachedOnBrandLight = nil
                cachedOnBrandDark = nil
            }
        }
    }

    private static var cachedBrandLight: Color?
    private static var cachedBrandDark: Color?
    private static var cachedOnBrandLight: Color?
    private static var cachedOnBrandDark: Color?

    static func sanitizeHex(_ raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        guard trimmed.count == 7, trimmed.hasPrefix("#") else { return "" }
        let hexPart = trimmed.dropFirst()
        guard hexPart.allSatisfy({ $0.isHexDigit }) else { return "" }
        return trimmed
    }

    static func brand(for scheme: ColorScheme) -> Color {
        if scheme == .dark, let cached = cachedBrandDark { return cached }
        if scheme != .dark, let cached = cachedBrandLight { return cached }
        let clean = sanitizeHex(customAccentHex)
        let resolved: Color
        if !clean.isEmpty, let custom = Color(hex: clean, scheme: scheme) {
            resolved = custom
        } else {
            resolved = scheme == .dark
                ? Color(red: 0.878, green: 0.541, blue: 0.282) // #E08A48
                : Color(red: 0.784, green: 0.427, blue: 0.176) // #C86D2D
        }
        if scheme == .dark {
            cachedBrandDark = resolved
        } else {
            cachedBrandLight = resolved
        }
        return resolved
    }

    static func onBrand(for scheme: ColorScheme) -> Color {
        if scheme == .dark, let cached = cachedOnBrandDark { return cached }
        if scheme != .dark, let cached = cachedOnBrandLight { return cached }
        let color = brand(for: scheme)
        let resolved = color.relativeLuminance > 0.48 ? Color(red: 0.118, green: 0.090, blue: 0.075) : .white
        if scheme == .dark {
            cachedOnBrandDark = resolved
        } else {
            cachedOnBrandLight = resolved
        }
        return resolved
    }

    static func canvasBase(for scheme: ColorScheme) -> Color {
        Color(.systemGroupedBackground)
    }

    static func surfaceCard(for scheme: ColorScheme) -> Color {
        Color(.secondarySystemGroupedBackground)
    }

    static func surfaceTertiary(for scheme: ColorScheme) -> Color {
        Color(.tertiarySystemGroupedBackground)
    }

    static func statusDanger(for scheme: ColorScheme) -> Color {
        Color(.systemRed)
    }

    static func statusWarning(for scheme: ColorScheme) -> Color {
        Color(.systemOrange)
    }

    static func statusSuccess(for scheme: ColorScheme) -> Color {
        Color(.systemGreen)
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

    static func averageLuminance(_ image: UIImage) -> Double {
        let size = CGSize(width: 16, height: 16)
        let bytesPerRow = 16 * 4
        var buffer = [UInt8](repeating: 0, count: 16 * 16 * 4)
        guard let ctx = CGContext(
            data: &buffer,
            width: 16,
            height: 16,
            bitsPerComponent: 8,
            bytesPerRow: bytesPerRow,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ), let cgImage = image.cgImage else {
            return 0.5
        }
        ctx.draw(cgImage, in: CGRect(origin: .zero, size: size))
        var sum = 0.0
        for i in stride(from: 0, to: buffer.count, by: 4) {
            sum += (0.2126 * Double(buffer[i]) + 0.7152 * Double(buffer[i + 1]) + 0.0722 * Double(buffer[i + 2])) / 255.0
        }
        return sum / 256.0
    }

    static func topRegionLuminance(_ image: UIImage) -> Double {
        guard let cgImage = image.cgImage else { return averageLuminance(image) }
        let stripHeight = max(1, Int(Double(cgImage.height) * 0.16))
        let cropRect = CGRect(x: 0, y: 0, width: cgImage.width, height: stripHeight)
        guard let topCg = cgImage.cropping(to: cropRect) else { return averageLuminance(image) }
        let size = CGSize(width: 16, height: 8)
        let bytesPerRow = 16 * 4
        var buffer = [UInt8](repeating: 0, count: 16 * 8 * 4)
        guard let ctx = CGContext(
            data: &buffer,
            width: 16,
            height: 8,
            bitsPerComponent: 8,
            bytesPerRow: bytesPerRow,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        ) else {
            return averageLuminance(image)
        }
        ctx.draw(topCg, in: CGRect(origin: .zero, size: size))
        var sum = 0.0
        for i in stride(from: 0, to: buffer.count, by: 4) {
            sum += (0.2126 * Double(buffer[i]) + 0.7152 * Double(buffer[i + 1]) + 0.0722 * Double(buffer[i + 2])) / 255.0
        }
        return sum / 128.0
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

// MARK: - 系统语义背景（有自定义照片时自动叠加可读性遮罩）

struct AmbientBackgroundView: View {
    @Environment(\.colorScheme) private var scheme
    @EnvironmentObject private var store: ShopStore

    var body: some View {
        AppTheme.canvasBase(for: scheme)
            .overlay {
                if let uiImage = store.customBgImage {
                    Image(uiImage: uiImage)
                        .resizable()
                        .scaledToFill()
                }
            }
            .overlay {
                if store.customBgImage != nil {
                    if scheme == .dark {
                        Color.black.opacity(store.customBgIsBright ? 0.36 : 0.22)
                    } else {
                        Color.white.opacity(store.customBgIsBright ? 0.06 : 0.12)
                    }
                }
            }
            .clipped()
            .ignoresSafeArea()
            .allowsHitTesting(false)
    }
}

// MARK: - HIG + Liquid Glass 分层修饰器（玻璃仅用于控件层）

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
    var cornerRadius: CGFloat = 16

    func body(content: Content) -> some View {
        content
            .background(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(AppTheme.surfaceCard(for: scheme))
            )
    }
}

struct FilterChipModifier: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    let selected: Bool

    func body(content: Content) -> some View {
        if selected {
            content
                .foregroundStyle(AppTheme.onBrand(for: scheme))
                .background(AppTheme.brand(for: scheme), in: Capsule())
        } else {
            content
                .foregroundStyle(.primary)
                .background(Color(.tertiarySystemFill), in: Capsule())
        }
    }
}

struct ConditionalGlassPill: ViewModifier {
    let enabled: Bool

    @ViewBuilder
    func body(content: Content) -> some View {
        if enabled {
            content.glassControl(in: Capsule(), interactive: true)
        } else {
            content
        }
    }
}

extension View {
    func glassControl<S: Shape>(in shape: S = Capsule(), interactive: Bool = false) -> some View {
        modifier(GlassControlModifier(shape: shape, interactive: interactive))
    }

    func conditionalGlassPill(_ enabled: Bool) -> some View {
        modifier(ConditionalGlassPill(enabled: enabled))
    }

    func contentCard(cornerRadius: CGFloat = 16) -> some View {
        modifier(ContentCardModifier(cornerRadius: cornerRadius))
    }

    func filterChip(selected: Bool) -> some View {
        modifier(FilterChipModifier(selected: selected))
    }

    func customBackgroundIfNeeded(_ hasCustomBg: Bool) -> some View {
        self
            .scrollContentBackground(hasCustomBg ? .hidden : .visible)
            .background { AmbientBackgroundView() }
    }

    func adaptiveRowBackground(_ hasCustomBg: Bool) -> some View {
        listRowBackground(AdaptiveRowBackground(hasCustomBg: hasCustomBg))
    }

    func adaptiveGroupedRowBackground(_ hasCustomBg: Bool) -> some View {
        listRowBackground(AdaptiveGroupedRowBackground(hasCustomBg: hasCustomBg))
    }
}

struct UnifiedCardBackground: View {
    @Environment(\.colorScheme) private var scheme
    let hasCustomBg: Bool
    var cornerRadius: CGFloat = 22

    var body: some View {
        if hasCustomBg {
            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                .fill(.ultraThinMaterial)
                .overlay(
                    RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                        .fill(scheme == .dark ? Color.black.opacity(0.14) : Color.white.opacity(0.24))
                )
        } else {
            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                .fill(AppTheme.surfaceCard(for: scheme))
        }
    }
}

struct SoftCardDivider: View {
    @Environment(\.colorScheme) private var scheme
    var leading: CGFloat = 16
    var trailing: CGFloat = 16

    var body: some View {
        Rectangle()
            .fill(Color.primary.opacity(scheme == .dark ? 0.08 : 0.055))
            .frame(height: 0.5)
            .padding(.leading, leading)
            .padding(.trailing, trailing)
    }
}

struct AdaptiveRowBackground: View {
    @Environment(\.colorScheme) private var scheme
    let hasCustomBg: Bool

    var body: some View {
        if hasCustomBg {
            Rectangle()
                .fill(.ultraThinMaterial)
                .overlay(
                    scheme == .dark
                        ? Color.black.opacity(0.14)
                        : Color.white.opacity(0.24)
                )
        } else {
            AppTheme.surfaceCard(for: scheme)
        }
    }
}

struct AdaptiveGroupedRowBackground: View {
    @Environment(\.colorScheme) private var scheme
    let hasCustomBg: Bool

    var body: some View {
        if hasCustomBg {
            Rectangle()
                .fill(.ultraThinMaterial)
                .overlay(
                    scheme == .dark
                        ? Color.black.opacity(0.14)
                        : Color.white.opacity(0.24)
                )
        } else {
            AppTheme.surfaceCard(for: scheme)
        }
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


// MARK: - 紧凑型单行搜索框（对齐 Web 端顶栏：搜索框与操作按钮同行）

struct CompactSearchField: View {
    let prompt: String
    @Binding var text: String

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass")
                .font(.subheadline.weight(.medium))
                .foregroundStyle(.secondary)
            TextField(prompt, text: $text)
                .font(.subheadline)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled(true)
            if !text.isEmpty {
                Button {
                    text = ""
                } label: {
                    Image(systemName: "xmark.circle.fill")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("清空搜索")
            }
        }
        .padding(.horizontal, 14)
        .frame(height: 40)
        .glassControl(in: Capsule(), interactive: true)
    }
}


struct GlassAddButton: View {
    let accessibilityLabel: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "plus")
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(.primary)
                .frame(width: 40, height: 40)
                .glassControl(in: Circle(), interactive: true)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(accessibilityLabel)
    }
}

struct TopBarBackdropModifier: ViewModifier {
    @Environment(\.colorScheme) private var scheme
    @EnvironmentObject private var store: ShopStore

    func body(content: Content) -> some View {
        content
            .background {
                if store.customBgImage == nil {
                    LinearGradient(
                        colors: scheme == .dark
                            ? [Color(.systemGroupedBackground), Color(.systemGroupedBackground).opacity(0.92), Color(.systemGroupedBackground).opacity(0)]
                            : [Color(.systemGroupedBackground).opacity(0.94), Color(.systemGroupedBackground).opacity(0.84), Color(.systemGroupedBackground).opacity(0)],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                    .ignoresSafeArea(edges: .top)
                }
            }
    }
}

extension View {
    func topBarBackdrop() -> some View {
        modifier(TopBarBackdropModifier())
    }

    func glassSheetStyle() -> some View {
        self
            .presentationDragIndicator(.visible)
            .presentationBackground(.ultraThinMaterial)
    }

    func glassSheetRowBackground() -> some View {
        listRowBackground(GlassSheetRowBackground())
    }
}

struct GlassSheetRowBackground: View {
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        Rectangle()
            .fill(scheme == .dark ? Color.white.opacity(0.08) : Color.white.opacity(0.52))
    }
}
