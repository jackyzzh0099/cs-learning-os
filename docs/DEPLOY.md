# 把学习工作台放到云上

适用于自有 Cloudflare 账户。第一次建议先在电脑上完成一次登录、创建任务、刷新并导出 JSON。接下来再做云部署。你会得到一个可在其他设备访问的 HTTPS 地址，学习数据存放在你账户下的 D1 数据库中。文档核验日期为 2026-12-04。

## 1. 看懂三个部件

| 部件 | 可以怎么理解 | 什么时候需要操作 |
| --- | --- | --- |
| Worker | 运行网页和管理接口的服务端程序 | 更新软件时部署 |
| D1 | 云上的 SQLite 数据库，保存任务、笔记、授权和历史 | 首次建库、升级表结构、备份或恢复 |
| Wrangler | 你电脑上的 Cloudflare 管理命令 | 管理上述两个资源 |

网页版和 AI 工具共用同一个接口。手机勾选任务后，电脑重新读取就能看到新版记录。部署时程序引用已有数据库的 ID，因此后续发版务必保留这个 ID。本地 SQLite、Wrangler 模拟的 D1、你账户里的远程 D1 各有独立数据。

## 2. 免费额度与你的使用场景

| 项目 | Workers Free 当前限制 | 实际影响 |
| --- | --- | --- |
| 动态请求 | 每账户每天 100,000 次，每次 CPU 时间 10 ms，内存 128 MB | 登录、读取计划、提交变更会调用 Worker。等待数据库的时间与执行计算的 CPU 时间分别计量 |
| 外部调用 | 每次请求至多 50 个子请求，最多同时打开 6 个向外连接 | 这是向外联系服务的限制，手机和电脑可以分别登录 |
| 数据库 | 每账户最多 10 库，单库 500 MB，合计 5 GB | 个人项目只需一个生产库。整段教材、视频和二进制文件可用链接记录 |
| 数据库读写 | 每账户每天读 500 万行、写 10 万行，按扫描和写入的行计量 | 单次打开总览可能读取多条记录。达到读写限额会报错，日额度在 UTC 00:00，即北京时间 08:00 刷新 |
| 文件与恢复 | 每版最多 20,000 个静态资源，单个最多 25 MiB；Free 的 D1 时间点恢复窗口为 7 天 | 本工程的网页资源较小。超过一周的恢复要依赖自己保留的备份 |

举个估算例子：若每天发出 300 次程序请求，每次平均读取 300 行，每日新增、修改和索引写入合计 2,000 行，约用请求额度的 0.3%、读额度的 1.8%、写额度的 2%。这是用来理解计量单位的假设。实际读写数可在 D1 的 Metrics 页面查看。鉴权和大批量导入的 CPU 用时需在自己的 Free 账户实测。达到容量上限要腾出空间或迁移。免费套餐超额时保留 Free 并处理拒绝请求，避免点选升级。[Workers 价格](https://developers.cloudflare.com/workers/platform/pricing/) · [Workers 限额](https://developers.cloudflare.com/workers/platform/limits/) · [D1 价格](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 限额](https://developers.cloudflare.com/d1/platform/limits/)

这是默认免费套餐，没有试用倒计时。Workers 产品页说明免费入门无需信用卡。免费账户实际注册仍取决于邮箱验证和平台风控。如果界面要求购买服务或添加付款方式，可以先保留本地版本，在账户的 Billing 中确认套餐后再继续。Worker 按请求执行，D1 闲置时无计算费，个人电脑关机不影响云站点。官方资料未给出对闲置账户数据永久留存的承诺；平台政策、封号和误删都会影响数据可用性。[Workers 产品页](https://www.cloudflare.com/products/workers/) · [注册与邮箱验证](https://developers.cloudflare.com/fundamentals/account/create-account/) · [D1 计费](https://developers.cloudflare.com/d1/platform/pricing/)

**从大陆使用。** 下面的免费方案使用国际网络。Cloudflare 在中国大陆境内的 China Network 属于 Enterprise 附加订阅，有独立的接入条件。公开文档不能证明你的校园网、家中宽带或蜂窝网络总能打开特定的 `workers.dev` 地址。注册时使用自己能收取验证邮件的邮箱；本次未代你验证注册资格、绑定付款方式或在校园网实测。先用两种常用网络打开登录页并各保存一次测试任务，再把云端当作主库。[免费子域名](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) · [China Network 条件](https://developers.cloudflare.com/china-network/)

## 3. 准备账户和终端

1. 注册或登录 Cloudflare，完成邮箱验证。进入 Workers & Pages，若首次提示创建 `workers.dev` 子域名，选一个可用名称，稍后它将出现在地址中。[Cloudflare 控制台](https://dash.cloudflare.com/)
2. 在 Windows 安装 Node.js 24.13 或更高的 24.x LTS，保留 npm 选项，安装结束后新开 PowerShell。npm 会提供 `npx.cmd`，它负责运行 Wrangler。Linux 对应命令为 `npx`。[Node.js 下载](https://nodejs.org/en/download)
3. 把工程解压到固定目录，例如 `D:\Projects\cs-learning-os`。打开里面含 `package.json` 的文件夹，在资源管理器地址栏输入 `powershell` 并回车。执行以下命令，确保版本号正确，最后一项返回 `True`。

```powershell
node -v
npx.cmd --version
Test-Path .\wrangler.jsonc
```

4. 以下命令使用 Wrangler 4；第一次运行会经 npm 下载命令行工具。浏览器打开授权页时核对 Cloudflare 账户，授权后回终端。最后一条会显示你有权限管理的账户。

```powershell
npx.cmd --yes wrangler@4 login
npx.cmd --yes wrangler@4 whoami
```

## 4. 第一次部署

1. 打开工程根目录的 `wrangler.jsonc`，查看 `d1_databases` 中的 `database_name`。在终端输入下列两行；提示输入时把该名称原样填进去，保留字母、连字符和大小写。

```powershell
$dbName = Read-Host '填写配置里的 database_name'
npx.cmd --yes wrangler@4 d1 create $dbName
```

2. 复制结果中的 `database_id`（UUID）。在已有的 `d1_databases` 条目里填入这个 ID，保留原有 `binding` 名 **DB** 和迁移目录。若 Wrangler 询问是否自动改配置，选择手工维护已有条目，避免 DB 重复。建库成功后无需再创建；忘记 ID 可执行 `npx.cmd --yes wrangler@4 d1 list`。[D1 命令](https://developers.cloudflare.com/d1/wrangler-commands/)
3. 生成发布文件，再检查和执行首次远程迁移。每行成功后再执行下一行。`--remote` 指向云端；`migrations apply` 会建立表并记录已执行的迁移。第一次应看到初始迁移成功，第二次列出迁移时应没有待执行项。

```powershell
node scripts/build.mjs
Test-Path .\dist\server\index.js
npx.cmd --yes wrangler@4 d1 migrations list DB --remote
npx.cmd --yes wrangler@4 d1 migrations apply DB --remote
npx.cmd --yes wrangler@4 d1 migrations list DB --remote
npx.cmd --yes wrangler@4 deploy
```

4. 保存部署输出中的完整 `https://…workers.dev` 地址。首次设置需要部署者控制的 `SETUP_KEY`。先在密码管理器生成至少 32 个随机字符并暂存，运行以下命令，在 Wrangler 的隐藏输入框粘贴。有了这个秘密，才可给新库设置第一个管理员密码。不要把它写进 `wrangler.jsonc` 或发到聊天里。[Cloudflare Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)

```powershell
npx.cmd --yes wrangler@4 secret put SETUP_KEY
```

5. 浏览器打开上一步的 HTTPS 地址。在首次设置页面输入初始化密钥，设置独立的管理员长密码，存进密码管理器。账户建好后，其他设备通过管理员密码登录。该库的初始化入口此时已关闭。
6. 新建一条名称容易识别的任务并刷新页面，用手机登录同一地址查看。再用无痕窗口打开，确认未登录时只能看到登录流程。把测试任务归档。第一次迁移个人数据前，分别导出本地业务 JSON 和云端现状，然后按网页导入的差异预览逐项确认。

## 5. 更新软件及自动部署

日常任务与笔记直接在网页或授权工具里更新。功能代码变化时，在工程里运行测试、构建，给生产库备份，再执行 `d1 migrations list DB --remote`。有新迁移时读一遍新增 SQL，确认兼容已有数据后再 `apply` 和 `deploy`。已经上线过的迁移文件保持原样，通过新增迁移升级。

使用 GitHub Actions 时，先确认手动部署成功，再设置工程已有的 `.github/workflows/deploy.yml`。它在手动触发或推送到 main 分支时运行，按测试、构建、迁移、部署的顺序执行。

1. 在仓库的 Settings → Environments 创建 `production` 环境，在其中的 Environment secrets 添加下表三个值。若你的仓库界面或套餐没有 Environments 配置入口，可在 Settings → Secrets and variables → Actions 创建同名仓库级 secrets，然后通过手动运行验证；若工作流因环境权限无法运行，仍可按第 4 节在本机发布。
2. 在 Settings → Secrets and variables → Actions → **Variables** 建立仓库级变量 `ENABLE_DEPLOY`，值为小写 `true`。这是部署作业的开关，放在 Secrets 里不会启用该作业。
3. 打开 Actions → Deploy learning workspace → Run workflow，选择 main 运行一次。作业显示 skipped 时先看开关；在 Configure database 或 Migrate and deploy 报错时先检查三个凭据和对应账户。验证成功后，以后的软件更新可通过推送 main 触发。

| Secret 名称 | 去哪里找 |
| --- | --- |
| CLOUDFLARE_API_TOKEN | 在 Cloudflare 创建一枚独立的 CI Token，限定自己的目标账户，为发布 Worker 和执行 D1 迁移配置所需权限。可从 Edit Cloudflare Workers 模板开始，并核对 D1 Edit 权限 |
| CLOUDFLARE_ACCOUNT_ID | Cloudflare 控制台的 Account ID，或本机 wrangler whoami 输出的目标账户 ID |
| CLOUDFLARE_DATABASE_ID | wrangler d1 list 中生产库 cs-learning-os 的 UUID |

网站登录密码、学习管理 Token、初始化密钥与部署 Token 分别承担不同职责。控制台保留 `SETUP_KEY`，GitHub 无需知道它的内容。[Cloudflare GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)

在 GitHub 的 Actions 页检查运行结果，定位第一个红色步骤。仓库中的软件版本与生产部署时间应能对上。GitHub 私有仓库的 Actions 有自己的免费用量；保持默认标准 Linux runner，核对 Billing 及超额消费设置。如果自己的 GitHub 用量已耗尽，可以继续本地测试和手动发布。[GitHub Actions 计费](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

## 6. 备份、演练与回滚

- **业务 JSON** 适合日常携带、导入和迁移。定期从网站导出，并在另一个本地数据库试一次恢复，检查任务、项目和关联。只在打算向 AI 分享哪些内容时才单独导出对应范围。
- **完整 D1 SQL** 包含认证信息和变更历史。请放在自己控制的加密目录，在 Git 仓库外保存。以下命令由你选择目录，给备份文件加上时间。请先在文件管理器建立该目录。

```powershell
$backupDir = Read-Host '输入已有的加密备份目录完整路径'
$snapshot = Join-Path $backupDir ("learning-{0}.sql" -f (Get-Date -Format yyyyMMdd-HHmmss))
npx.cmd --yes wrangler@4 d1 export DB --remote --output $snapshot
Get-Item -LiteralPath $snapshot | Select-Object Name, Length, LastWriteTime
```

要演练 SQL 恢复，使用一个新名称建立**空的演练库**，然后向这个新库导入。先用 `d1 list` 核对生产库名称、演练库名称和 ID。导入期间保持演练库未绑定到对外站点。库里含复制出的认证记录，演练后应按自己的数据保留计划处理。[D1 导出和导入](https://developers.cloudflare.com/d1/best-practices/import-export-data/)

```powershell
$drillName = Read-Host '输入新的、专用于这一次恢复演练的数据库名称'
npx.cmd --yes wrangler@4 d1 create $drillName
npx.cmd --yes wrangler@4 d1 execute $drillName --remote --file $snapshot
npx.cmd --yes wrangler@4 d1 execute $drillName --remote --command "SELECT kind, COUNT(*) AS total FROM records GROUP BY kind"
```

**发布后网页报错**时，先判断这是程序问题还是数据误操作。程序回滚可在 Workers & Pages → 目标 Worker → Deployments 选择一个与当前表结构兼容的旧版本并 Rollback。Worker 版本回滚只切换程序。若已经执行不兼容的表迁移，先在副本验证修复方案再处理生产库。[Worker 回滚](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

**要恢复整库到误操作前**时，暂停所有端写入，先导出当前 SQL。使用 D1 Time Travel 查询目标时刻的 bookmark，时间必须带时区。核对生产库 ID、目标时间和预计损失的后续变更，再执行 restore。单条任务或近期批量改动优先在站内历史里撤销，便于保留其他正常修改。整库回退也会回退会话和 Token 的撤销状态，恢复后须重新审查并撤销不应保留的授权。[D1 时间点恢复](https://developers.cloudflare.com/d1/reference/time-travel/)

```powershell
$restoreTime = Read-Host '输入目标时刻，如 YYYY-MM-DDTHH:mm:ss+08:00'
npx.cmd --yes wrangler@4 d1 time-travel info DB --timestamp $restoreTime
```

只有确认需要**覆盖当前生产库**后，才运行 `npx.cmd --yes wrangler@4 d1 time-travel restore DB --timestamp $restoreTime` 并核对提示。恢复完成后重新登录，检查数据、授权和数据表版本，必要时运行兼容的迁移。七天窗口之外，需要用自己保存的备份恢复。

## 7. 常见故障

| 看到什么 | 怎样判断并继续 |
| --- | --- |
| 找不到 node 或 npx；PowerShell 阻止执行脚本 | 重开终端，检查 Node 安装是否含 npm。Windows 示例显式使用 npx.cmd；Linux 用 npx |
| 配置里有空 ID、提示找不到数据库 | 运行 whoami 和 d1 list，核对账户、DB 绑定和 UUID，再回到工程根目录 |
| 页面说表不存在 | 检查 migrations list DB --remote 的结果；本地 SQLite 的迁移不会传到云端 |
| 提示初始化密钥无效 | 核对当前网站、部署的 Worker 名称、SETUP_KEY 的拼写。已建立管理员的数据库应使用登录入口 |
| 忘记管理员密码 | 查阅工程 README 的密码恢复小节。拥有本地数据库者运行 node scripts/recovery.mjs local；云库使用 cloud 模式生成恢复 SQL，由实际拥有相应生产 D1 权限的人执行 |
| 达到请求或数据库日额度 | 在 Worker 与 D1 Metrics 查看请求数、读取行数、写入行数，先暂停重复导出和自动化；日额度刷新后再试 |
| Worker 提示 CPU 超限或 1102 | 查看 Workers Metrics。分别测试登录、读取、单条保存；缩小批量后重试。保留准确时间及请求路径供排查 |
| 校园网打不开，换蜂窝数据可打开 | 记录失败网络和时间，检查同一正式 URL；先在可用网络导出数据。需要离线过渡时把 JSON 导入本地，从一个主库继续记录，避免形成两个待合并的版本 |
| 数据需要搬离 Cloudflare | 在源站导出业务 JSON。启动本地 Node 版，在空库设置管理员并导入，核对各类记录数和关系、重新签发 Token。迁移期间暂停旧站写入。这个备用方式要求自己的电脑在使用时开机 |
