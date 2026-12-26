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

策略有两条独立路径，页面上分别是两个面板：

- **合并流**（「策略覆盖 · 合并流」面板，登录前可填）：应用声明 retention 覆盖 → SDK 与 `DEFAULT_POLICY` 浅合并成完整策略 → 作为 `createSlotSync` 的构造参数 `policy: PolicyConfig`，登录时随 authorize 扩展参数发给网关 → 用户在 WebUI 确认页确认或修改。网关只把它用作**新建 cid 的初始策略**；对已登记的 cid 不生效。要演示合并流，请把 cid 换成一个尚未创建过的命名空间。override 变更后点「登录 / 授权」会先登出清除旧凭据、再以新 policy 重建实例并重新走 authorize（否则 SDK 直接复用现有 token，不会重新授权）。
- **WebUI 预填流**（「策略编辑 · WebUI 预填流」面板，登录后可见）：修改**已登记 cid** 的生效策略。登录后自动调用 `policy.get()` 把当前生效策略预填到表单；修改只是本地草稿，字段非法时不会生成链接。校验通过且相对读取值有变化后，点「打开 WebUI 策略覆盖页面」会打开网关 WebUI 的策略编辑页（`/dashboard?tab=spaces&cid=<cid>&policy=<base64url(JSON)>`，编码同 authorize 扩展参数，见 slot-sync/slotsync#31）并预填表单；需在 WebUI 中核对并保存才会写入网关。该预填 URL 需要网关 WebUI 支持 slotsync#31（不支持时链接仍会打开 Spaces 标签页，但不会带入修改）。「重新读取当前策略」会用网关当前值覆盖草稿。

登录步骤：

1. 打开页面，填网关地址与 cid（应用命名空间），点「登录 / 授权」。
2. 首次登录会自动动态注册 public client，跳转网关 WebUI 登录/确认后回跳，SDK 换取 token。
3. 登录后可见实验面板与操作日志；「策略」面板的 `policy.get()` 返回网关当前生效策略，可分别用两条路径改变它（新建 cid 走合并流确认页，已有 cid 走 WebUI 预填流保存）。
