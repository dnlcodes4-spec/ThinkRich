# Architecture Overview

This document describes the system with the [C4 model](https://c4model.com/): context, then
containers, then components. Diagrams are Mermaid, so they render on GitHub and live in git.

> Status: living document, rewritten 2026-12-18 to match the code (review F5). Update it in the
> same pull request as any architecturally significant change.

---

## Level 1: System context

```mermaid
graph TB
    visitor([Visitor])
    member([Member / voter])
    leader([Leader])
    coord([Coordinators: unit, ward, LGA, state, national])
    owner([Super Admin])
    partner([Partner organisation admin])

    subgraph platform[Think Winners Movement platform]
        sys[Next.js 16 app<br/>on Vercel]
    end

    supabase[(Supabase<br/>Postgres, Auth, Storage)]
    push[Web Push services<br/>VAPID]

    visitor -->|public site, partnership form| sys
    member -->|profile, card, corrections| sys
    leader -->|registers members| sys
    coord -->|manage their area| sys
    owner -->|everything, partners| sys
    partner -->|their own partition| sys

    sys --> supabase
    sys --> push
```

Roles, their rank and their scope are defined in [security-model.md](security-model.md). The rank
table is `private.role_rank` in the database and `lib/roles.ts` in the app; a test keeps them
equal. Partner organisations are a separate partition of the movement
([ADR-0018](decisions/0018-partner-organisations-and-tenancy.md)).

---

## Level 2: Containers

One Next.js application (a modular monolith) backed by Supabase
([ADR-0002](decisions/0002-nextjs-16-app-router.md),
[ADR-0003](decisions/0003-supabase-as-backend.md)).

```mermaid
graph TB
    subgraph client[Browser / installed PWA]
        ui[React 19 UI]
        sw[Service worker<br/>public/sw.js]
    end

    subgraph next[Next.js 16 app]
        proxy[proxy.ts<br/>origin split, session refresh,<br/>optimistic redirects]
        pages[App Router pages<br/>Server Components]
        actions[Server Actions<br/>Zod validation]
        card[Route handler<br/>membership card]
    end

    subgraph sb[Supabase]
        pg[(Postgres<br/>RLS + RPCs)]
        auth[Auth]
        storage[Storage<br/>photos]
    end

    ui --> proxy --> pages
    ui --> actions
    pages -->|user session| pg
    actions -->|user session: RLS or RPC| pg
    actions -.->|service role, ADR-0020 only| auth
    actions -.->|service role, ADR-0020 only| storage
    pages --> card
    sw -.->|push| ui
```

| Container | Responsibility |
|-----------|----------------|
| **`proxy.ts`** | Runs first. Splits the public and app origins (CR-0008, [ADR-0014](decisions/0014-two-origin-host-split.md)), refreshes the Supabase session, and redirects signed-out users. It verifies the session locally (`getClaims()`); it is an optimistic check, never the authorization. |
| **App Router pages** | Server Components by default. All signed-in pages live in one tree, `app/app/*`. |
| **Server Actions** | Every mutation. Each validates its input with Zod, gets the caller from `lib/auth/caller.ts`, and writes through the user's session. |
| **Route handler** | `app/app/members/[id]/card/route.ts` renders a membership card. |
| **Service worker** | Receives Web Push, shows notifications, makes the app installable. |
| **Postgres** | The data and the authorization. RLS policies plus SECURITY DEFINER / INVOKER functions. |
| **Auth** | Identity and sessions, cookie-based through `@supabase/ssr`. Tokens are ES256-signed. |
| **Storage** | Passport photos and candidate photos. |

### Routes

| Path | What it is |
|------|------------|
| `app/page.tsx`, `app/think-winners`, `app/leaders`, `app/gallery` | Public site (served on the public origin) |
| `app/login` | Sign-in |
| `app/app/*` | The signed-in app: home, members, register, profile, stats, notifications, corrections, KYM, geography, logs, vote, account, and `admin/*` (new account, team, states, candidates, partners, VIN check) |
| `app/dev/*` | Development-only tools, blocked in production |

---

## Level 3: Components

```mermaid
graph LR
    subgraph app_tree["app/app/* pages and actions"]
        pages[Pages]
        actions[Server Actions]
    end

    subgraph lib[lib/]
        caller[auth/caller.ts<br/>who is calling]
        server[supabase/server.ts<br/>user-session client]
        admin[supabase/admin.ts<br/>service role]
        accounts[accounts.ts<br/>logins + profiles]
        rules[roles.ts, terms.ts,<br/>phone, vin, full-name, age]
        env[env.server.ts<br/>server secrets]
        notify[notify.ts, push.ts,<br/>activity.ts]
    end

    pages --> caller
    actions --> caller
    caller --> server
    pages --> server
    actions --> server
    actions --> accounts
    accounts --> admin
    actions --> rules
    admin --> env
    notify --> admin
```

- **`lib/auth/caller.ts`** is the one answer to "who is calling": `requireCaller()` for pages,
  `callerForAction()` / `getCaller()` for actions. It reads the profile once per request (React
  `cache`), retries the PGRST303 window after sign-in, and never turns a failed read into a role.
  Lint forbids `auth.getUser()` elsewhere.
- **`lib/supabase/server.ts`** is the default client: the user's session, so RLS applies.
- **`lib/supabase/admin.ts`** is the service role. Only the files allowlisted in
  `eslint.config.mjs` may import it, for the reasons in
  [ADR-0020](decisions/0020-service-role-only-for-listed-reasons.md).
- **`lib/accounts.ts`** is the one path that creates a login and its profile, and resets
  temporary passwords.
- **Rules shared with SQL** (`roles.ts`, `phone.ts`, `vin.ts`, `full-name.ts`, `age.ts`) are each
  pinned to their SQL counterpart by `lib/sql-parity.test.ts`.
- **`lib/env.server.ts`** validates the service-role key and the VAPID keys; lint forbids
  reading them anywhere else.

---

## Authorization

Postgres is the authorization boundary. The app mirrors it for clear messages, never as the only
control.

- **Reads** go through RLS. Each policy reads the caller once through `private.caller_ctx()` and
  compares with `private.member_visible` / `private.profile_visible` (0058).
- **Writes** go through RLS policies or RPCs that check role and scope in one transaction:
  `submit_change_request`, `review_change_request` (0062); `request_opt_out`, `cancel_opt_out`,
  `reactivate_member`, `delete_member` (0063).
- **"May I create this here?"** is answered by the insert policies' own predicates, which the app
  can ask before writing: `can_create_profile`, `can_register_member`, `can_add_ward`,
  `can_add_polling_unit` (0069). New account relies on this, because its profile insert uses the
  service role.
- **Triggers and check constraints** hold invariants no matter who writes: immutable membership numbers, the member's
  login link (0064, 0065), profile scope matching role, the partner state ceiling, age, phone and
  name formats.
- **The service role** is used only for the reasons in ADR-0020.

## Aggregates

Counts are computed in Postgres, under the caller's RLS, never by pulling rows into the app
(PostgREST returns at most 1000 rows): `movement_total_in_scope()` and `movement_by_state()`
(0059) for the home page, `stats_overview()` (0068) for the statistics page, and the SECURITY
DEFINER `movement_member_count()` for the nationwide headline.

## Caching

None beyond React `cache` inside a request. Reference data (states, LGAs, wards) is read per
request. Next 16 caching needs `cacheComponents` turned on for the whole app; that is an open
decision (review F8, cause 3).

## Testing

Vitest for units and components, Playwright for end-to-end, and the SQL suites in
`supabase/tests/` run against production inside rolled-back transactions
([ADR-0019](decisions/0019-sql-suites-against-production.md)). See
[testing-strategy.md](../engineering/testing-strategy.md).

## Key characteristics

| Concern | Approach |
|---------|----------|
| **Rendering** | Server Components by default; Client Components only for interactivity |
| **Async request APIs** | `params`, `searchParams`, `cookies()`, `headers()` are awaited (Next 16) |
| **Mutations** | Server Actions with Zod validation |
| **State activation** | A state is closed for registration until it is activated |
| **Installability** | PWA manifest (`app/manifest.ts`) and service worker |
| **Deployment** | Vercel; Supabase managed (eu-central-1) |

Any deviation from the above is recorded as a new [ADR](decisions/).
