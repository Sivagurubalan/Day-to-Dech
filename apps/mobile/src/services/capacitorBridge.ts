import { Platform } from "react-native";
import { ResolvedTheme } from "@routine/shared";

export async function isCapacitorNative(): Promise<boolean> {
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function syncAndroidSystemChrome(resolvedTheme: ResolvedTheme): Promise<void> {
  if (!(await isCapacitorNative())) return;
  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    await StatusBar.setOverlaysWebView({ overlay: false });
    if (resolvedTheme === "dark") {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: "#0D0C0B" });
    } else {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: "#F7F4EE" });
    }
  } catch {
    // Non-fatal if plugin is unavailable in web browser
  }
}

export async function hideNativeSplash(): Promise<void> {
  if (!(await isCapacitorNative())) return;
  try {
    const { SplashScreen } = await import("@capacitor/splash-screen");
    await SplashScreen.hide();
  } catch {
    // Ignore on web
  }
}

export async function checkBiometricAvailability(): Promise<{
  available: boolean;
  label: string;
}> {
  if (!(await isCapacitorNative())) {
    return { available: false, label: "Available on Android/iOS APK" };
  }
  try {
    const { NativeBiometric } = await import("@capgo/capacitor-native-biometric");
    const res = await NativeBiometric.isAvailable();
    return {
      available: Boolean(res?.isAvailable),
      label: res?.isAvailable ? "Android BiometricPrompt Ready" : "Biometrics not enrolled",
    };
  } catch {
    return { available: false, label: "Biometric module unavailable" };
  }
}

export async function verifyBiometricIdentity(
  reason = "Verify your identity to unlock Day-to-Dech",
): Promise<{ ok: boolean; error?: string }> {
  if (!(await isCapacitorNative())) {
    return { ok: false, error: "Native BiometricPrompt requires Android/iOS device." };
  }
  try {
    const { NativeBiometric } = await import("@capgo/capacitor-native-biometric");
    await NativeBiometric.verifyIdentity({
      reason,
      title: "Day-to-Dech Security Lock",
      subtitle: "Confirm fingerprint or device screen lock",
      description: "Protects locally cached emails, notes, and backups.",
    });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Biometric verification cancelled or failed." };
  }
}

export async function pickOrCaptureReferencePhoto(
  source: "camera" | "gallery" = "gallery",
): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
  if (await isCapacitorNative()) {
    try {
      const { Camera, CameraResultType, CameraSource } = await import("@capacitor/camera");
      const perm = await Camera.requestPermissions({ permissions: ["camera", "photos"] });
      if (source === "camera" && perm.camera === "denied") {
        return { ok: false, error: "Camera permission denied in Android settings." };
      }
      const photo = await Camera.getPhoto({
        quality: 75,
        width: 960,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: source === "camera" ? CameraSource.Camera : CameraSource.Photos,
      });
      if (photo.dataUrl) return { ok: true, dataUrl: photo.dataUrl };
      return { ok: false, error: "No image returned." };
    } catch (err: any) {
      return { ok: false, error: err?.message || "Photo selection cancelled." };
    }
  }

  // Web / Browser fallback using standard HTML file input
  if (Platform.OS === "web" && typeof document !== "undefined") {
    return new Promise((resolve) => {
      try {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        if (source === "camera") input.setAttribute("capture", "environment");
        input.onchange = () => {
          const file = input.files?.[0];
          if (!file) {
            resolve({ ok: false, error: "Cancelled" });
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") resolve({ ok: true, dataUrl: reader.result });
            else resolve({ ok: false, error: "Failed to read image" });
          };
          reader.onerror = () => resolve({ ok: false, error: "File read error" });
          reader.readAsDataURL(file);
        };
        input.click();
      } catch {
        resolve({ ok: false, error: "Browser picker unavailable" });
      }
    });
  }

  return { ok: false, error: "Camera/Gallery picker unavailable in this runtime." };
}

export async function saveBackupFileToDevice(
  filename: string,
  jsonContent: string,
): Promise<{ ok: boolean; path?: string; message: string }> {
  if (await isCapacitorNative()) {
    try {
      const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
      const writeRes = await Filesystem.writeFile({
        path: filename,
        data: jsonContent,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      });
      return {
        ok: true,
        path: writeRes.uri,
        message: `Saved backup to Android Documents (${filename}).`,
      };
    } catch (err: any) {
      return { ok: false, message: err?.message || "Could not write backup file to device." };
    }
  }
  return { ok: false, message: "Native filesystem save runs on Android APK." };
}

export async function nativeShareText(title: string, text: string): Promise<boolean> {
  if (await isCapacitorNative()) {
    try {
      const { Share } = await import("@capacitor/share");
      await Share.share({ title, text, dialogTitle: title });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function registerAndroidPushNotifications(handlers: {
  onToken: (token: string) => void;
  onReceive: (notification: { title: string; body: string; category?: string; deepLink?: string }) => void;
  onAction: (deepLink: string) => void;
}): Promise<{ ok: boolean; message: string }> {
  if (!(await isCapacitorNative())) {
    return { ok: false, message: "FCM native push registration activates on Android APK." };
  }
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === "prompt") {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== "granted") {
      return { ok: false, message: "Android POST_NOTIFICATIONS permission was denied." };
    }
    await PushNotifications.removeAllListeners();
    await PushNotifications.addListener("registration", (token) => {
      if (token?.value) handlers.onToken(token.value);
    });
    await PushNotifications.addListener("pushNotificationReceived", (notif) => {
      handlers.onReceive({
        title: notif.title || "Day-to-Dech Alert",
        body: notif.body || "",
        category: notif.data?.category,
        deepLink: notif.data?.deepLink,
      });
    });
    await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
      const deepLink = action?.notification?.data?.deepLink;
      if (typeof deepLink === "string" && deepLink) {
        handlers.onAction(deepLink);
      }
    });
    await PushNotifications.register();
    return { ok: true, message: "Android Push Notifications & listeners registered." };
  } catch (err: any) {
    return { ok: false, message: err?.message || "Failed to initialize PushNotifications." };
  }
}
