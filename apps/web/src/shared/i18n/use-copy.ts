"use client";

import { useCallback } from "react";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { translate, type MessageKey } from "./messages";

export function useCopy() {
  const language = useAppStore((state) => state.language);
  return useCallback((key: MessageKey) => translate(language, key), [language]);
}
