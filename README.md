# CC-Switch Hub

[Paseo](https://paseo.sh) plugin connecting to the local **CC-Switch Bridge API v1** for unified provider and account switching, strict connection mode control, local proxy routing visibility, DeepSeek Harness (`dsh`) profile and plugin isolation, and CodeBuddy CLI daily credit check-in.

Supports **English** and **Simplified Chinese** via Paseo's built-in i18n.

## Features

- **Unified provider & account switching**: Displays official accounts and third-party providers together per mapped app (`agy` ↔ `antigravity`, `claude` ↔ `claude`, `codex` ↔ `codex`, `grokbuild` ↔ `grok`, `dsh` ↔ `deepseek-harness`, `codebuddy` ↔ `codebuddy-code`).
- **Strict mode control**: Supports explicit `direct`, `route`, `stack`, and `additive` mode transitions aligned with CC-Switch Bridge API v1 (no hidden auto-bridging; incompatible cards display `blocked_reason`).
- **Coordinated session reload**: Streams Bridge SSE events (`switch.prepare`, `switch.committed`, `route.changed`), acknowledges active turns as `busy`, reloads idle matching sessions immediately, and defers running turns until `agent.turn.after`.
- **CodeBuddy CLI & daily check-in**: Supports hybrid official-account switching alongside coexisting custom `models.json` entries, quota checks, catalog refresh on switch, Command Center shortcut, and CN/INTL daily credit check-in (per-card and Claim All) executed server-side.
- **DSH profile & plugin isolation**: Inspects `desktop` (read-only) vs CLI/ACP profiles, aligns diverged providers, and syncs non-UI plugins safely.
- **Proxy & gateway visibility**: Displays local proxy takeover status and optionally injects the non-secret `AGY_LLM_GATEWAY_URL` / `PROXY_MANAGED` fallback in `agent.open.before` only while Antigravity takeover is active.
- **Composer pill & bilingual UI**: Capability-driven composer pill shown only on mapped providers, plus full Hub screen, sidebar item, settings tab, and EN/`zh-CN` translations.

## Requirements

- **Paseo** `>=0.23.0`
- Local **CC-Switch** with the **Local Bridge** enabled (writing `~/.cc-switch/bridge.json`)

## Installation

```bash
paseo plugin add git:Thejiuyi/paseo-ccswitch-hub
```

## Local Development

```bash
npm install
npm run typecheck
paseo plugin install /absolute/path/to/paseo-ccswitch-hub
paseo plugin reload paseo-ccswitch-hub
```

Check status and logs:

```bash
paseo plugin ls paseo-ccswitch-hub
paseo plugin logs paseo-ccswitch-hub
```

## Privacy & Security

- Reads `~/.cc-switch/bridge.json`, validates protocol version 1, loopback HTTP authority (`127.0.0.1` or `localhost`), and PID liveness, and attaches the bearer token only to server-side loopback requests.
- Never returns the `bridge.json` bearer token, API keys, OAuth tokens, refresh tokens, or cookies to client UI, error messages, or plugin logs.
- CodeBuddy daily check-in RPCs (`bridge.codebuddy.rewards.status` / `bridge.codebuddy.rewards.claim`) run strictly server-side with error text secret redaction.

See [OVERVIEW.md](OVERVIEW.md) for the full RPC list, host settings, and architecture summary.

## License

[MIT](LICENSE)
