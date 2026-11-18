import js from "@eslint/js"
import vitest from "@vitest/eslint-plugin"
import unicorn from "eslint-plugin-unicorn"
import prettier from "eslint-config-prettier"
import tseslint from "typescript-eslint"

import { defineConfig } from "eslint/config"

export default defineConfig(
  {
    ignores: ["**/dist/", "**/node_modules/", "**/coverage/", "**/migrations/"]
  },
  js.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    plugins: { unicorn },
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      "no-undef": "off",
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-debugger": "error",
      "no-unused-vars": "off",
      "no-console": ["warn", { allow: ["info", "warn", "error"] }],
      eqeqeq: ["error", "always", { null: "ignore" }],

      // Tên file kebab-case
      "unicorn/filename-case": ["error", { case: "kebabCase" }],

      // === TypeScript: không dùng any, không để any lọt vào qua JSON.parse / res.json() ===
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_"
        }
      ],

      // === Cố ý tắt ===
      // verbatimModuleSyntax trong tsconfig đã bắt lỗi import kiểu
      "@typescript-eslint/consistent-type-imports": "off",
      // Plugin/handler Fastify bắt buộc khai báo async dù không await
      "@typescript-eslint/require-await": "off",
      // process.env["X"] dùng index signature
      "@typescript-eslint/dot-notation": "off",
      // omitFields cần delete theo key động
      "@typescript-eslint/no-dynamic-delete": "off",
      // Cảnh báo nhầm với các hàm generic helper (successBody, enumSchema...)
      "@typescript-eslint/no-unnecessary-type-parameters": "off",
      "@typescript-eslint/no-empty-function": "off",

      // === Naming conventions ===
      "@typescript-eslint/naming-convention": [
        "warn",
        {
          selector: "interface",
          format: ["PascalCase"],
          custom: { regex: "^I[A-Z]", match: false } // Không dùng tiền tố "I"
        },
        { selector: "typeAlias", format: ["PascalCase"] },
        { selector: "class", format: ["PascalCase"] },
        { selector: "typeParameter", format: ["PascalCase"] },
        { selector: "function", format: ["camelCase", "PascalCase"] },
        { selector: "enum", format: ["PascalCase"] },
        { selector: "enumMember", format: ["UPPER_CASE"] },
        {
          selector: "variable",
          modifiers: ["const", "global"],
          format: ["camelCase", "UPPER_CASE", "PascalCase"]
        }
      ],

      "@typescript-eslint/consistent-type-definitions": ["warn", "interface"]
    }
  },
  {
    // Test: nhận dữ liệu động (res.json(), swagger()) nên không ép chặt rule unsafe
    files: ["**/tests/**/*.ts", "**/*.test.ts"],
    extends: [vitest.configs.recommended],
    rules: {
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-argument": "off"
    }
  },
  {
    files: ["**/*.{js,mjs}"],
    extends: [tseslint.configs.disableTypeChecked]
  },
  prettier
)
