/**
 * Standalone verification of the dsh-paper wrapper plugin (no official test
 * committed to the repo). Boots a minimal DSH composition, mounts the wrapper
 * against the local fixture HTTP MCP server, and asserts the wrapper's child
 * mcp-client exposes tools as `mcp__paper__*`.
 *
 * Run from the harness root:  pnpm exec tsx examples/mcp-paper/verify.mts
 */
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { boot, loadOverlayPatches } from '../../packages/boot/app-boot/src/index.ts'
import SystemPrompt from '../../packages/core/system-prompt/src/index.ts'
import ToolRuntime from '../../packages/core/tools/src/index.ts'
import * as McpClient from '../../packages/mcp/mcp-client/src/index.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const FIXTURE_URL = 'http://127.0.0.1:39281/mcp'

function waitForTool(ctx, name) {
  const deadline = Date.now() + 10_000
  return new Promise((resolvePromise, reject) => {
    ;(function poll() {
      if (ctx.tools.schemas().some(s => s.name === name)) return resolvePromise(true)
      if (Date.now() >= deadline) return reject(new Error(`timed out waiting for ${name}`))
      setTimeout(poll, 25)
    })()
  })
}

function waitForHttp(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  return new Promise((resolvePromise, reject) => {
    ;(function poll() {
      fetch(url).then(() => resolvePromise(true)).catch(() => {
        if (Date.now() >= deadline) return reject(new Error(`fixture HTTP not ready at ${url}`))
        setTimeout(poll, 100)
      })
    })()
  })
}

// 1. Start the fixture HTTP MCP server.
const fixture = spawn(process.execPath, [resolve(root, 'examples/mcp-paper/fixture-http-server.mjs'), '39281'])
fixture.stderr.on('data', () => {})
await waitForHttp(FIXTURE_URL, 10_000)

try {
  // 2. Minimal composition; builtin name keys (no `cordis:` prefix in the map).
  const dir = mkdtempSync(join(tmpdir(), 'dsh-paper-verify-'))
  writeFileSync(join(dir, 'cordis.yml'), [
    '- id: system-prompt',
    '  name: cordis:verify-system-prompt',
    '',
    '- id: tools',
    '  name: cordis:verify-tools',
    '',
  ].join('\n'))

  // 3. Patch in the wrapper (name mapped to a builtin key like the mcp-memory test).
  const wrapperModule = await import(pathToFileURL(resolve(root, 'examples/mcp-paper/dsh-paper.mjs')).href)
  const patches = loadOverlayPatches('verify', resolve(root, 'examples/mcp-paper/cordis.patch.yml'))
  patches[0].insert[0].name = 'cordis:verify-dsh-paper'
  patches[0].insert[0].config = { serverName: 'paper', url: FIXTURE_URL }

  const ctx = await boot('dsh-paper-verify', join(dir, 'cordis.yml'), patches, (c) => {
    c.loader.builtins['verify-system-prompt'] = SystemPrompt
    c.loader.builtins['verify-tools'] = ToolRuntime
    c.loader.builtins['verify-dsh-paper'] = wrapperModule
    c.loader.builtins['@deepseek-ai/dsh-mcp-client'] = McpClient
  })

  await waitForTool(ctx, 'mcp__paper__get_basic_info')
  await waitForTool(ctx, 'mcp__paper__greet')
  console.log('OK: saw mcp__paper__get_basic_info and mcp__paper__greet via wrapper')
  await ctx.fiber.dispose()
} finally {
  fixture.kill()
}
