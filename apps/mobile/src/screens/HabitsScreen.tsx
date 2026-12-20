import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { StyleSheet, Text, View } from "react-native";
import { CATEGORY_META, TASK_CATEGORIES, TaskCategory, tokens } from "@routine/shared";
import {
  Badge,
  Button,
  Card,
  CATEGORY_ICON_MAP,
  Chip,
  FocusedInput,
  Row,
  Screen,
  SectionTitle,
  ToastBar,
  useAppTheme,
  useThemedType,
} from "../components/ui";
import { useAppStore, useInsights } from "../store/useAppStore";

export function HabitsScreen() {
  const { colors } = useAppTheme();
  const ty = useThemedType();

  const habits = useAppStore((s) => s.habits);
  const notes = useAppStore((s) => s.notes);
  const quickLog = useAppStore((s) => s.quickLog);
  const undoHabitLog = useAppStore((s) => s.undoHabitLog);
  const addNote = useAppStore((s) => s.addNote);
  const deleteNote = useAppStore((s) => s.deleteNote);
  const restoreNote = useAppStore((s) => s.restoreNote);
  const drafts = useAppStore((s) => s.drafts);
  const setDraft = useAppStore((s) => s.setDraft);
  const insights = useInsights();

  const [noteCategory, setNoteCategory] = useState<TaskCategory>("health");
  const noteBody = drafts.habitNoteBody;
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

  const handleQuickLog = (cat: TaskCategory) => {
    const created = quickLog(cat);
    showToast(`Logged ${CATEGORY_META[cat].label}`, () => undoHabitLog(created.id));
  };

  const handleAddNote = () => {
    if (!noteBody.trim()) return;
    addNote(noteCategory, noteBody.trim());
    setDraft({ habitNoteBody: "" });
    showToast("Journal reflection saved");
  };

  const handleDeleteNote = (noteId: string) => {
    const removed = deleteNote(noteId);
    if (removed) {
      showToast("Note deleted", () => restoreNote(removed));
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayHabits = useMemo(
    () => habits.filter((h) => h.at.slice(0, 10) === todayStr),
    [habits, todayStr],
  );

  return (
    <Screen
      eyebrow="Daily Rituals & Reflections"
      title="Rituals & Notes"
      subtitle={`${todayHabits.length} check-ins today · ${insights.streak}-day streak`}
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
      <Card>
        <SectionTitle title="One-Tap Habit Logging" icon="zap" />
        <Text style={ty.caption}>
          Tap any category for instant logging with one-tap Undo:
        </Text>
        <View style={styles.grid}>
          {TASK_CATEGORIES.map((cat) => {
            const meta = CATEGORY_META[cat];
            const count = habits.filter((h) => h.category === cat).length;
            return (
              <View
                key={cat}
                style={[
                  styles.gridItem,
                  { backgroundColor: colors.bgElevated, borderColor: colors.line },
                ]}
              >
                <Row style={{ justifyContent: "space-between", gap: tokens.space[4] }}>
                  <View
                    style={[
                      styles.catIconBadge,
                      { backgroundColor: `${meta.color}1C`, borderColor: `${meta.color}4D` },
                    ]}
                  >
                    <Feather name={CATEGORY_ICON_MAP[cat]} size={14} color={meta.color} />
                  </View>
                  <Badge label={`${count}`} tone="silver" />
                </Row>
                <Text style={[ty.body, { fontWeight: "700" }]} numberOfLines={1}>
                  {meta.label}
                </Text>
                <Text style={[ty.caption, { fontSize: 12 }]} numberOfLines={2}>
                  {meta.description}
                </Text>
                <Button
                  label={`Log ${meta.label.split(" ")[0]}`}
                  icon="plus"
                  tone="cyanOutline"
                  size="sm"
                  onPress={() => handleQuickLog(cat)}
                />
              </View>
            );
          })}
        </View>
      </Card>

      <Card variant="cyan">
        <SectionTitle title="Journal Entry & Affirmation" icon="edit-3" />
        <Text style={ty.caption}>
          Capture daily gratitude, affirmations, energy levels, or reflections:
        </Text>
        <Row>
          {TASK_CATEGORIES.map((cat) => (
            <Chip
              key={cat}
              label={CATEGORY_META[cat].label.split(" ")[0]}
              dotColor={CATEGORY_META[cat].color}
              selected={noteCategory === cat}
              onPress={() => setNoteCategory(cat)}
            />
          ))}
        </Row>
        <FocusedInput
          value={noteBody}
          onChangeText={(text) => setDraft({ habitNoteBody: text })}
          placeholder={`Add reflection for ${CATEGORY_META[noteCategory].label}...`}
          multiline
          numberOfLines={3}
          style={{ minHeight: 80, textAlignVertical: "top" }}
        />
        <Button
          label="Save Note"
          icon="check"
          tone="primary"
          disabled={!noteBody.trim()}
          onPress={handleAddNote}
        />
      </Card>

      <Card>
        <SectionTitle title={`Recent Notes (${notes.length})`} icon="file-text" />
        {notes.length === 0 ? (
          <Text style={ty.muted}>No notes logged yet.</Text>
        ) : (
          notes.slice(0, 8).map((n) => (
            <View
              key={n.id}
              style={[styles.noteItem, { borderBottomColor: colors.line }]}
            >
              <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
                <Badge label={CATEGORY_META[n.category].label.toUpperCase()} tone="primary" />
                <Text style={ty.caption}>
                  {new Date(n.at).toLocaleDateString()} ·{" "}
                  {new Date(n.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </Text>
              </Row>
              <Text style={[ty.body, { color: colors.ink, marginTop: tokens.space[4] }]}>
                {n.body}
              </Text>
              <View style={{ alignSelf: "flex-end", marginTop: tokens.space[4] }}>
                <Button
                  label="Delete"
                  icon="trash-2"
                  tone="ghost"
                  size="sm"
                  onPress={() => handleDeleteNote(n.id)}
                />
              </View>
            </View>
          ))
        )}
      </Card>

      <Card>
        <SectionTitle title="Recent Habit Touchpoints" icon="activity" />
        {habits.slice(0, 8).map((h) => (
          <Row
            key={h.id}
            style={[styles.historyRow, { borderBottomColor: colors.line }]}
          >
            <Row style={{ gap: tokens.space[8], flex: 1 }}>
              <View
                style={[
                  styles.catIconBadge,
                  {
                    backgroundColor: `${CATEGORY_META[h.category].color}1C`,
                    borderColor: `${CATEGORY_META[h.category].color}4D`,
                  },
                ]}
              >
                <Feather
                  name={CATEGORY_ICON_MAP[h.category]}
                  size={13}
                  color={CATEGORY_META[h.category].color}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[ty.body, { fontWeight: "600" }]}>
                  {CATEGORY_META[h.category].label}
                </Text>
                <Text style={ty.caption}>
                  {new Date(h.at).toLocaleDateString()} at{" "}
                  {new Date(h.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </Text>
              </View>
            </Row>
            <Badge label="LOGGED" icon="check" tone="success" />
          </Row>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: tokens.space[8],
  },
  gridItem: {
    flexGrow: 1,
    flexBasis: "46%",
    minWidth: 152,
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    gap: tokens.space[8],
  },
  catIconBadge: {
    width: 28,
    height: 28,
    borderRadius: tokens.radius.sm,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  noteItem: {
    paddingVertical: tokens.space[12],
    borderBottomWidth: 1,
    gap: tokens.space[4],
  },
  historyRow: {
    justifyContent: "space-between",
    paddingVertical: tokens.space[8],
    borderBottomWidth: 1,
    gap: tokens.space[8],
  },
});
