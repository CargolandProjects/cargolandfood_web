"use client";

import { initializeApp } from "firebase/app";
import { getMessaging, getToken, onMessage } from "firebase/messaging";
import { notification } from "@/lib/services/notification.service";
import { useEffect } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_MSG_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_MEASUREMENT_ID,
};

const app = initializeApp(firebaseConfig);
export const messaging = getMessaging(app);

export const generateToken = async () => {
  const token = await getToken(messaging, {
    vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
  });
  notification.registerDevice(token);
};

// FCM messages can carry a navigation target in several places depending on
// how the backend was wired. Check all the common ones.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractUrl(payload: any): string | null {
  return (
    payload?.data?.url ??
    payload?.data?.link ??
    payload?.data?.clickAction ??
    payload?.data?.click_action ??
    payload?.fcmOptions?.link ??
    payload?.notification?.click_action ??
    payload?.notification?.clickAction ??
    null
  );
}

const FirebaseClient = () => {
  const router = useRouter();

  useEffect(() => {
    generateToken();

    const unSubscribe = onMessage(messaging, (payload) => {
      const title = payload.notification?.title || "New notification";
      const body = payload.notification?.body;
      const url = extractUrl(payload);

      toast.info(title, {
        description: body,
        duration: url ? 8000 : 5000,
        action: url
          ? {
              label: "Open",
              onClick: () => router.push(url),
            }
          : undefined,
      });
    });

    return () => unSubscribe();
  }, [router]);

  return null;
};

export default FirebaseClient;
