import type { Metadata } from "next";
import Image from "next/image";
import { interVariables } from "@/app/fonts/inter";
import { cn } from "@/lib/cn";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in to Think-Winners",
  robots: { index: false, follow: false },
};

// Provisioned accounts only (ADR-0011): email + password sign-in, no public
// sign-up, and passwords are reset by a leader or coordinator. Photo panel beside
// the form; above it on a phone. Same surface as the app behind it (ADR-0022).
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  return (
    <main
      data-brand="think-winners"
      data-surface="dashboard"
      className={cn(interVariables, "flex min-h-svh flex-1 flex-col bg-surface text-foreground lg:flex-row")}
    >
      <aside className="relative isolate flex min-h-58 flex-col justify-between overflow-hidden bg-navy-900 px-4 py-6 text-white sm:px-6 lg:min-h-0 lg:w-[45%] lg:p-12">
        <Image
          src="/think-winners/img/hero-crowd.jpg"
          alt=""
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 45vw"
          className="-z-10 object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-navy-950/75 via-navy-950/40 via-40% to-navy-950/90" />
        <p className="flex items-center gap-3 text-lg font-semibold lg:text-xl">
          <Image
            src="/think-winners/logo-mark-light.png"
            alt=""
            width={911}
            height={582}
            className="h-6 w-auto lg:h-8"
          />
          Think-Winners
        </p>
        <p className="text-3xl font-semibold tracking-tight lg:text-[2.5625rem] lg:leading-12">
          One movement.
          <br />
          Every ward.
        </p>
      </aside>

      <section className="flex flex-1 justify-center px-4 py-6 sm:px-6 lg:items-center lg:p-12">
        <div className="flex w-full max-w-100 flex-col gap-6">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight lg:text-[2rem] lg:leading-10">
              Welcome back
            </h1>
            <p className="mt-1 text-base text-muted">Your leader or coordinator sets up your account.</p>
          </div>
          <LoginForm next={next} />
          <p className="text-sm text-muted">
            Forgot your password? Ask your leader or coordinator to reset it.
          </p>
        </div>
      </section>
    </main>
  );
}
