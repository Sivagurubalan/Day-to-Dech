import React, { useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { Platform, Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import { tokens } from "@routine/shared";
import { verifyBiometricIdentity } from "../services/capacitorBridge";
import { useAppStore } from "../store/useAppStore";
import { Badge, Button, Card, Row, useAppTheme, useThemedType } from "./ui";

const KEYPAD_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["BIO", "0", "DEL"],
];

export function EmailVaultGate({ featureName }: { featureName: string }) {
  const { colors, resolved } = useAppTheme();
  const isDark = resolved === "dark";
  const ty = useThemedType();
  const emails = useAppStore((s) => s.emails);
  const emailCategories = useAppStore((s) => s.emailCategories);
  const vaultPinLength = useAppStore((s) => s.emailVault.pinLength ?? 4);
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
      setError(res.error || "Biometric unlock unavailable on this browser. Enter your 4-digit PIN.");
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
      setError("Incorrect Vault PIN. Try your 4–6 digit PIN (default: 2468).");
      setPinInput("");
    }
  };

  const handleKeyPress = (key: string) => {
    setError(null);
    if (key === "BIO") {
      if (biometricLockEnabled) {
        void handleBiometricUnlock();
      } else {
        setError("Enable Biometric Unlock in Settings, or enter your 4-digit Vault PIN (default: 2468).");
      }
      return;
    }
    if (key === "DEL") {
      setPinInput((prev) => prev.slice(0, -1));
      return;
    }
    if (pinInput.length >= 6) return;
    const next = pinInput + key;
    setPinInput(next);
    if (next.length === vaultPinLength) {
      const ok = unlockEmailVault(next);
      if (ok) {
        setPinInput("");
        setError(null);
      } else {
        setError(`Incorrect ${vaultPinLength}-digit PIN. Default initial PIN: 2468.`);
        setPinInput("");
      }
    } else if (next.length >= 4 && unlockEmailVault(next)) {
      setPinInput("");
      setError(null);
    }
  };

  return (
    <Card variant="silver" style={styles.vaultCard}>
      <View
        style={[
          styles.lockEmblem,
          {
            backgroundColor: isDark ? "rgba(79, 141, 255, 0.18)" : colors.primarySubtle,
            borderColor: isDark ? "rgba(255, 255, 255, 0.12)" : colors.primaryBorder,
          },
        ]}
      >
        <Feather name="lock" size={26} color={isDark ? "#EEF2FB" : colors.primary} />
      </View>

      <Text style={[ty.display, { textAlign: "center", fontSize: 26 }]}>
        Email Vault
      </Text>
      <Text style={[ty.caption, { textAlign: "center", maxWidth: 300 }]}>
        Enter your Vault PIN to open your {featureName.toLowerCase()}.
      </Text>

      {/* PIN length indicator */}
      <View
        style={styles.dotsRow}
        accessibilityLabel={`${Math.min(vaultPinLength, pinInput.length)} of ${vaultPinLength} digits entered`}
      >
        {Array.from({ length: Math.max(4, vaultPinLength) }, (_, idx) => {
          const filled = idx < pinInput.length;
          return (
            <View
              key={idx}
              style={[
                styles.pinDot,
                {
                  borderColor: filled ? colors.primaryStrong : colors.inkMuted,
                  backgroundColor: filled ? colors.primaryStrong : "transparent",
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
            { color: colors.critical, fontWeight: "600", textAlign: "center", maxWidth: 290 },
          ]}
        >
          {error}
        </Text>
      ) : (
        <Text style={[ty.caption, { color: colors.inkSubtle, textAlign: "center" }]}>
          Encrypted local vault · Default PIN: 2468
        </Text>
      )}

      {/* 3-Column Glass Keypad */}
      <View style={styles.keypad}>
        {KEYPAD_ROWS.map((row, rIdx) => (
          <View key={rIdx} style={styles.keypadRow}>
            {row.map((key) => {
              const isAction = key === "BIO" || key === "DEL";
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={
                    key === "DEL"
                      ? "Delete digit"
                      : key === "BIO"
                      ? "Use biometrics"
                      : `Digit ${key}`
                  }
                  onPress={() => handleKeyPress(key)}
                  style={({ pressed }) => [
                    styles.keyBtn,
                    isAction
                      ? { borderWidth: 0, backgroundColor: "transparent" }
                      : {
                          borderColor: colors.line,
                          backgroundColor: isDark ? "rgba(255, 255, 255, 0.06)" : colors.bgElevated,
                        },
                    pressed && {
                      backgroundColor: colors.primarySubtle,
                      borderColor: colors.primaryStrong,
                    },
                    Platform.OS === "web" && ({ cursor: "pointer" } as ViewStyle),
                  ]}
                >
                  {key === "BIO" ? (
                    <Feather
                      name="shield"
                      size={22}
                      color={biometricLockEnabled ? colors.primaryStrong : colors.inkMuted}
                    />
                  ) : key === "DEL" ? (
                    <Feather name="delete" size={22} color={colors.inkMuted} />
                  ) : (
                    <Text style={[styles.keyLabel, { color: colors.ink }]}>{key}</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {pinInput.length > 0 && pinInput.length !== vaultPinLength ? (
        <Button
          label="Unlock Vault"
          icon="unlock"
          onPress={() => tryUnlock(pinInput)}
          style={{ width: "100%", maxWidth: 252 }}
        />
      ) : null}

      <Row style={{ justifyContent: "center", gap: tokens.space[8], marginTop: tokens.space[8] }}>
        <Badge label={`${emails.length} PROTECTED`} icon="lock" tone="silver" />
        <Badge label={`${importantCount} IMPORTANT`} tone="critical" />
        <Badge label={`${activeCatCount} CATEGORIES`} tone="accent" />
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  vaultCard: {
    alignItems: "center",
    paddingVertical: tokens.space[24],
    gap: tokens.space[12],
  },
  lockEmblem: {
    width: 64,
    height: 64,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: tokens.space[8],
  },
  dotsRow: {
    flexDirection: "row",
    gap: 16,
    marginVertical: tokens.space[12],
  },
  pinDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  keypad: {
    width: "100%",
    maxWidth: 252,
    gap: 12,
    marginTop: tokens.space[4],
  },
  keypadRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  keyBtn: {
    width: 76,
    height: 64,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  keyLabel: {
    fontSize: 22,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
});
