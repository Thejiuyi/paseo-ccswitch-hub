CC-Switch Hub connects Paseo to the opt-in local CC-Switch Bridge API v1 for coordinated provider and account switching, strict atomic mode switching (`direct`, `route`, `stack`, and read-only `additive`), local proxy routing visibility, and DSH profile and plugin isolation.

## How it works

The daemon entry reads `~/.cc-switch/bridge.json`, validates protocol version 1, loopback HTTP authority (`127.0.0.1` or `localhost`), and process liveness, and performs all Bridge API calls server-side with the bearer token attached only to loopback requests. A background coordinator registers Paseo as a prepare-capable host, streams Server-Sent Events with exponential backoff and `Last-Event-ID`, acknowledges `switch.prepare` as `ready` or `busy`, reloads idle matching sessions after committed changes (unless `client_config_changed` is `false`), and defers running sessions until `agent.turn.after`.

Client UI renders a full Hub screen, a sidebar entry, a settings tab, a Command Center shortcut for CodeBuddy CLI, and a capability-driven composer pill mapped across Antigravity (`agy`), Claude (`claude`), Codex (`codex`), GrokBuild (`grokbuild`), DeepSeek Harness (`dsh`), and CodeBuddy CLI (`codebuddy` ↔ `codebuddy-code`). Unmapped Paseo providers do not show the pill.

For CodeBuddy CLI (`codebuddy`), CC-Switch Hub supports hybrid official-account switching alongside coexisting custom `models.json` entries, live/cached credit quota checks, provider catalog refresh + idle/deferred agent reload on switch, and CN/INTL daily check-in (per-account status/claim and Claim All) executed server-side via plugin RPCs.

## Setup

Requires Paseo 0.23.0 or newer and a local CC-Switch instance with the Local Bridge enabled.

### Host settings

- `showComposerPill` (default `true`): shows or hides the composer pill on mapped agent tabs.
- `showProxyDetails` (default `true`): shows local proxy takeover status and gateway contract hints on the Hub screen.
- `autoReloadSessionsOnSwitch` (default `true`): reloads idle matching sessions after committed switches, mode changes, route changes with config updates, and stack updates.
- `agyGatewayEnvFallback` (default `false`): injects `AGY_LLM_GATEWAY_URL` and the non-secret `AGY_LLM_GATEWAY_API_KEY=PROXY_MANAGED` placeholder in `agent.open.before` only when Antigravity proxy takeover is active.

## RPCs, permissions, and privacy

- Read RPCs and subscription (`daemon.read`): `bridge.status`, `bridge.capabilities`, `bridge.app_snapshot`, `bridge.quota`, `bridge.dsh_snapshot`, `bridge.codebuddy.rewards.status`, and `bridge.events`.
- Mutation RPCs (`daemon.manage`): `bridge.set_mode`, `bridge.switch_provider`, `bridge.set_route`, `bridge.set_stack_member`, `bridge.dsh_profile_action`, `bridge.dsh_align`, `bridge.dsh_sync_plugins`, and `bridge.codebuddy.rewards.claim`.

The bearer token in `~/.cc-switch/bridge.json` is used only inside `server/bridge.ts` and is never returned to client UI, embedded in error messages, or logged. The plugin does not expose API keys, OAuth tokens, refresh tokens, or cookies.
