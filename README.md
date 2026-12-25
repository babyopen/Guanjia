# Tea Space（Web + iOS 纯原生 SwiftUI + Android Capacitor）

Tea Space 已完成模块化 Web 端、**iOS 纯原生 SwiftUI 完整版（XcodeGen + Liquid Glass 分层规范）**、**Android Capacitor 打包工程**，以及 **GitHub Actions 双端自动出包流水线**。

## 目录结构

```text
.
├── index.html                  # Web 入口页面（PWA 支持）
├── manifest.json               # Web App 清单
├── css/                        # 设计令牌与液态玻璃样式
├── js/                         # 模块化源码（data / beiliao-data / store / ui / app / views）
├── ios-swiftui/                # iOS 纯原生 SwiftUI 完整版（XcodeGen 管理）
│   ├── project.yml             # XcodeGen 工程描述文件
│   ├── TeaSpaceApp.swift   # 应用入口
│   ├── Models.swift            # 与 Web JSON 备份 1:1 兼容的数据模型
│   ├── Store.swift             # 状态持久化、Keychain 密钥存储、飞鹅云打印与离线 AI
│   ├── Theme.swift             # HIG + Liquid Glass 分层修饰器与色板
│   ├── ContentView.swift       # 4 Tab 悬浮导航栏 + AI 入口
│   ├── Views/                  # Recipes / Inventory / Expiry / Prep / Profile / AIAssistant
│   └── Resources/Assets.xcassets/  # AppIcon (1024x1024) 与 AccentColor
├── android/                    # 旧版原生 Kotlin 参考代码（独立保留，不被 Capacitor 覆盖）
├── capacitor.config.json       # Capacitor 7 配置（android.path = capacitor-android，已启用 CapacitorHttp）
├── package.json                # Capacitor 依赖与同步脚本
├── scripts/                    # sync-web.mjs / ensure-capacitor-android.mjs
└── .github/workflows/
    ├── ios-swiftui.yml         # macOS runner：XcodeGen + 无签名真机 IPA
    └── android-capacitor.yml   # Ubuntu runner：Capacitor + Gradle Debug APK
```

## 本地运行与构建

### Web 预览
直接用浏览器打开 `index.html`，或启动本地 HTTP 服务（如 `python3 -m http.server`）。

### iOS（XcodeGen + SwiftUI）
```bash
cd ios-swiftui
xcodegen generate
open TeaSpace.xcodeproj
```
- 控制层（悬浮导航栏、AI 按钮、搜索框、筛选胶囊）在 iOS 26+ 自动启用原生 `.glassEffect`，低版本及旧版 Xcode SDK 平滑回退至 `.ultraThinMaterial`。
- 内容层卡片采用半透明语义材质与柔和阴影，避免多层玻璃嵌套。
- 飞鹅云打印 `UKEY` 使用 iOS **Keychain** 安全存储，导出 JSON 备份时默认脱敏不包含密钥。

### Android（Capacitor）
```bash
npm install
npm run build:android:debug
cd capacitor-android && ./gradlew assembleDebug
```
- Capacitor 使用独立的 `capacitor-android/` 目录（已加入 `.gitignore`），不会覆盖 `android/` 下的参考代码。

## GitHub Actions 自动出包

推送到 `main` 分支后，GitHub Actions 会按变更路径自动触发对应流水线（也可在 Actions 页面手动触发 `workflow_dispatch`）：
- **iOS SwiftUI Build (XcodeGen)** → 产物 `TeaSpace-iOS-unsigned-ipa`（`TeaSpace-unsigned.ipa`，可用于 AltStore / Sideloadly / TrollStore）
- **Android Capacitor Build** → 产物 `TeaSpace-Android-debug-apk`（`TeaSpace-debug.apk`）

## 数据兼容说明
- Web 端与 SwiftUI 端共用主键 `teaspace_manager_v1`（旧版 `milktea_manager_v1` 仅作一次性迁移读取）与 JSON 备份字段（支持小数库存、效期 `分钟/小时/天` 与 `当天打烊`、`expiryWarningMinutes`、`prepCategories`、`ingredientSnippets`、`stepSnippets`、`ai`），旧版备份文件可直接导入并兼容兜底。
