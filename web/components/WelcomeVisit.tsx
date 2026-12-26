"use client";
import { useUser } from "@clerk/nextjs";
import { useEffect } from "react";

export function WelcomeVisit() {
  const { user } = useUser();
  const id = user?.id;
  const created = user?.createdAt?.getTime();
  useEffect(() => {
    if (!id || !created || Date.now() - created >= 86_400_000) return;
    void fetch("/api/email/prefs", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ welcomeVisit: true }),
    }).catch(() => undefined);
  }, [id, created]);
  return null;
}
