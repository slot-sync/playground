# SlotSync Playground

SlotSync SDK（`@slot-sync/slotsyncjs`）的可视化演练台：独立静态站点 + Electron 壳，用来演示 SDK 能力。

## 运行

依赖：Node.js + pnpm（版本由 `package.json` 的 `packageManager` 锁定）。

```bash
pnpm install
pnpm electron:dev         # 先 vite build，再用 Electron 打开（内嵌 127.0.0.1:4173 静态服务）
```

其他脚本（`pnpm` + 脚本名，等价于 `pnpm run <脚本>`）：

| 命令 | 说明 |
|---|---|
| `pnpm dev` | 纯浏览器开发模式（Vite，端口 5174） |
| `pnpm build` | 构建静态产物到 `dist/`（可部署到任意静态托管） |
| `pnpm preview` | 预览构建产物（端口 5174） |
| `pnpm electron:start` | 用 Electron 打开已有 `dist/`（需先 build） |
| `pnpm dist` | 先 `vite build`，再用 electron-builder 打当前平台的免安装包到 `release/` |
| `pnpm check` | `svelte-check` 类型检查 |
| `pnpm lint` | ESLint |

Electron 壳的行为：主进程在 `127.0.0.1` 探测端口起本地静态服务器（起始端口可用环境变量 `PLAYGROUND_PORT` 覆盖；被占时顺延到下一个空闲端口），`BrowserWindow` 只加载自己 bind 成功的那个地址，实际 origin 显示在窗口标题与启动日志里。这样页面 origin 是合法的 loopback http，动态注册的 `redirect_uri`、localStorage/IndexedDB、PKCE 回跳都能正常工作。壳带单实例锁：重复启动会聚焦已有窗口并退出。

## 打包与 CI

产物为免安装压缩包（win `zip` / linux `tar.gz` / mac `zip`）未签名。

CI 在 `.github/workflows/desktop.yml`，matrix 覆盖 5 个目标：win x64 / win arm64 / mac arm64 / linux x64 / linux arm64。每个目标在对应 runner 上 `pnpm install` → `pnpm build` → `electron-builder`，产物以 `playground-<platform>-<arch>` 名字上传为 artifact。

Web 站点部署在 `.github/workflows/pages.yml`：`main` 分支 push（或手动触发）跑 `pnpm build` 后用官方 `actions/deploy-pages` 发布到 GitHub Pages（`base: './'` 为相对路径，可直接挂项目子路径，无需额外配置）。需先在仓库 Settings → Pages → Build and deployment → Source 选 **GitHub Actions**，否则 deploy 作业会因 Pages 未启用而失败。

## 网关前置

- 动态注册端点开启：`slotsync.oauth.registration.enabled=true`（默认开启）。
- `redirect_uri` 即页面 origin 根路径；loopback http 属于动态注册的合法例外。
- 页面 origin 变化（端口顺延）会改变 `redirect_uri`，SDK 会按新 scope 重新动态注册 client（网关确认页需重新点同意）。

## 使用

登录步骤：

1. 打开页面，填网关地址与 cid（应用命名空间），点「登录 / 授权」。
2. 首次登录会自动动态注册 public client，跳转网关 WebUI 登录/确认后回跳，SDK 换取 token。
3. 登录后可见连接状态条、标签页（工作台（读写）/ 订阅 / 并发写 / 缓存 / slot 列表 / 策略 / API 覆盖）与操作日志：桌面端日志并排固定在右侧；窄屏单栏时日志接在正文之后、不悬浮遮挡内容。切换标签页不会丢失已开的订阅与运行中的实验。操作日志按类型（操作/事件/缓存/错误）与级别筛选、可搜索、可暂停跟随，点一行展开请求参数与响应。

界面说明：

- 顶栏：品牌图标（playground 在项目 icon 右下叠一个播放徽标）、build SHA、GitHub 仓库链接、主题单按钮（跟随系统 → 浅色 → 深色循环，持久化在 localStorage）。
- 工作台（读写）：读取卡（get / getSWR + 当前值，按本地时区显示最近同步时间）、写入卡（CodeMirror JSON 编辑器，实时校验 JSON 合法性；put / putConditional / delete / deleteConditional + 条件写重试上限）、代码示例卡（随当前 sid 与写入内容实时生成、Shiki 高亮、可复制，标注 slotsyncjs 版本）。
- API 覆盖：按 SDK 最细粒度接口列出对应的页面入口。

### 策略流

两个策略流程分开放：「合并流」在连接页（未登录/重新连接时可见）的「新建 cid 的初始策略」折叠区里填；「WebUI 预填流」在「策略」标签页。

- **合并流（新建 cid）**：在连接页「新建 cid 的初始策略」中填 retention 覆盖 → SDK 与 `DEFAULT_POLICY` 浅合并 → 作为 `createSlotSync({ policy })` 的构造参数，登录时随 authorize 扩展参数提交 → 用户在 WebUI 确认页确认或修改。网关只把它用作**新建 cid 的初始策略**，对已登记的 cid 不生效；要演示请换一个未创建过的 cid。override 变更后点「登录 / 授权」会以新 policy 重建实例（不会登出）；policy 只在 authorize 时作为只读建议提交，仅对新建 cid 生效，已登记的 cid 不受影响。
- **WebUI 预填流（已有 cid）**：「策略编辑 · WebUI 预填」在登录后自动调用 `policy.get()` 预填表单；修改只是本地草稿，字段非法时不会生成链接。校验通过且相对读取值有变化后，点「打开 WebUI 策略覆盖页面」会打开网关 WebUI 的策略编辑页 `/dashboard?tab=spaces&cid=<cid>&policy=<base64url(JSON)>`（编码同 authorize 扩展参数，契约见 [slot-sync/slotsync#88](https://github.com/slot-sync/slotsync/pull/88)；无状态构建器见 [slot-sync/slotsync#105](https://github.com/slot-sync/slotsync/issues/105)，随 npm `@slot-sync/slotsyncjs@1.0.0-next.7.1` 发布）；需在 WebUI 中核对并保存才会写入网关。网关需运行包含该改动的 WebUI 版本，旧版本仍会打开 Spaces 标签页但不会带入修改。预填链接直接用 SDK 的无状态纯函数 `policyEditUrl()` 生成（传入草稿完整策略，不需要构造实例、无网络与写入）。「重新读取当前策略」会用网关当前值覆盖草稿。
- 「策略」标签页下方「当前生效策略」卡的 `policy.get()` 返回网关当前生效策略。

### v1 读契约（工作台（读写））

- `get` 是透传读：直连网络，仅在 `NetworkError`（断网等）时回退本地缓存，无缓存则抛 `NetworkError`。
- `getSWR` 是显式 stale-while-revalidate 读：命中缓存立即返回当前缓存值并后台刷新，刷新结果写回缓存后再次读取即为新值（同时推给该 sid 的订阅者）。要看「先旧后新」：先在线建立旧缓存 → 另一端改写该 sid → 未订阅的本端立刻点 `getSWR` 得到旧值，稍后再次读取得到新值。已订阅本 sid 时，订阅和推送会先把缓存刷新为新值，此时 `getSWR` 直接返回新值。订阅变更推送与退订统一在「订阅」标签页管理（可同时订阅多个 sid），「工作台（读写）」页不再重复订阅入口。

### 缓存页

- `cache.maxEntries` / `cache.maxBytes` 是 SDK 构造参数，改动后需点「应用并重建实例」（走 `createSlotSync` 重建）才生效；留空为默认（256 条 / 32 MiB），0 关闭本地留存，淘汰按最久未用。只接受留空或非负整数，负数/小数等非法输入会被拒绝并提示，不会传入 SDK 或写入配置。
- 「缓存」标签页提供容量配置与浏览器网络状态徽标；getSWR / get 缓存探针复用「工作台（读写）」标签页的按钮，不再重复一套。

#### 缓存契约演示步骤（需网关 + 双 tab / 断网配合）

1. **离线回退**：在线时在「工作台（读写）」页点 `getSWR` 建立本地缓存 → 用 DevTools 切 Offline（或断网）→ 点 `get` 返回缓存值；换一个从未读过的 sid 再点 `get` → 抛 `NetworkError`。
2. **tab 隔离**：同源开两个 tab。tab A 在线时用 get/getSWR 对某 sid 建立缓存；两个 tab 同时断网后分别点 `get`：A 返回缓存值，B（从未缓存该 sid）抛 `NetworkError`——同源 tab 不共享本地值。
3. **清理矩阵**：logout、refresh 被拒（`auth-expired`）、网关删 cid（`cid-deleted`）都会清掉该 cid 作用域的缓存（跨 tab 生效）。验证：建立缓存并断网确认 `get` 能回缓存 → 恢复网络执行清理动作 → 重新授权后直接断网再点 `get` → 应抛 `NetworkError`（缓存已被清）。
4. **容量上限**：把 `maxEntries` 设为 1 并「应用并重建实例」→ 在线依次 getSWR 两个不同 sid → 断网后分别点 `get`：较早的 sid 已被淘汰（抛 `NetworkError`），最近读过的仍在缓存。
