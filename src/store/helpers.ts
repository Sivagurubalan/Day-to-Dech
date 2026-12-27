import type {
  AdherenceEvent,
  EmailCategory,
  EmailMessage,
  EmailVaultConfig,
  EmailVerdict,
  ImportanceTier,
  LocalNewsItem,
  QuietHours,
  Reminder,
  UserLocation,
} from '../shared';

export function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

/**
 * Deterministic salted 64-bit hash for Email Vault PINs so plaintext PINs
 * are never written to localStorage.
 */
export function hashVaultPin(pin: string): string {
  const input = `dtd_vault_salt_v1::${pin.trim()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + ((i + 1) << 3);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `dtd_v1_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

export const DEFAULT_VAULT_PIN_HASH = hashVaultPin('2468');

export function verifyVaultPin(vault: EmailVaultConfig, candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  if (vault.pinHash) {
    return hashVaultPin(trimmed) === vault.pinHash;
  }
  return trimmed === (vault.pin ?? '2468');
}

export const EMAIL_CATEGORY_DEFS: ReadonlyArray<{
  id: string;
  name: string;
  stableKey: 'work' | 'personal' | 'education' | 'finance' | 'promotions' | 'spam';
  description: string;
}> = [
  {id: 'cat-work', name: 'Work', stableKey: 'work', description: 'Projects, colleagues, clients, meetings, deliverables'},
  {id: 'cat-personal', name: 'Personal', stableKey: 'personal', description: 'Family, friends, health, account alerts, everyday life'},
  {id: 'cat-education', name: 'Education', stableKey: 'education', description: 'Courses, university, exams, assignments, study updates'},
  {id: 'cat-finance', name: 'Finance', stableKey: 'finance', description: 'Bills, invoices, banking, taxes, receipts, payments'},
  {id: 'cat-promotions', name: 'Promotions', stableKey: 'promotions', description: 'Newsletters, offers, discounts, marketing digests'},
  {id: 'cat-spam', name: 'Spam', stableKey: 'spam', description: 'Phishing, scams, fake urgency, unsolicited junk'},
];

export function normalizeCategoryKey(
  rawKey?: string | null,
): 'work' | 'personal' | 'education' | 'finance' | 'promotions' | 'spam' {
  const k = (rawKey ?? '').trim().toLowerCase().replace(/^cat-/, '');
  if (k === 'work' || k === 'client_threads' || k === 'clients' || k === 'job') return 'work';
  if (k === 'education' || k === 'school' || k === 'university' || k === 'study' || k === 'learning') return 'education';
  if (k === 'finance' || k === 'utility_bills' || k === 'bills' || k === 'billing' || k === 'bank') return 'finance';
  if (k === 'promotions' || k === 'promotion' || k === 'newsletters' || k === 'marketing' || k === 'promo') return 'promotions';
  if (k === 'spam' || k === 'spam_fake' || k === 'fake' || k === 'junk' || k === 'phishing') return 'spam';
  return 'personal';
}

export function categoryLabelFromKey(key?: string | null): string {
  const normalized = normalizeCategoryKey(key);
  return EMAIL_CATEGORY_DEFS.find((d) => d.stableKey === normalized)?.name ?? 'Personal';
}

export function priorityFromEmail(email: Pick<EmailMessage, 'priority' | 'importanceTier' | 'importanceScore' | 'verdict'>): 'High' | 'Medium' | 'Low' {
  if (email.verdict === 'fake_spam') return 'Low';
  if (email.priority === 'High' || email.priority === 'Medium' || email.priority === 'Low') {
    return email.priority;
  }
  if (email.importanceTier === 'critical' || email.importanceTier === 'high') return 'High';
  if (email.importanceTier === 'medium') return 'Medium';
  if (typeof email.importanceScore === 'number') {
    if (email.importanceScore >= 65) return 'High';
    if (email.importanceScore >= 38) return 'Medium';
  }
  return 'Low';
}

export function buildDefaultEmailCategories(userId = 'user_local'): EmailCategory[] {
  return EMAIL_CATEGORY_DEFS.map((d) => ({
    id: d.id,
    userId,
    name: d.name,
    stableKey: d.stableKey,
  }));
}

export function ensureSpamCategory(
  categories: EmailCategory[],
  userId = 'user_local',
): EmailCategory[] {
  const byKey = new Map<string, EmailCategory>();
  for (const cat of categories) {
    const key = normalizeCategoryKey(cat.stableKey);
    if (!byKey.has(key)) {
      const def = EMAIL_CATEGORY_DEFS.find((d) => d.stableKey === key)!;
      byKey.set(key, {
        ...cat,
        id: cat.stableKey === key ? cat.id : def.id,
        name:
          cat.stableKey === key && cat.name.trim()
            ? cat.name
            : def.name,
        stableKey: key,
      });
    }
  }
  return EMAIL_CATEGORY_DEFS.map(
    (d) => byKey.get(d.stableKey) ?? {id: d.id, userId, name: d.name, stableKey: d.stableKey},
  );
}

export function formatDurationMinutes(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const hrs = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${hrs} hr` : `${hrs}h ${rem}m`;
}

function extractDeadline(text: string): string | null {
  const patterns: Array<[RegExp, string]> = [
    [/\b(due\s+today|by\s+today|today\s+at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\b/i, ''],
    [/\b(tomorrow(?:\s+at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?)\b/i, ''],
    [/\b(within\s+\d+\s*(?:hours?|hrs?|days?|minutes?|mins?))\b/i, ''],
    [
      /\b((?:by|before|on|ahead\s+of|due)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?)\b/i,
      '',
    ],
    [
      /\b((?:by|before|due(?:\s+on)?)\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,\s*\d{4})?)\b/i,
      '',
    ],
    [/\b(this\s+week|end\s+of\s+(?:day|week)|eod)\b/i, ''],
  ];
  for (const [re] of patterns) {
    const match = text.match(re);
    if (match?.[1]) {
      const cleaned = match[1].trim().replace(/\s+/g, ' ');
      return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
  }
  return null;
}

export function classifyEmailInput(
  sender: string,
  subject: string,
  bodyOrSnippet: string,
  categories: EmailCategory[],
): {
  categoryId: string;
  categoryKey: 'work' | 'personal' | 'education' | 'finance' | 'promotions' | 'spam';
  confidence: number;
  needsReview: boolean;
  isImportant: boolean;
  priority: 'High' | 'Medium' | 'Low';
  importanceReason?: string;
  urgentSignals: string[];
  importanceScore: number;
  importanceTier: ImportanceTier;
  verdict: EmailVerdict;
  trustScore: number;
  spamSignals: string[];
  estimatedMinutes: number;
  estimatedDuration: string;
  deadline: string | null;
  summary: string;
  recommendedAction: string;
  analysisEngine: 'local-rules';
  analyzedAt: string;
} {
  const fullBody = bodyOrSnippet.trim();
  const senderClean = sender.trim().toLowerCase();
  const text = `${sender} ${subject} ${fullBody}`.toLowerCase();
  const findCat = (key: 'work' | 'personal' | 'education' | 'finance' | 'promotions' | 'spam') =>
    categories.find((c) => !c.mergedIntoId && normalizeCategoryKey(c.stableKey) === key)?.id ?? `cat-${key}`;
  const now = new Date().toISOString();
  const deadline = extractDeadline(`${subject} ${fullBody}`);

  // 1. Detect spam / phishing indicators across sender + subject + full body
  const spamSignals: string[] = [];
  if (/(lottery|jackpot|claim prize|you have won|congratulations.*winner|inheritance|million dollars)/.test(text)) {
    spamSignals.push('Prize or lottery bait wording');
  }
  if (/(wire transfer|western union|gift card|crypto wallet|send bitcoin|processing fee|advance fee)/.test(text)) {
    spamSignals.push('Suspicious payment or wire transfer request');
  }
  if (/(share your password|send your otp|confirm your pin|enter cvv|verify your bank pin|ssn|credit card details)/.test(text)) {
    spamSignals.push('Requests sensitive credentials or financial secrets');
  }
  if (/(account.*suspended|locked permanently|final warning.*24|click here immediately|verify immediately or lose)/.test(text)) {
    spamSignals.push('Artificial panic or coercive urgency tactic');
  }
  if (/(@[a-z0-9-]*(paypa1|micros0ft|amaz0n|g00gle|app1e|bank-secure|verify-login|support-alert|unknown-portal)[a-z0-9-]*\.)/.test(senderClean)) {
    spamSignals.push('Lookalike or untrusted sender domain');
  }
  if (/\.(xyz|top|click|gq|tk|ml|cf|buzz|loan)\b/.test(senderClean)) {
    spamSignals.push('High-risk sender top-level domain');
  }
  if (/(bit\.ly|tinyurl\.com|rb\.gy|http:\/\/\d{1,3}\.\d{1,3}\.)/.test(text)) {
    spamSignals.push('Shortened or raw IP link inside body');
  }
  if (/(unverified sender|do not ignore|act now before it is too late|limited time offer.*free|100% guaranteed)/.test(text)) {
    spamSignals.push('Unverified or deceptive promotional language');
  }
  if (/\b[A-Z]{5,}\b/.test(subject) && /!{2,}/.test(`${subject} ${fullBody}`)) {
    spamSignals.push('Excessive capitalization and exclamation marks');
  }

  const urgentSignals: string[] = [];
  if (deadline) urgentSignals.push(`Deadline: ${deadline}`);
  if (/(urgent|asap|action required|immediate|overdue|final notice)/.test(text)) {
    urgentSignals.push('Urgent request detected');
  }

  const wordCount = fullBody.split(/\s+/).filter(Boolean).length;
  const readingMins = Math.max(1, Math.ceil(wordCount / 180));
  const summaryBase =
    fullBody.length > 0
      ? fullBody.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ').slice(0, 200)
      : subject;

  if (spamSignals.length >= 2) {
    return {
      categoryId: findCat('spam'),
      categoryKey: 'spam',
      confidence: Math.min(0.98, 0.72 + spamSignals.length * 0.08),
      needsReview: false,
      isImportant: false,
      priority: 'Low',
      importanceReason: `Quarantined as Spam: ${spamSignals[0]}.`,
      urgentSignals: [],
      importanceScore: 5,
      importanceTier: 'low',
      verdict: 'fake_spam',
      trustScore: Math.max(4, 28 - spamSignals.length * 7),
      spamSignals,
      estimatedMinutes: 1,
      estimatedDuration: '1 min',
      deadline: null,
      summary: `Flagged as likely Spam: ${spamSignals[0]}.`,
      recommendedAction: 'Do not click links, share codes, or reply to this sender.',
      analysisEngine: 'local-rules',
      analyzedAt: now,
    };
  }

  const isSuspicious = spamSignals.length === 1;
  const trustScore = isSuspicious ? 52 : 91;
  const verdict: EmailVerdict = isSuspicious ? 'suspicious' : 'authentic';
  const estimateTaskMinutes = (baseActionMins: number) =>
    Math.min(180, baseActionMins + Math.max(0, readingMins - 1));

  // Education
  if (/(university|college|course|exam|assignment|homework|syllabus|professor|lecture|grade|semester|tuition|coursera|udemy|classroom|quiz|enrollment)/.test(text)) {
    const isUrgent = Boolean(deadline) || /(exam|due|deadline|submission|grade|registration)/.test(text);
    const mins = estimateTaskMinutes(isUrgent ? 15 : 6);
    if (isUrgent && urgentSignals.length === 0) urgentSignals.push('Academic deadline or exam update');
    return {
      categoryId: findCat('education'),
      categoryKey: 'education',
      confidence: 0.9,
      needsReview: isSuspicious,
      isImportant: isUrgent && !isSuspicious,
      priority: isUrgent && !isSuspicious ? 'High' : 'Medium',
      importanceReason: isUrgent
        ? 'Contains an academic update, exam notice, or coursework deadline.'
        : 'Educational update for upcoming study or reading.',
      urgentSignals,
      importanceScore: isUrgent ? 82 : 52,
      importanceTier: isUrgent ? 'high' : 'medium',
      verdict,
      trustScore,
      spamSignals,
      estimatedMinutes: mins,
      estimatedDuration: formatDurationMinutes(mins),
      deadline,
      summary: summaryBase,
      recommendedAction: isUrgent ? 'Add the deadline to your schedule and review requirements.' : 'Review when planning study time.',
      analysisEngine: 'local-rules',
      analyzedAt: now,
    };
  }

  // Finance
  if (/(bill|invoice|payment|statement|due|utility|electric|water|tax|receipt|bank|transaction|salary|payroll|refund|subscription charged|credit card)/.test(text)) {
    const isDueSoon = Boolean(deadline) || /(today|tomorrow|overdue|24 hours|final notice|declined|failed payment|unauthorized)/.test(text);
    const mins = estimateTaskMinutes(isDueSoon ? 5 : 4);
    if (isDueSoon && urgentSignals.length === 0) urgentSignals.push('Time-sensitive payment or billing notice');
    return {
      categoryId: findCat('finance'),
      categoryKey: 'finance',
      confidence: 0.94,
      needsReview: isSuspicious,
      isImportant: !isSuspicious,
      priority: isDueSoon ? 'High' : 'Medium',
      importanceReason: isDueSoon
        ? 'Financial obligation or payment update with a near-term due date.'
        : 'Important billing, banking, or receipt record worth verifying.',
      urgentSignals,
      importanceScore: isDueSoon ? 90 : 72,
      importanceTier: isDueSoon ? 'high' : 'medium',
      verdict,
      trustScore,
      spamSignals,
      estimatedMinutes: mins,
      estimatedDuration: formatDurationMinutes(mins),
      deadline,
      summary: summaryBase,
      recommendedAction: isDueSoon
        ? 'Verify the amount and complete payment before the due date.'
        : 'Confirm the transaction details and keep for records.',
      analysisEngine: 'local-rules',
      analyzedAt: now,
    };
  }

  // Work
  if (/(client|review|meeting|deliverable|project|contract|proposal|architecture|feedback|timeline|sprint|manager|team|deadline|hr|interview|offer letter|pull request|jira|slack)/.test(text)) {
    const hasAction = Boolean(deadline) || /(please|share|send|review|approve|confirm|feedback|meeting|tomorrow|friday|urgent|asap)/.test(text);
    const mins = estimateTaskMinutes(hasAction ? 18 : 8);
    if (hasAction && urgentSignals.length === 0) urgentSignals.push('Action or reply requested for work');
    return {
      categoryId: findCat('work'),
      categoryKey: 'work',
      confidence: isSuspicious ? 0.65 : 0.9,
      needsReview: isSuspicious,
      isImportant: hasAction && !isSuspicious,
      priority: hasAction && !isSuspicious ? 'High' : 'Medium',
      importanceReason: hasAction
        ? 'Work request needing review, approval, or a timely reply.'
        : 'Work thread update to keep on your radar.',
      urgentSignals,
      importanceScore: hasAction ? 84 : 56,
      importanceTier: hasAction ? 'high' : 'medium',
      verdict,
      trustScore,
      spamSignals,
      estimatedMinutes: mins,
      estimatedDuration: formatDurationMinutes(mins),
      deadline,
      summary: summaryBase,
      recommendedAction: hasAction
        ? 'Review the details and reply before the stated timeframe.'
        : 'Skim for project context; no urgent action required.',
      analysisEngine: 'local-rules',
      analyzedAt: now,
    };
  }

  // Promotions
  if (/(digest|newsletter|weekly|subscribe|pulse|roundup|promo|promotion|unsubscribe|sale|discount|% off|coupon|deal|offer|webinar|marketing)/.test(text)) {
    const mins = estimateTaskMinutes(2);
    return {
      categoryId: findCat('promotions'),
      categoryKey: 'promotions',
      confidence: 0.92,
      needsReview: false,
      isImportant: false,
      priority: 'Low',
      importanceReason: 'Promotional offer or newsletter with no urgent obligation.',
      urgentSignals: [],
      importanceScore: 20,
      importanceTier: 'low',
      verdict,
      trustScore: isSuspicious ? 58 : 88,
      spamSignals,
      estimatedMinutes: mins,
      estimatedDuration: formatDurationMinutes(mins),
      deadline: null,
      summary: summaryBase,
      recommendedAction: 'Optional reading — safe to skip or archive.',
      analysisEngine: 'local-rules',
      analyzedAt: now,
    };
  }

  // Personal (includes security alerts, health, family, everyday updates)
  const isSecurityOrHealth = /(security|password|sign-in|2fa|verification|unauthorized|doctor|clinic|lab|medication|dosage|prescription|appointment|health|patient|flight|ticket|booking)/.test(text);
  const urgentFallback = isSecurityOrHealth || Boolean(deadline) || /(urgent|asap|deadline|tomorrow|required|action needed)/.test(text);
  const mins = estimateTaskMinutes(urgentFallback ? 8 : 4);
  if (isSecurityOrHealth && urgentSignals.length === 0) urgentSignals.push('Account security or personal health update');
  return {
    categoryId: findCat('personal'),
    categoryKey: 'personal',
    confidence: 0.78,
    needsReview: isSuspicious,
    isImportant: urgentFallback && !isSuspicious,
    priority: urgentFallback && !isSuspicious ? 'High' : isSuspicious ? 'Medium' : 'Low',
    importanceReason: isSecurityOrHealth
      ? 'Personal health, travel, or account security update requiring verification.'
      : urgentFallback
        ? 'Contains time-sensitive wording that may need a response.'
        : 'Routine personal message with no immediate deadline.',
    urgentSignals,
    importanceScore: isSecurityOrHealth ? 88 : urgentFallback ? 70 : 36,
    importanceTier: urgentFallback ? 'high' : 'low',
    verdict,
    trustScore,
    spamSignals,
    estimatedMinutes: mins,
    estimatedDuration: formatDurationMinutes(mins),
    deadline,
    summary: summaryBase,
    recommendedAction: isSuspicious
      ? 'Verify the sender directly before replying or clicking any links.'
      : isSecurityOrHealth
        ? 'Review and confirm details promptly.'
        : 'Read and reply at your convenience.',
    analysisEngine: 'local-rules',
    analyzedAt: now,
  };
}

export function buildDigest(emails: EmailMessage[], categories: EmailCategory[]): string {
  const active = categories.filter((c) => !c.mergedIntoId);
  const importantEmails = emails.filter((e) => e.isImportant && e.verdict !== 'fake_spam');
  const spamCount = emails.filter(
    (e) =>
      e.verdict === 'fake_spam' ||
      normalizeCategoryKey(e.categoryKey ?? active.find((c) => c.id === e.categoryId)?.stableKey) === 'spam',
  ).length;
  const parts = active
    .map((c) => {
      const catKey = normalizeCategoryKey(c.stableKey);
      const count = emails.filter(
        (m) =>
          normalizeCategoryKey(m.categoryKey ?? active.find((x) => x.id === m.categoryId)?.stableKey) ===
          catKey,
      ).length;
      return count > 0 ? `${count} ${c.name}` : null;
    })
    .filter(Boolean);
  if (emails.length === 0) return 'Connect Gmail or analyze an email to see AI insights.';
  return `${emails.length} analyzed · ${importantEmails.length} important · ${spamCount} spam — ${parts.join(', ') || 'All clear'}`;
}

export function formatTimer(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function isCurrentlyQuietHours(quiet: QuietHours): boolean {
  if (!quiet.enabled) return false;
  const now = new Date();
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = quiet.start.split(':').map(Number);
  const [eh, em] = quiet.end.split(':').map(Number);
  const startMins = (sh || 0) * 60 + (sm || 0);
  const endMins = (eh || 0) * 60 + (em || 0);
  if (startMins <= endMins) {
    return currentMins >= startMins && currentMins <= endMins;
  }
  return currentMins >= startMins || currentMins <= endMins;
}

export interface CompanionContext {
  pendingEvents: AdherenceEvent[];
  emails: EmailMessage[];
  vaultLocked: boolean;
  localNews: LocalNewsItem[];
  userLocation: UserLocation;
  streak: number;
  completionRate: number;
  totalMinutes: number;
}

export function predictLocalCompanionReply(
  question: string,
  ctx: CompanionContext,
): {
  text: string;
  engine: 'companion-local';
  suggestedActionLabel?: string;
  suggestedRoute?: string;
} {
  const q = question.toLowerCase();
  const criticalPending = ctx.pendingEvents.filter((e) => e.tier === 'critical');
  const importantEmails = ctx.emails.filter((e) => e.isImportant);
  const hasLoc = Boolean(ctx.userLocation.city || ctx.userLocation.district);

  if (/(next|today|priority|do first|plan|schedule|busy|overwhelmed|focus|start)/.test(q)) {
    if (criticalPending.length > 0) {
      return {
        text: `Best prediction for right now: handle your Critical reminder "${criticalPending[0].title}" first so it doesn't escalate to a caregiver alert. After that, run one 25-minute focus block (${ctx.totalMinutes} mins logged so far, ${ctx.streak}-day streak active) before checking non-urgent updates.`,
        engine: 'companion-local',
        suggestedActionLabel: 'Open Alerts',
        suggestedRoute: 'Alerts',
      };
    }
    if (ctx.pendingEvents.length > 0) {
      return {
        text: `You have ${ctx.pendingEvents.length} pending routine item(s), starting with "${ctx.pendingEvents[0].title}". Best path: clear or snooze that reminder first, then start a timed Deep Work session on Day-to-Dech to build on your ${ctx.streak}-day streak.`,
        engine: 'companion-local',
        suggestedActionLabel: 'Go to Home',
        suggestedRoute: 'Today',
      };
    }
    return {
      text: `Your pending alerts are all clear and your adherence is ${Math.round(ctx.completionRate * 100)}%. Best prediction: pick your single highest-leverage task in Focus Block, and log a quick reflection in your daily journal afterward.`,
      engine: 'companion-local',
      suggestedActionLabel: 'Start Focus Block',
      suggestedRoute: 'Today',
    };
  }

  if (/(email|mail|inbox|bill|invoice|important|vault|pin|message|reply)/.test(q)) {
    if (ctx.vaultLocked) {
      return {
        text: `Your Email Privacy Vault is currently locked to protect your data (${ctx.emails.length} emails stored, ${importantEmails.length} marked important). Unlock your Inbox or Queries tab with your Privacy PIN (default: 2468) so I can help summarize bills, client threads, and deadlines.`,
        engine: 'companion-local',
        suggestedActionLabel: 'Unlock Email Vault',
        suggestedRoute: 'AI Inbox',
      };
    }
    const topSubjects = importantEmails
      .slice(0, 3)
      .map((m) => `• ${m.subject} (${m.importanceReason ?? 'Priority'})`)
      .join('\n');
    return {
      text:
        importantEmails.length > 0
          ? `Here is your predicted priority email brief (${importantEmails.length} important):\n${topSubjects}\n\nRecommended action: settle any due bill or client reply first, then use Email Queries to filter remaining threads.`
          : `All ${ctx.emails.length} protected emails are categorized and none are flagged urgent right now. You can run a custom search anytime in Email Queries.`,
      engine: 'companion-local',
      suggestedActionLabel: 'Open Email Queries',
      suggestedRoute: 'Queries',
    };
  }

  if (/(news|nearby|district|weather|area|city|gps|location|address|outside|walk)/.test(q)) {
    if (!hasLoc) {
      return {
        text: `I don't have your address or GPS fix yet. Best prediction: open the Local News chapter on Home (or Services -> GPS Fix) and enter your neighborhood/district or use Current GPS Location to unlock nearby civic, health, and weather briefs.`,
        engine: 'companion-local',
        suggestedActionLabel: 'Set Location & News',
        suggestedRoute: 'Today',
      };
    }
    const headline = ctx.localNews[0]?.title ?? 'Local & District updates ready';
    return {
      text: `For ${ctx.userLocation.neighborhood || ctx.userLocation.city} (${ctx.userLocation.district}), you have ${ctx.localNews.length} nearby & district stories loaded—starting with "${headline}". Open the Local News chapter on Home to read with the animated reader or save stories to your reflections.`,
      engine: 'companion-local',
      suggestedActionLabel: 'Read Local News',
      suggestedRoute: 'Today',
    };
  }

  if (/(tired|stress|anxious|sleep|health|water|medicine|medication|habit|burnout|motivation)/.test(q)) {
    return {
      text: `When energy dips, protect your essentials and cut optional clutter: 1) Drink water and check any Health & Vitals reminder, 2) Take a 10-minute screen-free walk, and 3) Write one honest line in Evening Reflection instead of forcing a long session. Consistency beats intensity—your ${ctx.streak}-day streak proves small check-ins compound.`,
      engine: 'companion-local',
      suggestedActionLabel: 'Open Rituals & Notes',
      suggestedRoute: 'Habits',
    };
  }

  if (/(service|sos|caregiver|emergency|help|setting|theme|dark|light|how|use)/.test(q)) {
    return {
      text: `Day-to-Dech ("One Life, One Ecosystem") connects your Daily Journal, Local News, Protected Emails, Alerts, Services, and Insights in one place. Visit Services (the last tab) for one-tap Bill Tracking, Caregiver SOS dispatch, Civic Directory, and Quick Rituals.`,
      engine: 'companion-local',
      suggestedActionLabel: 'Explore Services',
      suggestedRoute: 'Services',
    };
  }

  return {
    text: `Here is Your Companion's best prediction for "${question.trim()}":\n1. Clarify the outcome: pick the single smallest step you can finish in under 10 minutes.\n2. Protect your focus: you currently have ${ctx.pendingEvents.length} pending reminder(s) and ${ctx.totalMinutes} focus mins logged.\n3. Close the loop: log a quick note in Day-to-Dech once done.`,
    engine: 'companion-local',
    suggestedActionLabel: 'Open Services',
    suggestedRoute: 'Services',
  };
}

export function createSampleEmails(userId: string, categories: EmailCategory[]): EmailMessage[] {
  const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  const seeds = [
    {
      sender: 'billing@citypower.example',
      subject: 'Electricity Statement Due Tomorrow',
      body: 'Hello, your monthly utility statement #CP-2026-8841 for $68.40 is due tomorrow at 5:00 PM. Auto-pay is not currently enabled on your account. Please log in directly to the CityPower portal or pay via your bank app to avoid a $5 late fee. Thank you for being a valued customer.',
      receivedAt: minsAgo(40),
    },
    {
      sender: 'care@wellnessclinic.example',
      subject: 'Lab Results & Prescription Renewal Ready',
      body: 'Hi there, your routine blood panel and blood pressure review from Tuesday are now ready in the Wellness Clinic patient portal. Dr. Nair also approved your 90-day prescription renewal—pickup instructions are available at the front pharmacy desk through Friday at 8:30 PM. Call us if you have any questions before your next checkup.',
      receivedAt: minsAgo(115),
    },
    {
      sender: 'security@accounts.example',
      subject: 'New Device Sign-In Verification Alert',
      body: 'We detected a new sign-in to your account from Chrome on desktop using your verified session key. If this was you, no action is needed. If you do not recognize this sign-in, please change your password immediately and review active devices inside your account settings.',
      receivedAt: minsAgo(210),
    },
    {
      sender: 'pm@northstarclient.example',
      subject: 'Re: Architecture Proposal Deliverable Review',
      body: 'Thanks for sending over the draft roadmap. Before our client meeting on Friday at 11:00 AM, could you review the updated database migration timeline in section 3 and confirm the Phase 2 estimate? A short reply with any scope risks or edits will help us lock the deck ahead of the call.',
      receivedAt: minsAgo(340),
    },
    {
      sender: 'digest@morningpulse.example',
      subject: 'Weekly Design & Focus Roundup Newsletter',
      body: 'Welcome to this week’s Morning Pulse digest. Inside: three calm productivity habits for deep work, a photo essay on walkable neighborhoods, and five recommended weekend reads on clear interface design. Unsubscribe anytime at the bottom of this newsletter.',
      receivedAt: minsAgo(780),
    },
    {
      sender: 'alerts@paypa1-verify-login.xyz',
      subject: 'URGENT ACCOUNT SUSPENDED!! Verify Password Immediately',
      body: 'FINAL WARNING: Your account will be locked permanently within 24 hours unless you verify immediately. Click here immediately at http://198.51.100.42/secure and share your password, confirm your PIN, and send your OTP to prevent permanent closure.',
      receivedAt: minsAgo(840),
    },
    {
      sender: 'notice@unknown-portal.example',
      subject: 'Claim prize wire verification immediately',
      body: 'Congratulations winner! You have won $250,000 in our international lottery jackpot. To release your prize, reply with your credit card details and send a $195 processing fee via gift card or wire transfer within 24 hours.',
      receivedAt: minsAgo(900),
    },
  ];
  return seeds.map((s) => {
    const cls = classifyEmailInput(s.sender, s.subject, s.body, categories);
    return {
      id: makeId('mail'),
      userId,
      sender: s.sender,
      subject: s.subject,
      snippet: s.body.slice(0, 140) + (s.body.length > 140 ? '…' : ''),
      body: s.body,
      receivedAt: s.receivedAt,
      read: false,
      ...cls,
    };
  });
}

export function createStarterReminders(): Reminder[] {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  return [
    {
      id: 'rem_hydration',
      title: 'Morning hydration & posture check',
      category: 'health',
      tier: 'important',
      scheduleType: 'fixed',
      time: '08:30',
      timezone: tz,
      enabled: true,
    },
    {
      id: 'rem_medication',
      title: 'Evening vitamins & vitals log',
      category: 'health',
      tier: 'critical',
      scheduleType: 'fixed',
      time: '20:00',
      timezone: tz,
      enabled: true,
    },
    {
      id: 'rem_bills',
      title: 'Review upcoming bills in Email Vault',
      category: 'admin',
      tier: 'routine',
      scheduleType: 'fixed',
      time: '18:00',
      timezone: tz,
      enabled: true,
    },
  ];
}

export function createFallbackLocalNews(location: UserLocation): LocalNewsItem[] {
  const area = location.neighborhood || location.city || 'Your Neighborhood';
  const city = location.city || area;
  const district = location.district || `${city} District`;
  const state = location.state || 'Region';
  const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
  return [
    {
      id: `news_nearby_1_${area}`,
      scope: 'nearby',
      category: 'community',
      title: `${area} Morning Market & Pedestrian Walk Expansion Opens`,
      summary: `Local vendors and morning walking loops along ${area} Central Avenue now feature shaded seating and extended weekend hours.`,
      body: `Residents around ${area} can now access the refreshed community market corridor starting at 7:00 AM daily. Local organizers highlighted safer pedestrian crossings, fresh produce stalls, and quiet morning reading benches designed for neighborhood routines.`,
      source: `${city} Local Chronicle`,
      locationLabel: `${area} · ${city}`,
      distanceKm: 0.7,
      publishedAt: minsAgo(28),
      imageKey: 'community',
    },
    {
      id: `news_nearby_2_${area}`,
      scope: 'nearby',
      category: 'weather',
      title: `${area} & ${city} Micro-Climate & Air Quality Brief`,
      summary: `Mild skies expected across ${area} and ${district} today with calm afternoon winds and clear evening visibility.`,
      body: `Municipal environmental monitors report low pollen levels through midday, making morning hours optimal for outdoor hydration breaks and brisk walks. Evening temperatures dip gently after sunset—keep a light layer handy if heading out after 7 PM.`,
      source: `${district} Weather Watch`,
      locationLabel: `${area} · Local Desk`,
      distanceKm: 1.2,
      publishedAt: minsAgo(52),
      imageKey: 'weather',
    },
    {
      id: `news_district_1_${district}`,
      scope: 'district',
      category: 'civic',
      title: `${district} Transit & Smart Streetlight Upgrade Schedule`,
      summary: `${district} officials confirmed upgraded bus cadence and brighter pedestrian crosswalk lighting across key commuter corridors this week.`,
      body: `The ${district} Civic Infrastructure Board announced that morning shuttle intervals will tighten to every 10 minutes during peak hours (7:30–10:00 AM) connecting ${city} neighborhoods to central offices and clinics. Road crews will work overnight to avoid daytime traffic disruptions across ${state}.`,
      source: `${district} Civic Bulletin`,
      locationLabel: `${district}, ${state}`,
      distanceKm: 4.4,
      publishedAt: minsAgo(95),
      imageKey: 'civic',
    },
    {
      id: `news_district_2_${district}`,
      scope: 'district',
      category: 'health',
      title: `${district} Public Wellness Clinics Extend Evening Hours`,
      summary: `Routine checkups, blood pressure screenings, and pharmacy pickup desks across ${district} now remain open until 8:30 PM on weekdays.`,
      body: `To support working families and caregivers across ${district}, primary community health centers in ${city} have added extended evening slots and rapid prescription pickup lanes. Residents can walk in for vitals checks or schedule preventive consultations without taking daytime leave.`,
      source: `${district} Health Desk`,
      locationLabel: `${district} Central`,
      distanceKm: 5.8,
      publishedAt: minsAgo(140),
      imageKey: 'community',
    },
  ];
}
