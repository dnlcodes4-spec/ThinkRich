import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/lib/database.types";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";

// Route prefixes that require an authenticated user. Real login lands in T-003;
// this proves the proxy's authed/unauthed routing works end-to-end today.
const PROTECTED_PREFIXES = ["/app"];

// Refreshes the Supabase session on each request and applies optimistic
// auth redirects. Per Next 16 + Supabase guidance, the proxy is NOT the sole
// authorization control; RLS is. See docs/architecture/security-model.md.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Do not run code between creating the client and getClaims(): this call is
  // what refreshes the session cookies (Supabase SSR guidance).
  //
  // getClaims, not getUser (review F3 items 2 and 3): the project signs JWTs with
  // an asymmetric key (ES256), so the token is verified locally against the
  // cached JWKS instead of a round trip to the Auth server on every request,
  // prefetch and server action. This redirect is only optimistic. The page
  // still confirms the user with the Auth server once (lib/auth/caller.ts), and
  // RLS is the control, so a token for a user deleted in the last hour gets no
  // further than the page's own check.
  const { data: claims } = await supabase.auth.getClaims();
  const user = claims?.claims?.sub ? { id: claims.claims.sub } : null;

  const { pathname } = request.nextUrl;
  const needsAuth = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (needsAuth && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Sending /login to /app is the one place where trusting the local claim can
  // loop: a still-unexpired token for a user the Auth server has rejected
  // (deleted, signed out elsewhere) would bounce /login -> /app -> /login until
  // it expired, because the page's getUser() says signed out. So this branch
  // alone asks the Auth server. Visits to /login are rare; the cost is small.
  if (user && pathname === "/login" && (await authServerConfirms(supabase))) {
    const url = request.nextUrl.clone();
    url.pathname = "/app";
    return NextResponse.redirect(url);
  }

  return response;
}

async function authServerConfirms(supabase: { auth: { getUser: () => Promise<{ data: { user: unknown } }> } }) {
  // eslint-disable-next-line no-restricted-syntax -- the proxy is outside the caller layer by design (see above)
  const { data } = await supabase.auth.getUser();
  return Boolean(data.user);
}
