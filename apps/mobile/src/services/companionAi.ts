import {
  AdherenceEvent,
  EmailMessage,
  LocalNewsItem,
  UserLocation,
} from "@routine/shared";
import { resilientFetch, resolveSecureApiUrl } from "./network";

export interface CompanionContext {
  streak: number;
  totalMinutes: number;
  completionRate: number;
  pendingEvents: AdherenceEvent[];
  emails: EmailMessage[];
  vaultLocked: boolean;
  userLocation: UserLocation;
  localNews: LocalNewsItem[];
  recentNotesCount: number;
  activeSessionCategory?: string | null;
}

export interface CompanionReply {
  text: string;
  engine: "openai" | "gemini" | "companion-local";
  suggestedActionLabel?: string;
  suggestedRoute?: string;
}

function buildSystemSummary(ctx: CompanionContext): string {
  const pendingSummary =
    ctx.pendingEvents.length > 0
      ? ctx.pendingEvents.map((e) => `${e.title} (${e.tier})`).join("; ")
      : "none";
  const locSummary =
    ctx.userLocation.city || ctx.userLocation.district
      ? `${ctx.userLocation.neighborhood || ctx.userLocation.city}, ${ctx.userLocation.district}`
      : "not set yet";
  const mailSummary = ctx.vaultLocked
    ? `Locked (${ctx.emails.length} encrypted emails; do not reveal details)`
    : `Unlocked (${ctx.emails.filter((m) => m.isImportant).length} important emails: ${ctx.emails
        .filter((m) => m.isImportant)
        .map((m) => m.subject)
        .slice(0, 3)
        .join("; ")})`;
  const newsSummary =
    ctx.localNews.length > 0
      ? ctx.localNews.slice(0, 3).map((n) => n.title).join("; ")
      : "none loaded yet";

  return [
    `You are "Your Companion", the calm, insightful AI agent inside Day-to-Dech ("One Life, One Ecosystem").`,
    `Clarify the user's doubts clearly and predict the single best practical solution or next step.`,
    `User Snapshot:`,
    `- Streak: ${ctx.streak} days, Adherence: ${Math.round(ctx.completionRate * 100)}%, Focus logged: ${ctx.totalMinutes} mins`,
    `- Active focus timer: ${ctx.activeSessionCategory ?? "none"}`,
    `- Pending alerts: ${pendingSummary}`,
    `- Location: ${locSummary}`,
    `- Local news: ${newsSummary}`,
    `- Protected emails: ${mailSummary}`,
    `Keep replies clear, supportive, and structured with practical next actions.`,
  ].join("\n");
}

async function queryBackendCompanionProxy(
  prompt: string,
  ctx: CompanionContext,
  authToken?: string | null,
): Promise<CompanionReply | null> {
  if (!authToken) return null;
  const apiUrl = resolveSecureApiUrl();
  try {
    const res = await resilientFetch(`${apiUrl}/v1/companion/ask`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      timeoutMs: 6500,
      retries: 0,
      body: JSON.stringify({
        question: prompt,
        systemContext: buildSystemSummary(ctx),
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (typeof json?.text === "string" && json.text.trim()) {
      return {
        text: json.text.trim(),
        engine: json.engine === "gemini" ? "gemini" : "openai",
      };
    }
  } catch {
    // Backend unavailable or offline — fallback cleanly
  }
  return null;
}

async function queryOpenAiDirect(
  prompt: string,
  apiKey: string,
  ctx: CompanionContext,
): Promise<string | null> {
  for (const model of ["gpt-4o-mini", "gpt-4.1-mini"]) {
    try {
      const res = await resilientFetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        timeoutMs: 8500,
        retries: 0,
        body: JSON.stringify({
          model,
          temperature: 0.5,
          max_tokens: 340,
          messages: [
            { role: "system", content: buildSystemSummary(ctx) },
            { role: "user", content: prompt },
          ],
        }),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const text = json?.choices?.[0]?.message?.content;
      if (typeof text === "string" && text.trim().length > 0) {
        return text.trim();
      }
    } catch {
      // Fall through to next model or fallback
    }
  }
  return null;
}

async function queryGeminiDirect(
  prompt: string,
  apiKey: string,
  ctx: CompanionContext,
): Promise<string | null> {
  const systemInstruction = buildSystemSummary(ctx);
  for (const model of ["gemini-2.0-flash", "gemini-1.5-flash"]) {
    try {
      const res = await resilientFetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey.trim(),
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          timeoutMs: 7000,
          retries: 0,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.5,
              maxOutputTokens: 320,
            },
          }),
        },
      );
      if (!res.ok) continue;
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text === "string" && text.trim().length > 0) {
        return text.trim();
      }
    } catch {
      // Fall through
    }
  }
  return null;
}

export function predictLocalCompanionReply(
  question: string,
  ctx: CompanionContext,
): CompanionReply {
  const q = question.toLowerCase();
  const criticalPending = ctx.pendingEvents.filter((e) => e.tier === "critical");
  const importantEmails = ctx.emails.filter((e) => e.isImportant);
  const hasLoc = Boolean(ctx.userLocation.city || ctx.userLocation.district);

  if (/(next|today|priority|do first|plan|schedule|busy|overwhelmed|focus|start)/.test(q)) {
    if (criticalPending.length > 0) {
      return {
        text: `Best prediction for right now: handle your Critical reminder "${criticalPending[0].title}" first so it doesn't escalate to a caregiver alert. After that, run one 25-minute focus block (${ctx.totalMinutes} mins logged so far, ${ctx.streak}-day streak active) before checking non-urgent updates.`,
        engine: "companion-local",
        suggestedActionLabel: "Open Alerts",
        suggestedRoute: "Alerts",
      };
    }
    if (ctx.pendingEvents.length > 0) {
      return {
        text: `You have ${ctx.pendingEvents.length} pending routine item(s), starting with "${ctx.pendingEvents[0].title}". Best path: clear or snooze that reminder first, then start a timed Deep Work session on Day-to-Dech to build on your ${ctx.streak}-day streak.`,
        engine: "companion-local",
        suggestedActionLabel: "Go to Home",
        suggestedRoute: "Today",
      };
    }
    return {
      text: `Your pending alerts are all clear and your adherence is ${Math.round(
        ctx.completionRate * 100,
      )}%. Best prediction: pick your single highest-leverage task in Focus Block, and log a quick reflection in your daily journal afterward.`,
      engine: "companion-local",
      suggestedActionLabel: "Start Focus Block",
      suggestedRoute: "Today",
    };
  }

  if (/(email|mail|inbox|bill|invoice|important|vault|pin|message|reply)/.test(q)) {
    if (ctx.vaultLocked) {
      return {
        text: `Your Email Privacy Vault is currently locked to protect your data (${ctx.emails.length} emails stored, ${importantEmails.length} marked important). Unlock your Inbox or Queries tab with your Privacy PIN (default: 2468) so I can help summarize bills, client threads, and deadlines.`,
        engine: "companion-local",
        suggestedActionLabel: "Unlock Email Vault",
        suggestedRoute: "AI Inbox",
      };
    }
    const topSubjects = importantEmails
      .slice(0, 3)
      .map((m) => `• ${m.subject} (${m.importanceReason ?? "Priority"})`)
      .join("\n");
    return {
      text:
        importantEmails.length > 0
          ? `Here is your predicted priority email brief (${importantEmails.length} important):\n${topSubjects}\n\nRecommended action: settle any due bill or client reply first, then use Email Queries to filter remaining threads.`
          : `All ${ctx.emails.length} protected emails are categorized and none are flagged urgent right now. You can run a custom search anytime in Email Queries.`,
      engine: "companion-local",
      suggestedActionLabel: "Open Email Queries",
      suggestedRoute: "Queries",
    };
  }

  if (/(news|nearby|district|weather|area|city|gps|location|address|outside|walk)/.test(q)) {
    if (!hasLoc) {
      return {
        text: `I don't have your address or GPS fix yet. Best prediction: open the Local News page in Day-to-Dech (or Services -> GPS Fix) and enter your neighborhood/district or tap "Use Current GPS Location" to unlock nearby civic, health, and weather briefs.`,
        engine: "companion-local",
        suggestedActionLabel: "Set Location & News",
        suggestedRoute: "Today",
      };
    }
    const headline = ctx.localNews[0]?.title ?? "Local & District updates ready";
    return {
      text: `For ${ctx.userLocation.neighborhood || ctx.userLocation.city} (${ctx.userLocation.district}), you have ${ctx.localNews.length} nearby & district stories loaded—starting with "${headline}". Open the Local News chapter in your Journal to read with the animated reader or save stories to your reflections.`,
      engine: "companion-local",
      suggestedActionLabel: "Read Local News",
      suggestedRoute: "Today",
    };
  }

  if (/(tired|stress|anxious|sleep|health|water|medicine|medication|habit|burnout|motivation)/.test(q)) {
    return {
      text: `When energy dips, protect your essentials and cut optional clutter: 1) Drink water and check any Health & Vitals reminder, 2) Take a 10-minute screen-free walk, and 3) Write one honest line in Evening Reflection instead of forcing a long session. Consistency beats intensity—your ${ctx.streak}-day streak proves small check-ins compound.`,
      engine: "companion-local",
      suggestedActionLabel: "Open Rituals & Notes",
      suggestedRoute: "Habits",
    };
  }

  if (/(service|sos|caregiver|emergency|help|setting|theme|dark|light|how|use)/.test(q)) {
    return {
      text: `Day-to-Dech ("One Life, One Ecosystem") connects your Daily Journal, Local News, Protected Emails, Alerts, Services, and Insights in one place. Visit Services (the last tab) for one-tap Bill Tracking, Caregiver SOS dispatch, Civic Directory, and Quick Rituals.`,
      engine: "companion-local",
      suggestedActionLabel: "Explore Services",
      suggestedRoute: "Services",
    };
  }

  return {
    text: `Here is Your Companion's best prediction for "${question.trim()}":\n1. Clarify the outcome: pick the single smallest step you can finish in under 10 minutes.\n2. Protect your focus: you currently have ${ctx.pendingEvents.length} pending reminder(s) and ${ctx.totalMinutes} focus mins logged.\n3. Close the loop: log a quick note in Day-to-Dech once done.`,
    engine: "companion-local",
    suggestedActionLabel: "Open Services",
    suggestedRoute: "Services",
  };
}

export async function askYourCompanion(
  question: string,
  ctx: CompanionContext,
  sessionKeys?: {
    openaiKey?: string | null;
    geminiKey?: string | null;
    authToken?: string | null;
  },
): Promise<CompanionReply> {
  // 1. Prefer secure authenticated backend proxy so API keys never live in client bundle
  const proxyReply = await queryBackendCompanionProxy(question, ctx, sessionKeys?.authToken);
  if (proxyReply) return proxyReply;

  // 2. Optional user-supplied volatile in-memory session key (never hardcoded or persisted)
  if (sessionKeys?.openaiKey && sessionKeys.openaiKey.trim()) {
    const openAiAnswer = await queryOpenAiDirect(question, sessionKeys.openaiKey, ctx);
    if (openAiAnswer) {
      return { text: openAiAnswer, engine: "openai" };
    }
  }

  if (sessionKeys?.geminiKey && sessionKeys.geminiKey.trim()) {
    const geminiAnswer = await queryGeminiDirect(question, sessionKeys.geminiKey, ctx);
    if (geminiAnswer) {
      return { text: geminiAnswer, engine: "gemini" };
    }
  }

  // 3. Built-in free predictive engine (works 100% offline/without keys)
  return predictLocalCompanionReply(question, ctx);
}
