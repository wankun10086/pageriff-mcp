@{
    Origin = 'https://github.com/wankun10086/pageriff-mcp.git'
    Steps = @(
        @{ Name = 'Production build and tests'; Program = 'npm'; Arguments = @('run','build') }
    )
}
