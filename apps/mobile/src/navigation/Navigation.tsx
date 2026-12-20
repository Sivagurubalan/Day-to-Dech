import React, { lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  BackHandler,
  Easing,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { BlurView } from "expo-blur";
import { tokens } from "@routine/shared";
import { FeatherIconName, NavigationContext, ScrollContext, useAppTheme } from "../components/ui";
import { registerAndroidPushNotifications } from "../services/capacitorBridge";
import { TodayScreen } from "../screens/TodayScreen";
import { useAppStore } from "../store/useAppStore";
import { routeFromDeepLink, TabKey } from "./routes";

export { routeFromDeepLink, TabKey };

class TabErrorBoundary extends React.Component<
  { children: React.ReactNode; onReset: () => void },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; onReset: () => void }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
          <Text style={{ fontSize: 16, fontWeight: "700" }}>Could not load this screen</Text>
          <Pressable
            onPress={() => {
              this.setState({ hasError: false });
              this.props.onReset();
            }}
            style={{ backgroundColor: "#B45D3B", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 }}
          >
            <Text style={{ color: "#FFFFFF", fontWeight: "600" }}>Return Home</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

const ServicesScreen = lazy(() =>
  import("../screens/ServicesScreen").then((module) => ({ default: module.ServicesScreen })),
);
const AlertsScreen = lazy(() =>
  import("../screens/AlertsScreen").then((module) => ({ default: module.AlertsScreen })),
);
const InboxScreen = lazy(() =>
  import("../screens/InboxScreen").then((module) => ({ default: module.InboxScreen })),
);
const QueriesScreen = lazy(() =>
  import("../screens/QueriesScreen").then((module) => ({ default: module.QueriesScreen })),
);
const CompanionScreen = lazy(() =>
  import("../screens/CompanionScreen").then((module) => ({ default: module.CompanionScreen })),
);
const HabitsScreen = lazy(() =>
  import("../screens/HabitsScreen").then((module) => ({ default: module.HabitsScreen })),
);
const InsightsScreen = lazy(() =>
  import("../screens/InsightsScreen").then((module) => ({ default: module.InsightsScreen })),
);
const SettingsScreen = lazy(() =>
  import("../screens/SettingsScreen").then((module) => ({ default: module.SettingsScreen })),
);

interface TabItem {
  key: TabKey;
  label: string;
  icon: FeatherIconName;
}

// Services is positioned as the LAST page in the navigation bar
const BOTTOM_TABS: TabItem[] = [
  { key: "Today", label: "Home", icon: "home" },
  { key: "AI Inbox", label: "Inbox", icon: "inbox" },
  { key: "Queries", label: "Queries", icon: "search" },
  { key: "Companion", label: "Companion", icon: "message-circle" },
  { key: "Alerts", label: "Alerts", icon: "bell" },
  { key: "Services", label: "Services", icon: "grid" },
];

export function NavigationShell() {
  const { colors, resolved } = useAppTheme();
  const scrollY = useContext(ScrollContext);
  const isDark = resolved === "dark";
  const [activeTab, setActiveTab] = useState<TabKey>("Today");
  const [lastTab, setLastTab] = useState<TabKey>("Today");
  const [reduceMotion, setReduceMotion] = useState(false);

  const pageAnim = useRef(new Animated.Value(1)).current;
  const dirRef = useRef<1 | -1>(1);
  const prevTabRef = useRef<TabKey>("Today");

  const events = useAppStore((s) => s.events);
  const emails = useAppStore((s) => s.emails);
  const vaultLocked = useAppStore((s) => s.emailVault.locked);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  const navigate = useCallback(
    (next: string) => {
      const target = next as TabKey;
      if (target === activeTab) return;
      if (activeTab !== "Settings" && activeTab !== "Habits" && activeTab !== "Insights") {
        setLastTab(activeTab);
      }
      const prevIdx = BOTTOM_TABS.findIndex((t) => t.key === activeTab);
      const nextIdx = BOTTOM_TABS.findIndex((t) => t.key === target);
      if (prevIdx !== -1 && nextIdx !== -1) {
        dirRef.current = nextIdx >= prevIdx ? 1 : -1;
      } else {
        dirRef.current = 1;
      }
      prevTabRef.current = activeTab;
      setActiveTab(target);
    },
    [activeTab],
  );

  const goBack = useCallback(() => {
    dirRef.current = -1;
    setActiveTab(lastTab || "Today");
  }, [lastTab]);

  // Handle Android hardware back button cleanly across tabs and secondary screens
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (activeTab === "Settings" || activeTab === "Habits" || activeTab === "Insights") {
        goBack();
        return true;
      }
      if (activeTab !== "Today") {
        navigate("Today");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeTab, goBack, navigate]);

  // Support daytodech:// deep links on cold launch and foreground resume
  useEffect(() => {
    let mounted = true;
    Linking.getInitialURL()
      .then((initial) => {
        if (!mounted || !initial) return;
        const tab = routeFromDeepLink(initial);
        if (tab) setActiveTab(tab);
      })
      .catch(() => {});

    const sub = Linking.addEventListener("url", ({ url }) => {
      const tab = routeFromDeepLink(url);
      if (tab) navigate(tab);
    });
    return () => {
      mounted = false;
      sub.remove();
    };
  }, [navigate]);

  // Capacitor Android hardware back button, deep links, background lock & push notifications
  useEffect(() => {
    let cleanupFns: Array<() => void> = [];
    let active = true;

    import("@capacitor/app")
      .then(async ({ App: CapApp }) => {
        if (!active) return;
        const backSub = await CapApp.addListener("backButton", () => {
          if (activeTab === "Settings" || activeTab === "Habits" || activeTab === "Insights") {
            goBack();
          } else if (activeTab !== "Today") {
            navigate("Today");
          } else {
            CapApp.minimizeApp().catch(() => {});
          }
        });
        const urlSub = await CapApp.addListener("appUrlOpen", (event) => {
          const tab = event?.url ? routeFromDeepLink(event.url) : null;
          if (tab) navigate(tab);
        });
        const stateSub = await CapApp.addListener("appStateChange", ({ isActive }) => {
          const st = useAppStore.getState();
          if (!isActive && st.appLockEnabled) {
            st.lockApp();
          }
          if (isActive && st.authSession) {
            const expMs = new Date(st.authSession.expiresAt).getTime();
            if (expMs - Date.now() < 60_000) {
              st.refreshAuthSession();
            }
          }
        });
        cleanupFns.push(
          () => backSub.remove(),
          () => urlSub.remove(),
          () => stateSub.remove(),
        );
      })
      .catch(() => {});

    registerAndroidPushNotifications({
      onToken: (token) => {
        useAppStore.getState().setFcmToken(token);
      },
      onReceive: (notif) => {
        useAppStore.getState().pushNotificationRecord({
          title: notif.title,
          body: notif.body,
          category: (notif.category as any) || "account",
          priority: "important",
          deepLink: notif.deepLink ?? "daytodech://alerts",
        });
      },
      onAction: (deepLink) => {
        const tab = routeFromDeepLink(deepLink);
        if (tab) navigate(tab);
      },
    }).catch(() => {});

    return () => {
      active = false;
      cleanupFns.forEach((fn) => {
        try {
          fn();
        } catch {
          // ignore
        }
      });
    };
  }, [activeTab, goBack, navigate]);

  useEffect(() => {
    scrollY.setValue(0);
    if (reduceMotion) {
      pageAnim.setValue(1);
      return;
    }
    pageAnim.setValue(0);
    Animated.timing(pageAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [activeTab, pageAnim, reduceMotion, scrollY]);

  const pendingAlertsCount = useMemo(() => events.filter((e) => !e.choice).length, [events]);
  const importantEmailCount = useMemo(
    () => emails.filter((m) => m.isImportant || m.needsReview).length,
    [emails],
  );

  const navValue = useMemo(
    () => ({ activeTab, navigate, goBack }),
    [activeTab, navigate, goBack],
  );

  const dir = dirRef.current;

  const pageTransitionStyles = useMemo(
    () => ({
      opacity: pageAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0.25, 1],
      }),
      translateX: pageAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [dir * 26, 0],
      }),
      translateY: pageAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [10, 0],
      }),
      scale: pageAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0.985, 1],
      }),
    }),
    [dir, pageAnim],
  );

  return (
    <NavigationContext.Provider value={navValue}>
      <SafeAreaView style={styles.container}>
        <View style={styles.content}>
          <TabErrorBoundary onReset={() => navigate("Today")}>
            <Suspense
              fallback={
                <View style={[styles.loading, { backgroundColor: colors.bg }]}>
                  <ActivityIndicator color={colors.primary} size="large" />
                </View>
              }
            >
              <Animated.View
                key={activeTab}
                style={[
                  styles.screenTransition,
                  {
                    opacity: pageTransitionStyles.opacity,
                    transform: reduceMotion
                      ? []
                      : [
                          { translateX: pageTransitionStyles.translateX },
                          { translateY: pageTransitionStyles.translateY },
                          { scale: pageTransitionStyles.scale },
                        ],
                  },
                ]}
              >
                {activeTab === "Today" && <TodayScreen onNavigate={navigate} />}
                {activeTab === "Services" && <ServicesScreen />}
                {activeTab === "Alerts" && <AlertsScreen />}
                {activeTab === "AI Inbox" && <InboxScreen />}
                {activeTab === "Queries" && <QueriesScreen />}
                {activeTab === "Companion" && <CompanionScreen />}
                {activeTab === "Habits" && <HabitsScreen />}
                {activeTab === "Insights" && <InsightsScreen />}
                {activeTab === "Settings" && <SettingsScreen />}
              </Animated.View>
            </Suspense>
          </TabErrorBoundary>
        </View>

        <View
          style={[
            styles.tabBarOuter,
            {
              backgroundColor: isDark
                ? "rgba(22, 20, 18, 0.68)"
                : "rgba(255, 255, 255, 0.66)",
              borderColor: isDark
                ? "rgba(255, 255, 255, 0.15)"
                : "rgba(255, 255, 255, 0.78)",
            },
            Platform.OS === "web" &&
              ({
                backdropFilter: "blur(22px) saturate(165%)",
                WebkitBackdropFilter: "blur(22px) saturate(165%)",
                boxShadow: isDark
                  ? "0 10px 32px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.12)"
                  : "0 10px 32px rgba(72, 60, 44, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.85)",
              } as ViewStyle),
          ]}
        >
          <BlurView intensity={58} tint={isDark ? "dark" : "light"} style={StyleSheet.absoluteFill} />
          <View style={styles.tabBarInner}>
            {BOTTOM_TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              let badgeCount = 0;
              if (tab.key === "Alerts") badgeCount = pendingAlertsCount;
              if (tab.key === "AI Inbox") badgeCount = importantEmailCount;

              return (
                <Pressable
                  key={tab.key}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.label}
                  accessibilityState={{ selected: isActive }}
                  onPress={() => navigate(tab.key)}
                  style={({ pressed }) => [
                    styles.tabButton,
                    Platform.OS === "web" && ({ cursor: "pointer" } as ViewStyle),
                    pressed && { opacity: 0.78 },
                  ]}
                >
                  <View
                    style={[
                      styles.iconPill,
                      isActive && {
                        backgroundColor: isDark
                          ? "rgba(217, 134, 96, 0.22)"
                          : "rgba(180, 93, 59, 0.14)",
                        borderWidth: 1,
                        borderColor: isDark
                          ? "rgba(217, 134, 96, 0.45)"
                          : "rgba(180, 93, 59, 0.34)",
                      },
                    ]}
                  >
                    <Feather
                      name={tab.icon}
                      size={18}
                      color={isActive ? colors.primaryStrong : colors.inkMuted}
                    />
                    {tab.key === "AI Inbox" && vaultLocked ? (
                      <View
                        style={[
                          styles.lockDot,
                          { backgroundColor: colors.ink, borderColor: colors.bgElevated },
                        ]}
                      >
                        <Feather name="lock" size={8} color={colors.bg} />
                      </View>
                    ) : badgeCount > 0 ? (
                      <View
                        style={[
                          styles.badgeDot,
                          { borderColor: colors.bgElevated },
                          tab.key === "Alerts" && { backgroundColor: colors.criticalSolid },
                          tab.key === "AI Inbox" && { backgroundColor: colors.primary },
                        ]}
                      >
                        <Text style={[styles.badgeText, { color: "#FFFFFF" }]}>
                          {badgeCount > 9 ? "9+" : badgeCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.tabLabel,
                      {
                        color: isActive ? colors.primaryStrong : colors.inkMuted,
                        fontWeight: isActive ? "700" : "600",
                      },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </SafeAreaView>
    </NavigationContext.Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  content: {
    flex: 1,
  },
  screenTransition: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tabBarOuter: {
    position: "relative",
    width: "95%",
    maxWidth: 640,
    alignSelf: "center",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 24,
    marginBottom: tokens.space[8],
    paddingVertical: tokens.space[8],
    paddingHorizontal: tokens.space[8],
    overflow: "hidden",
  },
  tabBarInner: {
    flexDirection: "row",
    width: "100%",
    maxWidth: 660,
    alignItems: "center",
    justifyContent: "space-between",
  },
  tabButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    gap: 3,
  },
  iconPill: {
    position: "relative",
    width: 42,
    height: 28,
    borderRadius: tokens.radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  tabLabel: {
    fontSize: 10.5,
    letterSpacing: 0.1,
  },
  badgeDot: {
    position: "absolute",
    top: -3,
    right: 2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderWidth: 1.5,
  },
  lockDot: {
    position: "absolute",
    top: -3,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: "800",
  },
});
