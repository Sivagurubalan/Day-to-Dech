import React, { useState } from "react";
import Feather from "@expo/vector-icons/Feather";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { tokens } from "@routine/shared";
import {
  Badge,
  Button,
  Card,
  Chip,
  FocusedInput,
  Row,
  Screen,
  SectionTitle,
  useAppNavigation,
  useAppTheme,
  useThemedType,
} from "../components/ui";
import { useAppStore } from "../store/useAppStore";

const QUICK_DOUBTS = [
  "What should I do next today?",
  "Check my important emails & bills",
  "Any nearby or district news?",
  "I feel tired — how do I stay consistent?",
  "How do Services & Caregiver SOS work?",
];

export function CompanionScreen() {
  const nav = useAppNavigation();
  const { colors } = useAppTheme();
  const ty = useThemedType();

  const companionMessages = useAppStore((s) => s.companionMessages);
  const openaiApiKey = useAppStore((s) => s.openaiApiKey);
  const setOpenaiApiKey = useAppStore((s) => s.setOpenaiApiKey);
  const geminiApiKey = useAppStore((s) => s.geminiApiKey);
  const setGeminiApiKey = useAppStore((s) => s.setGeminiApiKey);
  const askCompanion = useAppStore((s) => s.askCompanion);
  const clearCompanionChat = useAppStore((s) => s.clearCompanionChat);
  const drafts = useAppStore((s) => s.drafts);
  const setDraft = useAppStore((s) => s.setDraft);

  const inputText = drafts.companionInput;
  const [thinking, setThinking] = useState(false);
  const [lastFailedQuery, setLastFailedQuery] = useState<string | null>(null);
  const [showKeyPanel, setShowKeyPanel] = useState(false);
  const [openAiDraft, setOpenAiDraft] = useState(openaiApiKey);
  const [geminiDraft, setGeminiDraft] = useState(geminiApiKey);

  const hasOpenAiKey = Boolean(openaiApiKey.trim());
  const hasGeminiKey = Boolean(geminiApiKey.trim());

  const handleSend = async (textOverride?: string) => {
    const q = (textOverride ?? inputText).trim();
    if (!q || thinking) return;
    if (!textOverride) setDraft({ companionInput: "" });
    setLastFailedQuery(null);
    setThinking(true);
    try {
      await askCompanion(q);
    } catch {
      setLastFailedQuery(q);
    } finally {
      setThinking(false);
    }
  };

  const thumbChatBar = (
    <View style={{ gap: tokens.space[8] }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          {QUICK_DOUBTS.map((doubt) => (
            <Chip
              key={doubt}
              label={doubt}
              onPress={() => handleSend(doubt)}
              style={{ marginBottom: 0 }}
            />
          ))}
        </View>
      </ScrollView>
      <Row style={{ gap: tokens.space[8] }}>
        <View style={{ flex: 1 }}>
          <FocusedInput
            value={inputText}
            onChangeText={(text) => setDraft({ companionInput: text })}
            placeholder="Ask Your Companion any doubt..."
            accessibilityLabel="Ask Your Companion"
            onSubmitEditing={() => handleSend()}
          />
        </View>
        <Button
          label={thinking ? "..." : "Ask"}
          icon="send"
          tone="primary"
          size="sm"
          disabled={!inputText.trim() || thinking}
          onPress={() => handleSend()}
        />
      </Row>
    </View>
  );

  return (
    <Screen
      eyebrow="Day-to-Dech AI Agent"
      title="Your Companion"
      subtitle="Smart predictions & doubt resolution across your life ecosystem"
      rightAction={
        <Button
          label="Clear"
          icon="trash-2"
          tone="ghost"
          size="sm"
          onPress={clearCompanionChat}
        />
      }
      bottomBar={thumbChatBar}
    >
      {/* AI Engine Status */}
      <Card variant="silver">
        <SectionTitle
          title="Your Companion Engine"
          icon="cpu"
          right={
            <Badge
              label={
                hasOpenAiKey
                  ? "SESSION OPENAI"
                  : hasGeminiKey
                  ? "SESSION GEMINI"
                  : "SECURE PROXY + LOCAL"
              }
              tone={hasOpenAiKey || hasGeminiKey ? "success" : "primary"}
            />
          }
        />
        <Text style={ty.caption}>
          {hasOpenAiKey
            ? "Using temporary session OpenAI key (kept in memory only) with automatic local fallback."
            : hasGeminiKey
            ? "Using temporary session Gemini key (kept in memory only) with local fallback."
            : "Routes securely through the backend API proxy (zero keys stored on client) or offline predictive Companion."}
        </Text>
        <View style={{ alignSelf: "flex-start" }}>
          <Button
            label={showKeyPanel ? "Hide Session Keys" : "Session Key Override"}
            icon="key"
            tone="cyanOutline"
            size="sm"
            onPress={() => {
              setOpenAiDraft(openaiApiKey);
              setGeminiDraft(geminiApiKey);
              setShowKeyPanel(!showKeyPanel);
            }}
          />
        </View>

        {lastFailedQuery ? (
          <Row
            style={{
              justifyContent: "space-between",
              padding: tokens.space[8],
              borderRadius: tokens.radius.sm,
              backgroundColor: colors.criticalSubtle,
              borderWidth: 1,
              borderColor: colors.criticalBorder,
            }}
          >
            <Text style={[ty.caption, { color: colors.critical, flex: 1 }]}>
              Could not reach Companion right now.
            </Text>
            <Button
              label="Retry"
              icon="refresh-cw"
              tone="critical"
              size="sm"
              onPress={() => handleSend(lastFailedQuery)}
            />
          </Row>
        ) : null}

        {showKeyPanel ? (
          <View
            style={[
              styles.keyPanel,
              { backgroundColor: colors.surface, borderColor: colors.lineStrong },
            ]}
          >
            <Text style={ty.label}>OpenAI API Key (Memory-Only Session Override)</Text>
            <FocusedInput
              value={openAiDraft}
              onChangeText={setOpenAiDraft}
              placeholder="Optional session key (never saved to disk)"
              secureTextEntry
            />
            <Text style={ty.label}>Google Gemini Key (Optional Backup)</Text>
            <FocusedInput
              value={geminiDraft}
              onChangeText={setGeminiDraft}
              placeholder="Paste free Google Gemini key (AIza...)"
              secureTextEntry
            />
            <Row style={{ gap: tokens.space[8] }}>
              <Button
                label="Clear Overrides"
                tone="ghost"
                size="sm"
                style={{ flex: 1 }}
                onPress={() => {
                  setOpenaiApiKey("");
                  setGeminiApiKey("");
                  setOpenAiDraft("");
                  setGeminiDraft("");
                  setShowKeyPanel(false);
                }}
              />
              <Button
                label="Save"
                icon="check"
                size="sm"
                style={{ flex: 1 }}
                onPress={() => {
                  setOpenaiApiKey(openAiDraft);
                  setGeminiApiKey(geminiDraft);
                  setShowKeyPanel(false);
                }}
              />
            </Row>
          </View>
        ) : null}
      </Card>

      {/* Conversation Messages */}
      {companionMessages.map((msg) => {
        const isUser = msg.role === "user";
        return (
          <Card
            key={msg.id}
            variant={isUser ? "cyan" : "default"}
            style={
              isUser
                ? { alignSelf: "flex-end", width: "92%" }
                : { alignSelf: "flex-start", width: "96%" }
            }
          >
            <Row style={{ justifyContent: "space-between", gap: tokens.space[8] }}>
              <Row style={{ gap: 6 }}>
                <Feather
                  name={isUser ? "user" : "message-circle"}
                  size={14}
                  color={isUser ? colors.primaryStrong : colors.accent}
                />
                <Text style={[ty.label, { color: isUser ? colors.primaryStrong : colors.accent }]}>
                  {isUser ? "You" : "Your Companion"}
                </Text>
              </Row>
              {!isUser ? (
                <Badge
                  label={
                    msg.engine === "openai"
                      ? "OPENAI AI"
                      : msg.engine === "gemini"
                      ? "GEMINI"
                      : "PREDICTED"
                  }
                  tone={msg.engine === "companion-local" ? "silver" : "success"}
                />
              ) : null}
            </Row>

            <Text style={[ty.body, { lineHeight: 23 }]}>{msg.text}</Text>

            {msg.suggestedActionLabel && msg.suggestedRoute ? (
              <View style={{ alignSelf: "flex-start", marginTop: 4 }}>
                <Button
                  label={msg.suggestedActionLabel}
                  icon="arrow-right"
                  tone="cyanOutline"
                  size="sm"
                  onPress={() => nav.navigate(msg.suggestedRoute!)}
                />
              </View>
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  keyPanel: {
    padding: tokens.space[12],
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    gap: tokens.space[8],
  },
});
