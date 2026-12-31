import {
  type PluginScreenProps,
  useRpc,
  useSettings,
  useSubscription,
} from "@getpaseo/plugin/client";
import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  CC_APP_TO_PASEO,
  CORE_CC_APPS,
  type CcSwitchApp,
  type DshAlignResponse,
  type DshSyncPluginsResponse,
  bridgeAppSnapshotRpc,
  bridgeCapabilitiesRpc,
  bridgeDshAlignRpc,
  bridgeDshProfileActionRpc,
  bridgeDshSnapshotRpc,
  bridgeDshSyncPluginsRpc,
  bridgeEventsSub,
  bridgeStatusRpc,
  formatAppLabel,
} from "../shared/bridge";
import { bridgeSettings } from "../shared/settings";
import { CcAppIcon } from "./app-icon";
import { getCcSwitchPalette, getModeTone } from "./cc-theme";
import {
  translateDisconnectReason,
  translateMode,
  translatePluginClass,
  useHubTranslation,
} from "./i18n";
import { ProviderModePanel } from "./provider-panel";

const EMPTY_INPUT = {};

function parseInitialApp(raw?: unknown): CcSwitchApp {
  if (typeof raw === "string" && (CORE_CC_APPS as readonly string[]).includes(raw)) {
    return raw as CcSwitchApp;
  }
  return "agy";
}

export function BridgeStatusScreen({ theme, host, layout, params }: PluginScreenProps) {
  const { t } = useHubTranslation();
  const palette = useMemo(() => getCcSwitchPalette(theme), [theme]);
  const queryClient = useQueryClient();
  const settings = useSettings(bridgeSettings);
  const [selectedApp, setSelectedApp] = useState<CcSwitchApp>(() =>
    parseInitialApp((params as Record<string, unknown> | undefined)?.app),
  );

  useEffect(() => {
    const requested = (params as Record<string, unknown> | undefined)?.app;
    if (typeof requested === "string" && (CORE_CC_APPS as readonly string[]).includes(requested)) {
      setSelectedApp(requested as CcSwitchApp);
    }
  }, [(params as Record<string, unknown> | undefined)?.app]);

  const [targetProfile, setTargetProfile] = useState("acp");
  const [newProfileName, setNewProfileName] = useState("");
  const [selectedPluginIds, setSelectedPluginIds] = useState<string[]>([]);
  const [dshBusy, setDshBusy] = useState<string | null>(null);
  const [dshError, setDshError] = useState<string | null>(null);
  const [dshMessage, setDshMessage] = useState<string | null>(null);
  const [alignResult, setAlignResult] = useState<DshAlignResponse | null>(null);
  const [syncResult, setSyncResult] = useState<DshSyncPluginsResponse | null>(null);

  const fetchStatus = useRpc(bridgeStatusRpc);
  const fetchCapabilities = useRpc(bridgeCapabilitiesRpc);
  const fetchAppSnapshot = useRpc(bridgeAppSnapshotRpc);
  const fetchDshSnapshot = useRpc(bridgeDshSnapshotRpc);
  const callDshProfileAction = useRpc(bridgeDshProfileActionRpc);
  const callDshAlign = useRpc(bridgeDshAlignRpc);
  const callDshSyncPlugins = useRpc(bridgeDshSyncPluginsRpc);

  const statusQuery = useQuery({
    queryKey: ["ccswitch-bridge-status"],
    queryFn: () => fetchStatus({}),
  });

  const capsQuery = useQuery({
    queryKey: ["ccswitch-bridge-capabilities"],
    queryFn: () => fetchCapabilities({}),
    enabled: statusQuery.data?.connected === true,
    retry: false,
  });

  const appSnapshotQuery = useQuery({
    queryKey: ["ccswitch-app-snapshot", selectedApp],
    queryFn: () => fetchAppSnapshot({ app: selectedApp }),
    enabled: statusQuery.data?.connected === true,
    retry: false,
  });

  const dshEndpointsAvailable =
    statusQuery.data?.connected === true &&
    capsQuery.data?.ok === true &&
    capsQuery.data.data.dsh_endpoints === true;

  const dshQuery = useQuery({
    queryKey: ["ccswitch-dsh-snapshot", targetProfile],
    queryFn: () => fetchDshSnapshot({ target_profile: targetProfile }),
    enabled: dshEndpointsAvailable,
    retry: false,
  });

  useSubscription(bridgeEventsSub, EMPTY_INPUT, (event) => {
    void queryClient.invalidateQueries({ queryKey: ["ccswitch-bridge-status"] });
    void queryClient.invalidateQueries({ queryKey: ["ccswitch-bridge-capabilities"] });
    if (event.event === "resync") {
      void queryClient.invalidateQueries({ queryKey: ["ccswitch-app-snapshot"] });
      void queryClient.invalidateQueries({ queryKey: ["ccswitch-dsh-snapshot"] });
      return;
    }
    if (event.app) {
      void queryClient.invalidateQueries({ queryKey: ["ccswitch-app-snapshot", event.app] });
    } else {
      void queryClient.invalidateQueries({ queryKey: ["ccswitch-app-snapshot"] });
    }
    if (event.event.startsWith("dsh.")) {
      void queryClient.invalidateQueries({ queryKey: ["ccswitch-dsh-snapshot"] });
    }
  });

  useEffect(() => {
    setSelectedPluginIds([]);
  }, [targetProfile]);

  useEffect(() => {
    if (!dshQuery.data?.ok) return;
    const dshData = dshQuery.data.data;
    const list = dshData.profiles.profiles;
    if (list.some((p) => p.name === targetProfile && !p.read_only && p.path_exists)) {
      return;
    }
    const preferred =
      list.find(
        (p) => p.name === dshData.profiles.active_profile && !p.read_only && p.path_exists,
      ) ?? list.find((p) => p.name !== "desktop" && !p.read_only && p.path_exists);
    if (preferred && preferred.name !== targetProfile) {
      setTargetProfile(preferred.name);
    }
  }, [dshQuery.data, targetProfile]);

  const showProxyDetails =
    settings.status !== "ready" || settings.values.showProxyDetails !== false;

  const status = statusQuery.data;
  const caps = capsQuery.data?.ok ? capsQuery.data.data : null;
  const canSyncPlugins = caps ? caps.scopes.includes("plugins") : false;
  const snapshot = appSnapshotQuery.data?.ok ? appSnapshotQuery.data.data : null;
  const proxy = snapshot?.proxy ?? null;
  const appTone = useMemo(
    () => getModeTone(palette, snapshot?.mode.mode),
    [palette, snapshot?.mode.mode],
  );
  const reasonText = translateDisconnectReason(t, status?.reason);
  const hostLabel = host?.label || host?.id || "paseo";

  const connectionTone = statusQuery.isLoading
    ? null
    : statusQuery.isError
      ? palette.danger
      : status?.connected
        ? palette.success
        : palette.warning;

  const styles = useMemo(() => {
    const sm = theme.fontSize?.sm ?? 13;
    const base = theme.fontSize?.base ?? 14;
    const lg = theme.fontSize?.lg ?? 16;
    const xl = theme.fontSize?.xl ?? (layout.compact ? 20 : 24);
    return {
      root: {
        flex: 1,
        backgroundColor: theme.colors.surface0,
      },
      content: {
        padding: layout.compact ? 14 : 22,
        gap: layout.compact ? 12 : 14,
      },
      headerRow: {
        flexDirection: layout.compact ? ("column" as const) : ("row" as const),
        justifyContent: "space-between" as const,
        alignItems: layout.compact ? ("flex-start" as const) : ("center" as const),
        gap: 10,
      },
      headerTitleGroup: {
        gap: 4,
      },
      titleLine: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        alignItems: "center" as const,
        gap: 10,
      },
      title: {
        color: theme.colors.foreground,
        fontSize: xl,
        fontWeight: "600" as const,
      },
      subtitle: {
        color: theme.colors.foregroundMuted,
        fontSize: sm,
      },
      statusPill: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 6,
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      },
      statusDot: {
        width: 7,
        height: 7,
        borderRadius: 4,
      },
      statusPillText: {
        fontSize: sm - 1,
        fontWeight: "600" as const,
        color: theme.colors.foregroundMuted,
      },
      metaStrip: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        alignItems: "center" as const,
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      },
      metaChip: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 5,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
        backgroundColor: theme.colors.surface2,
        borderWidth: 1,
        borderColor: theme.colors.border,
      },
      metaChipLabel: {
        fontSize: sm - 2,
        color: theme.colors.foregroundMuted,
      },
      metaChipValue: {
        fontSize: sm - 2,
        fontWeight: "600" as const,
        color: theme.colors.foreground,
      },
      noticeWarning: {
        borderRadius: 10,
        borderWidth: 1,
        borderColor: palette.warning.border,
        backgroundColor: palette.warning.soft,
        padding: 12,
        gap: 5,
      },
      noticeDanger: {
        borderRadius: 10,
        borderWidth: 1,
        borderColor: palette.danger.border,
        backgroundColor: palette.danger.soft,
        padding: 12,
        gap: 5,
      },
      noticeSuccess: {
        borderRadius: 9,
        borderWidth: 1,
        borderColor: palette.success.border,
        backgroundColor: palette.success.soft,
        paddingHorizontal: 10,
        paddingVertical: 8,
      },
      noticeWarningText: {
        fontSize: sm,
        fontWeight: "600" as const,
        color: palette.warning.text,
      },
      noticeDangerText: {
        fontSize: sm,
        fontWeight: "600" as const,
        color: palette.danger.text,
      },
      noticeSuccessText: {
        fontSize: sm,
        fontWeight: "500" as const,
        color: palette.success.text,
      },
      appTrack: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        alignItems: "center" as const,
        alignSelf: "flex-start" as const,
        padding: 4,
        gap: 4,
        borderRadius: 11,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      appTab: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 6,
        paddingHorizontal: layout.compact ? 10 : 12,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: "transparent",
      },
      appTabActive: {
        backgroundColor: theme.colors.surface0,
        borderColor: theme.colors.border,
      },
      appTabText: {
        color: theme.colors.foregroundMuted,
        fontSize: sm,
        fontWeight: "500" as const,
      },
      appTabTextActive: {
        color: theme.colors.foreground,
        fontWeight: "600" as const,
      },
      sectionTitle: {
        color: theme.colors.foreground,
        fontSize: lg,
        fontWeight: "600" as const,
      },
      card: {
        backgroundColor: theme.colors.surface1,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: theme.colors.border,
        padding: layout.compact ? 14 : 16,
        gap: 12,
      },
      cardHeader: {
        flexDirection: layout.compact ? ("column" as const) : ("row" as const),
        justifyContent: "space-between" as const,
        alignItems: layout.compact ? ("flex-start" as const) : ("center" as const),
        gap: 8,
      },
      cardHeaderTitleWrap: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 9,
      },
      cardIconWrap: {
        width: 32,
        height: 32,
        borderRadius: 8,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        backgroundColor: theme.colors.surface0,
        borderWidth: 1,
        borderColor: theme.colors.border,
      },
      subCard: {
        backgroundColor: theme.colors.surface0,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: theme.colors.border,
        padding: 11,
        gap: 6,
      },
      row: {
        flexDirection: layout.compact ? ("column" as const) : ("row" as const),
        justifyContent: "space-between" as const,
        alignItems: layout.compact ? ("flex-start" as const) : ("center" as const),
        gap: 6,
      },
      inlineRow: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        alignItems: "center" as const,
        gap: 7,
      },
      label: {
        color: theme.colors.foregroundMuted,
        fontSize: sm,
      },
      value: {
        color: theme.colors.foreground,
        fontSize: base,
        fontWeight: "500" as const,
      },
      button: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      buttonPrimary: {
        borderColor: palette.direct.solid,
        backgroundColor: palette.direct.solid,
      },
      buttonDisabled: {
        opacity: 0.45,
      },
      buttonText: {
        color: theme.colors.foreground,
        fontSize: sm,
        fontWeight: "500" as const,
      },
      buttonTextPrimary: {
        color: palette.direct.onSolid,
        fontWeight: "600" as const,
      },
      input: {
        flex: 1,
        minWidth: 160,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface0,
        color: theme.colors.foreground,
        paddingHorizontal: 10,
        paddingVertical: 7,
        fontSize: sm,
      },
      badge: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 4,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      badgeText: {
        color: theme.colors.foregroundMuted,
        fontSize: sm - 2,
        fontWeight: "500" as const,
      },
      divider: {
        height: 1,
        backgroundColor: theme.colors.border,
      },
    };
  }, [theme, palette, layout.compact]);

  function refreshAll() {
    void statusQuery.refetch();
    void capsQuery.refetch();
    void appSnapshotQuery.refetch();
    if (dshEndpointsAvailable) {
      void dshQuery.refetch();
    }
  }

  function togglePluginSelection(pluginId: string) {
    setSelectedPluginIds((prev) =>
      prev.includes(pluginId) ? prev.filter((id) => id !== pluginId) : [...prev, pluginId],
    );
  }

  async function handleDshProfileAction(action: "create" | "switch", name: string) {
    const trimmed = name.trim();
    if (!trimmed || dshBusy) return;
    setDshBusy(`${action}:${trimmed}`);
    setDshError(null);
    setDshMessage(null);
    try {
      const res = await callDshProfileAction({ action, name: trimmed });
      if (!res.ok) {
        setDshError(`${res.error.code}: ${res.error.message}`);
        return;
      }
      setDshMessage(
        action === "create"
          ? t("dsh.profileCreated", { name: trimmed })
          : t("dsh.profileSwitched", { name: res.data.active_profile || trimmed }),
      );
      if (action === "create") {
        setNewProfileName("");
      }
      setTargetProfile(action === "create" ? trimmed : res.data.active_profile || trimmed);
      setSelectedPluginIds([]);
      await queryClient.invalidateQueries({ queryKey: ["ccswitch-dsh-snapshot"] });
    } catch {
      setDshError(t("dsh.profileActionError"));
    } finally {
      setDshBusy(null);
    }
  }

  async function handleDshAlign(dryRun: boolean) {
    if (dshBusy) return;
    setDshBusy(dryRun ? "align:dry" : "align:apply");
    setDshError(null);
    setDshMessage(null);
    try {
      const res = await callDshAlign({ dry_run: dryRun });
      if (!res.ok) {
        setDshError(`${res.error.code}: ${res.error.message}`);
        return;
      }
      setAlignResult(res.data);
      const count = res.data.updated_profiles.length;
      setDshMessage(
        dryRun
          ? t("dsh.alignDryRunDone", { count })
          : count > 0
            ? t("dsh.alignApplied", { count })
            : t("dsh.alignAlreadyDone"),
      );
      if (!dryRun) {
        await queryClient.invalidateQueries({ queryKey: ["ccswitch-dsh-snapshot"] });
      }
    } catch {
      setDshError(t("dsh.alignError"));
    } finally {
      setDshBusy(null);
    }
  }

  async function handleSyncPlugins() {
    if (dshBusy || selectedPluginIds.length === 0 || !canSyncPlugins) return;
    setDshBusy("sync");
    setDshError(null);
    setDshMessage(null);
    setSyncResult(null);
    try {
      const res = await callDshSyncPlugins({
        target_profile: targetProfile,
        plugin_ids: selectedPluginIds,
      });
      if (!res.ok) {
        setDshError(`${res.error.code}: ${res.error.message}`);
        return;
      }
      setSyncResult(res.data);
      setSelectedPluginIds([]);
      setDshMessage(t("dsh.pluginsSynced", { profile: res.data.profile }));
      await queryClient.invalidateQueries({ queryKey: ["ccswitch-dsh-snapshot"] });
    } catch {
      setDshError(t("dsh.pluginsSyncError"));
    } finally {
      setDshBusy(null);
    }
  }

  function renderProxyCard() {
    if (!showProxyDetails || !proxy) return null;
    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderTitleWrap}>
            <View
              style={[
                styles.cardIconWrap,
                proxy.enabled
                  ? {
                      backgroundColor: palette.route.soft,
                      borderColor: palette.route.border,
                    }
                  : null,
              ]}
            >
              <Icon
                name="Route"
                size={16}
                color={proxy.enabled ? palette.route.text : theme.colors.foregroundMuted}
              />
            </View>
            <Text style={styles.sectionTitle}>{t("proxy.title")}</Text>
          </View>
          <View
            style={[
              styles.statusPill,
              proxy.enabled
                ? {
                    backgroundColor: palette.success.soft,
                    borderColor: palette.success.border,
                  }
                : null,
            ]}
          >
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: proxy.enabled
                    ? palette.success.accent
                    : theme.colors.foregroundMuted,
                },
              ]}
            />
            <Text
              style={[
                styles.statusPillText,
                proxy.enabled ? { color: palette.success.text } : null,
              ]}
            >
              {proxy.enabled ? t("common.enabled") : t("common.disabled")}
            </Text>
          </View>
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>{t("proxy.listenUrl")}</Text>
          <Text style={styles.value}>{proxy.listen_url ?? t("proxy.notRunning")}</Text>
        </View>

        {proxy.agy_gateway_hint ? (
          <View style={styles.subCard}>
            <Text style={styles.label}>{t("proxy.agyContract")}</Text>
            <Text style={styles.value}>{proxy.agy_gateway_hint.url}</Text>
            <Text style={styles.label}>
              {t("proxy.agyMeta", {
                placeholder: proxy.agy_gateway_hint.api_key_placeholder,
                takeover: proxy.agy_gateway_hint.takeover
                  ? t("proxy.takeoverActive")
                  : t("proxy.takeoverInactive"),
              })}
            </Text>
          </View>
        ) : null}

        <View style={styles.divider} />

        {proxy.apps.map((item) => {
          const isKnownApp = Object.prototype.hasOwnProperty.call(CC_APP_TO_PASEO, item.app);
          return (
            <View key={item.app} style={styles.row}>
              <View style={styles.inlineRow}>
                {isKnownApp ? (
                  <CcAppIcon
                    app={item.app as CcSwitchApp}
                    size={14}
                    color={theme.colors.foreground}
                  />
                ) : null}
                <Text style={styles.value}>{formatAppLabel(item.app, "short")}</Text>
              </View>
              <Text style={styles.label}>
                {t("proxy.appRowMeta", {
                  mode: translateMode(t, item.mode),
                  takeover: item.takeover ? t("common.yes") : t("common.no"),
                })}
                {item.route_provider_id
                  ? ` · ${t("proxy.appRowTarget", { target: item.route_provider_id })}`
                  : ""}
              </Text>
            </View>
          );
        })}
      </View>
    );
  }

  function renderDshCard() {
    if (dshEndpointsAvailable) {
      return (
        <View style={styles.card}>
          <View style={styles.cardHeaderTitleWrap}>
            <View style={styles.cardIconWrap}>
              <Icon name="Layers" size={16} color={palette.direct.text} />
            </View>
            <Text style={styles.sectionTitle}>{t("dsh.title")}</Text>
          </View>
          <Text style={styles.label}>{t("dsh.subtitle")}</Text>

          {dshError ? (
            <View style={styles.noticeDanger}>
              <Text style={styles.noticeDangerText}>{dshError}</Text>
            </View>
          ) : null}
          {dshMessage ? (
            <View style={styles.noticeSuccess}>
              <Text style={styles.noticeSuccessText}>{dshMessage}</Text>
            </View>
          ) : null}

          {dshQuery.isLoading ? (
            <Text style={styles.label}>{t("dsh.loading")}</Text>
          ) : dshQuery.data && !dshQuery.data.ok ? (
            <View style={styles.noticeDanger}>
              <Text style={styles.noticeDangerText}>
                {dshQuery.data.error.code}: {dshQuery.data.error.message}
              </Text>
            </View>
          ) : dshQuery.data?.ok ? (
            <>
              <Text style={styles.value}>{t("dsh.profilesTitle")}</Text>
              {dshQuery.data.data.profiles.profiles.map((profile) => {
                const isReadOnly = profile.read_only || profile.managed_by === "electron";
                const isSelectedTarget = targetProfile === profile.name && !isReadOnly;
                return (
                  <View key={profile.name} style={styles.subCard}>
                    <View style={styles.row}>
                      <View style={styles.inlineRow}>
                        {isReadOnly ? (
                          <Icon name="Lock" size={13} color={theme.colors.foregroundMuted} />
                        ) : null}
                        <Text style={styles.value}>{profile.name}</Text>
                        <View style={styles.badge}>
                          <Text style={styles.badgeText}>
                            {isReadOnly
                              ? t("dsh.readOnlyTag", { owner: profile.managed_by })
                              : profile.managed_by}
                          </Text>
                        </View>
                        {!profile.path_exists ? (
                          <View
                            style={[
                              styles.badge,
                              {
                                backgroundColor: palette.warning.soft,
                                borderColor: palette.warning.border,
                              },
                            ]}
                          >
                            <Text style={[styles.badgeText, { color: palette.warning.text }]}>
                              {t("dsh.missingDir")}
                            </Text>
                          </View>
                        ) : null}
                        {profile.active ? (
                          <View
                            style={[
                              styles.badge,
                              {
                                backgroundColor: palette.success.soft,
                                borderColor: palette.success.border,
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.statusDot,
                                { width: 5, height: 5, backgroundColor: palette.success.accent },
                              ]}
                            />
                            <Text style={[styles.badgeText, { color: palette.success.text }]}>
                              {t("common.active")}
                            </Text>
                          </View>
                        ) : null}
                        {profile.acp_capable ? (
                          <View
                            style={[
                              styles.badge,
                              {
                                backgroundColor: palette.direct.soft,
                                borderColor: palette.direct.border,
                              },
                            ]}
                          >
                            <Text style={[styles.badgeText, { color: palette.direct.text }]}>
                              {t("dsh.acpCapable")}
                            </Text>
                          </View>
                        ) : null}
                        {profile.diverged ? (
                          <View
                            style={[
                              styles.badge,
                              {
                                backgroundColor: palette.warning.soft,
                                borderColor: palette.warning.border,
                              },
                            ]}
                          >
                            <Text style={[styles.badgeText, { color: palette.warning.text }]}>
                              {profile.diverged_providers.length > 0
                                ? t("dsh.divergedCount", {
                                    count: profile.diverged_providers.length,
                                  })
                                : t("dsh.diverged")}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.inlineRow}>
                        {!isReadOnly && profile.path_exists ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t("dsh.inspectA11y", { name: profile.name })}
                            disabled={isSelectedTarget || dshBusy !== null}
                            style={[
                              styles.button,
                              isSelectedTarget ? styles.buttonDisabled : null,
                            ]}
                            onPress={() => {
                              setTargetProfile(profile.name);
                            }}
                          >
                            <Text style={styles.buttonText}>
                              {isSelectedTarget ? t("dsh.target") : t("dsh.inspect")}
                            </Text>
                          </Pressable>
                        ) : null}
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t("dsh.switchA11y", { name: profile.name })}
                          disabled={
                            isReadOnly ||
                            !profile.path_exists ||
                            Boolean(profile.active) ||
                            dshBusy !== null
                          }
                          style={[
                            styles.button,
                            isReadOnly ||
                            !profile.path_exists ||
                            profile.active ||
                            dshBusy !== null
                              ? styles.buttonDisabled
                              : null,
                          ]}
                          onPress={() => {
                            void handleDshProfileAction("switch", profile.name);
                          }}
                        >
                          <Text style={styles.buttonText}>
                            {dshBusy === `switch:${profile.name}`
                              ? t("common.switching")
                              : profile.active
                                ? t("common.active")
                                : isReadOnly
                                  ? t("common.readOnly")
                                  : !profile.path_exists
                                    ? t("dsh.missing")
                                    : t("dsh.switch")}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                    {profile.diverged_providers.length > 0 ? (
                      <Text style={styles.label}>
                        {t("dsh.divergedProviders", {
                          list: profile.diverged_providers.join(", "),
                        })}
                      </Text>
                    ) : null}
                  </View>
                );
              })}

              <View style={styles.inlineRow}>
                <TextInput
                  style={styles.input}
                  placeholder={t("dsh.newProfilePlaceholder")}
                  placeholderTextColor={theme.colors.foregroundMuted}
                  value={newProfileName}
                  onChangeText={setNewProfileName}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("dsh.createProfileA11y")}
                  disabled={!newProfileName.trim() || dshBusy !== null}
                  style={[
                    styles.button,
                    styles.buttonPrimary,
                    !newProfileName.trim() || dshBusy !== null ? styles.buttonDisabled : null,
                  ]}
                  onPress={() => {
                    void handleDshProfileAction("create", newProfileName);
                  }}
                >
                  <Text style={[styles.buttonText, styles.buttonTextPrimary]}>
                    {t("dsh.createProfile")}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.divider} />

              <View style={styles.inlineRow}>
                <Text style={styles.value}>{t("dsh.alignmentTitle")}</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("dsh.dryRunAlignA11y")}
                  disabled={dshBusy !== null}
                  style={[styles.button, dshBusy !== null ? styles.buttonDisabled : null]}
                  onPress={() => {
                    void handleDshAlign(true);
                  }}
                >
                  <Text style={styles.buttonText}>
                    {dshBusy === "align:dry" ? t("common.checking") : t("dsh.dryRunAlign")}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("dsh.alignProfilesA11y")}
                  disabled={dshBusy !== null}
                  style={[
                    styles.button,
                    styles.buttonPrimary,
                    dshBusy !== null ? styles.buttonDisabled : null,
                  ]}
                  onPress={() => {
                    void handleDshAlign(false);
                  }}
                >
                  <Text style={[styles.buttonText, styles.buttonTextPrimary]}>
                    {dshBusy === "align:apply" ? t("common.updating") : t("dsh.alignProfiles")}
                  </Text>
                </Pressable>
              </View>
              {alignResult ? (
                <View style={styles.subCard}>
                  <Text style={styles.value}>
                    {alignResult.dry_run ? t("dsh.alignPlanTitle") : t("dsh.alignAppliedTitle")}
                  </Text>
                  <Text style={styles.label}>
                    {t("dsh.alignedProviders", {
                      list:
                        alignResult.aligned_providers.length > 0
                          ? alignResult.aligned_providers.join(", ")
                          : t("common.none"),
                    })}
                  </Text>
                  <Text style={styles.label}>
                    {t("dsh.updatedProfiles", {
                      list:
                        alignResult.updated_profiles.length > 0
                          ? alignResult.updated_profiles.join(", ")
                          : t("common.none"),
                    })}
                  </Text>
                  {alignResult.skipped_read_only.length > 0 ? (
                    <Text style={styles.label}>
                      {t("dsh.skippedReadOnly", {
                        list: alignResult.skipped_read_only.join(", "),
                      })}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <View style={styles.divider} />

              <View style={styles.row}>
                <Text style={styles.value}>
                  {t("dsh.pluginsTitle", {
                    source: dshQuery.data.data.plugins?.source_profile ?? "desktop",
                    target: dshQuery.data.data.plugins?.target_profile ?? targetProfile,
                  })}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("dsh.syncSelectedA11y")}
                  disabled={
                    !canSyncPlugins ||
                    !dshQuery.data.data.plugins ||
                    selectedPluginIds.length === 0 ||
                    dshBusy !== null
                  }
                  style={[
                    styles.button,
                    styles.buttonPrimary,
                    !canSyncPlugins ||
                    !dshQuery.data.data.plugins ||
                    selectedPluginIds.length === 0 ||
                    dshBusy !== null
                      ? styles.buttonDisabled
                      : null,
                  ]}
                  onPress={() => {
                    void handleSyncPlugins();
                  }}
                >
                  <Text style={[styles.buttonText, styles.buttonTextPrimary]}>
                    {dshBusy === "sync"
                      ? t("dsh.syncing")
                      : t("dsh.syncSelected", { count: selectedPluginIds.length })}
                  </Text>
                </Pressable>
              </View>

              {!canSyncPlugins ? (
                <View style={styles.noticeWarning}>
                  <Text style={styles.noticeWarningText}>{t("dsh.syncRequiresScope")}</Text>
                </View>
              ) : null}

              {!dshQuery.data.data.plugins ? (
                <View style={styles.subCard}>
                  <Text style={styles.label}>
                    {dshQuery.data.data.plugins_error ?? t("dsh.noWritableProfile")}
                  </Text>
                </View>
              ) : (
                dshQuery.data.data.plugins.plugins.map((plugin) => {
                  const allowed =
                    canSyncPlugins &&
                    (plugin.classification === "syncable" ||
                      plugin.classification === "optional");
                  const excluded = plugin.classification === "ui_only_excluded";
                  const checked = selectedPluginIds.includes(plugin.id);
                  const isSynced = plugin.classification === "synced";
                  return (
                    <Pressable
                      key={plugin.id}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked, disabled: !allowed }}
                      disabled={!allowed || dshBusy !== null}
                      style={[
                        styles.subCard,
                        checked
                          ? {
                              backgroundColor: palette.direct.soft,
                              borderColor: palette.direct.border,
                            }
                          : null,
                        !allowed ? styles.buttonDisabled : null,
                      ]}
                      onPress={() => togglePluginSelection(plugin.id)}
                    >
                      <View style={styles.row}>
                        <View style={styles.inlineRow}>
                          <Icon
                            name={
                              checked
                                ? "CheckSquare"
                                : excluded
                                  ? "Ban"
                                  : isSynced
                                    ? "Check"
                                    : "Circle"
                            }
                            size={14}
                            color={
                              excluded
                                ? palette.danger.text
                                : checked
                                  ? palette.direct.text
                                  : isSynced
                                    ? palette.success.text
                                    : theme.colors.foregroundMuted
                            }
                          />
                          <Text style={styles.value}>{plugin.id}</Text>
                          {plugin.spec ? (
                            <View style={styles.badge}>
                              <Text style={styles.badgeText}>{plugin.spec}</Text>
                            </View>
                          ) : null}
                        </View>
                        <View
                          style={[
                            styles.badge,
                            excluded
                              ? {
                                  backgroundColor: palette.danger.soft,
                                  borderColor: palette.danger.border,
                                }
                              : isSynced
                                ? {
                                    backgroundColor: palette.success.soft,
                                    borderColor: palette.success.border,
                                  }
                                : null,
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgeText,
                              excluded
                                ? { color: palette.danger.text }
                                : isSynced
                                  ? { color: palette.success.text }
                                  : null,
                            ]}
                          >
                            {translatePluginClass(t, plugin.classification)}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.label}>
                        {t("dsh.pluginMembership", {
                          desktop: plugin.in_desktop_bundles ? t("common.yes") : t("common.no"),
                          target: plugin.in_target_bundles ? t("common.yes") : t("common.no"),
                        })}
                      </Text>
                      {plugin.reason ? <Text style={styles.label}>{plugin.reason}</Text> : null}
                    </Pressable>
                  );
                })
              )}

              {syncResult ? (
                <Text style={styles.label}>
                  {t("dsh.syncResultSummary", {
                    profile: syncResult.profile,
                    added: syncResult.added.length,
                    removed: syncResult.removed.length,
                    skipped: syncResult.skipped.length,
                  })}
                </Text>
              ) : null}
            </>
          ) : null}
        </View>
      );
    }

    if (selectedApp === "dsh") {
      return (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t("dsh.title")}</Text>
          <Text style={styles.label}>{t("dsh.notAdvertised")}</Text>
        </View>
      );
    }

    return null;
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <View style={styles.headerTitleGroup}>
          <View style={styles.titleLine}>
            <Text style={styles.title}>{t("nav.hubTitle")}</Text>
            <View
              style={[
                styles.statusPill,
                connectionTone
                  ? {
                      backgroundColor: connectionTone.soft,
                      borderColor: connectionTone.border,
                    }
                  : null,
              ]}
            >
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: connectionTone
                      ? connectionTone.accent
                      : theme.colors.foregroundMuted,
                  },
                ]}
              />
              <Text
                style={[
                  styles.statusPillText,
                  connectionTone ? { color: connectionTone.text } : null,
                ]}
              >
                {statusQuery.isLoading
                  ? t("status.checking")
                  : statusQuery.isError
                    ? t("status.error")
                    : status?.connected
                      ? t("status.connectedWithHost", { host: hostLabel })
                      : t("status.disconnected")}
              </Text>
            </View>
          </View>
          <Text style={styles.subtitle}>{t("status.subtitle")}</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("status.refreshA11y")}
          style={styles.button}
          onPress={refreshAll}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="RefreshCw" size={14} color={theme.colors.foreground} />
            <Text style={styles.buttonText}>
              {statusQuery.isFetching || appSnapshotQuery.isFetching
                ? t("common.refreshing")
                : t("common.refresh")}
            </Text>
          </View>
        </Pressable>
      </View>

      {statusQuery.isError ? (
        <View style={styles.noticeDanger}>
          <Text style={styles.noticeDangerText}>{t("status.queryError")}</Text>
        </View>
      ) : status && !status.connected ? (
        <View style={styles.noticeWarning}>
          {reasonText ? <Text style={styles.noticeWarningText}>{reasonText}</Text> : null}
          <Text style={styles.label}>{t("status.disconnectedHint")}</Text>
        </View>
      ) : status?.connected ? (
        <View style={styles.metaStrip}>
          <View style={styles.metaChip}>
            <Text style={styles.metaChipLabel}>{t("status.protocolAndRev")}</Text>
            <Text style={styles.metaChipValue}>
              {status.version != null ? `v${status.version}` : t("common.none")}
              {caps?.revision != null
                ? ` · ${t("common.rev", { rev: caps.revision })}`
                : status.revision != null
                  ? ` · ${t("common.rev", { rev: status.revision })}`
                  : ""}
            </Text>
          </View>
          <View style={styles.metaChip}>
            <Text style={styles.metaChipLabel}>{t("status.baseUrl")}</Text>
            <Text style={styles.metaChipValue}>{status.baseUrl ?? t("common.none")}</Text>
          </View>
          <View style={styles.metaChip}>
            <Text style={styles.metaChipLabel}>{t("status.hostRegistration")}</Text>
            <Text style={styles.metaChipValue}>
              {(status.registeredHosts ?? 0) > 0
                ? t("status.hostRegistered")
                : t("status.hostNotRegistered")}
            </Text>
          </View>
          <View style={styles.metaChip}>
            <Text style={styles.metaChipLabel}>{t("status.scopes")}</Text>
            <Text style={styles.metaChipValue}>
              {status.scopes.length > 0 ? status.scopes.join(", ") : t("common.none")}
            </Text>
          </View>
        </View>
      ) : null}

      {status?.connected ? (
        <>
          <View style={styles.appTrack}>
            {CORE_CC_APPS.map((app) => {
              const active = selectedApp === app;
              return (
                <Pressable
                  key={app}
                  accessibilityRole="button"
                  accessibilityLabel={t("status.selectAppA11y", {
                    app: formatAppLabel(app, "full"),
                  })}
                  accessibilityState={{ selected: active }}
                  style={[styles.appTab, active ? styles.appTabActive : null]}
                  onPress={() => setSelectedApp(app)}
                >
                  <CcAppIcon
                    app={app}
                    size={15}
                    color={active ? theme.colors.foreground : theme.colors.foregroundMuted}
                  />
                  <Text style={[styles.appTabText, active ? styles.appTabTextActive : null]}>
                    {formatAppLabel(app, "short")}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderTitleWrap}>
                <View style={styles.cardIconWrap}>
                  <CcAppIcon app={selectedApp} size={18} color={theme.colors.foreground} />
                </View>
                <Text style={styles.sectionTitle}>{formatAppLabel(selectedApp, "full")}</Text>
              </View>
              {snapshot ? (
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: appTone.soft,
                      borderColor: appTone.border,
                    },
                  ]}
                >
                  <View style={[styles.statusDot, { backgroundColor: appTone.accent }]} />
                  <Text style={[styles.statusPillText, { color: appTone.text }]}>
                    {t("status.modeAndRev", {
                      mode: translateMode(t, snapshot.mode.mode),
                      rev: snapshot.mode.revision,
                    })}
                  </Text>
                </View>
              ) : null}
            </View>

            {appSnapshotQuery.isLoading ? (
              <Text style={styles.label}>{t("status.loadingProviders")}</Text>
            ) : appSnapshotQuery.isError ? (
              <View style={styles.noticeDanger}>
                <Text style={styles.noticeDangerText}>{t("status.snapshotError")}</Text>
              </View>
            ) : appSnapshotQuery.data && !appSnapshotQuery.data.ok ? (
              <View style={styles.noticeDanger}>
                <Text style={styles.noticeDangerText}>
                  {appSnapshotQuery.data.error.code}: {appSnapshotQuery.data.error.message}
                </Text>
              </View>
            ) : snapshot ? (
              <ProviderModePanel
                key={selectedApp}
                app={selectedApp}
                snapshot={snapshot}
                theme={theme}
                layout={layout}
              />
            ) : null}
          </View>

          {selectedApp === "dsh" ? (
            <>
              {renderDshCard()}
              {renderProxyCard()}
            </>
          ) : (
            <>
              {renderProxyCard()}
              {renderDshCard()}
            </>
          )}
        </>
      ) : null}
    </ScrollView>
  );
}
