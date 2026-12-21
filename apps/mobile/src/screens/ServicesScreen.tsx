import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { StyleSheet, Text, View } from "react-native";
import { tokens } from "@routine/shared";
import {
  Badge,
  BrandCrest,
  Button,
  Card,
  Row,
  Screen,
  SectionTitle,
  StatTile,
  ToastBar,
  useAppNavigation,
  useAppTheme,
  useThemedType,
} from "../components/ui";
import { useAppStore, useInsights } from "../store/useAppStore";

export function ServicesScreen() {
  const nav = useAppNavigation();
  const { colors } = useAppTheme();
  const ty = useThemedType();

  const userLocation = useAppStore((s) => s.userLocation);
  const contacts = useAppStore((s) => s.contacts);
  const emails = useAppStore((s) => s.emails);
  const vaultLocked = useAppStore((s) => s.emailVault.locked);
  const reminders = useAppStore((s) => s.reminders);
  const addReminder = useAppStore((s) => s.addReminder);
  const quickLog = useAppStore((s) => s.quickLog);
  const undoHabitLog = useAppStore((s) => s.undoHabitLog);
  const dispatchCaregiverCheckin = useAppStore((s) => s.dispatchCaregiverCheckin);
  const checkAndCategorizeEmails = useAppStore((s) => s.checkAndCategorizeEmails);
  const detectGpsLocation = useAppStore((s) => s.detectGpsLocation);
  const insights = useInsights();

  const [checkingMail, setCheckingMail] = useState(false);
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    setToast({ message, onUndo });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const primaryCaregiver = contacts.find((c) => c.notifyOnCritical) ?? contacts[0];
  const billingEmails = useMemo(
    () =>
      emails.filter(
        (m) =>
          m.categoryId === "cat-bills" ||
          /(bill|invoice|due|payment)/i.test(`${m.subject} ${m.snippet}`),
      ),
    [emails],
  );

  const districtLabel = userLocation.district || userLocation.city || "Your District";
  const areaLabel = userLocation.neighborhood || userLocation.city || "Your Area";

  const handleScheduleServiceReminder = (title: string, category: "health" | "admin" | "focus") => {
    addReminder({
      title,
      category,
      tier: category === "health" ? "important" : "routine",
      scheduleType: "fixed",
      time: "10:00",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      enabled: true,
    });
    showToast(`Added "${title}" to your Reminders`);
  };

  const handleCheckMail = async () => {
    setCheckingMail(true);
    try {
      const res = await checkAndCategorizeEmails();
      showToast(`Checked ${res.checked} emails (${res.importantCount} important)`);
    } finally {
      setCheckingMail(false);
    }
  };

  return (
    <Screen
      eyebrow="Day-to-Dech Ecosystem"
      title="Services"
      subtitle="One Life, One Ecosystem — everyday utilities & quick actions"
      bottomBar={
        toast ? (
          <ToastBar
            message={toast.message}
            onUndo={toast.onUndo}
            onDismiss={() => setToast(null)}
          />
        ) : undefined
      }
    >
      {/* Brand Crest + Quick Navigation Hub */}
      <Card variant="cyan">
        <BrandCrest size="sm" />
        <Text style={ty.caption}>
          Connect your personal routines, protected mail, local civic services, and AI guidance from
          one calm workspace.
        </Text>
        <Row style={{ gap: tokens.space[8] }}>
          <Button
            label="Companion AI"
            icon="message-circle"
            tone="primary"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => nav.navigate("Companion")}
          />
          <Button
            label="Rituals & Notes"
            icon="sun"
            tone="cyanOutline"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => nav.navigate("Habits")}
          />
        </Row>
        <Row style={{ gap: tokens.space[8] }}>
          <Button
            label="Insights"
            icon="bar-chart-2"
            tone="secondary"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => nav.navigate("Insights")}
          />
          <Button
            label="Alerts"
            icon="bell"
            tone="secondary"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => nav.navigate("Alerts")}
          />
          <Button
            label="Settings"
            icon="sliders"
            tone="secondary"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => nav.navigate("Settings")}
          />
        </Row>
      </Card>

      {/* Service 1: Caregiver Safety & GPS Check-In */}
      <Card variant="critical">
        <SectionTitle
          title="Caregiver & GPS Safety"
          icon="shield"
          right={<Badge label="STAGE 3 READY" tone="critical" />}
        />
        <Text style={ty.caption}>
          Primary contact:{" "}
          <Text style={{ fontWeight: "700", color: colors.ink }}>
            {primaryCaregiver ? `${primaryCaregiver.name} (${primaryCaregiver.relation})` : "None set"}
          </Text>
          {"\n"}
          Location:{" "}
          {typeof userLocation.latitude === "number"
            ? `GPS (${userLocation.latitude.toFixed(4)}, ${userLocation.longitude?.toFixed(4)})`
            : userLocation.city || "Not configured yet"}
        </Text>
        <Row style={{ gap: tokens.space[8] }}>
          <Button
            label="Send Caregiver Check-in"
            icon="alert-triangle"
            tone="critical"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => {
              dispatchCaregiverCheckin();
              showToast("Caregiver check-in alert dispatched to Alerts");
            }}
          />
          <Button
            label="GPS Fix"
            icon="navigation"
            tone="secondary"
            size="sm"
            onPress={async () => {
              const res = await detectGpsLocation();
              showToast(res.message);
            }}
          />
        </Row>
      </Card>

      {/* Service 2: Bills & Due Deadlines */}
      <Card>
        <SectionTitle
          title="Bills & Deadlines"
          icon="file-text"
          right={
            <Badge
              label={vaultLocked ? "VAULT LOCKED" : `${billingEmails.length} ITEMS`}
              tone={vaultLocked ? "silver" : "review"}
            />
          }
        />
        {vaultLocked ? (
          <View style={{ gap: tokens.space[8] }}>
            <Text style={ty.caption}>
              {billingEmails.length} billing & deadline email(s) are safely encrypted. Unlock your
              Email Vault to review due dates and amounts.
            </Text>
            <Button
              label="Unlock & Inspect Bills"
              icon="unlock"
              tone="cyanOutline"
              size="sm"
              onPress={() => nav.navigate("Queries")}
            />
          </View>
        ) : billingEmails.length === 0 ? (
          <Text style={ty.caption}>No pending utility bills or payment notices found.</Text>
        ) : (
          billingEmails.map((bill) => (
            <View
              key={bill.id}
              style={[
                styles.serviceRow,
                { backgroundColor: colors.bgElevated, borderColor: colors.line },
              ]}
            >
              <Text style={[ty.body, { fontWeight: "700" }]}>{bill.subject}</Text>
              <Text style={ty.caption}>{bill.snippet}</Text>
              <Row style={{ gap: tokens.space[8], marginTop: 4 }}>
                <Button
                  label="Remind Me"
                  icon="bell"
                  tone="cyanOutline"
                  size="sm"
                  onPress={() => handleScheduleServiceReminder(`Pay: ${bill.subject}`, "admin")}
                />
                <Button
                  label="Open in Queries"
                  icon="search"
                  tone="ghost"
                  size="sm"
                  onPress={() => nav.navigate("Queries")}
                />
              </Row>
            </View>
          ))
        )}
      </Card>

      {/* Service 3: Local Civic & District Services */}
      <Card variant="silver">
        <SectionTitle title={`Local Services · ${districtLabel}`} icon="map-pin" />
        <Text style={ty.caption}>
          Quick civic & wellness shortcuts tailored to {areaLabel} and {districtLabel}:
        </Text>
        <View style={{ gap: tokens.space[8] }}>
          {[
            {
              title: `${districtLabel} Health Clinic Evening Slot`,
              desc: "Extended walk-in checkups & prescription pickup until 8:30 PM.",
              cat: "health" as const,
            },
            {
              title: `${areaLabel} Morning Walk & Transit Check`,
              desc: "Check 10-min shuttle intervals and micro-climate advisory.",
              cat: "focus" as const,
            },
            {
              title: `${districtLabel} Public Library Focus Pod`,
              desc: "Reserve a quiet study desk and local newspaper reading room.",
              cat: "focus" as const,
            },
          ].map((svc) => (
            <View
              key={svc.title}
              style={[
                styles.serviceRow,
                { backgroundColor: colors.surface, borderColor: colors.line },
              ]}
            >
              <Text style={[ty.body, { fontWeight: "700" }]}>{svc.title}</Text>
              <Text style={ty.caption}>{svc.desc}</Text>
              <View style={{ alignSelf: "flex-start", marginTop: 4 }}>
                <Button
                  label="Add Reminder"
                  icon="plus"
                  tone="secondary"
                  size="sm"
                  onPress={() => handleScheduleServiceReminder(svc.title, svc.cat)}
                />
              </View>
            </View>
          ))}
        </View>
      </Card>

      {/* Service 4: One-Tap Wellness & Ecosystem Diagnostics */}
      <Card>
        <SectionTitle title="Quick Wellness & Mail Sync" icon="activity" />
        <Row style={{ gap: tokens.space[8] }}>
          <StatTile
            label="Streak"
            value={`${insights.streak}d`}
            sublabel="Current run"
            tone="cyan"
          />
          <StatTile
            label="Schedules"
            value={`${reminders.filter((r) => r.enabled).length}`}
            sublabel="Active"
            tone="success"
          />
        </Row>
        <Row style={{ gap: tokens.space[8] }}>
          <Button
            label="Log Health Check"
            icon="heart"
            tone="primary"
            size="sm"
            style={{ flex: 1 }}
            onPress={() => {
              const log = quickLog("health");
              showToast("Logged Health & Vitals", () => undoHabitLog(log.id));
            }}
          />
          <Button
            label={checkingMail ? "Scanning..." : "Scan New Mail"}
            icon="mail"
            tone="secondary"
            size="sm"
            disabled={checkingMail}
            style={{ flex: 1 }}
            onPress={handleCheckMail}
          />
        </Row>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  serviceRow: {
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    gap: 4,
  },
});
