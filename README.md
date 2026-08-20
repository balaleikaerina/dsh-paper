# dsh-paper

> ⚠️ **Kein offizielles Paper- oder DeepSeek-Zeug.** Das hier ist mein eigener
> Freestyle-Build (balaleikaerina) — ein kleiner, dünner Wrapper, den ich für
> meinen eigenen DeepSeek-Harness-Setup geschrieben habe. Nutzung auf eigene
> Gefahr, keine Garantien, keine offizielle Unterstützung.

Ein inoffizieller, dünner Wrapper, der dem **DeepSeek Harness** erlaubt, mit
**Paper** (paper.design) zu sprechen. Der Wrapper mountet die offizielle
`@deepseek-ai/dsh-mcp-client`-Bridge gegen den Streamable-HTTP-Endpunkt von
Paper und legt Paper's URL als Default fest. Die Model-Tools erscheinen als
`mcp__paper__*`.

Er ist bewusst ein *Wrapper* und keine Neuimplementierung: das gesamte
Protokoll-, Reconnect- und Tool-Registrierungs-Logic bleibt in der offiziellen
mcp-client. Alle Felder sind über `config` übersteuerbar.

## Dateien

| Datei | Zweck |
| --- | --- |
| `dsh-paper.mjs` | Der Wrapper-Plugin (`name` + `apply`). Defaults auf Paper's Endpunkt; alle Felder übersteuerbar. |
| `cordis.patch.yml` | Fertiges Overlay, das den Wrapper einfügt. |
| `fixture-http-server.mjs` | Standalone Streamable-HTTP MCP-Server mit Fake-Tools (`get_basic_info`/`greet`) zur Offline-Verifikation ohne Paper. |
| `verify.mts` | Standalone-Verifikation: bootet eine minimale Komposition, mountet den Wrapper gegen das Fixture und prüft, dass `mcp__paper__*`-Tools erscheinen. |

## Voraussetzungen

- Ein DeepSeek-Harness-Checkout mit `pnpm install`.
- Für echten Einsatz: **Paper Desktop muss laufen** — Paper besitzt den
  `/mcp`-Server auf `http://127.0.0.1:29979/mcp`.

## Echter Einsatz (mit laufendem Paper)

Das Overlay an die `dsh`-CLI übergeben, z. B. mit dem Web-Profil:

```bash
pnpm --filter @deepseek-ai/dsh dev:web -- --patch cordis.patch.yml
```

…oder die Zeilen in deine persistente User-Patch-Ebene mergen
(`$DSH_HOME/profiles/<name>/cordis.patch.yml`):

```yaml
- insert:
    - id: dsh-paper
      name: ./dsh-paper.mjs
      config:
        serverName: paper
        url: http://127.0.0.1:29979/mcp
```

Der File-Plugin wird nur aufgelöst, wenn der relative Pfad ausgehend vom
Profil-Modul-Root gültig ist; bei Problemen den `name` auf einen absoluten
Pfad zeigen lassen oder den Wrapper-Inhalt inline einfügen.

Alle `config`-Felder sind optional und übersteuerbar:

```yaml
config:
  serverName: paper            # Tool-Namespace: mcp__paper__*
  url: http://127.0.0.1:29979/mcp
  headers: {}                  # extra HTTP-Header
  toolCallTimeoutMs: 60000     # Timeout pro Call
  failOnStartupError: false    # Load scheitern lassen, wenn Paper fehlt
```

## Offline-Verifikation (ohne Paper)

```bash
node fixture-http-server.mjs 39281   # Terminal 1
pnpm exec tsx verify.mts             # Terminal 2
```

Erwartete Ausgabe:

```
OK: saw mcp__paper__get_basic_info and mcp__paper__greet via wrapper
```

## Gotchas

- **`serverName` muss pro Komposition eindeutig sein.** Die darunterliegende
  mcp-client lehnt eine zweite Instanz mit gleichem `serverName` ab. Falls du
  vorher eine Config-only-Zeile mit `serverName: paper` hattest, ersetze sie
  durch die Wrapper-Zeile statt beide zu behalten.
- **Config-only-Alternative.** Streng genommen brauchst du den Wrapper nicht —
  die generische Bridge funktioniert auch allein:

  ```yaml
  - insert:
      - id: mcp-paper
        name: '@deepseek-ai/dsh-mcp-client'
        config:
          serverName: paper
          transport: streamable-http
          url: http://127.0.0.1:29979/mcp
  ```

  Der Wrapper packt diese Defaults nur zusammen, damit Caller nur die Teile
  angeben müssen, die sie ändern.
# dsh-paper
