# Google Sheets 运维

现有实例的专属工作簿链接与督导提示词保存在本机受 Git 忽略的 .private/handoff 目录。不要把个人账号 JSON、令牌或数据库备份加入仓库。未配置 SHEETS_CONFIG 时自动处理直接返回。若完全不用此功能，可在部署配置移除 triggers。

## 环境

先按 probe/README.md 做隔离读写。正式表应为私有原生表格，只给专用服务账号编辑权限，禁止公开链接。服务账号不需要项目 IAM 角色。启用 Google Sheets API。使用 Cloudflare Secret SHEETS_CONFIG 保存单行 JSON，其中 spreadsheet 为表格 ID，client_email、private_key 取自服务账号。通过安全标准输入或 Cloudflare 控制台 Secret 类型录入，禁止在命令参数、vars、前端或日志中保存。换密钥时先验证新密钥再撤销旧密钥。

每个表 5000 行、20 列，首行冻结。按固定 sheetId 配置以下表格，不能只改名称。除 Commands 表头外，首轮同步生成内容。

| sheetId | 名称 | 用途 |
| --- | --- | --- |
| 0 | Context | 当天摘要和全局版本 |
| 1 | Tasks | 任务与累计耗时 |
| 2 | History | 已应用命令、近期变更和时长 |
| 3 | Milestones | 阶段目标 |
| 4 | Preferences | bridge.preferences 笔记 |
| 5 | Commands | 只在表尾追加 A:H，I:K 留空 |
| 6 | SyncStatus | 心跳和最后一次成功发布 |

Commands 第一行 A:K 顺序见 server/commands.mjs 的 header。前七列不可变，H 写 PENDING。禁止排序、插行、重命名、移动工作表或并发修改已追加的行。快照区域由网站管理，手工修改会在下次发布时丢失。镜像只读是使用约定，工作簿编辑者在技术上拥有写权限。所有编辑者均可能提交有效命令，分享权限即委托有限写入能力。

## 发布和恢复

按 DEPLOY.md 发布，先 node --test，再 node scripts/build.mjs，随后应用 D1 迁移并部署。检查 Cron 为每五分钟一次。正常发布会在网站提交后异步启动，上海日期变化也会刷新快照。手动同步强制重发。暂停仅阻止后续自动调用。每次最多五条，三分钟租约，故障按 1、2、4、8 分钟递增到 60 分钟，实际按 Cron 周期取整。测试连接只读命令表头。

网站管理 API 为 /api/v1/bridge，需管理员会话。GET 返回诊断和最近 30 条回执。POST 传 JSON 对象，action 可为 test、manual、retry、pause、resume。数据库处理时将指纹和回执与业务记录放入同一批事务。请求无回执时保留原行，下一轮按 ID 恢复。命令行上的 PENDING 在异常时可能已提交，不能盲目换 ID。永久错误用 REJECTED 或 CONFLICT，处理中的互斥由 D1 租约维护，故障显示在管理页。

403 检查 API 和共享权限，404 检查 ID，HEADER 检查表头，AUTH 核对密钥，CAPACITY 检查行数。按需使用手动同步修复表格。不要清空回执表。完整容灾需 D1 备份，网页业务 JSON 不含命令回执。恢复旧库或切换表格前暂停调度，先核对已处理 ID 和版本，避免回放。

免费额度估算以单实例每天 288 个周期计。无命令时每轮一次 OAuth、一次 Sheets 读、一次批量写、约三次 D1 状态行写。数据变化或有命令时会复核队列，额外读取业务记录并在同一批次发布。大表和大量历史会提高 CPU、内存和传输量。接近容量应先暂停并规划扩容或分页，不得通过删除历史腾空间。
