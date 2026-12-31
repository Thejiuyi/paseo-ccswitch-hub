import type { PluginServerContext } from "@getpaseo/plugin/server";
import {
  dshAlign,
  dshProfileAction,
  dshSyncPlugins,
  getAppSnapshot,
  getBridgeStatus,
  getCapabilities,
  getDshSnapshot,
  getQuota,
  setAppMode,
  setAppRoute,
  setStackMember,
  switchProvider,
} from "./server/bridge";
import { claimReward, getRewardStatus } from "./server/codebuddy-rewards";
import { BridgeCoordinator } from "./server/coordinator";
import {
  bridgeAppSnapshotRpc,
  bridgeCapabilitiesRpc,
  bridgeDshAlignRpc,
  bridgeDshProfileActionRpc,
  bridgeDshSnapshotRpc,
  bridgeDshSyncPluginsRpc,
  bridgeEventsSub,
  bridgeQuotaRpc,
  bridgeSetModeRpc,
  bridgeSetRouteRpc,
  bridgeSetStackMemberRpc,
  bridgeStatusRpc,
  bridgeSwitchProviderRpc,
} from "./shared/bridge";
import {
  bridgeCodebuddyRewardClaimRpc,
  bridgeCodebuddyRewardStatusRpc,
} from "./shared/codebuddy-rewards";
import { bridgeSettings } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(bridgeSettings);
  const coordinator = new BridgeCoordinator(server.paseo, settings);

  server.handle(bridgeStatusRpc, () =>
    getBridgeStatus({ registeredHosts: coordinator.registeredHostCount }),
  );
  server.handle(bridgeCapabilitiesRpc, () => getCapabilities());
  server.handle(bridgeAppSnapshotRpc, (input) => getAppSnapshot(input.app));
  server.handle(bridgeSetModeRpc, (input) => setAppMode(input));
  server.handle(bridgeSwitchProviderRpc, (input) => switchProvider(input));
  server.handle(bridgeSetRouteRpc, (input) => setAppRoute(input));
  server.handle(bridgeSetStackMemberRpc, (input) => setStackMember(input));
  server.handle(bridgeQuotaRpc, (input) => getQuota(input));
  server.handle(bridgeDshSnapshotRpc, (input) => getDshSnapshot(input));
  server.handle(bridgeDshProfileActionRpc, (input) => dshProfileAction(input));
  server.handle(bridgeDshAlignRpc, (input) => dshAlign(input));
  server.handle(bridgeDshSyncPluginsRpc, (input) => dshSyncPlugins(input));
  server.handle(bridgeCodebuddyRewardStatusRpc, (input) =>
    getRewardStatus(input.edition, input.accountKey),
  );
  server.handle(bridgeCodebuddyRewardClaimRpc, (input) =>
    claimReward(input.edition, input.accountKey),
  );

  server.handle(bridgeEventsSub, (_input, context) => {
    const unsubscribe = coordinator.subscribe((event) => {
      if (context.signal.aborted) return;
      void context.push(event).catch(() => {});
    });
    return () => {
      unsubscribe();
    };
  });

  const removeOpenHook = server.addHook("agent.open.before", async ({ request }) => {
    return coordinator.handleAgentOpenBefore(request);
  });
  const removeTurnHook = server.addHook("agent.turn.after", async ({ agent }, context) => {
    await coordinator.handleAgentTurnAfter(agent, context.paseo);
  });

  coordinator.start();

  return async () => {
    removeOpenHook();
    removeTurnHook();
    await coordinator.stop();
  };
}
