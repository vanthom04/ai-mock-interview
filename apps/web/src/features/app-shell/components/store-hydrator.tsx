"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/features/auth/model/auth-store";

export function StoreHydrator() {
  const hydrate = useAuthStore((state) => state.hydrate);
  useEffect(() => { void hydrate(); }, [hydrate]);
  return null;
}
