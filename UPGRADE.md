# Lume 升级指南（升级至 2.1.0）

本文档汇总了升级至 `Lume 2.1.0`（以及从 `1.x` / `0.x` 迁移）的配置调整与核对清单。

---

## 从 2.0.x 升级到 2.1.0

`2.1.0` 完成了**极简编辑出版体系重构、未启用冗余功能裁撤、首页作品策展及按需模块拆包 + 构建期压缩**：

### 1. 已移除的配置与模板模块

为降低运行时开销与维护负担，以下历史关闭状态的功能已彻底移除（若站点 `_config.lume.yml` 仍保留相关字段可一并删除，不影响正常解析）：

- **模板与动效开关**：移除了 `layout/_partial/intro.ejs` 及 `motion.intro`、`motion.introSound`、`motion.peek`、`motion.heroSnap`、`motion.themeRipple`、`motion.confetti`、`motion.confettiScope`。
- **交互与外观枝节**：移除了 `contextMenu` 自定义右键菜单、`color.mainTone` 图片主色提取、`list.showCoverPeek`、空白 `analytics.google`/`umami` 占位及顶栏 `.tool--travelling` 重复入口（页脚开往入口保持保留）。
- **评论统一收口**：`comments` 统一使用 **Twikoo**（移除未使用的 Giscus 与 Waline 分枝）。

### 2. 正文头图策略、首页精选作品与模块拆分

- **文章正文默认不重复头图**：`post.showCover` 默认调整为 `false`；仅当某篇长文确有插图展示需求时，可在文章 front-matter 中显式添加 `cover_in_post: true`。
- **首页「精选作品 / Projects」**：支持在 `_config.lume.yml` 配置 `projects` 数组（每项含 `name`、`tag`、`desc`、`url`），渲染在刊头与最新文章之间。
- **新增脚本文件**：升级时需完整同步新增的 [scripts/assets.js](scripts/assets.js)、[source/js/music.js](source/js/music.js) 与 [source/js/friends.js](source/js/friends.js)（`sync.mjs` 已自动跳过 `.github` 目录）。

### 3. 升级后验证

在博客根目录执行洁净构建与 14 项全站回归检查：

```bash
npx hexo clean
npx hexo generate
node themes/lume/tools/qa.mjs --site .
```

---

## 从 1.x 升级到 2.0.0

`2.0.0` 是围绕 **Apple Fluid Editorial** 美学与物理动效体系完成的一次主版本升级：

### 1. 默认色彩体系与品牌视觉切换

- `scheme` 默认随系统自适应，浅色表面转向 Porcelain Light（`#f5f5f7` / `#ffffff`），深色转向 OLED True Black（`#000000` / `#1c1c1e`）；默认强调色由橙色调更换为 Apple Blue（`accent: "#0071e3"`、`accentDark: "#2997ff"`），`color.mainTone.enable` 默认保持关闭（`false`）。
- **迁移影响**：如果站点 `_config.lume.yml` 仍保留了旧版 `#f5822a` 或 `把折腾` 等手账风格配置，建议同步更新配色与 `hero` 文案以匹配新版页面气质；如需保留个人主题色，可继续在 `_config.lume.yml` 覆盖 `accent` 与 `accentDark`。

### 2. 新增物理引擎脚本 `source/js/fluid.js` 与模块化结构调整

- 主题模板现按顺序延迟加载 `fluid.js` → `extras.js` → `app.js`，并引入 `layout/_partial/library-nav.ejs` 统一渲染归档、分类、标签的顶部切换段。
- **迁移影响**：升级时请通过 `git pull` 或 `node tools/sync.mjs <blog>/themes/lume` 完整同步主题目录，切勿漏掉新增的 `source/js/fluid.js` 与 `layout/_partial/library-nav.ejs`。资源 URL 已自动附带 `?v=2.0.0` 版本查询参数以刷新旧版缓存。

### 3. 音乐馆、页脚与文章阅读布局调整

- **音乐馆（`/music/`）**：移除了封面下方蓝色小字歌词预览 `[data-music-lyric-mini]`，并将歌单与歌词面板收口至固定尺寸的 `.music-card__stage` 容器；桌面端保留音量滑块，移动/触屏端默认隐藏 `.music-now__vol` 与 `.capsule__vol`。
- **文章封面与移动端目录**：文章页封面最大宽度对齐正文阅读栏，移动端仅保留右下角悬浮目录按钮与抽屉；文章封面建议统一采用 `16:9`（如 `1280×720`）高对比构图。
- **紧凑页脚**：移除了 `.footer__actions` 内与全站工具重复的「回到顶部 / 随便逛逛 / RSS」按钮，若依赖旧自定义选择器做页脚覆写需同步调整。

### 4. 静态内容建议同步核对

- 推荐移除独立页面（`source/link/index.md`、`source/copyright/index.md`、`source/privacy/index.md` 等）Markdown 小标题前的 Emoji 前缀，使全站保持统一纯文字语义排版。
- 升级后请在博客根目录依次执行 `npx hexo clean && npx hexo generate` 与 `node themes/lume/tools/qa.mjs --site .` 确认构建产物零异常。

---

## 早期版本迁移（0.13.x – 0.21.x → 1.0.0）

---

## 升级前检查清单

1. 确保你始终通过站点根目录的 `_config.lume.yml` 覆写配置，而没有直接改动 `themes/lume/` 内部文件；若曾直接修改主题源码，请先备份自定义补丁。
2. 确保 Node.js 版本 ≥ `18`，Hexo 版本 ≥ `7.0.0`。
3. 如使用主题源码同步工作流，可在替换或拉取新版主题后先执行 `npx hexo clean` 清除 Hexo 旧缓存（`db.json` 与 `public/`）。

---

## 破坏性变更与重要调整

### 1. 样式文件合并为单一 `lume.css`（`0.20.0` 起）

- 原先分拆加载的 `source/css/main.css` 与 `source/css/pop.css` 已合并并重构为单一 8 层原生样式表 [source/css/lume.css](./source/css/lume.css)，同时清除了废弃选择器。
- **迁移影响**：
  - 模板中只再加载 `/css/lume.css?v=<version>`，不要再注入对 `main.css` 或 `pop.css` 的自定义 preload/引用或覆盖脚本。
  - 如果你通过 Hexo Injector 注入自定义样式覆盖 Lume 默认变量，请将选择器挂载于 `:root` / `html[data-theme="dark"]` 并在 `lume.css` 之后加载。
  - 若站点部署了 CDN / Nginx 强缓存或 Service Worker，发布 `1.0.0` 后请确保刷新旧版 CSS/JS 缓存（主题默认使用 `?v=1.0.0` 查询参数自动破坏浏览器缓存）。

### 2. 人因交互边界收紧（`0.18.0` 起）

以下原本默认全局生效的强干预交互改为默认关闭或收束触发范围：

- **首屏滚轮吸附（`motion.heroSnap`）**：默认值由开启调整为 `false`。若习惯保留轻滑自动吸附到 `#latest` 的行为，请在 `_config.lume.yml` 中显式设置：

  ```yaml
  motion:
    heroSnap: true
  ```

- **自定义右键菜单（`contextMenu.enable`）**：默认值调整为 `false`（恢复浏览器原生右键菜单）。若需要开启，请显式设置 `contextMenu.enable: true`（桌面端按住 `Shift + 右键` 可临时穿透回原生菜单）。
- **点击纸屑范围（`motion.confettiScope`）**：新增开关，默认值为 `celebrate`（仅在友链钓鱼成功、复制代码/短链与打开打赏时触发）。如需恢复全站每次点击都撒纸屑，可设为 `confettiScope: all`。

### 3. 100% 国际化与自定义语言包（`1.0.0`）

- 模板与 `source/js/*.js` 中全部界面文案均已抽取至 `languages/zh-CN.yml` 与 `languages/en.yml`。
- 如果你在主题之外维护了第三方语言文件（如 `ja.yml` / `zh-TW.yml`），请对照最新的 [languages/zh-CN.yml](./languages/zh-CN.yml) 补齐 `nav.*`、`a11y.*`、`theme.*`、`home.*`、`stats.*`、`pager.*`、`reward.*`、`ctx.*` 等新增键。

---

## 新增可选配置项（按需添加到 `_config.lume.yml`）

```yaml
# 1. 代码块 2.0
code:
  lineNumbers: true
  wrap: false
  collapseLines: 22
  collapseHeight: 360

# 2. 按需数学公式与流程图（普通文章 0 KB 额外加载）
math:
  enable: true
mermaid:
  enable: true

# 3. 系列专栏、时效提醒与延伸阅读
post:
  related:
    enable: true
    count: 3
  outdatedDays: 365

# 4. 渐进增强 View Transitions
motion:
  viewTransitions: true

# 5. 新增 Waline 评论支持（可选 twikoo / giscus / waline）
comments:
  provider: waline
  waline:
    serverURL: "https://waline.example.com"
    lang: "zh-CN"
```

---

## 升级后验证步骤

1. 更新主题代码至 `v1.0.0`（或通过 `node tools/sync.mjs <blog>/themes/lume` 同步）。
2. 在博客根目录执行洁净构建：

   ```bash
   npx hexo clean
   npx hexo generate
   ```

3. 运行自动化 QA 脚本确认站点产物完整、双语词条对称且无旧样式残留：

   ```bash
   node themes/lume/tools/qa.mjs --site .
   ```

4. 本地运行 `npx hexo server` 抽检首页、归档、友链、关于、文章长文（含代码块/灯箱/目录）的明暗双色显示后即可部署上线。
