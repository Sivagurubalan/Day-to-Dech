import React, { useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { Platform, Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import { tokens } from "@routine/shared";
import { verifyBiometricIdentity } from "../services/capacitorBridge";
import { useAppStore } from "../store/useAppStore";
import { Badge, BrandCrest, Button, Card, Row, useAppTheme, useThemedType } from "./ui";

const KEYPAD_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["CLR", "0", "DEL"],
];

export function EmailVaultGate({ featureName }: { featureName: string }) {
  const { colors } = useAppTheme();
  const ty = useThemedType();
  const emails = useAppStore((s) => s.emails);
  const emailCategories = useAppStore((s) => s.emailCategories);
  const unlockEmailVault = useAppStore((s) => s.unlockEmailVault);
  const biometricLockEnabled = useAppStore((s) => s.biometricLockEnabled);
  const [pinInput, setPinInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleBiometricUnlock = async () => {
    const res = await verifyBiometricIdentity(`Unlock ${featureName}`);
    if (res.ok) {
      useAppStore.setState((s) => ({
        emailVault: { ...s.emailVault, locked: false },
      }));
      setError(null);
    } else {
      setError(res.error || "Biometric unlock failed.");
    }
  };

  const importantCount = emails.filter((e) => e.isImportant).length;
  const activeCatCount = emailCategories.filter((c) => !c.mergedIntoId).length;

  const tryUnlock = (candidate: string) => {
    const ok = unlockEmailVault(candidate);
    if (ok) {
      setError(null);
      setPinInput("");
    } else {
      setError("Incorrect Vault PIN. Try your 4–6 digit PIN (initial PIN: 2468).");
      setPinInput("");
    }
  };

  const handleKeyPress = (key: string) => {
    setError(null);
    if (key === "CLR") {
      setPinInput("");
      return;
    }
    if (key === "DEL") {
      setPinInput((prev) => prev.slice(0, -1));
      return;
    }
    if (pinInput.length >= 6) return;
    const next = pinInput + key;
    setPinInput(next);
    if (next.length === 4) {
      const ok = unlockEmailVault(next);
      if (ok) {
        setPinInput("");
        setError(null);
      } else {
        setError("Incorrect PIN. Try 2468 (or your custom PIN).");
        setPinInput("");
      }
    }
  };

  return (
    <Card variant="silver" style={styles.vaultCard}>
      <Row style={{ justifyContent: "space-between", width: "100%" }}>
        <Badge label="PRIVATE VAULT" icon="lock" tone="primary" />
        <Badge label="PROTECTED" icon="shield" tone="accent" />
      </Row>

      <View
        style={[
          styles.shieldIcon,
          { backgroundColor: colors.primarySubtle, borderColor: colors.primaryBorder },
        ]}
      >
        <Feather name="shield" size={26} color={colors.primaryStrong} />
      </View>

      <Text style={[ty.title, { textAlign: "center" }]}>Protected {featureName}</Text>
      <Text style={[ty.caption, { textAlign: "center", maxWidth: 330 }]}>
        Protected by Day-to-Dech — One Life, One Ecosystem. Unlock so only you can view your
        emails and queries.
      </Text>
      <View style={{ width: "100%", paddingVertical: tokens.space[4] }}>
        <BrandCrest size="sm" />
      </View>

      <Row style={{ justifyContent: "center", gap: tokens.space[8] }}>
        <Badge label={`${emails.length} PROTECTED`} tone="silver" />
        <Badge label={`${importantCount} IMPORTANT`} tone="critical" />
        <Badge label={`${activeCatCount} CATEGORIES`} tone="accent" />
      </Row>

      {biometricLockEnabled ? (
        <Button
          label="Unlock with Biometric"
          icon="shield"
          tone="cyanOutline"
          size="sm"
          onPress={handleBiometricUnlock}
        />
      ) : null}

      <View style={styles.dotsRow}>
        {[0, 1, 2, 3].map((idx) => {
          const filled = idx < pinInput.length;
          return (
            <View
              key={idx}
              style={[
                styles.pinDot,
                { borderColor: colors.lineStrong, backgroundColor: colors.surface },
                filled && {
                  backgroundColor: colors.primary,
                  borderColor: colors.primaryStrong,
                },
              ]}
            />
          );
        })}
      </View>

      {error ? (
        <Text
          style={[
            ty.caption,
            { color: colors.critical, fontWeight: "600", textAlign: "center" },
          ]}
        >
          {error}
        </Text>
      ) : (
        <Text style={[ty.caption, { color: colors.inkSubtle, textAlign: "center" }]}>
          Enter 4-digit Privacy PIN (Default: 2468 · Change in Settings)
        </Text>
      )}

      <View style={styles.keypad}>
        {KEYPAD_ROWS.map((row, rIdx) => (
          <View key={rIdx} style={styles.keypadRow}>
            {row.map((key) => {
              const isAction = key === "CLR" || key === "DEL";
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={
                    key === "DEL" ? "Delete digit" : key === "CLR" ? "Clear PIN" : `Digit ${key}`
                  }
                  onPress={() => handleKeyPress(key)}
                  style={({ pressed }) => [
                    styles.keyBtn,
                    {
                      borderColor: colors.lineStrong,
                      backgroundColor: isAction ? colors.surfaceSilver : colors.surface,
                    },
                    pressed && {
                      backgroundColor: colors.primarySubtle,
                      borderColor: colors.primary,
                    },
                    Platform.OS === "web" && ({ cursor: "pointer" } as ViewStyle),
                  ]}
                >
                  {key === "DEL" ? (
                    <Feather name="delete" size={18} color={colors.inkMuted} />
                  ) : (
                    <Text
                      style={[
                        styles.keyLabel,
                        { color: isAction ? colors.inkMuted : colors.ink },
                        isAction && { fontSize: 12 },
                      ]}
                    >
                      {key}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {pinInput.length > 0 && pinInput.length !== 4 ? (
        <Button
          label="Unlock Vault"
          icon="unlock"
          onPress={() => tryUnlock(pinInput)}
          style={{ width: "100%" }}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  vaultCard: {
    alignItems: "center",
    paddingVertical: tokens.space[24],
    gap: tokens.space[12],
  },
  shieldIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: tokens.space[4],
  },
  dotsRow: {
    flexDirection: "row",
    gap: tokens.space[16],
    marginVertical: tokens.space[8],
  },
  pinDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  keypad: {
    width: "100%",
    maxWidth: 290,
    gap: tokens.space[8],
    marginTop: tokens.space[4],
  },
  keypadRow: {
    flexDirection: "row",
    gap: tokens.space[8],
  },
  keyBtn: {
    flex: 1,
    height: 52,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  keyLabel: {
    fontSize: 20,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});
