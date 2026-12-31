import { Icon, ProviderIcon } from "@getpaseo/plugin/client/ui";
import { CC_APP_TO_PASEO, type CcSwitchApp } from "../shared/bridge";
import { CODEBUDDY_MONOCHROME_SVG, DSH_MONOCHROME_SVG } from "../shared/icons";

export function CcAppIcon({
  app,
  size = 16,
  color,
}: {
  app: CcSwitchApp;
  size?: number;
  color?: string;
}) {
  if (app === "dsh") {
    return <Icon icon={{ svg: DSH_MONOCHROME_SVG }} size={size} color={color} />;
  }
  if (app === "codebuddy") {
    return <Icon icon={{ svg: CODEBUDDY_MONOCHROME_SVG }} size={size} color={color} />;
  }
  return <ProviderIcon provider={CC_APP_TO_PASEO[app]} size={size} color={color} />;
}
