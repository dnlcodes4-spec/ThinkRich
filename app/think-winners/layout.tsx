import type { Metadata } from "next";
import { frauncesVariables } from "@/app/fonts/fraunces";

export const metadata: Metadata = {
  title: "Think-Winners Movement: Thinking Together, Winning Together",
  description:
    "A grassroots mobilization engine for campaigns: an organized, data-driven network of trained community leaders reaching engaged voters across Nigeria through education, engagement, and lawful participation. Partner with us.",
};

// The Think-Winners surface keeps its display serif (grounded in the movement's
// logo) — it overrides the site-default display face (Zodiak) for its subtree.
export default function ThinkWinnersLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      data-brand="think-winners"
      className={frauncesVariables}
      style={
        {
          "--font-display-face": "var(--font-fraunces-ext), var(--font-fraunces-vi), var(--font-fraunces)",
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}
