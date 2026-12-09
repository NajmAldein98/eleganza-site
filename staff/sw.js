// برنامج فريق إليجانزا: هذا الملف للإشعارات فقط (ما يحفظ شي)
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

// إشعارات الجوال
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: "إليجانزا", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "إليجانزا", { body: d.body || "", icon: "/app/icon-192.png", badge: "/app/icon-192.png", dir: "rtl", lang: "ar", tag: d.tag || undefined, data: { url: d.url || "/staff/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/staff/", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if (w.url.split("#")[0] === url.split("#")[0] && "focus" in w) return w.focus();
    return self.clients.openWindow(url);
  }));
});
