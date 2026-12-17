import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // One caller layer (review F3 item 4). Pages and actions get the signed-in
  // user from lib/auth/caller.ts (requireCaller, callerForAction, getCaller),
  // which never turns a failed lookup into a role. A new ad-hoc auth.getUser()
  // is how that bug came back last time, so it is a lint error outside lib/auth.
  {
    files: ["**/*.ts", "**/*.tsx"],
    ignores: ["lib/auth/**", "lib/env.server.ts", "**/*.test.ts", "**/*.test.tsx", "e2e/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='getUser'][callee.object.property.name='auth']",
          message:
            "Get the caller from lib/auth/caller.ts (requireCaller / callerForAction / getCaller), not auth.getUser().",
        },
        {
          selector:
            "MemberExpression[object.object.name='process'][object.property.name='env'][property.name=/^(SUPABASE_SERVICE_ROLE_KEY|VAPID_PRIVATE_KEY)$/]",
          message: "Read server secrets through serverEnv() in lib/env.server.ts (review F7 item 16).",
        },
      ],
    },
  },
  // lib/auth is exempt from the getUser rule above, but not from the secrets
  // rule. (A later block replaces a rule's options, so it is restated here.)
  {
    files: ["lib/auth/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[object.object.name='process'][object.property.name='env'][property.name=/^(SUPABASE_SERVICE_ROLE_KEY|VAPID_PRIVATE_KEY)$/]",
          message: "Read server secrets through serverEnv() in lib/env.server.ts (review F7 item 16).",
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
