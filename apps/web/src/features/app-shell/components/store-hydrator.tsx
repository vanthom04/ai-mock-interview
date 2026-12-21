"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/features/auth/model/auth-store";

export function StoreHydrator() {
  const hydrate = useAuthStore((state) => state.hydrate);
  useEffect(() => {
    // Retire the old demo identity; real sessions are restored through SDK cookies.
    localStorage.removeItem("interviewlab.mock-auth.v1");
    void hydrate();
  }, [hydrate]);
  return null;
}
