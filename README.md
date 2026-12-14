# Lume

> 一套遵循 **Apple Fluid Editorial** 美学、面向长文深阅读与物理流畅交互的零依赖 Hexo 主题（当前版本：`v2.0.1`）。

**Lume** 采用 Apple 式精密克制的现代编辑设计语言：Porcelain Light（`#f5f5f7`）与 OLED True Black（`#000000`）双色空间、Apple Blue（`#0071e3` / `#2997ff`）语义强调色、1px 半透玻璃层与顶部内高光、光学字距阶梯排版、240Hz 子步进流体弹簧内核（[source/js/fluid.js](./source/js/fluid.js)），以及自带 Web Audio 合成低频鼓点音效的影院级开屏序列（[layout/_partial/intro.ejs](./layout/_partial/intro.ejs)）。

主题坚持**零前端打包构建依赖、零运行时框架开销**：仅依靠单一 8 层原生样式表 [source/css/lume.css](./source/css/lume.css) 与三段轻量 ES5 脚本运行，开箱即用。

- **版本**：`2.0.1`（从 `1.x` 或 `0.x` 升级请参阅 [UPGRADE.md](./UPGRADE.md)，迭代细节见 [CHANGELOG.md](./CHANGELOG.md)）
- **环境要求**：Hexo `7.x` / `8.x`，Node.js `>= 18`
- **本地预览**：`npx hexo clean && npx hexo server` 后访问 `http://localhost:4000`
- **开源许可**：[MIT](./LICENSE)

---

## 核心特性总览

| 维度 | 核心能力说明 |
| --- | --- |
| **视觉与排版** | Porcelain Light 与 OLED True Black 双套色板；标题/正文/小字三级光学字距；全局 `tabular-nums` 等宽数字；16:9 封面与正文栏等宽对齐；Windows ClearType 悬停零闪烁。 |
| **开屏动画与鼓点音效** | 首次会话访问、`Ctrl+F5` 或清缓存强刷时触发 6 层影院级开屏（光谱光柱、水平光束、SVG 彗星弧光与星芒、玻璃徽章）；默认开启零外部音源 Web Audio 合成器，呈现实感饱满的「TA—DUM」两声拖长低频鼓点；PJAX 切页、普通刷新与 `prefers-reduced-motion` 自动跳过，点击/滚轮/`Esc` 即刻退场并平滑淡出音频。 |
| **240Hz 流体物理引擎** | [fluid.js](./source/js/fluid.js) 提供 `damping` + `response` 单/双轴弹簧、动量投射、橡皮筋阻尼、时间窗指针速度采样与 Top-Layer 弹层管理；覆盖导航胶囊、目录指示条、移动端/目录抽屉、图片灯箱、折叠面板与标签切换。 |
| **深度阅读体验** | `720px` 标准双栏与 `820px` 宽屏「专注阅读」一键切换；顶部阅读进度条、桌面目录弹簧跟踪、移动端唯一右下角悬浮目录抽屉；系列专栏、延伸阅读推荐、可配置过时提醒与静态打赏二维码 `<dialog>`。 |
| **代码与富文本** | **代码块 2.0**：兼容 `highlight.js` 与 `PrismJS`，支持 `figcaption`、固定宽 `换行/取消换行` 切换、CSS Counter 无漂移行号、超长代码折叠与图标交叉淡入复制回执；内建 Callouts、`{% gallery [cols] %}` 与多图自动网格、原位 FLIP 缩放灯箱、`{% tabs %}` 同步标签、按需懒加载 KaTeX 与 Mermaid。 |
| **音乐馆、友链与发现** | **Apple Music Studio 风格 `/music/` 音乐馆**（固定尺寸舞台、水平错位切页、弹簧居中同步歌词、阶梯光学景深模糊，移动端自动隐藏无效音量滑块）与全站悬浮胶囊；**Search 2.0**（`Ctrl/Cmd + K` 与 `/` 唤起、KWIC 上下文高亮、历史记录）；友链分组、友邻动态与水波随机发现。 |
| **路由、评论与多语言** | PJAX + 并发序号调度 + 悬停预取 + GPU `View Transitions` 路由；Twikoo / Giscus / Waline 三端懒加载评论；紧凑建筑感双带页脚；`100%` 简体中文（`zh-CN`）与英文（`en`）双语词条对称。 |
| **无障碍与性能** | 单一 `lume.css` 避免瀑布阻塞；长列表与折叠下内容启用 `content-visibility: auto`；完整适配 WCAG AA 对比度与 `prefers-reduced-motion`、`prefers-reduced-transparency`、`prefers-contrast`、`forced-colors`。 |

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

4. **创建覆盖配置**：在博客根目录新建 `_config.lume.yml` 覆写配置项（**请勿直接修改 `themes/lume/_config.yml`**，以便后续平滑升级）。Hexo 对 YAML 数组采用拼接策略，覆写 `menu`、`hero.lines`、`social` 等列表时请写完整数组。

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
| 友链 | `/link/` | `source/link/index.md`：`title: 友情链接`、`type: link`（数据写入 `source/_data/link.yml`） |
| 索引与 404 | `/search.json`、`/posts.json`、`/404.html` | 由 [scripts/generators.js](./scripts/generators.js) 自动生成（若站点已有 `source/404.md` 则保留站点版本） |

---

## 核心配置示例（`_config.lume.yml`）

完整默认配置与中文注释请参阅 [主题默认 `_config.yml`](./_config.yml)。常用起步配置如下：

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
  intro: true
  introSound: true          # 默认开启两声低频鼓点开屏合成音效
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

## 工程化自检与双仓同步

主题内置零依赖 Node.js（18+）质检与安全同步脚本：

```bash
# 1. 校验主题自身（ES5 语法、CSS 括号匹配与核心令牌、zh-CN/en 词条对称性、模板零硬编码中文、版本对齐）
node tools/qa.mjs

# 2. 联动博客构建产物做全站回归检查（需先在站点目录执行 hexo generate）
node tools/qa.mjs --site path/to/your-blog

# 3. 安全同步主题源码到站点 themes/lume 并校验 SHA-256 零差异
node tools/sync.mjs path/to/your-blog/themes/lume --dry-run
node tools/sync.mjs path/to/your-blog/themes/lume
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
│   ├── layout.ejs           # 全局骨架、主题/开屏无闪烁预检脚本、进度条、灯箱、目录抽屉、Toast
│   ├── index.ejs            # 首页（刊头、置顶精选与双列卡片流）
│   ├── post.ejs             # 文章页（封面、系列导航、延伸阅读、专注阅读、打赏、评论）
│   ├── page.ejs             # 通用页面与各功能页入口分发
│   ├── archive.ejs          # 年份归档
│   ├── category.ejs         # 分类汇总
│   ├── tag.ejs              # 标签云汇总
│   ├── 404.ejs
│   └── _partial/
│       ├── head.ejs         # Meta / Canonical / Open Graph / Twitter / JSON-LD
│       ├── intro.ejs        # 影院级开屏覆盖层（光谱光柱、彗星星芒、徽章与极简跳过提示）
│       ├── header.ejs       # 磨砂顶栏、弹簧导航胶囊、工具栏与抽屉菜单
│       ├── footer.ejs       # 紧凑两段式建筑感页脚（统计、导航列、备案与版权）
│       ├── library-nav.ejs  # 归档 / 分类 / 标签统一顶部分段导航
│       ├── entry.ejs        # 文章列表卡片
│       ├── pagination.ejs
│       ├── about.ejs        # 关于页（状态名片、概览数据卡、正文、技能矩阵、社交链接）
│       ├── capsule.ejs      # 全站底部音乐悬浮胶囊
│       ├── music.ejs        # Apple Music Studio 双栏音乐馆
│       ├── links.ejs        # 友链分组、友邻动态与随机发现
│       ├── search.ejs       # Search 2.0 模态搜索框
│       └── comments.ejs     # Twikoo / Giscus / Waline 懒加载挂载器
├── scripts/
│   ├── helpers.js           # 字数、阅读时长、摘要、相关文章、系列专栏、内联 SVG 图标
│   ├── filters.js           # Callouts、本地图片固有宽高注入、多图自动网格、外链安全处理
│   ├── generators.js        # /search.json、/posts.json、/404.html 自动生成器
│   └── tags.js              # {% gallery %} 与 {% tabs %} 标签插件
├── source/
│   ├── css/
│   │   └── lume.css         # 单一 8 层原生样式表（Tokens 至 Responsive/Print）
│   └── js/
│       ├── fluid.js         # 240Hz 弹簧物理、指针速度投射与 Top-Layer 弹层内核
│       ├── app.js           # 开屏调度与鼓点合成、PJAX/VT、目录跟踪、代码块、灯箱、搜索
│       └── extras.js        # 音乐播放器与同步歌词、友链发现、主色提取、纸屑、右键菜单
└── tools/
    ├── qa.mjs               # 自动化质量与站点构建产物检查脚本
    └── sync.mjs             # 主题源码安全同步与哈希校验脚本
```

---

## 浏览器兼容性与优雅降级

- 全面兼容现代 **Chrome / Edge / Firefox / Safari**（桌面端与移动端）。
- `Web Audio API`、`document.startViewTransition`、`<dialog>`、`inert`、`animation-timeline: scroll()` 及按需外部脚本均配备特征探测与无错降级；若浏览器自动播放策略拦截首次声音播放，开屏将静默关闭音频上下文而保持视觉流畅退出。

---

## 许可证

本项目以 [MIT](./LICENSE) 协议开源。
