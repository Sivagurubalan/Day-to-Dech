# Day-to-Dech Android R8 / ProGuard Hardening Rules
-optimizationpasses 5
-allowaccessmodification
-repackageclasses 'com.daytodech.app.o'
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Preserve Capacitor Bridge & Native Plugins against R8 obfuscation stripping
-keep public class * extends com.getcapacitor.Plugin {
  @com.getcapacitor.PluginMethod public *;
}
-keepclassmembers class * {
  @com.getcapacitor.PluginMethod <methods>;
}
-keep class com.getcapacitor.** { *; }
-keep class ee.forgr.biometric.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class androidx.core.splashscreen.** { *; }
-dontwarn com.getcapacitor.**
-dontwarn okhttp3.**
-dontwarn okio.**
