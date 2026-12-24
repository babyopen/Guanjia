# 茶铺管家（chapu-app）· SwiftUI & Liquid Glass 设计规范

本文档以苹果官方 **Human Interface Guidelines (HIG)** 为核心，结合 **Liquid Glass** 材质体系，为「茶铺管家」的 Web 原型（`css/tokens.css`、`css/styles.css`、`index.html`、`js/app.js`）以及后续原生 **SwiftUI / Android** 实现提供统一的设计标准与对照表。

---

## 1. 材质与分层（Liquid Glass 核心规则）

- **控制层与内容层分离**：Liquid Glass 应主要用于浮在内容上方的导航与交互控制层（如 Tab 栏、工具栏、悬浮按钮、菜单、搜索栏、弹窗 Sheet），而**不要用在内容层**（列表、卡片、正文背景等），以免削弱视觉层级、拖慢移动端滚动帧率。
- **克制使用**：系统标准组件（`TabView`、工具栏、`Sheet`、按钮等）会自动继承材质外观；自定义控件如需玻璃效果，应只用于关键功能元素。
- **选择合适变体**：SwiftUI 自定义组件使用 `glassEffect(_:in:)`，默认提供 `regular` 和 `clear` 两种变体——`clear` 仅适合放在视觉信息丰富的背景上；多个相邻玻璃元素需要融合过渡时，用 `GlassEffectContainer` 包裹。
- **保证文字对比度**：材质上方优先使用系统定义的 Vibrant 色彩，避免在 `thin` / `ultraThin` 等高透明材质上使用低对比度的 `quaternary` 标签。

| 层级 | 组件示例 | Web 端实现（当前版本） | SwiftUI 对应实现 |
| --- | --- | --- | --- |
| 环境层 | 柔光渐变背景 | `.ambient-bg` / `.orb` | 柔和渐变或图片背景 + 安全区延伸 |
| 内容层 | 配方 / 仓库 / 效期卡片 | `.card.glass`（无 `backdrop-filter`，高可读半透明底） | 标准 `Material` / 语义实色背景（不使用 Liquid Glass） |
| 控制层 | 顶栏、悬浮胶囊底栏、弹窗 Sheet | `.glass-strong`（强模糊 + 镜面高光描边） | 原生 `TabView` / `NavigationStack` / `.glassEffect(_:in:)` |
| 轻量控件 | 筛选胶囊、工具按钮 | `.filter-pill` / `.glass-chip` | `.glassEffect(.regular.interactive())` |

---

## 2. 布局、圆角与表单

- **同心圆角（Concentricity）**：嵌套圆角矩形应与外层容器保持曲率关联，避免随手给每个元素写无关的固定圆角。
  - 计算公式：`内圆角 = max(0, 外圆角 - 内边距)`
  - SwiftUI 可直接使用 `ConcentricRectangle` 让内层圆角跟随外层容器自动推导。
- **安全区与滚动边缘**：内容尊重系统 Safe Area 并延伸到侧边栏、工具栏和标签栏下方，用滚动边缘效果把控制层托起，而不是在控件下方垫一块不透明色块。
- **表单与弹窗（Sheet）**：
  - SwiftUI 表单优先使用原生 `Form`（Grouped 样式）自动适配各平台间距。
  - 弹窗 Sheet 采用更大圆角，半屏 Sheet 留出边距让底层内容隐约透出，展开全屏后变得更不透明以聚焦任务。
  - Web 端所有单行输入控件（文本、数字、日期、自绘 `.select-shell` 下拉框）统一 `44px` 高、`16px` 圆角、`14px` 字号。
- **渐进式披露**：通过折叠配方详情、分类筛选条、设置分组和弹窗表单减少首屏信息堆砌，用留白、容器形状和分隔线区分关联与非关联内容。

### 本项目同心圆角规格表

| 容器 / 元素 | 外圆角 | 内边距 | 内层圆角 | 说明 |
| --- | --- | --- | --- | --- |
| 弹窗 Sheet（`#modal > div`） | `32px` | `16px`（`p-4`） | `16px` | 与内部单行输入框 / 下拉框 `16px` 严格同心 |
| 弹窗内嵌卡片（`.variant-editor-card`） | `16px` | `12px` | `12px` | 多杯型规格与分类管理列表项 |
| 正文卡片（`.card`） | `22px` | `12px–16px` | `10px–12px` | 统一配方 / 仓库 / 效期 / 统计卡片 |
| 顶栏（`.glass-header`） | `26px` | `12px 14px` | `14px` | 与品牌图标徽章 `14px` 匹配 |
| 悬浮底栏（`.bottom-nav`） | `9999px`（胶囊） | `6px` | `9999px` | 内部 Tab 激活态保持胶囊同心 |
| 设置页紧凑下拉框（`.select-shell.is-compact`） | `12px` | `0 10px 0 12px` | — | 高度 `36px`，最小宽度 `112px` |

---

## 3. 字体、色彩与图标

- **语义化颜色**：优先使用自适应浅色/深色模式的语义色（如 `label`、`secondaryLabel`、`systemBackground`、`separator`），并有克制地使用品牌 `tint` 色——只强调关键动作和状态（如「保存」「新配方 / 新原料」「+」按钮），而不是涂满所有控件。
- **字体与动态字号（Dynamic Type）**：默认使用 San Francisco 字体体系（`SF Pro Display` / `SF Pro Text` / `SF Mono`），布局适配系统字号放大（大字号时将横向并排改为纵向堆叠，避免裁切和重叠）。
- **图标（SF Symbols）**：工具栏常见操作优先使用系统图标，同一背景的控件里尽量不要混排纯图标和纯文字；每个图标都必须补上无障碍标签（`aria-label` / `accessibilityLabel`）。

### 色彩 Token 对照表

| 用途 | Web 变量（`css/tokens.css`） | 浅色模式 | 深色模式 | SwiftUI 语义对应 |
| --- | --- | --- | --- | --- |
| 基础背景 | `--bg-base` | `#F4EDE6` | `#120E0C` | `Color(.systemGroupedBackground)` |
| 主文字 | `--ink` | `#1E1713` | `#F5ECE4` | `Color.primary` |
| 次要文字 | `--muted` | `rgba(58, 44, 35, 0.68)` | `rgba(245, 236, 228, 0.66)` | `Color.secondary` |
| 品牌主色 | `--accent` | `#C86D2D` | `#E08A48` | `Color.accentColor`（Tint） |
| 强调深色 | `--accent-deep` | `#9F4E18` | `#F3B079` | Vibrant Tint |
| 分隔线 | `--divider` | `rgba(255, 255, 255, 0.62)` | `rgba(255, 255, 255, 0.10)` | `Color(.separator)` |
| 玻璃描边 | `--glass-border` | `rgba(255, 255, 255, 0.72)` | `rgba(255, 255, 255, 0.16)` | 材质默认高光描边 |

---

## 4. 动效与无障碍

- **弹簧物理动效**：转场与交互遵循基于 Spring 的自然弹性动画，尽量保持页面上下文连贯。
  - Web 端弹窗进入：手机端 `0.36s` 底部滑入（`cubic-bezier(0.22, 1.08, 0.36, 1)`），平板/桌面端 `0.34s` 居中微缩放淡入；关闭：`0.2s` / `0.18s` 干净收起，遮罩同步渐变。
- **系统降级适配**：
  - `prefers-reduced-transparency: reduce`（降低透明度）：关闭所有 `backdrop-filter`，回退为高对比实色背景。
  - `prefers-contrast: more`（增强对比度）：加深 `--muted` 次级文字与表单描边。
  - `prefers-reduced-motion: reduce`（减少动态效果）：禁用弹窗进出场缩放/位移过渡动画。
  - `viewport` 允许用户双指缩放（已移除 `user-scalable=no` 与 `maximum-scale=1.0`）。
  - 最小推荐触控热区：`44×44pt`（弹窗单行表单控件均已达标；后续可继续扩大 `.cup-size-pill` 与 `.search-clear` 等小按钮的隐形点击热区）。

---

## 5. 本次设计规范落地记录（v3.3）

- [x] 正文卡片（`.card.glass`）去除 `backdrop-filter`，将玻璃材质收拢至顶栏、悬浮底栏、弹窗与控制组件。
- [x] 弹窗外圆角升级为 `32px`（移动端表单 `p-4`），与内部 `16px` 单行输入框及 `.select-shell` 形成同心圆角；内嵌编辑卡统一为 `16px`。
- [x] 全项目 6 处生效中的 `<select>` 替换为自绘液态玻璃 `.select-shell`，解决 Safari / WKWebView 下拉框尺寸偏小与原生双箭头问题。
- [x] 弹窗进出场动效升级为 Spring 风格弹性过渡，并区分手机端底部 Sheet 与桌面端居中弹窗。
- [x] 深色模式输入框占位文字从 `0.44` 提亮至 `0.58`，增强可读性。
- [x] 补充 `@media (prefers-reduced-transparency: reduce)` 与 `@media (prefers-contrast: more)` 无障碍降级规则。
- [x] `index.html` 移除 `user-scalable=no, maximum-scale=1.0` 以支持系统级缩放。
- [x] 已确认 `js/app.js` 中无 `if (false)` 死分支代码，并将分类拖拽排序拆分至 `js/drag-sort.js`。
- [x] Tailwind（`3.4.17`）与 Lucide（`0.460.0`）已本地化至 `vendor/`，支持完全离线运行与 Android APK 打包。
- [ ] 待优化：为 `.cup-size-pill`、`.search-clear`、排序箭头等小控件补充透明热区至 `44×44pt`。
- [ ] 待优化：弱化卡片内部次要橙色元素，使品牌 Tint 更聚焦于主操作按钮。

---

## 6. 官方参考入口

- [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines)
- [Materials（材质规范）](https://developer.apple.com/design/human-interface-guidelines/materials)
- [Layout（布局与层级）](https://developer.apple.com/design/human-interface-guidelines/layout)
- [Adopting Liquid Glass（适配指南）](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass)
- [Applying Liquid Glass to custom views（SwiftUI API）](https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views)
