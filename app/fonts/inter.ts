import localFont from "next/font/local";

// Inter 4.1, the dashboard and sign-in typeface (ADR-0022). Kept in the project
// for the same reason as app/fonts/text.ts: builds must not download fonts.
//
// Two character sets. `latin` is preloaded. `latin-ext` is fetched only when a
// page needs it and carries the letters Nigerian names use (ẹ ọ ṣ ị ụ ṅ ƙ) and
// the naira sign, so a name never changes typeface partway through a word.
// In the CSS stack the extra set comes first, because the `latin` variable ends
// in its fallback font, which would otherwise win. Licence: inter/OFL.txt.

const inter = localFont({
  variable: "--font-inter",
  display: "swap",
  adjustFontFallback: "Arial",
  src: [{ path: "./inter/Inter-latin.woff2", weight: "100 900", style: "normal" }],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

const interExt = localFont({
  variable: "--font-inter-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  src: [{ path: "./inter/Inter-latin-ext.woff2", weight: "100 900", style: "normal" }],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-0130, U+0132-0151, U+0154-02BA, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+1E00-1EFF, U+20A0-20AB, U+20AD-20C0, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

export const interVariables = `${inter.variable} ${interExt.variable}`;
