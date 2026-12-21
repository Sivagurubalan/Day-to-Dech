import React, { useEffect, useRef, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { LinearGradient } from "expo-linear-gradient";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  ImageSourcePropType,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { LocalNewsItem, tokens } from "@routine/shared";
import { pickOrCaptureReferencePhoto } from "../services/capacitorBridge";
import { useAppStore } from "../store/useAppStore";
import { getNewsEditorialImage } from "./newsAssets";
import { Badge, Button, FocusedInput, Row, useAppTheme, useThemedType } from "./ui";

export { getNewsEditorialImage };

export function JournalNewsReader({
  items,
  activeIndex,
  visible,
  onClose,
  onChangeIndex,
}: {
  items: LocalNewsItem[];
  activeIndex: number;
  visible: boolean;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
}) {
  const { colors, resolved } = useAppTheme();
  const ty = useThemedType();
  const isDark = resolved === "dark";

  const saveNewsToJournal = useAppStore((s) => s.saveNewsToJournal);
  const setNewsCustomImage = useAppStore((s) => s.setNewsCustomImage);
  const userReferenceImageUri = useAppStore((s) => s.userReferenceImageUri);
  const setUserReferenceImage = useAppStore((s) => s.setUserReferenceImage);

  const [reduceMotion, setReduceMotion] = useState(false);
  const [showPhotoInput, setShowPhotoInput] = useState(false);
  const [photoUriInput, setPhotoUriInput] = useState("");

  const ambientAnim = useRef(new Animated.Value(0)).current;
  const pageTurnAnim = useRef(new Animated.Value(0)).current;
  const turnDirRef = useRef<1 | -1>(1);
  const prevIndexRef = useRef(activeIndex);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  // Gentle ambient reading background animation
  useEffect(() => {
    if (!visible || reduceMotion) {
      ambientAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(ambientAnim, {
          toValue: 1,
          duration: 4200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
        Animated.timing(ambientAnim, {
          toValue: 0,
          duration: 4200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== "web",
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [ambientAnim, reduceMotion, visible]);

  // Page-turn transition when flipping between news articles
  useEffect(() => {
    if (prevIndexRef.current === activeIndex) return;
    turnDirRef.current = activeIndex > prevIndexRef.current ? 1 : -1;
    prevIndexRef.current = activeIndex;
    if (reduceMotion) {
      pageTurnAnim.setValue(0);
      return;
    }
    pageTurnAnim.setValue(1);
    Animated.timing(pageTurnAnim, {
      toValue: 0,
      duration: 340,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [activeIndex, pageTurnAnim, reduceMotion]);

  const item = items[activeIndex];
  if (!item) return null;

  const hasPrev = activeIndex > 0;
  const hasNext = activeIndex < items.length - 1;
  const dir = turnDirRef.current;

  const handleApplyPhoto = () => {
    const clean = photoUriInput.trim();
    if (!clean) return;
    setNewsCustomImage(item.id, clean);
    setUserReferenceImage(clean);
    setShowPhotoInput(false);
    setPhotoUriInput("");
  };

  const handleNativeOrWebPick = async (source: "camera" | "gallery") => {
    const res = await pickOrCaptureReferencePhoto(source);
    if (res.ok && res.dataUrl) {
      setNewsCustomImage(item.id, res.dataUrl);
      setUserReferenceImage(res.dataUrl);
      setShowPhotoInput(false);
    }
  };

  const activeImageSource = getNewsEditorialImage(
    item.imageKey,
    item.customImageUri ?? userReferenceImageUri,
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.readerRoot, { backgroundColor: colors.bg }]}>
        {/* Animated Atmospheric Reading Background */}
        <LinearGradient
          colors={
            isDark
              ? ["#141210", "#1E1915", "#121110"]
              : ["#FAF6EE", "#F3EBE0", "#F7F4EE"]
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}
        />
        <Animated.View
          style={[
            styles.ambientOrbTop,
            {
              backgroundColor: isDark
                ? "rgba(217, 130, 94, 0.14)"
                : "rgba(198, 139, 60, 0.16)",
              transform: [
                {
                  translateY: ambientAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 18],
                  }),
                },
                {
                  scale: ambientAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.08],
                  }),
                },
              ],
            },
            { pointerEvents: "none" },
          ]}
        />
        <Animated.View
          style={[
            styles.ambientOrbBottom,
            {
              backgroundColor: isDark
                ? "rgba(104, 159, 132, 0.12)"
                : "rgba(63, 98, 81, 0.12)",
              transform: [
                {
                  translateY: ambientAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -16],
                  }),
                },
              ],
            },
            { pointerEvents: "none" },
          ]}
        />

        {/* Reader Header */}
        <View style={[styles.readerHeader, { borderBottomColor: colors.line }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close news reader"
            onPress={onClose}
            style={({ pressed }) => [
              styles.headerPill,
              { backgroundColor: colors.surface, borderColor: colors.lineStrong },
              pressed && { opacity: 0.78 },
              Platform.OS === "web" && ({ cursor: "pointer" } as ViewStyle),
            ]}
          >
            <Feather name="x" size={16} color={colors.ink} />
            <Text style={[ty.caption, { fontWeight: "700", color: colors.ink }]}>Close</Text>
          </Pressable>

          <Text style={[ty.label, { color: colors.primaryStrong }]}>
            {item.scope === "nearby" ? "Nearby Edition" : "District Edition"} · {activeIndex + 1}/
            {items.length}
          </Text>

          <Button
            label={item.savedToJournal ? "Saved" : "Journal It"}
            icon={item.savedToJournal ? "check" : "bookmark"}
            tone={item.savedToJournal ? "accent" : "primary"}
            size="sm"
            onPress={() => saveNewsToJournal(item.id)}
          />
        </View>

        {/* Page-Turnable Reading Sheet */}
        <ScrollView contentContainerStyle={styles.readerScroll} showsVerticalScrollIndicator={false}>
          <Animated.View
            style={[
              styles.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.lineStrong,
                opacity: pageTurnAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.4],
                }),
                transform: [
                  { perspective: 1000 },
                  {
                    translateX: pageTurnAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, dir * 28],
                    }),
                  },
                  {
                    rotateY: pageTurnAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["0deg", dir === 1 ? "-10deg" : "10deg"],
                    }),
                  },
                ],
              },
            ]}
          >
            {/* Reference Picture Frame */}
            <View style={[styles.imageFrame, { borderColor: colors.line }]}>
              <Image
                source={activeImageSource}
                style={styles.heroImage}
                resizeMode="cover"
                accessibilityLabel={`Reference picture for ${item.title}`}
              />
              <View style={styles.imageOverlayRow}>
                <Badge
                  label={item.customImageUri || userReferenceImageUri ? "YOUR REFERENCE PHOTO" : "EDITORIAL PLATE"}
                  tone="primary"
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Customize reference picture"
                  onPress={() => setShowPhotoInput(!showPhotoInput)}
                  style={({ pressed }) => [
                    styles.photoBtn,
                    {
                      backgroundColor: "rgba(6, 10, 22, 0.82)",
                      borderColor: "rgba(255, 255, 255, 0.28)",
                    },
                    pressed && { opacity: 0.8 },
                    Platform.OS === "web" && ({ cursor: "pointer" } as ViewStyle),
                  ]}
                >
                  <Feather name="image" size={13} color="#EEF2FB" />
                  <Text style={[ty.caption, { fontWeight: "700", color: "#EEF2FB" }]}>
                    My Reference Pic
                  </Text>
                </Pressable>
              </View>
            </View>

            {showPhotoInput ? (
              <View
                style={[
                  styles.photoEditor,
                  { backgroundColor: colors.surfaceRaised, borderColor: colors.lineStrong },
                ]}
              >
                <Text style={[ty.subtitle, { fontSize: 15 }]}>
                  Use Your Own Reference Picture
                </Text>
                <Text style={ty.caption}>
                  Capture from camera, pick from gallery, or paste an image URL to personalize your
                  journal reading plate:
                </Text>
                <Row style={{ gap: tokens.space[8] }}>
                  <Button
                    label="Camera"
                    icon="camera"
                    tone="cyanOutline"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => handleNativeOrWebPick("camera")}
                  />
                  <Button
                    label="Gallery"
                    icon="image"
                    tone="cyanOutline"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => handleNativeOrWebPick("gallery")}
                  />
                </Row>
                <FocusedInput
                  value={photoUriInput}
                  onChangeText={setPhotoUriInput}
                  placeholder="Or paste image URL (https://...)"
                />
                <Row style={{ gap: tokens.space[8] }}>
                  <Button
                    label="Reset Default"
                    tone="ghost"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => {
                      setNewsCustomImage(item.id, null);
                      setUserReferenceImage(null);
                      setShowPhotoInput(false);
                    }}
                  />
                  <Button
                    label="Apply Photo"
                    icon="check"
                    size="sm"
                    disabled={!photoUriInput.trim()}
                    style={{ flex: 1 }}
                    onPress={handleApplyPhoto}
                  />
                </Row>
              </View>
            ) : null}

            <Row style={{ gap: tokens.space[8] }}>
              <Badge
                label={item.scope === "nearby" ? "NEARBY" : "DISTRICT"}
                tone={item.scope === "nearby" ? "primary" : "accent"}
              />
              <Badge label={item.category.toUpperCase()} tone="silver" />
              {typeof item.distanceKm === "number" ? (
                <Badge label={`${item.distanceKm.toFixed(1)} KM AWAY`} tone="review" />
              ) : null}
            </Row>

            <Text style={ty.display}>{item.title}</Text>
            <Text style={[ty.caption, { fontWeight: "600", color: colors.primaryStrong }]}>
              {item.source} · {item.locationLabel} ·{" "}
              {new Date(item.publishedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Text>

            <View style={[styles.divider, { backgroundColor: colors.line }]} />

            <Text style={[ty.body, { fontSize: 16, lineHeight: 26 }]}>{item.body}</Text>
          </Animated.View>
        </ScrollView>

        {/* Bottom Page-Turn Controls */}
        <View
          style={[
            styles.readerFooter,
            { backgroundColor: colors.bgElevated, borderTopColor: colors.line },
          ]}
        >
          <Button
            label="Prev Story"
            icon="chevron-left"
            tone="secondary"
            size="sm"
            disabled={!hasPrev}
            style={{ flex: 1 }}
            onPress={() => hasPrev && onChangeIndex(activeIndex - 1)}
          />
          <Button
            label="Next Page"
            icon="chevron-right"
            tone="primary"
            size="sm"
            disabled={!hasNext}
            style={{ flex: 1 }}
            onPress={() => hasNext && onChangeIndex(activeIndex + 1)}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  readerRoot: {
    flex: 1,
    position: "relative",
    overflow: "hidden",
  },
  ambientOrbTop: {
    position: "absolute",
    top: -60,
    right: -40,
    width: 240,
    height: 240,
    borderRadius: 120,
  },
  ambientOrbBottom: {
    position: "absolute",
    bottom: 20,
    left: -60,
    width: 260,
    height: 260,
    borderRadius: 130,
  },
  readerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: tokens.space[16],
    paddingVertical: tokens.space[12],
    borderBottomWidth: 1,
    gap: tokens.space[8],
  },
  headerPill: {
    minHeight: 40,
    paddingHorizontal: tokens.space[12],
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  readerScroll: {
    padding: tokens.space[16],
    paddingBottom: tokens.space[32],
    alignItems: "center",
  },
  sheet: {
    width: "100%",
    maxWidth: 640,
    borderRadius: tokens.radius.xl,
    borderWidth: 1,
    padding: tokens.space[20],
    gap: tokens.space[12],
  },
  imageFrame: {
    position: "relative",
    borderRadius: tokens.radius.lg,
    overflow: "hidden",
    borderWidth: 1,
    height: 210,
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  imageOverlayRow: {
    position: "absolute",
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  photoBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  photoEditor: {
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    gap: tokens.space[8],
  },
  divider: {
    height: 1,
    marginVertical: tokens.space[4],
  },
  readerFooter: {
    flexDirection: "row",
    gap: tokens.space[12],
    paddingHorizontal: tokens.space[16],
    paddingVertical: tokens.space[12],
    borderTopWidth: 1,
  },
});
