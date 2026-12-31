// Give the service worker access to Firebase Messaging.
// Note that you can only use Firebase Messaging here. Other Firebase libraries
// are not available in the service worker.
// Replace 13.0.0 with latest version of the Firebase JS SDK.
importScripts(
  "https://www.gstatic.com/firebasejs/13.2.0/firebase-app-compat.js",
);
importScripts(
  "https://www.gstatic.com/firebasejs/13.2.0/firebase-messaging-compat.js",
);

// Initialize the Firebase app in the service worker by passing in
// your app's Firebase config object.
// https://firebase.google.com/docs/web/setup#config-object
firebase.initializeApp({
  apiKey: "AIzaSyAtrbk2AvC6jvRQTYoTK4HpQsRoai4uxUg",
  authDomain: "cargoland-new-applications.firebaseapp.com",
  projectId: "cargoland-new-applications",
  storageBucket: "cargoland-new-applications.firebasestorage.app",
  messagingSenderId: "978352383756",
  appId: "1:978352383756:web:78688c96edb79f7745cb29",
  measurementId: "G-HH0VVNMSE6",
});

// Retrieve an instance of Firebase Messaging so that it can handle background
// messages.
const messaging = firebase.messaging();

// FCM payloads can put the navigation target in several places.
// Must match the same checks on the client (FirebaseClient.tsx).
function extractUrl(payload) {
  if (!payload) return null;
  return (
    payload?.data?.url ||
    payload?.data?.link ||
    payload?.data?.clickAction ||
    payload?.data?.click_action ||
    payload?.fcmOptions?.link ||
    payload?.notification?.click_action ||
    payload?.notification?.clickAction ||
    null
  );
}

messaging.onBackgroundMessage((payload) => {
  const notificationTitle = payload.notification?.title || "New notification";
  const url = extractUrl(payload);

  const notificationOptions = {
    body: payload.notification?.body,
    icon: payload.notification?.image,
    // `data` is preserved on the notification and comes back in
    // `event.notification.data` when the user clicks it.
    data: {
      url,
      ...(payload.data || {}),
    },
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

// ── Click handling ────────────────────────────────────────────────────────────
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const data = event.notification.data || {};

  // FCM auto-shown notifications (when we don't call showNotification ourselves)
  // nest the payload under FCM_MSG. Our own `showNotification` calls keep data
  // flat. Handle both so this is future-proof.
  const fcmMsg = data.FCM_MSG || {};
  const url =
    data.url ||
    data.link ||
    data.clickAction ||
    data.click_action ||
    fcmMsg.data?.url ||
    fcmMsg.data?.link ||
    fcmMsg.fcmOptions?.link ||
    fcmMsg.notification?.click_action ||
    fcmMsg.notification?.clickAction ||
    "/";

  // Normalize to an absolute URL — clients.openWindow/navigate need one.
  const targetUrl = new URL(url, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      // Prefer focusing an existing tab of our app and navigating it,
      // instead of opening a new tab every time.
      for (const client of allClients) {
        try {
          const clientOrigin = new URL(client.url).origin;
          if (clientOrigin !== self.location.origin) continue;

          if ("focus" in client) {
            await client.focus();
          }
          if ("navigate" in client) {
            try {
              await client.navigate(targetUrl);
              return;
            } catch {
              // Some browsers disallow programmatic navigate; fall through.
            }
          }
          // If we got here we focused but couldn't navigate — still done.
          return;
        } catch {
          // Ignore malformed client URLs
        }
      }

      // No matching tab open — open a new one.
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })(),
  );
});

// Ensure the new SW takes over immediately instead of waiting for all tabs
// to be closed.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
