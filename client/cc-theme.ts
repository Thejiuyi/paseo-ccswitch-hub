import type { PluginHostProps } from "@getpaseo/plugin/client";

export interface ModeTone {
  accent: string;
  text: string;
  soft: string;
  solid: string;
  border: string;
  onSolid: string;
}

export interface SemanticTone {
  accent: string;
  text: string;
  soft: string;
  border: string;
}

export interface CcSwitchPalette {
  isDark: boolean;
  direct: ModeTone;
  route: ModeTone;
  stack: ModeTone;
  success: SemanticTone;
  warning: SemanticTone;
  danger: SemanticTone;
}

function parseHexLuminance(color?: string | null): number | null {
  if (!color) return null;
  const trimmed = color.trim();
  const hex3 = trimmed.match(/^#([0-9a-fA-F]{3})$/);
  if (hex3) {
    const [r, g, b] = hex3[1].split("").map((ch) => parseInt(ch + ch, 16));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  const hex6 = trimmed.match(/^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/);
  if (hex6) {
    const r = parseInt(hex6[1].slice(0, 2), 16);
    const g = parseInt(hex6[1].slice(2, 4), 16);
    const b = parseInt(hex6[1].slice(4, 6), 16);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return null;
}

export function isDarkAppearance(theme: PluginHostProps["theme"]): boolean {
  if (theme.appearance === "dark") return true;
  if (theme.appearance === "light") return false;
  const luminance = parseHexLuminance(theme.colors?.surface0);
  if (luminance !== null) {
    return luminance <= 140;
  }
  return true;
}

const LIGHT_PALETTE: CcSwitchPalette = {
  isDark: false,
  direct: {
    accent: "#0a84ff",
    text: "#0063c7",
    soft: "#eaf3ff",
    solid: "#0066cc",
    border: "rgba(10, 132, 255, 0.45)",
    onSolid: "#ffffff",
  },
  route: {
    accent: "#0d9488",
    text: "#06726b",
    soft: "#e7f6f4",
    solid: "#0f766e",
    border: "rgba(13, 148, 136, 0.45)",
    onSolid: "#ffffff",
  },
  stack: {
    accent: "#7c3aed",
    text: "#6d28d9",
    soft: "#f2ecfe",
    solid: "#6d28d9",
    border: "rgba(124, 58, 237, 0.45)",
    onSolid: "#ffffff",
  },
  success: {
    accent: "#16a34a",
    text: "#007634",
    soft: "#e8f7ee",
    border: "rgba(22, 163, 74, 0.4)",
  },
  warning: {
    accent: "#d97706",
    text: "#a64a00",
    soft: "#fef3c7",
    border: "rgba(217, 119, 6, 0.45)",
  },
  danger: {
    accent: "#dc2626",
    text: "#b91c1c",
    soft: "#fee2e2",
    border: "rgba(220, 38, 38, 0.45)",
  },
};

const DARK_PALETTE: CcSwitchPalette = {
  isDark: true,
  direct: {
    accent: "#4a8fd9",
    text: "#8fb8e6",
    soft: "rgba(74, 143, 217, 0.14)",
    solid: "#2f6db3",
    border: "rgba(74, 143, 217, 0.55)",
    onSolid: "#ffffff",
  },
  route: {
    accent: "#2a9d8f",
    text: "#7cc4ba",
    soft: "rgba(42, 157, 143, 0.14)",
    solid: "#1f7d72",
    border: "rgba(42, 157, 143, 0.55)",
    onSolid: "#ffffff",
  },
  stack: {
    accent: "#8b74d6",
    text: "#b5a6e3",
    soft: "rgba(139, 116, 214, 0.14)",
    solid: "#6a52bf",
    border: "rgba(139, 116, 214, 0.55)",
    onSolid: "#ffffff",
  },
  success: {
    accent: "#4ade80",
    text: "#4ade80",
    soft: "#0f2b1a",
    border: "rgba(74, 222, 128, 0.4)",
  },
  warning: {
    accent: "#fbbf24",
    text: "#fcd34d",
    soft: "#33260a",
    border: "rgba(251, 191, 36, 0.45)",
  },
  danger: {
    accent: "#f87171",
    text: "#fca5a5",
    soft: "#3a1414",
    border: "rgba(248, 113, 113, 0.45)",
  },
};

export function getCcSwitchPalette(theme: PluginHostProps["theme"]): CcSwitchPalette {
  return isDarkAppearance(theme) ? DARK_PALETTE : LIGHT_PALETTE;
}

export function getModeTone(palette: CcSwitchPalette, mode?: string | null): ModeTone {
  switch (mode) {
    case "route":
      return palette.route;
    case "stack":
      return palette.stack;
    case "direct":
    case "additive":
    default:
      return palette.direct;
  }
}
