# PageRiff MCP

Give a coding assistant read-only access to the design you picked in PageRiff. It can look up the brief, visual system, asset permissions and implementation checklist. This process does not modify a project or deploy a site.

## Installation

Use Node.js 22.16+ and npm. Clone this repository anywhere outside your project and use the absolute path to `src/index.mjs`.

```sh
git clone https://github.com/wankun10086/pageriff-mcp.git
cd pageriff-mcp
npm ci --ignore-scripts
npm test
```

### Offline export

In PageRiff, download your selected design as JSON. Set `PAGERIFF_FILE` to the export's full path. For multiple exports, point to a dedicated directory containing files named after their design IDs, such as `PR-AA00BB11.json`. Local mode makes no network requests. Keep private exports outside source control.

For [Codex](https://developers.openai.com/codex/mcp/), add the following to your user `~/.codex/config.toml`. Substitute your own absolute paths.

```toml
[mcp_servers.pageriff]
command = "node"
args = ["/absolute/path/pageriff-mcp/src/index.mjs"]

[mcp_servers.pageriff.env]
PAGERIFF_FILE = "/absolute/path/my-designs"
```

For [Cursor](https://cursor.com/docs/context/mcp), merge the following entry into your user `~/.cursor/mcp.json`.

```json
{
  "mcpServers": {
    "pageriff": {
      "command": "node",
      "args": ["/absolute/path/pageriff-mcp/src/index.mjs"],
      "env": { "PAGERIFF_FILE": "/absolute/path/my-designs" }
    }
  }
}
```

Windows users can use forward slashes such as `C:/Projects/pageriff-mcp/src/index.mjs`. Restart the MCP client. Ask it to use `get_design`, `get_assets` and `get_guidelines` with your exported ID before implementing a page. Review the plan and asset permissions before allowing edits.

### Connected mode

Enable access in the PageRiff studio and save the design to the service. Replace the file setting with these two environment variables in the MCP **process**.

| Variable | Value |
| --- | --- |
| `PAGERIFF_API_URL` | Trusted HTTPS origin without a path, query or fragment. Local HTTP works on loopback only. |
| `PAGERIFF_TOKEN` | Private bearer value from the same PageRiff browser profile that saved the design. |

For Codex, remove the server's `.env` table above and set `env_vars = ["PAGERIFF_API_URL", "PAGERIFF_TOKEN"]` in `[mcp_servers.pageriff]`. Provide the values in the parent process environment before starting the client. For Cursor, replace the file setting with user-level environment references.

```json
{
  "env": {
    "PAGERIFF_API_URL": "${env:PAGERIFF_API_URL}",
    "PAGERIFF_TOKEN": "${env:PAGERIFF_TOKEN}"
  }
}
```

Keep the token out of prompts, repositories and URLs. It represents the browser owner and can authorize access to that profile's stored designs. Use local mode when you want to share just one design with the assistant. Revoking a hosted design does not remove previously downloaded copies.

## Tools

| Tool | Input | Result |
| --- | --- | --- |
| `get_design` | `id` | Product brief, layout, style, prompt |
| `get_assets` | `id` | Asset names, sources and usage constraints |
| `get_guidelines` | `id` | Implementation checklist, layout and style |
| `search_resources` | `query`, plus `id` for a local directory | Up to 20 matching public resources online or matching export assets offline |

The online connector reads `GET /api/designs/{id}` with authentication and `GET /api/resources?q=...` without authentication. Remote resource queries are public catalog searches. Do not include private details in them. Accessible designs have an uppercase ID starting with `PR-` followed by 8–32 hexadecimal digits. The connector accepts UTF-8 JSON up to 512 KiB containing `id`, `brief`, `layout`, `style`, `prompt`, `assets` and `guidelines`.

If access fails, verify the ID, file location, private token and expiry in the studio. In directory mode the filename must exactly match the ID. Keep the connection in one mode at a time.

## Development

`npm test` launches an actual stdio client, checks the four tools, and verifies HTTP behavior against a loopback fixture. Do not print diagnostic text to standard output. Follow the build rules in AGENTS.md for maintenance updates.

### End-to-end check

`npm run smoke` exercises a temporary JSON export through the real stdio process. To also check an existing test deployment, set `PAGERIFF_SMOKE_URL` to its origin before running the command. Use a disposable local server when possible. The connected check saves a synthetic design with a fresh owner token, checks all four tools and a second owner's denial, deletes the temporary design, then confirms it is gone. It consumes one write allowance. No personal token or project is needed. A server interruption during cleanup can leave the sample until its expiry.

The maintenance build always runs the offline check, even when this variable is set. The live check is a test fixture outside the adapter. The MCP tools themselves remain read-only.
