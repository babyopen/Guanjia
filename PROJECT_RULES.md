# 茶铺管家（chapu-app）项目开发规范

- 基线：轻量级零构建拆分版 Web（HTML / CSS / JS）+ iOS（Swift / SwiftUI）模型与骨架 + Android（Kotlin / WebView）模型与壳工程
- 核心目标：在不破坏现有功能的前提下，让每一次修改都可理解、可检查、可验证、可回退

## 1. 不可绕过的红线

1. **禁止内联事件**：HTML 和模板字符串中不得使用 `onclick`、`onchange` 等内联事件，统一通过 `data-action` 事件委托处理。
2. **禁止悬停装饰效果**：不得新增 `:hover`、`mouseover`、`mouseenter`、`mouseleave` 或鼠标跟随动画，保持移动端触摸优先。
3. **禁止不安全渲染**：用户输入与导入的 JSON 数据不得直接拼入 `innerHTML`，优先使用 `textContent` 或 `escapeHtml()` 转义。
4. **禁止静默丢数据**：不得随意清空 `localStorage`、重命名 `STORAGE_KEY` 或破坏旧版 JSON 备份兼容性。
5. **禁止擅自引入外部能力**：新增 CDN、第三方依赖或网络请求前必须先确认；关键功能不得因 CDN 失败而完全不可用。
6. **禁止伪造验证结果**：只报告实际执行过的检查；未验证项与遗留问题必须如实说明。
7. **禁止擅自提交和发布**：未经明确要求，不执行 Git 提交、推送或部署。

## 2. 目录与三端契约

- `index.html`：页面骨架、PWA meta 与脚本加载顺序（不写大段内联 CSS/JS）
- `css/tokens.css`：浅色 / 深色主题变量（对应 iOS/Android 主题色）
- `css/styles.css`：iOS 27 液态玻璃材质、悬浮胶囊底栏与响应式样式
- `js/data.js`：纯数据结构、默认值、筛选列表与日期工具（不碰 DOM）
- `js/store.js`：状态读写、阈值/主题工具、剪贴板与 JSON 备份导出（不拼 HTML）
- `js/ui.js`：通用 UI 工具（转义、Toast、弹窗、主题切换与 select 壳）
- `js/views/recipes.js`、`inventory.js`、`expiry.js`、`profile.js`、`kb.js`、`ai.js`：各页面视图渲染与表单逻辑
- `js/app.js`：主调度（导航、事件委托与跨页编排），不承载具体视图渲染
- `miniprogram/`：微信小程序端，页面结构与 Web 端一一对应
- `ios-swiftui/Models.swift` & `android/ShopModels.kt`：与 `js/data.js` 字段严格 1:1 对应

底栏锁定 4 个标签：**配方 / 仓库 / 效期 / 我的**。在「我的」页面隐藏搜索栏与右上角新增按钮。

## 3. 修改与验收流程

1. 明确改动范围；跨页、数据结构或导航改动先给出简短计划。
2. 补丁式最小修改，不顺手重写或格式化无关代码；使用 `const` / `let`，不新增 `var`。
3. 新增数据字段时同步更新 `js/data.js`、`ios-swiftui/Models.swift`、`android/ShopModels.kt`，并在读取和导入时提供安全默认值。
4. 完成前检查 JS 括号闭合、函数无重名、旧版备份兼容及受影响交互流程。
5. 汇报改动文件、已执行验证、未验证项及下一步建议。
