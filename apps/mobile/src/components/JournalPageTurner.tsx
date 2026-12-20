import React, { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { tokens } from "@routine/shared";
import { useAppTheme, useThemedType } from "./ui";

export interface JournalPageDef {
  key: string;
  label: string;
  icon: React.ComponentProps<typeof Feather>["name"];
  render: () => ReactNode;
}

export function JournalPageTurner({
  pages,
  activePage,
  onChangePage,
}: {
  pages: JournalPageDef[];
  activePage: number;
  onChangePage: (index: number) => void;
}) {
  const { colors } = useAppTheme();
  const ty = useThemedType();
  const [reduceMotion, setReduceMotion] = useState(false);

  const flipAnim = useRef(new Animated.Value(0)).current;
  const directionRef = useRef<1 | -1>(1);
  const prevPageRef = useRef(activePage);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  useEffect(() => {
    if (prevPageRef.current === activePage) return;
    directionRef.current = activePage > prevPageRef.current ? 1 : -1;
    prevPageRef.current = activePage;

    if (reduceMotion) {
      flipAnim.setValue(0);
      return;
    }

    flipAnim.setValue(1);
    Animated.timing(flipAnim, {
      toValue: 0,
      duration: 380,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [activePage, flipAnim, reduceMotion]);

  const dir = directionRef.current;
  const current = pages[activePage] ?? pages[0];
  const hasPrev = activePage > 0;
  const hasNext = activePage < pages.length - 1;

  const flipStyles = useMemo(
    () => ({
      opacity: flipAnim.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [1, 0.72, 0.35],
      }),
      translateX: flipAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, dir * 32],
      }),
      rotateY: flipAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ["0deg", dir === 1 ? "-12deg" : "12deg"],
      }),
      scale: flipAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0.97],
      }),
      spineOpacity: flipAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 0.75],
      }),
    }),
    [dir, flipAnim],
  );

  return (
    <View style={{ gap: tokens.space[12] }}>
      {/* Book Chapter Ribbon */}
      <View
        style={[
          styles.chapterBar,
          {
            backgroundColor: colors.surface,
            borderColor: colors.line,
          },
        ]}
      >
        {pages.map((p, idx) => {
          const active = idx === activePage;
          return (
            <Pressable
              key={p.key}
              accessibilityRole="tab"
              accessibilityLabel={`Page ${idx + 1}: ${p.label}`}
              accessibilityState={{ selected: active }}
              onPress={() => onChangePage(idx)}
              style={({ pressed }) => [
                styles.chapterBtn,
                active && {
                  backgroundColor: colors.primarySubtle,
                  borderColor: colors.primaryBorder,
                },
                pressed && { opacity: 0.8 },
                Platform.OS === "web" && ({ cursor: "pointer" } as ViewStyle),
              ]}
            >
              <Feather
                name={p.icon}
                size={14}
                color={active ? colors.primaryStrong : colors.inkMuted}
              />
              <Text
                style={[
                  ty.caption,
                  {
                    fontWeight: active ? "700" : "600",
                    color: active ? colors.primaryStrong : colors.inkMuted,
                  },
                ]}
                numberOfLines={1}
              >
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 3D Perspective Page-Turn Leaf */}
      <View style={styles.pageStage}>
        <Animated.View
          style={{
            gap: tokens.space[16],
            opacity: flipStyles.opacity,
            transform: reduceMotion
              ? []
              : [
                  { perspective: 1100 },
                  { translateX: flipStyles.translateX },
                  { rotateY: flipStyles.rotateY },
                  { scale: flipStyles.scale },
                ],
          }}
        >
          {/* Binding Curl Shadow */}
          <Animated.View
            style={[
              styles.spineShadow,
              {
                backgroundColor: colors.silverGlow,
                opacity: flipStyles.spineOpacity,
              },
              { pointerEvents: "none" },
            ]}
          />
          {current.render()}
        </Animated.View>
      </View>

      {/* Page-Turn Footer Controls */}
      <View
        style={[
          styles.turnFooter,
          { backgroundColor: colors.surfaceRaised, borderColor: colors.lineStrong },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous journal page"
          disabled={!hasPrev}
          onPress={() => hasPrev && onChangePage(activePage - 1)}
          style={({ pressed }) => [
            styles.turnBtn,
            { opacity: !hasPrev ? 0.38 : pressed ? 0.75 : 1 },
            Platform.OS === "web" && ({ cursor: hasPrev ? "pointer" : "default" } as ViewStyle),
          ]}
        >
          <Feather name="chevron-left" size={16} color={colors.ink} />
          <Text style={[ty.caption, { fontWeight: "700", color: colors.ink }]}>Prev Page</Text>
        </Pressable>

        <Text style={[ty.label, { color: colors.inkSubtle }]}>
          Page {activePage + 1} of {pages.length}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next journal page"
          disabled={!hasNext}
          onPress={() => hasNext && onChangePage(activePage + 1)}
          style={({ pressed }) => [
            styles.turnBtn,
            { opacity: !hasNext ? 0.38 : pressed ? 0.75 : 1 },
            Platform.OS === "web" && ({ cursor: hasNext ? "pointer" : "default" } as ViewStyle),
          ]}
        >
          <Text style={[ty.caption, { fontWeight: "700", color: colors.primaryStrong }]}>
            Turn Page
          </Text>
          <Feather name="chevron-right" size={16} color={colors.primaryStrong} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chapterBar: {
    flexDirection: "row",
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  chapterBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: "transparent",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  pageStage: {
    position: "relative",
  },
  spineShadow: {
    position: "absolute",
    top: 8,
    bottom: 8,
    left: 0,
    width: 14,
    borderRadius: 8,
    zIndex: 5,
  },
  turnFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    paddingHorizontal: tokens.space[12],
    paddingVertical: 6,
  },
  turnBtn: {
    minHeight: 40,
    paddingHorizontal: tokens.space[8],
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
});
