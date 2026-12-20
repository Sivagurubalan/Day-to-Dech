export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const lightColors = {
  // Day-to-Dech Daylight Ice Glass Surfaces (Light Mode)
  bg: "#F3F6FD",
  bgElevated: "#FFFFFF",

  surface: "#FFFFFF",
  surfaceGlass: "rgba(255, 255, 255, 0.86)",
  surfaceRaised: "#EBF1FC",
  surfaceSilver: "#E3ECFA",
  surfaceHover: "#DCE7FA",
  surfaceSolid: "#FFFFFF",

  line: "#D7E2F4",
  lineStrong: "#BBD0F0",
  silver: "#6B7C9D",
  silverLight: "#E8EFFB",
  silverGlow: "rgba(42, 95, 232, 0.14)",
  silverSheen: "rgba(255, 255, 255, 0.92)",

  ink: "#0B1224",
  inkMuted: "#475675",
  inkSubtle: "#687796",

  primary: "#2A5FE8",
  primaryStrong: "#1D4ED8",
  primaryBright: "#4F8DFF",
  primaryOn: "#FFFFFF",
  primarySubtle: "rgba(42, 95, 232, 0.12)",
  primaryBorder: "rgba(42, 95, 232, 0.32)",

  morningGold: "#D97706",
  morningSubtle: "rgba(217, 119, 6, 0.10)",
  morningBorder: "rgba(217, 119, 6, 0.30)",

  accent: "#059669",
  accentSubtle: "rgba(5, 150, 105, 0.10)",
  accentBorder: "rgba(5, 150, 105, 0.28)",

  review: "#B45309",
  reviewAccent: "#D97706",
  reviewSubtle: "rgba(217, 119, 6, 0.12)",
  reviewBorder: "rgba(217, 119, 6, 0.32)",

  critical: "#DC2626",
  criticalSolid: "#DC2626",
  criticalSubtle: "rgba(220, 38, 38, 0.10)",
  criticalBorder: "rgba(220, 38, 38, 0.32)",

  success: "#10B981",
  successSubtle: "rgba(16, 185, 129, 0.12)",
  successBorder: "rgba(16, 185, 129, 0.30)",

  shadow: "#0F1E42",
};

export const darkColors: typeof lightColors = {
  // Day-to-Dech Midnight Sapphire Glass (Signature Dark Mode)
  bg: "#070B16",
  bgElevated: "#0D1529",

  surface: "rgba(255, 255, 255, 0.06)",
  surfaceGlass: "rgba(255, 255, 255, 0.07)",
  surfaceRaised: "#131E3A",
  surfaceSilver: "rgba(255, 255, 255, 0.06)",
  surfaceHover: "rgba(255, 255, 255, 0.11)",
  surfaceSolid: "#0E162B",

  line: "rgba(255, 255, 255, 0.12)",
  lineStrong: "rgba(255, 255, 255, 0.18)",
  silver: "#9FABC6",
  silverLight: "rgba(255, 255, 255, 0.08)",
  silverGlow: "rgba(79, 141, 255, 0.24)",
  silverSheen: "rgba(255, 255, 255, 0.09)",

  ink: "#EEF2FB",
  inkMuted: "#9FABC6",
  inkSubtle: "#7E8BA8",

  primary: "#2A5FE8",
  primaryStrong: "#4F8DFF",
  primaryBright: "#79AAFF",
  primaryOn: "#FFFFFF",
  primarySubtle: "rgba(79, 141, 255, 0.20)",
  primaryBorder: "rgba(79, 141, 255, 0.50)",

  morningGold: "#F5B749",
  morningSubtle: "rgba(245, 183, 73, 0.15)",
  morningBorder: "rgba(245, 183, 73, 0.36)",

  accent: "#34D399",
  accentSubtle: "rgba(52, 211, 153, 0.16)",
  accentBorder: "rgba(52, 211, 153, 0.40)",

  review: "#FBBF24",
  reviewAccent: "#F59E0B",
  reviewSubtle: "rgba(245, 158, 11, 0.14)",
  reviewBorder: "rgba(251, 191, 36, 0.38)",

  critical: "#FF7B89",
  criticalSolid: "#E11D48",
  criticalSubtle: "rgba(225, 29, 72, 0.16)",
  criticalBorder: "rgba(255, 123, 137, 0.42)",

  success: "#34D399",
  successSubtle: "rgba(52, 211, 153, 0.16)",
  successBorder: "rgba(52, 211, 153, 0.38)",

  shadow: "#000000",
};

export type ThemeColors = typeof lightColors;

export function getThemeColors(theme: ResolvedTheme): ThemeColors {
  return theme === "dark" ? darkColors : lightColors;
}

export const tokens = {
  color: darkColors,
  space: {
    2: 2,
    4: 4,
    8: 8,
    12: 12,
    16: 16,
    20: 20,
    24: 24,
    32: 32,
    48: 48,
    64: 64,
  },
  radius: {
    sm: 10,
    md: 14,
    lg: 24,
    xl: 26,
    pill: 9999,
  },
  touch: {
    min: 44,
  },
  type: {
    display: {
      size: 26,
      line: 32,
      weight: "800" as const,
    },
    title: {
      size: 20,
      line: 26,
      weight: "700" as const,
    },
    subtitle: {
      size: 16,
      line: 22,
      weight: "700" as const,
    },
    body: {
      size: 15,
      line: 22,
      weight: "500" as const,
    },
    caption: {
      size: 13,
      line: 19,
      weight: "400" as const,
    },
    label: {
      size: 11,
      line: 15,
      weight: "700" as const,
    },
  },
} as const;
