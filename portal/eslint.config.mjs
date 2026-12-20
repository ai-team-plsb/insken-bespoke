import js from "@eslint/js";
import globals from "globals";

const mistakes = {
  "no-unused-vars": ["error", { args: "after-used", caughtErrors: "all", argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }],
  "no-undef": "error",
  "no-implicit-globals": "error",
  "no-eval": "error",
  "no-implied-eval": "error",
  "no-new-func": "error",
  eqeqeq: ["error", "always", { null: "ignore" }],
};

export default [
  {
    ignores: [
      "**/node_modules/**",
      "api/src/rules/semy360-agent.js",
      "web/assets/vendor/quick-2.12.1.min.js",
      "infra/.build/**",
      "api/.local-data/**",
      // The React pages have their own check: npm run typecheck in web-app.
      "web-app/**",
    ],
  },
  js.configs.recommended,
  {
    // Lambda code, local server and API tests: Node ES modules.
    files: ["api/**/*.{js,mjs}"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.node } },
    rules: mistakes,
  },
  {
    // Browser pages: plain scripts, not modules.
    files: ["web/assets/**/*.js"],
    languageOptions: { ecmaVersion: 2023, sourceType: "script", globals: { ...globals.browser } },
    rules: mistakes,
  },
  {
    // Browser test runner: Node ES modules. Page callbacks run in the browser, so both global sets apply.
    files: ["web/test/**/*.{js,mjs}"],
    languageOptions: { ecmaVersion: 2023, sourceType: "module", globals: { ...globals.node, ...globals.browser } },
    rules: mistakes,
  },
];
