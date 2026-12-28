/**
 * Photos shared to the Android app (#804). The shell queues them and opens the scanner; this takes
 * them off that queue. In a browser there is no shell, so it returns nothing.
 * Native side: android/native/app/src/main/java/com/jlinfralab/mrbridge/SharedPhotoPlugin.java
 */

/** Fired on window when a photo is shared while the scanner is already open. */
export const SHARED_PHOTO_EVENT = "mrb:shared-photo";

interface SharedPhotoPlugin {
  take(): Promise<{ data?: string; type?: string }>;
}

export async function takeSharedPhotos(): Promise<File[]> {
  const plugin = (window as { Capacitor?: { Plugins?: { SharedPhoto?: SharedPhotoPlugin } } })
    .Capacitor?.Plugins?.SharedPhoto;
  const files: File[] = [];
  if (!plugin) return files;
  for (;;) {
    const { data, type } = await plugin.take();
    if (!data) return files;
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    files.push(new File([bytes], "Shared photo", { type: type ?? "image/jpeg" }));
  }
}
