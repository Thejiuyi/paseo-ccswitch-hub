import {
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
  useAgent,
  useRpc,
  useSettings,
  useSubscription,
} from "@getpaseo/plugin/client";
import { ComposerPill, Icon, Loading, ScrollView } from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";
import {
  type CcSwitchApp,
  bridgeAppSnapshotRpc,
  bridgeCapabilitiesRpc,
  bridgeDshSnapshotRpc,
  bridgeEventsSub,
  formatAppLabel,
  mapPaseoProviderToCcApp,
} from "../shared/bridge";
import { bridgeSettings } from "../shared/settings";
import { CcAppIcon } from "./app-icon";
import { getCcSwitchPalette, getModeTone } from "./cc-theme";
import { translateMode, useHubTranslation } from "./i18n";
import { ProviderModePanel } from "./provider-panel";

const EMPTY_INPUT = {};

function shortProviderLabel(label?: string | null): string | null {
  if (!label) return null;
  const trimmed = label.trim();
  if (!trimmed) return null;
  return trimmed.length > 14 ? `${trimmed.slice(0, 12)}..` : trimmed;
}

function BridgePopover({
  theme,
  layout,
  agentId,
  close,
  openScreen,
}: PluginComposerPillPopoverProps) {
  const { t } = useHubTranslation();
  const palette = useMemo(() => getCcSwitchPalette(theme), [theme]);
  const queryClient = useQueryClient();
  const provider = useAgent(agentId, (agent) => agent.provider);
  const app = mapPaseoProviderToCcApp(provider);

  const fetchCapabilities = useRpc(bridgeCapabilitiesRpc);
  const fetchSnapshot = useRpc(bridgeAppSnapshotRpc);
  const fetchDshSnapshot = useRpc(bridgeDshSnapshotRpc);

  const capsQuery = useQuery({
    queryKey: ["ccswitch-bridge-capabilities"],
    queryFn: () => fetchCapabilities({}),
    retry: false,
  });

  const snapshotQuery = useQuery({
    queryKey: ["ccswitch-app-snapshot", app ?? ""],
    queryFn: () => fetchSnapshot({ app: app ?? "agy" }),
    enabled: Boolean(app),
    retry: false,
  });

  const dshEnabled =
    app === "dsh" && capsQuery.data?.ok === true && capsQuery.data.data.dsh_endpoints === true;

  const dshQuery = useQuery({
    queryKey: ["ccswitch-dsh-snapshot", "acp"],
    queryFn: () => fetchDshSnapshot({ target_profile: "acp" }),
    enabled: dshEnabled,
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
    if (app && (!event.app || event.app === app)) {
      void queryClient.invalidateQueries({ queryKey: ["ccswitch-app-snapshot", app] });
    }
    if (event.event.startsWith("dsh.")) {
      void queryClient.invalidateQueries({ queryKey: ["ccswitch-dsh-snapshot"] });
    }
  });

  const snapshotRes = snapshotQuery.data;
  const activeMode = snapshotRes?.ok === true ? snapshotRes.data.mode.mode : null;
  const activeTone = useMemo(() => getModeTone(palette, activeMode), [palette, activeMode]);

  const pad = layout.compact ? 12 : 14;
  const styles = useMemo(() => {
    const sm = theme.fontSize?.sm ?? 13;
    const base = theme.fontSize?.base ?? 14;
    return {
      root: {
        flex: 1,
        minHeight: 0,
        backgroundColor: theme.colors.surface0,
      },
      header: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "space-between" as const,
        paddingHorizontal: pad,
        paddingTop: pad,
        paddingBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
        gap: 8,
      },
      headerMain: {
        flex: 1,
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 9,
      },
      iconWrap: {
        width: 30,
        height: 30,
        borderRadius: 8,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        backgroundColor: theme.colors.surface1,
        borderWidth: 1,
        borderColor: theme.colors.border,
      },
      headerTextWrap: {
        flex: 1,
        gap: 3,
      },
      title: {
        color: theme.colors.foreground,
        fontSize: base,
        fontWeight: "600" as const,
      },
      subtitleRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        flexWrap: "wrap" as const,
        gap: 6,
      },
      subtitle: {
        color: theme.colors.foregroundMuted,
        fontSize: sm - 1,
      },
      modePill: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 5,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: activeTone.border,
        backgroundColor: activeTone.soft,
      },
      modeDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: activeTone.accent,
      },
      modePillText: {
        fontSize: sm - 2,
        fontWeight: "600" as const,
        color: activeTone.text,
      },
      headerActions: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 6,
      },
      iconButton: {
        padding: 6,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      },
      body: {
        flex: 1,
      },
      bodyContent: {
        padding: pad,
        gap: 10,
      },
      card: {
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
        padding: 12,
        gap: 6,
      },
      cardTitle: {
        color: theme.colors.foreground,
        fontSize: sm,
        fontWeight: "600" as const,
      },
      muted: {
        color: theme.colors.foregroundMuted,
        fontSize: sm - 1,
      },
      footer: {
        flexDirection: "row" as const,
        justifyContent: "space-between" as const,
        alignItems: "center" as const,
        paddingHorizontal: pad,
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
        backgroundColor: theme.colors.surface0,
        gap: 8,
      },
      footerButton: {
        flex: 1,
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        gap: 6,
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: activeTone.border,
        backgroundColor: activeTone.soft,
      },
      footerButtonText: {
        color: activeTone.text,
        fontSize: sm,
        fontWeight: "600" as const,
      },
    };
  }, [theme, pad, activeTone]);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.headerMain}>
          {app ? (
            <View style={styles.iconWrap}>
              <CcAppIcon app={app} size={18} color={theme.colors.foreground} />
            </View>
          ) : null}
          <View style={styles.headerTextWrap}>
            <Text style={styles.title} numberOfLines={1}>
              {app ? formatAppLabel(app, "full") : t("nav.hubTitle")}
            </Text>
            <View style={styles.subtitleRow}>
              {snapshotRes?.ok === true ? (
                <>
                  <View style={styles.modePill}>
                    <View style={styles.modeDot} />
                    <Text style={styles.modePillText}>
                      {translateMode(t, snapshotRes.data.mode.mode)}
                    </Text>
                  </View>
                  <Text style={styles.subtitle}>
                    {t("common.rev", { rev: snapshotRes.data.mode.revision })}
                  </Text>
                </>
              ) : (
                <Text style={styles.subtitle}>{t("popover.defaultSubtitle")}</Text>
              )}
            </View>
          </View>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("popover.refreshA11y")}
            style={styles.iconButton}
            onPress={() => {
              void snapshotQuery.refetch();
              void capsQuery.refetch();
              if (dshEnabled) {
                void dshQuery.refetch();
              }
            }}
          >
            <Icon name="RefreshCw" size={14} color={theme.colors.foreground} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("popover.closeA11y")}
            style={styles.iconButton}
            onPress={close}
          >
            <Icon name="X" size={14} color={theme.colors.foreground} />
          </Pressable>
        </View>
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {!app ? (
          <View style={styles.card}>
            <Text style={styles.muted}>{t("popover.unmapped")}</Text>
          </View>
        ) : snapshotQuery.isLoading ? (
          <View style={{ minHeight: 120 }}>
            <Loading />
          </View>
        ) : snapshotQuery.isError ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("popover.unavailableTitle")}</Text>
            <Text style={styles.muted}>{t("popover.unavailableDesc")}</Text>
          </View>
        ) : snapshotRes && !snapshotRes.ok ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{snapshotRes.error.code}</Text>
            <Text style={styles.muted}>{snapshotRes.error.message}</Text>
          </View>
        ) : snapshotRes?.ok ? (
          <>
            <ProviderModePanel
              key={app}
              app={app}
              snapshot={snapshotRes.data}
              theme={theme}
              layout={layout}
              compact
            />

            {dshEnabled ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{t("popover.dshTitle")}</Text>
                {dshQuery.isLoading ? (
                  <Text style={styles.muted}>{t("popover.dshLoading")}</Text>
                ) : dshQuery.data?.ok ? (
                  <>
                    <Text style={styles.muted}>
                      {t("popover.dshProfiles", {
                        count: dshQuery.data.data.profiles.profiles.length,
                        active:
                          dshQuery.data.data.profiles.profiles
                            .filter((p) => p.active)
                            .map((p) => p.name)
                            .join(", ") || t("popover.dshNoneActive"),
                      })}
                    </Text>
                    <Text style={styles.muted}>
                      {t("popover.dshPlugins", {
                        syncable: dshQuery.data.data.plugins
                          ? dshQuery.data.data.plugins.plugins.filter(
                              (p) =>
                                p.classification === "syncable" ||
                                p.classification === "optional",
                            ).length
                          : 0,
                        excluded: dshQuery.data.data.plugins
                          ? dshQuery.data.data.plugins.plugins.filter(
                              (p) => p.classification === "ui_only_excluded",
                            ).length
                          : 0,
                      })}
                    </Text>
                    {dshQuery.data.data.plugins_error ? (
                      <Text style={styles.muted}>{dshQuery.data.data.plugins_error}</Text>
                    ) : null}
                  </>
                ) : (
                  <Text style={styles.muted}>
                    {dshQuery.data && !dshQuery.data.ok
                      ? dshQuery.data.error.message
                      : t("popover.dshUnavailable")}
                  </Text>
                )}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("popover.openFullHubA11y")}
          style={styles.footerButton}
          onPress={() => {
            openScreen({
              screenId: "status",
              ...(app ? { params: { app } } : {}),
            });
            close();
          }}
        >
          <Icon name="ExternalLink" size={14} color={activeTone.text} />
          <Text style={styles.footerButtonText}>{t("popover.openFullHub")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function MappedComposerPill({
  app,
  openPopover,
}: {
  app: CcSwitchApp;
  openPopover: PluginComposerPillItemProps["openPopover"];
}) {
  const { t } = useHubTranslation();
  const queryClient = useQueryClient();
  const fetchSnapshot = useRpc(bridgeAppSnapshotRpc);

  const snapshotQuery = useQuery({
    queryKey: ["ccswitch-app-snapshot", app],
    queryFn: () => fetchSnapshot({ app }),
    staleTime: 15_000,
    retry: false,
  });

  useSubscription(bridgeEventsSub, EMPTY_INPUT, (event) => {
    if (!event.app || event.app === app || event.event === "resync") {
      void queryClient.invalidateQueries({ queryKey: ["ccswitch-app-snapshot", app] });
    }
  });

  let label = formatAppLabel(app, "short");
  if (snapshotQuery.data?.ok) {
    const { mode, providers } = snapshotQuery.data.data;
    const activeProvider =
      mode.mode === "route" || mode.mode === "stack"
        ? providers.providers.find((p) => p.state.is_route_target)
        : providers.providers.find((p) => p.state.is_direct_current);
    const shortName = shortProviderLabel(activeProvider?.label);
    label = shortName
      ? `${formatAppLabel(app, "short")} · ${shortName}`
      : `${formatAppLabel(app, "short")} · ${translateMode(t, mode.mode)}`;
  } else if (snapshotQuery.data && !snapshotQuery.data.ok) {
    label = t("popover.pillOffline", { app: formatAppLabel(app, "short") });
  }

  return (
    <ComposerPill
      icon="ArrowLeftRight"
      label={label}
      title={t("popover.pillTitle", { app: formatAppLabel(app, "full") })}
      onPress={() => openPopover(BridgePopover)}
    />
  );
}

export function BridgeComposerPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const settings = useSettings(bridgeSettings);
  const provider = useAgent(agentId, (agent) => agent.provider);
  const app = mapPaseoProviderToCcApp(provider);

  if (settings.status !== "ready" || settings.values.showComposerPill === false || !app) {
    return null;
  }

  return <MappedComposerPill app={app} openPopover={openPopover} />;
}
