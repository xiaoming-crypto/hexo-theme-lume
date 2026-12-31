# Changelog

Lume 的版本号按里程碑与功能演进递增。第一个公开版本为 `0.13.0`。

## 2.1.4 — 2026-12-31

修复提示框标题对齐与短页面页脚悬空问题，并优化 404 页面垂直居中布局：

- **Callout 提示框图标与标题对齐修复**：[scripts/filters.js](scripts/filters.js) 将提示框标题标签由 `<p class="callout__label">` 改为 `<div class="callout__label">`，避免命中 `.post-body p` 段落间距；[source/css/lume.css](source/css/lume.css) 同步提升 `.callout .callout__label` 选择器权重并补齐 `line-height: 1.3`，彻底解决图标偏下与标题下方留白过大问题。
- **全站粘底页脚（Sticky Footer）与 404 垂直居中**：为 `body` 启用纵向 Flex 布局与 `min-height: 100vh / 100dvh`，`#main` 设置 `flex: 1 0 auto; width: 100%`，`.site-header` 与 `.site-footer` 设置 `flex-shrink: 0`，彻底修复 404、短标签页、短分类页、单月归档及短独立页中页脚悬在屏幕中间的问题；同时在 `lume-pages.css` 为 `body.layout-404` 启用主内容区垂直居中并复位 `@media print` 下的 `body` 高度，防止打印产生多余空白页。

## 2.1.3 — 2026-12-29

新增克制单槽位 Google AdSense 支持，并修复单栏目录按钮、专注模式、代码块中文字体与移动端抽屉跳转残影：

- **Google AdSense 克制单槽位集成**：新增 `adsense` 配置项（默认关闭）、[layout/_partial/head.ejs](layout/_partial/head.ejs) 审核 `<meta>` 与可索引页异步脚本、[layout/_partial/adsense.ejs](layout/_partial/adsense.ejs) 文末极简卡片槽位（位于延伸阅读与评论区之间，支持单篇 `ads: false` 关闭、专注模式保持可见、未填充/打印自动隐藏），以及 [source/js/app.js](source/js/app.js) 中 PJAX 安全的 `IntersectionObserver` 懒加载 `initAdSense()`。
- **单栏目录按钮与专注模式适配**：修复 [source/css/lume.css](source/css/lume.css) 中 `lume-ext.css` 异步加载覆盖 `<= 900px` 规则导致单栏默认隐藏右下角目录按钮（`.toc-fab`）的问题；无侧栏目录的文章及 `<= 900px` 单栏视口自动隐藏专注阅读按钮并同步退出 `is-reading-focus`。
- **代码块中文排印优化**：为 `--font-mono` 补齐无衬线中文字体回退栈（避免 Windows 回退宋体），并将代码注释调整为正体显示。
- **移动端菜单「随便逛逛」残影修复**：`navigateTo()` 与抽屉内 `[data-random-post]` 强制立即关闭菜单并彻底清理内联 `transform`/`opacity` 与遮罩层，消除 PJAX / View Transitions 跳转时的半透明抽屉残影。

## 2.1.2 — 2026-12-29

升级内置 Twikoo 评论前端至 `2.0.23`，优化 CDN 回退与 Twikoo 2.x 兼容性：

- **Twikoo 前端升级至 `2.0.23` 与按需选包**：[source/js/app.js](source/js/app.js) 中 `loadTwikooScript(cdn, envId)` 升级默认版本至 `2.0.23`；对 HTTP/HTTPS 自建或 Vercel 后端（`envId` 以 `http(s)://` 开头）自动加载精简版 `twikoo.min.js`（省去未使用的 CloudBase SDK），腾讯云云开发环境继续自动加载 `twikoo.all.min.js`。
- **替换失效备用 CDN**：移除已不可达的 `cdn.staticfile.org` 源，改为 `cdn.jsdelivr.net` → `s4.zstatic.net` → `unpkg.com` 三级回退链。
- **Twikoo 2.x 无障碍补丁兼容**：`patchTwikooDom` 输入框选择器扩展为 `textarea.tk-textarea__inner, textarea.el-textarea__inner`，兼容 Twikoo 2.0 移除 Element UI 后的 DOM 结构。

## 2.1.1 — 2026-12-25

聚焦 **Lighthouse 12 全站四项满分（Performance / Accessibility / Best Practices / SEO）** 工程优化、音乐馆静态种子机制与界面细节修复：

- **渲染路径与主线程性能工程**：
  - [scripts/assets.js](scripts/assets.js) 升级为按路由拆分的构建期 CSS/JS 压缩管线（自动输出 `lume.css` 核心包与 `lume-{post,pages,music,friends,ext,print}.css` 分包），结合 `lume-ext.css` 延迟激活与 `content-visibility: auto`，显著压缩首屏关键路径体积。
  - 内置自托管 Latin Variable 字体（`Inter Variable`、`JetBrains Mono Variable`），移动端采用零延迟原生系统字体栈，桌面端（`>= 769px`）自动启用可变字体。
  - 重构 [source/js/app.js](source/js/app.js) 启动流程，彻底消除首屏初始化强制回流（Forced Reflow = 0），并将 `boot()` 拆分为 `rAF` + 细粒度宏任务切片。
- **音乐馆 Stale-While-Revalidate 静态种子与封面优化**：
  - [scripts/generators.js](scripts/generators.js) 在站点提供 `source/_data/music.json` 时自动生成 `/music.json`；[layout/_partial/music.ejs](layout/_partial/music.ejs) 与 [layout/_partial/capsule.ejs](layout/_partial/capsule.ejs) 支持首曲 SSR 直出与本地 WebP 首图；[source/js/music.js](source/js/music.js) 优先秒开同源种子并在用户交互时后台校验更新，移动端折叠歌单时延迟加载列表缩略图。
  - 新增 `400×400` 通用默认唱片封面 [source/img/music-cover.webp](source/img/music-cover.webp)；命中本地种子时自动改用 `dns-prefetch` 避免冗余 `preconnect`。
- **视觉布局修复与交互打磨**：
  - 恢复顶栏与移动端抽屉的「开往」入口，并支持导航激活态服务端渲染（`aria-current="page"`）。
  - 将休眠态 `.capsule.is-dormant` 隐藏规则移回核心 `lume.css`，修复非音乐页页脚下方出现无样式音乐胶囊的问题。
  - 将 `.friends-page` 容器样式迁入 `lume-friends.css` 并补全分类/标签/静态页的 `lume-pages.css` 加载，修复直接刷新时容器留白丢失。
  - [source/js/friends.js](source/js/friends.js) 友链动态优先复用本地头像并提供字母徽章回退，点击「换一批」升级为统一双行标题高度与真实平滑高度过渡。
  - 优化关于页「保持联系」卡片布局：保持与左侧「关于我」底部齐平，同时卡片内条目紧凑排布不再分散。
- **QA 门禁扩展**：[tools/qa.mjs](tools/qa.mjs) 同步支持校验分包后 CSS 完整性与 `lume-ext.css` 异步加载规范。

## 2.1.0 — 2026-12-14

全面重塑为**极简编辑出版（Minimalist Editorial）**视觉体系，大幅精简重度干扰特性，并补全现代 Web 稳定性与构建期性能工程：

- **极简编辑视觉系统与克制交互**：
  - 确立 Warm Porcelain（`#f8f8f6` / `#fcfcfb`）与 Obsidian Ink（`#0b0b0d` / `#141417`）双色系统，搭配深钴蓝（`#1f56d8` / `#6b9eff`）克制点缀；顶栏/页脚升级为自适应单色几何 SVG 徽标。
  - 彻底移除黑幕开屏动画与合成鼓点（`intro.ejs`）、未启用的 Giscus / Waline 评论分枝、卡片悬停窥视（`peek`）、首屏滚轮吸附（`heroSnap`）、主题切换波纹与弹窗 Toast、纸屑特效（`confetti`）、右键菜单、`mainTone` 主色提取与空白统计占位。
  - 全站音乐胶囊默认进入 `is-dormant` 休眠态且首页不预请求接口，仅在 `/music/` 主动触发播放后随音频浮现；文章正文默认隐藏重复封面图（`post.showCover: false`，支持单篇 front-matter `cover_in_post: true` 显式开启）。
- **跨平台排版、布局对称与细节精修**：
  - 按单样式表规范异步加载 `Inter` 与 `JetBrains Mono` 可变字体，配合 `text-autospace: normal` 与中文字重阶梯；正文表格首列/表头禁止异常折行。
  - 桌面端侧边目录升级为三级手风琴自动折叠（仅当前章节 `.is-branch-open` 展开）；修复单向文章翻页（`.post-nav--single`）、移除禁用态分页按钮、友链按数目自适应 2/3 列避免孤卡。
- **首页「精选作品」策展与现代 Web 稳定性**：
  - 首页新增可配置的 `projects` 精选作品策展带（三列紧凑卡片，移动端单列折叠）。
  - `[data-reveal]` 收口至 `@media (prefers-reduced-motion: no-preference)` 并在减弱动效模式禁用 `::view-transition-*`；加固 PJAX `#main` 校验、残留过渡类名清理与焦点自动路由；新增 Twikoo 跨页 `commentSessionId` 会话隔离与防抖；样式表清理遗留变量别名并统一升级为 `oklab` 色彩混合；修复非首页 `canonical` / `og:url` 残留 `index.html` 与 `CollectionPage` JSON-LD 判定。
- **按需拆包、构建期压缩与 QA 扩展**：
  - 将 `extras.js` 拆分为核心壳层 + 按路由按需加载的 `source/js/music.js` 与 `source/js/friends.js`（含友链头像加载失败兜底）。
  - 新增零依赖构建期过滤器 [scripts/assets.js](scripts/assets.js)（在 `after_generate` 自动压缩 CSS 与 JS），并将 [tools/qa.mjs](tools/qa.mjs) 扩展为 14 项检查（新增压缩后 JS 语法、构建后 CSS 完整性、全站 SEO / JSON-LD 与本地 `/img/` 完整性验证），同时更新 `tools/sync.mjs` 自动跳过 `.github` 目录。

## 2.0.1 — 2026-12-14

- **开屏动画音效收口为纯正 Netflix 双拍低频鼓点**：重构 `createIntroSynth()`，移除流星风声、高音和弦与钟琴，聚焦「TA—DUM」两声拖长低频鼓点（双阶段低通暗场 `2.2s` 脉冲混响 + 次低频下潜 + D2/A2 低频余韵延伸，自然退场时保留 `0.48s` 平滑余尾）。
- **极简开屏 HUD**：移除开屏底部独立的音效开关与提示按钮，保持 `motion.introSound: true` 默认开启自动触发；无手动点击解锁，若浏览器严格拦截未交互页面的自动播放则静默关闭 `AudioContext`。
- **README 文档重构**：按 `Lume 2.0.1` 架构重写主题仓库说明文档，系统整理设计体系、开屏动画与音效机制、全功能清单与工程化自检工具链。

## 2.0.0 — 2026-12-14

全面依据 Apple *Designing Fluid Interfaces*（WWDC 2018）与 **Apple Fluid Editorial** 视觉语言完成 **Lume 2.0** 整站重构：

- **色彩系统与光学排版体系重构**：
  - 确立 Porcelain Light（`#f5f5f7` 画布 / `#ffffff` 卡片）与 OLED True Black（`#000000` 画布 / `#1c1c1e` 层次表面）双色主题，品牌主色更新为 Apple Blue（`#0071e3` / `#2997ff`），配合 1px 半透描边、顶部高光与弥散投影。
  - 按字号分级配置字重、行高与字距（标题 `-0.02em` ~ `-0.03em`、正文近 `0`、小字正字距），全面启用 `tabular-nums` 等宽数字，消除 Windows 悬停 `transform` 触发的 ClearType 字体闪烁。
- **全站核心页面与建筑感精简**：
  - **首页 / 归档 / 分类 / 标签 / 关于**：取消旧版贴纸斜角、装饰胶带与首屏冗余按钮；新增 `library-nav.ejs` 实现归档/分类/标签无缝互切；重构双栏 `about.ejs` 对齐左右底部基线与双色浅/深色概览卡；重建紧凑两段式建筑感页脚并清理与右下角悬浮按钮重复的顶部返回按钮。
  - **文章深度阅读**：文章封面与正文阅读栏等宽对齐（标准 `720px` / 专注阅读 `820px`），移动端收口为单一右下角悬浮目录按钮与抽屉；代码块换行与复制按钮固定宽并采用图标原位交叉淡入；重做免责声明与折叠面板数学居中的几何 `+`/`×` 开关，并统一替换友链动态板块文案与刷新动画。
- **音乐馆（`/music/`）与 Apple Music 级歌词动效重构**：
  - 修复 PJAX 切入音乐馆时因缓存键与初始占位判断导致的桌面歌词卡在加载中的 Bug。
  - 移除蓝色小字歌词预览与重复曲目徽标；歌单/歌词卡片在桌面端与移动端均采用固定尺寸舞台 `.music-card__stage`（`[data-music-stage]`）与水平错位滑入交叉过渡，并强制长行歌词换行适配卡片宽高零跳动。
  - 引入 `LumeFluid.createSpring` 弹簧驱动歌词自动居中、帧同步推进与手动浏览 `.is-browsing` 即时解除景深模糊；按距离级别（`data-lyric-dist`）渐变透明度、微缩层级与阶梯模糊；移动端及触屏环境自动隐藏无效音量条并居中播控按钮。
- **流畅合成层过渡与 16:9 视觉系统对齐**：
  - 明暗主题切换升级为 GPU `View Transitions`（支持 `themeRipple` 圆形扩散或轻量 `theme-vt--fade` 交叉淡入淡出）并关闭全域节点过渡避免重排卡顿；PJAX 切页改用瞬时无闪烁滚动复位（`behavior: 'instant'`），消除返顶与视图切换并发掉帧。
  - 全站文章封面与文章设置指南同步升级为 **16:9（`1280×720`）Apple Keynote / SF Precision** 矢量视觉规范。

## 1.2.0 — 2026-12-11

围绕苹果 *Designing Fluid Interfaces* 流体交互与 *Warm Fluid Editorial* 视觉工艺原则完成系统级重构：

- **统一弹簧物理与手势内核（`source/js/fluid.js`）**：新增零依赖 ES5 物理与顶层管理内核 `window.LumeFluid`，实现基于 `damping` + `response` 的 240Hz 子步进弹簧（含独立双轴 `createSpring2D`）、指数衰减动量投射、橡皮筋越界阻尼、时间窗指针速度采样、触发源 `transform-origin` 锚定、Top-Layer 离场过渡探测回退及轻量触觉反馈。
- **Warm Fluid Editorial 视觉与层级材质重构**：保留暖纸底色与 Lume 品牌橙适配现有手绘封面，深色模式转向沉稳暖墨灰（`#111116` / `#191922`）；以 1px 半透细线边框、顶部内高光与分层弥散投影替代卡通粗黑框、倾斜角度与装饰胶带；建立贴顶渐隐模糊边缘、分级半透毛玻璃表面与光学尺度字号/字距体系，并修复 `.tool--theme` 双图标竞态空白问题。
- **全站手势跟手、可中断性与零锁定时延**：
  - 移动抽屉（`mobile-nav`）、目录抽屉（`toc-drawer` 含握把）、音乐面板、底部 Toast 提示与灯箱均支持 1:1 指针拖拽、速度接力与阻尼/投射关闭；灯箱支持以光标为锚点缩放、平移橡皮筋与对称反向 FLIP 归位。
  - 搜索与打赏弹窗使用 `@starting-style` + `overlay` + `transition-behavior: allow-discrete`（附 `data-closing` 回退）并从触发按钮锚点展开；右键菜单以光标点击点为缩放原点并消除开合定时器竞态。
  - `nav` 胶囊、`toc` 指示条、`.lume-tabs` 分段滑块与 `<details>` 折叠全部改为可中途反向打断的弹簧驱动；移除搜索 130ms 节流（500 篇内即时同步）、代码复制 260ms 人为等待与 `initHeroSnap` 700ms 滚轮锁。
- **三路独立无障碍适配**：重构 `prefers-reduced-motion: reduce`（保留 0.16s 柔和淡入淡出及滚动边缘提示，移除破坏性全域 `0.001ms` 覆写），完善 `prefers-reduced-transparency: reduce`（含全站 backdrop/scrim 实色降级）并新增 `prefers-contrast: more` 高对比度规范。

## 1.1.1 — 2026-11-27

- **目录细节与长文锚点锁定**：移除 `.toc` 嵌套有序列表编号标记（`1. 2. 3.`）；改用滚动空闲防抖释放点击锁定（配合 `scrollend` 宽限与 3.5s 上限），彻底解决长文点击最后一个目录项时高亮先跳回上一标题再恢复的问题。
- **代码框与表格体验**：为代码块“换行”按钮新增图标与切换微动效；移除代码块误触发的黄色表格行悬停阴影，并移除 Markdown 正文表格的行悬停高亮。
- **暗色模式与移动端触控**：修复 `<details><summary>::after` 的 `＋` 在暗色悬停时消失的问题；移除友链页头部暗色模式左侧橙紫渐变底色；全站可交互元素关闭移动端点击半透明高光框（`-webkit-tap-highlight-color: transparent`）。
- **友链钓鱼动效**：改用无缝 `20px × 20px` 瓦片搭配 GPU `translate3d` 位移实现水波连续滚动，消除周期跳帧，并去掉钓鱼结果链接的下划线。

## 1.1.0 — 2026-11-27

本轮在保持 `v1.0.0` 手账美学的基础上，聚焦首页阅读效率、暗黑模式选区对比度及全站交互微动效的系统化打磨：

- **首页双列卡片文章流（`list.columns: 2`）**：新增 `.entries--grid` 双列网格布局，默认展现 16:9 顶置封面大图、悬浮角标序号、等高卡片与底部对齐标签栏，并在 `900px` 以下平滑回落为单列大图卡片；同时支持设置 `list.columns: 1` 一键切换回单列横排（分类与标签归档页继续保留单列横排以适配扫描阅读）。
- **暗黑模式文本选中高亮校准**：将暗色模式下 `::selection` 调整为深色半透琥珀底（`rgba(255, 164, 92, 0.36)`）配合高对比亮白前景色（`#fffdf9`），解决正文、引用与暗色代码块选中文字发灰/泛白看不清的问题。
- **全站 7 项交互与动画精细修复**：
  - **目录点击防闪跳**：在 `tocState` 增加滚动锁定与平滑滑块同步（`wheel`/`touchstart`/方向键即时释放），消除点击目录标题后高亮先回弹再切换的闪烁问题。
  - **归档年份间距优化**：加宽 `.archive-year` 左列并固定年份不换行等宽排版，彻底消除年份描边字与右侧文章列表帖边碰撞。
  - **音乐页与胶囊全面美化**：桌面端左侧 `.music-now` 与右侧 `.music-list-card` 实现等高拉伸；美化歌单行卡片悬停/选中态（橙黄渐变、左缘指示条、音频律动条与圆形播放标识，去除空时长圆点）；升级进度条/音量条实时填充轨（`--pct`）、立体圆形播控与胶囊右侧 `全部歌单` 药丸入口。
  - **标签云与分类动画统一零抖动**：在 `initReveal` / `revealAll` 首帧绘制后清除 `.is-instant` 恢复悬停过渡，为 `.tag-cloud` 补齐静止外层容器 `.tag-cloud__wrap` 并与分类卡片 `.term` 统一悬停曲线与形变，彻底消除靠近底部边缘的残影抖动。
  - **导航栏零延迟切换与关于页字重稳定**：点击顶栏导航在请求发起前即乐观推进 `.site-nav__pill`（`pointerdown` 即时预取），并在同级栏目切换时跳过 `startViewTransition` 阻塞；移除关于页 Quick Facts 倾斜角并常驻合成层，消除悬停时字体变细问题。

## 1.0.0 — 2026-11-26

经过 6 轮系统级打磨（`0.17.0` → `1.0.0`），Lume 正式发布 `1.0.0` 里程碑版本：实现全站 100% 中英双语国际化、扩展评论生态、完善文档体系并内置零依赖自动化质检与同步工具。

### 100% 国际化与多语言对齐

- 全量盘点并抽离全部 `layout/` 模板与 `source/js/app.js` / `source/js/extras.js` 中 102 处硬编码中文至 [zh-CN.yml](languages/zh-CN.yml) 与 [en.yml](languages/en.yml)，实现模板与脚本非注释行硬编码 UI 中文彻底清零。
- 统一补齐双语词条中的占位符（`%s`）与 ARIA 无障碍标签（面包屑、分页、文章导航、打赏弹层、右键快捷操作与音乐歌单切换）。

### 评论生态、文档与工程化工具

- 新增 **Waline**（v3）评论支持：支持按视口懒加载、`html[data-theme="dark"]` 暗色联动、主题配色 CSS 变量适配及无刷切页自动销毁实例（与 Twikoo / Giscus 并列）。
- 重写 [README.md](README.md) 消除过期双层 CSS 描述并系统梳理全功能特性，新增 [UPGRADE.md](UPGRADE.md) 覆盖从 `0.13.x–0.21.x` 升级到 `1.0.0` 的迁移要点。
- 新增零依赖工程脚本 [tools/qa.mjs](tools/qa.mjs)（JS 语法、CSS 平衡与令牌、i18n 对称性、硬编码扫描、`--site` 构建产物回归校验）与 [tools/sync.mjs](tools/sync.mjs)（双仓安全同步与 SHA-256 校验），并在 [package.json](package.json) 注册 `qa` / `sync` 脚本入口。

## 0.21.0 — 2026-11-26

这一轮聚焦动效系统分层、跨页导航体验重构与零偏移（CLS < 0.02）性能优化：梳理快响应微交互与手账弹簧物理的分工边界，补齐导航胶囊滑动、目录平滑跟随、渐进增强 View Transitions 以及构建期图片尺寸注入。

### 动效分层与交互细节

- 定义三层动效令牌（`--ease-snap` / `--ease-smooth` / `--ease-spring` 及对应时长），将高频功能微交互（搜索条目、代码块按钮、工具栏、分享/专注切换、选项卡、右键菜单等）切换为干脆响应的 Snap 曲线，将标志性手账弹簧保留给导航胶囊与品牌卡片/贴纸。
- 新增顶部桌面导航橙色胶囊滑动指示器（`.site-nav__pill`），随激活路由动态计算偏移并弹簧滑行，离开导航路由时优雅淡出。
- 为桌面侧边目录（`.post-aside__inner .toc`）新增高亮滑块 `.toc__indicator`，随阅读滚动平滑定位当前章节，并自动避开移动端目录与抽屉克隆。

### View Transitions 与性能零偏移

- 新增 `motion.viewTransitions` 配置，在支持且未开启 `prefers-reduced-motion` 的浏览器中基于 `document.startViewTransition` 实现独立命名区域过渡（保持顶部栏与音乐胶囊稳定不动，自动清理并发或与主题切换波纹互斥的过渡状态）。
- 升级防闪烁智能 Reveal：首屏与视口上方元素同步就位不闪烁，仅对折叠线以下元素启用懒触发与滚动兜底扫漏，并在显露后清除阶梯延迟避免悬停迟滞。
- 新增视口外及页面不可见时无限循环动画自动暂停机制（`IntersectionObserver` + `visibilitychange` + 面板展开门控），降低后台闲置功耗。
- 为封面图与专辑封面设置固定宽高比占位与微光骨架背景（并重启 Hero 与封面图 GPU 视差），同时在 [filters.js](scripts/filters.js) 中为站内本地图片（PNG/JPEG/GIF/WebP/SVG）于构建期自动解析并注入固有 `width` / `height` 属性。

## 0.20.0 — 2026-11-26

这一轮聚焦视觉设计系统精炼与样式架构重构：将双层样式表合并为单一分层原生 CSS，对齐 WCAG AA 对比度标准、统一矢量图标并补齐富文本排版与宽屏专注阅读模式。

### 架构合并与视觉校准

- 将原有的双层样式表 `main.css` 与 `pop.css` 合并重构为单一 8 层原生样式表 [lume.css](source/css/lume.css)（Tokens → Reset → Layout → Components → Pages → Motion → Dark → Responsive/Print），清除多处已废弃选择器和覆盖补丁，CSS 总体积由 193,290 B 压降至 121,140 B（降幅 37.33%）。
- 校准亮色/暗色模式下辅助文字（`--ink-soft`）、强调色文字（`--accent-text`）、主色/高饱和浅黄胶囊文字（`--on-accent` / `--on-bright`）的对比度，全面满足 WCAG AA（≥ 4.5:1），并统一度量数值的 `tabular-nums` 等宽数字排版。
- 新增 `lume_icon` 辅助函数，将各页面与组件中的功能性 Emoji 统一替换为圆角描边内联 SVG 图标（保留手账装饰贴纸），并更新 Callout SVG 图标。

### 富文本扩展与阅读聚焦

- 新增 Hexo 标签插件：`{% gallery [cols] %}` 多图画廊（同时支持正文中连续多图段落自动排版，点击直通灯箱）与支持分组同步的 `{% tabs [syncGroup] %}` 标签页组件。
- 补齐任务列表复选框、注脚列表与返回锚点高亮、表格斑马纹行悬停等长文细节样式。
- 文章页元数据栏新增「专注阅读 / 退出专注」切换（`sessionStorage` 跨页记忆，宽屏单栏聚焦正文并自动激活桌面悬浮目录抽屉，柔和减弱左下角音乐胶囊干扰）。

## 0.19.0 — 2026-11-26

这一轮聚焦长文深阅读体验、代码表达力与内容发现能力：在不增加普通文章首屏载荷的前提下，补齐图片灯箱、代码块 2.0、阅读导航及按需公式图表渲染。

### 代码块 2.0 与高亮配色

- 设计 Lume 专属明暗双套语法高亮 Token 配色，完整兼容 Hexo 原生 `highlight.js` 与 `PrismJS` 输出。
- 代码栏支持自动读取代码块 `figcaption` 文件名标签、`换行 / 取消换行` 切换与长代码块平滑折叠/展开（`code.collapseLines` / `code.collapseHeight`）；行号改用 CSS Counter 渲染，自动换行不漂移且复制内容不夹带行号。

### 图片灯箱与深度阅读

- 新增零依赖原生 `<dialog>` 图片灯箱（`.lume-lightbox`）：支持缩略图 FLIP 飞入动画、图注与页码计数、`← / →` 及移动端滑动切图、双击/按钮 2× 缩放与拖拽平移、`Esc` 快速关闭。
- 新增顶部文章阅读进度条（`.read-progress`）与移动端右下角悬浮目录按钮及抽屉（`.toc-fab` / `<dialog data-toc-drawer>`）。
- 文章元数据栏新增一键复制文章短链按钮；支持构建期同系列专栏导航（`series` / `series_order`）、列表置顶徽章（`sticky`）、可配置过时提醒（`post.outdatedDays`）与同标签/同分类加权相关文章推荐（`lume_related_posts`）。
- 数学公式（KaTeX）与流程图（Mermaid）采用零首屏成本按需懒加载，切换明暗主题时 Mermaid 图表自动重绘。

## 0.18.0 — 2026-11-26

这一轮围绕人因交互与无刷体验进行全面重构：收紧容易误触的默认交互边界，升级 PJAX 并发调度，并补齐上下文搜索高亮与原生对话框无障碍支持。

### 人因交互与无障碍

- 首页滚轮吸附（`motion.heroSnap`）与自定义右键菜单（`contextMenu.enable`）改为默认关闭、按需启用；开启自定义右键后支持按住 `Shift + 右键` 穿透使用浏览器原生菜单。
- 纸屑动效新增 `motion.confettiScope`（默认 `celebrate`），收束为仅在钓鱼成功、复制代码、打开打赏等正向瞬间触发，减少高频阅读时的视觉干扰。
- 明暗主题切换支持自动恢复「跟随系统（`auto`）」，并通过全局手账轻提示（Toast）反馈当前模式。
- 打赏弹层迁移至原生 `<dialog>` + `::backdrop`，提供原生焦点陷阱与 `Esc` 拦截关闭，切换支付方式时平滑过渡面板高度。

### 路由与搜索

- PJAX 路由改用 `AbortController` + 请求序号管理并发导航，连续快速点击不再被静默丢弃；新增 120ms 延迟显现的顶部 2.5px 加载细条、GA/Umami 虚拟 PV 上报与历史返回后二次滚动位置对齐。
- 搜索浮层 2.0：命中正文时截取并高亮关键词上下文片段（KWIC），支持 `/` 快捷呼出、索引加载中提示与 `localStorage` 最近搜索历史（可一键清空）。

## 0.17.0 — 2026-11-26

这一轮聚焦底座排雷、SEO 纠偏与首屏性能止血，补齐未落地配置项并消除升级缓存与死链隐患。

### 修复

- 修复首页 JSON-LD `SearchAction` 指向不存在的 `/search/` 路由死链问题，改为 `/?q={search_term_string}` 并在打开带 `?q=` 参数的 URL 时自动唤起搜索浮层。
- 修复 `<meta name="theme-color">` 写死旧版色值且不随用户切换主题同步的问题，改用 `#fff6e9` / `#171326` 并在明暗切换时实时同步。
- 修复评论开启 `twikoo.visitor` 后文章元数据栏未输出浏览量的问题，并限制评论数占位仅在 Twikoo 模式下输出。
- 修复页脚「逛一逛」固定写死 `/link/`、`/music/` 可能导致未启用站点产生 404 的问题，改为按实际页面与配置动态生成（新增 `footer.links` 自定义配置）。
- 移除会无条件注销站点所有 Service Worker 的残留逻辑，避免干扰自主配置的 PWA。
- 修复文章元信息胶囊因 `display: inline-flex` 覆盖 `[hidden]` 导致空计数占位显露的问题，并清除胶囊内残留的 `/` 分隔符。

### 优化与 SEO

- 文章 `BlogPosting` JSON-LD 补充 `wordCount`、`timeRequired`、`inLanguage` 与 `author.url`，`BreadcrumbList` 补齐中间分类层级。
- 分页与集合页补充 `rel="prev"` / `rel="next"` 与 `CollectionPage` JSON-LD，关于页补充 `ProfilePage` JSON-LD；新增原生 `manifest` 配置项与 `referrer` 元标签。
- 新增轻量索引 `posts.json` 供「随便逛逛」使用并排除当前页；音乐胶囊歌单在无本地缓存时改为页面空闲后懒加载。
- 主题 CSS/JS 资源追加 `?v=<version>` 版本查询参数，防止升级后命中旧缓存。

## 0.16.0 — 2026-11-26

移除文章与页面标题悬停时显示的 `#` 锚点符号，避免与标题首字及二级标题装饰竖条重叠，目录（TOC）与锚点跳转不受影响。

### 调整

- 隐藏 Hexo 自动插入的 `.headerlink` 锚点元素（`display: none`），清理 `main.css` 与 `pop.css` 中对应的 `#` 伪元素与悬停显示规则。

## 0.15.0 — 2026-11-26

这一轮为友链页钓鱼卡片补齐了展开与收起的平滑高度过渡动画，消除点击「抛竿」时的生硬跳变。

### 调整

- 友链钓鱼结果区（`.fishing__result`）改用动态测量起始/目标高度 + `requestAnimationFrame` 驱动 `height` 平滑展开与收起，动画结束后自动清理内联高度并恢复自适应。
- 结果卡片入场改用不外溢的 `fishing-win-in` 关键帧，并预留 2px 内边距余量，避免虚线边框在过渡裁剪时被削边。
- 连续快速点击「抛竿」时保留上一条结果并轻度降透明过渡，通过递增令牌打断旧动画，避免结果区先塌陷再弹开；同时完整尊重 `prefers-reduced-motion: reduce`。

## 0.14.0 — 2026-11-25

这一轮把阅读页的标题、封面和首页落点重新校了一遍，并修掉代码块在移动端被裁的问题。

### 调整

- 文章正文二级标题改为左对齐，装饰条从标题上方的横条改成标题文字前的竖条；竖条底端贴合首行基线，单行与多行标题都保持与第一行对齐。
- 首页「开始阅读」与滚轮吸附落到最新文章区时，顶部留白收紧为正常区块间距；锚点偏移改为读取目标的 `scroll-margin-top`，未设置的锚点仍沿用原来的 104px。
- 文章封面改为按容器填满裁切（`height: 100%` + `object-fit: cover`），16:9 图片不再被从底部截断。

### 修复

- 代码块被 Hexo 的 `table` 结构撑宽后，长命令行会被容器裁掉；改为块级铺满并让 `pre` 自己横向滚动。
- 页脚「Powered by Hexo · Lume」中的 Lume 链接改为指向主题仓库。

## 0.13.0 — 2026-11-25

首个开源版本，汇总此前 12 轮迭代的全部能力。

### 布局与页面

- 首页：贴纸手账首屏、巨型标题、贴纸统计、最新文章卡片。
- 文章详情：封面、面包屑、分类 kicker、meta（日期 / 更新 / 阅读时长 / 字数 / 评论数）、目录、代码块、Callout、版权框、打赏入口、上下篇、评论。
- 归档、分类列表、标签列表、友链、音乐、关于、404。
- 全局搜索浮层（`Ctrl / Cmd + K`），不单独生成搜索页。
- 桌面 1440×900 与 390px 双端适配，明暗两套主题。

### 交互与动效

- 站内无刷路由：预取、缓存、`history` 管理与滚动恢复。
- 统一弹簧曲线（`cubic-bezier`）驱动页面进出、卡片悬停、菜单、播放器与纸屑。
- 明暗主题切换：View Transitions 圆形扩散，降级为淡入淡出。
- 首屏视差、列表封面跟随光标的浮窗（peek）、滚动入场（reveal）。
- 移动端抽屉菜单，桌面端滚动态顶栏收起。

### 文章阅读

- 代码块复制按钮四段式反馈：待复制 / 复制中 / 已复制 / 失败，带旋转、回弹与抖动动效。
- 目录：滚动高亮（scrollspy）、锚点平滑滚动、无刷跳转。
- Callout（`> [!TIP]` 等）、表格自动包裹、图片懒加载与图注。
- 版权说明与打赏弹层（仅展示收款码，无任何支付接口）。

### 系统与集成

- 音乐胶囊 + 音乐页：Meting 歌单、备用接口、`localStorage` 缓存、跨路由不断播、专辑封面与音量记忆。
- 友链：分组卡片、站点截图悬停、钓鱼随机友文、Friend-Circle-Lite 朋友圈。
- 开往、随机文章、备案信息、社交链接。
- 评论：Twikoo / giscus，进入视口懒加载，支持评论数。
- 可选文章取色 API，按封面主色驱动文章局部强调色。
- SEO：canonical、Open Graph、Twitter Card、JSON-LD（BlogPosting / BreadcrumbList / WebSite）、RSS autodiscovery。
- 无障碍：跳转链接、可见焦点、ARIA 状态、键盘可用菜单与播放器，尊重 `prefers-reduced-motion`。
- 零依赖：EJS + 原生 CSS / JS，无打包器、无 Web Font。

### 修复

- 修正页脚社交外链属性被转义（`target` / `rel` 失效）导致外链未在新窗口打开的问题。
- 390px 首屏三个按钮改为等宽一行排列，避免第三个按钮独占整行造成视觉失衡。
- 文章封面图加载失败时自动隐藏空封面框，不再留下大块空白。
- 为 `html` 增加 `scrollbar-gutter: stable`，消除打开搜索 / 打赏弹层时滚动条消失导致的横向跳动。
- 页脚备案与版权信息在窄屏下按两列并排展示。

## 0.1.0 – 0.12.0 — 内部迭代

- 建立「奶油纸 + 葡萄墨 + 贴纸卡片」的视觉语言与两套配色。
- 完成全部页面模板、无刷路由、搜索索引生成器与 404 生成器。
- 打磨文章排版：标题装饰条、分隔线、Callout、代码块与目录。
- 补齐音乐、友链、钓鱼、朋友圈、开往与随机文章等玩法。
- 逐轮修复移动端页脚布局、友链悬停、打赏 tab 描边、弹层滚动跳动、代码复制反馈等细节。
