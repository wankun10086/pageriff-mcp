# pageriff-mcp

Maintain as a standalone project. Never commit credentials, local data or build artifacts.

## 每两次成功构建同步到 GitHub

调整构建流程后，运行 `pwsh -File scripts/Test-Build.ps1` 验证失败处理、计数和重试。该测试仅使用临时本地仓库，不向 GitHub 推送。

- 各仓库、各分支独立计数，跨会话保留。新增工具也采用同样的流程。每次更新先查 [BUG_LOG.md](BUG_LOG.md)，复核相关的历史问题。用 `pwsh -File scripts/Build.ps1 -Status` 查看进度。
- 检查工作区和暂存区，只按路径暂存本次源码、配置、测试、文档及已脱敏的日志。复核 `git diff --cached` 和待推送的提交，排除密钥、环境文件、构建产物和无关改动。
- 维护更新统一执行 `pwsh -File scripts/Build.ps1 -Message "说明本次改动或验证目的"`。构建和配套检查全通过算一次。失败不计数、不清零。子命令、单独测试、打包、部署和 CI 不重复计数。
- 每次成功追加 [BUILD_LOG.md](BUILD_LOG.md) 并立即本地提交，即使源码未变也有实际日志变更。第 1 次只留本地，第 2 次自动将两个节点推送到 `origin` 同名分支并核对远端哈希。无需再次询问，不凑次数、不合并节点、不强推。推送或核验失败时保留本地提交，说明原因，用 `pwsh -File scripts/Build.ps1 -RetryPush` 重试，不重新构建。
- 每次发现或复现 Bug 立即追加到 `BUG_LOG.md`，包括构建、测试和用户反馈。记录日期、编号、版本或提交、现象、影响、复现步骤、根因、修复、回归检查和状态。未知项标为待查，复发关联原编号并保留每次记录。补全脚本生成的失败条目，验证通过后才标记已修复。优先补自动化测试，无法自动化时写明手工检查步骤。禁止写入凭据、个人数据或原始调试输出。
