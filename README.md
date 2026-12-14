# Lume

> 一套遵循 **Apple Fluid Editorial** 美学、面向长文深阅读与物理流畅交互的 Hexo 主题。

Lume 2.0 采用 Apple 式精密克制的现代编辑设计：Porcelain Light（`#f5f5f7`）与 OLED True Black（`#000000`）双色空间、Apple Blue（`#0071e3` / `#2997ff`）语义强调色、1px 半透玻璃层与顶部高光、光学字距阶梯排版，以及基于 240Hz 子步进弹簧内核（[source/js/fluid.js](./source/js/fluid.js)）的全站可中断手势交互。

在完整视觉与交互质感之外，Lume 坚持**零前端构建依赖、零运行时框架开销**的设计原则：全站使用单一 8 层原生样式表 [lume.css](./source/css/lume.css) 与三段轻量 ES5 脚本，提供 PJAX + GPU View Transitions 路由、Search 2.0、代码块 2.0、原生 `<dialog>` 图片灯箱与专注阅读、按需懒加载 KaTeX / Mermaid、Twikoo / Giscus / Waline 三端评论、Apple Music 级同步歌词音乐馆与全站悬浮胶囊、友链发现以及 100% 中英双语支持。

- **版本**：`2.0.0`（从 `1.x` 或 `0.x` 升级请查阅 [UPGRADE.md](./UPGRADE.md)）
- **适配**：Hexo 7.x / 8.x，Node.js 18+
- **预览**：`npx hexo clean && npx hexo server` 后访问 `http://localhost:4000`
- **许可证**：[MIT](./LICENSE)

---

## 设计系统与流体动效架构

- **单一 8 层原生样式表（[source/css/lume.css](./source/css/lume.css)）**：按 `Tokens → Reset & Base → Layout Shell → Components → Pages → Motion → Dark Theme → Responsive & Print` 分层构建，确保主题层、组件层与响应式断点边界清晰。
- **内置 240Hz 弹簧物理引擎（[source/js/fluid.js](./source/js/fluid.js)）**：零依赖 ES5 物理与顶层弹层内核 `window.LumeFluid`，提供基于 `damping` + `response` 的单轴与双轴弹簧（`createSpring` / `createSpring2D`）、指数衰减动量投射、橡皮筋边界阻尼、指针速度采样、触发锚点 `transform-origin` 计算及 Top-Layer 离场回退。
- **三路独立无障碍轴与 WCAG AA 对比度**：明暗主题辅助文字、强调色文字、按钮前景色全面校准至 ≥ 4.5:1 对比度；完整实现 `prefers-reduced-motion: reduce`（保留轻柔淡入淡出，移除前庭刺激位移）、`prefers-reduced-transparency: reduce`（全站玻璃与遮罩实色降级）以及 `prefers-contrast: more` 高对比度规范。
- **合成层优先与 Windows 字体稳态**：主题切换通过 `document.startViewTransition`（波纹或轻量交叉淡入）在 GPU 合成层完成；交互悬停避免文字节点位移重栅格化，保证 Windows 桌面端字重稳定无闪烁。

---

## 核心特性

### 阅读体验与富文本
- **文章详情与阅读栏对齐**：16:9 文章封面与正文阅读栏等宽对齐（标准 `720px` / 专注阅读 `820px`），支持一键切换宽屏「专注阅读」、顶部阅读进度条（`.read-progress`）、侧边目录弹簧高亮滑块、移动端唯一悬浮目录抽屉（`.toc-fab` + `<dialog data-toc-drawer>`）、系列专栏折叠导航、延伸阅读推荐、置顶角标与可配置过时提醒。
- **代码块 2.0**：完整兼容 Hexo 原生 `highlight.js` 与 `PrismJS`，内建明暗双套语法高亮 Token；支持 `figcaption` 文件名胶囊、固定宽度不跳动的 `换行 / 取消换行` 切换、CSS Counter 无漂移行号、长代码块折叠/展开与图标交叉淡入复制回执。
- **原生 `<dialog>` 图片灯箱与多图画廊**：支持 `{% gallery [cols] %}` 与连续图片自动网格化，点击通过反向 FLIP 缩放动画进入原生灯箱，支持页码计数、图注、键盘导航、2× 光标锚点缩放与拖拽平移。
- **按需公式与图表**：声明 `math: true` 或包含 LaTeX 定界符时按需加载 KaTeX；包含 `mermaid` 代码块时懒加载 Mermaid 并随明暗切换自动重绘。
- **富文本扩展**：GitHub 风格 Callouts（`> [!TIP]` / `[!NOTE]` / `[!WARNING]` 等）、组间同步标签页 `{% tabs [syncGroup] %}`、几何居中 `<details>` 折叠面板、任务列表与注脚高亮。

### 音乐馆、友链与全站体验
- **Apple Music Studio 风格音乐馆与悬浮胶囊**：跨路由不断播音乐体验；`/music/` 桌面双栏配备固定高度舞台 `.music-card__stage`、水平错位交叉滑入切换、弹簧居中同步歌词、基于距离梯度（`0` / `1` / `2` / `far`）的光学景深模糊与手动滚轮浏览即时去模糊；桌面端保留完整音量滑块，移动/触屏端自动隐藏无效音量控件并居中播控按钮。
- **PJAX + View Transitions 无刷路由**：并发序号调度与悬停预取，支持命名视图区域过渡、瞬时无掉帧滚动复位以及浏览历史位置恢复。
- **Search 2.0 与全站发现**：本地构建 `/search.json` 与 `/posts.json`，支持 `Ctrl / Cmd + K` 与 `/` 唤起搜索浮层、正文上下文高亮（KWIC）及搜索历史；归档 / 分类 / 标签共用统一切换头（`library-nav.ejs`）；友链页支持分组展示、动态流换一批及水波随机漫游。
- **评论生态与紧凑建筑感页脚**：兼容 **Twikoo**、**Giscus** 与 **Waline**；页脚采用精炼双带横排结构，避免重复功能按钮并随全站动态配置自动裁剪外链与统计。

---

## 快速开始

1. 将主题放入站点 `themes/lume/` 目录：

   ```bash
   git clone https://github.com/xiaoming-crypto/hexo-theme-lume.git themes/lume
   ```

2. 修改站点根目录 `_config.yml`：

   ```yaml
   theme: lume
   language: zh-CN   # 可选 zh-CN 或 en
   ```

3. 安装必备渲染器与推荐插件：

   ```bash
   npm install hexo-renderer-ejs hexo-renderer-marked hexo-generator-archive --save
   ```

4. 在站点根目录创建 `_config.lume.yml` 覆盖默认配置（**不要直接修改 `themes/lume/_config.yml`**，以便后续平滑升级）。注意 Hexo 对 YAML 中的数组会拼接而非覆盖，配置 `menu`、`hero.lines`、`social` 等数组时请写完整列表。

5. 洁净构建并本地预览：

   ```bash
   npx hexo clean
   npx hexo server
   ```

---

## 页面准备

| 页面 | 路径 | Front-matter 配置 |
| --- | --- | --- |
| 归档 | `/archives/` | 安装 `hexo-generator-archive` 即可自动生成 |
| 分类 | `source/categories/index.md` | `title: 分类`、`type: categories`、`comments: false` |
| 标签 | `source/tags/index.md` | `title: 标签`、`type: tags`、`comments: false` |
| 关于 | `source/about/index.md` | `title: 关于`、`type: about`（支持 `avatar`/`name`/`role`/`bio`/`facts`/`skills`） |
| 音乐 | `source/music/index.md` | `title: 音乐馆`、`type: music`、`comments: false` |
| 友链 | `source/link/index.md` | `title: 友情链接`、`type: link`（友链数据放在 `source/_data/link.yml`） |
| 搜索 / 404 | `/search.json`、`/posts.json`、`/404.html` | 由主题 [generators.js](./scripts/generators.js) 自动生成（如站点已有 `source/404.md` 则不覆盖） |

---

## 配置速览

完整配置项与中文注释请参阅 [`_config.yml`](./_config.yml)。Lume 2.0 推荐起步配置：

```yaml
scheme: auto
accent: "#0071e3"
accentDark: "#2997ff"

color:
  textSelection: "#cde4ff"
  mainTone:
    enable: false

list:
  columns: 2
  showExcerpt: true
  showCoverPeek: true
  showReadingTime: true
  showThumb: true

code:
  lineNumbers: true
  wrap: false
  collapseLines: 22
  collapseHeight: 360

motion:
  pageTransitions: true
  viewTransitions: true
  reveal: true
  heroParallax: true
  heroSnap: false
  peek: true
  themeRipple: false
  confetti: false
  confettiScope: off
```

---

## 工程化与自动化自检

主题内置零依赖 Node.js（18+）质检与同步工具：

```bash
# 1. 校验主题自身：JS 语法、CSS 括号平衡与令牌、i18n 双语对称、硬编码中文清零、CHANGELOG 版本对齐
node tools/qa.mjs

# 2. 联动博客构建产物做全量回归校验（需先执行 hexo generate）
node tools/qa.mjs --site path/to/your-blog

# 3. 将主题仓安全镜像同步至博客站点的 themes/lume 并执行 SHA-256 校验
node tools/sync.mjs path/to/your-blog/themes/lume --dry-run
node tools/sync.mjs path/to/your-blog/themes/lume
```

也可在主题目录通过 `npm run qa` / `npm run sync -- <target>` 调用。

---

## 目录结构

```text
themes/lume/
├── _config.yml              # 主题默认配置
├── package.json             # 版本号与 qa / sync 脚本入口
├── README.md                # 使用文档
├── UPGRADE.md               # 版本升级迁移指南
├── CHANGELOG.md             # 版本更新日志
├── LICENSE
├── languages/
│   ├── zh-CN.yml            # 简体中文语言包
│   └── en.yml               # 英文语言包
├── layout/
│   ├── layout.ejs           # 全局壳、主题初始化、进度条、灯箱、目录抽屉、Toast
│   ├── index.ejs            # 首页（极简刊头 + 精选与双列文章流）
│   ├── post.ejs             # 文章详情（系列、延伸阅读、专注阅读、打赏、评论）
│   ├── page.ejs             # 通用页 / 分类 / 标签 / 关于 / 音乐 / 友链
│   ├── archive.ejs          # 年份归档
│   ├── category.ejs         # 分类列表
│   ├── tag.ejs              # 标签列表
│   ├── 404.ejs
│   └── _partial/
│       ├── head.ejs         # Meta / Canonical / OG / Twitter / JSON-LD
│       ├── header.ejs       # 磨砂顶栏、弹簧导航胶囊、工具按钮与手势抽屉
│       ├── footer.ejs       # 紧凑建筑感页脚（统计、分组导航、备案、版权）
│       ├── library-nav.ejs  # 归档 / 分类 / 标签统一切换段
│       ├── entry.ejs        # 文章列表卡片
│       ├── pagination.ejs
│       ├── about.ejs        # 关于页（状态卡、概览卡、简历、技能、社交）
│       ├── capsule.ejs      # 全局音乐悬浮胶囊
│       ├── music.ejs        # Apple Music Studio 音乐馆
│       ├── links.ejs        # 友链分组 / 随机漫游 / 友邻动态
│       ├── search.ejs       # Search 2.0 居中浮层
│       └── comments.ejs     # Twikoo / Giscus / Waline 挂载器
├── scripts/
│   ├── helpers.js           # 字数、阅读时长、摘要、相关文章、系列专栏、矢量图标
│   ├── filters.js           # Callouts、本地图片固有宽高注入、多图自动网格、外链安全
│   ├── generators.js        # search.json / posts.json / 404.html
│   └── tags.js              # {% gallery %} 与 {% tabs %} 标签插件
├── source/
│   ├── css/
│   │   └── lume.css         # 单一 8 层原生样式表（Tokens 至 Responsive/Print）
│   └── js/
│       ├── fluid.js         # 240Hz 物理弹簧、速度投射与 Top-Layer 管理内核
│       ├── app.js           # 路由与 VT、滚动编排、搜索、目录滑块、灯箱、代码块、评论
│       └── extras.js        # 音乐播放器与同步歌词、友链发现、取色、纸屑、右键菜单
└── tools/
    ├── qa.mjs               # 自动化质量与构建产物回归脚本
    └── sync.mjs             # 双仓安全同步与 SHA-256 校验脚本
```

---

## 浏览器支持与降级

- 完整支持现代 Chrome / Edge / Firefox / Safari。
- `document.startViewTransition`、`<dialog>`、`inert`、`animation-timeline: scroll()` 与外部 CDN 脚本均具备完整特征探测与渐进降级。
- 始终优先尊重系统级 `prefers-reduced-motion: reduce`、`prefers-reduced-transparency: reduce` 与 `prefers-contrast: more`。

---

## 许可证

本项目以 [MIT](./LICENSE) 协议开源。
