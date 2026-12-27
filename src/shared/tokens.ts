export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const lightColors = {
  // Complete Light Mode Design Tokens (from user palette spec)
  bg: "#F8FAFC",
  bgElevated: "#FFFFFF",

  surface: "#FFFFFF",
  surfaceGlass: "rgba(255, 255, 255, 0.88)",
  surfaceRaised: "#F1F5F9",
  surfaceSilver: "#F8FAFC",
  surfaceHover: "#E2E8F0",
  surfaceSolid: "#FFFFFF",

  line: "#E2E8F0",
  lineStrong: "#CBD5E1",
  silver: "#475569",
  silverLight: "#F1F5F9",
  silverGlow: "rgba(37, 99, 235, 0.14)",
  silverSheen: "rgba(255, 255, 255, 0.94)",

  ink: "#0F172A",
  inkMuted: "#475569",
  inkSubtle: "#64748B",

  primary: "#2563EB",
  primaryStrong: "#1D4ED8",
  primaryBright: "#3B82F6",
  primaryOn: "#FFFFFF",
  primarySubtle: "rgba(37, 99, 235, 0.10)",
  primaryBorder: "rgba(37, 99, 235, 0.28)",

  morningGold: "#0D9488",
  morningSubtle: "rgba(13, 148, 136, 0.12)",
  morningBorder: "rgba(13, 148, 136, 0.35)",

  accent: "#0D9488",
  accentSubtle: "rgba(13, 148, 136, 0.12)",
  accentBorder: "rgba(13, 148, 136, 0.35)",

  review: "#D97706",
  reviewAccent: "#D97706",
  reviewSubtle: "rgba(217, 119, 6, 0.12)",
  reviewBorder: "rgba(217, 119, 6, 0.35)",

  critical: "#DC2626",
  criticalSolid: "#DC2626",
  criticalSubtle: "rgba(220, 38, 38, 0.10)",
  criticalBorder: "rgba(220, 38, 38, 0.30)",

  success: "#16A34A",
  successSubtle: "rgba(22, 163, 74, 0.10)",
  successBorder: "rgba(22, 163, 74, 0.28)",

  shadow: "#0F172A",
};

export const darkColors: typeof lightColors = {
  // Complete Dark Mode Design Tokens (from user palette spec)
  bg: "#090D16",
  bgElevated: "#121826",

  surface: "#121826",
  surfaceGlass: "rgba(18, 24, 38, 0.88)",
  surfaceRaised: "#182235",
  surfaceSilver: "#182235",
  surfaceHover: "#1E293B",
  surfaceSolid: "#121826",

  line: "#1E293B",
  lineStrong: "#334155",
  silver: "#94A3B8",
  silverLight: "rgba(241, 245, 249, 0.08)",
  silverGlow: "rgba(59, 130, 246, 0.20)",
  silverSheen: "rgba(241, 245, 249, 0.08)",

  ink: "#F1F5F9",
  inkMuted: "#94A3B8",
  inkSubtle: "#64748B",

  primary: "#3B82F6",
  primaryStrong: "#2563EB",
  primaryBright: "#60A5FA",
  primaryOn: "#FFFFFF",
  primarySubtle: "rgba(59, 130, 246, 0.16)",
  primaryBorder: "rgba(59, 130, 246, 0.42)",

  morningGold: "#14B8A6",
  morningSubtle: "rgba(20, 184, 166, 0.16)",
  morningBorder: "rgba(20, 184, 166, 0.38)",

  accent: "#14B8A6",
  accentSubtle: "rgba(20, 184, 166, 0.16)",
  accentBorder: "rgba(20, 184, 166, 0.38)",

  review: "#F59E0B",
  reviewAccent: "#F59E0B",
  reviewSubtle: "rgba(245, 158, 11, 0.16)",
  reviewBorder: "rgba(245, 158, 11, 0.38)",

  critical: "#EF4444",
  criticalSolid: "#EF4444",
  criticalSubtle: "rgba(239, 68, 68, 0.18)",
  criticalBorder: "rgba(239, 68, 68, 0.42)",

  success: "#22C55E",
  successSubtle: "rgba(34, 197, 94, 0.16)",
  successBorder: "rgba(34, 197, 94, 0.38)",

  shadow: "#020610",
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
