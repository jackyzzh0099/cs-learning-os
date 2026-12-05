# Windows 加密配置向导

需要 PowerShell 7（`pwsh.exe`）。在网页「AI 管理 → 创建令牌」签发自己的令牌，先选只读验证，再按需要签发业务读写令牌。把一次性显示的值先存入密码管理器。

在本项目根目录执行：

```powershell
pwsh.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\cloud-agent.ps1 configure
```

输入站点根地址，例如本地 `http://127.0.0.1:4173`，或自己部署的 HTTPS 地址。令牌在隐藏输入框里粘贴。凭据经 Windows DPAPI 加密后存入项目私有目录，仅同一 Windows 用户在该电脑能解密。向导保存后会运行一次只读查询。

```powershell
pwsh.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\cloud-agent.ps1 check
pwsh.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\cloud-agent.ps1 cli list kind=task
```

使用 Codex MCP 时，在同一目录运行：

```powershell
$launcher = (Resolve-Path .\tools\cloud-agent.ps1).Path
$shell = (Get-Command pwsh.exe).Source
codex mcp add cs_learning -- $shell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $launcher mcp
codex mcp get cs_learning
```

重新启动 Codex，要求查询任务列表。需要给多个站点分别配置时，给不同 MCP 工具使用不同名称，并设置 `LEARNING_PROFILE_DIR` 指向各自的私有目录。已有同名工具时先用 `codex mcp get` 查看。配置应指向你自己的工作台。401 时检查站点、权限与令牌有效期。连接超时时确认该地址在本机可访问；向导会读取现有的 Windows HTTPS 代理配置。
