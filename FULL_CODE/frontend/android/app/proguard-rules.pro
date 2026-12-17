# Add project specific ProGuard rules here.
# Keep Capacitor plugin annotations, registered plugins, and JNI native bridges intact under R8.
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

-keep @com.getcapacitor.annotation.CapacitorPlugin class * {
    *;
}
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
-keep class org.chandrapuri.swasthyasaathi.ai.** { *; }
-keep class org.chandrapuri.swasthyasaathi.voice.** { *; }
-keep class org.chandrapuri.swasthyasaathi.ocr.** { *; }
-keepclasseswithmembernames,includedescriptorclasses class * {
    native <methods>;
}
