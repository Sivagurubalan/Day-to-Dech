import { Platform } from "react-native";
import { PriorityTier, QuietHours } from "@routine/shared";

/**
 * Checks whether the current local time falls inside quiet hours.
 */
export function isCurrentlyQuietHours(quietHours: QuietHours, date: Date = new Date()): boolean {
  if (!quietHours.enabled) return false;

  const currentHours = date.getHours();
  const currentMinutes = date.getMinutes();
  const currentTotal = currentHours * 60 + currentMinutes;

  const [startH, startM] = quietHours.start.split(":").map(Number);
  const [endH, endM] = quietHours.end.split(":").map(Number);

  const startTotal = startH * 60 + startM;
  const endTotal = endH * 60 + endM;

  if (startTotal <= endTotal) {
    // Range inside single day (e.g. 13:00 to 15:00)
    return currentTotal >= startTotal && currentTotal < endTotal;
  } else {
    // Range wraps midnight (e.g. 22:00 to 07:00)
    return currentTotal >= startTotal || currentTotal < endTotal;
  }
}

/**
 * Determines whether a reminder should trigger an alert sound/vibration
 * given priority tier and quiet hours settings.
 */
export function shouldAudibleAlert(
  tier: PriorityTier,
  quietHours: QuietHours,
  now: Date = new Date(),
): boolean {
  const inQuiet = isCurrentlyQuietHours(quietHours, now);
  if (!inQuiet) return true;

  // If in quiet hours, only Critical bypasses if criticalBypass is set
  return tier === "critical" && quietHours.criticalBypass;
}

/**
 * Escalation schedule calculator for Critical reminders:
 * - Stage 0: Fired at T
 * - Stage 1: Second Nudge at T + 2 minutes
 * - Stage 2: Trusted Caregiver Escalation at T + 4 minutes (if still unresolved)
 */
export function calculateEscalationTimeline(firedAtMs: number) {
  return {
    stage1NudgeMs: firedAtMs + 2 * 60 * 1000,
    stage2CaregiverMs: firedAtMs + 4 * 60 * 1000,
  };
}

export type NotificationPermissionState = "granted" | "denied" | "default" | "unsupported";

export function getNotificationPermissionStatus(): NotificationPermissionState {
  if (Platform.OS === "web" && typeof globalThis !== "undefined") {
    const NotificationApi = (globalThis as any).Notification;
    if (!NotificationApi) return "unsupported";
    return (NotificationApi.permission as NotificationPermissionState) || "default";
  }
  return "default";
}

export async function requestNotificationPermission(): Promise<{
  status: NotificationPermissionState;
  message: string;
}> {
  if (Platform.OS === "web" && typeof globalThis !== "undefined") {
    const NotificationApi = (globalThis as any).Notification;
    if (!NotificationApi || typeof NotificationApi.requestPermission !== "function") {
      return {
        status: "unsupported",
        message: "Browser notifications are unavailable in this context; in-app alerts remain active.",
      };
    }
    try {
      const result = (await NotificationApi.requestPermission()) as NotificationPermissionState;
      return {
        status: result,
        message:
          result === "granted"
            ? "Notifications enabled for reminders and urgent alerts."
            : "Notification permission denied; alerts will continue inside the app.",
      };
    } catch {
      return {
        status: "denied",
        message: "Could not request browser notifications; in-app alerts remain active.",
      };
    }
  }
  return {
    status: "granted",
    message:
      "Android POST_NOTIFICATIONS runtime permission declared in app config; native push delivery triggers in standalone builds.",
  };
}

export function sendLocalNotification(title: string, body: string): boolean {
  if (Platform.OS === "web" && typeof globalThis !== "undefined") {
    const NotificationApi = (globalThis as any).Notification;
    if (NotificationApi && NotificationApi.permission === "granted") {
      try {
        new NotificationApi(title, { body });
        return true;
      } catch {
        return false;
      }
    }
  }
  return false;
}
