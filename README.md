# 茶铺管家（拆分版 · 支持后续转 iOS SwiftUI 与 Android）

已将原来的单文件 HTML 拆分为清晰的 **HTML / CSS / JS 模块化结构**，并附带了 **iOS (Swift / SwiftUI)** 与 **Android (Kotlin)** 的标准骨架文件。

## 目录结构

```text
chapu-app/
├── index.html          # 页面骨架与手机端 meta（PWA 支持）
├── manifest.json       # Web App 清单（手机浏览器可“添加到主屏幕”）
├── css/
│   ├── tokens.css      # 设计变量（颜色、阴影、玻璃边框，方便映射到 iOS/Android 主题）
│   └── styles.css      # iOS 27 液态玻璃材质、悬浮胶囊导航栏与动画
├── js/
│   ├── data.js         # 数据结构、初始示例数据、筛选配置与日期工具
│   ├── store.js        # 状态管理与 localStorage 存储适配层（备份导出/剪贴板）
│   └── app.js          # 4 个页面渲染、搜索筛选、弹窗表单与交互事件
├── ios-swiftui/
│   ├── Models.swift    # Swift Codable + Identifiable 模型（与 js/data.js 一一对应）
│   └── ContentView.swift # SwiftUI 原生 TabView + Material 液态玻璃骨架
└── android/
    ├── ShopModels.kt   # Kotlin data class 模型（与 js/data.js 一一对应）
    └── MainActivity.kt # Android 标准 WebView 壳入口（直接打包网页端）
```

## 立即在电脑 / 手机预览

1. **直接用浏览器打开**：双击 `index.html` 即可运行（与原版功能完全一致）。
2. **手机体验**：用本地局域网服务（如 VS Code Live Server 或 `python3 -m http.server`）打开后，iPhone Safari 点「分享 → 添加到主屏幕」、安卓 Chrome 点「添加到主屏幕」，即可作为全屏应用使用。

## 后期转换成原生 App 的两条路线

### 1. iOS（Swift / SwiftUI）
- 新建 Xcode 项目（Interface 选 **SwiftUI**，Language 选 **Swift**）。
- 将 `ios-swiftui/Models.swift` 和 `ContentView.swift` 拖入项目，数据模型字段与网页端导出的 **JSON 备份文件**完全兼容。
- 网页端 `css/styles.css` 的玻璃效果在 SwiftUI 中对应 `.ultraThinMaterial` / `.regularMaterial` 与圆角 `strokeBorder`。

### 2. Android（标准版本）
- **最快打包（WebView 壳）**：在 Android Studio 新建 Empty Views Activity 项目，把 `index.html`、`manifest.json`、`css/`、`js/` 放到 `app/src/main/assets/web/`，替换 `MainActivity.kt` 即可编译 APK（已开启 `domStorageEnabled = true` 保留 `localStorage` 数据）。
- **原生重构**：可直接使用 `android/ShopModels.kt` 的数据类，配合 Jetpack Compose + Room 数据库实现纯原生版本。

## 离线打包小提示

当前 `index.html` 通过 CDN 加载了 Tailwind CSS 与 Lucide 图标库；如果需要完全断网运行（如打包离线 APK / IPA），后续可以把这两个库下载到 `vendor/` 目录并改为本地相对路径引用。
