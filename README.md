# 栈间 · 学习进度管理工作台

## 从任务日历开始

登录后默认显示今天。点日期查看当天任务，数字表示已完成数和总数。输入标题按回车会把任务的开始日期设为所选日期。在「整周」或「待安排」中添加只指定周，随后可在「待安排」里选择星期。已有日期落在所属周之外的任务请打开详情编辑。

点圆圈完成，再点会改为进行中。右侧状态菜单可选暂停、待复习等状态。跨日任务每天可见，修改的是同一条记录，整周只计一次。周进度包含日期与该周相交或归属该周的非归档任务；时长按所属周统计。学习计划页仍可筛选、批量调整和查看看板。

用于自己部署的单管理员学习工作台。周任务、学习路线、项目、笔记和阶段目标保存在你自己的数据库。首次启动是空白工作台，你可以从网页新建内容，也可恢复自己的业务备份。

## 最快开始

1. 安装 [Node.js 24 LTS](https://nodejs.org/en/download/)（至少 24.13），关掉旧终端后再打开，运行 `node --version` 确认。macOS 与 Linux 同样需要 Node.js 24.13 或更新版本。
2. 从 GitHub 下载 ZIP 并解压，或用 Git 克隆。在 Windows 双击 `启动学习工作台.cmd`。在 macOS 或 Linux 打开终端，进入含 `package.json` 的目录后运行 `node server/local.mjs --open`。
3. 浏览器进入 `http://127.0.0.1:4173/`。首次打开时启动程序会把初始化密钥自动交给页面。在页面设置至少 12 个字符的管理员密码。如果浏览器没有自动打开，手动访问该地址并从工作区的 `.private/setup-key.txt` 取初始化密钥。请将管理员密码保存到自己的密码管理器。
4. 在「学习路线」建一条路线，在「学习计划」建一个周目标和一项任务。保存后刷新确认记录仍在。同一浏览器的登录有效期为 90 天，可到「系统设置」管理设备和注销会话。

本地运行无 npm 依赖安装步骤。保留启动终端即可访问，关闭终端会停止服务。以后双击相同入口会加载同一份 SQLite 数据。仅本机可访问本地地址。

| 如果遇到问题 | 处理方式 |
| --- | --- |
| 终端找不到 `node` | 检查安装，重开终端，再执行 `node --version` |
| 终端提示找不到 `server/local.mjs` | 在终端进入含 `package.json` 的工程根目录 |
| 默认端口已占用 | 先看原地址是否已有工作台。需要另一个端口时，PowerShell 先运行 `$env:PORT='4174'`，macOS/Linux 用 `PORT=4174 node server/local.mjs --open` |
| 输入密码后浏览器没反应 | 确认从本地 HTTP 或线上 HTTPS 地址进入，并允许网页执行 JavaScript |
| 想换手机使用同一份数据 | 部署到自己的 Cloudflare 账户，使用部署后的地址 |

也可以把 [AI 本地配置提示词](docs/AI_SETUP_PROMPT.md) 整段交给能访问本仓库的 Codex，自动检查环境、运行测试并打开页面。管理员密码由你直接在浏览器里输入。

## 网页、AI 与云部署

- 「学习计划」可切换列表、看板和日程，支持批量预览、迁移和归档。「学习路线」管理章节与知识点，「工程项目」管理里程碑和测试，「学习资产」管理笔记和资源。
- 「AI 管理」可导出 JSON，把方案交给 ChatGPT 生成变更，再回网页确认。也可给 Codex 单独签发令牌，通过 CLI 或 MCP 操作同一份数据库。可按需选择只读或读写权限。[AI 客户端接入](docs/AI_CLIENTS.md)
- 要让电脑关机后仍可访问，按 [Cloudflare 部署手册](docs/DEPLOY.md) 在自己的账户上创建 Worker 与 D1。每位使用者独立设置管理员密码。线上站点与本地各有一份数据库，迁移业务数据时使用 JSON 业务备份。
- 网站源码变更需要重新发布。增删学习记录和修改进度直接写入数据库。

## 备份、恢复与开发

日常使用「AI 管理 → 下载完整备份」。恢复将以一次新的变更写入数据库，需要先预览并重新验证密码。单次普通提案最多 100 项，业务恢复最多 5000 项、请求 2 MB、预览差异 700 KB。较大的本地备份可在关闭服务后复制 `.private/` 内的 SQLite 数据。D1 整库备份和恢复参见部署手册。数据库整库备份含认证材料，请自行妥善存放。

若忘记密码，在拥有数据库管理权限的电脑操作。在本地先停止服务并备份数据库，再从项目根目录运行以下 PowerShell 命令。它会让旧会话和令牌失效。

```powershell
$secure = Read-Host '输入至少 12 字符的新密码' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
  $OutputEncoding = [Text.UTF8Encoding]::new($false)
  [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) | node scripts/recovery.mjs local
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
  $secure.Dispose()
}
```

在云端恢复时，先备份 D1。把上面最后一项参数 `local` 改成 `cloud`，在受控位置生成 `.private/password-recovery.sql`。再通过部署使用的正确 Wrangler 配置对目标 D1 执行该文件。验证新密码后删除这个 SQL 文件。

```sh
node --test
node scripts/build.mjs
```

`public/` 是界面与记录模型，`server/` 是服务端和本地 SQLite 适配，`migrations/` 是可重复应用的版本化数据库迁移。测试使用独立的临时数据库和虚构记录。`dist/` 是重新构建即可生成的 Worker 产物。

准备分享 GitHub 时，先运行 `git status --short --untracked-files=all` 检查待发布文件。`.private/`、本机数据库、临时云配置、附件和构建产物都在忽略规则里。源代码之外的凭据和个人备份留在各自设备。需要进一步了解可查看 [API 文档](docs/API.md) 和 [设计规范](docs/DESIGN_SYSTEM.md)。
