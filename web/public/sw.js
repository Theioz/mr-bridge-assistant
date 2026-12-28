// The app no longer uses a service worker (#811). This file replaces the one browsers already have:
// it deletes that worker's caches and removes itself. Delete it once no device can still hold the
// old one.

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister()),
  );
});
