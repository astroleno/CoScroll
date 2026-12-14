# CoScroll - 数字经卷体验

## 公网部署规则

正式入口为 [CoScroll](https://aitoshuu.art/CoScroll/)。主站使用驼峰路径和末尾斜杠，两个旧域的项目首页与小写入口经 308 转到主站，保留查询参数。旧域的深层资源和版本标记仍在原域访问，不能把全部路径改为跨域跳转。

听众版交付《心经》和《妙法莲华经》摘编赞诗、各自的 Inko 手写开场、跟随录音的歌词和滚动定位。studio 是独立制作工具，不随静态听众版部署。开发使用 Node 22、`npm ci` 与 `npm run dev`。旧方案、旧 TODO 和早期性能报告只供回溯。

1. **路由** 保留现有入口，仅替换腾讯源站本项目的版本链接。主站以 `/CoScroll/` 为准。旧域入口重定向和子路径大小写规范化分别检查，缺失资源返回 404。
2. **验收** 以主站 HTML 与两个旧域的 `release-health.json` 对照发布清单。主站不提供公开版本标记，不能用它的 403 判断页面故障。
3. **域名与代理**：链接、接口、canonical 和 OG URL（若有）使用当前公网域名。入口覆盖传入的代理头；源站只信任受控网关的原始域名和客户端地址。跨云 HTTPS 校验真实证书与 SNI，不能关闭证书验证。Cookie、浏览器存储和离线缓存继续按域名隔离；流式接口关闭代理缓存与缓冲。
4. **项目范围**：只调整本项目的源站目录、服务和精确路由，保留两个首页、其他项目、DNS、证书续期及安全规则。服务器迁移不改变网站名称、个人网站属性和页面内容。COS/CDN 使用已有不可变版本前缀，保留 MIME、编码、CORS、缓存和音频 Range；密钥、私有环境、数据库、日志及临时传输包不得进入 Git 或公开目录。
5. **发布顺序**：从已确认的源码或线上冻结版本生成产物，记录源码提交、release ID 和 SHA-256；先上传并逐文件核对腾讯候选，验证依赖与健康状态，再原子切换本项目版本链接或网关 include。共享 Nginx 修改前重新读取现网、备份受影响文件，通过 `nginx -t` 后才重载，保留可用回滚版本，不能覆盖并行维护。
6. **验收与交付**：两个域名分别检查正式、小写、大小混写入口、深层页面、查询参数、版本标记、JS/CSS 与项目关键功能，核实首页在主站、旧域深层资源仍在本站，并确认请求实际到达腾讯。邻站和首页必须回归；新功能按本项目测试要求验收。清理本轮测试服务、临时访问凭据及传输包，记录实际未测项；仅将本轮相关文件 commit、push，核对远端提交后交付。

腾讯 HTML、Next 静态路由载荷和版本标记位于 `/www/wwwroot/coscroll-current`，指向 `coscroll-releases/<release-id>/web`。腾讯 COS/CDN 的已有不可变对象继续使用；阿里不再作为本项目的活动文件源站。

项目部署细节见[COS/CDN 发布流程](docs/COSCROLL_RELEASE.md)和[本次腾讯源站迁移](docs/TENCENT_ORIGIN_MIGRATION_20261026.md)。旧文档或工具草案若仍把活动源站写成阿里，应按本节腾讯源站架构审阅后使用，不得直接覆盖现网。


> AI驱动的3D书法与音频同步的沉浸式滚动体验

## 当前基线与经典接入

- [12 月 14 日公网发布与回滚](docs/COSCROLL_RELEASE.md) 包含歌词对齐、静帧重绘和图标更新。当前冻结听众端两首作品，studio 只作内部编辑工具。

- [前端沉浸体验迭代与双站验收](docs/FRONTEND_IMMERSION_RELEASE_20261028.md)：矮屏完整取景、44px 核心热区、系统减少动态效果、录音形式说明及同源语义正文；含 10 月腾讯版本与回滚记录。
- [曲目与专属手写开场制作](docs/TRACK_PRODUCTION.md)：制曲模型自动创作短序，Inko 制作与冻结资源，构建检查每首曲目的完整开场。
- [工程经验与多经典接入规范](docs/CLASSICS_INTEGRATION_SPEC.md)：现有能力、视觉约束、百字模型入库、配置与切换要求、验收及发布。
- [75 个 V2 模型入库](docs/V2_75_MODEL_INTEGRATION_20261023.md)：替换 7 个、补入 68 个，连同原 26 个 OBJ 共 101 个源模型；来源、完整几何校验与交付边界。
- [曲目切换、画面设置与模型占位方案](docs/PLAYBACK_APPEARANCE_MODEL_PLAN.md)：已实现心经/赞诗切换、明确占位与按曲目调色；保留原丝绸背景。
- [妙法莲华经内容核对](docs/LOTUS_SUTRA_CONTENT_REVIEW_20261022.md)：音源指纹、33 句歌词、重复段、时间点与补字依据。
- [手机首载与长帧验收](docs/MOBILE_BOOT_STALL_RELEASE_20261023.md)：无损压缩交付、音频探测、完整模型分片恢复、画面对照和两站实测。
- [七字模型接入记录](docs/PRIORITY7_MODEL_INTEGRATION_20261022.md)：妙、化、竹、海、土、雨、天的正式替换、手机回归、两站发布与性能限制。
- [iPhone 字形分包、加载与长帧验收](docs/IPHONE_PERFORMANCE_RELEASE_20261022.md)：同源字形、完整字体回退、慢网对照与实际性能边界。
- [妙法莲华经接入与公网验收](docs/LOTUS_SUTRA_RELEASE_20261022.md)、[此前无限滚动验收](docs/CONTINUOUS_SCROLL_RELEASE_20261021.md)与 [COS/CDN 发布流程](docs/COSCROLL_RELEASE.md)。

## 新曲目制作流程

[网页版接入台上线方案](docs/TRACK_PRODUCTION.md#网页版上线方案)包含网页登录、SQLite、私有 COS 直传、手机草稿预览和腾讯源站部署步骤。网页版运行 `npm run studio:web`。

新增曲目、接入 MP3/LRC 或替换录音时，连续完成以下流程。由当前负责制曲的模型根据实际歌词自动创作专属序言，再交给 Inko 制作手写开场，用户无需另写文案或逐首提醒。运行 `npm run studio` 可在[本机接入台](http://127.0.0.1:4317)导入、校对和预览草稿。只有 MP3 时，先准备并校准 LRC，尚未接入自动 Whisper 转写。

1. **准备素材与完整配置**：按[经典接入规范](docs/CLASSICS_INTEGRATION_SPEC.md)放入真实 MP3 和匹配的 UTF-8 LRC，创建完整的 `public/projects/<id>.json`，并在 [src/config/catalog.json](src/config/catalog.json) 登记稳定 ID、曲名、演唱者、录音版本和实际时长。LRC 每行一个 `[mm:ss.xx]` 或 `[mm:ss.xxx]` 时间戳；离线核实这份录音的时长、歌词和锚字时间，不能沿用其他版本的数据。仅放入文件不会自动出现在选曲目录。以下命令中的 `<id>` 均替换为实际曲目 ID。

2. **同步字体与锚字模型**：为新增歌词、曲名等用字重新生成首屏字体包，并将字体与 `src/config/entry-font.json` 一起交付：

   ```sh
   python3 deploy/compress-font.py
   python3 deploy/compress-font.py --check
   ```

   锚字可以复用已有模型；新增或替换模型时，按接入规范准备完整几何和字形映射，再执行 `npm run models:prepare`、`npm run models:check`。遇到现有完整字体未覆盖的字，先补齐字形；不能以缺字或未经确认的替代模型交付。

3. **读取资料并自动撰写原创短序**：

   ```sh
   npm run tracks:prepare -- --project <id> --brief
   ```

   制曲模型读取返回的曲目资料、完整歌词和 `sourceDigest`，创作推荐 20–35 字、2–3 行、每行至多 16 字的原创短序。文案紧扣实际唱词，不冒充经文原句，不把摘编歌曲称为全本诵读，也不写点击提示。将结果保存为 `docs/handwriting/<id>/preface.json`：

   ```json
   {
     "text": "第一行原创短序\n第二行原创短序\n第三行原创短序",
     "kind": "original",
     "sourceDigest": "填写本次 brief 返回的完整摘要"
   }
   ```

   `sourceDigest` 绑定实际 MP3 字节、LRC 和录音资料；音频内容改变，即使文件名相同也必须更新。文案由当前制曲模型直接完成，命令本身不另行调用文案模型。

4. **用 Inko 生成并接入专属手写开场**：

   ```sh
   npm run tracks:prepare -- --project <id> --preface docs/handwriting/<id>/preface.json
   ```

   按[制作环境与认证说明](docs/TRACK_PRODUCTION.md#制作环境)准备依赖和 Inko 认证；密钥仅留在制作环境，不进入源码、提交或浏览器。工具检查报价与生成结果，生成真实 Inko 透明手写图、保留来源和生成标识，校验通过后写回配置。人工查看最终图片并逐字核对。缺少认证、生成失败或校验失败时保留原配置并说明阻塞，不能以普通字体或共用“点击开始”图片替代后声称完成。

   输入未变且资源已验收时，运行 `npm run tracks:prepare -- --project <id>` 校验并复用；MP3、LRC、曲名或录音资料改变时，从新 brief 和新短序重新执行。

5. **检查与体验验收**：

   ```sh
   npm run tracks:check
   npm run test:deployment
   npm run test:runtime
   npm run type-check
   npm run build
   ```

   `tracks:check` 核对所有公开曲目的专属序言、输入摘要、图片及制作清单；生产构建和正式打包也会执行开场检查。还须在真实浏览器中覆盖手机竖屏、横屏和桌面，检查新曲目与现有曲目的切换、歌词同步、触摸/Enter/Space 开始及播放暂停。补测手写图失败时的同文普通文字后备，确认仍可手势播放且不会意外自动播放；如实记录未做的真机等检查。

6. **保留正式产物，清理并交付**：曲目配置、音频、LRC、目录登记、字体/模型改动、`public/opening/<id>/` 手写资源、`docs/handwriting/<id>/preface.json` 及其修订目录中的原图、scene ZIP、制作清单均属于正式材料。保留这些来源档案和验收记录，清理本轮截图、临时下载、构建副本及测试页面。提交、推送和公网替换按本次授权及下方[发布与交接规则](#发布与交接规则)连续执行；构建通过本身不代表已上线。

完整制作细节见[曲目与专属手写开场制作](docs/TRACK_PRODUCTION.md)；配置、字体与模型要求以[经典接入规范](docs/CLASSICS_INTEGRATION_SPEC.md)为准。

## 发布与交接规则

提交、推送和公网发布按用户本次授权执行。用户已授权完整发布链路时，连续完成提交推送、部署替换、三域验收和清理。以主站页面、资源和两旧域 `release-health.json` 均匹配本次正式候选作为上线完成标准。

| 域名 | 项目入口 | 兼容入口 |
| --- | --- | --- |
| aitoshuu.art | [主站](https://aitoshuu.art/CoScroll/) | 使用正式大小写 |
| aitoshuu.me | [CoScroll](https://aitoshuu.me/CoScroll/) | [coscroll](https://aitoshuu.me/coscroll/) |
| tongye.me | [CoScroll](https://tongye.me/CoScroll/) | [coscroll](https://tongye.me/coscroll/) |

正式路径固定为驼峰 `/CoScroll/`；旧域小写 `/coscroll`、`/coscroll/` 以 308 跳转到主站正式路径，旧域小写子路径在原域归一，保留曲目参数、重复查询参数和编码子路径。缺失资源仍返回 404。发布标识 `coscroll-<digest>`、CDN 对象前缀及服务器目录沿用原有小写形式。

1. **制曲与检查**：新增曲目或替换 MP3/LRC 时，由制曲模型自动创作专属短序并按[制作流程](docs/TRACK_PRODUCTION.md)生成、冻结真实 Inko 开场；输入未变时复用已验收资源。执行 `npm run tracks:check`、`npm run test:deployment` 和 `npm run test:runtime`，必要检查失败须修复后再发布。
2. **提交与构建**：先将本轮产品改动 commit、push，再从该提交的干净源码生成 `cdn` 正式候选，完成生产构建、类型检查和包校验。可用普通构建副本隔离无关的未提交文件；记录提交 ID、release ID 和交付闭包 SHA-256。
3. **上传与切换**：上传不可变 COS 对象，完整核验 CDN 内容后暂存并核验源站文件。保存配置、当前发布链接、邻站基线与回滚目标；切换前再次核对现网，发现并行维护时按最新状态重新审阅合并，保留其他项目的更新。通过 `nginx -t` 后，原子切换 CoScroll 自身发布链接并按需重载。CDN 校验按现有 10 Mbps 封顶限速，四路、每路最高 150 KiB/s，并与浏览器大文件下载错开。
4. **公网 HTTP 验收**：逐一检查上表主站和四个旧入口，核验三域源站文件及 CDN 交付物的内容摘要、编码、MIME、缓存、CORS 和音频 Range；检查规范跳转、参数保留、真实 404、安全响应头及首页、LuBirth 入口。共享 CDN 内容可完整校验一次，再按域名分别核验现场元数据和跨域行为，记录清楚两种校验口径。
5. **真实浏览器验收**：通过主站和旧域入口覆盖《心经》《妙法莲华经》及本轮受影响曲目；覆盖手机竖屏、横屏和桌面，检查专属手写开场、触摸/Enter/Space 开始、播放暂停及相关交互。补测图片失败时的同文后备，确认无意外自动播放、页面错误或资源泄漏；未做的真机、Safari 等检查如实记录。
6. **清理与回滚保留**：截图查看后删除，关闭本轮测试页面/空间，清理本轮临时候选、构建副本、隔离依赖、脚本和日志。保留正式手写资源及来源档案、生产交付物、旧版本和配置回滚备份；仅清理本轮材料。回滚时核对最新共享配置，合并恢复与旧包 basePath 一致的 CoScroll 规则，保留后续维护。
7. **归档与交付**：将发布身份、三域验收结果、清理结果、回滚依据及未测项写入 `docs/`，再将验证记录 commit、push，核实远端同步后交付。

命令、基础设施和发布细节见 [COS/CDN 发布流程](docs/COSCROLL_RELEASE.md)；完整交接示例见[专属序言与入口大小写公网发布](docs/INKO_CASE_ENTRY_RELEASE_20261026.md)。

下文保留了早期 MVP 的实现说明；新增经典请先阅读接入规范，其中明确区分现状与待实现模块。

## 历史归档（早期 MVP）

以下旧组件、版本与计划不作为当前验收清单。

## 项目概述

CoScroll 是一个结合滚动交互、3D书法模型和音频同步的数字经卷体验应用。通过滚动操作，用户可以体验文字前后交替显示、3D模型同步旋转和音频速度同步的沉浸式阅读体验。

### 核心功能

- 📜 **滚动驱动**: 上下滚动控制整体节奏
- 🎨 **3D书法**: 书法模型根据滚动速度旋转
- 📝 **文字交替**: 一行在模型前方，一行在后方交替显示
- 🎵 **音频同步**: 音频播放速度与滚动速度同步
- 🧘 **沉浸体验**: 简约设计，专注于内容本身
- ✨ **噪点效果**: 程序化生成的噪点纹理，增强视觉质感

## MVP 版本特性

- ✅ 心经文本体验
- ✅ 道字 3D 模型 (003_道.glb)
- ✅ 基础滚动交互
- ✅ 硬编码内容数据
- ✅ 预留 AI 集成接口

## 技术栈

### 核心框架
- **Next.js 14** - React 应用框架
- **TypeScript** - 类型安全
- **TailwindCSS** - 样式框架

### 3D 渲染
- **Three.js** - 3D 图形库
- **React Three Fiber** - React Three.js 集成
- **React Three Drei** - Three.js 工具组件

### 状态管理
- **Zustand** - 轻量状态管理
- **TanStack Query** - 数据获取和缓存

### 音频处理
- **Tone.js** - Web 音频处理
- **Web Audio API** - 原生音频控制

## 项目结构

```
CoScroll/
├── src/
│   ├── app/                    # Next.js App Router
│   ├── components/
│   │   ├── core/              # 核心组件 (ScrollCanvas, TextFlow, Model3D, AudioController)
│   │   ├── ui/                # UI 组件 (Loader, ErrorBoundary)
│   │   └── layout/            # 布局组件
│   ├── hooks/                 # 自定义 Hooks (useScroll, useText, useAudio, useModel, useSync)
│   ├── stores/                # Zustand 状态管理
│   ├── types/                 # TypeScript 类型定义
│   ├── data/                  # 硬编码数据 (MVP 阶段)
│   └── utils/                 # 工具函数
├── public/
│   ├── models/10k/            # 3D 模型文件
│   ├── audio/                 # 音频文件
│   └── images/                # 图片资源
└── docs/                      # 项目文档
```

## 快速开始

### 1. 安装依赖
```bash
npm install
```

### 2. 启动开发服务器
```bash
npm run dev
```

### 3. 访问应用
打开 [http://localhost:3000](http://localhost:3000) 查看应用

## 使用说明

1. **进入体验页面**: 点击首页的"开始体验"按钮
2. **滚动交互**: 使用鼠标滚轮或键盘箭头键控制滚动
3. **观察同步**: 文字、3D模型旋转和音频播放会根据滚动速度同步变化
4. **音频控制**: 点击底部播放按钮控制音频播放

## 开发指南

### 核心组件

1. **ScrollCanvas** (`/src/components/core/ScrollCanvas.tsx`)
   - 主要的 Three.js 画布组件
   - 整合所有核心功能

2. **TextFlow** (`/src/components/core/TextFlow.tsx`)
   - 处理文字的前后交替显示
   - 使用 `@react-three/drei` 的 Text 组件

3. **Model3D** (`/src/components/core/Model3D.tsx`)
   - 3D 模型渲染和旋转控制
   - 支持 GLB 模型加载

4. **AudioController** (`/src/components/core/AudioController.tsx`)
   - 音频播放控制和同步
   - 基于 Tone.js 实现

### 玉质渲染组件系列

#### JadeV6 - 背景环境分离组件
- **路径**: `/src/components/jade/JadeV6.tsx`
- **特性**: 实现背景显示与环境贴图的完全分离
- **技术实现**:
  - `scene.background` = 纯色背景（用户可见）
  - `scene.environment` = HDR 环境贴图的 PMREM（材质采样）
  - 支持 MeshPhysicalMaterial 的 transmission 折射
- **使用场景**: 需要纯色背景但保持高质量折射效果的场景
- **访问路径**: `/jade-v6`

### 3D字幕系统

#### Lyrics3DRenderer - 3D字幕渲染组件
- **路径**: `/src/components/lyrics/Lyrics3DRenderer.tsx`
- **特性**: 基于Troika Text的3D字幕渲染系统
- **核心功能**:
  - "前-后-后"循环空间布局
  - 与锚字3D模型的遮挡交互
  - 动态LOD系统和性能优化
  - 视锥剔除和实例化渲染
- **技术实现**:
  - Troika Text (SDF技术)
  - Zustand状态管理
  - 自适应质量调整
  - 内存管理和垃圾回收
- **使用场景**: 沉浸式3D经卷体验
- **访问路径**: `/lyrics3d-example`

#### Lyrics3DStore - 状态管理系统
- **路径**: `/src/stores/lyrics3DStore.ts`
- **特性**: 统一的3D字幕状态管理
- **核心功能**:
  - 与LyricsController的状态同步
  - 性能监控和自适应调整
  - 锚字模型管理
  - 质量级别控制

### 噪点效果组件系列

#### AdvancedNoiseOverlay - 高级噪点覆盖层
- **路径**: `/src/components/AdvancedNoiseOverlay.tsx`
- **特性**: 程序化生成的噪点纹理，支持多种噪点类型和混合模式
- **技术实现**:
  - 支持 Perlin、Simplex、White、Blue、Pink 噪声
  - 分形布朗运动 (FBM) 实现复杂噪点纹理
  - 多种混合模式：normal、multiply、overlay、screen 等
  - 实时动画和响应式调整
- **使用场景**: 增强视觉质感，添加胶片颗粒感
- **访问路径**: `/noise-test` (测试页面)

### 自定义 Hooks

- **useScroll**: 滚动事件处理和状态管理
- **useText**: 文本数据和段落导航
- **useAudio**: 音频播放控制
- **useModel**: 3D模型管理
- **useSync**: 核心同步逻辑

### 状态管理

使用 Zustand 管理全局状态：
- `scrollStore`: 滚动相关状态
- `contentStore`: 文本内容状态
- `audioStore`: 音频播放状态

## 扩展开发

### 添加新的文本内容

1. 在 `/src/data/mvp-content.ts` 中添加新的文本段落
2. 确保每个段落包含 `anchorWord` 用于模型匹配

### 添加新的 3D 模型

1. 将 GLB 文件放置在 `/public/models/10k/` 目录
2. 在 `mvp-content.ts` 的 `models` 对象中添加模型信息
3. 确保文件路径正确

### 音频集成

1. 将音频文件放置在 `/public/audio/` 目录
2. 在音频配置中指定文件路径
3. 支持 MP3、WAV 等格式

## 性能优化

- 模型预加载和缓存
- 音频流式加载
- Three.js 渲染优化
- 组件懒加载

## 浏览器支持

- Chrome 80+
- Firefox 75+
- Safari 14+
- Edge 80+

要求支持 WebGL 2.0 和 Web Audio API

## 项目状态

### 历史版本 MVP v0.2.0

- [x] 基础框架搭建
- [x] 核心组件开发
- [x] 滚动交互实现
- [x] 3D 模型集成
- [x] 音频同步功能
- [x] 数据结构设计
- [x] JadeV6 背景环境分离组件

### 计划功能

- [ ] LLM 文本分析集成
- [ ] 更多书法模型库
- [ ] 用户自定义内容
- [x] 移动端优化
- [x] 性能监控
- [x] 3D字幕集成系统

## 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建 Pull Request

## 许可证

本项目采用 MIT 许可证。

## 联系方式

- 项目链接: [https://github.com/astroleno/CoScroll](https://github.com/astroleno/CoScroll)
- 问题反馈: [Issues](https://github.com/astroleno/CoScroll/issues)

---

**CoScroll** - 让古典文化在数字时代焕发新的生命力 ✨
