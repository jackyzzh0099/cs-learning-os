# 管理 API v1

所有路径在站点地址后接 `/api/v1/`。网页使用 HttpOnly Cookie，写请求校验同站 Origin。外部程序发 `Authorization: Bearer <令牌>`。从网站的「AI 管理」签发独立凭据。`read` 只可查询，`write` 可预览与提交允许的业务修改。凭据管理、删除和恢复走网页。

| 方法与路径 | 用途 |
| --- | --- |
| GET state | 返回 schema、全局 revision 和记录数组 |
| GET records | 分页查询。可传 id、kind、status、week、priority、track、routes、projects、goals、concepts、chapters、q、from、to、sort、page、limit |
| GET summary | 使用相同筛选汇总真实数据 |
| GET export | 导出业务 JSON。选择记录范围时 partial 为 true。 |
| GET schema | 返回记录类型、字段、字段适用范围、关联类型 |
| GET history | 返回最近 100 次操作的概要 |
| POST preview | 校验方案并返回签名预览。mode 默认为 edit，可用 undo 预览指定 target 历史版本。 |
| POST commit | 提交完整的签名预览对象。版本相同且预览有效时整批写入。 |

日期用 `YYYY-MM-DD`，周字段使用周一的日期。排序可用 `title` 或 `updated`，默认按 order 和 ID。页号从 1 开始，默认 50，最多 200。更新使用 `record` 字段承载部分更新。省略字段便保留当前值，`null` 表示清除可选字段。记录类型与 ID 不可变更，引用必须指向现有且类型匹配的记录。

```json
{"revision":0,"ops":[{"action":"update","id":"ch-2.4","record":{"status":"已完成"}}]}
```

把 revision 换成刚查询的值。POST 到 preview。审查返回的 `counts` 与 `data.diff` 后，将完整预览作为 POST commit 的 `preview` 字段值。预览与当前身份绑定，10 分钟内有效。服务端签名覆盖实际差异和源版本。并发改动后重新生成预览。提交可用同一预览安全重试，幂等记录与操作历史一同保留最近 100 次。只处理工具通过接口取得的记录字段。

| 状态 | 处理 |
| --- | --- |
| 400 / 415 | 修正 JSON 和 Content-Type |
| 401 | 检查有效期、登录和 Bearer 凭据 |
| 403 | 检查权限、变更确认或签名 |
| 404 | 刷新，核对记录 ID、路径或历史版本 |
| 409 | 数据版本已变化。读取当前数据并重做预览。 |
| 410 | 预览已过期 |
| 413 | 减小方案；较大数据库迁移请参考部署手册 |
| 422 | 修正字段、类型、日期、关联或操作数量 |
| 429 | 登录限流。等待十分钟。 |
| 500 | 检查运行进程、绑定和迁移 |

复制命令与完整签名文件示例见 [AI 接入手册](AI_CLIENTS.md)。机器可读契约见 [OpenAPI](openapi.yaml)。未来如需不兼容字段或语义变更，另建 API 版本，并保留已有 v1 调用的迁移窗口。
