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
  // The service role bypasses RLS. ADR-0020 lists the only reasons to use it;
  // these files have one. Adding a file here is a reviewed decision: cite the
  // reason in the pull request.
  {
    files: ["**/*.ts", "**/*.tsx"],
    ignores: [
      "lib/supabase/admin.ts",
      "**/*.test.ts",
      "**/*.test.tsx",
      "app/app/account/actions.ts",
      "app/app/account/membership-actions.ts",
      "app/app/admin/candidates/actions.ts",
      "app/app/admin/new-account/actions.ts",
      "app/app/admin/people/actions.ts",
      "app/app/admin/partners/\\[id\\]/actions.ts",
      "app/app/admin/partners/\\[id\\]/page.tsx",
      "app/app/admin/partners/new/actions.ts",
      "app/app/admin/partners/new/page.tsx",
      "app/app/admin/partners/page.tsx",
      "app/app/admin/states/actions.ts",
      "app/app/admin/states/page.tsx",
      "app/app/admin/team/actions.ts",
      "app/app/admin/vin-check/actions.ts",
      "app/app/members/\\[id\\]/page.tsx",
      "app/app/members/detail-actions.ts",
      "app/app/members/lifecycle-actions.ts",
      "app/app/members/provision-login.ts",
      "app/app/notifications/push-actions.ts",
      "app/app/profile/actions.ts",
      "app/app/profile/change-request-actions.ts",
      "app/app/profile/page.tsx",
      "app/dev/national-admins/actions.ts",
      "app/dev/national-admins/page.tsx",
      "app/think-winners/actions.ts",
      "app/api/cron/erasures/route.ts",
      "lib/activity.ts",
      "lib/erasure.ts",
      "lib/notify.ts",
      "lib/push.ts",
      "lib/states.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/lib/supabase/admin",
              importNames: ["createAdminClient", "tryCreateAdminClient"],
              message:
                "The service role bypasses RLS. Use the user's session, an RLS policy or an RPC; see ADR-0020 for the only exceptions.",
            },
          ],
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
