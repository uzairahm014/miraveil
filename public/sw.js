/* Miraveil push service worker. No third-party script is loaded here. */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = typeof data.title === "string" && data.title ? data.title : "Miraveil";
  const body = typeof data.body === "string" ? data.body : "You have a new update.";
  const options = {
    body,
    icon: typeof data.icon === "string" ? data.icon : "/icon.svg",
    badge: typeof data.badge === "string" ? data.badge : "/icon.svg",
    tag: typeof data.tag === "string" ? data.tag : undefined,
    renotify: Boolean(data.tag),
    requireInteraction: Boolean(data.requireInteraction),
    data: {
      url: typeof data.url === "string" ? data.url : "/",
      kind: typeof data.kind === "string" ? data.kind : "general",
    },
  };
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
        for (const client of windows) client.postMessage({ type: "miraveil-push", payload: data });
      }),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  const url = `${target.pathname}${target.search}${target.hash}`;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      for (const client of windows) {
        try {
          await client.navigate(url);
          await client.focus().catch(() => undefined);
          return;
        } catch {
          /* try the next window */
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) client.postMessage({ type: "miraveil-pushsubscriptionchange" });
    }),
  );
});
