import React, { useEffect, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { StyleSheet, Text, View } from "react-native";
import { tokens } from "@routine/shared";
import { useAppStore } from "../store/useAppStore";
import {
  Badge,
  Button,
  Card,
  FocusedInput,
  Row,
  SectionTitle,
  useAppTheme,
  useThemedType,
} from "./ui";

export function LocationPromptCard({
  compact = false,
  onStatus,
}: {
  compact?: boolean;
  onStatus?: (msg: string) => void;
}) {
  const { colors } = useAppTheme();
  const ty = useThemedType();
  const userLocation = useAppStore((s) => s.userLocation);
  const saveUserLocation = useAppStore((s) => s.saveUserLocation);
  const detectGpsLocation = useAppStore((s) => s.detectGpsLocation);

  const hasAddress = Boolean(userLocation.city.trim() || userLocation.district.trim());
  const [editing, setEditing] = useState(!hasAddress);
  const [street, setStreet] = useState(userLocation.streetAddress);
  const [neighborhood, setNeighborhood] = useState(userLocation.neighborhood);
  const [city, setCity] = useState(userLocation.city);
  const [district, setDistrict] = useState(userLocation.district);
  const [stateName, setStateName] = useState(userLocation.state);
  const [detecting, setDetecting] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);

  useEffect(() => {
    setStreet(userLocation.streetAddress);
    setNeighborhood(userLocation.neighborhood);
    setCity(userLocation.city);
    setDistrict(userLocation.district);
    setStateName(userLocation.state);
  }, [userLocation]);

  const handleUseGps = async () => {
    setDetecting(true);
    setGpsFeedback(null);
    try {
      const res = await detectGpsLocation();
      setGpsFeedback(res.message);
      onStatus?.(res.message);
      if (res.ok) setEditing(false);
    } finally {
      setDetecting(false);
    }
  };

  const handleSaveAddress = async () => {
    if (!city.trim() && !district.trim() && !neighborhood.trim()) return;
    await saveUserLocation({
      streetAddress: street.trim(),
      neighborhood: neighborhood.trim() || city.trim(),
      city: city.trim() || district.trim(),
      district: district.trim() || city.trim(),
      state: stateName.trim() || "Local Region",
    });
    setEditing(false);
    const label = `${neighborhood.trim() || city.trim()} · ${district.trim() || city.trim()}`;
    setGpsFeedback(`Address updated for ${label}`);
    onStatus?.(`Local & district news updated for ${label}`);
  };

  if (compact && hasAddress && !editing) {
    return (
      <Card variant="silver">
        <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
          <Row style={{ gap: tokens.space[8], flex: 1 }}>
            <Feather name="map-pin" size={16} color={colors.primaryStrong} />
            <View style={{ flex: 1 }}>
              <Text style={[ty.body, { fontWeight: "700" }]} numberOfLines={1}>
                {userLocation.neighborhood || userLocation.city} · {userLocation.district}
              </Text>
              <Text style={ty.caption} numberOfLines={1}>
                {userLocation.gpsEnabled && typeof userLocation.latitude === "number"
                  ? `GPS Active (${userLocation.latitude.toFixed(3)}, ${userLocation.longitude?.toFixed(3)})`
                  : userLocation.streetAddress || `${userLocation.city}, ${userLocation.state}`}
              </Text>
            </View>
          </Row>
          <Button
            label="Change"
            icon="edit-2"
            tone="secondary"
            size="sm"
            onPress={() => setEditing(true)}
          />
        </Row>
      </Card>
    );
  }

  return (
    <Card variant="cyan">
      <SectionTitle
        title={hasAddress ? "Your Address & GPS Access" : "Where are you reading from?"}
        icon="map-pin"
        right={
          <Badge
            label={
              userLocation.permissionStatus === "granted"
                ? "GPS GRANTED"
                : userLocation.permissionStatus === "denied"
                ? "GPS DENIED"
                : "LOCATION"
            }
            tone={userLocation.permissionStatus === "granted" ? "success" : "review"}
          />
        }
      />
      <Text style={ty.caption}>
        Share your address or enable GPS access so your journal brings accurate nearby & district
        news right to your morning and evening pages.
      </Text>

      <Button
        label={detecting ? "Acquiring GPS Fix..." : "Use Current GPS Location"}
        icon="navigation"
        tone="primary"
        disabled={detecting}
        onPress={handleUseGps}
      />

      {gpsFeedback ? (
        <View
          style={[
            styles.feedbackBox,
            { backgroundColor: colors.surface, borderColor: colors.lineStrong },
          ]}
        >
          <Feather name="compass" size={14} color={colors.primaryStrong} />
          <Text style={[ty.caption, { color: colors.ink, flex: 1 }]}>{gpsFeedback}</Text>
        </View>
      ) : null}

      <View style={{ gap: tokens.space[8] }}>
        <Text style={ty.label}>Or Enter Your Address</Text>
        <FocusedInput
          value={street}
          onChangeText={setStreet}
          placeholder="Street address (e.g., 42 Maple Avenue)"
        />
        <Row style={{ gap: tokens.space[8] }}>
          <View style={{ flex: 1 }}>
            <FocusedInput
              value={neighborhood}
              onChangeText={setNeighborhood}
              placeholder="Neighborhood / Area"
            />
          </View>
          <View style={{ flex: 1 }}>
            <FocusedInput
              value={city}
              onChangeText={setCity}
              placeholder="City / Town"
            />
          </View>
        </Row>
        <Row style={{ gap: tokens.space[8] }}>
          <View style={{ flex: 1 }}>
            <FocusedInput
              value={district}
              onChangeText={setDistrict}
              placeholder="District / County"
            />
          </View>
          <View style={{ flex: 1 }}>
            <FocusedInput
              value={stateName}
              onChangeText={setStateName}
              placeholder="State / Region"
            />
          </View>
        </Row>
        <Row style={{ gap: tokens.space[8] }}>
          {hasAddress ? (
            <Button
              label="Cancel"
              tone="ghost"
              style={{ flex: 1 }}
              onPress={() => setEditing(false)}
            />
          ) : null}
          <Button
            label="Save Address & Load Local News"
            icon="check"
            tone="cyanOutline"
            disabled={!city.trim() && !district.trim() && !neighborhood.trim()}
            style={{ flex: 1 }}
            onPress={handleSaveAddress}
          />
        </Row>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  feedbackBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space[8],
    padding: tokens.space[8],
    borderRadius: tokens.radius.sm,
    borderWidth: 1,
  },
});
