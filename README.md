# log-tools: sample plugin for CASAN OS

A Claude Code plugin that CASAN OS installs from GitHub ([docs](https://github.com/FIS-GB-M1/casan-os/blob/main/docs/en/48-plugins-install.md)). Published as the public repository `FIS-GB-M1/casan-os-plugin-sample`; the source of truth is `examples/plugin-sample` in CASAN OS.

| Part | What CASAN OS does with it |
| --- | --- |
| `skills/log-analysis` (with `scripts/summarize.py`) | A skill of the tenant. The script runs only in the `workspace.session` sandbox of an agent granted the skill |
| `skills/log-report` | A skill of the tenant |
| `.mcp.json` `log-store`: `node ${CLAUDE_PLUGIN_ROOT}/server.js` | Runs in a gVisor container per run. Tools `query_logs` (read) and `annotate_log` (write), both off until a tenant admin approves them. `LOG_API_KEY` is entered at install, kept in Vault; the server sees a placeholder |
| `.mcp.json` `docs`: `https://mcp.deepwiki.com/mcp` | A custom MCP server of the tenant; its tools are off until approved |
| `hooks/hooks.json` | Skipped: hooks are not supported |

Try the server alone:

```sh
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node server.js
node --test server.test.mjs
```
