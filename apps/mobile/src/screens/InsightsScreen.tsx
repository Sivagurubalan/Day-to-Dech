import React, { useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { StyleSheet, Text, View } from "react-native";
import { CATEGORY_META, tokens } from "@routine/shared";
import {
  Badge,
  Card,
  CATEGORY_ICON_MAP,
  Chip,
  Row,
  Screen,
  SectionTitle,
  StatTile,
  useAppTheme,
  useThemedType,
} from "../components/ui";
import { useAppStore, useInsights } from "../store/useAppStore";

export function InsightsScreen() {
  const { colors } = useAppTheme();
  const ty = useThemedType();

  const insights = useInsights();
  const sessions = useAppStore((s) => s.sessions);
  const [metric, setMetric] = useState<"minutes" | "completions">("minutes");

  const allDays = [...insights.thisWeek, ...insights.lastWeek];
  const maxDayVal = Math.max(
    1,
    ...allDays.map((d) => (metric === "minutes" ? d.minutes : d.completions)),
  );

  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  return (
    <Screen
      eyebrow="Analytics & Telemetry"
      title="Insights & Adherence"
      subtitle="Unified dataset — category share and weekly bars stay in sync"
      rightAction={
        <Badge
          label={`${insights.streak}D STREAK`}
          icon="award"
          tone={insights.streak > 0 ? "primary" : "silver"}
        />
      }
    >
      <Row style={{ gap: tokens.space[8] }}>
        <StatTile
          label="Total Focus"
          value={`${Math.floor(insights.totalMinutes / 60)}h ${insights.totalMinutes % 60}m`}
          sublabel={`${insights.totalMinutes} tracked mins`}
          tone="cyan"
          icon="clock"
        />
        <StatTile
          label="Adherence"
          value={`${(insights.completionRate * 100).toFixed(0)}%`}
          sublabel="Resolved on time"
          tone="success"
          icon="check-circle"
        />
        <StatTile
          label="Streak"
          value={`${insights.streak}d`}
          sublabel="Consecutive days"
          tone="review"
          icon="zap"
        />
      </Row>

      <Card>
        <SectionTitle title="Category Share of Time" icon="pie-chart" />
        <Text style={ty.caption}>Breakdown across fixed life routine taxonomy:</Text>

        <View
          style={[
            styles.stackedBarContainer,
            { backgroundColor: colors.surfaceSilver, borderColor: colors.line },
          ]}
        >
          {insights.slices.map((slice) => {
            const widthPct = `${Math.max(2, Math.round(slice.share * 100))}%` as any;
            return (
              <View
                key={slice.category}
                style={[
                  styles.stackedSegment,
                  {
                    width: widthPct,
                    backgroundColor: CATEGORY_META[slice.category].color,
                  },
                ]}
              />
            );
          })}
        </View>

        <View style={{ gap: tokens.space[8], marginTop: tokens.space[4] }}>
          {insights.slices.map((slice) => {
            const meta = CATEGORY_META[slice.category];
            const pct = (slice.share * 100).toFixed(1);
            return (
              <Row
                key={slice.category}
                style={[styles.sliceRow, { borderBottomColor: colors.line }]}
              >
                <Row style={{ gap: tokens.space[8], flex: 1 }}>
                  <View style={[styles.colorDot, { backgroundColor: meta.color }]} />
                  <Feather name={CATEGORY_ICON_MAP[slice.category]} size={13} color={meta.color} />
                  <Text style={[ty.body, { fontWeight: "500" }]}>{meta.label}</Text>
                </Row>
                <Row style={{ gap: tokens.space[12] }}>
                  <Text style={ty.caption}>{slice.minutes} min</Text>
                  <Text
                    style={[
                      ty.body,
                      {
                        fontWeight: "700",
                        minWidth: 48,
                        textAlign: "right",
                        fontVariant: ["tabular-nums"],
                      },
                    ]}
                  >
                    {pct}%
                  </Text>
                </Row>
              </Row>
            );
          })}
        </View>
      </Card>

      <Card variant="silver">
        <SectionTitle
          title="Weekly Activity"
          icon="bar-chart-2"
          right={
            <Row>
              <Chip
                label="Mins"
                selected={metric === "minutes"}
                onPress={() => setMetric("minutes")}
              />
              <Chip
                label="Done"
                selected={metric === "completions"}
                onPress={() => setMetric("completions")}
              />
            </Row>
          }
        />

        <Row style={{ gap: tokens.space[16] }}>
          <Row style={{ gap: 6 }}>
            <View style={[styles.legendSwatch, { backgroundColor: colors.primary }]} />
            <Text style={ty.caption}>This Week</Text>
          </Row>
          <Row style={{ gap: 6 }}>
            <View style={[styles.legendSwatch, { backgroundColor: colors.lineStrong }]} />
            <Text style={ty.caption}>Last Week</Text>
          </Row>
          <Text style={[ty.caption, { color: colors.inkSubtle }]}>
            ({metric === "minutes" ? "minutes" : "events done"})
          </Text>
        </Row>

        <View
          style={[
            styles.chartArea,
            { backgroundColor: colors.surface, borderColor: colors.line },
          ]}
        >
          {insights.thisWeek.map((day, idx) => {
            const lastDay = insights.lastWeek[idx];
            const thisVal = metric === "minutes" ? day.minutes : day.completions;
            const lastVal = lastDay
              ? metric === "minutes"
                ? lastDay.minutes
                : lastDay.completions
              : 0;

            const thisHeight = Math.max(6, Math.round((thisVal / maxDayVal) * 108));
            const lastHeight = Math.max(6, Math.round((lastVal / maxDayVal) * 108));

            return (
              <View key={day.date} style={styles.barColumn}>
                <View style={styles.barPair}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: lastHeight,
                        backgroundColor: colors.lineStrong,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.bar,
                      {
                        height: thisHeight,
                        backgroundColor: colors.primary,
                      },
                    ]}
                  />
                </View>
                <Text style={[ty.caption, { fontSize: 11, textAlign: "center", marginTop: 6 }]}>
                  {dayNames[idx]}
                </Text>
              </View>
            );
          })}
        </View>
      </Card>

      <Card>
        <SectionTitle title={`Logged Focus Sessions (${sessions.length})`} icon="clock" />
        {sessions.length === 0 ? (
          <Text style={ty.muted}>No completed sessions yet. Start a timer from the Journal tab.</Text>
        ) : (
          sessions.slice(0, 6).map((ses) => (
            <Row
              key={ses.id}
              style={[styles.sessionRow, { borderBottomColor: colors.line }]}
            >
              <Row style={{ gap: tokens.space[8], flex: 1 }}>
                <Feather
                  name={CATEGORY_ICON_MAP[ses.category]}
                  size={15}
                  color={CATEGORY_META[ses.category].color}
                />
                <View>
                  <Text style={[ty.body, { fontWeight: "600" }]}>
                    {CATEGORY_META[ses.category].label}
                  </Text>
                  <Text style={ty.caption}>
                    {new Date(ses.startedAt).toLocaleDateString()} at{" "}
                    {new Date(ses.startedAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                </View>
              </Row>
              <Badge label={`${ses.minutes} MINS`} tone="primary" />
            </Row>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stackedBarContainer: {
    height: 14,
    borderRadius: tokens.radius.pill,
    overflow: "hidden",
    flexDirection: "row",
    gap: 2,
    padding: 2,
    borderWidth: 1,
  },
  stackedSegment: {
    height: "100%",
    borderRadius: tokens.radius.pill,
  },
  sliceRow: {
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: tokens.radius.pill,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  chartArea: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    height: 148,
    paddingTop: tokens.space[16],
    paddingHorizontal: tokens.space[4],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    paddingBottom: tokens.space[8],
  },
  barColumn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  barPair: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 4,
  },
  bar: {
    width: 11,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  sessionRow: {
    justifyContent: "space-between",
    paddingVertical: tokens.space[8],
    borderBottomWidth: 1,
  },
});
