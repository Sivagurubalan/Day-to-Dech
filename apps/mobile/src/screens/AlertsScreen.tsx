import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { Linking, StyleSheet, Switch, Text, View } from "react-native";
import {
  CATEGORY_META,
  PRIORITY_META,
  PriorityTier,
  TASK_CATEGORIES,
  TaskCategory,
  tokens,
} from "@routine/shared";
import {
  Badge,
  Button,
  Card,
  Chip,
  FocusedInput,
  Row,
  Screen,
  SectionTitle,
  ToastBar,
  useAppNavigation,
  useAppTheme,
  useThemedType,
} from "../components/ui";
import { routeFromDeepLink } from "../navigation/routes";
import { isCurrentlyQuietHours } from "../services/notifications";
import { useAppStore } from "../store/useAppStore";

export function AlertsScreen() {
  const nav = useAppNavigation();
  const { colors } = useAppTheme();
  const ty = useThemedType();

  const events = useAppStore((s) => s.events);
  const reminders = useAppStore((s) => s.reminders);
  const quietHours = useAppStore((s) => s.quietHours);
  const contacts = useAppStore((s) => s.contacts);
  const notifications = useAppStore((s) => s.notifications);
  const notificationPrefs = useAppStore((s) => s.notificationPrefs);
  const markNotificationRead = useAppStore((s) => s.markNotificationRead);
  const markAllNotificationsRead = useAppStore((s) => s.markAllNotificationsRead);
  const setNotificationPrefs = useAppStore((s) => s.setNotificationPrefs);
  const mobileNumber = useAppStore((s) => s.mobileNumber);
  const mobileAlertsLog = useAppStore((s) => s.mobileAlertsLog);
  const notifyMobileNumber = useAppStore((s) => s.notifyMobileNumber);
  const userLocation = useAppStore((s) => s.userLocation);
  const resolveAlert = useAppStore((s) => s.resolveAlert);
  const reopenAlert = useAppStore((s) => s.reopenAlert);
  const triggerEscalateEvent = useAppStore((s) => s.triggerEscalateEvent);
  const toggleReminder = useAppStore((s) => s.toggleReminder);
  const addReminder = useAppStore((s) => s.addReminder);
  const fireReminderNow = useAppStore((s) => s.fireReminderNow);

  const [selectedFilter, setSelectedFilter] = useState<"all" | PriorityTier>("all");
  const [skipModalEventId, setSkipModalEventId] = useState<string | null>(null);
  const [skipReason, setSkipReason] = useState("");

  const [showAddReminder, setShowAddReminder] = useState(false);
  const [remTitle, setRemTitle] = useState("");
  const [remCategory, setRemCategory] = useState<TaskCategory>("health");
  const [remTier, setRemTier] = useState<PriorityTier>("important");
  const [remTime, setRemTime] = useState("09:00");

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

  const pendingEvents = useMemo(() => events.filter((e) => !e.choice), [events]);
  const resolvedEvents = useMemo(() => events.filter((e) => !!e.choice), [events]);

  const filteredPending = useMemo(
    () =>
      pendingEvents.filter((e) => (selectedFilter === "all" ? true : e.tier === selectedFilter)),
    [pendingEvents, selectedFilter],
  );

  const caregiver = contacts.find((c) => c.notifyOnCritical);
  const inQuietNow = isCurrentlyQuietHours(quietHours);

  const handleSkipConfirm = () => {
    if (!skipModalEventId) return;
    const id = skipModalEventId;
    resolveAlert(id, "skip", skipReason || "Skipped by user");
    setSkipModalEventId(null);
    setSkipReason("");
    showToast("Alert skipped", () => reopenAlert(id));
  };

  const handleAddReminder = () => {
    const clean = remTitle.trim();
    if (!clean) return;
    addReminder({
      title: clean,
      category: remCategory,
      tier: remTier,
      scheduleType: "fixed",
      time: remTime.trim() || "09:00",
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      enabled: true,
    });
    setRemTitle("");
    setShowAddReminder(false);
    showToast(`Added reminder "${clean}"`);
  };

  const countFor = (filter: "all" | PriorityTier) =>
    filter === "all"
      ? pendingEvents.length
      : pendingEvents.filter((e) => e.tier === filter).length;

  return (
    <Screen
      eyebrow="Day-to-Dech Escalation"
      title="Alerts"
      subtitle={
        pendingEvents.length > 0
          ? `${pendingEvents.length} needs your answer`
          : `${reminders.filter((r) => r.enabled).length} active schedules`
      }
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
      <View style={{ gap: tokens.space[12] }}>
        {filteredPending.length === 0 ? (
          <Card variant="cyan">
            <SectionTitle title="All Clear Right Now" icon="check-circle" />
            <Text style={ty.muted}>
              No alerts currently require your answer in this filter.
            </Text>
          </Card>
        ) : (
          filteredPending.map((evt, index) => {
            const isCrit = evt.tier === "critical";
            const isHero = index === 0;
            const level = evt.escalationLevel ?? 0;
            const catMeta = CATEGORY_META[evt.category];

            return (
              <Card
                key={evt.id}
                variant={isCrit && !isHero ? "critical" : "silver"}
                style={[
                  isHero && {
                    borderColor: "rgba(79, 141, 255, 0.55)",
                    borderWidth: 1.25,
                    shadowColor: "#4F8DFF",
                    shadowOpacity: 0.25,
                    shadowRadius: 24,
                  },
                  isCrit && level >= 2
                    ? { borderColor: colors.critical, borderWidth: 1.5 }
                    : undefined,
                ]}
              >
                <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
                  <Text style={[ty.caption, { color: colors.inkMuted }]}>
                    {isHero ? "Due now" : "Pending"} · {PRIORITY_META[evt.tier].label}
                  </Text>
                  <Badge
                    label={PRIORITY_META[evt.tier].label.toUpperCase()}
                    tone={isCrit ? "critical" : evt.tier === "important" ? "review" : "silver"}
                  />
                </Row>

                <Text style={[ty.title, { fontSize: isHero ? 20 : 17 }]}>{evt.title}</Text>

                <Text style={[ty.caption, { lineHeight: 20 }]}>
                  {isCrit
                    ? "Repeats in 2 minutes. If still unanswered, your saved mobile gets an SMS."
                    : `${catMeta.label} · Fired at ${new Date(evt.firedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}`}
                </Text>

                {level >= 2 && caregiver && isCrit && (
                  <View
                    style={[
                      styles.caregiverBanner,
                      { backgroundColor: colors.surface, borderColor: colors.criticalBorder },
                    ]}
                  >
                    <Row style={{ gap: tokens.space[8] }}>
                      <Feather name="shield" size={14} color={colors.critical} />
                      <Text style={[ty.caption, { color: colors.critical, fontWeight: "700" }]}>
                        Caregiver Notified: {caregiver.name} ({caregiver.phone || caregiver.email})
                      </Text>
                    </Row>
                  </View>
                )}

                {isCrit && level < 2 && (
                  <Button
                    label={
                      level === 0
                        ? "Simulate +2m Nudge Escalation"
                        : "Simulate Caregiver Escalation"
                    }
                    icon="alert-triangle"
                    tone="ghost"
                    size="sm"
                    style={{ borderColor: colors.criticalBorder }}
                    onPress={() => triggerEscalateEvent(evt.id)}
                  />
                )}

                <Row style={{ gap: tokens.space[8], marginTop: tokens.space[4] }}>
                  <Button
                    label="Done"
                    icon="check"
                    tone="primary"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => {
                      resolveAlert(evt.id, "done");
                      showToast(`Completed "${evt.title}"`, () => reopenAlert(evt.id));
                    }}
                  />
                  <Button
                    label="Snooze 15m"
                    tone="secondary"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => {
                      resolveAlert(evt.id, "snooze");
                      showToast(`Snoozed "${evt.title}"`, () => reopenAlert(evt.id));
                    }}
                  />
                  <Button
                    label="Skip..."
                    tone="ghost"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => setSkipModalEventId(evt.id)}
                  />
                </Row>
              </Card>
            );
          })
        )}
      </View>

      {skipModalEventId ? (
        <Card variant="cyan">
          <SectionTitle title="Record Skip Reason" icon="edit-3" />
          <Text style={ty.caption}>Optional reason helps calibrate adherence analytics:</Text>
          <Row>
            {["Busy with work", "Feeling unwell", "Not applicable today", "Postponed"].map((r) => (
              <Chip
                key={r}
                label={r}
                selected={skipReason === r}
                onPress={() => setSkipReason(r)}
              />
            ))}
          </Row>
          <FocusedInput
            value={skipReason}
            onChangeText={setSkipReason}
            placeholder="Or type a custom reason..."
          />
          <Row style={{ gap: tokens.space[8] }}>
            <Button
              label="Cancel"
              tone="ghost"
              style={{ flex: 1 }}
              onPress={() => setSkipModalEventId(null)}
            />
            <Button
              label="Confirm Skip"
              tone="critical"
              style={{ flex: 1 }}
              onPress={handleSkipConfirm}
            />
          </Row>
        </Card>
      ) : null}

      <Row>
        {(["all", "critical", "important", "routine"] as const).map((filter) => (
          <Chip
            key={filter}
            label={`${filter.charAt(0).toUpperCase() + filter.slice(1)} (${countFor(filter)})`}
            selected={selectedFilter === filter}
            onPress={() => setSelectedFilter(filter)}
          />
        ))}
      </Row>

      <Card>
        <SectionTitle
          title={`Later today (${reminders.length})`}
          icon="clock"
          right={
            <Button
              label={showAddReminder ? "Close" : "New"}
              icon={showAddReminder ? "x" : "plus"}
              tone="cyanOutline"
              size="sm"
              onPress={() => setShowAddReminder(!showAddReminder)}
            />
          }
        />

        {showAddReminder ? (
          <View
            style={[
              styles.addForm,
              { backgroundColor: colors.surfaceRaised, borderColor: colors.lineStrong },
            ]}
          >
            <FocusedInput
              value={remTitle}
              onChangeText={setRemTitle}
              placeholder="Reminder title (e.g., Evening Medication)"
            />
            <Row>
              {TASK_CATEGORIES.map((cat) => (
                <Chip
                  key={cat}
                  label={CATEGORY_META[cat].label.split(" ")[0]}
                  dotColor={CATEGORY_META[cat].color}
                  selected={remCategory === cat}
                  onPress={() => setRemCategory(cat)}
                />
              ))}
            </Row>
            <Row>
              {(["critical", "important", "routine"] as PriorityTier[]).map((tier) => (
                <Chip
                  key={tier}
                  label={PRIORITY_META[tier].label}
                  selected={remTier === tier}
                  onPress={() => setRemTier(tier)}
                />
              ))}
            </Row>
            <FocusedInput
              value={remTime}
              onChangeText={setRemTime}
              placeholder="Time (24h, e.g. 09:00)"
            />
            <Button
              label="Save Reminder Schedule"
              icon="check"
              disabled={!remTitle.trim()}
              onPress={handleAddReminder}
            />
          </View>
        ) : null}

        {reminders.map((rem) => (
          <View
            key={rem.id}
            style={[styles.reminderRow, { borderBottomColor: colors.line }]}
          >
            <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[ty.body, { fontWeight: "600" }]}>{rem.title}</Text>
                <Text style={ty.caption}>
                  {rem.scheduleType === "interval"
                    ? `Every ${rem.intervalMinutes}m`
                    : `Daily at ${rem.time ?? "08:00"}`}{" "}
                  · {CATEGORY_META[rem.category].label}
                </Text>
              </View>
              <Switch
                value={rem.enabled}
                onValueChange={() => toggleReminder(rem.id)}
                trackColor={{ false: colors.line, true: colors.primary }}
                thumbColor="#FFFFFF"
              />
            </Row>
            <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
              <Badge
                label={PRIORITY_META[rem.tier].label.toUpperCase()}
                tone={
                  rem.tier === "critical"
                    ? "critical"
                    : rem.tier === "important"
                    ? "review"
                    : "silver"
                }
              />
              <Row style={{ gap: tokens.space[8] }}>
                <Button
                  label="SMS"
                  icon="message-square"
                  tone="cyanOutline"
                  size="sm"
                  onPress={async () => {
                    const res = await notifyMobileNumber({
                      title: `Focus Task: ${rem.title}`,
                      message: `Reminder for your focus task "${rem.title}"`,
                      context: "focus",
                    });
                    showToast(res.message);
                  }}
                />
                <Button
                  label="Trigger Now"
                  icon="bell"
                  tone="ghost"
                  size="sm"
                  onPress={() => {
                    fireReminderNow(rem.id);
                    showToast(`Triggered & notified ${mobileNumber || "device"}`);
                  }}
                />
              </Row>
            </Row>
          </View>
        ))}

        {reminders.length === 0 ? (
          <Text style={ty.muted}>
            No focus tasks added yet. Tap "New" above to create your own personal focus reminder.
          </Text>
        ) : null}
      </Card>

      {/* Mobile SMS & Address-Aware Dispatch History */}
      <Card variant="silver">
        <SectionTitle
          title="Mobile Number Notifications"
          icon="smartphone"
          right={
            <Badge
              label={mobileNumber || "NO MOBILE"}
              tone={mobileNumber ? "success" : "review"}
            />
          }
        />
        <Text style={ty.caption}>
          Remembered address:{" "}
          {[
            userLocation.streetAddress,
            userLocation.neighborhood,
            userLocation.city,
            userLocation.district,
          ]
            .filter(Boolean)
            .join(", ") || "Not saved yet (add on Home or Settings)"}
        </Text>
        {mobileNumber ? (
          <Button
            label={`Open Phone SMS to ${mobileNumber}`}
            icon="send"
            tone="secondary"
            size="sm"
            onPress={() => {
              const firstTask = reminders[0]?.title || "Daily focus check-in";
              const addr = [userLocation.city, userLocation.district].filter(Boolean).join(", ");
              const smsText = encodeURIComponent(
                `Day-to-Dech Reminder: ${firstTask}${addr ? ` (${addr})` : ""}`,
              );
              Linking.openURL(`sms:${mobileNumber}?body=${smsText}`).catch(() => {});
            }}
          />
        ) : null}
        {mobileAlertsLog.slice(0, 5).map((log) => (
          <View key={log.id} style={[styles.historyItem, { borderBottomColor: colors.line }]}>
            <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
              <Text style={[ty.body, { fontWeight: "600", flex: 1 }]}>{log.title}</Text>
              <Badge label={log.deliveredVia.toUpperCase()} tone="primary" />
            </Row>
            <Text style={ty.caption}>{log.message}</Text>
            <Text style={ty.caption}>
              To: {log.phoneNumber} · {new Date(log.at).toLocaleTimeString()}
            </Text>
          </View>
        ))}
      </Card>

      <Card>
        <SectionTitle title={`Resolved History (${resolvedEvents.length})`} icon="archive" />
        {resolvedEvents.slice(0, 8).map((item) => (
          <View
            key={item.id}
            style={[styles.historyItem, { borderBottomColor: colors.line }]}
          >
            <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
              <Text style={[ty.body, { flex: 1, fontWeight: "500" }]}>{item.title}</Text>
              <Badge
                label={(item.choice ?? "resolved").toUpperCase()}
                tone={
                  item.choice === "done"
                    ? "success"
                    : item.choice === "snooze"
                    ? "review"
                    : "silver"
                }
              />
            </Row>
            {item.reason ? (
              <Text style={[ty.caption, { fontStyle: "italic" }]}>Reason: {item.reason}</Text>
            ) : null}
            <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
              <Text style={ty.caption}>
                {item.resolvedAt ? new Date(item.resolvedAt).toLocaleDateString() : ""}
              </Text>
              {item.choice ? (
                <Button
                  label="Re-open"
                  icon="rotate-ccw"
                  tone="ghost"
                  size="sm"
                  onPress={() => reopenAlert(item.id)}
                />
              ) : null}
            </Row>
          </View>
        ))}
      </Card>

      {/* Push Notification Inbox & Category Preferences */}
      <Card variant="cyan">
        <SectionTitle
          title={`Notification History (${notifications.filter((n) => !n.readAt).length} unread)`}
          icon="inbox"
          right={
            notifications.some((n) => !n.readAt) ? (
              <Button
                label="Mark All Read"
                tone="ghost"
                size="sm"
                onPress={markAllNotificationsRead}
              />
            ) : undefined
          }
        />
        <Text style={ty.caption}>Filter push & security categories:</Text>
        <Row>
          {(
            [
              { key: "securityAlerts", label: "Security" },
              { key: "accountAlerts", label: "Account" },
              { key: "reminderAlerts", label: "Reminders" },
              { key: "newsAlerts", label: "Local News" },
            ] as const
          ).map((pref) => (
            <Chip
              key={pref.key}
              label={pref.label}
              selected={notificationPrefs[pref.key]}
              onPress={() => setNotificationPrefs({ [pref.key]: !notificationPrefs[pref.key] })}
            />
          ))}
        </Row>
        {notifications.length === 0 ? (
          <Text style={ty.muted}>No push or system notifications recorded yet.</Text>
        ) : (
          notifications.slice(0, 8).map((n) => (
            <View
              key={n.id}
              style={[
                styles.historyItem,
                { borderBottomColor: colors.line },
                !n.readAt && {
                  backgroundColor: colors.primarySubtle,
                  paddingHorizontal: tokens.space[8],
                  borderRadius: tokens.radius.sm,
                },
              ]}
            >
              <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
                <Text style={[ty.body, { fontWeight: "700", flex: 1 }]}>{n.title}</Text>
                <Badge
                  label={n.category.toUpperCase()}
                  tone={n.category === "security" ? "critical" : "primary"}
                />
              </Row>
              <Text style={ty.caption}>{n.body}</Text>
              <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
                <Text style={ty.caption}>
                  {new Date(n.createdAt).toLocaleString()} · {n.readAt ? "Read" : "Unread"}
                </Text>
                <Row style={{ gap: 6 }}>
                  {!n.readAt ? (
                    <Button
                      label="Read"
                      tone="ghost"
                      size="sm"
                      onPress={() => markNotificationRead(n.id)}
                    />
                  ) : null}
                  {n.deepLink ? (
                    <Button
                      label="Open"
                      icon="arrow-right"
                      tone="cyanOutline"
                      size="sm"
                      onPress={() => {
                        markNotificationRead(n.id);
                        const route = routeFromDeepLink(n.deepLink!);
                        if (route) nav.navigate(route);
                      }}
                    />
                  ) : null}
                </Row>
              </Row>
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  caregiverBanner: {
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
  },
  addForm: {
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    gap: tokens.space[8],
  },
  reminderRow: {
    paddingVertical: tokens.space[12],
    borderBottomWidth: 1,
    gap: tokens.space[8],
  },
  historyItem: {
    paddingVertical: tokens.space[8],
    borderBottomWidth: 1,
    gap: tokens.space[4],
  },
});
