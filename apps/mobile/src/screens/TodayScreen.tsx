import React, { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View, ViewStyle, Platform } from "react-native";
import {
  CATEGORY_META,
  NewsScope,
  PRIORITY_META,
  TaskCategory,
  tokens,
} from "@routine/shared";
import { getNewsEditorialImage } from "../components/newsAssets";
import { JournalPageDef, JournalPageTurner } from "../components/JournalPageTurner";
import { LocationPromptCard } from "../components/LocationPromptCard";
import {
  Badge,
  BrandCrest,
  Button,
  Card,
  CATEGORY_ICON_MAP,
  Chip,
  FocusedInput,
  Row,
  Screen,
  SectionTitle,
  SERIF_FONT,
  shareText,
  StatTile,
  ToastBar,
  useAppNavigation,
  useAppTheme,
  useThemedType,
  WeekCalendarStrip,
} from "../components/ui";
import { useAppStore, useInsights } from "../store/useAppStore";

const LazyJournalNewsReader = lazy(() =>
  import("../components/JournalNewsReader").then((m) => ({ default: m.JournalNewsReader })),
);

const DAILY_QUOTES = [
  {
    quote: "Small daily improvements over time lead to stunning results.",
    author: "Robin Sharma",
  },
  {
    quote: "How we spend our days is, of course, how we spend our lives.",
    author: "Annie Dillard",
  },
  {
    quote: "Gratitude turns what we have into enough, and intention turns it into progress.",
    author: "Day-to-Dech · One Life, One Ecosystem",
  },
  {
    quote: "Discipline is choosing between what you want now and what you want most.",
    author: "Abraham Lincoln",
  },
];

function formatTimer(totalSec: number) {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

const ActiveTimerCard = memo(function ActiveTimerCard({
  onSaved,
}: {
  onSaved: (msg: string) => void;
}) {
  const { colors } = useAppTheme();
  const ty = useThemedType();
  const activeSession = useAppStore((s) => s.activeSession);
  const lastFocusCategory = useAppStore((s) => s.lastFocusCategory);
  const startSession = useAppStore((s) => s.startSession);
  const stopSession = useAppStore((s) => s.stopSession);
  const [selectedCategory, setSelectedCategory] = useState<TaskCategory>(lastFocusCategory);
  const [sessionSeconds, setSessionSeconds] = useState(0);

  useEffect(() => {
    setSelectedCategory(lastFocusCategory);
  }, [lastFocusCategory]);

  useEffect(() => {
    if (!activeSession) {
      setSessionSeconds(0);
      return;
    }
    const startMs = new Date(activeSession.startedAt).getTime();
    setSessionSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    const interval = setInterval(() => {
      setSessionSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    }, 1000);
    return () => clearInterval(interval);
  }, [activeSession]);

  const handleStop = () => {
    stopSession();
    onSaved("Focus session completed and logged");
  };

  const elapsedRingPercent = activeSession
    ? Math.min(100, Math.round(((sessionSeconds % 1500) / 1500) * 100))
    : 72;

  return (
    <Card
      variant="silver"
      style={activeSession ? { borderColor: colors.primaryStrong, borderWidth: 1.25 } : undefined}
    >
      <View style={styles.focusRingRow}>
        <View
          style={[
            styles.focusRingOuter,
            {
              borderColor: colors.line,
            },
          ]}
          accessibilityLabel={`Focus timer, ${formatTimer(sessionSeconds)}`}
        >
          <View
            style={[
              styles.focusRingArc,
              {
                borderTopColor: colors.primaryStrong,
                borderRightColor: colors.primaryStrong,
                borderBottomColor: elapsedRingPercent > 50 ? colors.primaryStrong : "transparent",
                borderLeftColor: elapsedRingPercent > 75 ? colors.primaryStrong : "transparent",
              },
            ]}
          />
          <Text style={[styles.focusRingReadout, { color: colors.ink }]}>
            {activeSession ? formatTimer(sessionSeconds) : "25:00"}
          </Text>
        </View>

        <View style={{ flex: 1, gap: 6 }}>
          <Text style={ty.caption}>Focus block</Text>
          <Text style={[ty.title, { fontSize: 18 }]}>
            {activeSession
              ? CATEGORY_META[activeSession.category].label
              : CATEGORY_META[selectedCategory].label}
          </Text>
          {activeSession ? (
            <Button
              label="Complete & Save"
              icon="check-circle"
              tone="primary"
              size="sm"
              style={{ alignSelf: "flex-start", marginTop: 4 }}
              onPress={handleStop}
            />
          ) : (
            <Button
              label="Start Focus"
              icon="play"
              tone="primary"
              size="sm"
              style={{ alignSelf: "flex-start", marginTop: 4 }}
              onPress={() => startSession(selectedCategory)}
            />
          )}
        </View>
      </View>

      {!activeSession ? (
        <Row style={{ marginTop: 4 }}>
          {(["work", "focus", "health", "admin", "chores", "social"] as TaskCategory[]).map(
            (cat) => (
              <Chip
                key={cat}
                label={CATEGORY_META[cat].label.split(" ")[0]}
                dotColor={CATEGORY_META[cat].color}
                selected={selectedCategory === cat}
                onPress={() => setSelectedCategory(cat)}
              />
            ),
          )}
        </Row>
      ) : null}
    </Card>
  );
});

export function TodayScreen({ onNavigate }: { onNavigate?: (tab: string) => void }) {
  const nav = useAppNavigation();
  const { colors } = useAppTheme();
  const ty = useThemedType();

  const events = useAppStore((s) => s.events);
  const reminders = useAppStore((s) => s.reminders);
  const mobileNumber = useAppStore((s) => s.mobileNumber);
  const notifyMobileNumber = useAppStore((s) => s.notifyMobileNumber);
  const resolveAlert = useAppStore((s) => s.resolveAlert);
  const reopenAlert = useAppStore((s) => s.reopenAlert);
  const quickLog = useAppStore((s) => s.quickLog);
  const undoHabitLog = useAppStore((s) => s.undoHabitLog);
  const addNote = useAppStore((s) => s.addNote);
  const habits = useAppStore((s) => s.habits);
  const emails = useAppStore((s) => s.emails);
  const emailCategories = useAppStore((s) => s.emailCategories);
  const vaultLocked = useAppStore((s) => s.emailVault.locked);
  const userLocation = useAppStore((s) => s.userLocation);
  const localNews = useAppStore((s) => s.localNews);
  const refreshLocalNews = useAppStore((s) => s.refreshLocalNews);
  const markNewsRead = useAppStore((s) => s.markNewsRead);
  const saveNewsToJournal = useAppStore((s) => s.saveNewsToJournal);
  const userReferenceImageUri = useAppStore((s) => s.userReferenceImageUri);
  const drafts = useAppStore((s) => s.drafts);
  const setDraft = useAppStore((s) => s.setDraft);
  const insights = useInsights();

  const [activePage, setActivePage] = useState(0);
  const [ritualMode, setRitualMode] = useState<"morning" | "evening">(() =>
    new Date().getHours() < 16 ? "morning" : "evening",
  );
  const promptOne = drafts.morningPromptOne;
  const promptTwo = drafts.morningPromptTwo;

  const [newsScope, setNewsScope] = useState<"all" | NewsScope>("all");
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerIndex, setReaderIndex] = useState(0);
  const [refreshingNews, setRefreshingNews] = useState(false);

  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dashEnter = useRef(new Animated.Value(0)).current;

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    setToast({ message, onUndo });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    Animated.timing(dashEnter, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
    }).start();
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [dashEnter]);

  const hasLocation = Boolean(userLocation.city.trim() || userLocation.district.trim());
  useEffect(() => {
    if (hasLocation && localNews.length === 0) {
      refreshLocalNews();
    }
  }, [hasLocation, localNews.length, refreshLocalNews]);

  const today = new Date();
  const todayStr = today.toISOString().slice(0, 10);
  const formattedDate = today.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  const quoteItem = DAILY_QUOTES[today.getDate() % DAILY_QUOTES.length];

  const weekDays = useMemo(
    () =>
      insights.thisWeek.map((d) => ({
        date: d.date,
        hasActivity: d.minutes > 0 || d.completions > 0,
      })),
    [insights.thisWeek],
  );

  const pendingEvents = useMemo(
    () => events.filter((e) => !e.choice && e.firedAt.slice(0, 10) === todayStr),
    [events, todayStr],
  );
  const todayHabits = useMemo(
    () => habits.filter((h) => h.at.slice(0, 10) === todayStr),
    [habits, todayStr],
  );
  const importantEmails = useMemo(() => emails.filter((e) => e.isImportant), [emails]);

  const filteredNews = useMemo(
    () => localNews.filter((n) => (newsScope === "all" ? true : n.scope === newsScope)),
    [localNews, newsScope],
  );

  const goToTab = (tab: string) => {
    if (onNavigate) onNavigate(tab);
    else nav.navigate(tab);
  };

  const handleSaveRitual = () => {
    const p1 = promptOne.trim();
    const p2 = promptTwo.trim();
    if (!p1 && !p2) return;
    const prefix = ritualMode === "morning" ? "Morning Gratitude & Goal" : "Evening Highlight";
    const combined = [p1, p2].filter(Boolean).join(" — ");
    addNote(ritualMode === "morning" ? "focus" : "health", `${prefix}: ${combined}`);
    const log = quickLog(ritualMode === "morning" ? "focus" : "health");
    setDraft({ morningPromptOne: "", morningPromptTwo: "" });
    showToast(
      ritualMode === "morning" ? "Morning reflection saved" : "Evening reflection saved",
      () => undoHabitLog(log.id),
    );
  };

  const handleRefreshNews = async () => {
    setRefreshingNews(true);
    try {
      await refreshLocalNews();
      showToast("Updated nearby & district news");
    } finally {
      setRefreshingNews(false);
    }
  };

  const openStoryAt = (idx: number) => {
    const item = filteredNews[idx];
    if (item) markNewsRead(item.id);
    setReaderIndex(idx);
    setReaderOpen(true);
  };

  const pages: JournalPageDef[] = [
    {
      key: "journal",
      label: "Daily",
      icon: "book-open",
      render: () => (
        <>
          <ActiveTimerCard onSaved={(msg) => showToast(msg)} />

          <WeekCalendarStrip days={weekDays} />

          {/* Nearby District News Spotlight Card */}
          {localNews.length > 0 ? (
            <Card variant="silver" style={{ gap: tokens.space[8] }}>
              <Text style={ty.caption}>
                Nearby · {userLocation.district || userLocation.city || "Your district"}
              </Text>
              <Text style={[ty.title, { fontSize: 17, lineHeight: 23 }]}>
                {localNews[0].title}
              </Text>
              <Row style={{ gap: tokens.space[8], marginTop: 4 }}>
                <Button
                  label="Read story"
                  icon="book-open"
                  tone="secondary"
                  size="sm"
                  onPress={() => openStoryAt(0)}
                />
                <Button
                  label="All local news"
                  tone="ghost"
                  size="sm"
                  onPress={() => setActivePage(1)}
                />
              </Row>
            </Card>
          ) : null}

          {/* Ask Address / GPS Location Prompt when not yet set */}
          {!hasLocation ? (
            <LocationPromptCard
              onStatus={(msg) => {
                showToast(msg);
              }}
            />
          ) : null}

          {/* Daily Editorial Quote */}
          <Card variant="silver" style={{ gap: tokens.space[8] }}>
            <Text style={ty.label}>Quote of the Day</Text>
            <Text style={[styles.quoteText, { color: colors.ink }]}>"{quoteItem.quote}"</Text>
            <Text style={[ty.caption, { fontWeight: "600" }]}>— {quoteItem.author}</Text>
          </Card>

          {/* Morning & Evening Reflection Flow */}
          <Card variant={ritualMode === "morning" ? "cyan" : "evening"}>
            <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
              <Row style={{ gap: tokens.space[8] }}>
                <Feather
                  name={ritualMode === "morning" ? "sun" : "moon"}
                  size={18}
                  color={ritualMode === "morning" ? colors.morningGold : colors.accent}
                />
                <Text style={ty.title}>
                  {ritualMode === "morning" ? "Morning Reflection" : "Evening Reflection"}
                </Text>
              </Row>
              <Row>
                <Chip
                  label="Morning"
                  icon="sun"
                  selected={ritualMode === "morning"}
                  onPress={() => setRitualMode("morning")}
                  style={{ marginBottom: 0 }}
                />
                <Chip
                  label="Evening"
                  icon="moon"
                  selected={ritualMode === "evening"}
                  onPress={() => setRitualMode("evening")}
                  style={{ marginBottom: 0, marginRight: 0 }}
                />
              </Row>
            </Row>

            <View style={{ gap: tokens.space[8] }}>
              <Text style={ty.prompt}>
                {ritualMode === "morning"
                  ? "I am grateful for..."
                  : "Highlights of the day..."}
              </Text>
              <FocusedInput
                value={promptOne}
                onChangeText={(text) => setDraft({ morningPromptOne: text })}
                placeholder={
                  ritualMode === "morning"
                    ? "1. Quiet morning coffee, good health..."
                    : "1. Finished deep work sprint..."
                }
              />
              <Text style={ty.prompt}>
                {ritualMode === "morning"
                  ? "What would make today great?"
                  : "How could I have made today better?"}
              </Text>
              <FocusedInput
                value={promptTwo}
                onChangeText={(text) => setDraft({ morningPromptTwo: text })}
                placeholder={
                  ritualMode === "morning"
                    ? "Focus on top priority without distractions..."
                    : "Step away from screens 30 mins earlier..."
                }
              />
              <Button
                label={ritualMode === "morning" ? "Save Morning Entry" : "Save Evening Entry"}
                icon="check"
                tone={ritualMode === "morning" ? "primary" : "accent"}
                disabled={!promptOne.trim() && !promptTwo.trim()}
                onPress={handleSaveRitual}
              />
            </View>
          </Card>

          {/* Pending Routine Reminders */}
          <Card>
            <SectionTitle
              title={`Pending Reminders (${pendingEvents.length})`}
              icon="bell"
              right={
                <Button
                  label="All Alerts"
                  tone="ghost"
                  size="sm"
                  onPress={() => goToTab("Alerts")}
                />
              }
            />

            {pendingEvents.length === 0 ? (
              <View style={{ gap: tokens.space[8] }}>
                <View
                  style={[
                    styles.allCaughtUp,
                    {
                      backgroundColor: reminders.length === 0 ? colors.morningSubtle : colors.successSubtle,
                      borderColor: reminders.length === 0 ? colors.morningBorder : colors.successBorder,
                    },
                  ]}
                >
                  <Feather
                    name={reminders.length === 0 ? "target" : "check-circle"}
                    size={18}
                    color={reminders.length === 0 ? colors.primaryStrong : colors.success}
                  />
                  <Text style={[ty.body, { color: colors.ink, flex: 1 }]}>
                    {reminders.length === 0
                      ? "Add your own focus tasks to receive reminders and mobile alerts."
                      : "All scheduled focus reminders completed for today."}
                  </Text>
                </View>
                <Row style={{ gap: tokens.space[8] }}>
                  <Button
                    label={reminders.length === 0 ? "Add Focus Task" : "Manage Focus Tasks"}
                    icon="plus"
                    tone="cyanOutline"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => goToTab("Alerts")}
                  />
                  {mobileNumber ? (
                    <Button
                      label="Notify Mobile"
                      icon="smartphone"
                      tone="secondary"
                      size="sm"
                      style={{ flex: 1 }}
                      onPress={async () => {
                        const taskName = reminders[0]?.title || "Daily focus check-in";
                        const res = await notifyMobileNumber({
                          title: "Day-to-Dech Focus Reminder",
                          message: `Stay focused on: ${taskName}`,
                          context: "focus",
                        });
                        showToast(res.message);
                      }}
                    />
                  ) : null}
                </Row>
              </View>
            ) : (
              pendingEvents.map((evt) => {
                const catMeta = CATEGORY_META[evt.category];
                const pMeta = PRIORITY_META[evt.tier];
                const isCrit = evt.tier === "critical";
                const accentStrip = isCrit
                  ? colors.critical
                  : evt.tier === "important"
                  ? colors.morningGold
                  : colors.silver;

                return (
                  <View
                    key={evt.id}
                    style={[
                      styles.alertCard,
                      {
                        backgroundColor: colors.bgElevated,
                        borderColor: colors.line,
                        borderLeftColor: accentStrip,
                        borderLeftWidth: 3,
                      },
                      isCrit && {
                        borderColor: colors.criticalBorder,
                        backgroundColor: colors.criticalSubtle,
                      },
                    ]}
                  >
                    <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
                      <Text style={[ty.subtitle, { flex: 1 }]}>{evt.title}</Text>
                      <Badge
                        label={pMeta.label.toUpperCase()}
                        tone={isCrit ? "critical" : evt.tier === "important" ? "review" : "silver"}
                      />
                    </Row>
                    <Text style={ty.caption}>
                      Due{" "}
                      {new Date(evt.firedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      · {catMeta.label}
                    </Text>

                    {evt.escalationLevel && evt.escalationLevel > 0 ? (
                      <Text style={[ty.caption, { color: colors.critical, fontWeight: "700" }]}>
                        {evt.escalationLevel === 1 ? "2-minute nudge active" : "Caregiver notified"}
                      </Text>
                    ) : null}

                    <Row style={{ gap: tokens.space[8], marginTop: tokens.space[8] }}>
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
                        label="Snooze"
                        tone="secondary"
                        size="sm"
                        style={{ flex: 1 }}
                        onPress={() => {
                          resolveAlert(evt.id, "snooze");
                          showToast(`Snoozed "${evt.title}" (15m)`, () => reopenAlert(evt.id));
                        }}
                      />
                      <Button
                        label="Skip"
                        tone="ghost"
                        size="sm"
                        style={{ flex: 1 }}
                        onPress={() => {
                          resolveAlert(evt.id, "skip", "Skipped from Journal");
                          showToast(`Skipped "${evt.title}"`, () => reopenAlert(evt.id));
                        }}
                      />
                    </Row>
                  </View>
                );
              })
            )}
          </Card>
        </>
      ),
    },
    {
      key: "news",
      label: "Local News",
      icon: "map-pin",
      render: () => (
        <>
          <LocationPromptCard compact onStatus={(msg) => showToast(msg)} />

          {hasLocation ? (
            <Card>
              <SectionTitle
                title="Nearby & District News"
                icon="compass"
                right={
                  <Button
                    label={refreshingNews ? "Refreshing..." : "Refresh"}
                    icon="refresh-cw"
                    tone="cyanOutline"
                    size="sm"
                    disabled={refreshingNews}
                    onPress={handleRefreshNews}
                  />
                }
              />
              <Text style={ty.caption}>
                Curated updates for{" "}
                <Text style={{ fontWeight: "700", color: colors.ink }}>
                  {userLocation.neighborhood || userLocation.city}
                </Text>{" "}
                and{" "}
                <Text style={{ fontWeight: "700", color: colors.ink }}>
                  {userLocation.district}
                </Text>
                . Tap any card to open the animated reader with your reference picture.
              </Text>

              <Row>
                {(
                  [
                    { key: "all", label: `All (${localNews.length})` },
                    {
                      key: "nearby",
                      label: `Nearby (${localNews.filter((n) => n.scope === "nearby").length})`,
                    },
                    {
                      key: "district",
                      label: `District (${localNews.filter((n) => n.scope === "district").length})`,
                    },
                  ] as const
                ).map((item) => (
                  <Chip
                    key={item.key}
                    label={item.label}
                    selected={newsScope === item.key}
                    onPress={() => setNewsScope(item.key)}
                  />
                ))}
              </Row>

              {filteredNews.length === 0 ? (
                <Text style={ty.muted}>No stories found in this scope yet.</Text>
              ) : (
                filteredNews.map((item, idx) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Read local story: ${item.title}`}
                    onPress={() => openStoryAt(idx)}
                    style={({ pressed }) => [
                      styles.newsCard,
                      {
                        backgroundColor: colors.bgElevated,
                        borderColor: item.read ? colors.line : colors.primaryBorder,
                      },
                      pressed && { opacity: 0.85 },
                      Platform.OS === "web" && ({ cursor: "pointer" } as ViewStyle),
                    ]}
                  >
                    <Image
                      source={getNewsEditorialImage(
                        item.imageKey,
                        item.customImageUri ?? userReferenceImageUri,
                      )}
                      style={styles.newsThumb}
                      resizeMode="cover"
                    />
                    <View style={{ padding: tokens.space[12], gap: 6 }}>
                      <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
                        <Row style={{ gap: 6 }}>
                          <Badge
                            label={item.scope === "nearby" ? "NEARBY" : "DISTRICT"}
                            tone={item.scope === "nearby" ? "primary" : "accent"}
                          />
                          {typeof item.distanceKm === "number" ? (
                            <Badge label={`${item.distanceKm.toFixed(1)} KM`} tone="silver" />
                          ) : null}
                        </Row>
                        {item.savedToJournal ? (
                          <Badge label="IN JOURNAL" icon="bookmark" tone="success" />
                        ) : null}
                      </Row>

                      <Text style={[ty.title, { fontSize: 17, lineHeight: 23 }]}>
                        {item.title}
                      </Text>
                      <Text style={ty.caption} numberOfLines={2}>
                        {item.summary}
                      </Text>

                      <Row style={{ justifyContent: "space-between", marginTop: 4 }}>
                        <Text style={[ty.caption, { fontWeight: "600", color: colors.primaryStrong }]}>
                          {item.source} · {item.locationLabel}
                        </Text>
                        <Row style={{ gap: 6 }}>
                          <Button
                            label="Read"
                            icon="book-open"
                            tone="cyanOutline"
                            size="sm"
                            onPress={() => openStoryAt(idx)}
                          />
                          <Button
                            label={item.savedToJournal ? "Saved" : "Save"}
                            icon={item.savedToJournal ? "check" : "bookmark"}
                            tone="secondary"
                            size="sm"
                            onPress={() => {
                              saveNewsToJournal(item.id);
                              showToast("Saved news story to your Journal notes");
                            }}
                          />
                          <Button
                            label="Share"
                            icon="share-2"
                            tone="ghost"
                            size="sm"
                            onPress={async () => {
                              const ok = await shareText(
                                item.title,
                                `${item.summary}\n\n${item.source} · ${item.locationLabel}`,
                              );
                              if (ok) showToast("Shared story summary");
                            }}
                          />
                        </Row>
                      </Row>
                    </View>
                  </Pressable>
                ))
              )}
            </Card>
          ) : null}
        </>
      ),
    },
    {
      key: "focus",
      label: "Focus",
      icon: "clock",
      render: () => (
        <>
          <ActiveTimerCard onSaved={(msg) => showToast(msg)} />

          {/* Protected Important Emails Spotlight */}
          <Card variant="silver">
            <SectionTitle
              title="Important Emails"
              icon="mail"
              right={
                vaultLocked ? (
                  <Badge label="LOCKED" icon="lock" tone="silver" />
                ) : (
                  <Badge label={`${importantEmails.length} IMPORTANT`} tone="primary" />
                )
              }
            />
            {vaultLocked ? (
              <View style={{ gap: tokens.space[12] }}>
                <Text style={ty.caption}>
                  {importantEmails.length} important emails are protected in your Private Vault.
                </Text>
                <Row style={{ gap: tokens.space[8] }}>
                  <Button
                    label="Unlock Inbox"
                    icon="unlock"
                    tone="primary"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => goToTab("AI Inbox")}
                  />
                  <Button
                    label="Email Queries"
                    icon="search"
                    tone="secondary"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => goToTab("Queries")}
                  />
                </Row>
              </View>
            ) : importantEmails.length === 0 ? (
              <Text style={ty.caption}>No important emails flagged right now.</Text>
            ) : (
              <View style={{ gap: tokens.space[8] }}>
                {importantEmails.slice(0, 3).map((mail) => {
                  const catName =
                    emailCategories.find((c) => c.id === mail.categoryId)?.name ?? "Categorized";
                  return (
                    <View
                      key={mail.id}
                      style={[
                        styles.importantMailRow,
                        { backgroundColor: colors.surface, borderColor: colors.line },
                      ]}
                    >
                      <Text style={[ty.body, { fontWeight: "700" }]} numberOfLines={1}>
                        {mail.subject}
                      </Text>
                      <Text style={ty.caption} numberOfLines={1}>
                        {catName} · {mail.importanceReason ?? mail.sender}
                      </Text>
                    </View>
                  );
                })}
                <Row style={{ gap: tokens.space[8] }}>
                  <Button
                    label="Open Inbox"
                    icon="inbox"
                    tone="cyanOutline"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => goToTab("AI Inbox")}
                  />
                  <Button
                    label="Query Mail"
                    icon="search"
                    tone="secondary"
                    size="sm"
                    style={{ flex: 1 }}
                    onPress={() => goToTab("Queries")}
                  />
                </Row>
              </View>
            )}
          </Card>

          {/* Quick 1-Tap Habit Log with Undo */}
          <Card>
            <SectionTitle title={`Quick Ritual Check-in (${todayHabits.length} today)`} icon="zap" />
            <Text style={ty.caption}>Tap to log an adherence touchpoint, with instant Undo:</Text>
            <Row>
              {(["health", "work", "focus", "chores", "admin", "social"] as TaskCategory[]).map(
                (cat) => (
                  <Chip
                    key={cat}
                    label={`+ ${CATEGORY_META[cat].label.split(" ")[0]}`}
                    dotColor={CATEGORY_META[cat].color}
                    onPress={() => {
                      const created = quickLog(cat);
                      showToast(`Logged ${CATEGORY_META[cat].label}`, () =>
                        undoHabitLog(created.id),
                      );
                    }}
                  />
                ),
              )}
            </Row>
          </Card>

          {/* Daily Progress Summary Strip */}
          <Card>
            <SectionTitle
              title="Weekly Rhythm"
              icon="trending-up"
              right={
                <Button
                  label="Insights"
                  icon="bar-chart-2"
                  tone="cyanOutline"
                  size="sm"
                  onPress={() => goToTab("Insights")}
                />
              }
            />
            <Row style={{ gap: tokens.space[8] }}>
              <StatTile
                label="Focus"
                value={`${insights.totalMinutes}m`}
                sublabel="Total logged"
                tone="cyan"
                icon="clock"
              />
              <StatTile
                label="Adherence"
                value={`${(insights.completionRate * 100).toFixed(0)}%`}
                sublabel="On-time rate"
                tone="success"
                icon="check-circle"
              />
              <StatTile
                label="Streak"
                value={`${insights.streak}d`}
                sublabel="Active run"
                tone="default"
                icon="award"
              />
            </Row>
          </Card>
        </>
      ),
    },
  ];

  return (
    <Screen
      eyebrow={`One Life, One Ecosystem · ${formattedDate}`}
      title="Day-to-Dech"
      subtitle={`${insights.streak}-day streak · ${(insights.completionRate * 100).toFixed(0)}% routine adherence`}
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
      <Animated.View
        style={{
          opacity: dashEnter,
          transform: [
            {
              translateY: dashEnter.interpolate({
                inputRange: [0, 1],
                outputRange: [14, 0],
              }),
            },
          ],
        }}
      >
        <JournalPageTurner
          pages={pages}
          activePage={activePage}
          onChangePage={setActivePage}
        />
      </Animated.View>

      {readerOpen ? (
        <Suspense fallback={null}>
          <LazyJournalNewsReader
            items={filteredNews}
            activeIndex={readerIndex}
            visible={readerOpen}
            onClose={() => setReaderOpen(false)}
            onChangeIndex={(nextIdx) => {
              const item = filteredNews[nextIdx];
              if (item) markNewsRead(item.id);
              setReaderIndex(nextIdx);
            }}
          />
        </Suspense>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  quoteText: {
    fontFamily: SERIF_FONT,
    fontStyle: "italic",
    fontSize: 18,
    lineHeight: 26,
  },
  focusRingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
  },
  focusRingOuter: {
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 7,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  focusRingArc: {
    position: "absolute",
    top: -7,
    left: -7,
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 7,
  },
  focusRingReadout: {
    fontSize: 17,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  timerBox: {
    paddingVertical: tokens.space[16],
    paddingHorizontal: tokens.space[16],
    alignItems: "center",
    borderRadius: tokens.radius.md,
    borderWidth: 1,
  },
  timerReadout: {
    fontFamily: SERIF_FONT,
    fontSize: 46,
    fontWeight: "700",
    letterSpacing: 1.5,
    fontVariant: ["tabular-nums"],
  },
  categoryPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: tokens.space[12],
    paddingVertical: 6,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    marginTop: tokens.space[8],
  },
  importantMailRow: {
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    gap: 4,
  },
  allCaughtUp: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space[12],
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.space[12],
  },
  alertCard: {
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    gap: tokens.space[4],
  },
  newsCard: {
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    overflow: "hidden",
  },
  newsThumb: {
    width: "100%",
    height: 132,
  },
});
