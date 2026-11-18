import query from "@tanstack/eslint-plugin-query"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"

import { defineConfig } from "eslint/config"

import baseConfig from "../../eslint.config.mjs"

// Kế thừa luật dùng chung (strictTypeChecked + prettier) từ root, chỉ thêm luật riêng cho React
export default defineConfig(
  baseConfig,
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      query.configs["flat/recommended"]
    ]
  },
  {
    // Cho phép handler async trong JSX (onClick={async () => ...})
    files: ["**/*.tsx"],
    rules: {
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } }
      ]
    }
  },
  {
    // shadcn sinh file vừa export component vừa export biến thể (buttonVariants)
    files: ["src/components/ui/**/*.tsx"],
    rules: { "react-refresh/only-export-components": "off" }
  }
)
