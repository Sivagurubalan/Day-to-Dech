export type TabKey =
  | "Today"
  | "AI Inbox"
  | "Queries"
  | "Companion"
  | "Alerts"
  | "Services"
  | "Habits"
  | "Insights"
  | "Settings";

const DEEP_LINK_ROUTE_MAP: Record<string, TabKey> = {
  today: "Today",
  home: "Today",
  inbox: "AI Inbox",
  "ai-inbox": "AI Inbox",
  queries: "Queries",
  companion: "Companion",
  alerts: "Alerts",
  services: "Services",
  habits: "Habits",
  insights: "Insights",
  settings: "Settings",
};

export function routeFromDeepLink(url: string): TabKey | null {
  if (!url) return null;
  const cleaned = url
    .toLowerCase()
    .replace(/^daytodech:\/\//, "")
    .split("?")[0]
    .replace(/^\/+/, "");
  const seg = cleaned.split("/")[0];
  return DEEP_LINK_ROUTE_MAP[seg] ?? null;
}
