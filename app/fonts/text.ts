import localFont from "next/font/local";

// Kept in the project, not loaded with next/font/google: that downloads from
// Google during every build, and the download kept failing CI and Vercel builds.
//
// One loader per character set, as Google splits them. Only `latin` is preloaded;
// a phone fetches the other two when the text needs them. They are not optional:
// `vietnamese` has ẹ, ọ, ị and ụ, so without it Yoruba and Igbo names change font
// partway through a word. (None of these typefaces has ṣ or ₦: those come from
// the fallback font, as they did from Google. Cyrillic and Greek are left out.) In the CSS stacks the extra sets come first, because the
// `latin` variable ends in its fallback font, which would otherwise win.
//
// next/font needs literal arguments, hence the repetition. Licence: OFL.txt in
// each font's folder.

const hanken = localFont({
  variable: "--font-hanken",
  display: "swap",
  adjustFontFallback: "Arial",
  src: [
    { path: "./hanken-grotesk/HankenGrotesk-latin.woff2", weight: "100 900", style: "normal" },
    { path: "./hanken-grotesk/HankenGrotesk-latin-italic.woff2", weight: "100 900", style: "italic" },
  ],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

const hankenExt = localFont({
  variable: "--font-hanken-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "./hanken-grotesk/HankenGrotesk-latin-ext.woff2", weight: "100 900", style: "normal" },
    { path: "./hanken-grotesk/HankenGrotesk-latin-ext-italic.woff2", weight: "100 900", style: "italic" },
  ],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const hankenVi = localFont({
  variable: "--font-hanken-vi",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "./hanken-grotesk/HankenGrotesk-vietnamese.woff2", weight: "100 900", style: "normal" },
    { path: "./hanken-grotesk/HankenGrotesk-vietnamese-italic.woff2", weight: "100 900", style: "italic" },
  ],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB",
    },
  ],
});

const mono = localFont({
  variable: "--font-jetbrains-mono",
  display: "swap",
  adjustFontFallback: "Arial",
  src: [
    { path: "./jetbrains-mono/JetBrainsMono-latin.woff2", weight: "100 800", style: "normal" },
  ],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

const monoExt = localFont({
  variable: "--font-jetbrains-mono-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "./jetbrains-mono/JetBrainsMono-latin-ext.woff2", weight: "100 800", style: "normal" },
  ],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const monoVi = localFont({
  variable: "--font-jetbrains-mono-vi",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  src: [
    { path: "./jetbrains-mono/JetBrainsMono-vietnamese.woff2", weight: "100 800", style: "normal" },
  ],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB",
    },
  ],
});

export const sansVariables = `${hanken.variable} ${hankenExt.variable} ${hankenVi.variable}`;
export const monoVariables = `${mono.variable} ${monoExt.variable} ${monoVi.variable}`;
