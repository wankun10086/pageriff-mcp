import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createServer } from './server.mjs'
import { connect } from './source.mjs'

try {
  await createServer(connect(process.env)).connect(new StdioServerTransport())
} catch {
  console.error('Cannot start PageRiff MCP. Set PAGERIFF_FILE or a valid PAGERIFF_API_URL and PAGERIFF_TOKEN. See README.')
  process.exitCode = 1
}
