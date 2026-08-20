/**
 * dsh-paper — an unofficial, thin wrapper around the generic MCP client bridge.
 *
 * Paper's design MCP server runs as a Streamable HTTP endpoint started by the
 * Paper Desktop app. This plugin simply mounts the generic
 * `@deepseek-ai/dsh-mcp-client` bridge with Paper's endpoint baked in as the
 * default, so the model-facing tools appear under `mcp__paper__*` without
 * repeating the URL in every composition.
 *
 * It is intentionally a *wrapper*, not a reimplementation: all protocol,
 * reconnect, and tool-registration logic stays in the official mcp-client.
 * Any config field can still be overridden by callers.
 *
 * @module dsh-paper (unofficial)
 */

// Cordis nameless-file plugin: export `name` and `apply`.
export const name = 'dsh-paper'

/** Defaults matching the Paper Desktop MCP server. */
const DEFAULT_URL = 'http://127.0.0.1:29979/mcp'

/**
 * Plugin entry. Delegates to `@deepseek-ai/dsh-mcp-client`, defaulting to the
 * Paper endpoint. The created loader child is disposed together with this
 * plugin's effect scope.
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context with a loader.
 * @param {object} config - caller overrides (all optional).
 * @param {string} [config.serverName] - tool namespace (`mcp__<serverName>__…`).
 * @param {string} [config.url] - MCP endpoint.
 * @param {Record<string,string>} [config.headers] - extra HTTP headers.
 * @param {number} [config.toolCallTimeoutMs] - per-call timeout.
 * @param {boolean} [config.failOnStartupError] - fail load when Paper is absent.
 */
export async function apply(ctx, config = {}) {
  const serverName = config.serverName ?? 'paper'
  const url = config.url ?? DEFAULT_URL

  await ctx.effect(async () => {
    let id
    const unmount = async () => {
      if (id !== undefined && ctx.loader.store[id] !== undefined) {
        await ctx.loader.remove(id)
        id = undefined
      }
    }
    try {
      id = await ctx.loader.create({
        name: '@deepseek-ai/dsh-mcp-client',
        config: {
          transport: 'streamable-http',
          serverName,
          url,
          headers: config.headers ?? {},
          toolCallTimeoutMs: config.toolCallTimeoutMs,
          failOnStartupError: config.failOnStartupError ?? false,
        },
      })
    } catch (cause) {
      await unmount()
      throw cause
    }
    return unmount
  }, 'dsh-paper: mcp-client child')
}
