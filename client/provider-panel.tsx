import { type PluginHostProps, useRpc } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  type AppSnapshot,
  type BridgeErrorInfo,
  type ProviderItem,
  bridgeQuotaRpc,
  bridgeSetModeRpc,
  bridgeSetRouteRpc,
  bridgeSetStackMemberRpc,
  bridgeSwitchProviderRpc,
} from "../shared/bridge";
import {
  type CodeBuddyRegion,
  type RewardEdition,
  type RewardStatus,
  bridgeCodebuddyRewardClaimRpc,
  bridgeCodebuddyRewardStatusRpc,
  resolveCodeBuddyRegion,
  rewardEditionForDomain,
} from "../shared/codebuddy-rewards";
import { getCcSwitchPalette, getModeTone } from "./cc-theme";
import {
  translateBlockedReason,
  translateMode,
  translateProviderKind,
  translateStackNotice,
  translateUnpublishedReason,
  useHubTranslation,
} from "./i18n";

export interface ProviderModePanelProps {
  app: string;
  snapshot: AppSnapshot;
  theme: PluginHostProps["theme"];
  layout: PluginHostProps["layout"];
  compact?: boolean;
  onRefresh?: () => void;
}

const MODE_OPTIONS: readonly ("direct" | "route" | "stack")[] = ["direct", "route", "stack"];

const MODE_ICONS: Record<"direct" | "route" | "stack", string> = {
  direct: "Plug",
  route: "Route",
  stack: "Layers",
};

export function ProviderModePanel({
  app,
  snapshot,
  theme,
  layout,
  compact = false,
  onRefresh,
}: ProviderModePanelProps) {
  const { t } = useHubTranslation();
  const palette = useMemo(() => getCcSwitchPalette(theme), [theme]);
  const queryClient = useQueryClient();
  const callSetMode = useRpc(bridgeSetModeRpc);
  const callSwitch = useRpc(bridgeSwitchProviderRpc);
  const callSetRoute = useRpc(bridgeSetRouteRpc);
  const callSetStackMember = useRpc(bridgeSetStackMemberRpc);
  const callQuota = useRpc(bridgeQuotaRpc);
  const callRewardStatus = useRpc(bridgeCodebuddyRewardStatusRpc);
  const callRewardClaim = useRpc(bridgeCodebuddyRewardClaimRpc);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<BridgeErrorInfo | null>(null);
  const [busySwitchProviderId, setBusySwitchProviderId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [quotaNote, setQuotaNote] = useState<string | null>(null);
  const [quotaById, setQuotaById] = useState<Record<string, string>>({});
  const [rewardsById, setRewardsById] = useState<
    Record<string, { loading: boolean; claiming: boolean; status?: RewardStatus; error?: string }>
  >({});
  const [claimingAll, setClaimingAll] = useState(false);
  const [pendingModeTarget, setPendingModeTarget] = useState<"route" | "stack" | null>(null);
  const [selectedRouteCandidateId, setSelectedRouteCandidateId] = useState<string | null>(null);
  const [showModeHelp, setShowModeHelp] = useState(false);

  const isCompact = compact || layout.compact;
  const { mode, providers, stack } = snapshot;
  const isCodeBuddy = app === "codebuddy";
  const hasHybridOfficialSwitch =
    mode.additive &&
    providers.providers.some((p) => p.kind === "official_account" || p.capabilities.can_direct);
  const modeTone = useMemo(() => getModeTone(palette, mode.mode), [palette, mode.mode]);

  const codebuddyRewardTargets = useMemo(() => {
    if (!isCodeBuddy) return [];
    const list: Array<{ id: string; label: string; accountKey: string; edition: RewardEdition }> =
      [];
    for (const item of providers.providers) {
      if (item.kind !== "official_account" || !item.account_key) continue;
      const edition = rewardEditionForDomain(item.account_domain);
      if (!edition) continue;
      list.push({ id: item.id, label: item.label, accountKey: item.account_key, edition });
    }
    return list;
  }, [isCodeBuddy, providers.providers]);

  const rewardTargetsSignature = useMemo(
    () => codebuddyRewardTargets.map((t) => `${t.id}:${t.accountKey}:${t.edition}`).join("|"),
    [codebuddyRewardTargets],
  );

  useEffect(() => {
    if (!isCodeBuddy || codebuddyRewardTargets.length === 0) return;
    let cancelled = false;
    setRewardsById((prev) => {
      const next = { ...prev };
      for (const target of codebuddyRewardTargets) {
        if (!next[target.id]) {
          next[target.id] = { loading: true, claiming: false };
        }
      }
      return next;
    });
    for (const target of codebuddyRewardTargets) {
      void (async () => {
        try {
          const res = await callRewardStatus({
            edition: target.edition,
            accountKey: target.accountKey,
          });
          if (cancelled) return;
          if (res.ok && res.status) {
            setRewardsById((prev) => ({
              ...prev,
              [target.id]: { loading: false, claiming: false, status: res.status },
            }));
          } else {
            setRewardsById((prev) => ({
              ...prev,
              [target.id]: {
                loading: false,
                claiming: false,
                error: res.error ?? t("codebuddy.rewardFailedNotice", { label: target.label }),
              },
            }));
          }
        } catch {
          if (cancelled) return;
          setRewardsById((prev) => ({
            ...prev,
            [target.id]: {
              loading: false,
              claiming: false,
              error: t("codebuddy.rewardFailedNotice", { label: target.label }),
            },
          }));
        }
      })();
    }
    return () => {
      cancelled = true;
    };
  }, [isCodeBuddy, rewardTargetsSignature]);

  const claimableRewardTargets = useMemo(
    () =>
      codebuddyRewardTargets.filter((target) => {
        const st = rewardsById[target.id]?.status;
        return Boolean(st && st.active && !st.todayCheckedIn);
      }),
    [codebuddyRewardTargets, rewardsById],
  );

  const routableProviders = useMemo(
    () => providers.providers.filter((p) => p.capabilities.can_route),
    [providers.providers],
  );
  const stackNoticeText = translateStackNotice(t, stack?.notice);
  const hasStaleClients = Boolean(stack?.has_stale_clients ?? stack?.stale_clients);

  const stackMemberMap = useMemo(() => {
    const map = new Map<
      string,
      { route: boolean; unpublished: string | null; modelCount: number }
    >();
    for (const member of stack?.members ?? []) {
      map.set(member.provider_id, {
        route: member.route,
        unpublished: member.unpublished ?? null,
        modelCount: member.model_ids.length,
      });
    }
    return map;
  }, [stack]);

  const groupedSections = useMemo(() => {
    const list = providers.providers;
    if (hasHybridOfficialSwitch) {
      const official: ProviderItem[] = [];
      const custom: ProviderItem[] = [];
      for (const item of list) {
        if (item.kind === "official_account" || item.kind === "official_native") {
          official.push(item);
        } else {
          custom.push(item);
        }
      }
      const sections: Array<{ key: string; title: string; items: ProviderItem[] }> = [];
      if (official.length > 0) {
        sections.push({
          key: "official",
          title: t("provider.sectionOfficialAccounts", { count: official.length }),
          items: official,
        });
      }
      if (custom.length > 0) {
        sections.push({
          key: "custom",
          title: t("provider.sectionCoexistingModels", { count: custom.length }),
          items: custom,
        });
      }
      return sections;
    }
    if (mode.mode !== "stack") {
      return [
        {
          key: "all",
          title: t("provider.sectionAll", { count: list.length }),
          items: list,
        },
      ];
    }
    const defaults: ProviderItem[] = [];
    const inStackList: ProviderItem[] = [];
    const available: ProviderItem[] = [];
    for (const item of list) {
      const member = item.state.in_stack || stackMemberMap.has(item.id);
      if (item.state.is_route_target) {
        defaults.push(item);
      } else if (member) {
        inStackList.push(item);
      } else {
        available.push(item);
      }
    }
    const sections: Array<{ key: string; title: string; items: ProviderItem[] }> = [];
    if (defaults.length > 0) {
      sections.push({
        key: "default",
        title: t("provider.sectionDefault"),
        items: defaults,
      });
    }
    if (inStackList.length > 0) {
      sections.push({
        key: "inStack",
        title: t("provider.sectionInStack", { count: inStackList.length }),
        items: inStackList,
      });
    }
    if (available.length > 0) {
      sections.push({
        key: "available",
        title: t("provider.sectionAvailable", { count: available.length }),
        items: available,
      });
    }
    return sections;
  }, [providers.providers, mode.mode, hasHybridOfficialSwitch, stackMemberMap, t]);

  const styles = useMemo(() => {
    const sm = theme.fontSize?.sm ?? 13;
    const base = theme.fontSize?.base ?? 14;
    return {
      container: {
        gap: isCompact ? 10 : 12,
      },
      metaBar: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        justifyContent: "space-between" as const,
        alignItems: "center" as const,
        gap: 8,
      },
      modeBarLeft: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        alignItems: "center" as const,
        gap: 6,
      },
      modeTrack: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        padding: 3,
        gap: 3,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      modeTab: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 5,
        paddingHorizontal: isCompact ? 9 : 12,
        paddingVertical: isCompact ? 5 : 6,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: "transparent",
      },
      modeTabActive: {
        backgroundColor: theme.colors.surface0,
      },
      modeTabDisabled: {
        opacity: 0.4,
      },
      modeDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
      },
      modeTabText: {
        fontSize: sm,
        fontWeight: "500" as const,
        color: theme.colors.foregroundMuted,
      },
      helpToggle: {
        width: 28,
        height: 28,
        borderRadius: 8,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      helpToggleActive: {
        borderColor: modeTone.border,
        backgroundColor: modeTone.soft,
      },
      helpPanel: {
        borderRadius: 9,
        padding: 10,
        borderWidth: 1,
        borderColor: modeTone.border,
        backgroundColor: modeTone.soft,
        gap: 4,
      },
      helpTitle: {
        fontSize: sm,
        fontWeight: "600" as const,
        color: modeTone.text,
      },
      helpItem: {
        fontSize: sm - 1,
        color: theme.colors.foreground,
      },
      additiveBadge: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: palette.direct.border,
        backgroundColor: palette.direct.soft,
      },
      additiveText: {
        fontSize: sm,
        fontWeight: "600" as const,
        color: palette.direct.text,
      },
      bannerDanger: {
        borderRadius: 9,
        padding: 10,
        borderWidth: 1,
        borderColor: palette.danger.border,
        backgroundColor: palette.danger.soft,
        gap: 6,
      },
      bannerWarning: {
        borderRadius: 9,
        padding: 10,
        borderWidth: 1,
        borderColor: palette.warning.border,
        backgroundColor: palette.warning.soft,
        gap: 6,
      },
      bannerTitleDanger: {
        fontSize: sm,
        fontWeight: "600" as const,
        color: palette.danger.text,
      },
      bannerTitleWarning: {
        fontSize: sm,
        fontWeight: "600" as const,
        color: palette.warning.text,
      },
      bannerText: {
        fontSize: sm - 1,
        color: theme.colors.foreground,
      },
      noticeBox: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 6,
        borderRadius: 9,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: palette.success.border,
        backgroundColor: palette.success.soft,
      },
      noticeText: {
        flex: 1,
        fontSize: sm - 1,
        fontWeight: "500" as const,
        color: palette.success.text,
      },
      quotaBanner: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 6,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      hintText: {
        fontSize: sm - 1,
        color: theme.colors.foregroundMuted,
      },
      sectionGroup: {
        gap: 8,
      },
      sectionHeader: {
        fontSize: sm - 1,
        fontWeight: "600" as const,
        color: theme.colors.foregroundMuted,
        paddingHorizontal: 2,
      },
      cardList: {
        gap: 8,
      },
      providerCard: {
        borderRadius: 11,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface0,
        padding: isCompact ? 10 : 12,
        gap: 8,
      },
      providerCardBlocked: {
        opacity: 0.72,
      },
      providerHeader: {
        flexDirection: "row" as const,
        justifyContent: "space-between" as const,
        alignItems: "flex-start" as const,
        gap: 8,
      },
      providerIdentity: {
        flex: 1,
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 9,
      },
      providerIconBox: {
        width: 30,
        height: 30,
        borderRadius: 8,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      providerTitleWrap: {
        flex: 1,
        gap: 2,
      },
      providerLabel: {
        fontSize: base,
        fontWeight: "600" as const,
        color: theme.colors.foreground,
      },
      metaText: {
        fontSize: sm - 1,
        color: theme.colors.foregroundMuted,
      },
      badgeRow: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        gap: 6,
      },
      kindBadge: {
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
        backgroundColor: theme.colors.surface2,
        borderWidth: 1,
        borderColor: theme.colors.border,
      },
      kindBadgeText: {
        fontSize: sm - 2,
        fontWeight: "500" as const,
        color: theme.colors.foregroundMuted,
      },
      statusPill: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 5,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderWidth: 1,
      },
      statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
      },
      statusPillText: {
        fontSize: sm - 2,
        fontWeight: "600" as const,
      },
      blockedText: {
        fontSize: sm - 1,
        color: palette.warning.text,
      },
      actionRow: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        gap: 8,
        alignItems: "center" as const,
      },
      actionButton: {
        paddingHorizontal: 11,
        paddingVertical: 6,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      },
      actionButtonPrimary: {
        borderColor: modeTone.solid,
        backgroundColor: modeTone.solid,
      },
      actionButtonDanger: {
        borderColor: palette.warning.border,
        backgroundColor: palette.warning.soft,
      },
      actionButtonDisabled: {
        opacity: 0.45,
      },
      actionText: {
        fontSize: sm - 1,
        fontWeight: "500" as const,
        color: theme.colors.foreground,
      },
      actionTextPrimary: {
        color: modeTone.onSolid,
        fontWeight: "600" as const,
      },
      actionTextWarning: {
        color: palette.warning.text,
        fontWeight: "600" as const,
      },
      emptyText: {
        fontSize: sm,
        color: theme.colors.foregroundMuted,
      },
      rewardStrip: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        alignItems: "center" as const,
        justifyContent: "space-between" as const,
        gap: 8,
        borderRadius: 8,
        paddingHorizontal: 9,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      },
      rewardInfoRow: {
        flexDirection: "row" as const,
        flexWrap: "wrap" as const,
        alignItems: "center" as const,
        gap: 6,
        flex: 1,
      },
      rewardActionsRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 6,
      },
      miniIconBtn: {
        padding: 5,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface0,
      },
    };
  }, [theme, palette, modeTone, isCompact]);

  async function invalidateAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["ccswitch-app-snapshot", app] }),
      queryClient.invalidateQueries({ queryKey: ["ccswitch-bridge-status"] }),
    ]);
    onRefresh?.();
  }

  async function handleSetMode(
    targetMode: "direct" | "route" | "stack",
    explicitRouteProviderId?: string,
  ) {
    if (mode.mode === targetMode || busyKey) return;

    const routeProviderId = explicitRouteProviderId;
    if (
      (targetMode === "route" || targetMode === "stack") &&
      !routeProviderId &&
      !mode.route_provider_id
    ) {
      const currentDirect = providers.providers.find((p) => p.id === mode.direct_provider_id);
      if (!currentDirect?.capabilities.can_route) {
        if (routableProviders.length === 0) {
          setBannerError({
            code: "NO_ROUTABLE_PROVIDER",
            message: t("mode.noRoutableError"),
            retryable: false,
          });
          return;
        }
        setPendingModeTarget(targetMode);
        setSelectedRouteCandidateId(routableProviders[0].id);
        setBannerError(null);
        return;
      }
    }

    setPendingModeTarget(null);
    setBusyKey(`mode:${targetMode}`);
    setBannerError(null);
    setBusySwitchProviderId(null);
    setNotice(null);
    try {
      const res = await callSetMode({
        app,
        mode: targetMode,
        ...(routeProviderId ? { route_provider_id: routeProviderId } : {}),
      });
      if (!res.ok) {
        setBannerError(res.error);
        return;
      }
      setNotice(t("mode.changedNotice", { mode: translateMode(t, res.data.mode) }));
      await invalidateAll();
    } catch {
      setBannerError({
        code: "RPC_ERROR",
        message: t("mode.changeError"),
        retryable: true,
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSwitch(provider: ProviderItem, force: boolean) {
    if (busyKey) return;
    setBusyKey(`switch:${provider.id}`);
    setBannerError(null);
    setNotice(null);
    try {
      const res = await callSwitch({ app, provider_id: provider.id, force });
      if (!res.ok) {
        setBannerError(res.error);
        setBusySwitchProviderId(res.error.code === "HOST_BUSY" ? provider.id : null);
        return;
      }
      setBusySwitchProviderId(null);
      setNotice(t("provider.switchedNotice", { label: provider.label }));
      await invalidateAll();
    } catch {
      setBannerError({
        code: "RPC_ERROR",
        message: t("provider.switchError"),
        retryable: true,
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleSetRoute(provider: ProviderItem) {
    if (busyKey) return;
    setBusyKey(`route:${provider.id}`);
    setBannerError(null);
    setBusySwitchProviderId(null);
    setNotice(null);
    try {
      const res = await callSetRoute({ app, provider_id: provider.id });
      if (!res.ok) {
        setBannerError(res.error);
        return;
      }
      setNotice(
        res.data.client_config_changed
          ? t("provider.routeUpdatedConfigNotice", { label: provider.label })
          : t("provider.routeHotSwitchedNotice", { label: provider.label }),
      );
      await invalidateAll();
    } catch {
      setBannerError({
        code: "RPC_ERROR",
        message: t("provider.routeError"),
        retryable: true,
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleToggleStack(provider: ProviderItem, enabled: boolean) {
    if (busyKey) return;
    setBusyKey(`stack:${provider.id}`);
    setBannerError(null);
    setBusySwitchProviderId(null);
    setNotice(null);
    try {
      const res = await callSetStackMember({ app, provider_id: provider.id, enabled });
      if (!res.ok) {
        setBannerError(res.error);
        return;
      }
      const mappedNotice = translateStackNotice(t, res.data.notice);
      setNotice(
        mappedNotice ??
          (enabled
            ? t("provider.stackAddedNotice", { label: provider.label })
            : t("provider.stackRemovedNotice", { label: provider.label })),
      );
      await invalidateAll();
    } catch {
      setBannerError({
        code: "RPC_ERROR",
        message: t("provider.stackError"),
        retryable: true,
      });
    } finally {
      setBusyKey(null);
    }
  }

  function formatRegionLabel(region: CodeBuddyRegion): string {
    switch (region) {
      case "cn":
        return t("codebuddy.region_cn");
      case "intl":
        return t("codebuddy.region_intl");
      case "ioa":
        return t("codebuddy.region_ioa");
      case "enterprise":
        return t("codebuddy.region_enterprise");
      default:
        return t("codebuddy.region_unknown");
    }
  }

  function formatCredits(value: number): string {
    return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  async function refreshSingleReward(target: {
    id: string;
    label: string;
    accountKey: string;
    edition: RewardEdition;
  }) {
    setRewardsById((prev) => ({
      ...prev,
      [target.id]: { ...prev[target.id], loading: true, claiming: false, error: undefined },
    }));
    try {
      const res = await callRewardStatus({
        edition: target.edition,
        accountKey: target.accountKey,
      });
      if (res.ok && res.status) {
        setRewardsById((prev) => ({
          ...prev,
          [target.id]: { loading: false, claiming: false, status: res.status },
        }));
      } else {
        setRewardsById((prev) => ({
          ...prev,
          [target.id]: {
            loading: false,
            claiming: false,
            error: res.error ?? t("codebuddy.rewardFailedNotice", { label: target.label }),
          },
        }));
      }
    } catch {
      setRewardsById((prev) => ({
        ...prev,
        [target.id]: {
          loading: false,
          claiming: false,
          error: t("codebuddy.rewardFailedNotice", { label: target.label }),
        },
      }));
    }
  }

  async function claimSingleReward(
    target: { id: string; label: string; accountKey: string; edition: RewardEdition },
    options?: { silent?: boolean },
  ): Promise<"claimed" | "already" | "failed"> {
    setRewardsById((prev) => ({
      ...prev,
      [target.id]: { ...prev[target.id], loading: false, claiming: true, error: undefined },
    }));
    try {
      const res = await callRewardClaim({
        edition: target.edition,
        accountKey: target.accountKey,
      });
      if (!res.ok) {
        setRewardsById((prev) => ({
          ...prev,
          [target.id]: {
            ...prev[target.id],
            loading: false,
            claiming: false,
            error: res.error ?? t("codebuddy.rewardFailedNotice", { label: target.label }),
          },
        }));
        if (!options?.silent) {
          setNotice(res.error ?? t("codebuddy.rewardFailedNotice", { label: target.label }));
        }
        return "failed";
      }
      if (res.alreadyCheckedIn) {
        if (!options?.silent) {
          setNotice(t("codebuddy.rewardAlreadyNotice", { label: target.label }));
        }
        await refreshSingleReward(target);
        return "already";
      }
      const credit = typeof res.credit === "number" ? res.credit : 0;
      if (!options?.silent) {
        setNotice(
          t("codebuddy.rewardClaimedNotice", {
            label: target.label,
            amount: formatCredits(credit),
          }),
        );
      }
      await refreshSingleReward(target);
      return "claimed";
    } catch {
      setRewardsById((prev) => ({
        ...prev,
        [target.id]: {
          ...prev[target.id],
          loading: false,
          claiming: false,
          error: t("codebuddy.rewardFailedNotice", { label: target.label }),
        },
      }));
      if (!options?.silent) {
        setNotice(t("codebuddy.rewardFailedNotice", { label: target.label }));
      }
      return "failed";
    }
  }

  async function handleClaimAllRewards() {
    if (claimingAll || busyKey !== null) return;
    if (claimableRewardTargets.length === 0) {
      setNotice(t("codebuddy.claimAllNone"));
      return;
    }
    setClaimingAll(true);
    setBannerError(null);
    setNotice(null);
    let claimed = 0;
    let already = 0;
    let failed = 0;
    try {
      for (const target of claimableRewardTargets) {
        const outcome = await claimSingleReward(target, { silent: true });
        if (outcome === "claimed") claimed += 1;
        else if (outcome === "already") already += 1;
        else failed += 1;
      }
      setNotice(t("codebuddy.claimAllSummary", { claimed, already, failed }));
    } finally {
      setClaimingAll(false);
    }
  }

  async function handleCheckQuota(providerId?: string) {
    if (busyKey) return;
    setBusyKey(`quota:${providerId ?? "current"}`);
    if (!providerId) {
      setQuotaNote(null);
    }
    try {
      const res = await callQuota({
        app,
        ...(providerId ? { provider_id: providerId } : {}),
        ...(isCodeBuddy ? { force: true, lang: "zh" } : {}),
      });
      if (!res.ok) {
        if (providerId) {
          setQuotaById((prev) => ({ ...prev, [providerId]: res.error.message }));
        } else {
          setQuotaNote(res.error.message);
        }
        return;
      }
      const summary =
        res.data.available && res.data.quota_summary
          ? res.data.quota_summary
          : (res.data.message ?? t("provider.quotaUnavailable"));
      if (providerId) {
        setQuotaById((prev) => ({ ...prev, [providerId]: summary }));
      } else {
        setQuotaNote(summary);
      }
    } catch {
      const msg = t("provider.quotaError");
      if (providerId) {
        setQuotaById((prev) => ({ ...prev, [providerId]: msg }));
      } else {
        setQuotaNote(msg);
      }
    } finally {
      setBusyKey(null);
    }
  }

  function renderProviderCard(provider: ProviderItem) {
    const blockedText = translateBlockedReason(t, provider.capabilities.blocked_reason);
    const isBlocked = Boolean(provider.capabilities.blocked_reason);
    const stackInfo = stackMemberMap.get(provider.id);
    const inStack = provider.state.in_stack || stackInfo != null;
    const kindLabel = translateProviderKind(t, provider.kind);
    const isOfficial =
      provider.kind === "official_account" || provider.kind === "official_native";

    const isDirectActive =
      (mode.mode === "direct" || mode.additive) && provider.state.is_direct_current;
    const isRouteDefault =
      (mode.mode === "route" || mode.mode === "stack") && provider.state.is_route_target;
    const isSecondaryStackMember =
      mode.mode === "stack" && inStack && !provider.state.is_route_target;

    const cardTone = isDirectActive
      ? palette.direct
      : isRouteDefault
        ? mode.mode === "stack"
          ? palette.stack
          : palette.route
        : isSecondaryStackMember
          ? palette.stack
          : null;

    const canDirectSwitch =
      (mode.mode === "direct" || mode.additive) &&
      provider.capabilities.can_direct &&
      !provider.state.is_direct_current &&
      provider.capabilities.blocked_reason !== "REQUIRES_ROUTING";
    const showActionRow = !mode.additive || (hasHybridOfficialSwitch && isOfficial);
    const cbRegion =
      isCodeBuddy && isOfficial ? resolveCodeBuddyRegion(provider.account_domain) : null;
    const cbEdition =
      isCodeBuddy && isOfficial && provider.account_key
        ? rewardEditionForDomain(provider.account_domain)
        : null;
    const cbReward = isCodeBuddy && isOfficial ? rewardsById[provider.id] : undefined;
    const cbCardQuota = isCodeBuddy && isOfficial ? quotaById[provider.id] : undefined;
    const canSetRoute =
      (mode.mode === "route" || mode.mode === "stack") &&
      provider.capabilities.can_route &&
      !provider.state.is_route_target;
    const isDefaultStackMember = inStack && provider.state.is_route_target;
    const canToggleStack =
      mode.mode === "stack" && provider.capabilities.can_stack && !isDefaultStackMember;
    const unpublishedText = translateUnpublishedReason(
      t,
      provider.state.unpublished_reason ?? stackInfo?.unpublished,
    );
    const showInlineForce =
      busySwitchProviderId === provider.id && bannerError?.code === "HOST_BUSY";
    const isStackPublished =
      provider.state.stack_published || Boolean(stackInfo && stackInfo.modelCount > 0);

    return (
      <View
        key={provider.id}
        style={[
          styles.providerCard,
          cardTone
            ? {
                backgroundColor: cardTone.soft,
                borderColor: cardTone.border,
                borderWidth: isDirectActive || isRouteDefault ? 1.5 : 1,
              }
            : null,
          isBlocked ? styles.providerCardBlocked : null,
        ]}
      >
        <View style={styles.providerHeader}>
          <View style={styles.providerIdentity}>
            <View
              style={[
                styles.providerIconBox,
                cardTone
                  ? {
                      backgroundColor: theme.colors.surface0,
                      borderColor: cardTone.border,
                    }
                  : null,
              ]}
            >
              <Icon
                name={isOfficial ? "UserCheck" : "Server"}
                size={15}
                color={cardTone ? cardTone.text : theme.colors.foregroundMuted}
              />
            </View>
            <View style={styles.providerTitleWrap}>
              <Text style={styles.providerLabel} numberOfLines={1}>
                {provider.label}
              </Text>
              <Text style={styles.metaText} numberOfLines={1}>
                {provider.email_masked ?? provider.account_domain ?? provider.id}
                {provider.wire_protocol ? ` · ${provider.wire_protocol}` : ""}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {cbRegion ? (
              <View style={styles.kindBadge}>
                <Text style={styles.kindBadgeText}>{formatRegionLabel(cbRegion)}</Text>
              </View>
            ) : null}
            <View style={styles.kindBadge}>
              <Text style={styles.kindBadgeText}>{kindLabel}</Text>
            </View>
          </View>
        </View>

        {provider.state.is_direct_current ||
        provider.state.is_route_target ||
        inStack ||
        unpublishedText ? (
          <View style={styles.badgeRow}>
            {provider.state.is_direct_current ? (
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: palette.direct.soft,
                    borderColor: palette.direct.border,
                  },
                ]}
              >
                <View style={[styles.statusDot, { backgroundColor: palette.direct.accent }]} />
                <Text style={[styles.statusPillText, { color: palette.direct.text }]}>
                  {t("provider.badgeDirectActive")}
                </Text>
              </View>
            ) : null}
            {provider.state.is_route_target ? (
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor:
                      mode.mode === "stack" ? palette.stack.soft : palette.route.soft,
                    borderColor:
                      mode.mode === "stack" ? palette.stack.border : palette.route.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor:
                        mode.mode === "stack" ? palette.stack.accent : palette.route.accent,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.statusPillText,
                    {
                      color: mode.mode === "stack" ? palette.stack.text : palette.route.text,
                    },
                  ]}
                >
                  {mode.mode === "stack"
                    ? t("provider.badgeStackDefault")
                    : t("provider.badgeRouteTarget")}
                </Text>
              </View>
            ) : null}
            {inStack ? (
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: palette.stack.soft,
                    borderColor: palette.stack.border,
                  },
                ]}
              >
                <View style={[styles.statusDot, { backgroundColor: palette.stack.accent }]} />
                <Text style={[styles.statusPillText, { color: palette.stack.text }]}>
                  {isStackPublished
                    ? t("provider.badgeInStackPublished")
                    : t("provider.badgeInStack")}
                </Text>
              </View>
            ) : null}
            {unpublishedText ? (
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: palette.warning.soft,
                    borderColor: palette.warning.border,
                  },
                ]}
              >
                <Text style={[styles.statusPillText, { color: palette.warning.text }]}>
                  {unpublishedText}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {blockedText ? <Text style={styles.blockedText}>{blockedText}</Text> : null}

        {cbCardQuota ? (
          <View style={styles.quotaBanner}>
            <Icon name="Gauge" size={12} color={theme.colors.foregroundMuted} />
            <Text style={styles.hintText}>
              {t("codebuddy.rewardQuotaLabel", { summary: cbCardQuota })}
            </Text>
          </View>
        ) : null}

        {showActionRow ? (
          <View style={styles.actionRow}>
            {mode.mode === "direct" || (mode.additive && isOfficial) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("provider.actionSwitchA11y", { label: provider.label })}
                disabled={!canDirectSwitch || busyKey !== null}
                style={[
                  styles.actionButton,
                  canDirectSwitch ? styles.actionButtonPrimary : null,
                  !canDirectSwitch || busyKey !== null ? styles.actionButtonDisabled : null,
                ]}
                onPress={() => {
                  void handleSwitch(provider, false);
                }}
              >
                <Text
                  style={[
                    styles.actionText,
                    canDirectSwitch ? styles.actionTextPrimary : null,
                  ]}
                >
                  {busyKey === `switch:${provider.id}`
                    ? t("common.switching")
                    : provider.state.is_direct_current
                      ? t("provider.actionActive")
                      : t("provider.actionSwitch")}
                </Text>
              </Pressable>
            ) : null}

            {isCodeBuddy && isOfficial ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("provider.quotaA11y")}
                disabled={busyKey !== null}
                style={[
                  styles.actionButton,
                  busyKey !== null ? styles.actionButtonDisabled : null,
                ]}
                onPress={() => {
                  void handleCheckQuota(provider.id);
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon name="Gauge" size={12} color={theme.colors.foreground} />
                  <Text style={styles.actionText}>
                    {busyKey === `quota:${provider.id}`
                      ? t("provider.quotaLoading")
                      : t("provider.quota")}
                  </Text>
                </View>
              </Pressable>
            ) : null}

            {showInlineForce ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("provider.actionForceA11y", { label: provider.label })}
                disabled={busyKey !== null}
                style={[styles.actionButton, styles.actionButtonDanger]}
                onPress={() => {
                  void handleSwitch(provider, true);
                }}
              >
                <Text style={[styles.actionText, styles.actionTextWarning]}>
                  {t("provider.actionForce")}
                </Text>
              </Pressable>
            ) : null}

            {mode.mode === "route" || mode.mode === "stack" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("provider.actionSetTargetA11y", {
                  label: provider.label,
                  role:
                    mode.mode === "stack"
                      ? t("provider.roleStackDefault")
                      : t("provider.roleRouteTarget"),
                })}
                disabled={!canSetRoute || busyKey !== null}
                style={[
                  styles.actionButton,
                  canSetRoute ? styles.actionButtonPrimary : null,
                  !canSetRoute || busyKey !== null ? styles.actionButtonDisabled : null,
                ]}
                onPress={() => {
                  void handleSetRoute(provider);
                }}
              >
                <Text
                  style={[
                    styles.actionText,
                    canSetRoute ? styles.actionTextPrimary : null,
                  ]}
                >
                  {busyKey === `route:${provider.id}`
                    ? t("common.updating")
                    : provider.state.is_route_target
                      ? mode.mode === "stack"
                        ? t("provider.actionDefault")
                        : t("provider.actionRouted")
                      : mode.mode === "stack"
                        ? t("provider.actionSetDefault")
                        : t("provider.actionSetRoute")}
                </Text>
              </Pressable>
            ) : null}

            {mode.mode === "stack" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  inStack
                    ? t("provider.actionToggleStackRemoveA11y", { label: provider.label })
                    : t("provider.actionToggleStackAddA11y", { label: provider.label })
                }
                disabled={!canToggleStack || busyKey !== null}
                style={[
                  styles.actionButton,
                  !canToggleStack || busyKey !== null ? styles.actionButtonDisabled : null,
                ]}
                onPress={() => {
                  void handleToggleStack(provider, !inStack);
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon
                    name={inStack ? "Minus" : "Plus"}
                    size={12}
                    color={theme.colors.foreground}
                  />
                  <Text style={styles.actionText}>
                    {busyKey === `stack:${provider.id}`
                      ? t("common.saving")
                      : isDefaultStackMember
                        ? t("provider.actionDefaultLocked")
                        : inStack
                          ? t("provider.actionRemoveFromStack")
                          : t("provider.actionAddToStack")}
                  </Text>
                </View>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {cbEdition && provider.account_key ? (
          <View style={styles.rewardStrip}>
            <View style={styles.rewardInfoRow}>
              <Icon
                name="Gift"
                size={13}
                color={
                  cbReward?.status?.active && !cbReward.status.todayCheckedIn
                    ? palette.success.text
                    : theme.colors.foregroundMuted
                }
              />
              <Text style={styles.hintText}>
                {cbReward?.loading
                  ? t("codebuddy.rewardChecking")
                  : cbReward?.error
                    ? cbReward.error
                    : cbReward?.status
                      ? !cbReward.status.active
                        ? t("codebuddy.rewardInactive")
                        : cbReward.status.todayCheckedIn
                          ? t("codebuddy.rewardClaimedToday")
                          : t("codebuddy.rewardClaimable", {
                              amount: formatCredits(
                                cbReward.status.dailyCredit || cbReward.status.todayCredit,
                              ),
                            })
                      : t("codebuddy.rewardChecking")}
              </Text>
              {cbReward?.status && cbReward.status.streakDays > 0 ? (
                <Text style={styles.metaText}>
                  {t("codebuddy.rewardStreak", { days: cbReward.status.streakDays })}
                </Text>
              ) : null}
            </View>
            <View style={styles.rewardActionsRow}>
              {cbReward?.status?.active && !cbReward.status.todayCheckedIn ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={cbReward.claiming || claimingAll || busyKey !== null}
                  style={[
                    styles.actionButton,
                    styles.actionButtonPrimary,
                    cbReward.claiming || claimingAll || busyKey !== null
                      ? styles.actionButtonDisabled
                      : null,
                  ]}
                  onPress={() => {
                    void claimSingleReward({
                      id: provider.id,
                      label: provider.label,
                      accountKey: provider.account_key!,
                      edition: cbEdition,
                    });
                  }}
                >
                  <Text style={[styles.actionText, styles.actionTextPrimary]}>
                    {cbReward.claiming
                      ? t("codebuddy.rewardClaiming")
                      : t("codebuddy.rewardClaimButton", {
                          amount: formatCredits(
                            cbReward.status.dailyCredit || cbReward.status.todayCredit,
                          ),
                        })}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("codebuddy.rewardRetryA11y", { label: provider.label })}
                disabled={Boolean(cbReward?.loading || cbReward?.claiming || claimingAll)}
                style={styles.miniIconBtn}
                onPress={() => {
                  void refreshSingleReward({
                    id: provider.id,
                    label: provider.label,
                    accountKey: provider.account_key!,
                    edition: cbEdition,
                  });
                }}
              >
                <Icon name="RefreshCw" size={12} color={theme.colors.foregroundMuted} />
              </Pressable>
            </View>
          </View>
        ) : null}

        {mode.mode === "stack" && isDefaultStackMember ? (
          <Text style={styles.hintText}>{t("provider.defaultLockedHint")}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.metaBar}>
        <View style={styles.modeBarLeft}>
          {mode.additive ? (
            <View style={styles.additiveBadge}>
              <View style={[styles.modeDot, { backgroundColor: palette.direct.accent }]} />
              <Text style={styles.additiveText}>
                {hasHybridOfficialSwitch
                  ? t("mode.additiveOfficialSwitch")
                  : t("mode.additiveReadOnly")}
              </Text>
            </View>
          ) : (
            <View style={styles.modeTrack}>
              {MODE_OPTIONS.map((option) => {
                const supported =
                  option === "direct"
                    ? true
                    : option === "route"
                      ? mode.supports_route
                      : mode.supports_stack;
                const active = mode.mode === option;
                const disabled = !supported || busyKey !== null;
                const tabTone = getModeTone(palette, option);
                const iconColor = active ? tabTone.text : theme.colors.foregroundMuted;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityLabel={t("mode.switchModeA11y", {
                      app,
                      mode: translateMode(t, option),
                    })}
                    accessibilityState={{ selected: active, disabled }}
                    disabled={disabled}
                    style={[
                      styles.modeTab,
                      active
                        ? [styles.modeTabActive, { borderColor: tabTone.border }]
                        : null,
                      !supported ? styles.modeTabDisabled : null,
                    ]}
                    onPress={() => {
                      void handleSetMode(option);
                    }}
                  >
                    {active ? (
                      <View style={[styles.modeDot, { backgroundColor: tabTone.accent }]} />
                    ) : (
                      <Icon name={MODE_ICONS[option]} size={13} color={iconColor} />
                    )}
                    <Text
                      style={[
                        styles.modeTabText,
                        active ? { color: tabTone.text, fontWeight: "600" as const } : null,
                      ]}
                    >
                      {translateMode(t, option)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("mode.helpA11y")}
            accessibilityState={{ expanded: showModeHelp }}
            style={[styles.helpToggle, showModeHelp ? styles.helpToggleActive : null]}
            onPress={() => setShowModeHelp((prev) => !prev)}
          >
            <Icon
              name="HelpCircle"
              size={14}
              color={showModeHelp ? modeTone.text : theme.colors.foregroundMuted}
            />
          </Pressable>
        </View>

        {app === "agy" || app === "codebuddy" ? (
          <View style={styles.actionRow}>
            {isCodeBuddy ? (
              <Pressable
                accessibilityRole="button"
                disabled={claimingAll || busyKey !== null || claimableRewardTargets.length === 0}
                style={[
                  styles.actionButton,
                  claimableRewardTargets.length > 0 ? styles.actionButtonPrimary : null,
                  claimingAll || busyKey !== null || claimableRewardTargets.length === 0
                    ? styles.actionButtonDisabled
                    : null,
                ]}
                onPress={() => {
                  void handleClaimAllRewards();
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <Icon
                    name="Gift"
                    size={13}
                    color={
                      claimableRewardTargets.length > 0
                        ? modeTone.onSolid
                        : theme.colors.foreground
                    }
                  />
                  <Text
                    style={[
                      styles.actionText,
                      claimableRewardTargets.length > 0 ? styles.actionTextPrimary : null,
                    ]}
                  >
                    {claimingAll
                      ? t("codebuddy.claimingAll")
                      : claimableRewardTargets.length > 0
                        ? t("codebuddy.claimAllCount", { count: claimableRewardTargets.length })
                        : t("codebuddy.claimAll")}
                  </Text>
                </View>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("provider.quotaA11y")}
              disabled={busyKey !== null}
              style={[styles.actionButton, busyKey !== null ? styles.actionButtonDisabled : null]}
              onPress={() => {
                void handleCheckQuota();
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <Icon name="Gauge" size={13} color={theme.colors.foreground} />
                <Text style={styles.actionText}>
                  {busyKey === "quota:current" ? t("provider.quotaLoading") : t("provider.quota")}
                </Text>
              </View>
            </Pressable>
          </View>
        ) : null}
      </View>

      {showModeHelp ? (
        <View style={styles.helpPanel}>
          <Text style={styles.helpTitle}>{t("mode.helpTitle")}</Text>
          <Text style={styles.helpItem}>{t("mode.helpDirect")}</Text>
          <Text style={styles.helpItem}>{t("mode.helpRoute")}</Text>
          <Text style={styles.helpItem}>{t("mode.helpStack")}</Text>
        </View>
      ) : null}

      {pendingModeTarget ? (
        <View style={styles.bannerWarning}>
          <Text style={styles.bannerTitleWarning}>
            {t("mode.selectRouteTitle", { mode: translateMode(t, pendingModeTarget) })}
          </Text>
          <Text style={styles.bannerText}>
            {t("mode.selectRouteDesc", { mode: translateMode(t, pendingModeTarget) })}
          </Text>
          <View style={styles.actionRow}>
            {routableProviders.map((candidate) => {
              const selected = selectedRouteCandidateId === candidate.id;
              const targetTone = getModeTone(palette, pendingModeTarget);
              return (
                <Pressable
                  key={candidate.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[
                    styles.actionButton,
                    selected
                      ? {
                          borderColor: targetTone.solid,
                          backgroundColor: targetTone.solid,
                        }
                      : null,
                  ]}
                  onPress={() => setSelectedRouteCandidateId(candidate.id)}
                >
                  <Text
                    style={[
                      styles.actionText,
                      selected ? { color: targetTone.onSolid, fontWeight: "600" as const } : null,
                    ]}
                  >
                    {candidate.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.actionRow}>
            <Pressable
              accessibilityRole="button"
              disabled={!selectedRouteCandidateId || busyKey !== null}
              style={[
                styles.actionButton,
                {
                  borderColor: getModeTone(palette, pendingModeTarget).solid,
                  backgroundColor: getModeTone(palette, pendingModeTarget).solid,
                },
                !selectedRouteCandidateId || busyKey !== null ? styles.actionButtonDisabled : null,
              ]}
              onPress={() => {
                if (selectedRouteCandidateId) {
                  void handleSetMode(pendingModeTarget, selectedRouteCandidateId);
                }
              }}
            >
              <Text style={[styles.actionText, styles.actionTextPrimary]}>
                {t("mode.enterMode", { mode: translateMode(t, pendingModeTarget) })}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              style={styles.actionButton}
              onPress={() => setPendingModeTarget(null)}
            >
              <Text style={styles.actionText}>{t("common.cancel")}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {mode.mode === "stack" && stackNoticeText ? (
        <View style={styles.bannerWarning}>
          <Text style={styles.bannerTitleWarning}>{t("provider.stackNoticeTitle")}</Text>
          <Text style={styles.bannerText}>{stackNoticeText}</Text>
        </View>
      ) : null}

      {mode.mode === "stack" && hasStaleClients ? (
        <View style={styles.bannerWarning}>
          <Text style={styles.bannerTitleWarning}>{t("provider.staleClientsTitle")}</Text>
          <Text style={styles.bannerText}>{t("provider.staleClientsDesc")}</Text>
        </View>
      ) : null}

      {bannerError ? (
        <View
          style={bannerError.code === "HOST_BUSY" ? styles.bannerWarning : styles.bannerDanger}
        >
          <Text
            style={
              bannerError.code === "HOST_BUSY"
                ? styles.bannerTitleWarning
                : styles.bannerTitleDanger
            }
          >
            {bannerError.code}
          </Text>
          <Text style={styles.bannerText}>{bannerError.message}</Text>
          {bannerError.code === "HOST_BUSY" && busySwitchProviderId ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("provider.actionForceBusyA11y")}
              disabled={busyKey !== null}
              style={[styles.actionButton, styles.actionButtonDanger, { alignSelf: "flex-start" }]}
              onPress={() => {
                const target = providers.providers.find((p) => p.id === busySwitchProviderId);
                if (target) {
                  void handleSwitch(target, true);
                }
              }}
            >
              <Text style={[styles.actionText, styles.actionTextWarning]}>
                {t("provider.actionForceFull")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {notice ? (
        <View style={styles.noticeBox}>
          <Icon name="CheckCircle2" size={14} color={palette.success.text} />
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}

      {quotaNote ? (
        <View style={styles.quotaBanner}>
          <Icon name="Gauge" size={13} color={theme.colors.foregroundMuted} />
          <Text style={styles.hintText}>{t("provider.quotaPrefix", { summary: quotaNote })}</Text>
        </View>
      ) : null}

      {providers.providers.length === 0 ? (
        <Text style={styles.emptyText}>{t("provider.empty", { app })}</Text>
      ) : (
        groupedSections.map((section) => (
          <View key={section.key} style={styles.sectionGroup}>
            <Text style={styles.sectionHeader}>{section.title}</Text>
            <View style={styles.cardList}>{section.items.map(renderProviderCard)}</View>
          </View>
        ))
      )}
    </View>
  );
}
