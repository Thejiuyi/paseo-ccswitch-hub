import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const bridgeSettingsSchema = z.object({
  showComposerPill: z.boolean().default(true),
  showProxyDetails: z.boolean().default(true),
  autoReloadSessionsOnSwitch: z.boolean().default(true),
  agyGatewayEnvFallback: z.boolean().default(false),
});

export type BridgeSettingsValues = z.infer<typeof bridgeSettingsSchema>;

export const DEFAULT_BRIDGE_SETTINGS: BridgeSettingsValues = {
  showComposerPill: true,
  showProxyDetails: true,
  autoReloadSessionsOnSwitch: true,
  agyGatewayEnvFallback: false,
};

export const bridgeSettings = defineSettings({
  id: "settings",
  scope: "host",
  version: 1,
  schema: bridgeSettingsSchema,
});
