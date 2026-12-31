import type { PaseoApi } from "@getpaseo/client";
import type { PluginHookAgent, PluginSessionOpenRequest, PluginSettings } from "@getpaseo/plugin/server";
import {
  type BridgeEventPayload,
  CORE_CC_APPS,
  extractProviderPrefix,
  mapCcAppToPaseoProvider,
  mapPaseoProviderToCcApp,
} from "../shared/bridge";
import type { bridgeSettingsSchema } from "../shared/settings";
import {
  ackHostSwitch,
  getProxyStatus,
  openBridgeEvents,
  parseLoopbackGatewayUrl,
  registerHost,
} from "./bridge";

const HOST_NAME = "paseo";
const HOST_VERSION = "0.23.0";
const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 30000;

interface ParsedSseFrame {
  id: string | null;
  event: string;
  data: string;
}

type EventListener = (event: BridgeEventPayload) => void;

function parseSseFrames(buffer: string): { frames: ParsedSseFrame[]; remainder: string } {
  const normalized = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const blocks = normalized.split("\n\n");
  const remainder = blocks.pop() ?? "";
  const frames: ParsedSseFrame[] = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    let id: string | null = null;
    let event = "message";
    const dataLines: string[] = [];

    for (const line of block.split("\n")) {
      if (line.startsWith(":")) continue;
      const colonIdx = line.indexOf(":");
      const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
      let value = colonIdx === -1 ? "" : line.slice(colonIdx + 1);
      if (value.startsWith(" ")) value = value.slice(1);

      if (field === "id") {
        id = value;
      } else if (field === "event") {
        event = value || "message";
      } else if (field === "data") {
        dataLines.push(value);
      }
    }

    if (dataLines.length > 0) {
      frames.push({ id, event, data: dataLines.join("\n") });
    }
  }

  return { frames, remainder };
}

export class BridgeCoordinator {
  private readonly paseo: PaseoApi;
  private readonly settings: PluginSettings<typeof bridgeSettingsSchema>;
  private readonly listeners = new Set<EventListener>();
  private readonly pendingReload = new Set<string>();

  private running = false;
  private abortController: AbortController | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryResolve: (() => void) | null = null;
  private loopPromise: Promise<void> | null = null;
  private hostId: string | null = null;
  private lastRevision: number | null = null;

  constructor(paseo: PaseoApi, settings: PluginSettings<typeof bridgeSettingsSchema>) {
    this.paseo = paseo;
    this.settings = settings;
  }

  get registeredHostCount(): number {
    return this.hostId ? 1 : 0;
  }

  subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.loopPromise = this.runLoop();
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.retryResolve) {
      const resolve = this.retryResolve;
      this.retryResolve = null;
      resolve();
    }
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.hostId = null;
    this.listeners.clear();
    if (this.loopPromise) {
      await this.loopPromise.catch(() => {});
      this.loopPromise = null;
    }
  }

  private emit(event: BridgeEventPayload): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Isolate subscriber errors.
      }
    }
  }

  private wait(ms: number): Promise<void> {
    if (!this.running) return Promise.resolve();
    return new Promise((resolve) => {
      this.retryResolve = resolve;
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.retryResolve = null;
        resolve();
      }, ms);
    });
  }

  private async runLoop(): Promise<void> {
    let backoffMs = INITIAL_BACKOFF_MS;

    while (this.running) {
      try {
        if (!this.hostId) {
          const registered = await registerHost({
            host_name: HOST_NAME,
            host_version: HOST_VERSION,
            apps: [...CORE_CC_APPS],
            supports_prepare: true,
          });
          if (!registered.ok) {
            this.hostId = null;
            await this.wait(backoffMs);
            backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
            continue;
          }
          this.hostId = registered.data.host_id;
          if (this.lastRevision == null || registered.data.revision < this.lastRevision) {
            this.lastRevision = registered.data.revision;
          }
        }

        const controller = new AbortController();
        this.abortController = controller;
        const stream = await openBridgeEvents({
          hostId: this.hostId,
          sinceRevision: this.lastRevision,
          signal: controller.signal,
        });

        if (!stream) {
          // Force re-registration on next attempt in case bridge restarted.
          this.hostId = null;
          this.abortController = null;
          await this.wait(backoffMs);
          backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
          continue;
        }

        backoffMs = INITIAL_BACKOFF_MS;
        await this.consumeSse(stream.response, controller.signal);
        this.abortController = null;
        this.hostId = null;
        if (this.running) {
          await this.wait(200);
        }
      } catch {
        this.abortController = null;
        this.hostId = null;
        if (!this.running) break;
        await this.wait(backoffMs);
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
      }
    }
  }

  private async consumeSse(response: Response, signal: AbortSignal): Promise<void> {
    const body = response.body;
    if (!body) return;
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (this.running && !signal.aborted) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          const flushed = parseSseFrames(buffer);
          for (const frame of flushed.frames) {
            await this.handleFrame(frame);
          }
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        const parsed = parseSseFrames(buffer);
        buffer = parsed.remainder;
        for (const frame of parsed.frames) {
          await this.handleFrame(frame);
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  private async handleFrame(frame: ParsedSseFrame): Promise<void> {
    let payload: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(frame.data);
      if (parsed && typeof parsed === "object") {
        payload = parsed as Record<string, unknown>;
      }
    } catch {
      return;
    }

    const idRev = frame.id ? Number.parseInt(frame.id, 10) : Number.NaN;
    const payloadRev = typeof payload.revision === "number" ? payload.revision : Number.NaN;
    const revision = Number.isFinite(payloadRev)
      ? Math.trunc(payloadRev)
      : Number.isFinite(idRev)
        ? Math.trunc(idRev)
        : (this.lastRevision ?? 0);

    if (frame.event !== "resync" && revision > 0 && (this.lastRevision == null || revision > this.lastRevision)) {
      this.lastRevision = revision;
    }

    const app = typeof payload.app === "string" ? payload.app : null;
    const clientConfigChanged =
      typeof payload.client_config_changed === "boolean"
        ? payload.client_config_changed
        : null;
    const timestamp =
      typeof payload.timestamp === "string" ? payload.timestamp : undefined;

    const eventPayload: BridgeEventPayload = {
      event: frame.event,
      revision,
      app,
      client_config_changed: clientConfigChanged,
      ...(timestamp ? { timestamp } : {}),
    };

    if (frame.event === "resync") {
      this.lastRevision = revision > 0 ? revision : 0;
      this.emit(eventPayload);
      return;
    }

    if (frame.event === "switch.prepare") {
      await this.handleSwitchPrepare(payload);
      this.emit(eventPayload);
      return;
    }

    this.emit(eventPayload);

    if (
      frame.event === "switch.committed" ||
      frame.event === "mode.changed" ||
      frame.event === "route.changed" ||
      frame.event === "stack.changed" ||
      frame.event === "config.changed"
    ) {
      if (frame.event === "route.changed" && clientConfigChanged === false) {
        return;
      }
      if (app) {
        await this.reloadIdleMatchingAgents(app);
      }
    }
  }

  private async readAutoReloadEnabled(): Promise<boolean> {
    try {
      const state = await this.settings.read();
      if (state.status === "ready") {
        return state.values.autoReloadSessionsOnSwitch;
      }
    } catch {
      // Fallback to default true.
    }
    return true;
  }

  private async listMatchingAgents(app: string) {
    const targetPrefix = mapCcAppToPaseoProvider(app);
    if (!targetPrefix) return [];
    try {
      const result = await this.paseo.agents.list();
      return result.entries
        .map((entry) => entry.agent)
        .filter((agent) => {
          if (agent.archivedAt) return false;
          if (agent.status === "closed") return false;
          return extractProviderPrefix(agent.provider) === targetPrefix;
        });
    } catch {
      return [];
    }
  }

  private async handleSwitchPrepare(payload: Record<string, unknown>): Promise<void> {
    const switchId = typeof payload.switch_id === "string" ? payload.switch_id : null;
    const app = typeof payload.app === "string" ? payload.app : null;
    const hostId = this.hostId;
    if (!switchId || !app || !hostId) return;

    const matching = await this.listMatchingAgents(app);
    const busy = matching.filter((agent) => agent.status === "running");

    if (busy.length > 0) {
      await ackHostSwitch(hostId, {
        switch_id: switchId,
        status: "busy",
        active_sessions: busy.length,
        message: `${busy.length} running ${app} session(s) in Paseo.`,
      }).catch(() => {});
      return;
    }

    await ackHostSwitch(hostId, {
      switch_id: switchId,
      status: "ready",
      active_sessions: 0,
    }).catch(() => {});
  }

  private async reloadIdleMatchingAgents(app: string): Promise<void> {
    if (app === "codebuddy") {
      const providersApi = (
        this.paseo as {
          providers?: { refresh?: (opts: { providers: string[] }) => Promise<unknown> };
        }
      ).providers;
      if (providersApi?.refresh) {
        await providersApi.refresh({ providers: ["codebuddy-code"] }).catch(() => {});
      }
    }
    const autoReload = await this.readAutoReloadEnabled();
    const matching = await this.listMatchingAgents(app);
    if (!autoReload) {
      for (const agent of matching) {
        this.pendingReload.delete(agent.id);
      }
      return;
    }

    for (const agent of matching) {
      if (agent.status === "running") {
        this.pendingReload.add(agent.id);
        continue;
      }
      this.pendingReload.delete(agent.id);
      await this.paseo.agents
        .ref(agent.id)
        .reload()
        .catch(() => {});
    }
  }

  async handleAgentTurnAfter(agent: PluginHookAgent, paseo: PaseoApi): Promise<void> {
    if (!this.pendingReload.has(agent.id)) return;
    this.pendingReload.delete(agent.id);

    const autoReload = await this.readAutoReloadEnabled();
    if (!autoReload) return;

    await paseo.agents
      .ref(agent.id)
      .reload()
      .catch(() => {});
  }

  async handleAgentOpenBefore(
    request: PluginSessionOpenRequest,
  ): Promise<(Omit<PluginSessionOpenRequest, "metadata" | "background" | "capabilities">) | undefined> {
    if (mapPaseoProviderToCcApp(request.provider) !== "agy") {
      return undefined;
    }

    let fallbackEnabled = false;
    try {
      const state = await this.settings.read();
      fallbackEnabled = state.status === "ready" && state.values.agyGatewayEnvFallback === true;
    } catch {
      return undefined;
    }
    if (!fallbackEnabled) {
      return undefined;
    }

    const proxyRes = await getProxyStatus();
    if (!proxyRes.ok || !proxyRes.data.enabled) {
      return undefined;
    }

    const agyApp = proxyRes.data.apps.find((item) => item.app === "agy");
    const agyTakeover =
      proxyRes.data.agy_gateway_hint?.takeover === true || agyApp?.takeover === true;
    if (!agyTakeover) {
      return undefined;
    }

    const rawUrl =
      proxyRes.data.agy_gateway_hint?.url ??
      (proxyRes.data.listen_url
        ? `${proxyRes.data.listen_url.replace(/\/+$/, "")}/agy`
        : null);
    const gatewayUrl = rawUrl ? parseLoopbackGatewayUrl(rawUrl) : null;
    if (!gatewayUrl) {
      return undefined;
    }

    return {
      ...request,
      env: {
        ...request.env,
        AGY_LLM_GATEWAY_URL: gatewayUrl,
        AGY_LLM_GATEWAY_API_KEY: "PROXY_MANAGED",
      },
    };
  }
}
