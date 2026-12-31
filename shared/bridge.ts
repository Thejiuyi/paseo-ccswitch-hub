import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

export const CORE_CC_APPS = ["agy", "claude", "codex", "grokbuild", "dsh", "codebuddy"] as const;
export type CcSwitchApp = (typeof CORE_CC_APPS)[number];

export const CC_APP_LABELS: Record<CcSwitchApp, { short: string; full: string }> = {
  agy: { short: "AGY", full: "Antigravity" },
  claude: { short: "Claude", full: "Claude" },
  codex: { short: "Codex", full: "Codex" },
  grokbuild: { short: "Grok", full: "GrokBuild" },
  dsh: { short: "DSH", full: "DeepSeek Harness" },
  codebuddy: { short: "CodeBuddy", full: "CodeBuddy CLI" },
};

export const PASEO_TO_CC_APP = {
  antigravity: "agy",
  claude: "claude",
  codex: "codex",
  grok: "grokbuild",
  "deepseek-harness": "dsh",
  "codebuddy-code": "codebuddy",
} as const satisfies Record<string, CcSwitchApp>;

export const CC_APP_TO_PASEO: Record<CcSwitchApp, string> = {
  agy: "antigravity",
  claude: "claude",
  codex: "codex",
  grokbuild: "grok",
  dsh: "deepseek-harness",
  codebuddy: "codebuddy-code",
};

export function extractProviderPrefix(provider?: string | null): string | null {
  if (!provider) return null;
  const trimmed = provider.trim().toLowerCase();
  if (!trimmed) return null;
  const slashIndex = trimmed.indexOf("/");
  return slashIndex === -1 ? trimmed : trimmed.slice(0, slashIndex);
}

export function mapPaseoProviderToCcApp(provider?: string | null): CcSwitchApp | null {
  const prefix = extractProviderPrefix(provider);
  if (!prefix) return null;
  if (Object.prototype.hasOwnProperty.call(PASEO_TO_CC_APP, prefix)) {
    return PASEO_TO_CC_APP[prefix as keyof typeof PASEO_TO_CC_APP];
  }
  return null;
}

export function mapCcAppToPaseoProvider(app?: string | null): string | null {
  if (!app) return null;
  const normalized = app.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CC_APP_TO_PASEO, normalized)) {
    return CC_APP_TO_PASEO[normalized as CcSwitchApp];
  }
  return null;
}

export const BLOCKED_REASON_LABELS: Record<string, string> = {
  OFFICIAL_BLOCKED_BY_PROXY:
    "Official account cannot be used in Route or Stack mode. Switch to Direct mode first.",
  CANNOT_ROUTE: "This provider cannot be routed through the local proxy.",
  REQUIRES_ROUTING:
    "This provider requires Route or Stack mode. Switch modes explicitly before using it.",
  PROTOCOL_MISMATCH: "Wire protocol does not match the active Stack default provider.",
  ACCOUNT_EXPIRED: "Refresh token has expired. Sign in again in CC-Switch before switching.",
  ACCOUNT_UNBOUND: "This official card is not bound to a managed account in CC-Switch.",
  ACCOUNT_MISSING: "The bound account was not found in CC-Switch's account store.",
};

export const UNPUBLISHED_REASON_LABELS: Record<string, string> = {
  cannotRoute: "Cannot be routed through local proxy",
  wireProtocol: "Wire protocol differs from default Stack provider",
  noModels: "No models listed for aggregation",
};

export const STACK_NOTICE_LABELS: Record<string, string> = {
  routeOwnsCatalog:
    "The active default provider manages its own model catalog, so aggregated Stack models are not published.",
  officialModelsBundled:
    "Official model list could not be fetched; using bundled Codex catalog temporarily.",
  officialModelsUnavailable:
    "Official model list is temporarily unavailable; aggregated Stack models are hidden.",
  officialModelsOutdated:
    "Installed Codex version is too old for the fetched official model catalog.",
};

export function formatUnpublishedReason(reason?: string | null): string | null {
  if (!reason) return null;
  return UNPUBLISHED_REASON_LABELS[reason] ?? reason;
}

export function formatStackNotice(notice?: string | null): string | null {
  if (!notice) return null;
  return STACK_NOTICE_LABELS[notice] ?? notice;
}

export const MODE_LABELS: Record<string, string> = {
  direct: "Direct",
  route: "Route",
  stack: "Stack",
  additive: "Additive",
};

export const PROVIDER_KIND_LABELS: Record<string, string> = {
  official_account: "Official",
  official_native: "Official Native",
  third_party: "3rd Party",
};

export function formatBlockedReason(reason?: string | null): string | null {
  if (!reason) return null;
  return BLOCKED_REASON_LABELS[reason] ?? reason;
}

export function formatModeLabel(mode?: string | null): string {
  if (!mode) return "Unknown";
  return MODE_LABELS[mode] ?? mode;
}

export function formatAppLabel(app: string, style: "short" | "full" = "short"): string {
  if (Object.prototype.hasOwnProperty.call(CC_APP_LABELS, app)) {
    return CC_APP_LABELS[app as CcSwitchApp][style];
  }
  return app;
}

export const bridgeErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  retryable: z.boolean(),
  revision: z.number().int().optional(),
});

export type BridgeErrorInfo = z.infer<typeof bridgeErrorSchema>;

export type BridgeRpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: BridgeErrorInfo };

export function rpcResultSchema<T extends z.ZodType>(dataSchema: T) {
  return z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), data: dataSchema }),
    z.object({ ok: z.literal(false), error: bridgeErrorSchema }),
  ]);
}

export const bridgeStatusOutputSchema = z.object({
  connected: z.boolean(),
  baseUrl: z.string().nullable(),
  scopes: z.array(z.string()),
  version: z.number().int().nullable(),
  reason: z.string().nullable(),
  revision: z.number().int().optional(),
  registeredHosts: z.number().int().optional(),
});

export type BridgeStatus = z.infer<typeof bridgeStatusOutputSchema>;

export const bridgeStatusRpc = defineRpc({
  name: "bridge.status",
  permissions: ["daemon.read"],
  input: z.object({}),
  output: bridgeStatusOutputSchema,
});

export const bridgeCapabilitiesSchema = z.object({
  protocol_version: z.number().int(),
  scopes: z.array(z.string()),
  apps: z.array(z.string()),
  proxy_supported_apps: z.array(z.string()),
  dsh_available: z.boolean(),
  dsh_endpoints: z.boolean(),
  revision: z.number().int(),
});

export type BridgeCapabilities = z.infer<typeof bridgeCapabilitiesSchema>;

export const bridgeCapabilitiesRpc = defineRpc({
  name: "bridge.capabilities",
  permissions: ["daemon.read"],
  input: z.object({}),
  output: rpcResultSchema(bridgeCapabilitiesSchema),
});

export const providerCapabilitiesSchema = z.object({
  can_direct: z.boolean(),
  can_route: z.boolean(),
  can_stack: z.boolean(),
  requires_routing: z.boolean(),
  blocked_reason: z.string().nullable().optional(),
});

export const providerItemStateSchema = z.object({
  is_direct_current: z.boolean(),
  is_route_target: z.boolean(),
  in_stack: z.boolean(),
  stack_published: z.boolean(),
  unpublished_reason: z.string().nullable().optional(),
});

export const providerItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.string(),
  email_masked: z.string().nullable().optional(),
  account_key: z.string().nullable().optional(),
  account_domain: z.string().nullable().optional(),
  wire_protocol: z.string().nullable().optional(),
  capabilities: providerCapabilitiesSchema,
  state: providerItemStateSchema,
  updated_at: z.number().nullable().optional(),
});

export type ProviderItem = z.infer<typeof providerItemSchema>;

export const providersResponseSchema = z.object({
  app: z.string(),
  mode: z.string(),
  providers: z.array(providerItemSchema),
  revision: z.number().int(),
});

export type ProvidersResponse = z.infer<typeof providersResponseSchema>;

export const appModeResponseSchema = z.object({
  app: z.string(),
  mode: z.string(),
  attached: z.boolean(),
  direct_provider_id: z.string().nullable().optional(),
  route_provider_id: z.string().nullable().optional(),
  supports_route: z.boolean(),
  supports_stack: z.boolean(),
  additive: z.boolean(),
  revision: z.number().int(),
});

export type AppModeResponse = z.infer<typeof appModeResponseSchema>;

export const stackMemberViewSchema = z.object({
  provider_id: z.string(),
  model_ids: z.array(z.string()).default([]),
  route: z.boolean().default(false),
  member_models: z.number().int().optional(),
  unpublished: z.string().nullable().optional(),
});

export const staleClientDetailsSchema = z.object({
  daemon: z.boolean().optional(),
  others: z.boolean().optional(),
  auth: z.boolean().optional(),
  unverified: z.boolean().optional(),
});

export const stackSnapshotSchema = z.object({
  app: z.string(),
  active: z.boolean().default(false),
  members: z.array(stackMemberViewSchema).default([]),
  notice: z.string().nullable().optional(),
  stale_clients: z.boolean().optional(),
  has_stale_clients: z.boolean().optional(),
  stale_client_details: staleClientDetailsSchema.optional(),
  revision: z.number().int().optional(),
});

export type StackSnapshot = z.infer<typeof stackSnapshotSchema>;

export const proxyAppStatusSchema = z.object({
  app: z.string(),
  takeover: z.boolean(),
  mode: z.string(),
  route_provider_id: z.string().nullable().optional(),
});

export const agyGatewayHintSchema = z.object({
  url: z.string(),
  api_key_placeholder: z.string(),
  takeover: z.boolean(),
  env_fallback_prefix: z.string().optional(),
});

export const proxyStatusResponseSchema = z.object({
  enabled: z.boolean(),
  listen_url: z.string().nullable().optional(),
  apps: z.array(proxyAppStatusSchema),
  agy_gateway_hint: agyGatewayHintSchema.nullable().optional(),
  revision: z.number().int(),
});

export type ProxyStatusResponse = z.infer<typeof proxyStatusResponseSchema>;

export const appSnapshotSchema = z.object({
  app: z.string(),
  mode: appModeResponseSchema,
  providers: providersResponseSchema,
  stack: stackSnapshotSchema.nullable(),
  proxy: proxyStatusResponseSchema.nullable(),
});

export type AppSnapshot = z.infer<typeof appSnapshotSchema>;

export const bridgeAppSnapshotRpc = defineRpc({
  name: "bridge.app_snapshot",
  permissions: ["daemon.read"],
  input: z.object({
    app: z.string().min(1),
  }),
  output: rpcResultSchema(appSnapshotSchema),
});

export const bridgeSetModeRpc = defineRpc({
  name: "bridge.set_mode",
  permissions: ["daemon.manage"],
  input: z.object({
    app: z.string().min(1),
    mode: z.enum(["direct", "route", "stack"]),
    route_provider_id: z.string().optional(),
  }),
  output: rpcResultSchema(appModeResponseSchema),
});

export const switchResponseSchema = z.object({
  switch_id: z.string(),
  app: z.string(),
  active_provider_id: z.string(),
  revision: z.number().int(),
});

export const bridgeSwitchProviderRpc = defineRpc({
  name: "bridge.switch_provider",
  permissions: ["daemon.manage"],
  input: z.object({
    app: z.string().min(1),
    provider_id: z.string().min(1),
    force: z.boolean().optional(),
  }),
  output: rpcResultSchema(switchResponseSchema),
});

export const setRouteResponseSchema = z.object({
  app: z.string(),
  kind: z.string(),
  route_provider_id: z.string(),
  client_config_changed: z.boolean(),
  revision: z.number().int(),
});

export const bridgeSetRouteRpc = defineRpc({
  name: "bridge.set_route",
  permissions: ["daemon.manage"],
  input: z.object({
    app: z.string().min(1),
    provider_id: z.string().min(1),
  }),
  output: rpcResultSchema(setRouteResponseSchema),
});

export const stackMemberResponseSchema = z.object({
  app: z.string(),
  provider_id: z.string(),
  enabled: z.boolean(),
  notice: z.string().nullable().optional(),
  revision: z.number().int(),
});

export const bridgeSetStackMemberRpc = defineRpc({
  name: "bridge.set_stack_member",
  permissions: ["daemon.manage"],
  input: z.object({
    app: z.string().min(1),
    provider_id: z.string().min(1),
    enabled: z.boolean(),
  }),
  output: rpcResultSchema(stackMemberResponseSchema),
});

export const quotaResponseSchema = z.object({
  app: z.string(),
  provider_id: z.string().nullable().optional(),
  available: z.boolean(),
  quota_summary: z.string().nullable().optional(),
  message: z.string().nullable().optional(),
  revision: z.number().int(),
});

export type QuotaResponse = z.infer<typeof quotaResponseSchema>;

export const bridgeQuotaRpc = defineRpc({
  name: "bridge.quota",
  permissions: ["daemon.read"],
  input: z.object({
    app: z.string().min(1),
    provider_id: z.string().optional(),
    lang: z.string().optional(),
    force: z.boolean().optional(),
  }),
  output: rpcResultSchema(quotaResponseSchema),
});

export const dshProfileSchema = z.object({
  name: z.string(),
  managed_by: z.string(),
  acp_capable: z.boolean().optional(),
  read_only: z.boolean().default(false),
  path_exists: z.boolean().default(true),
  diverged: z.boolean().default(false),
  diverged_providers: z.array(z.string()).default([]),
  active: z.boolean().default(false),
});

export type DshProfile = z.infer<typeof dshProfileSchema>;

export const dshProfilesResponseSchema = z.object({
  profiles: z.array(dshProfileSchema),
  active_profile: z.string().default(""),
  diverged: z.boolean().default(false),
  revision: z.number().int().optional(),
});

export const dshPluginSchema = z.object({
  id: z.string(),
  spec: z.string().nullable().optional(),
  classification: z.string(),
  reason: z.string().nullable().optional(),
  in_desktop_bundles: z.boolean().default(false),
  in_target_bundles: z.boolean().default(false),
});

export type DshPlugin = z.infer<typeof dshPluginSchema>;

export const dshPluginsResponseSchema = z.object({
  source_profile: z.string().default("desktop"),
  target_profile: z.string().default("acp"),
  plugins: z.array(dshPluginSchema),
  revision: z.number().int().optional(),
});

export const dshSnapshotSchema = z.object({
  profiles: dshProfilesResponseSchema,
  plugins: dshPluginsResponseSchema.nullable(),
  plugins_error: z.string().nullable().optional(),
});

export type DshSnapshot = z.infer<typeof dshSnapshotSchema>;

export const bridgeDshSnapshotRpc = defineRpc({
  name: "bridge.dsh_snapshot",
  permissions: ["daemon.read"],
  input: z.object({
    target_profile: z.string().optional(),
  }),
  output: rpcResultSchema(dshSnapshotSchema),
});

export const dshProfileActionResponseSchema = z.object({
  profiles: z.array(dshProfileSchema),
  active_profile: z.string(),
  diverged: z.boolean(),
  revision: z.number().int(),
});

export const bridgeDshProfileActionRpc = defineRpc({
  name: "bridge.dsh_profile_action",
  permissions: ["daemon.manage"],
  input: z.object({
    action: z.enum(["create", "switch"]),
    name: z.string().min(1),
    base_profile: z.string().optional(),
  }),
  output: rpcResultSchema(dshProfileActionResponseSchema),
});

export const dshAlignResponseSchema = z.object({
  dry_run: z.boolean(),
  aligned_providers: z.array(z.string()).default([]),
  updated_profiles: z.array(z.string()).default([]),
  skipped_read_only: z.array(z.string()).default([]),
  revision: z.number().int(),
});

export type DshAlignResponse = z.infer<typeof dshAlignResponseSchema>;

export const bridgeDshAlignRpc = defineRpc({
  name: "bridge.dsh_align",
  permissions: ["daemon.manage"],
  input: z.object({
    dry_run: z.boolean().optional(),
  }),
  output: rpcResultSchema(dshAlignResponseSchema),
});

export const dshSyncPluginsResponseSchema = z.object({
  profile: z.string(),
  added: z.array(z.string()).default([]),
  removed: z.array(z.string()).default([]),
  skipped: z.array(z.string()).default([]),
  revision: z.number().int(),
});

export type DshSyncPluginsResponse = z.infer<typeof dshSyncPluginsResponseSchema>;

export const bridgeDshSyncPluginsRpc = defineRpc({
  name: "bridge.dsh_sync_plugins",
  permissions: ["daemon.manage"],
  input: z.object({
    target_profile: z.string().min(1),
    plugin_ids: z.array(z.string().min(1)),
  }),
  output: rpcResultSchema(dshSyncPluginsResponseSchema),
});

export const bridgeEventSchema = z.object({
  event: z.string(),
  revision: z.number().int(),
  app: z.string().nullable().optional(),
  client_config_changed: z.boolean().nullable().optional(),
  timestamp: z.string().optional(),
});

export type BridgeEventPayload = z.infer<typeof bridgeEventSchema>;

export const bridgeEventsSub = defineSubscription({
  name: "bridge.events",
  permissions: ["daemon.read"],
  input: z.object({}),
  event: bridgeEventSchema,
});
