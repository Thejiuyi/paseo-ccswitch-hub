import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { BridgeComposerPill } from "./client/composer-pill";
import { hubMessages } from "./client/i18n";
import { BridgeSettingsScreen } from "./client/settings";
import { BridgeStatusScreen } from "./client/status";

function BridgeStatusItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="Plug"
      active={currentScreen?.screenId === "status"}
      onPress={() => openScreen({ screenId: "status" })}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  const title = hubMessages.message("nav.hubTitle");
  const removeScreen = client.addScreen({
    id: "status",
    title,
    Component: BridgeStatusScreen,
  });
  const removeSidebar = client.addSidebarHeaderItem({
    id: "status",
    title,
    Component: BridgeStatusItem,
  });
  const removePill = client.addComposerPillItem({
    id: "ccswitch-hub-pill",
    title,
    Component: BridgeComposerPill,
  });
  const removeSettings = client.addSettingsScreen({
    id: "settings",
    title,
    icon: "SlidersHorizontal",
    Component: BridgeSettingsScreen,
  });
  const removeCodeBuddyCommand = client.addCommandCenterItem({
    id: "ccswitch-hub-codebuddy-cmd",
    title: hubMessages.message("nav.cmdCodeBuddy"),
    icon: "Users",
    keywords: [
      "codebuddy",
      "workbuddy",
      "cc-switch",
      "switch",
      "account",
      "rewards",
      "credits",
      "check-in",
      "账号",
      "切号",
      "签到",
      "积分",
    ],
    context: "global",
    onSelect({ openScreen }) {
      openScreen({ screenId: "status", params: { app: "codebuddy" } });
    },
  });

  return () => {
    removeCodeBuddyCommand();
    removeSettings();
    removePill();
    removeSidebar();
    removeScreen();
  };
}
