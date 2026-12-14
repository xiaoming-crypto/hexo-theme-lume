# Lume

> 一套遵循 **Minimalist Editorial × Fluid Motion** 美学、面向长文深阅读与物理流畅交互的零依赖 Hexo 主题（当前版本：`v2.1.0`）。

**Lume** 以克制的出版物排版与高精度工程细节为核心：Warm Porcelain（`#f8f8f6` / `#fcfcfb`）与 Obsidian Ink（`#0b0b0d` / `#141417`）双色空间、深钴蓝（`#1f56d8` / `#6b9eff`）克制点缀、`Inter` / `JetBrains Mono` 可变字体与中文光学混排、240Hz 子步进流体弹簧内核（[source/js/fluid.js](./source/js/fluid.js)），以及首屏直达内容的无干扰阅读体验。

主题坚持**零外部打包工具依赖、构建期自动瘦身与按需加载**：源码层面保持单一 8 层原生样式表 [source/css/lume.css](./source/css/lume.css) 与模块化 ES5 脚本，构建时通过内置过滤器 [scripts/assets.js](./scripts/assets.js) 自动压缩 CSS/JS 并只在对应页面懒加载 `music.js` 与 `friends.js`。

- **版本**：`2.1.0`（从 `2.0.x` 或 `1.x` 升级请参阅 [UPGRADE.md](./UPGRADE.md)，迭代细节见 [CHANGELOG.md](./CHANGELOG.md)）
- **环境要求**：Hexo `7.x` / `8.x`，Node.js `>= 18`
- **本地预览**：`npx hexo clean && npx hexo server` 后访问 `http://localhost:4000`
- **开源许可**：[MIT](./LICENSE)

---

## 核心特性总览

| 维度 | 核心能力说明 |
| --- | --- |
| **极简编辑视觉系统** | Warm Porcelain 浅色与 Obsidian Ink 深色双套独立调色盘；统一 `oklab` 色彩混合；异步按需加载 `Inter` + `JetBrains Mono` 可变字体，支持 `text-autospace` 中英文自动微距与全局 `tabular-nums` 等宽数字。 |
| **首页策展与对称版面** | 首页支持配置 `projects` 三列/两列精选作品策展带；Lead 杂志卡 + 双列/三列自适应网格；单向文章导航自动切换全宽（`.post-nav--single`），友链依数量智能切换 2/3 列避免孤儿卡片。 |
| **240Hz 流体物理引擎** | [fluid.js](./source/js/fluid.js) 提供 `damping` + `response` 单/双轴弹簧、动量投射、橡皮筋阻尼、时间窗指针速度采样与 Top-Layer `<dialog>` 弹层管理；覆盖导航胶囊、目录指示条、移动端抽屉、图片灯箱、折叠面板与标签切换。 |
| **深度阅读与目录** | 默认正文首屏直达（`post.showCover: false`，支持单篇 `cover_in_post: true` 显式开启）；`720px` 标准双栏与 `820px` 宽屏专注阅读；桌面目录三级手风琴按活跃章节自动展开，移动端单一悬浮目录抽屉。 |
| **代码与富文本** | **代码块 2.0**：兼容 `highlight.js` 与 `PrismJS`，支持 `figcaption`、固定宽 `换行/取消换行` 切换、CSS Counter 无漂移行号、超长代码折叠与图标淡入复制；内建 Callouts、`{% gallery [cols] %}`、FLIP 灯箱、`{% tabs %}`、按需懒加载 KaTeX 与 Mermaid。 |
| **音乐馆与按需加载** | 全站音乐胶囊默认 `is-dormant` 休眠且首页零网络请求，在 `/music/` 播放后自动激活伴随；**路由级拆包**：音乐引擎 [music.js](./source/js/music.js) 与友链引擎 [friends.js](./source/js/friends.js)（含头像失败兜底）仅在访问 `/music/` 或 `/link/` 时按需加载。 |
| **路由、评论与 SEO** | PJAX + View Transitions 渐进过渡（含中断清理与焦点迁移）；Twikoo 按视口懒加载与跨页会话防泄漏；精准输出 `WebSite` / `CollectionPage` / `BlogPosting` / `ProfilePage` 结构化数据与无冗余 `index.html` 的规范链接。 |
| **构建期压缩与 QA** | 内置 [scripts/assets.js](./scripts/assets.js) 于 `after_generate` 压缩构建产物 CSS/JS；14 项自动化检查 [tools/qa.mjs](./tools/qa.mjs)（涵盖压缩后 JS 语法、CSS 完整性、i18n 对称性、SEO/JSON-LD 与本地 `/img/` 完整性）。 |

---

## 快速开始

1. **安装主题**到 Hexo 站点 `themes/lume/` 目录：

   ```bash
   git clone https://github.com/xiaoming-crypto/hexo-theme-lume.git themes/lume
   ```

2. **启用主题**：编辑博客根目录 `_config.yml`：

   ```yaml
   theme: lume
   language: zh-CN   # 可选 zh-CN 或 en
   ```

3. **安装必要依赖**：

   ```bash
   npm install hexo-renderer-ejs hexo-renderer-marked hexo-generator-archive --save
   ```

4. **创建覆盖配置**：在博客根目录新建 `_config.lume.yml` 覆写配置项（**请勿直接修改 `themes/lume/_config.yml`**，以便后续平滑升级）。Hexo 对 YAML 数组采用拼接策略，覆写 `menu`、`hero.lines`、`projects`、`social` 等列表时请写完整数组。

5. **洁净构建与预览**：

   ```bash
   npx hexo clean
   npx hexo server
   ```

---

## 页面准备

| 页面 | 访问路径 | 创建位置与 Front-matter |
| --- | --- | --- |
| 归档 | `/archives/` | 安装 `hexo-generator-archive` 后自动生成 |
| 分类 | `/categories/` | `source/categories/index.md`：`title: 分类`、`type: categories`、`comments: false` |
| 标签 | `/tags/` | `source/tags/index.md`：`title: 标签`、`type: tags`、`comments: false` |
| 关于 | `/about/` | `source/about/index.md`：`title: 关于`、`type: about`（支持配置 `about` 信息卡） |
| 音乐馆 | `/music/` | `source/music/index.md`：`title: 音乐馆`、`type: music`、`comments: false` |
| 友链 | `/link/` | `source/link/index.md`：`title: 友情链接`、`type: link`（数据写入 `source/_data/link.yaml`） |
| 索引与 404 | `/search.json`、`/posts.json`、`/404.html` | 由 [scripts/generators.js](./scripts/generators.js) 自动生成（若站点已有 `source/404.md` 则保留站点版本） |

---

## 核心配置示例（`_config.lume.yml`）

完整默认配置与中文注释请参阅 [主题默认 `_config.yml`](./_config.yml)。常用起步配置如下：

```yaml
scheme: auto
accent: "#1f56d8"
accentDark: "#6b9eff"

color:
  textSelection: "#d8e6ff"

projects:
  - name: Hexo Theme Lume
    tag: 开源主题
    desc: 自研极简编辑风 Hexo 设计系统，内置 240Hz 物理弹簧内核与双语排印。
    url: https://github.com/xiaoming-crypto/hexo-theme-lume

list:
  columns: 2
  showExcerpt: true
  excerptLength: 140
  showReadingTime: true
  showThumb: true

post:
  showCover: false
  showToc: true

code:
  lineNumbers: true
  wrap: false
  collapseLines: 22
  collapseHeight: 360

comments:
  enable: true
  lazyload: true
  twikoo:
    envId: "https://twikoo.example.com"
    region: "ap-shanghai"
    lang: "zh-CN"

motion:
  pageTransitions: true
  viewTransitions: true
  reveal: true
  heroParallax: true
```

---

## 工程化自检与双仓同步

主题内置零依赖 Node.js（18+）质检与安全同步脚本：

```bash
# 1. 校验主题自身（ES5 语法、CSS 括号匹配与核心令牌、zh-CN/en 词条对称性、模板零硬编码中文、版本对齐）
node tools/qa.mjs

# 2. 联动博客构建产物做全站 14 项回归检查（需先在站点目录执行 hexo generate）
node tools/qa.mjs --site path/to/your-blog

# 3. 安全同步主题源码到目标目录并校验 SHA-256 零差异（自动跳过 .git / .github / node_modules）
node tools/sync.mjs path/to/target --dry-run
node tools/sync.mjs path/to/target
```

也可直接在主题目录运行 `npm run qa` 与 `npm run sync -- <target>`。

---

## 目录结构

```text
themes/lume/
├── _config.yml              # 主题默认配置
├── package.json             # 版本号与 qa / sync 脚本入口
├── README.md                # 主题使用与架构说明
├── UPGRADE.md               # 版本升级迁移指南
├── CHANGELOG.md             # 版本迭代日志
├── LICENSE
├── languages/
│   ├── zh-CN.yml            # 简体中文语言包
│   └── en.yml               # 英文语言包
├── layout/
│   ├── layout.ejs           # 全局骨架、无闪烁主题脚本、进度条、灯箱、目录抽屉、Toast
│   ├── index.ejs            # 首页（刊头、精选作品策展带与双列卡片流）
│   ├── post.ejs             # 文章页（系列导航、延伸阅读、专注阅读、打赏、评论）
│   ├── page.ejs             # 通用页面与各功能页入口分发
│   ├── archive.ejs          # 年份归档
│   ├── category.ejs         # 分类汇总
│   ├── tag.ejs              # 标签云汇总
│   ├── 404.ejs
│   └── _partial/
│       ├── head.ejs         # Meta / Canonical / Open Graph / Twitter / JSON-LD
│       ├── header.ejs       # 磨砂顶栏、单色 SVG 徽标、弹簧导航胶囊与抽屉菜单
│       ├── footer.ejs       # 紧凑两段式建筑感页脚（统计、导航列、备案与版权）
│       ├── library-nav.ejs  # 归档 / 分类 / 标签统一顶部分段导航
│       ├── entry.ejs        # 文章列表卡片
│       ├── pagination.ejs
│       ├── about.ejs        # 关于页（状态名片、概览数据卡、正文、技能矩阵、社交链接）
│       ├── capsule.ejs      # 按需激活的全站底部音乐悬浮胶囊
│       ├── music.ejs        # Apple Music Studio 双栏音乐馆
│       ├── links.ejs        # 友链分组、友邻动态与随机发现
│       ├── search.ejs       # Search 2.0 模态搜索框
│       └── comments.ejs     # Twikoo 懒加载挂载器
├── scripts/
│   ├── helpers.js           # 字数、阅读时长、摘要、相关文章、系列专栏、内联 SVG 图标
│   ├── filters.js           # Callouts、本地图片固有宽高注入、多图自动网格、外链安全处理
│   ├── generators.js        # /search.json、/posts.json、/404.html 自动生成器
│   ├── tags.js              # {% gallery %} 与 {% tabs %} 标签插件
│   └── assets.js            # after_generate 阶段零依赖 CSS / JS 构建期压缩器
├── source/
│   ├── css/
│   │   └── lume.css         # 单一 8 层原生样式表（Tokens 至 Responsive/A11y/Print）
│   └── js/
│       ├── fluid.js         # 240Hz 弹簧物理、指针速度投射与 Top-Layer 弹层内核
│       ├── app.js           # PJAX/VT、三级折叠目录跟踪、代码块、灯箱、搜索、Twikoo 生命周期
│       ├── extras.js        # 核心扩展（随机一文、折叠面板、打赏弹层、按需脚本懒加载器）
│       ├── music.js         # 按需加载：音乐播放器、胶囊与弹簧同步歌词引擎
│       └── friends.js       # 按需加载：友链动态、随机发现、站点截图与头像失败兜底
└── tools/
    ├── qa.mjs               # 14 项自动化质量与站点构建产物检查脚本
    └── sync.mjs             # 主题源码安全同步与哈希校验脚本
```

---

## 浏览器兼容性与优雅降级

- 全面兼容现代 **Chrome / Edge / Firefox / Safari**（桌面端与移动端）。
- `document.startViewTransition`、`<dialog>`、`inert`、`animation-timeline: scroll()`、`oklab` 色彩混合及按需脚本均配备特征探测与无错降级；全面适配 `prefers-reduced-motion`（包含 Scroll-Reveal 与 View Transitions）、`prefers-reduced-transparency`、`prefers-contrast` 与 `forced-colors`。

---

## 许可证

本项目以 [MIT](./LICENSE) 协议开源。
