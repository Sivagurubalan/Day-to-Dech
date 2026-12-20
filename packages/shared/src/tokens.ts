export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const lightColors = {
  // Five Minute Journal Warm Paper & Linen Surfaces (Light Mode)
  bg: "#F7F4EE",
  bgElevated: "#FAF8F4",

  surface: "#FFFFFF",
  surfaceGlass: "#FFFFFF",
  surfaceRaised: "#F2EDE4",
  surfaceSilver: "#EFEAE0",
  surfaceHover: "#E8E1D5",
  surfaceSolid: "#FFFFFF",

  line: "#E6DFD3",
  lineStrong: "#D6CEC0",
  silver: "#A89F91",
  silverLight: "#EFEAE0",
  silverGlow: "rgba(180, 165, 145, 0.14)",
  silverSheen: "rgba(255, 255, 255, 0.90)",

  ink: "#1C1917",
  inkMuted: "#57534E",
  inkSubtle: "#78716C",

  primary: "#B45D3B",
  primaryStrong: "#9A4A2B",
  primaryBright: "#C9724E",
  primaryOn: "#FFFFFF",
  primarySubtle: "#F7ECE6",
  primaryBorder: "#E4C4B4",

  morningGold: "#C68B3C",
  morningSubtle: "#FBF5EA",
  morningBorder: "#EBD9B7",

  accent: "#3F6251",
  accentSubtle: "#EEF4F0",
  accentBorder: "#C5D8CD",

  review: "#A16207",
  reviewAccent: "#CA8A04",
  reviewSubtle: "#FEF9EC",
  reviewBorder: "#F0D896",

  critical: "#B91C1C",
  criticalSolid: "#B91C1C",
  criticalSubtle: "#FDF2F2",
  criticalBorder: "#F2C6C6",

  success: "#2E6F4E",
  successSubtle: "#EEF6F1",
  successBorder: "#BFE0CD",

  shadow: "#786C5C",
};

export const darkColors: typeof lightColors = {
  // Five Minute Journal Midnight Charcoal Paper (Dark Mode)
  bg: "#121110",
  bgElevated: "#181614",

  surface: "#1E1C1A",
  surfaceGlass: "#1E1C1A",
  surfaceRaised: "#272421",
  surfaceSilver: "#2D2925",
  surfaceHover: "#36312C",
  surfaceSolid: "#1E1C1A",

  line: "#332E29",
  lineStrong: "#474038",
  silver: "#9E9386",
  silverLight: "#2D2925",
  silverGlow: "rgba(0, 0, 0, 0.45)",
  silverSheen: "rgba(255, 245, 232, 0.08)",

  ink: "#F5F0E8",
  inkMuted: "#CCC3B7",
  inkSubtle: "#9E9488",

  primary: "#D9825E",
  primaryStrong: "#E69674",
  primaryBright: "#EEA88A",
  primaryOn: "#170F0B",
  primarySubtle: "rgba(217, 130, 94, 0.16)",
  primaryBorder: "rgba(217, 130, 94, 0.40)",

  morningGold: "#E0A95B",
  morningSubtle: "rgba(224, 169, 91, 0.14)",
  morningBorder: "rgba(224, 169, 91, 0.36)",

  accent: "#689F84",
  accentSubtle: "rgba(104, 159, 132, 0.14)",
  accentBorder: "rgba(104, 159, 132, 0.36)",

  review: "#FBBF24",
  reviewAccent: "#F59E0B",
  reviewSubtle: "rgba(245, 158, 11, 0.14)",
  reviewBorder: "rgba(251, 191, 36, 0.36)",

  critical: "#F87171",
  criticalSolid: "#DC2626",
  criticalSubtle: "rgba(220, 38, 38, 0.15)",
  criticalBorder: "rgba(248, 113, 113, 0.40)",

  success: "#4ADE80",
  successSubtle: "rgba(74, 222, 128, 0.14)",
  successBorder: "rgba(74, 222, 128, 0.34)",

  shadow: "#000000",
};

export type ThemeColors = typeof lightColors;

export function getThemeColors(theme: ResolvedTheme): ThemeColors {
  return theme === "dark" ? darkColors : lightColors;
}

export const tokens = {
  color: lightColors,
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
    lg: 20,
    xl: 26,
    pill: 9999,
  },
  touch: {
    min: 44,
  },
  type: {
    display: {
      size: 28,
      line: 34,
      weight: "700" as const,
    },
    title: {
      size: 21,
      line: 27,
      weight: "600" as const,
    },
    subtitle: {
      size: 17,
      line: 23,
      weight: "600" as const,
    },
    body: {
      size: 15,
      line: 22,
      weight: "400" as const,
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
