// ESLint flat config for the TypeScript workspaces (apps/web, packages/protocol).
// Layout (line width, quotes, commas) is Prettier's job: `npm run format`.
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores([
    "**/dist/",
    "**/target/",
    "**/playwright-report/",
    "**/test-results/",
    "vendor/",
    "apps/gateway/",
    ".claude/",
    // Same file in all games of Soft Cap Games, copied unchanged from enr-beck/soft-cap-brand.
    "apps/web/public/softcap-splash.js",
  ]),
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
  js.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      // Numbers in template strings (sizes, ids, counts) are fine; objects and null stay errors.
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      // `onClick={() => send(...)}` is the normal way to write a handler.
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
      // `const { type: _type, ...rest } = message` is how a field is left out.
      "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }],
    },
  },
  {
    files: ["**/*.test.{ts,tsx}", "apps/web/src/test/**"],
    rules: {
      // A wrong `!` in a test makes that test fail at once; noUncheckedIndexedAccess would need one check per index.
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
  {
    // Node scripts run by CI and by hand (e.g. slowest-tests.mjs)
    files: ["scripts/**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ["apps/web/src/components/dialogs/RequestDialog.tsx"],
    rules: {
      // Looks up a card in the finished DOM, which is only possible in a layout effect, and renders once more.
      "react-hooks/set-state-in-effect": "off",
    },
  },
);
