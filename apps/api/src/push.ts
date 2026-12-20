import { NotificationCategory, PriorityTier } from "@routine/shared";

export interface DispatchNotificationInput {
  userId: string;
  title: string;
  body: string;
  category: NotificationCategory;
  priority: PriorityTier;
  deepLink?: string;
}

export async function sendFcmPush(
  tokens: string[],
  input: Omit<DispatchNotificationInput, "userId">,
): Promise<{ attempted: number; delivered: number; configured: boolean }> {
  const fcmServerKey = process.env.FCM_SERVER_KEY?.trim();
  if (!fcmServerKey || tokens.length === 0) {
    return { attempted: tokens.length, delivered: 0, configured: Boolean(fcmServerKey) };
  }

  let delivered = 0;
  for (const token of tokens) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch("https://fcm.googleapis.com/fcm/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `key=${fcmServerKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          to: token,
          priority: input.priority === "critical" ? "high" : "normal",
          notification: {
            title: input.title,
            body: input.body,
          },
          data: {
            category: input.category,
            priority: input.priority,
            deepLink: input.deepLink || "daytodech://alerts",
          },
        }),
      });
      if (res.ok) delivered += 1;
    } catch {
      // Offline / FCM unreachable: in-app NotificationRecord stays available
    } finally {
      clearTimeout(timer);
    }
  }

  return { attempted: tokens.length, delivered, configured: true };
}

export async function createAndDispatchNotification(
  db: any,
  input: DispatchNotificationInput,
) {
  const record = await db.notificationRecord.create({
    data: {
      userId: input.userId,
      title: input.title,
      body: input.body,
      category: input.category,
      priority: input.priority,
      deepLink: input.deepLink ?? null,
    },
  });

  const androidDevices = await db.device.findMany({
    where: { userId: input.userId, platform: "android" },
    select: { pushToken: true },
    take: 20,
  });

  const pushResult = await sendFcmPush(
    androidDevices.map((d: any) => d.pushToken).filter((t: string) => t.length > 8),
    input,
  );

  return { notification: record, pushResult };
}
