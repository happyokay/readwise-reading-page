# readwise-reading-page · 在读页面

[English](README.en.md) · 中文

把 [Readwise Books](https://readwise.io/books) 里的阅读数据做成一个每天自动更新的「在读」页面，放进 [Bear Blog](https://bearblog.dev)（或任何网站）。

**在线示例：<https://pens.me/reading/>**

![pens.me 在读页面截图](docs/screenshot.png)

## 页面上有什么

1. **正在读**：最近在读的一本书，封面、书名作者、进度条、开始日期、最近一次阅读时间，以及同时在读的其他书。
2. **最近的笔记**：Readwise Books 书库里最近一条高亮原文（不是整个 Readwise 账号里的高亮，以免把 newsletter 或博客划线算进来），配上封面，用站点自己的引用样式排版。
3. **本月热度图**：像 GitHub 那样一天一格，颜色深浅代表当天读了多久；悬停或点击格子显示分钟数和读的书。顶部写「本月读了 X 天，共 X 小时 X 分」。
4. **最近五本**：在读和刚读完的书混排，按最近活动排序，显示进度或读完日期。
5. **年度小结**：今年读完几本、总时长、阅读天数、最长连续天数。

自动跟随浅色 / 深色模式，手机上也能正常排版；数据很少时也有合适的空状态。

## 设计思路

- **为什么用 Cloudflare Worker + KV + 每日定时任务，而不是每天改 Bear 页面？** Bear 页面只需要编辑一次，里面只放一个 `<div>` 和一行 `<script>`。数据由 Worker 每天定时从 Readwise 拉取，整理成一个 JSON 存进 KV，页面打开时再读这个 JSON 画出来。不用每天登录后台改文章，也不会因为改文章触发 RSS。
- **令牌只放在服务端。** Readwise 个人访问令牌作为 Worker 的 secret 保存，浏览器只拿到整理好的公开数据（书名、进度、每日时长），看不到令牌。
- **为什么公开 feed 令牌（public token）不够？** Readwise Books 的公开 feed 只提供书名、书架、日期和年度总数，没有阅读进度、阅读记录，也没有按天的统计，做不出进度条、「最近一次阅读」和热度图。所以要用个人访问令牌在服务端调用完整 API。
- **最近的笔记只来自书库。** Readwise Books API 目前没有高亮列表接口。Worker 会按时间从新到旧读取经典高亮接口（`/api/v2/highlights/`），只保留父书书名能在 Readwise Books 书库里精确匹配上的那一条；目录标记（`.h1`、`epub-toc-`）会跳过。不会只用 `category=books`，以免混入手动导入或其他来源。
- **封面从哪来？** 自己上传的 EPUB 在 Books API 里通常 `product` 为 `null`，没有 `cover_url`。但同一个文件也会成为 Readwise Reader 里的一篇文档，Reader 会把 EPUB 内嵌的封面提取出来，放在文档的 `image_url`（公开可访问的图片地址，允许跨域）。Worker 每天会列出 Reader 里的 EPUB 和 PDF 文档，按书名精确匹配；匹配不到时用书库的 `product.cover_url`；再不行就按「作者相同 + 上传时间相差 20 分钟内」兜底；全都没有才显示紫金色占位封面。以后新读的书也会自动带上封面。
- **时区。** 「今天」「本月」和连续天数都按配置的时区（默认 `Asia/Shanghai`）计算；Readwise 的按天统计本身按记录设备的本地日期计。页面上显示的时间也用同一时区。

## 数据流

```mermaid
flowchart LR
  subgraph Readwise
    A[Books API<br/>books · sessions · stats]
    B[Reader API<br/>EPUB/PDF image_url]
  end
  C[Cloudflare Worker<br/>每日 Cron]
  D[(KV<br/>reading.json)]
  E[Bear 页面<br/>div + reading.js]
  A -- 个人访问令牌 --> C
  B -- 个人访问令牌 --> C
  C -- 整理后写入 --> D
  E -- GET /reading.json --> D
  E -. 封面图直接加载 .-> F[Readwise 图片 CDN]
```

## 部署步骤

需要：Cloudflare 账号（免费版即可）、Node.js 18+、Readwise 账号（含 Readwise Books）。

```bash
git clone https://github.com/happyokay/readwise-reading-page.git
cd readwise-reading-page
npm install

# 1. 登录 Cloudflare
npx wrangler login

# 2. 创建 KV，把输出的 id 填进 wrangler.toml 的 <YOUR_KV_NAMESPACE_ID>
npx wrangler kv namespace create READING

# 3. 修改 wrangler.toml 里的 ALLOWED_ORIGINS（你的博客域名）和 TIMEZONE、crons

# 4. 设置两个 secret
npx wrangler secret put READWISE_TOKEN   # 从 https://readwise.io/access_token 复制
npx wrangler secret put REFRESH_KEY      # 随便一串随机字符，如 openssl rand -hex 24

# 5. 部署
npx wrangler deploy

# 6. 立即拉一次数据（之后每天自动更新）；REFRESH_KEY 是第 4 步设的值
export REFRESH_KEY=...
curl -X POST -H "X-Refresh-Key: $REFRESH_KEY" https://readwise-reading.<你的子域>.workers.dev/refresh
```

打开 `https://readwise-reading.<你的子域>.workers.dev/reading.json`，能看到 JSON 就说明成功了。

本地调试：把 `.dev.vars.example` 复制成 `.dev.vars` 填好，再运行 `npm run dev`。

## 放进 Bear Blog

1. Bear 后台 → Pages → 新建页面，链接（slug）填 `reading`，标题填「在读」。
2. 正文粘贴 [`examples/bear-page.html`](examples/bear-page.html)，把 `YOUR-WORKER` 换成你的 Worker 域名。（Bear 升级版才允许正文里的 `<script>`。）
3. 可选：在导航里加上 `[在读](/reading/)`，见 [`examples/bear-nav.txt`](examples/bear-nav.txt)。

其他网站同理：放一个 `<div id="rw-reading">` 和一行 `<script src=".../reading.js" defer>` 即可。

## 接口

| 路径 | 说明 |
| --- | --- |
| `GET /reading.json` | 页面数据，按 `ALLOWED_ORIGINS` 返回 CORS，缓存 10 分钟 |
| `GET /reading.js` | 页面渲染脚本（样式内嵌） |
| `GET /status` | 上一次刷新的时间和结果 |
| `POST /refresh` | 立即刷新，需要请求头 `X-Refresh-Key` |

## 自定义

- **允许的域名**：`wrangler.toml` 的 `ALLOWED_ORIGINS`，逗号分隔，支持 `https://*.bearblog.dev` 这种通配，`*` 表示全部允许。
- **时区**：`TIMEZONE`，任意 IANA 时区名。
- **更新时间**：`[triggers] crons`，用 UTC 写。默认 `0 21 * * *` 即北京时间每天 05:00。
- **颜色**：页面默认跟随站点主题的 `--link-color`、`--line-color`、`--soft-fill`、`--muted-color` 等变量；也可以用 `--rw-brand` 和 `--rw-brand-2` 单独指定，见 [`examples/colors.css`](examples/colors.css)。默认紫 `#59256a`、金 `#c5a56e`。
- **数据地址**：`<div id="rw-reading" data-src="...">`；不写时自动使用 `reading.js` 同目录下的 `reading.json`。

## 限制与注意

- Readwise Books API 目前标注为实验性，字段以后可能变化。
- 热度图和年度时长来自 Readwise 自己的每日统计，太短或没有进度的阅读记录可能不计入；「最近一次阅读」则来自全部阅读记录，所以偶尔会出现「最近读过但当天格子没上色」。
- 私密（private）书籍不会出现在页面上。
- 封面兜底匹配（同作者 + 上传时间接近）可能偶尔配错版本；书名在 Reader 里被改过时更容易发生。
- 当天晚于定时任务之后的阅读，第二天早上才会显示；每月 1 号定时任务运行前，页面仍显示上个月。
- 界面文字目前是中文。

## 许可

[MIT](LICENSE) © happy xiao
