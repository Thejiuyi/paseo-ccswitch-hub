import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import {
  type AppModeResponse,
  type AppSnapshot,
  type BridgeCapabilities,
  type BridgeErrorInfo,
  type BridgeRpcResult,
  type BridgeStatus,
  type DshAlignResponse,
  type DshSnapshot,
  type DshSyncPluginsResponse,
  type ProvidersResponse,
  type ProxyStatusResponse,
  type QuotaResponse,
  type StackSnapshot,
  appModeResponseSchema,
  bridgeCapabilitiesSchema,
  dshAlignResponseSchema,
  dshProfileActionResponseSchema,
  dshSyncPluginsResponseSchema,
  providersResponseSchema,
  proxyStatusResponseSchema,
  quotaResponseSchema,
  setRouteResponseSchema,
  stackMemberResponseSchema,
  switchResponseSchema,
} from "../shared/bridge";

const BRIDGE_SERVICE = "cc-switch-bridge";
const BRIDGE_VERSION = 1;
const HEALTH_TIMEOUT_MS = 1500;
const READ_TIMEOUT_MS = 4500;
const MUTATION_TIMEOUT_MS = 10000;

const bridgeDiscoverySchema = z.object({
  version: z.number().int(),
  service: z.string(),
  pid: z.number().int().positive(),
  started_at: z.string(),
  base_url: z.string(),
  token: z.string().min(1),
  scopes: z.array(z.string()),
});

interface VerifiedDiscovery {
  baseUrl: string;
  token: string;
  scopes: string[];
  version: number;
  pid: number;
}

type DiscoveryResult =
  | { ok: true; discovery: VerifiedDiscovery }
  | {
      ok: false;
      reason: string;
      partial?: Partial<BridgeStatus>;
    };

const healthResponseSchema = z.object({
  status: z.string().optional(),
  service: z.string().optional(),
  version: z.number().int().optional(),
  revision: z.number().int().optional(),
  pid: z.number().int().optional(),
  uptime_ms: z.number().optional(),
  lock_busy: z.boolean().optional(),
});

const bridgeErrorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    retryable: z.boolean().optional(),
  }),
  revision: z.number().int().optional(),
});

export function parseLoopbackBaseUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:") return null;
    if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") return null;
    if (!parsed.port) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function parseLoopbackGatewayUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:") return null;
    if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") return null;
    if (!parsed.port) return null;
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return code === "EPERM";
  }
}

function sanitizeMessage(message: string, secret?: string): string {
  let clean = message;
  if (secret && secret.length > 0 && clean.includes(secret)) {
    clean = clean.split(secret).join("[REDACTED]");
  }
  return clean.replace(/Bearer\s+\S+/gi, "Bearer [REDACTED]");
}

function disconnected(reason: string, partial?: Partial<BridgeStatus>): BridgeStatus {
  return {
    connected: false,
    baseUrl: partial?.baseUrl ?? null,
    scopes: partial?.scopes ?? [],
    version: partial?.version ?? null,
    reason,
    ...(partial?.registeredHosts != null ? { registeredHosts: partial.registeredHosts } : {}),
  };
}

function fail(code: string, message: string, retryable: boolean, revision?: number): BridgeRpcResult<never> {
  const error: BridgeErrorInfo = {
    code,
    message,
    retryable,
    ...(revision != null ? { revision } : {}),
  };
  return { ok: false, error };
}

async function loadDiscovery(): Promise<DiscoveryResult> {
  const discoveryPath = path.join(os.homedir(), ".cc-switch", "bridge.json");

  let rawText: string;
  try {
    rawText = await readFile(discoveryPath, "utf8");
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return { ok: false, reason: code === "ENOENT" ? "not_configured" : "unreadable" };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    return { ok: false, reason: "invalid_json" };
  }

  const parsed = bridgeDiscoverySchema.safeParse(parsedJson);
  if (!parsed.success) {
    return { ok: false, reason: "invalid_schema" };
  }

  const raw = parsed.data;
  if (raw.service !== BRIDGE_SERVICE || raw.version !== BRIDGE_VERSION) {
    return { ok: false, reason: "incompatible_version", partial: { version: raw.version } };
  }

  const baseUrl = parseLoopbackBaseUrl(raw.base_url);
  if (!baseUrl) {
    return { ok: false, reason: "invalid_base_url", partial: { version: raw.version } };
  }

  if (!isProcessAlive(raw.pid)) {
    return {
      ok: false,
      reason: "stale_pid",
      partial: {
        baseUrl,
        scopes: raw.scopes,
        version: raw.version,
      },
    };
  }

  return {
    ok: true,
    discovery: {
      baseUrl,
      token: raw.token,
      scopes: raw.scopes,
      version: raw.version,
      pid: raw.pid,
    },
  };
}

export async function bridgeRequest<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  endpoint: string,
  body?: unknown,
  options?: { timeoutMs?: number },
): Promise<BridgeRpcResult<T>> {
  const loaded = await loadDiscovery();
  if (!loaded.ok) {
    return fail(
      "BRIDGE_DISCONNECTED",
      `CC-Switch Bridge is unavailable (${loaded.reason}).`,
      true,
    );
  }

  const { baseUrl, token } = loaded.discovery;
  const isMutation = method !== "GET";
  const timeoutMs = options?.timeoutMs ?? (isMutation ? MUTATION_TIMEOUT_MS : READ_TIMEOUT_MS);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (isMutation) {
    headers["Content-Type"] = "application/json";
  }

  try {
    const response = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers,
      ...(isMutation ? { body: JSON.stringify(body ?? {}) } : {}),
      signal: controller.signal,
    });

    const text = await response.text();
    let json: unknown = null;
    if (text.trim().length > 0) {
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
    }

    if (!response.ok) {
      const parsedError = bridgeErrorBodySchema.safeParse(json);
      if (parsedError.success) {
        return fail(
          parsedError.data.error.code,
          sanitizeMessage(parsedError.data.error.message, token),
          parsedError.data.error.retryable ?? response.status >= 500,
          parsedError.data.revision,
        );
      }
      return fail(
        `HTTP_${response.status}`,
        sanitizeMessage(`Bridge request failed with HTTP ${response.status}.`, token),
        response.status >= 500 || response.status === 423,
      );
    }

    return { ok: true, data: json as T };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return fail(
      isAbort ? "BRIDGE_TIMEOUT" : "BRIDGE_UNREACHABLE",
      isAbort ? "Bridge request timed out." : "Bridge loopback endpoint could not be reached.",
      true,
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function getBridgeStatus(extra?: { registeredHosts?: number }): Promise<BridgeStatus> {
  const loaded = await loadDiscovery();
  if (!loaded.ok) {
    return disconnected(loaded.reason, {
      ...loaded.partial,
      registeredHosts: extra?.registeredHosts,
    });
  }

  const { baseUrl, token, scopes, version } = loaded.discovery;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);

  try {
    const response = await fetch(`${baseUrl}/v1/health`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      return disconnected(`http_${response.status}`, {
        baseUrl,
        scopes,
        version,
        registeredHosts: extra?.registeredHosts,
      });
    }

    const rawBody = await response.json().catch(() => null);
    const health = healthResponseSchema.safeParse(rawBody);
    if (!health.success || health.data.service !== BRIDGE_SERVICE || health.data.version !== BRIDGE_VERSION) {
      return disconnected("incompatible_version", {
        baseUrl,
        scopes,
        version: health.success && health.data.version != null ? health.data.version : version,
        registeredHosts: extra?.registeredHosts,
      });
    }
    return {
      connected: true,
      baseUrl,
      scopes,
      version,
      reason: null,
      ...(health.data.revision != null ? { revision: health.data.revision } : {}),
      ...(extra?.registeredHosts != null ? { registeredHosts: extra.registeredHosts } : {}),
    };
  } catch {
    return disconnected("unreachable", {
      baseUrl,
      scopes,
      version,
      registeredHosts: extra?.registeredHosts,
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function getCapabilities(): Promise<BridgeRpcResult<BridgeCapabilities>> {
  const res = await bridgeRequest<unknown>("GET", "/v1/capabilities");
  if (!res.ok) return res;
  const parsed = bridgeCapabilitiesSchema.safeParse(res.data);
  if (!parsed.success) {
    return fail("INVALID_RESPONSE", "Bridge capabilities response did not match protocol v1.", false);
  }
  return { ok: true, data: parsed.data };
}

function normalizeStack(app: string, raw: unknown): StackSnapshot {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawMembers = Array.isArray(obj.members) ? obj.members : [];
  const members = rawMembers
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((m) => {
      const providerIdRaw = m.provider_id ?? m.providerId;
      const modelIdsRaw = m.model_ids ?? m.modelIds;
      const memberModelsRaw = m.member_models ?? m.memberModels;
      const unpublishedRaw = m.unpublished ?? m.unpublished_reason ?? m.unpublishedReason;
      return {
        provider_id: typeof providerIdRaw === "string" ? providerIdRaw : "",
        model_ids: Array.isArray(modelIdsRaw)
          ? modelIdsRaw.filter((id): id is string => typeof id === "string")
          : [],
        route: m.route === true,
        ...(typeof memberModelsRaw === "number" ? { member_models: memberModelsRaw } : {}),
        unpublished: typeof unpublishedRaw === "string" ? unpublishedRaw : null,
      };
    })
    .filter((m) => m.provider_id.length > 0);

  const staleRaw = obj.stale_clients ?? obj.staleClients;
  let hasStaleClients: boolean | undefined;
  let staleClientDetails: StackSnapshot["stale_client_details"];
  if (typeof staleRaw === "boolean") {
    hasStaleClients = staleRaw;
  } else if (Array.isArray(staleRaw)) {
    hasStaleClients = staleRaw.length > 0;
  } else if (staleRaw && typeof staleRaw === "object") {
    const sc = staleRaw as Record<string, unknown>;
    staleClientDetails = {
      ...(typeof sc.daemon === "boolean" ? { daemon: sc.daemon } : {}),
      ...(typeof sc.others === "boolean" ? { others: sc.others } : {}),
      ...(typeof sc.auth === "boolean" ? { auth: sc.auth } : {}),
      ...(typeof sc.unverified === "boolean" ? { unverified: sc.unverified } : {}),
    };
    hasStaleClients = Boolean(sc.daemon || sc.others || sc.auth);
  }

  return {
    app: typeof obj.app === "string" ? obj.app : app,
    active: obj.active === true,
    members,
    notice: typeof obj.notice === "string" ? obj.notice : null,
    ...(hasStaleClients != null
      ? { stale_clients: hasStaleClients, has_stale_clients: hasStaleClients }
      : {}),
    ...(staleClientDetails ? { stale_client_details: staleClientDetails } : {}),
    ...(typeof obj.revision === "number" ? { revision: obj.revision } : {}),
  };
}

export async function getAppSnapshot(app: string): Promise<BridgeRpcResult<AppSnapshot>> {
  const encoded = encodeURIComponent(app);
  const [modeRes, providersRes, proxyRes] = await Promise.all([
    bridgeRequest<unknown>("GET", `/v1/apps/${encoded}/mode`),
    bridgeRequest<unknown>("GET", `/v1/apps/${encoded}/providers`),
    bridgeRequest<unknown>("GET", "/v1/proxy/status"),
  ]);

  if (!modeRes.ok) return modeRes;
  if (!providersRes.ok) return providersRes;

  const parsedMode = appModeResponseSchema.safeParse(modeRes.data);
  if (!parsedMode.success) {
    return fail("INVALID_RESPONSE", "Bridge mode response did not match protocol v1.", false);
  }
  const parsedProviders = providersResponseSchema.safeParse(providersRes.data);
  if (!parsedProviders.success) {
    return fail("INVALID_RESPONSE", "Bridge providers response did not match protocol v1.", false);
  }

  let proxy: ProxyStatusResponse | null = null;
  if (proxyRes.ok) {
    const parsedProxy = proxyStatusResponseSchema.safeParse(proxyRes.data);
    if (parsedProxy.success) {
      proxy = parsedProxy.data;
    }
  }

  let stack: StackSnapshot | null = null;
  if (parsedMode.data.supports_stack) {
    const stackRes = await bridgeRequest<unknown>("GET", `/v1/apps/${encoded}/stack`);
    if (stackRes.ok) {
      stack = normalizeStack(app, stackRes.data);
    }
  }

  return {
    ok: true,
    data: {
      app,
      mode: parsedMode.data,
      providers: parsedProviders.data,
      stack,
      proxy,
    },
  };
}

export async function setAppMode(input: {
  app: string;
  mode: "direct" | "route" | "stack";
  route_provider_id?: string;
}): Promise<BridgeRpcResult<AppModeResponse>> {
  const encoded = encodeURIComponent(input.app);
  const body =
    input.route_provider_id != null
      ? { mode: input.mode, route_provider_id: input.route_provider_id }
      : { mode: input.mode };
  const res = await bridgeRequest<unknown>("POST", `/v1/apps/${encoded}/mode`, body);
  if (!res.ok) return res;
  const parsed = appModeResponseSchema.safeParse(res.data);
  if (!parsed.success) {
    return fail("INVALID_RESPONSE", "Bridge setMode response did not match protocol v1.", false);
  }
  return { ok: true, data: parsed.data };
}

export async function switchProvider(input: {
  app: string;
  provider_id: string;
  force?: boolean;
}): Promise<
  BridgeRpcResult<{ switch_id: string; app: string; active_provider_id: string; revision: number }>
> {
  const encoded = encodeURIComponent(input.app);
  const res = await bridgeRequest<unknown>("POST", `/v1/apps/${encoded}/switch`, {
    provider_id: input.provider_id,
    force: input.force === true,
  });
  if (!res.ok) return res;
  const parsed = switchResponseSchema.safeParse(res.data);
  if (!parsed.success) {
    return fail("INVALID_RESPONSE", "Bridge switch response did not match protocol v1.", false);
  }
  return { ok: true, data: parsed.data };
}

export async function setAppRoute(input: {
  app: string;
  provider_id: string;
}): Promise<
  BridgeRpcResult<{
    app: string;
    kind: string;
    route_provider_id: string;
    client_config_changed: boolean;
    revision: number;
  }>
> {
  const encoded = encodeURIComponent(input.app);
  const res = await bridgeRequest<unknown>("POST", `/v1/apps/${encoded}/route`, {
    provider_id: input.provider_id,
  });
  if (!res.ok) return res;
  const parsed = setRouteResponseSchema.safeParse(res.data);
  if (!parsed.success) {
    return fail("INVALID_RESPONSE", "Bridge setRoute response did not match protocol v1.", false);
  }
  return { ok: true, data: parsed.data };
}

export async function setStackMember(input: {
  app: string;
  provider_id: string;
  enabled: boolean;
}): Promise<
  BridgeRpcResult<{
    app: string;
    provider_id: string;
    enabled: boolean;
    notice?: string | null;
    revision: number;
  }>
> {
  const encoded = encodeURIComponent(input.app);
  const res = await bridgeRequest<unknown>("POST", `/v1/apps/${encoded}/stack/members`, {
    provider_id: input.provider_id,
    enabled: input.enabled,
  });
  if (!res.ok) return res;
  const parsed = stackMemberResponseSchema.safeParse(res.data);
  if (!parsed.success) {
    return fail("INVALID_RESPONSE", "Bridge setStackMember response did not match protocol v1.", false);
  }
  return { ok: true, data: parsed.data };
}

function formatCreditNumber(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function summarizeQuota(raw: unknown): string | null {
  if (raw == null) return null;
  if (typeof raw === "string") return raw.slice(0, 240);
  if (typeof raw === "number" || typeof raw === "boolean") return String(raw);
  if (typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.total === "number" && typeof obj.remaining === "number") {
      const planRaw = obj.planName ?? obj.plan_name;
      const plan = typeof planRaw === "string" && planRaw.trim() ? planRaw.trim() : null;
      if (obj.unlimited === true) {
        return plan ? `${plan} · Unlimited` : "Unlimited";
      }
      const credits = `${formatCreditNumber(obj.remaining)} / ${formatCreditNumber(obj.total)}`;
      return plan ? `${plan} · ${credits}` : credits;
    }
    const parts: string[] = [];
    for (const [key, value] of Object.entries(obj)) {
      if (value == null) continue;
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        parts.push(`${key}: ${value}`);
      } else if (Array.isArray(value)) {
        parts.push(`${key}: ${value.length} items`);
      }
      if (parts.length >= 4) break;
    }
    return parts.length > 0 ? parts.join(" · ") : "Cached quota available.";
  }
  return null;
}

export async function getQuota(input: {
  app: string;
  provider_id?: string;
  lang?: string;
  force?: boolean;
}): Promise<BridgeRpcResult<QuotaResponse>> {
  const encoded = encodeURIComponent(input.app);
  const body: Record<string, unknown> = {};
  if (input.provider_id) body.provider_id = input.provider_id;
  if (input.lang) body.lang = input.lang;
  if (input.force === true) body.force = true;
  const res = await bridgeRequest<unknown>("POST", `/v1/apps/${encoded}/quota`, body);
  if (!res.ok) return res;
  if (!res.data || typeof res.data !== "object") {
    return fail("INVALID_RESPONSE", "Bridge quota response did not match protocol v1.", false);
  }
  const data = res.data as Record<string, unknown>;
  const normalized: QuotaResponse = {
    app: typeof data.app === "string" ? data.app : input.app,
    provider_id: typeof data.provider_id === "string" ? data.provider_id : null,
    available: data.available === true,
    quota_summary: summarizeQuota(data.quota),
    message: typeof data.message === "string" ? data.message : null,
    revision: typeof data.revision === "number" ? data.revision : 0,
  };
  const parsed = quotaResponseSchema.safeParse(normalized);
  if (!parsed.success) {
    return fail("INVALID_RESPONSE", "Bridge quota response did not match protocol v1.", false);
  }
  return { ok: true, data: parsed.data };
}

export async function getProxyStatus(): Promise<BridgeRpcResult<ProxyStatusResponse>> {
  const res = await bridgeRequest<unknown>("GET", "/v1/proxy/status");
  if (!res.ok) return res;
  const parsed = proxyStatusResponseSchema.safeParse(res.data);
  if (!parsed.success) {
    return fail("INVALID_RESPONSE", "Bridge proxy status response did not match protocol v1.", false);
  }
  return { ok: true, data: parsed.data };
}

export async function registerHost(body: {
  host_name: string;
  host_version: string;
  apps: string[];
  supports_prepare: boolean;
}): Promise<
  BridgeRpcResult<{ host_id: string; revision: number; heartbeat_interval_ms: number }>
> {
  return bridgeRequest("POST", "/v1/hosts/register", body, { timeoutMs: READ_TIMEOUT_MS });
}

export async function ackHostSwitch(
  hostId: string,
  body: {
    switch_id: string;
    status: "ready" | "busy" | "skipped";
    active_sessions?: number;
    message?: string;
  },
): Promise<BridgeRpcResult<{ ok: boolean; revision: number }>> {
  return bridgeRequest("POST", `/v1/hosts/${encodeURIComponent(hostId)}/ack`, body, {
    timeoutMs: HEALTH_TIMEOUT_MS,
  });
}

export async function openBridgeEvents(params: {
  hostId?: string;
  sinceRevision?: number | null;
  signal: AbortSignal;
}): Promise<{ response: Response; baseUrl: string } | null> {
  const loaded = await loadDiscovery();
  if (!loaded.ok) return null;

  const { baseUrl, token } = loaded.discovery;
  const query = new URLSearchParams();
  if (params.hostId) {
    query.set("host_id", params.hostId);
  }
  if (params.sinceRevision != null && params.sinceRevision > 0) {
    query.set("since_revision", String(params.sinceRevision));
  }
  const qs = query.toString();
  const url = `${baseUrl}/v1/events${qs ? `?${qs}` : ""}`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "text/event-stream",
  };
  if (params.sinceRevision != null && params.sinceRevision > 0) {
    headers["Last-Event-ID"] = String(params.sinceRevision);
  }

  const response = await fetch(url, {
    method: "GET",
    headers,
    signal: params.signal,
  });

  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {});
    return null;
  }
  return { response, baseUrl };
}

function normalizeDshProfileList(
  rawList: unknown[],
  activeProfile: string,
): DshSnapshot["profiles"]["profiles"] {
  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((p) => {
      const name = typeof p.name === "string" ? p.name : "";
      const divergedProviders = Array.isArray(p.diverged_providers)
        ? p.diverged_providers.filter((item): item is string => typeof item === "string")
        : [];
      const readOnly = p.read_only === true || p.managed_by === "electron";
      const pathExists = typeof p.path_exists === "boolean" ? p.path_exists : true;
      const diverged =
        typeof p.diverged === "boolean" ? p.diverged : divergedProviders.length > 0;
      const active =
        typeof p.active === "boolean" ? p.active : activeProfile.length > 0 && name === activeProfile;
      return {
        name,
        managed_by: typeof p.managed_by === "string" ? p.managed_by : "cli",
        ...(typeof p.acp_capable === "boolean" ? { acp_capable: p.acp_capable } : {}),
        read_only: readOnly,
        path_exists: pathExists,
        diverged,
        diverged_providers: divergedProviders,
        active,
      };
    })
    .filter((p) => p.name.length > 0);
}

function normalizeDshProfiles(raw: unknown): DshSnapshot["profiles"] {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(raw) ? raw : Array.isArray(obj.profiles) ? obj.profiles : [];
  const activeProfile = typeof obj.active_profile === "string" ? obj.active_profile : "";
  const profiles = normalizeDshProfileList(list, activeProfile);
  const diverged =
    typeof obj.diverged === "boolean" ? obj.diverged : profiles.some((p) => p.diverged);
  return {
    profiles,
    active_profile: activeProfile,
    diverged,
    ...(typeof obj.revision === "number" ? { revision: obj.revision } : {}),
  };
}

function normalizeDshPlugins(
  raw: unknown,
  targetProfile: string,
): NonNullable<DshSnapshot["plugins"]> {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const list = Array.isArray(raw) ? raw : Array.isArray(obj.plugins) ? obj.plugins : [];
  const plugins = list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((p) => ({
      id:
        typeof p.id === "string"
          ? p.id
          : typeof p.name === "string"
            ? p.name
            : "",
      spec: typeof p.spec === "string" ? p.spec : null,
      classification:
        typeof p.classification === "string"
          ? p.classification
          : typeof p.status === "string"
            ? p.status
            : "optional",
      reason: typeof p.reason === "string" ? p.reason : null,
      in_desktop_bundles: p.in_desktop_bundles === true,
      in_target_bundles: p.in_target_bundles === true,
    }))
    .filter((p) => p.id.length > 0);
  return {
    source_profile: typeof obj.source_profile === "string" ? obj.source_profile : "desktop",
    target_profile: typeof obj.target_profile === "string" ? obj.target_profile : targetProfile,
    plugins,
    ...(typeof obj.revision === "number" ? { revision: obj.revision } : {}),
  };
}

function resolveDefaultDshTarget(profiles: DshSnapshot["profiles"], requested?: string): string | null {
  const explicit = requested?.trim();
  if (explicit) return explicit;
  const active = profiles.profiles.find(
    (p) => p.name === profiles.active_profile && !p.read_only && p.path_exists,
  );
  if (active) return active.name;
  const acp = profiles.profiles.find((p) => p.name === "acp" && !p.read_only && p.path_exists);
  if (acp) return acp.name;
  const firstWritable = profiles.profiles.find(
    (p) => p.name !== "desktop" && !p.read_only && p.path_exists,
  );
  return firstWritable?.name ?? null;
}

export async function getDshSnapshot(input: {
  target_profile?: string;
}): Promise<BridgeRpcResult<DshSnapshot>> {
  const profilesRes = await bridgeRequest<unknown>("GET", "/v1/dsh/profiles");
  if (!profilesRes.ok) return profilesRes;
  if (!profilesRes.data || (typeof profilesRes.data !== "object" && !Array.isArray(profilesRes.data))) {
    return fail("INVALID_RESPONSE", "Bridge DSH profiles response did not match protocol v1.", false);
  }
  const profiles = normalizeDshProfiles(profilesRes.data);
  const target = resolveDefaultDshTarget(profiles, input.target_profile);
  if (!target) {
    return {
      ok: true,
      data: {
        profiles,
        plugins: null,
        plugins_error: "No writable CLI profile exists yet. Create one (e.g. 'acp') to inspect or sync plugins.",
      },
    };
  }

  const pluginsRes = await bridgeRequest<unknown>(
    "GET",
    `/v1/dsh/plugins?target_profile=${encodeURIComponent(target)}`,
  );
  if (!pluginsRes.ok) {
    return {
      ok: true,
      data: {
        profiles,
        plugins: null,
        plugins_error: pluginsRes.error.message,
      },
    };
  }
  if (!pluginsRes.data || (typeof pluginsRes.data !== "object" && !Array.isArray(pluginsRes.data))) {
    return {
      ok: true,
      data: {
        profiles,
        plugins: null,
        plugins_error: "Bridge DSH plugins response did not match protocol v1.",
      },
    };
  }

  return {
    ok: true,
    data: {
      profiles,
      plugins: normalizeDshPlugins(pluginsRes.data, target),
      plugins_error: null,
    },
  };
}

export async function dshProfileAction(input: {
  action: "create" | "switch";
  name: string;
  base_profile?: string;
}): Promise<BridgeRpcResult<z.infer<typeof dshProfileActionResponseSchema>>> {
  const body =
    input.base_profile != null && input.base_profile.trim().length > 0
      ? { action: input.action, name: input.name, base_profile: input.base_profile.trim() }
      : { action: input.action, name: input.name };
  const res = await bridgeRequest<unknown>("POST", "/v1/dsh/profiles", body);
  if (!res.ok) return res;
  if (!res.data || typeof res.data !== "object") {
    return fail("INVALID_RESPONSE", "Bridge DSH profile action response did not match protocol v1.", false);
  }
  const obj = res.data as Record<string, unknown>;
  const activeProfile = typeof obj.active_profile === "string" ? obj.active_profile : "";
  const rawList = Array.isArray(obj.profiles) ? obj.profiles : [];
  const candidate = {
    profiles: normalizeDshProfileList(rawList, activeProfile),
    active_profile: activeProfile,
    diverged: typeof obj.diverged === "boolean" ? obj.diverged : false,
    revision: typeof obj.revision === "number" ? obj.revision : 0,
  };
  const parsed = dshProfileActionResponseSchema.safeParse(candidate);
  if (!parsed.success) {
    return fail("INVALID_RESPONSE", "Bridge DSH profile action response did not match protocol v1.", false);
  }
  return { ok: true, data: parsed.data };
}

export async function dshAlign(input: {
  dry_run?: boolean;
}): Promise<BridgeRpcResult<DshAlignResponse>> {
  const dryRun = input.dry_run === true;
  const res = await bridgeRequest<unknown>("POST", "/v1/dsh/align", {
    dry_run: dryRun,
  });
  if (!res.ok) return res;
  if (!res.data || typeof res.data !== "object") {
    return fail("INVALID_RESPONSE", "Bridge DSH align response did not match protocol v1.", false);
  }
  const parsed = dshAlignResponseSchema.safeParse(res.data);
  if (!parsed.success) {
    return fail("INVALID_RESPONSE", "Bridge DSH align response did not match protocol v1.", false);
  }
  return { ok: true, data: parsed.data };
}

export async function dshSyncPlugins(input: {
  target_profile: string;
  plugin_ids: string[];
}): Promise<BridgeRpcResult<DshSyncPluginsResponse>> {
  const res = await bridgeRequest<unknown>("POST", "/v1/dsh/plugins/sync", {
    target_profile: input.target_profile,
    plugin_ids: input.plugin_ids,
  });
  if (!res.ok) return res;
  if (!res.data || typeof res.data !== "object") {
    return fail("INVALID_RESPONSE", "Bridge DSH plugin sync response did not match protocol v1.", false);
  }
  const parsed = dshSyncPluginsResponseSchema.safeParse(res.data);
  if (!parsed.success) {
    return fail("INVALID_RESPONSE", "Bridge DSH plugin sync response did not match protocol v1.", false);
  }
  return { ok: true, data: parsed.data };
}
