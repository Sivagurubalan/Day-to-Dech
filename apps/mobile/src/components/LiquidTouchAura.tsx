import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAppTheme } from "./ui";

export interface LiquidTouchAuraHandle {
  movePointer: (x: number, y: number) => void;
  spawnBubble: (x: number, y: number, strength?: "tap" | "trail") => void;
  releasePointer: () => void;
}

interface BubbleParticle {
  id: number;
  x: number;
  y: number;
  size: number;
  driftX: number;
  tint: "cyan" | "silver" | "amber";
  progress: Animated.Value;
}

export const LiquidTouchAura = React.forwardRef<LiquidTouchAuraHandle, object>(
  function LiquidTouchAura(_props, ref) {
    const { resolved } = useAppTheme();
    const isDark = resolved === "dark";
    const [reduceMotion, setReduceMotion] = useState(false);
    const [bubbles, setBubbles] = useState<BubbleParticle[]>([]);

    const orbX = useRef(new Animated.Value(-240)).current;
    const orbY = useRef(new Animated.Value(-240)).current;
    const orbOpacity = useRef(new Animated.Value(0)).current;
    const orbScale = useRef(new Animated.Value(0.85)).current;

    const bubbleIdRef = useRef(1);
    const lastTrailRef = useRef(0);
    const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const springQueuedRef = useRef<{ x: number; y: number } | null>(null);
    const rafIdRef = useRef<number | null>(null);

    useEffect(() => {
      AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
      return () => {
        if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        if (rafIdRef.current !== null && typeof cancelAnimationFrame === "function") {
          cancelAnimationFrame(rafIdRef.current);
        }
      };
    }, []);

    const spawnBubble = useCallback(
      (x: number, y: number, strength: "tap" | "trail" = "tap") => {
        if (reduceMotion || !Number.isFinite(x) || !Number.isFinite(y)) return;
        const now = Date.now();
        if (strength === "trail" && now - lastTrailRef.current < 85) return;
        lastTrailRef.current = now;

        const id = bubbleIdRef.current++;
        const baseSize = strength === "tap" ? 42 + (id % 3) * 14 : 20 + (id % 3) * 8;
        const driftX = ((id % 5) - 2) * (strength === "tap" ? 10 : 6);
        const tints: Array<"cyan" | "silver" | "amber"> = ["cyan", "silver", "amber"];
        const tint = tints[id % tints.length];
        const progress = new Animated.Value(0);

        setBubbles((prev) => [...prev.slice(-9), { id, x, y, size: baseSize, driftX, tint, progress }]);

        Animated.timing(progress, {
          toValue: 1,
          duration: strength === "tap" ? 780 : 620,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }).start(() => {
          setBubbles((prev) => prev.filter((b) => b.id !== id));
        });
      },
      [reduceMotion],
    );

    const flushPointerMove = useCallback(
      (x: number, y: number) => {
        if (reduceMotion || !Number.isFinite(x) || !Number.isFinite(y)) return;
        if (hideTimerRef.current) {
          clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
        Animated.parallel([
          Animated.spring(orbX, {
            toValue: x - 110,
            tension: 88,
            friction: 13,
            useNativeDriver: false,
          }),
          Animated.spring(orbY, {
            toValue: y - 110,
            tension: 88,
            friction: 13,
            useNativeDriver: false,
          }),
          Animated.timing(orbOpacity, {
            toValue: 1,
            duration: 180,
            useNativeDriver: false,
          }),
          Animated.spring(orbScale, {
            toValue: 1,
            tension: 75,
            friction: 10,
            useNativeDriver: false,
          }),
        ]).start();
      },
      [orbOpacity, orbScale, orbX, orbY, reduceMotion],
    );

    const movePointer = useCallback(
      (x: number, y: number) => {
        if (reduceMotion || !Number.isFinite(x) || !Number.isFinite(y)) return;
        springQueuedRef.current = { x, y };
        if (rafIdRef.current !== null || typeof requestAnimationFrame !== "function") {
          if (typeof requestAnimationFrame !== "function") flushPointerMove(x, y);
          return;
        }
        rafIdRef.current = requestAnimationFrame(() => {
          rafIdRef.current = null;
          if (springQueuedRef.current) {
            flushPointerMove(springQueuedRef.current.x, springQueuedRef.current.y);
            springQueuedRef.current = null;
          }
        });
      },
      [flushPointerMove, reduceMotion],
    );

    const releasePointer = useCallback(() => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      hideTimerRef.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(orbOpacity, {
            toValue: 0,
            duration: 420,
            useNativeDriver: false,
          }),
          Animated.timing(orbScale, {
            toValue: 0.8,
            duration: 420,
            useNativeDriver: false,
          }),
        ]).start();
      }, 450);
    }, [orbOpacity, orbScale]);

    useImperativeHandle(
      ref,
      () => ({
        movePointer,
        spawnBubble,
        releasePointer,
      }),
      [movePointer, releasePointer, spawnBubble],
    );

    if (reduceMotion) return null;

    const webOrbFilter =
      Platform.OS === "web"
        ? ({
            filter: "blur(24px)",
            mixBlendMode: isDark ? "screen" : "normal",
          } as ViewStyle)
        : undefined;

    return (
      <View
        style={[StyleSheet.absoluteFill, { pointerEvents: "none", overflow: "hidden", zIndex: 40 }]}
      >
        {/* Liquid Cursor / Finger Follow Aura Blob */}
        <Animated.View
          style={[
            styles.liquidOrb,
            {
              opacity: orbOpacity,
              transform: [
                { translateX: orbX },
                { translateY: orbY },
                { scale: orbScale },
              ],
            },
            webOrbFilter,
          ]}
        >
          <LinearGradient
            colors={
              isDark
                ? [
                    "rgba(56, 189, 248, 0.30)",
                    "rgba(190, 232, 248, 0.16)",
                    "rgba(56, 189, 248, 0.0)",
                  ]
                : [
                    "rgba(14, 165, 233, 0.22)",
                    "rgba(180, 120, 74, 0.14)",
                    "rgba(14, 165, 233, 0.0)",
                  ]
            }
            start={{ x: 0.2, y: 0.2 }}
            end={{ x: 0.85, y: 0.85 }}
            style={styles.orbGradient}
          />
        </Animated.View>

        {/* Interactive Floating Glass Bubbles on Tap / Touch / Drag */}
        {bubbles.map((b) => {
          const scale = b.progress.interpolate({
            inputRange: [0, 0.45, 1],
            outputRange: [0.28, 1.18, 1.85],
          });
          const translateY = b.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, -38],
          });
          const translateX = b.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, b.driftX],
          });
          const opacity = b.progress.interpolate({
            inputRange: [0, 0.18, 0.72, 1],
            outputRange: [0.1, 0.9, 0.45, 0],
          });

          const palette =
            b.tint === "cyan"
              ? {
                  fill: isDark ? "rgba(56, 189, 248, 0.18)" : "rgba(14, 165, 233, 0.16)",
                  rim: isDark ? "rgba(125, 211, 252, 0.78)" : "rgba(56, 189, 248, 0.70)",
                }
              : b.tint === "amber"
              ? {
                  fill: isDark ? "rgba(217, 130, 94, 0.16)" : "rgba(180, 93, 59, 0.13)",
                  rim: isDark ? "rgba(244, 182, 146, 0.72)" : "rgba(198, 139, 60, 0.62)",
                }
              : {
                  fill: isDark ? "rgba(226, 232, 240, 0.15)" : "rgba(255, 255, 255, 0.42)",
                  rim: isDark ? "rgba(248, 250, 252, 0.72)" : "rgba(148, 163, 184, 0.68)",
                };

          return (
            <Animated.View
              key={b.id}
              style={[
                styles.bubble,
                {
                  left: b.x - b.size / 2,
                  top: b.y - b.size / 2,
                  width: b.size,
                  height: b.size,
                  borderRadius: b.size / 2,
                  backgroundColor: palette.fill,
                  borderColor: palette.rim,
                  opacity,
                  transform: [{ translateX }, { translateY }, { scale }],
                },
                Platform.OS === "web" &&
                  ({
                    backdropFilter: "blur(6px)",
                    WebkitBackdropFilter: "blur(6px)",
                    boxShadow: isDark
                      ? "inset 0 1px 6px rgba(255,255,255,0.45), 0 0 14px rgba(56,189,248,0.28)"
                      : "inset 0 2px 8px rgba(255,255,255,0.85), 0 2px 12px rgba(14,165,233,0.18)",
                  } as ViewStyle),
              ]}
            >
              {/* Crisp Specular Bubble Highlight */}
              <View
                style={{
                  position: "absolute",
                  top: Math.max(3, b.size * 0.14),
                  left: Math.max(4, b.size * 0.18),
                  width: Math.max(5, b.size * 0.28),
                  height: Math.max(3, b.size * 0.16),
                  borderRadius: 99,
                  backgroundColor: "rgba(255, 255, 255, 0.78)",
                  transform: [{ rotate: "-26deg" }],
                }}
              />
            </Animated.View>
          );
        })}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  liquidOrb: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
  },
  orbGradient: {
    width: "100%",
    height: "100%",
    borderRadius: 110,
  },
  bubble: {
    position: "absolute",
    borderWidth: 1.4,
  },
});
