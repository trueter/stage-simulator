// MCP server for the Stage Simulator app: lets AI agents look at the running app, control it, and ask for sizes and lights.
// Claude Code starts it by itself through .mcp.json. For other programs: node tools/mcp/server.ts, which talks over stdin and stdout.
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { leave } from './app.ts'
import { addTools } from './tools.ts'

serveStdio(() => {
  const server = new McpServer({ name: 'stage-simulator', version: '1.0.0' }, {
    instructions: 'The Why Not stage at AfrikaBurn 2027 as an app. Begin with get_status; start_app if it does not run. Never close it yourself: restart_app asks for that. Call begin_work before you change anything in the app, and finish_work afterwards. Places are in metres: x to the right as the audience sees it, y up, z towards the audience. Many sizes are assumed: always pass on how sure a size is.',
  })
  addTools(server)
  return server
})

// The agent is gone: do not keep the app from the next one
process.stdin.once('end', () => void leave())
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void leave().finally(() => process.exit()))
