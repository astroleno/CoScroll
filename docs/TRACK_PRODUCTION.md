# 曲目与专属手写开场制作

新曲目制作包括音频、LRC、锚字、配置以及专属序言。序言由当前负责制曲的代码生成模型依据实际曲目资料自动创作，接着由命令自动完成 Inko 生成和资源接入。用户不需要逐首提供文案。

## 制作顺序

先依照[经典接入规范](CLASSICS_INTEGRATION_SPEC.md)写好完整 `public/projects/<id>.json`，放入匹配的 MP3 与 LRC。读取该录音的写作资料：

```sh
npm run tracks:prepare -- --project <id> --brief
```

制曲模型使用返回的曲名、演唱者、录音说明、完整歌词及 `sourceDigest` 创作短序，保存到 `docs/handwriting/<id>/preface.json`：

```json
{
  "text": "第一行原创短序\n第二行原创短序\n第三行原创短序",
  "kind": "original",
  "sourceDigest": "填写本次 brief 返回的完整摘要"
}
```

推荐 20–35 字、2–3 行，每行至多 16 字。围绕实际唱词意境写作，不照搬统一模板，不冒充经文原句，不写点击提示。录音是摘编歌曲时，不称为全本诵读。文案是制曲的一部分，当前模型直接完成；本工具没有额外调用另一个文案模型。随后运行：

```sh
npm run tracks:prepare -- --project <id> --preface docs/handwriting/<id>/preface.json
npm run tracks:check
```

命令按固定样式 No.012、`lyric-1` 生成一页原始笔迹，检查字形顺序与完整性，制作与丝绸配合的透明浅色短序，并最后写入该曲的 `opening`。开场中央仅显示专属短序，图片加载中或失败时显示同文普通文字，不另显示曲名或水印；曲名仍用于选曲入口及开始按钮的无障碍名称，全屏开始手势沿用现有逻辑。展示层只显示冻结图片上方 1440×600 的笔迹区域，原图、底部标识和隐式生成元数据仍保留在正式资源及来源档案中。默认复用已有图；MP3 内容、LRC、曲名或录音资料改变时必须读取新 brief 并重做短序。沿用原始音频文件名不能绕过内容摘要。

已有且未变的曲目可直接运行 `npm run tracks:prepare -- --project <id>`，命令只校验并复用。单独运行该命令不会调用第二个模型创作文案；新曲目应连续执行上面的完整制曲流程。

## 制作环境

Node 使用项目现有依赖。Python 需要 Pillow 与 NumPy；可设置 `COSCROLL_PYTHON` 指向已有项目虚拟环境。工具从 Inko 官方仓库下载固定版本 SDK 到项目缓存并逐文件校验 SHA-256，许可证与 SDK 一同保存；版本见 `deploy/handwriting/inko-sdk.mjs`。

认证使用 Inko 官方顺序：`INKO_API_KEY`、项目 `.inko/key`、用户的 Inko 配置。项目密钥目录须忽略，权限限制为当前用户。不要把密钥写进序言、配置、源码、提交或日志。浏览器和发布构建均不需要密钥。

制作前 SDK 校验字符、排版和实际报价，`--max-cents 0` 拦截非零报价；固定幂等键允许恢复同一任务。未通过报价、生成、scene 文字或图片校验时不改动当前曲目配置。失败的制作缓存保留供定位及恢复；成功后自动删除临时下载，保留正式来源档案。

## 产物和交付检查

- `public/projects/<id>.json`：普通短序、原创/摘句类型、输入摘要、修订及图片信息。
- `public/opening/<id>/`：含哈希文件名的透明 PNG 和对应制作清单；不含临时下载链接。
- `docs/handwriting/<id>/<revision>/`：原始 PNG、scene ZIP 和制作清单，用于核对字形、来源与隐式元数据。

运行时按图片摘要、大小、尺寸校验，解码后展示；超时、断网或损坏时保持相同短序的普通文字，随时可以点击、Enter 或 Space 开始。切曲或开始后取消旧加载并释放图片资源。

`tracks:check` 检查所有公开曲目的文本、当前音频及歌词摘要、资源归属、图片字节与 AIGC 元数据、清单和修订。普通生产构建与正式打包均强制执行；新曲目缺少专属开场不能交付。还需人工查看最终图片，以及手机、横屏、桌面和失败后备的真实浏览器验证。发布仍依照[发布流程](COSCROLL_RELEASE.md)取得相应授权。

## 本机接入台

运行 `npm run studio`，打开 <http://127.0.0.1:4317>。从现有曲目开始，或点「新曲目」后拖入 MP3 与 LRC。点击唱词试听，按行选择已入库的玉字。「编辑 LRC」可校正时间与唱词。识别新录音需要本机的 `ffprobe`。

「保存草稿」写入本仓库的 `.cache/studio`，可以关闭后继续。「制作手迹」使用本机 Codex CLI 写作，并沿用上面的 Inko 认证和校验。录音资料及歌词会交给写作模型处理。「预览播放器」在空闲端口启动独立的本地播放器。检查开场并点击播放，通过后选择「验收并入库」写回正式曲库。首次预览需要编译。提交、推送和公网发布仍分别授权。

## 网页版上线方案

2026-12-10 调研。首版按一台腾讯源站、少量受邀编辑设计。公网播放器已经上线。网页版接入台已在仓库实现并通过回环验收，腾讯环境待联调。编辑入口设计为 `https://tongye.me/CoScroll/studio/`。页面沿用现有的选曲、歌词校对和录音资料；编辑只需看见「保存草稿」「制作手迹」「预览播放器」「验收并入库」。保存显示结果，制作中可以离开页面，回来后继续查看同一任务。听众继续从原来的两个域名进入播放器。

### 现网可以复用什么

两个正式入口的 `release-health.json` 本次均返回 200，版本均为 `coscroll-2a582f7e773a84d4`。从当前版本抽取一个脚本和《妙法莲华经》MP3 请求前 16 字节，两个 CDN 均返回 206 和一年不可变缓存。MP3 的响应为 `audio/mpeg`，`Content-Range` 为 `bytes 0-15/3870381`。这是发布标记和两个对象的抽查。双域完整发布验收见[最近一次公网记录](FRONTEND_IMMERSION_RELEASE_20261028.md)。

按仓库部署记录，阿里网关已把整个 `/CoScroll/` 经验证证书的 HTTPS 转发至腾讯上海。正式 HTML、路由数据和健康标记由腾讯 Nginx 提供，公开脚本、模型和手迹走 `assets.aitoshuu.me`，正式录音走 `media.aitoshuu.me`。首次接后台时先核对两端生效配置，优先只在腾讯源站增加更具体的 `/CoScroll/studio/` 路由，保留来源 IP 限制和网关传入的域名白名单。建议仅向上述编辑域名提供后台；两个听众入口均继续提供正式曲库。[现有网关配置](../deploy/nginx/aliyun-coscroll-gateway.inc) · [腾讯源站配置](../deploy/nginx/tencent-coscroll-origin.inc)

### 数据放在哪里

| 内容 | 首版存放位置 | 写入和读取方式 |
|---|---|---|
| 曲目资料、LRC 文本、锚字、草稿修订 | 腾讯源站持久磁盘上的 SQLite，放在 release 目录之外 | 每次保存生成修订号，记录录音对象及其 SHA-256。两人编辑同一版本时，后提交者收到冲突提示，保留页面上的改动。 |
| 手迹、预览和入库任务 | 同一个 SQLite | 记录草稿修订、输入摘要、状态、结果引用和失败原因。按任务类型和输入设唯一键，工作进程领取有期限的任务；重试复用相同输入的结果，旧任务只更新所属修订。 |
| 草稿 MP3、生成原图、scene、私有预览 | 建议使用同地域的独立私有 COS 桶，关闭匿名读取，且不给正式 CDN 回源身份读取权限 | 登录后由后台签发短时、限定单个对象的上传地址。上传完成后后台实际核对大小、媒体格式、时长和内容摘要，将已校验的字节冻结为独立对象，再关联草稿。草稿试听由鉴权接口提供 Range 或短时签名下载。 |
| 已入库曲目与已发布版本 | 现有项目配置、制作档案及正式 COS 版本前缀 | 入库导出与现有 `public/projects`、`src/config/catalog.json` 和 `docs/handwriting` 一致的候选。公开播放器始终读取经过检查的静态版本。 |

少量编辑的写入主要发生在保存和任务状态变化时。把 SQLite 放在运行 API 的机器上，用短事务处理这些写入；音频上传和制图在事务外执行。每天通过在线备份生成数据库快照，异机保存；备份保留期内同时保留被引用的对象，定期恢复一首草稿试播。出现持续写锁争用或需要多台 API 共同写入时，再迁移到 PostgreSQL。经费估算主要取决于草稿保存量、正式播放下行流量和制作任务用量，首版无需单独采购数据库实例。[SQLite 适用场景](https://sqlite.org/whentouse.html) · [SQLite 在线备份](https://sqlite.org/backup.html)

上传凭证由服务端签发，浏览器只拿到当前上传所需权限。桶的 CORS 只放行编辑站点所需的方法和请求头。私有 COS 开启 CDN 回源授权后，CDN 域名可能公开分发相应对象，因此草稿使用独立访问控制；正式文件继续使用现有版本前缀和长期缓存。后台、API、草稿预览及签名响应都使用 `Cache-Control: private, no-store`。[腾讯云预签名上传](https://cloud.tencent.com/document/product/436/14114) · [腾讯云 CDN 回源鉴权说明](https://cloud.tencent.com/document/product/436/18670)

### 启动网页版

网页版与原有本机入口共用同一张编辑页。网页由服务验证账号与密码，手机登录后取得八小时会话，退出立即撤销。受保护的预览地址包含草稿修订号，可以在另一台设备登录后打开。每次保存采用修订号检查；修改录音资料或歌词会重新要求制作手迹与验收。

在腾讯源站准备独立的可写制作检出、持久数据目录以及服务账号。以该账号运行 Node 22.22 或兼容版本，安装锁定依赖和 `ffprobe`；制作手迹还需要上文列出的 Codex、Python、Inko 环境。制作队列与 API 在同一服务，由本机已认证的制曲进程领取作业。服务重启会重新领取中断的作业，修订已变化的作业停止写回。服务端按修订冻结项目配置、LRC、手迹和录音；手机使用与正式播放器相同的 React 阅读组件。预览 URL 不依赖开发服务器端口。

| 环境变量 | 腾讯部署值或用途 |
|---|---|
| `COSCROLL_STUDIO_ORIGIN`、`COSCROLL_STUDIO_PORT` | `https://tongye.me`、`4386`。Node 监听腾讯机器的回环地址。 |
| `COSCROLL_STUDIO_DATA` | 例如 `/var/lib/coscroll-studio`。SQLite、制曲工作目录与缓存保存在这里。 |
| `COSCROLL_USERS_FILE` | 部署时设为 `/etc/coscroll-studio/editors.htpasswd`。文件仅含 `aitoshuu` 的 bcrypt 哈希，服务账号需要读取权限。 |
| `COSCROLL_COS_BUCKET`、`COSCROLL_COS_REGION` | 专用私有桶 `coscroll-studio-1327162705`，地域 `ap-shanghai`。启动时检查私有 ACL。 |
| `COSCROLL_COS_ID`、`COSCROLL_COS_KEY`、`COSCROLL_COS_TOKEN` | 通过服务的私有环境文件注入。使用临时凭据时同时提供 Token，并在到期前更新服务环境。 |

上线后，从手机或电脑打开 `https://tongye.me/CoScroll/studio/`，输入编辑账号 `aitoshuu` 和密码即可登录。忘记密码时，登录源站，执行以下命令并按提示输入两遍新密码：

```sh
sudo htpasswd -B -C 12 /etc/coscroll-studio/editors.htpasswd aitoshuu
```

新密码在下次登录时立即生效。已经登录的设备可以继续使用，直到退出或八小时会话到期。若要让所有设备立即重新登录，可用服务账号打开 `$COSCROLL_STUDIO_DATA/studio.sqlite`，执行 `DELETE FROM sessions WHERE editor = 'aitoshuu';`。

COS 桶 CORS 允许编辑来源 `https://tongye.me` 的 POST；音频 GET 和 Range 通过同源登录接口。给制曲身份桶 ACL 查询、`incoming/*` 的表单上传和读取、`objects/*` 的读取与写入权限。表单绑定单个随机对象、私有 ACL 和准确文件大小，十分钟过期，上限 96 MiB。后台按 ETag 取回上传、用 ffprobe 校验录音后才登记。临时上传可在一天后清理；正式草稿对象的保留期覆盖数据库备份及仍可访问的修订。桶策略、公共访问设置和 CDN 授权需在腾讯账号中核对。[COS 表单上传策略](https://cloud.tencent.com/document/product/436/14690)

从仓库目录加载上述环境后运行：

```sh
npm ci
npm run studio:cos-check
npm run studio:web
```

COS 检查用随机的 64 字节对象核对签名上传、浏览器 CORS、内容摘要、匿名访问拒绝和分段读取。验证身份有删除权限时会清理验证对象。长期运行时将 `npm run studio:web` 配成单实例系统服务，工作目录指向制作检出。腾讯 HTTPS 虚拟主机使用[接入台路由](../deploy/nginx/tencent-coscroll-studio.inc)，与现有播放器路由并列，保留阿里来源限制。核对两端生效配置并执行 `nginx -t` 后再启用。

### 备份、发布和验收

每日通过 SQLite 在线备份保存一致快照，例如在 SQLite CLI 中执行 `.backup /备份目录/studio.sqlite`。把快照异机留存，并保留相应私有对象、制曲源码版本和账号配置。恢复演练使用独立目录，检查数据库完整性并对照摘要试播已有修订。备份包含登录会话，恢复后先执行 `DELETE FROM sessions` 使编辑重新登录。

「验收并入库」写入制作检出。取得相应授权后，才从候选打包、上传正式 CDN、验证并切换腾讯 `coscroll-current`；发布回退沿用已有版本链接。撤回编辑路由只影响接入台。[正式发布与回滚](COSCROLL_RELEASE.md)

本地验收可使用 `COSCROLL_USERS_FILE=<bcrypt账号文件> COSCROLL_STUDIO_PORT=4386 npm run studio:web -- --local-files`，访问 `http://127.0.0.1:4386/CoScroll/studio/`。该显式回环模式用本地对象文件验证操作流程。原来的 `npm run studio` 继续使用原草稿目录。

本轮使用手机尺寸 Chromium 和 WebKit 验证了账号登录、单页布局、打开冻结修订、点击开场后录音前进，以及退出后原预览链接重新要求登录。自动回归覆盖真实 SQLite、并发修订冲突、重启恢复、MP3 导入、音频 Range、跨来源写入拒绝，以及使用 SDK 测试替身的 COS 表单与对象摘要检查。

腾讯上海已建专用私有桶 `coscroll-studio-1327162705`。已从公网对 `incoming/` 发起上传预检，COS 返回 HTTP 200，允许来源 `https://tongye.me`、方法 `POST` 和请求头 `Content-Type`。匿名列桶返回 403。专用 CAM 子用户 `coscroll-studio` 已关联 `CoScrollStudioDraftAccess`。该策略只允许读取此桶 ACL、通过表单上传并读取 `incoming/`，以及写入和读取 `objects/`。新建服务密钥时，腾讯云要求账号绑定的微信验证身份。签名实传与读回待验。腾讯源站已通过 TAT 免密登录，在制作暂存目录校验并运行了 Node v22.24.0。两个正式播放器入口均返回 200，接入台入口当前返回 404。手机登录与草稿播放已在本地移动视口验证，公网手机验收和云端生成新手迹尚待完成。
