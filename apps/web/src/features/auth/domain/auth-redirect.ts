export function safeAppPath(value: string | null): string {
  if (!value || !/^\/app(?:\/|\?|$)/.test(value) || value.includes("\\")) return "/app";
  const url = new URL(value, "https://application.invalid");
  return url.origin === "https://application.invalid" && /^\/app(?:\/|$)/.test(url.pathname)
    ? url.pathname + url.search + url.hash
    : "/app";
}
