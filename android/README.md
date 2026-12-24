/**
 * 遗留原生 Kotlin 参考代码（非 Capacitor 打包目录）
 *
 * - 本目录仅保留早期单页 WebView 壳与数据模型参考：`MainActivity.kt`、`ShopModels.kt`。
 * - 实际 Android 安装包由根目录 Capacitor 7 工程构建，输出目录为 `capacitor-android/`（已在 `.gitignore` 中忽略）。
 * - 自动化构建工作流见 `.github/workflows/android-capacitor.yml`。
 */
# Legacy Android Kotlin Reference

This directory (`android/`) only keeps early native Kotlin reference stubs (`MainActivity.kt`, `ShopModels.kt`).

- **Actual Android builds** use **Capacitor 7** with `android.path = "capacitor-android"` (configured in `capacitor.config.json` and ignored in `.gitignore`).
- **CI workflow**: `.github/workflows/android-capacitor.yml` generates `capacitor-android/`, runs core unit tests, builds the Debug APK, and publishes the OTA update bundle.
