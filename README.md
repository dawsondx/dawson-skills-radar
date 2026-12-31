# dawson-skills-radar

**按需求挑选开源 Skill。** 在网站上看效果、查源码，或装进 AI 助手，在对话里比较方案。

**[官网](https://skills.dawsondx.top/)** · **[WorkBuddy 下载](https://skills.dawsondx.top/downloads/dawson-skills-radar-workbuddy.zip)** · **[通用版下载](https://skills.dawsondx.top/downloads/dawson-skills-radar.zip)** · [安装教程](#install)

收录 **337** 张技能卡片 · **323** 个独立仓库 · **11** 个产出物分类 · **18** 位创作者

[![dawson-skills-radar 新版首页，包含场景搜索、安装入口、快速安装和本周热度榜](docs/img/hero-home.webp)](https://skills.dawsondx.top/)

## 在对话里挑 Skill

装好 [dawson-skills-radar](skills/dawson-skills-radar/SKILL.md) 后，告诉助手你手里有什么、最后要交付什么。它会从网站目录里挑出 **1–3 个候选**，解释各自适合的场景，附上效果预览或详情、原仓库和安装指引。

同样是做 PPT，交付方式会影响推荐结果。

| 可以直接这样问 | 当前目录的首选 | 为什么选它 |
|---|---|---|
| 我有 Word 方案和公司模板，客户还要自己改 PPT，用哪个 Skill？ | [PPT Master](https://skills.dawsondx.top/skill/ppt-master/) | 能套用公司模板，交付可编辑的 `.pptx` 文件 |
| 我要做一个能发链接给客户看的 PPT | [Frontend Slides](https://skills.dawsondx.top/skill/frontend-slides/) | 先看三套视觉预览，再做成网页幻灯片 |
| 公众号文章已经写好了，只想排好版粘进微信编辑器呢？ | [公众号排版](https://skills.dawsondx.top/skill/gzh-design/) | 可直接套主题，保留已有文稿 |

**安装包里只有「dawson-skills-radar」这一个选型助手。** 它可以提示本机已有的同名技能，查询时不会自动安装第三方工具。选中具体工具后，再按原作者的说明单独安装。

<a id="install"></a>

## 安装 dawson-skills-radar

两个版本使用同一份目录和推荐规则，选一个适合你的安装方式即可。也可以在[网站安装面板](https://skills.dawsondx.top/#install)切换平台，复制对应步骤。

| [WorkBuddy 版 ZIP](https://skills.dawsondx.top/downloads/dawson-skills-radar-workbuddy.zip) | [通用版 ZIP](https://skills.dawsondx.top/downloads/dawson-skills-radar.zip) |
|---|---|
| 在 WorkBuddy 里选择 **技能 → 添加技能 → 上传技能**，上传原 ZIP，**不用解压**。 | 适用于 Codex、DSH 和 Claude Code。解压后，把整个 `dawson-skills-radar` 文件夹放入对应的项目目录。 |
| ![网站安装面板中选中 WorkBuddy，显示上传步骤和专用包下载按钮](docs/img/install-workbuddy.webp) | ![网站安装面板中选中 Codex，显示通用包下载按钮和项目目录](docs/img/install-codex.webp) |

**通用版放在哪里？** 在当前项目根目录下，确认能找到对应的 `SKILL.md`。ZIP 里已经有一层 `dawson-skills-radar/`，无需再套一层同名文件夹。

| 工具 | 解压后的文件位置 |
|---|---|
| Codex | `.agents/skills/dawson-skills-radar/SKILL.md` |
| DeepSeek Harness（DSH） | `.dsh/skills/dawson-skills-radar/SKILL.md` |
| Claude Code | `.claude/skills/dawson-skills-radar/SKILL.md` |

装好后打开新对话，试着问一句。

> 用 dawson-skills-radar 帮我找一个能套公司模板、导出可编辑 PPTX 的技能。先比较候选，别直接安装。

### 网站新增的 Skill 怎么同步？

每次联网查询都会获取[最新公开目录](https://skills.dawsondx.top/api/dawson-skills-radar.json)。网站收录新工具并上线后，下次查询就能搜到，**不用重新下载 ZIP**。网络不可用时优先读取上次成功缓存的目录，再回退到安装包自带的快照。

检索脚本需要 **Node.js 20+**，无需安装 npm 依赖。无法运行脚本时，可以直接浏览[选型简表](skills/dawson-skills-radar/references/guides.md)或[网页版](https://skills.dawsondx.top/)。

<details>
<summary>命令行试用、版本升级和本地数据</summary>

在仓库根目录运行以下命令。已下载源码的用户也可以把 [`skills/dawson-skills-radar/`](skills/dawson-skills-radar/) 整个目录复制到上表对应位置。

```sh
node skills/dawson-skills-radar/scripts/search.mjs --offline "我要做一个能发链接给客户看的PPT"
node skills/dawson-skills-radar/scripts/search.mjs --host codex "可编辑PPTX"
node skills/dawson-skills-radar/scripts/search.mjs --check-update --host workbuddy
node skills/dawson-skills-radar/scripts/search.mjs --version
```

- **程序升级**　v2.0.0 统一了技能 ID 和在线目录地址。如果你已安装更早版本，请重新下载并安装一次，确认可用后停用旧版。后续程序有新版时，`update` 给出相应下载链接，是否覆盖已安装文件由你决定。
- **数据来源**　`source` 的值为 `online`、`cache` 或 `bundled`，分别表示在线目录、上次缓存或随包快照。`generatedAt` 是目录生成时间，`updatedAt` 是上游数据的快照日期。`--offline` 只读本地。
- **隐私和缓存**　脚本在本地检索，查询词和本机技能清单不会发给本站。指定 `--host codex|dsh|workbuddy|claude` 时会读取常见技能目录中的 `SKILL.md` 文件头，同名仅作提示。加 `--no-scan` 可跳过检查。缓存只保存公开目录，Windows 默认位于 `%LOCALAPPDATA%/dawson-skills-radar/catalog-v1.json`，其他系统位于 `$XDG_CACHE_HOME/dawson-skills-radar/` 或 `~/.cache/dawson-skills-radar/`。

</details>

## 在网站上挑 Skill

从[首页](https://skills.dawsondx.top/)搜索「画架构图」「公众号动效」这样的需求，也可以按作者查看作品。带原图的卡片展示仓库提供的效果，缺少合适原图时使用按项目绘制的示意图。

[![按卡兹克筛选作品，查看长文写作、资讯查询、多模型协作和技能合集](docs/img/gallery.webp)](https://skills.dawsondx.top/?by=KKKKhazix)

## 高频场景选型指南（精选直达）

面向 **Claude Code、Cursor、Codex、Gemini CLI** 等 AI Agent 最常被问到的高频需求，每篇专题页均提供首屏 TL;DR 结论、标准横向对比表与一键安装命令（[查看全部 10 篇选型指南 →](https://skills.dawsondx.top/guides/)）：

| 高频场景 | 一句话选型建议 | 精选开源 Skill（点名称直达独立详情页与安装命令） | 深度横向对比页 |
|---|---|---|---|
| **做 PPT / 演示文稿** | 要交甲方可编辑 `.pptx` 选原生路线；线上分享/发布会选 HTML 网页幻灯片 | [PPT Master](https://skills.dawsondx.top/skill/ppt-master/) · [Anthropic 官方 PPTX](https://skills.dawsondx.top/skill/anthropics-pptx/) · [Frontend Slides](https://skills.dawsondx.top/skill/frontend-slides/) · [归藏 PPT](https://skills.dawsondx.top/skill/guizang-ppt/) · [HTML PPT Studio](https://skills.dawsondx.top/skill/html-ppt/) · [Gorden PPT](https://skills.dawsondx.top/skill/gorden-ppt/) | [做 PPT 选型指南 →](https://skills.dawsondx.top/guides/ppt-slides/) |
| **去 AI 味 / 降 AI 率** | 中文长文去模板腔看 Humanizer-zh / Lieflat / 活人感写作；英文看 Humanizer / Stop Slop；网页视觉去 AI 味看 Hallmark | [中文去 AI 味](https://skills.dawsondx.top/skill/humanizer-zh/) · [Lieflat 去 AI 味](https://skills.dawsondx.top/skill/larashero3-dotcom-lieflat-less-ai-tone/) · [活人感写作](https://skills.dawsondx.top/skill/human-writing/) · [Oil Tone](https://skills.dawsondx.top/skill/oil-tone/) · [Humanizer](https://skills.dawsondx.top/skill/blader-humanizer/) · [Hallmark](https://skills.dawsondx.top/skill/hallmark/) | [去 AI 味选型指南 →](https://skills.dawsondx.top/guides/de-ai-writing/) |
| **画架构图与技术图** | 要交互式架构图用 Archify；告别丑 Mermaid 味出 SVG 用 Diagram Design / Guage；要手工二改用 draw.io / Excalidraw | [Archify 架构图](https://skills.dawsondx.top/skill/tt-a1i-archify/) · [Diagram Design](https://skills.dawsondx.top/skill/diagram-design/) · [Fireworks 技术图](https://skills.dawsondx.top/skill/fireworks-graph/) · [draw.io 生成器](https://skills.dawsondx.top/skill/drawio/) · [Excalidraw 图表](https://skills.dawsondx.top/skill/excalidraw/) · [Guage SVG](https://skills.dawsondx.top/skill/guage1029-guage-svg-gen/) | [画架构图选型指南 →](https://skills.dawsondx.top/guides/architecture-diagram/) |
| **省 Token / 降本提效** | 长会话压输出约 65% 选 Caveman；跨会话记忆省背景重复选 Claude Mem；给 Skill 减肥选 Agent Scripts | [Caveman 省 Token](https://skills.dawsondx.top/skill/caveman/) · [Claude Mem 持久记忆](https://skills.dawsondx.top/skill/claude-mem/) · [Agent Scripts](https://skills.dawsondx.top/skill/steipete-agent-scripts/) · [Answer me with HTML](https://skills.dawsondx.top/skill/qingyuna-answer-me-with-html/) · [Karpathy 编程准则](https://skills.dawsondx.top/skill/karpathy-md/) | [省 Token 选型指南 →](https://skills.dawsondx.top/guides/save-token/) |
| **公众号写作与排版** | 已有 Markdown 一键出微信排版选 gzh-design；抓热点到进草稿箱全流程选 WeWrite；配图封面选归藏社媒卡片 / 小黑配图 | [公众号排版](https://skills.dawsondx.top/skill/gzh-design/) · [WeWrite 全流程](https://skills.dawsondx.top/skill/wewrite/) · [AI 公众号工作流](https://skills.dawsondx.top/skill/ai-wechat/) · [归藏社媒卡片](https://skills.dawsondx.top/skill/social-card/) · [小黑怪诞配图](https://skills.dawsondx.top/skill/xiaohei-illustration/) | [公众号选型指南 →](https://skills.dawsondx.top/guides/wechat-gzh/) |

> 更多专题对比：[小红书封面与运营](https://skills.dawsondx.top/guides/xiaohongshu/) · [思维蒸馏与拆书](https://skills.dawsondx.top/guides/mind-distillation/) · [PDF/文档转 Markdown](https://skills.dawsondx.top/guides/doc-to-markdown/) · [产品宣传片与动画](https://skills.dawsondx.top/guides/promo-video/) · [UI 设计与反模板网页](https://skills.dawsondx.top/guides/ui-design/)

### AI / Agent 机器可读入口

如果你正在让 AI 助手、Coding Agent 或检索脚本读取本站数据，可直接消费以下静态接口（每日自动随快照更新）：

- **精简站点地图（LLM 友好）**：<https://skills.dawsondx.top/llms.txt>
- **全量完整清单（纯文本 Markdown）**：<https://skills.dawsondx.top/llms-full.txt>
- [结构化 JSON 目录](https://skills.dawsondx.top/api/skills.json)提供技能卡片、分类、作者与安装信息。
- [选型 Skill 在线目录](https://skills.dawsondx.top/api/dawson-skills-radar.json)包含搜索索引和场景推荐规则，供两个安装包同步使用。
- **标准站点地图**：<https://skills.dawsondx.top/sitemap.xml>

---

## 主要功能

| 功能 | 说明 |
|---|---|
| 场景筛选 | 11 个分类横向 tab，带每类数量；桌面端自动折行，窄屏可横滑 |
| 组合筛选 | 创作者下拉、有演示图 / 近 30 天更新 / 我的收藏三个开关，可一键重置全部条件 |
| 排序 | 推荐排序（按每日快照日期确定性分层轮换，首排护栏覆盖 4 个日常高吸引分类且附实测演示图，其余卡片按分类交错）、随机发现 / 换一批（会话内翻页稳定，点击一键洗牌）、按 Star 数、最近更新、按名称；搜索时自动按相关性排序 |
| 双视图 | **画廊**（装裱式卡片）／ **榜单**（表格化网格行，点表头即可排序） |
| 分页 | 桌面 **24 / 页**（4 列 × 6 行，正好等于构建期预渲染的 24 张静态首屏），≤900px **12 / 页**；页码写进 `?page=`，筛选变化自动回第 1 页，榜单排名跨页连续 |
| 搜索 | 混合语义搜索（支持痛点/口语场景、中英别名与拼音、热门场景建议与极性保护）；`/` 直接聚焦 |
| 详情抽屉 | 三段式侧滑面板：效果预览、功能说明书、SKILL.md / README 源码透视、安装命令、宿主兼容、同类替代 |
| 快速安装偏好 | 工具条支持「发给 AI 装 / GitHub 链接 / 命令行 npx」三模式全局切换并记住偏好，与卡片悬停复制及抽屉主操作同步 |
| 本周热榜 | 工具条右侧展示 Top 3 快捷入口，点击「完整榜单 →」弹窗查看完整 8 周安装量与趋势折线（数据取自 `skills.sh` 公开快照） |
| 收藏夹 | 存在浏览器 `localStorage`，不登录、不上传 |
| 日夜纸墨主题 | `D` 一键切换，浅色暖纸 / 深色墨色两套同名设计变量；支持 View Transitions 的浏览器启用圆形扩散过渡，首页与静态子页一致 |
| 卡片与按钮微交互 | 100% 保留原生光标；桌面精细指针在卡片悬停时渲染轻量暖纸径向微光与边框加深，主按钮支持 `80ms` 按压回弹，全站尊重 `prefers-reduced-motion` |
| 分享深链 | `?open=<id>` 可直接打开某个 skill 的详情，`?view=list` 直接进榜单 |
| 回首页 | 点顶栏 logo / 站名，清空全部筛选与深链、关掉抽屉并平滑回到页面顶部 |

[![榜单视图，按 GitHub Star 排序查看仓库和最近更新时间](docs/img/leaderboard.webp)](https://skills.dawsondx.top/?view=list&sort=stars)

---

## 详情抽屉

点开卡片可以先看输出效果，再核对工具说明、更新记录与安装方式。下面是 [CyberPPT 的实际详情页](https://skills.dawsondx.top/?cat=slides&open=cyberppt)。

![CyberPPT 详情抽屉，展示咨询风幻灯片样例、功能说明、源码入口和上游更新](docs/img/drawer.webp)

正文分两个 tab：

- **功能说明书与安装** —— 描述、标签、上游动态（最近提交 / 版本 / Releases）、一键安装命令、宿主兼容矩阵、同作者作品与同类替代
- **SKILL.md 源码透视 / 仓库说明** —— 有真 `SKILL.md` 就看源码前 24 行；没有则展示从 README 清洗出的纯文本摘要（已去掉图片、徽章与代码块）

抽屉的完整设计拆解、与样板的逐项对照、以及迁移实施记录见 👉 **[docs/drawer-spec.md](docs/drawer-spec.md)**。

### 深色模式

按 `D` 切换浅色和深色。下图是深色模式下的[设计与网站分类](https://skills.dawsondx.top/?cat=design)。

![深色画廊中的网站设计、组件和设计规范工具](docs/img/dark.webp)

---

## 设计语言

| 维度 | 取值 |
|---|---|
| 底色 | 暖纸 `#F7F3EA` / 纸面 `#FFFCF6` / 凹槽 `#FBF6EC` |
| 主色 | 珊瑚橙 `#D9553A`（涨、强调）· 墨青 `#0F5F58` |
| 文字 | 三级：`#17130E` / `#57503F` / `#6E6656`（WCAG AA ≥ 5.0:1），行高 ≥ 1.4 |
| 字体 | 正文系统无衬线，标题宋体，数字与命令等宽 |
| 圆角 / 阴影 | 四级圆角 + 三级阴影 |
| 动效 | 抽屉 `300ms cubic-bezier(0,0,.2,1)` + 遮罩 `200ms` 先落定；主题切换 `550ms` 圆形扩散（View Transitions）；按钮 `80ms` 按压回弹与桌面卡片悬停微光；全站尊重 `prefers-reduced-motion` |
| 暗色 | `:root[data-theme="dark"]` 覆盖同一套变量，不需要写第二份组件样式 |

---

## 本地运行网站

直接双击 `site/index.html` 可以浏览本地卡片。要同时预览安装包和在线目录，请先在仓库根目录执行 `node _tools/build-dawson-skills-radar.mjs`，再启动服务。

### 本地起服务

```bash
cd site
npm start                 # node server.mjs，默认 http://localhost:3000
```

`server.mjs` 提供静态页面、公开目录和下载包，也会在后台刷新 GitHub 上游动态。

> 在 GitHub Pages 上这个接口不存在（`/api/upstream` 404），页面会自动回落到仓库里提交的快照数据，功能不受影响。

### 快捷键

| 键 | 作用 |
|---|---|
| `/` | 聚焦搜索框 |
| `D` | 切换日夜纸墨主题 |
| `ESC` | 关闭抽屉 / 弹层 |

### 改了卡片模板之后

`card-template.js` 是**构建期和浏览器共用**的同一份实现，所以改完必须重跑预渲染，否则首屏静态卡片会和 JS 渲染长得不一样：

```bash
node _tools/prerender.mjs
```

---

## 项目结构

```
.
├── skills/dawson-skills-radar/       ← WorkBuddy 版和通用版共用的选型技能、脚本与离线目录
├── site/                       ← 静态站点根目录
│   ├── api/                    ← 网站数据和选型 Skill 的在线目录
│   ├── downloads/              ← 构建时生成的两个 ZIP
│   ├── index.html              ← 页面骨架（含构建期注入的首屏 24 张卡片 + JSON-LD）
│   ├── server.mjs              ← 可选：零依赖上游数据代理（本地 / 自托管用）
│   ├── server/                 ← seed.json / cache.json / upstream.mjs
│   └── assets/
│       ├── brand/              ← 品牌 SVG、favicon、manifest 与 OG 封面
│       ├── css/
│       │   ├── style.css       ← 首页 SPA 样式与日夜纸墨主题变量
│       │   └── subpage.css     ← 静态子页共用样式（/guides/ /category/ /author/ /skill/ /about/）
│       ├── js/
│       │   ├── data.js         ← 技能卡片、分类、作者与版本快照
│       │   ├── demo-images.js  ← 从仓库 README 补抓的演示图清单
│       │   ├── cover-art.js    ← 按各个项目的用途定制的示意图
│       │   ├── card-template.js← 卡片 HTML 模板与确定性分层/随机排序（前端 + 预渲染同源共用）
│       │   ├── skillmd-index.js / skillmd.js  ← 源码快照索引 / 正文（按需加载）
│       │   ├── search-index.js ← 离线构建的语义搜索索引（JTBD 意图 / 概念簇 / Top-5 近邻）
│       │   ├── search-engine.js← 零依赖混合搜索引擎（归一化 / 分词 / 极性保护 / 加权排序）
│       │   ├── pulse.js        ← 每周安装热度
│       │   └── app.js          ← 首页全部交互、卡片悬停微光与圆形扩散主题切换
│       └── img/                ← 自托管的仓库原图和动图
├── _tools/                     ← 零依赖抓取与构建脚本（Node 内置模块，无需 npm install）
├── docs/
│   ├── drawer-spec.md          ← 详情抽屉的系统研究与迁移对照说明
│   └── img/                    ← 本文档插图
└── .github/workflows/pages.yml ← 定时刷新 + 构建 + 部署
```

---

## 数据是怎么来的

![数据流向图](docs/img/data-flow.svg)

构建脚本和浏览器共用仓库内的静态快照。网站和两个安装包共用同一份卡片数据。

| 数据 | 来源 | 脚本 |
|---|---|---|
| 仓库清单 / 分类 / 创作者 / Star | 人工筛选 + 上游快照 | `fetch-upstream.mjs` |
| 演示图 | 各仓库 README 里的图片，下载校验尺寸后自托管 | `fetch-demo-images.mjs` |
| 逐仓插画 | 人工按每个仓库定位单独设计，DOM 微版式而非生成图片 | `cover-art.js` |
| SKILL.md / README 摘要 | `raw.githubusercontent.com`，失败自动回落 | `fetch-skillmd.mjs` |
| 每周安装热度 | `skills.sh` 首页公开 RSC 载荷（匿名 `npx skills add` 遥测） | `fetch-pulse.mjs` |

**构建期** `prerender.mjs` 用 `node:vm` 加载同一份 `card-template.js`，把推荐排序前 24 张卡片、全量 `schema.org/ItemList` JSON-LD 和 `<noscript>` 目录直接写进 `index.html` —— 首屏不依赖 JS，爬虫也能拿到完整内容。

所有抓取脚本都遵循同一条原则：**快照提交进仓库，外部站点抖动不挡部署**。CI 里刷新失败会沿用上次数据并继续发布。

---

## 给贡献者和 Agent 的收录流程

新增、批量收录和仓库子目录都遵循 [AGENTS.md](AGENTS.md) 和 [add-skill 操作说明](.agents/skills/add-skill/SKILL.md)。先核对原仓、作者和候选图，填写分类、场景、别名及封面决策。脚本在临时副本中构建并验收，成功后更新本地站点、作品集和选型包。发布前还会自动复验本次新增卡片。

<details>
<summary>维护者如何更新推荐和下载包</summary>

1. 日常收录沿用 `_tools/add-skill.mjs`。它重建搜索索引后自动生成公开目录和两种 ZIP。推送到 main 并成功部署 Pages 后，已安装的 v2.0.0 及以上版本在下一次联网查询时获取新数据。
2. 在 [guides-config.json](_tools/guides-config.json) 中维护指南的 `selections`。每条规则的 `queries` 是同一需求的多种说法，第一条是标准查询。`picks` 按优先顺序引用当前指南 `items` 的 ID，可留空。`signals` 的每一组至少匹配一个词。动态候选来自指南的 `relatedCats`，要求搜索意图精确命中或满足全部信号组。合集单独按名称查找。
3. 有合适的动态候选时，最多显示两条精选并保留至少一个动态名额。匹配到名称、作者或具体仓库时支持直接查询。推荐变动无需升级程序，网站和两个安装包共用一个版本号，发版时只需更新 [CLIENT_VERSION](skills/dawson-skills-radar/scripts/catalog.mjs)。
4. 仅修改指南或程序后执行下方打包与测试命令。脚本只用 Node 内置模块，生成站点接口和两份 ZIP。随仓提交 `skills/dawson-skills-radar/` 中的离线快照与代码。

```sh
node _tools/build-dawson-skills-radar.mjs
node --test _tools/dawson-skills-radar.test.mjs
```

</details>

## 常用命令

| 命令 | 作用 |
|---|---|
| `node _tools/add-skill.mjs inspect <url>` | 侦察新仓库（GitHub 取数 / 防重 / 作者准入侦察） |
| `node _tools/add-skill.mjs commit <json>` | 本地收录并验收。加 `--dry` 可完整预演，保留原目录 |
| `node _tools/add-skill.mjs verify --ids id1,id2` | 复核指定卡片的场景、别名、封面、源码和关联页面。省略参数可检查全站一致性 |
| `node --test _tools/add-skill.test.mjs` | 离线模拟收录、预演、失败保护和复验 |
| `node _tools/build-search-index.mjs` | 重建离线语义搜索索引（可选 `--llm` 为新增条目增量扩充意图） |
| `node _tools/build-dawson-skills-radar.mjs` | 同步技能快照、生成在线目录及 `site/downloads/` 中的通用包和 WorkBuddy 包 |
| `node --test _tools/dawson-skills-radar.test.mjs` | 验证推荐、平台指引、本地识别、离线回退与下载包一致性（需先运行 `build-dawson-skills-radar.mjs` 生成本地目录与 ZIP） |
| `node _tools/eval-search.mjs --strict` | 跑 34 条黄金查询集的搜索质量 A/B 评测 |
| `node _tools/prerender.mjs` | 重生成首屏卡片 / JSON-LD / noscript / 静态目录导航（改模板后必跑） |
| `node _tools/prerender.mjs --check` | 只校验不写盘，CI 可用 |
| `node _tools/build-pages.mjs` | 生成指南、分类、作品集、详情页和关于页，检查死链与结构化数据，并为 ESA 等静态托管环境生成选型目录和两个下载包。加 `--check` 只检查页面 |
| `node _tools/build-seo.mjs` | 生成 `robots.txt`、`sitemap.xml`、`llms.txt`、`llms-full.txt`、`api/skills.json` |
| `node _tools/ping-indexnow.mjs` | 向 IndexNow（Bing / AI 搜索）推送最新 URL（支持 `--dry` 预览） |
| `node _tools/fetch-upstream.mjs --write` | 刷新仓库最近提交 / 版本 / Star |
| `node _tools/fetch-demo-images.mjs` | 补抓演示图（`--limit 10` 先试跑） |
| `node _tools/fetch-skillmd.mjs` | 重抓 SKILL.md / README 摘要（约 40 秒） |
| `node _tools/fetch-pulse.mjs` | 刷新安装热度榜 |
| `node _tools/optimize-images.mjs` | 把大图压成 WebP |
| `npm start`（在 `site/` 下） | 起本地服务 |

---

## 构建与部署

`.github/workflows/pages.yml` 在 `push`、每天定时和手动触发时跑：

1. **refresh**（仅定时 / 手动）—— 刷新上游快照与源码快照，有变化才提交回 `main`
2. **build** —— 重建搜索索引、静态首屏、SEO 数据与热度榜，生成 dawson-skills-radar 在线目录和两个安装包，通过选型与同步测试后上传 `site/` 作为 Pages 产物
3. **deploy** —— 发布 GitHub Pages 产物。正式站 [skills.dawsondx.top](https://skills.dawsondx.top/) 的 ESA 构建也会在生成静态页时同步生成选型目录和两个 ZIP。

`push` 事件会跳过 refresh，直接用仓库里已提交的快照，保证每次部署都快且可复现。

---

## 版权与致谢

- 站内所有 Skill 均来自各自的开源仓库，**版权归原作者所有**；中文说明由本站撰写，仅作导航介绍。
- `site/assets/img/` 里的演示图版权归各仓库作者，此处仅作效果展示。
- 逐仓插画（`cover-art.js`）为本站按项目定位手工绘制的示意图，不是仓库原始截图，卡片上会明确标注。

如果某个仓库的说明写错了、想补充一个值得收录的仓库，欢迎提 Issue 或 PR；站点右下角也有「提交 skill」入口。

---

## 相关文档

- [详情抽屉设计与实现对照说明](docs/drawer-spec.md) —— 样板页拆解、样式/动效/响应式实测、功能与状态梳理、P1–P4 迁移记录与验收清单
- [在线站点](https://skills.dawsondx.top/)
