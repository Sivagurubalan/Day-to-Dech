import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  ImageSourcePropType,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BackdropScene } from "@routine/shared";
import { useAppTheme } from "./ui";

const BACKDROP_IMAGES: Record<Exclude<BackdropScene, "minimal">, ImageSourcePropType> = {
  hybrid: require("../../assets/backdrops/hybrid.jpg"),
  laptop: require("../../assets/backdrops/laptop.jpg"),
  nature: require("../../assets/backdrops/nature.jpg"),
};

export function InteractiveBackdrop({
  scene,
  scrollY,
  pointerX,
  pointerY,
}: {
  scene: BackdropScene;
  scrollY: Animated.Value;
  pointerX: Animated.Value;
  pointerY: Animated.Value;
}) {
  const { colors, resolved } = useAppTheme();
  const isDark = resolved === "dark";
  const [reduceMotion, setReduceMotion] = useState(false);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === "active");
  const driftAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AppState.addEventListener("change", (nextState) => {
      setIsAppActive(nextState === "active");
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (reduceMotion || scene === "minimal" || !isAppActive) {
      driftAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(driftAnim, {
          toValue: 1,
          duration: 6500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(driftAnim, {
          toValue: 0,
          duration: 6500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [driftAnim, isAppActive, reduceMotion, scene]);

  const animatedTransforms = useMemo(() => {
    const scrollTranslateY = scrollY.interpolate({
      inputRange: [0, 600],
      outputRange: [0, -30],
      extrapolate: "clamp",
    });
    const scrollScale = scrollY.interpolate({
      inputRange: [0, 600],
      outputRange: [1.06, 1.12],
      extrapolate: "clamp",
    });
    const driftTranslateX = driftAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [-7, 7],
    });
    const pointerShiftX = pointerX.interpolate({
      inputRange: [-1, 1],
      outputRange: [8, -8],
      extrapolate: "clamp",
    });
    const pointerShiftY = pointerY.interpolate({
      inputRange: [-1, 1],
      outputRange: [6, -6],
      extrapolate: "clamp",
    });
    return {
      scale: scrollScale,
      translateY: Animated.add(scrollTranslateY, pointerShiftY),
      translateX: Animated.add(driftTranslateX, pointerShiftX),
    };
  }, [driftAnim, pointerX, pointerY, scrollY]);

  if (scene === "minimal") {
    return (
      <LinearGradient
        colors={
          isDark
            ? ["rgba(23, 48, 107, 0.55)", "#070B16", "rgba(16, 42, 102, 0.50)"]
            : ["rgba(42, 95, 232, 0.12)", "#F3F6FD", "rgba(79, 141, 255, 0.10)"]
        }
        start={{ x: 0.1, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}
      />
    );
  }

  const imageSrc = BACKDROP_IMAGES[scene];

  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: "none", overflow: "hidden" }]}>
      <Animated.Image
        source={imageSrc}
        resizeMode="cover"
        style={[
          styles.backdropImg,
          {
            transform: reduceMotion
              ? [{ scale: 1.04 }]
              : [
                  { scale: animatedTransforms.scale },
                  { translateY: animatedTransforms.translateY },
                  { translateX: animatedTransforms.translateX },
                ],
          },
        ]}
      />
      <LinearGradient
        colors={
          isDark
            ? [
                "rgba(23, 48, 107, 0.72)",
                "rgba(7, 11, 22, 0.86)",
                "rgba(16, 42, 102, 0.78)",
              ]
            : [
                "rgba(243, 246, 253, 0.72)",
                "rgba(243, 246, 253, 0.80)",
                "rgba(235, 241, 252, 0.88)",
              ]
        }
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.95, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: colors.bg,
            opacity: Platform.OS === "web" ? 0.14 : 0.18,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdropImg: {
    width: "100%",
    height: "100%",
  },
});
