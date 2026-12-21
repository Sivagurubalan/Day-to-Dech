import React, { useMemo, useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { tokens } from "@routine/shared";
import { EmailVaultGate } from "../components/EmailVaultGate";
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  FocusedInput,
  Row,
  Screen,
  SectionTitle,
  StatTile,
  useAppTheme,
  useThemedType,
} from "../components/ui";
import { useAppStore } from "../store/useAppStore";

type QueryPreset =
  | "important"
  | "all"
  | "utility_bills"
  | "client_threads"
  | "health_care"
  | "security_alerts"
  | "needs_review";

const PRESETS: { key: QueryPreset; label: string }[] = [
  { key: "important", label: "Important" },
  { key: "all", label: "All Mail" },
  { key: "utility_bills", label: "Bills & Due" },
  { key: "client_threads", label: "Clients" },
  { key: "health_care", label: "Health" },
  { key: "security_alerts", label: "Security" },
  { key: "needs_review", label: "Needs Review" },
];

export function QueriesScreen() {
  const { colors } = useAppTheme();
  const ty = useThemedType();

  const emails = useAppStore((s) => s.emails);
  const categories = useAppStore((s) => s.emailCategories);
  const account = useAppStore((s) => s.account);
  const vaultLocked = useAppStore((s) => s.emailVault.locked);
  const lockEmailVault = useAppStore((s) => s.lockEmailVault);
  const connectMailbox = useAppStore((s) => s.connectMailbox);
  const checkAndCategorizeEmails = useAppStore((s) => s.checkAndCategorizeEmails);

  const [connectEmailInput, setConnectEmailInput] = useState("");
  const [connectProvider, setConnectProvider] = useState<"gmail" | "outlook">("gmail");
  const addCustomEmailCheck = useAppStore((s) => s.addCustomEmailCheck);
  const assignEmailCategory = useAppStore((s) => s.assignEmailCategory);
  const toggleEmailImportant = useAppStore((s) => s.toggleEmailImportant);

  const [queryText, setQueryText] = useState("");
  const [preset, setPreset] = useState<QueryPreset>("important");
  const [checking, setChecking] = useState(false);
  const [scanResult, setScanResult] = useState<string | null>(null);

  const [showClassifierTest, setShowClassifierTest] = useState(false);
  const [testSender, setTestSender] = useState("");
  const [testSubject, setTestSubject] = useState("");
  const [testSnippet, setTestSnippet] = useState("");

  const activeCats = useMemo(() => categories.filter((c) => !c.mergedIntoId), [categories]);
  const catById = useMemo(() => new Map(activeCats.map((c) => [c.id, c])), [activeCats]);

  const matchedEmails = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return emails.filter((mail) => {
      const cat = mail.categoryId ? catById.get(mail.categoryId) : undefined;
      const catKey = mail.needsReview ? "needs_review" : cat?.stableKey ?? "";

      let passesPreset = true;
      if (preset === "important") {
        passesPreset = Boolean(mail.isImportant);
      } else if (preset !== "all") {
        passesPreset = catKey === preset;
      }

      if (!passesPreset) return false;
      if (!q) return true;

      const haystack = `${mail.sender} ${mail.subject} ${mail.snippet} ${cat?.name ?? ""} ${
        mail.importanceReason ?? ""
      } ${mail.isImportant ? "important urgent" : ""}`.toLowerCase();

      return q.split(/\s+/).every((term) => haystack.includes(term));
    });
  }, [emails, catById, preset, queryText]);

  const categoryBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const mail of matchedEmails) {
      const label = mail.needsReview
        ? "Needs Review"
        : catById.get(mail.categoryId ?? "")?.name ?? "Other";
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [matchedEmails, catById]);

  const handleCheckEmails = async () => {
    setChecking(true);
    try {
      const res = await checkAndCategorizeEmails();
      setScanResult(
        res.newCount > 0
          ? `Checked ${res.checked} emails: ${res.newCount} new categorized, ${res.importantCount} important.`
          : `Checked ${res.checked} emails: all categorized (${res.importantCount} important).`,
      );
    } finally {
      setChecking(false);
    }
  };

  const handleClassifyCustom = () => {
    if (!testSubject.trim()) return;
    const created = addCustomEmailCheck(testSender, testSubject, testSnippet);
    const assignedName = catById.get(created.categoryId ?? "")?.name ?? "Needs Review";
    setScanResult(
      `Classified "${created.subject}" -> ${assignedName}${
        created.isImportant ? " (Marked IMPORTANT)" : ""
      }`,
    );
    setTestSender("");
    setTestSubject("");
    setTestSnippet("");
    setShowClassifierTest(false);
    setPreset("all");
  };

  if (!account) {
    return (
      <Screen
        eyebrow="Protected Email Intelligence"
        title="Email Queries"
        subtitle="Query, verify, and inspect categorized mail safely"
      >
        <Card variant="cyan">
          <SectionTitle title="Connect Mailbox to Query Emails" icon="search" />
          <Text style={ty.caption}>
            Enter your email address to enable categorized search, bill detection, and PIN vault
            protection.
          </Text>
          <Row>
            {(["gmail", "outlook"] as const).map((prov) => (
              <Chip
                key={prov}
                label={prov === "gmail" ? "Gmail" : "Outlook"}
                selected={connectProvider === prov}
                onPress={() => setConnectProvider(prov)}
              />
            ))}
          </Row>
          <FocusedInput
            value={connectEmailInput}
            onChangeText={setConnectEmailInput}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Button
            label="Connect Mailbox"
            icon="check"
            tone="primary"
            disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(connectEmailInput.trim())}
            onPress={() => {
              connectMailbox(connectProvider, connectEmailInput.trim());
              setConnectEmailInput("");
            }}
          />
        </Card>
      </Screen>
    );
  }

  if (vaultLocked) {
    return (
      <Screen
        eyebrow="Protected Email Intelligence"
        title="Email Queries"
        subtitle="Protected behind your personal Privacy PIN"
        rightAction={<Badge label="LOCKED" icon="lock" tone="silver" />}
      >
        <EmailVaultGate featureName="Email Queries" />
      </Screen>
    );
  }

  const thumbSearchBar = (
    <View style={{ gap: tokens.space[8] }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          {PRESETS.map((item) => (
            <Chip
              key={item.key}
              label={item.label}
              selected={preset === item.key}
              onPress={() => setPreset(item.key)}
              style={{ marginBottom: 0 }}
            />
          ))}
        </View>
      </ScrollView>
      <Row style={{ gap: tokens.space[8] }}>
        <View style={{ flex: 1 }}>
          <FocusedInput
            value={queryText}
            onChangeText={setQueryText}
            placeholder="Search protected emails: bills, sarah, due..."
            accessibilityLabel="Email query search"
          />
        </View>
        {queryText.length > 0 ? (
          <Button label="Clear" tone="ghost" size="sm" onPress={() => setQueryText("")} />
        ) : (
          <Button
            label={checking ? "..." : "Check Mail"}
            icon="refresh-cw"
            tone="primary"
            size="sm"
            disabled={checking}
            onPress={handleCheckEmails}
          />
        )}
      </Row>
    </View>
  );

  return (
    <Screen
      eyebrow="Protected Email Intelligence"
      title="Email Queries"
      subtitle="One-handed search & live categorization for protected mail"
      rightAction={
        <Button
          label="Lock"
          icon="lock"
          tone="secondary"
          size="sm"
          onPress={lockEmailVault}
        />
      }
      bottomBar={thumbSearchBar}
    >
      <Card variant="silver">
        <SectionTitle
          title="Query Summary"
          icon="layers"
          right={
            <Button
              label={showClassifierTest ? "Hide Test" : "Check Email"}
              icon="plus-circle"
              tone="cyanOutline"
              size="sm"
              onPress={() => setShowClassifierTest(!showClassifierTest)}
            />
          }
        />
        <Row style={{ gap: tokens.space[8] }}>
          <StatTile
            label="Matched"
            value={`${matchedEmails.length}`}
            sublabel="In current filter"
            tone="cyan"
            icon="mail"
          />
          <StatTile
            label="Important"
            value={`${matchedEmails.filter((m) => m.isImportant).length}`}
            sublabel="Priority flagged"
            tone="review"
            icon="star"
          />
        </Row>
        {categoryBreakdown.length > 0 ? (
          <Row style={{ gap: tokens.space[8] }}>
            {categoryBreakdown.map(([catName, count]) => (
              <Badge key={catName} label={`${catName}: ${count}`} tone="silver" />
            ))}
          </Row>
        ) : null}

        {scanResult ? (
          <View
            style={[
              styles.scanBanner,
              { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
            ]}
          >
            <Feather name="shield" size={14} color={colors.primaryStrong} />
            <Text style={[ty.caption, { color: colors.ink, flex: 1 }]}>{scanResult}</Text>
          </View>
        ) : null}

        {showClassifierTest ? (
          <View
            style={[
              styles.customCheckBox,
              { backgroundColor: colors.surface, borderColor: colors.lineStrong },
            ]}
          >
            <Text style={[ty.subtitle, { fontSize: 15 }]}>
              Check & Categorize Incoming Email
            </Text>
            <FocusedInput
              value={testSender}
              onChangeText={setTestSender}
              placeholder="Sender (e.g., clinic@health.org or billing@isp.com)"
            />
            <FocusedInput
              value={testSubject}
              onChangeText={setTestSubject}
              placeholder="Subject (e.g., Urgent Invoice Due Tomorrow)"
            />
            <FocusedInput
              value={testSnippet}
              onChangeText={setTestSnippet}
              placeholder="Snippet / preview text (optional)"
            />
            <Button
              label="Check & Categorize"
              icon="check"
              disabled={!testSubject.trim()}
              onPress={handleClassifyCustom}
            />
          </View>
        ) : null}
      </Card>

      {matchedEmails.length === 0 ? (
        <Card>
          <SectionTitle title="No Matching Emails" icon="inbox" />
          <Text style={ty.muted}>
            Clear your search below or tap "All Mail" to inspect all protected emails.
          </Text>
        </Card>
      ) : (
        matchedEmails.map((mail) => {
          const cat = mail.needsReview
            ? catById.get("cat-review")
            : catById.get(mail.categoryId ?? "");
          return (
            <Card
              key={mail.id}
              style={mail.isImportant ? { borderColor: colors.primaryBorder } : undefined}
            >
              <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
                <Badge label={cat?.name ?? "Categorized"} tone="primary" />
                {mail.isImportant ? (
                  <Badge label="IMPORTANT" icon="star" tone="critical" />
                ) : null}
              </Row>

              <Text style={[ty.subtitle, { color: colors.ink }]}>{mail.subject}</Text>
              <Text style={[ty.caption, { color: colors.primaryStrong, fontWeight: "600" }]}>
                {mail.sender} · {Math.round(mail.confidence * 100)}% match
              </Text>
              <Text style={ty.caption}>{mail.snippet}</Text>
              {mail.importanceReason ? (
                <Text style={[ty.caption, { color: colors.review, fontWeight: "600" }]}>
                  Priority reason: {mail.importanceReason}
                </Text>
              ) : null}

              <Row style={{ gap: tokens.space[8], marginTop: tokens.space[4] }}>
                <Button
                  label={mail.isImportant ? "Starred" : "Mark Important"}
                  icon="star"
                  tone={mail.isImportant ? "cyanOutline" : "ghost"}
                  size="sm"
                  onPress={() => toggleEmailImportant(mail.id)}
                />
              </Row>

              <View style={{ gap: 4 }}>
                <Text style={[ty.label, { fontSize: 10 }]}>Move category:</Text>
                <Row>
                  {activeCats.slice(0, 4).map((c) => (
                    <Chip
                      key={c.id}
                      label={c.name}
                      selected={(mail.needsReview ? "cat-review" : mail.categoryId) === c.id}
                      onPress={() => assignEmailCategory(mail.id, c.id)}
                    />
                  ))}
                </Row>
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scanBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: tokens.space[8],
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
  },
  customCheckBox: {
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    padding: tokens.space[12],
    gap: tokens.space[8],
  },
});
