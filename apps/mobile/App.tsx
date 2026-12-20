import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { getThemeColors } from "@routine/shared";
import { InteractiveBackdrop } from "./src/components/InteractiveBackdrop";
import { LiquidTouchAura, LiquidTouchAuraHandle } from "./src/components/LiquidTouchAura";
import { BrandCrest, Button, Card, FocusedInput, Row, ScrollContext, ThemeContext } from "./src/components/ui";
import { NavigationShell } from "./src/navigation/Navigation";
import { LoginDashboardScreen } from "./src/screens/LoginDashboardScreen";
import { hideNativeSplash, syncAndroidSystemChrome } from "./src/services/capacitorBridge";
import { onNetworkReconnect } from "./src/services/network";
import { useAppStore } from "./src/store/useAppStore";

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <View
          style={{
            flex: 1,
            backgroundColor: "#F7F4EE",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            gap: 12,
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", color: "#1C1917" }}>
            Day-to-Dech Recovery
          </Text>
          <Text style={{ fontSize: 13, color: "#57534E", textAlign: "center", maxWidth: 360 }}>
            {this.state.error.message || "Unexpected rendering issue."}
          </Text>
          <Pressable
            onPress={async () => {
              try {
                await useAppStore.getState().deleteAccountAndWipe();
              } catch {
                // ignore
              }
              if (typeof window !== "undefined") {
                try {
                  window.localStorage?.clear();
                } catch {
                  // ignore
                }
                window.location.reload();
              }
            }}
            style={{
              backgroundColor: "#B45D3B",
              paddingHorizontal: 18,
              paddingVertical: 10,
              borderRadius: 10,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontWeight: "700" }}>
              Reset Local Cache & Reload
            </Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const themeMode = useAppStore((s) => s.themeMode);
  const backdropScene = useAppStore((s) => s.backdropScene);
  const authSession = useAppStore((s) => s.authSession);
  const appLockEnabled = useAppStore((s) => s.appLockEnabled);
  const appLocked = useAppStore((s) => s.appLocked);
  const biometricLockEnabled = useAppStore((s) => s.biometricLockEnabled);
  const unlockAppWithBiometric = useAppStore((s) => s.unlockAppWithBiometric);
  const unlockAppWithVaultPin = useAppStore((s) => s.unlockAppWithVaultPin);
  const [lockPin, setLockPin] = useState("");
  const [lockError, setLockError] = useState<string | null>(null);
  const scrollY = useRef(new Animated.Value(0)).current;
  const pointerX = useRef(new Animated.Value(0)).current;
  const pointerY = useRef(new Animated.Value(0)).current;
  const rafRef = useRef<number | null>(null);
  const liquidAuraRef = useRef<LiquidTouchAuraHandle | null>(null);

  useEffect(() => {
    hideNativeSplash();
    if (
      Platform.OS === "web" &&
      typeof window !== "undefined"
    ) {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .register("/sw.js", { updateViaCache: "none" })
          .then((reg) => reg.update().catch(() => {}))
          .catch(() => {});
      }
      const href = window.location.href;
      if (
        href.includes("code=") ||
        href.includes("access_token=") ||
        href.includes("verify_token=") ||
        href.includes("token_hash=") ||
        href.includes("error=")
      ) {
        useAppStore
          .getState()
          .handleOAuthRedirectUrl(href)
          .then((res) => {
            if (res.handled && typeof window !== "undefined" && window.history?.replaceState) {
              window.history.replaceState({}, document.title, window.location.pathname || "/");
            }
          })
          .catch(() => {});
      }
    }

    let nativeUrlSub: { remove?: () => void } | null = null;
    import("@capacitor/app")
      .then(async ({ App: CapApp }) => {
        const launch = await CapApp.getLaunchUrl().catch(() => null);
        if (launch?.url) {
          useAppStore.getState().handleOAuthRedirectUrl(launch.url).catch(() => {});
        }
        nativeUrlSub = await CapApp.addListener("appUrlOpen", (event) => {
          if (event?.url) {
            useAppStore.getState().handleOAuthRedirectUrl(event.url).catch(() => {});
          }
        });
      })
      .catch(() => {});

    const unsubReconnect = onNetworkReconnect(() => {
      const state = useAppStore.getState();
      if (state.syncQueue.length > 0 && state.authSession) {
        state.flushQueueWithApi();
      }
      if (state.authSession) {
        state.syncNotificationsWithApi();
      }
    });
    return () => {
      unsubReconnect();
      nativeUrlSub?.remove?.();
      if (rafRef.current !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const resolvedTheme = themeMode === "system" ? "light" : themeMode;
  const colors = useMemo(() => getThemeColors(resolvedTheme), [resolvedTheme]);
  const isDark = resolvedTheme === "dark";

  useEffect(() => {
    syncAndroidSystemChrome(resolvedTheme);
  }, [resolvedTheme]);

  const themeCtx = useMemo(
    () => ({ mode: themeMode, resolved: resolvedTheme, colors }),
    [themeMode, resolvedTheme, colors],
  );

  const extractXY = (e: any): { x: number; y: number } | null => {
    const touch = e?.nativeEvent?.touches?.[0] ?? e?.touches?.[0];
    const x =
      touch?.pageX ??
      touch?.clientX ??
      e?.nativeEvent?.clientX ??
      e?.nativeEvent?.pageX ??
      e?.clientX;
    const y =
      touch?.pageY ??
      touch?.clientY ??
      e?.nativeEvent?.clientY ??
      e?.nativeEvent?.pageY ??
      e?.clientY;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  };

  const liquidInteractionHandlers = {
    onTouchStartCapture: (e: any) => {
      const pt = extractXY(e);
      if (!pt) return;
      liquidAuraRef.current?.movePointer(pt.x, pt.y);
      liquidAuraRef.current?.spawnBubble(pt.x, pt.y, "tap");
    },
    onTouchMoveCapture: (e: any) => {
      const pt = extractXY(e);
      if (!pt) return;
      liquidAuraRef.current?.movePointer(pt.x, pt.y);
      liquidAuraRef.current?.spawnBubble(pt.x, pt.y, "trail");
    },
    onTouchEndCapture: () => {
      liquidAuraRef.current?.releasePointer();
    },
    ...(Platform.OS === "web"
      ? ({
          onPointerDownCapture: (e: any) => {
            const pt = extractXY(e);
            if (!pt) return;
            liquidAuraRef.current?.movePointer(pt.x, pt.y);
            liquidAuraRef.current?.spawnBubble(pt.x, pt.y, "tap");
          },
          onMouseMove: (e: any) => {
            if (typeof window === "undefined") return;
            const pt = extractXY(e);
            if (!pt) return;
            liquidAuraRef.current?.movePointer(pt.x, pt.y);
            liquidAuraRef.current?.spawnBubble(pt.x, pt.y, "trail");
            const nx = Math.max(-1, Math.min(1, (pt.x / Math.max(1, window.innerWidth)) * 2 - 1));
            const ny = Math.max(-1, Math.min(1, (pt.y / Math.max(1, window.innerHeight)) * 2 - 1));
            if (rafRef.current !== null) return;
            rafRef.current = requestAnimationFrame(() => {
              rafRef.current = null;
              pointerX.setValue(nx);
              pointerY.setValue(ny);
            });
          },
          onMouseLeave: () => {
            liquidAuraRef.current?.releasePointer();
          },
        } as any)
      : {}),
  };

  return (
    <AppErrorBoundary>
      <ThemeContext.Provider value={themeCtx}>
        <ScrollContext.Provider value={scrollY}>
        <View style={[styles.container, { backgroundColor: colors.bg }]} {...liquidInteractionHandlers}>
          <InteractiveBackdrop
            scene={backdropScene}
            scrollY={scrollY}
            pointerX={pointerX}
            pointerY={pointerY}
          />
          <LiquidTouchAura ref={liquidAuraRef} />
          <StatusBar style={isDark ? "light" : "dark"} backgroundColor={colors.bg} />
          {!authSession ? (
            <LoginDashboardScreen />
          ) : appLockEnabled && appLocked ? (
            <View style={[styles.lockOverlay, { backgroundColor: colors.bg }]}>
              <Card variant="silver" style={{ width: "100%", maxWidth: 380, gap: 12 }}>
                <BrandCrest size="md" />
                <Text style={{ fontSize: 18, fontWeight: "700", color: colors.ink }}>
                  Day-to-Dech Locked
                </Text>
                <Text style={{ fontSize: 13, color: colors.inkMuted }}>
                  Verify your identity or enter your Vault PIN to access cached routines, emails, and notes.
                </Text>
                {biometricLockEnabled ? (
                  <Button
                    label="Unlock with Biometrics"
                    icon="shield"
                    tone="primary"
                    onPress={async () => {
                      const res = await unlockAppWithBiometric();
                      if (!res.ok) setLockError(res.error || "Biometric check failed");
                    }}
                  />
                ) : null}
                <Row style={{ gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <FocusedInput
                      value={lockPin}
                      onChangeText={(v) => {
                        setLockPin(v);
                        setLockError(null);
                      }}
                      placeholder="Vault PIN (default 2468)"
                      secureTextEntry
                      keyboardType="numeric"
                    />
                  </View>
                  <Button
                    label="Unlock"
                    tone="secondary"
                    onPress={() => {
                      if (unlockAppWithVaultPin(lockPin)) {
                        setLockPin("");
                        setLockError(null);
                      } else {
                        setLockError("Incorrect PIN.");
                      }
                    }}
                  />
                </Row>
                {lockError ? (
                  <Text style={{ fontSize: 12, color: colors.critical, fontWeight: "600" }}>
                    {lockError}
                  </Text>
                ) : null}
              </Card>
            </View>
          ) : (
            <NavigationShell />
          )}
        </View>
      </ScrollContext.Provider>
    </ThemeContext.Provider>
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: "hidden",
  },
  lockOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
});
