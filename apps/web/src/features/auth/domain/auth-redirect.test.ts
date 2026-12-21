import { expect, it } from "vitest";
import { safeAppPath } from "./auth-redirect";

it.each([null, "//other.invalid", "https://other.invalid", "/application", "/app/../../login", "/app/..\\outside"])(
  "rejects unsafe callback return paths: %s",
  (path) => {
    expect(safeAppPath(path)).toBe("/app");
  },
);
it("preserves a protected internal destination", () => {
  expect(safeAppPath("/app/history?sort=newest")).toBe("/app/history?sort=newest");
});
