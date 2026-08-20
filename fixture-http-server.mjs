/**
 * Minimal Streamable-HTTP MCP server used to verify `dsh-paper.mjs` offline,
 * without Paper Desktop. Registers a few tools; run with a port argument.
 *
 *   node fixture-http-server.mjs 39281
 *
 * Follows the MCP SDK's canonical Express streamable-HTTP server pattern
 * (per-session transports keyed by `mcp-session-id`), so any compliant client —
 * including DSH's dsh-mcp-client — syncs its tools.
 */
import { randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js'
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js'
import { InMemoryEventStore } from '@modelcontextprotocol/sdk/examples/shared/inMemoryEventStore.js'
import { z } from 'zod'

const port = Number(process.argv[2] ?? 39281)

function getServer() {
  const server = new McpServer(
    { name: 'paper-fixture', version: '1.0.0' },
    { capabilities: { tools: {} } },
  )
  server.registerTool(
    'get_basic_info',
    { title: 'Get Basic Info', description: 'File and artboard overview.', inputSchema: {} },
    async () => ({ content: [{ type: 'text', text: 'fixture artboard overview' }] }),
  )
  server.registerTool(
    'greet',
    { title: 'Greet', description: 'Greets by name.', inputSchema: { name: z.string() } },
    async args => ({ content: [{ type: 'text', text: `Hello, ${args.name}!` }] }),
  )
  return server
}

const transports = {}

const mcpPostHandler = async (req, res) => {
  try {
    let transport
    const sessionId = req.headers['mcp-session-id']
    if (sessionId && transports[sessionId]) {
      transport = transports[sessionId]
    } else if (!sessionId && isInitializeRequest(req.body)) {
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        eventStore: new InMemoryEventStore(),
        onsessioninitialized: sid => {
          transports[sid] = transport
        },
      })
      transport.onclose = () => {
        const sid = transport.sessionId
        if (sid && transports[sid]) delete transports[sid]
      }
      const server = getServer()
      await server.connect(transport)
      await transport.handleRequest(req, res, req.body)
      return
    } else {
      res.status(400).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Bad Request: No valid session ID provided' }, id: null })
      return
    }
    await transport.handleRequest(req, res, req.body)
  } catch (err) {
    console.error('fixture handler error:', err)
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32000, message: String(err) }, id: null })
    } else {
      res.end()
    }
  }
}

const mcpGetHandler = async (req, res) => {
  const sessionId = req.headers['mcp-session-id']
  if (!sessionId || !transports[sessionId]) {
    res.status(400).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Bad Request: No valid session ID provided' }, id: null })
    return
  }
  const transport = transports[sessionId]
  await transport.handleRequest(req, res)
}

const mcpDeleteHandler = async (req, res) => {
  const sessionId = req.headers['mcp-session-id']
  if (!sessionId || !transports[sessionId]) {
    res.status(400).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Bad Request: No valid session ID provided' }, id: null })
    return
  }
  const transport = transports[sessionId]
  await transport.close()
  delete transports[sessionId]
  res.status(200).end()
}

const app = createMcpExpressApp()
app.post('/mcp', mcpPostHandler)
app.get('/mcp', mcpGetHandler)
app.delete('/mcp', mcpDeleteHandler)
app.listen(port, '127.0.0.1', () => {
  console.log(`fixture-http-server listening on http://127.0.0.1:${port}/mcp`)
})
