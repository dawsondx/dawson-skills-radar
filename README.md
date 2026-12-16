# Skill 指北

> **别再从收藏夹里翻链接了。**
> 给 AI Agent（Claude Code、Cursor、Codex、Gemini CLI）用的开源 Skills 精选库：按「你最后要做出什么」分类，附真实效果预览与一行命令即插即用。

🌐 **[在线站点：skills.dawsondx.top](https://skills.dawsondx.top/)** · 收录 **337** 张技能卡片 · **323** 个独立仓库 · **11** 个产出物分类 · **18** 位创作者 · 纯静态、零前端依赖

![Skill 指北首页](docs/img/hero-home.webp)

---

## 这是什么

开源 Agent Skill 越来越多，但找起来很费劲：仓库名看不出能干嘛，README 里全是徽章，装之前也不知道效果长什么样。

这个站点做的就是把它们**装裱成一本可以翻的目录**：

- 不按技术栈分类，按**最终交付物**分类 —— 做 PPT、画图表、剪视频、写公众号、管知识、做设计……
- 优先给**真实效果预览**：能拿到仓库自己的演示图就用真图，拿不到的就按这个仓库的定位单独画一张示意图
- 每条都配一句人话说明、标签、Star 数、最近提交，以及一条可以直接复制的安装命令
- 数据快照提交进仓库，**外部站点挂了也不影响站点本身**

![画廊视图：真实截图与逐仓绘制的示意图混排](docs/img/gallery.webp)

---

<a id="install"></a>

## 在对话里用 Skill 指北

从[首页安装入口](https://skills.dawsondx.top/#install)选择平台，装好 [skill-compass](skills/skill-compass/SKILL.md) 后就可以问「我有一份 Word 方案，想套公司模板，交给客户继续改，用哪个 PPT Skill？」它会按需求推荐 1–3 个候选，说明取舍，附上预览或详情、原作者链接和安装指引。检索本身不会安装第三方工具。

| 使用环境 | 安装方式 |
|---|---|
| Codex | 将[通用包](https://skills.dawsondx.top/downloads/skill-compass.zip)解压到项目的 `.agents/skills/` |
| DeepSeek Harness（DSH） | 将同一通用包解压到项目的 `.dsh/skills/` |
| Claude Code | 将同一通用包解压到项目的 `.claude/skills/` |
| WorkBuddy | 下载 [WorkBuddy 专用 ZIP](https://skills.dawsondx.top/downloads/skill-compass-workbuddy.zip)，在「技能 → 添加技能 → 上传技能」中选择原 ZIP |

通用包已包含 `skill-compass/` 这一层。也可以直接复制仓库中的 `skills/skill-compass/` 整个目录。打开项目新对话，输入「用 Skill 指北帮我挑一个公众号排版技能」。

脚本需要 Node.js 20+，无需安装 npm 依赖。无脚本环境可查 [10 篇选型简表](skills/skill-compass/references/guides.md)。在仓库根目录可以直接试跑。

```sh
node skills/skill-compass/scripts/search.mjs --offline "PPT 做好后想发链接给客户看"
node skills/skill-compass/scripts/search.mjs --host codex "可编辑PPTX"
node skills/skill-compass/scripts/search.mjs --check-update --host workbuddy
node skills/skill-compass/scripts/search.mjs --version
```

**更新与离线**　v0.1 用户需要先换一次 v0.2 安装包。此后正常查询都会请求公开目录 `/api/skill-compass.json`，成功后保存本机副本。失联、超时或目录校验失败时，优先使用上次成功缓存，再回退到随包快照。`--offline` 只读本地。输出的 `source` 为 online、cache 或 bundled，`generatedAt` 表示目录生成时间，`updatedAt` 是上游仓库数据的快照日期。程序有新版时返回 `update` 和对应平台的下载链接，不会自动覆盖已安装文件。

**本地数据**　查询词和本机清单不发给本站。指定 `--host codex|dsh|workbuddy|claude` 时，脚本只读常见技能目录内的 `SKILL.md` 文件头，提示同名技能。`--no-scan` 可跳过。同名不能证明来源或可用性。缓存只含公开目录，Windows 默认在 `%LOCALAPPDATA%/skill-compass/catalog-v1.json`，其他系统在 `$XDG_CACHE_HOME/skill-compass/` 或 `~/.cache/skill-compass/`。删除该文件即可清空缓存。

<details>
<summary>维护者如何更新推荐和下载包</summary>

1. 日常收录沿用 `_tools/add-skill.mjs`。它重建搜索索引后自动生成公开目录和两种 ZIP。推送到 main 并成功部署 Pages 后，已安装的 v0.2 在下一次联网查询时获取新数据。
2. 在 [guides-config.json](_tools/guides-config.json) 中维护指南的 `selections`。每条规则的 `queries` 是同一需求的多种说法，第一条是标准查询。`picks` 按优先顺序引用当前指南 `items` 的 ID，可留空。`signals` 的每一组至少匹配一个词。动态候选来自指南的 `relatedCats`，要求搜索意图精确命中或满足全部信号组。合集单独按名称查找。
3. 有合适的动态候选时，最多显示两条精选并保留至少一个动态名额。匹配到名称、作者或具体仓库时支持直接查询。推荐变动无需升级程序，客户端逻辑有改动时更新 [CLIENT_VERSION](skills/skill-compass/scripts/catalog.mjs)。
4. 仅修改指南或程序后执行下方打包与测试命令。脚本只用 Node 内置模块，生成站点接口和两份 ZIP。随仓提交 `skills/skill-compass/` 中的离线快照与代码。下载地址在含本改动的站点部署后生效。

```sh
node _tools/build-skill-compass.mjs
node --test _tools/skill-compass.test.mjs
```

</details>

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
- **结构化 JSON 目录**：<https://skills.dawsondx.top/api/skills.json>
- **标准站点地图**：<https://skills.dawsondx.top/sitemap.xml>

---

## 主要功能

| 功能 | 说明 |
|---|---|
| 场景筛选 | 11 个分类横向 tab，带每类数量；桌面端自动折行，窄屏可横滑 |
| 组合筛选 | 创作者下拉、有演示图 / 近 30 天更新 / 我的收藏三个开关，可一键重置全部条件 |
| 排序 | 推荐排序（分类轮转，避免同一类霸榜）、Star、最近更新、安装热度 |
| 双视图 | **画廊**（装裱式卡片）／ **榜单**（表格化网格行，点表头即可排序） |
| 分页 | 桌面 **24 / 页**（4 列 × 6 行，正好等于构建期预渲染的 24 张静态首屏），≤900px **12 / 页**；页码写进 `?page=`，筛选变化自动回第 1 页，榜单排名跨页连续 |
| 搜索 | 搜名称、仓库、说明、标签；`/` 直接聚焦 |
| 详情抽屉 | 三段式侧滑面板：效果预览、功能说明书、SKILL.md / README 源码透视、安装命令、宿主兼容、同类替代 |
| 快速安装器 | 切换 npx / Claude Code / Cursor / Codex，命令实时变化，一键复制 |
| 安装热度风向标 | 首屏 Top3 迷你榜，可展开完整榜单；数据取自 `skills.sh` 公开周安装量快照 |
| 收藏夹 | 存在浏览器 `localStorage`，不登录、不上传 |
| 日夜纸墨主题 | `D` 一键切换，浅色暖纸 / 深色墨色两套同名设计变量 |
| 分享深链 | `?open=<id>` 可直接打开某个 skill 的详情，`?view=list` 直接进榜单 |
| 回首页 | 点顶栏 logo / 站名，清空全部筛选与深链、关掉抽屉并平滑回到页面顶部 |

![榜单视图：表格化网格行，可点表头排序](docs/img/leaderboard.webp)

---

## 详情抽屉

点任意卡片会从右侧滑出详情面板：固定的元数据头、独立滚动的正文、常驻的尾部 CTA。

![详情抽屉：效果预览框 + 两个 tab + 安装块](docs/img/drawer.webp)

正文分两个 tab：

- **功能说明书与安装** —— 描述、标签、上游动态（最近提交 / 版本 / Releases）、一键安装命令、宿主兼容矩阵、同作者作品与同类替代
- **SKILL.md 源码透视 / 仓库说明** —— 有真 `SKILL.md` 就看源码前 24 行；没有则展示从 README 清洗出的纯文本摘要（已去掉图片、徽章与代码块）

抽屉的完整设计拆解、与样板的逐项对照、以及迁移实施记录见 👉 **[docs/drawer-spec.md](docs/drawer-spec.md)**。

![暗房墨色主题](docs/img/dark.webp)

---

## 设计语言

| 维度 | 取值 |
|---|---|
| 底色 | 暖纸 `#F7F3EA` / 纸面 `#FFFCF6` / 凹槽 `#FBF6EC` |
| 主色 | 珊瑚橙 `#D9553A`（涨、强调）· 墨青 `#0F5F58` |
| 文字 | 三级：`#17130E` / `#57503F` / `#8A8271`，行高 ≥ 1.4 |
| 字体 | 正文系统无衬线，标题宋体，数字与命令等宽 |
| 圆角 / 阴影 | 四级圆角 + 三级阴影 |
| 动效 | 卡片 `300ms cubic-bezier(0,0,.2,1)`；遮罩 200ms 先落定；尊重 `prefers-reduced-motion` |
| 暗色 | `:root[data-theme="dark"]` 覆盖同一套变量，不需要写第二份组件样式 |

---

## 快速开始

### 直接看

打开 <https://skills.dawsondx.top/>，或者本地直接双击 `site/index.html`（静态页，`file://` 也能跑）。

### 本地起服务

```bash
cd site
npm start                 # node server.mjs，默认 http://localhost:3000
```

`server.mjs` 是零依赖的 Node HTTP 服务，只做一件事：代理 GitHub 上游动态（浏览器直连 `commits.atom` 会被 CORS 拦、匿名 API 又限流）。它用 stale-while-revalidate，首屏永远不等抓取。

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
├── site/                       ← GitHub Pages 直接托管这个目录
│   ├── index.html              ← 页面骨架（含构建期注入的首屏 24 张卡片 + JSON-LD）
│   ├── server.mjs              ← 可选：零依赖上游数据代理（本地 / 自托管用）
│   ├── server/                 ← seed.json / cache.json / upstream.mjs
│   └── assets/
│       ├── css/style.css       ← 全部样式与主题变量
│       ├── js/
│       │   ├── data.js         ← 技能卡片、分类、作者与版本快照
│       │   ├── demo-images.js  ← 从仓库 README 补抓的演示图清单
│       │   ├── cover-art.js    ← 按各个项目的用途定制的示意图
│       │   ├── card-template.js← 卡片 HTML 模板（前端 + 预渲染共用）
│       │   ├── skillmd-index.js / skillmd.js  ← 源码快照索引 / 正文（按需加载）
│       │   ├── search-index.js ← 离线构建的语义搜索索引（JTBD 意图 / 概念簇 / Top-5 近邻）
│       │   ├── search-engine.js← 零依赖混合搜索引擎（归一化 / 分词 / 极性保护 / 加权排序）
│       │   ├── pulse.js        ← 每周安装热度
│       │   └── app.js          ← 全部交互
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

四类上游数据被抓成 JS 快照提交进仓库，构建期预渲染和浏览器运行期消费的是**同一份数据**：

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

## 常用命令

| 命令 | 作用 |
|---|---|
| `node _tools/add-skill.mjs inspect <url>` | 侦察新仓库（GitHub 取数 / 防重 / 作者准入侦察） |
| `node _tools/add-skill.mjs commit <json>` | 本地收录并验收。加 `--dry` 可完整预演，保留原目录 |
| `node _tools/add-skill.mjs verify --ids id1,id2` | 复核指定卡片的场景、别名、封面、源码和关联页面。省略参数可检查全站一致性 |
| `node --test _tools/add-skill.test.mjs` | 离线模拟收录、预演、失败保护和复验 |
| `node _tools/build-search-index.mjs` | 重建离线语义搜索索引（可选 `--llm` 为新增条目增量扩充意图） |
| `node _tools/build-skill-compass.mjs` | 同步技能快照、生成在线目录及 `site/downloads/` 中的通用包和 WorkBuddy 包 |
| `node --test _tools/skill-compass.test.mjs` | 在打包后验证推荐、平台指引、本地识别和离线回退 |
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
2. **build** —— 重建搜索索引、静态首屏、SEO 数据与热度榜，生成 Skill 指北在线目录和两个安装包，通过选型与同步测试后上传 `site/` 作为 Pages 产物
3. **deploy** —— 发布到自定义域 `skills.dawsondx.top`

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
