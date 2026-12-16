# 第一阶段 · Google Sheets 隔离验证

本目录单独部署，不引用网站的 Worker 配置、静态资源、D1 或管理员身份。不设置定时器。验证成功前不启用正式同步。

## 准备测试账号

1. 在 [Google Cloud](https://console.cloud.google.com/apis/library/sheets.googleapis.com) 选择或创建项目，启用 Google Sheets API。
2. 在 [服务账号](https://console.cloud.google.com/iam-admin/serviceaccounts) 创建专用账号，跳过项目角色和用户授权。复制账号邮箱。
3. 在隔离表右上角点击「共享」，仅添加该邮箱为编辑者，保持常规访问权限为「受限」。不要给账号共享整个文件夹。
4. 打开服务账号 → 密钥 → 添加密钥 → 创建新密钥 → JSON。保存在仓库外、仅本人可读的本地目录。不要发送到聊天、Git 或网盘。组织禁止创建密钥时不要关闭组织策略。

## 执行

先确认 Wrangler 已登录正确账户。仅在首次创建或更新隔离 Worker 时运行部署命令。已部署时直接运行验证脚本。使用 PowerShell 7 和 Wrangler 4，在工程根目录操作。

~~~powershell
node --test
node scripts/build.mjs
wrangler deploy --config probe/wrangler.jsonc
~~~

将下面三个占位符替换为本机路径、隔离表网址中 /d/ 和 /edit 之间的 ID、部署输出中自己的 workers.dev 子域名。请核对域名归属，网址末尾不带斜杠。如果使用缓存中的 Wrangler，可追加 -Wrangler 指定 wrangler.cmd 的绝对路径。

~~~powershell
./probe/verify.ps1 -KeyPath '仓库外的密钥路径' -SpreadsheetId '隔离表ID' -WorkerUrl 'https://cs-learning-os-sheets-probe.自己的子域名.workers.dev'
~~~

脚本每次运行会重新生成调用口令，通过标准输入将口令、表 ID、账号邮箱和私钥一起写入隔离 Worker 的 PROBE_CONFIG Secret。Worker 只向固定 Google 端点请求令牌和表格，不接受请求提供的表格、范围或写入值。请在验证期间暂停其他编辑，Google 表格读取与写入之间仍可能发生并发改动。

## 如何判断

- VERIFIED 表示两行初值完全匹配，单独写入 D2 后回读 A1:E2，确认其他九格不变。再用原 Google Sheets 连接器独立核对。
- ALREADY_ACKNOWLEDGED 表示 D2 已经是成功值，本次没有重写。不能单凭此结果认定本次写入成功。
- AUTH_FAILED 请核对服务账号和密钥是否有效。READ_403 或 WRITE_403 请检查 API 启用情况、表格编辑权限和 D2 保护范围。
- INPUT_MISMATCH 表示未写入。核对工作表名、表头和测试行，包括公式与空格。
- VERIFY_FAILED、RECHECK 错误或网络超时可能发生在写入之后。先人工核对十格，勿盲目重置 D2。

完成后移除隔离 Worker 的 PROBE_CONFIG，撤销测试表共享。若账号密钥仅用于测试，在 Google Cloud 删除对应密钥并清理下载副本。

参考 [服务账号 OAuth](https://developers.google.com/identity/protocols/oauth2/service-account)、[密钥管理](https://cloud.google.com/iam/docs/keys-create-delete)、[Sheets 单范围更新](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/update)、[Cloudflare Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)。
