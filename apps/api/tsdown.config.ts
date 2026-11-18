import { defineConfig } from "tsdown"

// Bundle thành một file ESM: không cần đuôi .js khi import, và alias "@/" được resolve lúc build.
// contracts export thẳng file .ts nên phải bundle vào, các dependency còn lại để external.
export default defineConfig({
  entry: ["src/main.ts"],
  format: "esm",
  platform: "node",
  target: "node22",
  clean: true,
  sourcemap: true,
  deps: { alwaysBundle: [/^@mock-interview\//] }
})
