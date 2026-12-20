import React, { createContext, ReactNode, useContext, useMemo, useRef, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import {
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  Share,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import {
  BackdropScene,
  lightColors,
  ResolvedTheme,
  TaskCategory,
  ThemeColors,
  ThemeMode,
  tokens as t,
  tokens,
} from "@routine/shared";
import { useNetworkStatus } from "../services/network";
import { nativeShareText } from "../services/capacitorBridge";
import { useAppStore } from "../store/useAppStore";

export type FeatherIconName = React.ComponentProps<typeof Feather>["name"];

export const SERIF_FONT = Platform.select({
  ios: "Georgia",
  android: "serif",
  default: "Georgia, 'Times New Roman', serif",
});

export const CATEGORY_ICON_MAP: Record<TaskCategory, FeatherIconName> = {
  health: "activity",
  work: "briefcase",
  focus: "book-open",
  chores: "home",
  admin: "file-text",
  social: "users",
};

export const ThemeContext = createContext<{
  mode: ThemeMode;
  resolved: ResolvedTheme;
  colors: ThemeColors;
}>({
  mode: "light",
  resolved: "light",
  colors: lightColors,
});

export const ScrollContext = createContext<Animated.Value>(new Animated.Value(0));

export function useAppTheme() {
  return useContext(ThemeContext);
}

export interface NavController {
  activeTab: string;
  navigate: (tab: string) => void;
  goBack: () => void;
}

export const NavigationContext = createContext<NavController>({
  activeTab: "Today",
  navigate: () => {},
  goBack: () => {},
});

export function useAppNavigation() {
  return useContext(NavigationContext);
}

export function buildTypeStyles(colors: ThemeColors) {
  return {
    display: {
      fontFamily: SERIF_FONT,
      fontSize: t.type.display.size,
      lineHeight: t.type.display.line,
      fontWeight: "700" as const,
      letterSpacing: -0.3,
      color: colors.ink,
    },
    title: {
      fontFamily: SERIF_FONT,
      fontSize: t.type.title.size,
      lineHeight: t.type.title.line,
      fontWeight: "600" as const,
      letterSpacing: -0.2,
      color: colors.ink,
    },
    prompt: {
      fontFamily: SERIF_FONT,
      fontSize: 18,
      lineHeight: 25,
      fontWeight: "600" as const,
      color: colors.ink,
    },
    subtitle: {
      fontSize: t.type.subtitle.size,
      lineHeight: t.type.subtitle.line,
      fontWeight: "600" as const,
      letterSpacing: -0.1,
      color: colors.ink,
    },
    body: {
      fontSize: t.type.body.size,
      lineHeight: t.type.body.line,
      fontWeight: "400" as const,
      color: colors.ink,
    },
    muted: {
      fontSize: t.type.body.size,
      lineHeight: t.type.body.line,
      color: colors.inkMuted,
    },
    caption: {
      fontSize: t.type.caption.size,
      lineHeight: t.type.caption.line,
      fontWeight: "400" as const,
      color: colors.inkMuted,
    },
    label: {
      fontSize: t.type.label.size,
      lineHeight: t.type.label.line,
      fontWeight: "700" as const,
      color: colors.inkSubtle,
      letterSpacing: 0.9,
      textTransform: "uppercase" as const,
    },
  };
}

export function useThemedType() {
  const { colors } = useAppTheme();
  return useMemo(() => buildTypeStyles(colors), [colors]);
}

export const type = buildTypeStyles(lightColors) as Record<string, TextStyle>;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "transparent" },
  headerOuter: {
    width: "100%",
    alignItems: "center",
    borderBottomWidth: 1,
  },
  header: {
    width: "100%",
    maxWidth: 660,
    paddingHorizontal: t.space[20],
    paddingTop: t.space[12],
    paddingBottom: t.space[12],
    flexDirection: "column",
    gap: 4,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: t.space[8],
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space[8],
  },
  labeledHeaderBtn: {
    minHeight: 36,
    paddingHorizontal: t.space[12],
    borderRadius: t.radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  topUtilityRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: t.space[8],
    flexWrap: "wrap",
  },
  scrollContent: {
    paddingHorizontal: t.space[16],
    paddingTop: t.space[16],
    paddingBottom: t.space[32],
    alignItems: "center",
  },
  scrollInner: {
    width: "100%",
    maxWidth: 660,
    gap: t.space[16],
  },
  bottomBarOuter: {
    width: "100%",
    alignItems: "center",
    borderTopWidth: 1,
    paddingHorizontal: t.space[16],
    paddingVertical: t.space[12],
  },
  bottomBarInner: {
    width: "100%",
    maxWidth: 660,
    gap: t.space[8],
  },
  card: {
    position: "relative",
    overflow: "hidden",
    borderRadius: t.radius.lg,
    padding: t.space[20],
    borderWidth: 1,
    gap: t.space[12],
    ...(Platform.OS !== "web"
      ? {
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.08,
          shadowRadius: 12,
          elevation: 2,
        }
      : {}),
  },
  button: {
    minHeight: t.touch.min,
    minWidth: t.touch.min,
    borderRadius: t.radius.pill,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: t.space[8],
    paddingHorizontal: t.space[16],
    borderWidth: 1,
  },
  buttonSm: {
    minHeight: 40,
    paddingHorizontal: t.space[12],
  },
  buttonLabel: {
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: 0.1,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: t.space[12],
    borderRadius: t.radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginRight: t.space[8],
    marginBottom: t.space[8],
  },
  chipLabel: {
    fontWeight: "600",
    fontSize: t.type.caption.size,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
  },
  emptyIconWrap: {
    width: 48,
    height: 48,
    borderRadius: t.radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  statTile: {
    flex: 1,
    minWidth: 94,
    borderRadius: t.radius.md,
    borderWidth: 1,
    padding: t.space[12],
    gap: t.space[4],
  },
  toastBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: t.space[12],
    paddingVertical: t.space[8],
    paddingHorizontal: t.space[16],
    borderRadius: t.radius.pill,
  },
  undoBtn: {
    minHeight: 34,
    paddingHorizontal: t.space[12],
    borderRadius: t.radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  weekStrip: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderRadius: t.radius.lg,
    borderWidth: 1,
    paddingVertical: t.space[12],
    paddingHorizontal: t.space[8],
  },
  dayItem: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
});

const webPointer = Platform.OS === "web" ? ({ cursor: "pointer" } as ViewStyle) : undefined;

export const input: TextStyle = {
  minHeight: tokens.touch.min,
  borderWidth: 1,
  borderColor: lightColors.lineStrong,
  borderRadius: tokens.radius.md,
  paddingHorizontal: tokens.space[12],
  paddingVertical: tokens.space[8],
  color: lightColors.ink,
  fontSize: tokens.type.body.size,
  backgroundColor: lightColors.bgElevated,
};

export function FocusedInput({
  style,
  ...props
}: TextInputProps & { style?: StyleProp<TextStyle> }) {
  const { colors } = useAppTheme();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={colors.inkSubtle}
      {...props}
      onFocus={(e) => {
        setFocused(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        props.onBlur?.(e);
      }}
      style={[
        {
          minHeight: t.touch.min,
          borderWidth: 1,
          borderColor: colors.lineStrong,
          borderRadius: t.radius.md,
          paddingHorizontal: t.space[12],
          paddingVertical: t.space[8],
          color: colors.ink,
          fontSize: t.type.body.size,
          backgroundColor: colors.bgElevated,
        },
        focused && {
          borderColor: colors.primary,
          backgroundColor: colors.surface,
        },
        style,
      ]}
    />
  );
}

export type CardVariant = "default" | "cyan" | "silver" | "critical" | "evening";

export function Card({
  children,
  style,
  variant = "default",
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: CardVariant;
}) {
  const { colors, resolved } = useAppTheme();
  const backdropScene = useAppStore((s) => s.backdropScene);
  const hasScenicBg = backdropScene !== "minimal";

  let bg = hasScenicBg
    ? resolved === "dark"
      ? "rgba(24, 24, 28, 0.64)"
      : "rgba(255, 255, 255, 0.68)"
    : resolved === "dark"
    ? "rgba(28, 28, 32, 0.78)"
    : "rgba(255, 255, 255, 0.84)";
  let border = hasScenicBg
    ? resolved === "dark"
      ? "rgba(186, 230, 253, 0.22)"
      : "rgba(255, 255, 255, 0.88)"
    : colors.line;
  if (variant === "cyan") {
    bg = hasScenicBg
      ? resolved === "dark"
        ? "rgba(16, 36, 48, 0.66)"
        : "rgba(240, 250, 255, 0.72)"
      : resolved === "dark"
      ? "rgba(18, 34, 44, 0.80)"
      : "rgba(246, 252, 255, 0.88)";
    border = resolved === "dark" ? "rgba(56, 189, 248, 0.36)" : "rgba(56, 189, 248, 0.42)";
  } else if (variant === "silver") {
    bg = hasScenicBg
      ? resolved === "dark"
        ? "rgba(32, 34, 38, 0.66)"
        : "rgba(248, 250, 252, 0.72)"
      : resolved === "dark"
      ? "rgba(34, 36, 40, 0.82)"
      : "rgba(246, 248, 250, 0.88)";
    border = hasScenicBg
      ? resolved === "dark"
        ? "rgba(226, 232, 240, 0.24)"
        : "rgba(255, 255, 255, 0.90)"
      : colors.lineStrong;
  } else if (variant === "evening") {
    bg = colors.accentSubtle;
    border = colors.accentBorder;
  } else if (variant === "critical") {
    bg = colors.criticalSubtle;
    border = colors.criticalBorder;
  }

  const webPaperShadow =
    Platform.OS === "web"
      ? ({
          backdropFilter: "blur(24px) saturate(175%)",
          WebkitBackdropFilter: "blur(24px) saturate(175%)",
          transition:
            "transform 240ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 260ms ease, border-color 240ms ease, background-color 240ms ease",
          boxShadow:
            resolved === "dark"
              ? "0 14px 36px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 0 24px rgba(56, 189, 248, 0.08)"
              : "0 12px 34px rgba(30, 58, 84, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.94), 0 0 20px rgba(14, 165, 233, 0.07)",
        } as ViewStyle)
      : undefined;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: bg,
          borderColor: border,
          ...(Platform.OS !== "web" ? { shadowColor: colors.shadow } : {}),
        },
        webPaperShadow,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

export function ToastBar({
  message,
  onUndo,
  onDismiss,
}: {
  message: string;
  onUndo?: () => void;
  onDismiss?: () => void;
}) {
  const { colors } = useAppTheme();
  const ty = useThemedType();
  return (
    <View
      style={[styles.toastBar, { backgroundColor: colors.ink }]}
      accessibilityLiveRegion="polite"
    >
      <Row style={{ gap: t.space[8], flex: 1 }}>
        <Feather name="check-circle" size={16} color={colors.bg} />
        <Text style={[ty.caption, { color: colors.bg, fontWeight: "600", flex: 1 }]}>
          {message}
        </Text>
      </Row>
      {onUndo ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Undo last action"
          hitSlop={6}
          onPress={() => {
            onUndo();
            onDismiss?.();
          }}
          style={({ pressed }) => [
            styles.undoBtn,
            { backgroundColor: colors.primary },
            pressed && { opacity: 0.8 },
            webPointer,
          ]}
        >
          <Text style={[ty.caption, { color: colors.primaryOn, fontWeight: "700" }]}>
            Undo
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function WeekCalendarStrip({
  days,
}: {
  days: { date: string; hasActivity: boolean }[];
}) {
  const { colors, resolved } = useAppTheme();
  const ty = useThemedType();
  const todayStr = new Date().toISOString().slice(0, 10);
  const shortDays = ["M", "T", "W", "T", "F", "S", "S"];

  const webShadow =
    Platform.OS === "web"
      ? ({
          boxShadow:
            resolved === "dark"
              ? "0 4px 16px rgba(0, 0, 0, 0.30)"
              : "0 4px 16px rgba(120, 108, 92, 0.07)",
        } as ViewStyle)
      : undefined;

  return (
    <View
      style={[
        styles.weekStrip,
        { backgroundColor: colors.surface, borderColor: colors.line },
        webShadow,
      ]}
    >
      {days.map((d, idx) => {
        const isToday = d.date === todayStr;
        const dayNum = Number(d.date.slice(8, 10));
        return (
          <View key={d.date} style={styles.dayItem}>
            <Text
              style={[
                ty.label,
                { fontSize: 10, color: isToday ? colors.primary : colors.inkSubtle },
              ]}
            >
              {shortDays[idx] ?? ""}
            </Text>
            <View
              style={[
                styles.dayCircle,
                { backgroundColor: colors.surfaceRaised },
                d.hasActivity && !isToday && { borderWidth: 1.5, borderColor: colors.accent },
                isToday && { backgroundColor: colors.primary },
              ]}
            >
              <Text
                style={[
                  ty.caption,
                  {
                    fontWeight: "700",
                    color: isToday ? colors.primaryOn : colors.ink,
                    fontVariant: ["tabular-nums"],
                  },
                ]}
              >
                {dayNum}
              </Text>
            </View>
            <View
              style={[
                styles.dayDot,
                {
                  backgroundColor: !d.hasActivity
                    ? "transparent"
                    : isToday
                    ? colors.primary
                    : colors.accent,
                },
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

const SCENE_ORDER: BackdropScene[] = ["hybrid", "laptop", "nature", "minimal"];
const SCENE_LABELS: Record<BackdropScene, string> = {
  hybrid: "Studio",
  laptop: "Laptop",
  nature: "Nature",
  minimal: "Clean",
};

export function Screen({
  title,
  subtitle,
  eyebrow,
  children,
  rightAction,
  bottomBar,
  showBack = false,
}: {
  title: string;
  subtitle?: string | null;
  eyebrow?: string;
  children: ReactNode;
  rightAction?: ReactNode;
  bottomBar?: ReactNode;
  showBack?: boolean;
}) {
  const nav = useAppNavigation();
  const { colors, resolved } = useAppTheme();
  const scrollY = useContext(ScrollContext);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const backdropScene = useAppStore((s) => s.backdropScene);
  const setBackdropScene = useAppStore((s) => s.setBackdropScene);
  const ty = useThemedType();
  const isDark = resolved === "dark";
  const localScrollRef = useRef<any>(null);

  const cycleScene = () => {
    const idx = SCENE_ORDER.indexOf(backdropScene);
    const next = SCENE_ORDER[(idx + 1) % SCENE_ORDER.length];
    setBackdropScene(next);
  };

  const scrollAnimations = useMemo(() => {
    const widthPct = scrollY.interpolate({
      inputRange: [0, 520],
      outputRange: ["4%", "100%"],
      extrapolate: "clamp",
    });
    const headerOpacity = scrollY.interpolate({
      inputRange: [0, 60],
      outputRange: [0.90, 0.99],
      extrapolate: "clamp",
    });
    const onScroll = Animated.event(
      [{ nativeEvent: { contentOffset: { y: scrollY } } }],
      { useNativeDriver: false },
    );
    return { widthPct, headerOpacity, onScroll };
  }, [scrollY]);

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Animated.View
          style={[
            styles.headerOuter,
            {
              borderBottomColor: isDark
                ? "rgba(255, 255, 255, 0.12)"
                : "rgba(255, 255, 255, 0.65)",
              opacity: scrollAnimations.headerOpacity,
              backgroundColor: isDark
                ? "rgba(22, 20, 18, 0.72)"
                : "rgba(250, 248, 244, 0.72)",
            },
            Platform.OS === "web" &&
              ({
                backdropFilter: "blur(20px) saturate(160%)",
                WebkitBackdropFilter: "blur(20px) saturate(160%)",
              } as ViewStyle),
          ]}
        >
          <View style={styles.header}>
            {/* Row 1: Eyebrow + Compact Utility Controls (prevents mobile title truncation) */}
            <View style={styles.topUtilityRow}>
              <Text style={[ty.label, { color: colors.primary, flexShrink: 1 }]} numberOfLines={1}>
                {eyebrow ?? "Day-to-Dech"}
              </Text>
              <View style={styles.headerActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Switch background scene (current: ${SCENE_LABELS[backdropScene]})`}
                  hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                  onPress={cycleScene}
                  style={({ pressed }) => [
                    styles.labeledHeaderBtn,
                    {
                      borderColor: colors.lineStrong,
                      backgroundColor: colors.surface,
                    },
                    pressed && { opacity: 0.78 },
                    webPointer,
                  ]}
                >
                  <Feather name="image" size={13} color={colors.primaryStrong} />
                  <Text style={[ty.caption, { color: colors.ink, fontWeight: "600", fontSize: 12 }]}>
                    {SCENE_LABELS[backdropScene]}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                  hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                  onPress={() => setThemeMode(isDark ? "light" : "dark")}
                  style={({ pressed }) => [
                    styles.labeledHeaderBtn,
                    {
                      borderColor: colors.lineStrong,
                      backgroundColor: colors.surface,
                    },
                    pressed && { opacity: 0.78 },
                    webPointer,
                  ]}
                >
                  <Feather
                    name={isDark ? "sun" : "moon"}
                    size={13}
                    color={isDark ? colors.morningGold : colors.ink}
                  />
                  <Text style={[ty.caption, { color: colors.ink, fontWeight: "600", fontSize: 12 }]}>
                    {isDark ? "Light" : "Dark"}
                  </Text>
                </Pressable>
                {!showBack ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open Settings"
                    hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                    onPress={() => nav.navigate("Settings")}
                    style={({ pressed }) => [
                      styles.labeledHeaderBtn,
                      {
                        borderColor: colors.lineStrong,
                        backgroundColor: colors.surface,
                      },
                      pressed && { opacity: 0.78 },
                      webPointer,
                    ]}
                  >
                    <Feather name="sliders" size={13} color={colors.ink} />
                    <Text style={[ty.caption, { color: colors.ink, fontWeight: "600", fontSize: 12 }]}>
                      Settings
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            {/* Row 2: Full-width Title + Optional Right Action */}
            <View style={styles.headerRow}>
              <Row style={{ gap: t.space[8], flex: 1 }}>
                {showBack ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                    hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                    onPress={nav.goBack}
                    style={({ pressed }) => [
                      styles.labeledHeaderBtn,
                      {
                        borderColor: colors.lineStrong,
                        backgroundColor: colors.surface,
                      },
                      pressed && { opacity: 0.78 },
                      webPointer,
                    ]}
                  >
                    <Feather name="arrow-left" size={15} color={colors.ink} />
                    <Text style={[ty.caption, { color: colors.ink, fontWeight: "600" }]}>
                      Back
                    </Text>
                  </Pressable>
                ) : null}
                <Text style={[ty.display, { flexShrink: 1 }]} numberOfLines={1}>
                  {title}
                </Text>
              </Row>
              {rightAction}
            </View>
            {subtitle ? <Text style={ty.muted}>{subtitle}</Text> : null}
          </View>
          {/* Left-to-right Scroll Progress Hairline */}
          <View style={{ width: "100%", height: 2, backgroundColor: "transparent" }}>
            <Animated.View
              style={{
                height: 2,
                width: scrollAnimations.widthPct,
                backgroundColor: colors.primary,
                opacity: 0.78,
              }}
            />
          </View>
        </Animated.View>
        <OfflineBanner />
        <Animated.ScrollView
          ref={localScrollRef}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={scrollAnimations.onScroll}
        >
          <View style={styles.scrollInner}>{children}</View>
        </Animated.ScrollView>
        {bottomBar ? (
          <View
            style={[
              styles.bottomBarOuter,
              {
                borderTopColor: isDark
                  ? "rgba(255, 255, 255, 0.14)"
                  : "rgba(255, 255, 255, 0.65)",
                backgroundColor: isDark
                  ? "rgba(22, 20, 18, 0.74)"
                  : "rgba(250, 248, 244, 0.76)",
              },
              Platform.OS === "web" &&
                ({
                  backdropFilter: "blur(18px) saturate(155%)",
                  WebkitBackdropFilter: "blur(18px) saturate(155%)",
                } as ViewStyle),
            ]}
          >
            <View style={styles.bottomBarInner}>{bottomBar}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export interface ButtonProps {
  label: string;
  onPress: () => void;
  tone?: "primary" | "secondary" | "critical" | "ghost" | "accent" | "cyanOutline";
  size?: "sm" | "md";
  icon?: FeatherIconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  tone = "primary",
  size = "md",
  icon,
  disabled = false,
  style,
}: ButtonProps) {
  const { colors } = useAppTheme();

  let bg: string = colors.primary;
  let border: string = colors.primaryStrong;
  let textColor: string = colors.primaryOn;

  if (tone === "critical") {
    bg = colors.criticalSolid;
    border = colors.critical;
    textColor = "#FFFFFF";
  } else if (tone === "secondary") {
    bg = colors.surfaceRaised;
    border = colors.lineStrong;
    textColor = colors.ink;
  } else if (tone === "ghost") {
    bg = "transparent";
    border = colors.lineStrong;
    textColor = colors.inkMuted;
  } else if (tone === "accent") {
    bg = colors.accent;
    border = colors.accent;
    textColor = "#FFFFFF";
  } else if (tone === "cyanOutline") {
    bg = colors.primarySubtle;
    border = colors.primaryBorder;
    textColor = colors.primaryStrong;
  }

  if (disabled) {
    bg = colors.surfaceSilver;
    border = colors.line;
    textColor = colors.inkSubtle;
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={size === "sm" ? { top: 4, bottom: 4, left: 4, right: 4 } : undefined}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        size === "sm" && styles.buttonSm,
        {
          backgroundColor: bg,
          borderColor: border,
          opacity: disabled ? 0.55 : pressed ? 0.90 : 1,
          transform: [{ scale: !disabled && pressed ? 0.97 : 1 }],
        },
        Platform.OS === "web" &&
          ({
            transition: "transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease, box-shadow 200ms ease",
          } as ViewStyle),
        webPointer,
        style,
      ]}
    >
      {icon ? <Feather name={icon} size={size === "sm" ? 14 : 16} color={textColor} /> : null}
      <Text
        style={[
          styles.buttonLabel,
          size === "sm" && { fontSize: 13 },
          { color: textColor },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Chip({
  label,
  onPress,
  selected = false,
  icon,
  dotColor,
  style,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
  icon?: FeatherIconName;
  dotColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: colors.lineStrong,
          backgroundColor: colors.surfaceGlass,
        },
        Platform.OS === "web" &&
          ({
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
          } as ViewStyle),
        selected && {
          backgroundColor: colors.primarySubtle,
          borderColor: colors.primary,
        },
        pressed && { opacity: 0.82 },
        webPointer,
        style,
      ]}
    >
      {dotColor ? (
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: dotColor,
          }}
        />
      ) : null}
      {icon ? (
        <Feather
          name={icon}
          size={13}
          color={selected ? colors.primaryStrong : colors.inkMuted}
        />
      ) : null}
      <Text
        style={[
          styles.chipLabel,
          { color: colors.inkMuted },
          selected && { color: colors.primaryStrong, fontWeight: "700" },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function EmptyState({
  title,
  body,
  cta,
  onPress,
  icon = "inbox",
}: {
  title: string;
  body: string;
  cta: string;
  onPress: () => void;
  icon?: FeatherIconName;
}) {
  const { colors } = useAppTheme();
  const ty = useThemedType();
  return (
    <Card variant="cyan" style={{ alignItems: "flex-start" }}>
      <View
        style={[
          styles.emptyIconWrap,
          { backgroundColor: colors.primarySubtle, borderColor: colors.primaryBorder },
        ]}
      >
        <Feather name={icon} size={22} color={colors.primary} />
      </View>
      <Text style={ty.title}>{title}</Text>
      <Text style={ty.muted}>{body}</Text>
      <View style={{ marginTop: t.space[4], width: "100%" }}>
        <Button label={cta} icon="arrow-right" onPress={onPress} />
      </View>
    </Card>
  );
}

export type BadgeTone =
  | "default"
  | "primary"
  | "critical"
  | "review"
  | "success"
  | "accent"
  | "silver";

export function Badge({
  label,
  tone = "default",
  icon,
}: {
  label: string;
  tone?: BadgeTone;
  icon?: FeatherIconName;
}) {
  const { colors } = useAppTheme();
  const ty = useThemedType();

  let bg: string = colors.surfaceRaised;
  let border: string = colors.lineStrong;
  let text: string = colors.inkMuted;

  if (tone === "primary") {
    bg = colors.primarySubtle;
    border = colors.primaryBorder;
    text = colors.primaryStrong;
  } else if (tone === "critical") {
    bg = colors.criticalSubtle;
    border = colors.criticalBorder;
    text = colors.critical;
  } else if (tone === "review") {
    bg = colors.morningSubtle;
    border = colors.morningBorder;
    text = colors.review;
  } else if (tone === "success") {
    bg = colors.successSubtle;
    border = colors.successBorder;
    text = colors.success;
  } else if (tone === "accent") {
    bg = colors.accentSubtle;
    border = colors.accentBorder;
    text = colors.accent;
  } else if (tone === "silver") {
    bg = colors.surfaceSilver;
    border = colors.lineStrong;
    text = colors.inkMuted;
  }

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: t.space[8],
        paddingVertical: 4,
        borderRadius: t.radius.pill,
        backgroundColor: bg,
        borderWidth: 1,
        borderColor: border,
        alignSelf: "flex-start",
      }}
    >
      {icon ? <Feather name={icon} size={10} color={text} /> : null}
      <Text style={[ty.label, { color: text, fontSize: 10, letterSpacing: 0.6 }]}>{label}</Text>
    </View>
  );
}

export function StatTile({
  label,
  value,
  sublabel,
  tone = "default",
  icon,
}: {
  label: string;
  value: string;
  sublabel?: string;
  tone?: "default" | "cyan" | "success" | "review";
  icon?: FeatherIconName;
}) {
  const { colors } = useAppTheme();
  const ty = useThemedType();

  const accentColor =
    tone === "cyan"
      ? colors.primaryStrong
      : tone === "success"
      ? colors.success
      : tone === "review"
      ? colors.review
      : colors.ink;

  const tileBg =
    tone === "cyan"
      ? colors.primarySubtle
      : tone === "success"
      ? colors.successSubtle
      : colors.surfaceRaised;
  const tileBorder =
    tone === "cyan"
      ? colors.primaryBorder
      : tone === "success"
      ? colors.successBorder
      : colors.line;

  return (
    <View style={[styles.statTile, { backgroundColor: tileBg, borderColor: tileBorder }]}>
      <Row style={{ justifyContent: "space-between", gap: 4 }}>
        <Text style={[ty.label, { fontSize: 10 }]}>{label}</Text>
        {icon ? <Feather name={icon} size={13} color={accentColor} /> : null}
      </Row>
      <Text
        style={[
          ty.title,
          { color: accentColor, fontVariant: ["tabular-nums"] },
        ]}
      >
        {value}
      </Text>
      {sublabel ? <Text style={[ty.caption, { fontSize: 12 }]}>{sublabel}</Text> : null}
    </View>
  );
}

export const BRAND_LOGO_DARK = require("../../assets/brand/logo-dark.jpg");
export const BRAND_LOGO_LIGHT = require("../../assets/brand/logo-light.jpg");

export function BrandCrest({
  size = "md",
  showTagline = true,
}: {
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
}) {
  const { colors, resolved } = useAppTheme();
  const ty = useThemedType();
  const src = resolved === "dark" ? BRAND_LOGO_DARK : BRAND_LOGO_LIGHT;
  const imgSize = size === "lg" ? 132 : size === "md" ? 64 : 42;

  return (
    <Row style={{ gap: t.space[12], alignItems: "center" }}>
      <Image
        source={src}
        style={{
          width: imgSize,
          height: imgSize,
          borderRadius: size === "lg" ? 22 : 12,
          borderWidth: 1,
          borderColor: colors.lineStrong,
        }}
        resizeMode="cover"
        accessibilityLabel="Day-to-Dech logo"
      />
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={[
            ty.title,
            size === "lg" && { fontSize: 22 },
            size === "sm" && { fontSize: 16 },
          ]}
        >
          DAY-TO-DECH
        </Text>
        {showTagline ? (
          <Text
            style={[
              ty.label,
              { color: colors.primaryStrong, letterSpacing: 1.2 },
            ]}
          >
            One Life, One Ecosystem
          </Text>
        ) : null}
      </View>
    </Row>
  );
}

export function SectionTitle({
  title,
  icon,
  right,
}: {
  title: string;
  icon?: FeatherIconName;
  right?: ReactNode;
}) {
  const { colors } = useAppTheme();
  const ty = useThemedType();
  return (
    <Row style={{ justifyContent: "space-between", gap: t.space[8] }}>
      <Row style={{ gap: t.space[8], flex: 1 }}>
        {icon ? (
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: t.radius.pill,
              backgroundColor: colors.primarySubtle,
              borderWidth: 1,
              borderColor: colors.primaryBorder,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Feather name={icon} size={14} color={colors.primaryStrong} />
          </View>
        ) : null}
        <Text style={[ty.title, { fontSize: 18, lineHeight: 24, flexShrink: 1 }]}>{title}</Text>
      </Row>
      {right}
    </Row>
  );
}

export async function shareText(title: string, message: string): Promise<boolean> {
  try {
    const sharedNatively = await nativeShareText(title, `${title}\n\n${message}`);
    if (sharedNatively) return true;
    if (Platform.OS === "web" && typeof globalThis !== "undefined") {
      const nav = (globalThis as any).navigator;
      if (nav && typeof nav.share === "function") {
        await nav.share({ title, text: message });
        return true;
      }
      if (nav?.clipboard && typeof nav.clipboard.writeText === "function") {
        await nav.clipboard.writeText(`${title}\n\n${message}`);
        return true;
      }
    }
    await Share.share({ title, message: `${title}\n\n${message}` });
    return true;
  } catch {
    return false;
  }
}

export function OfflineBanner() {
  const { isOnline, isSlow, operationalMode } = useNetworkStatus();
  const { colors } = useAppTheme();
  const ty = useThemedType();
  const lastSyncSuccessAt = useAppStore((s) => s.lastSyncSuccessAt);
  const pendingCount = useAppStore((s) => s.syncQueue.length);

  if (isOnline && !isSlow && operationalMode !== "syncing") return null;

  const isOffline = operationalMode === "offline";
  const isSyncing = operationalMode === "syncing";
  const syncNote = lastSyncSuccessAt
    ? `Last sync: ${new Date(lastSyncSuccessAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })}`
    : "Saved in local IndexedDB / device store";

  return (
    <View
      accessibilityRole="alert"
      style={{
        paddingHorizontal: t.space[16],
        paddingVertical: t.space[8],
        backgroundColor: isOffline
          ? colors.criticalSubtle
          : isSyncing
          ? colors.successSubtle
          : colors.reviewSubtle,
        borderBottomWidth: 1,
        borderBottomColor: isOffline
          ? colors.criticalBorder
          : isSyncing
          ? colors.successBorder
          : colors.reviewBorder,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: t.space[8],
      }}
    >
      <Row style={{ gap: t.space[8], flex: 1 }}>
        <Feather
          name={isOffline ? "wifi-off" : isSyncing ? "refresh-cw" : "activity"}
          size={14}
          color={isOffline ? colors.critical : isSyncing ? colors.success : colors.review}
        />
        <Text
          style={[
            ty.caption,
            {
              color: colors.ink,
              fontWeight: "600",
              flex: 1,
            },
          ]}
          numberOfLines={2}
        >
          {isOffline
            ? `Offline mode · Drafts & journal preserved (${pendingCount} queued). ${syncNote}.`
            : isSyncing
            ? `Auto-sync active · Syncing ${pendingCount} pending changes safely...`
            : `Slow network detected (2G/3G) · Retries & timeouts adapted. ${syncNote}.`}
        </Text>
      </Row>
    </View>
  );
}
