import type { ComponentProps } from "react";

// Small inline stroke-icon set for the nav shell. No external icon dependency:
// every glyph is currentColor + 1.75 stroke, so it inherits text colour and
// stays crisp at tab/sidebar sizes. Add a name here, then reference it from nav.
export type IconName =
  | "home"
  | "vote"
  | "profile"
  | "register"
  | "members"
  | "verify"
  | "overview"
  | "team"
  | "access"
  | "candidates"
  | "states"
  | "bell"
  | "inbox"
  | "layers"
  | "more"
  | "signout"
  | "chevron"
  | "search"
  | "plus"
  | "close"
  | "add-place"
  | "partners"
  | "find"
  | "log"
  | "health"
  | "check"
  | "alert"
  | "announce"
  | "filter"
  | "card"
  | "trash"
  | "pause";

const paths: Record<IconName, React.ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5" />,
  vote: (
    <>
      <path d="m9 12 2 2 4-4" />
      <rect x="3" y="4" width="18" height="16" rx="2" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  register: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20a6 6 0 0 1 12 0M18 8v6M15 11h6" />
    </>
  ),
  members: (
    <>
      <circle cx="8" cy="8" r="3" />
      <path d="M2 20a6 6 0 0 1 12 0M16 5.5a3 3 0 0 1 0 5.8M22 20a6 6 0 0 0-4-5.6" />
    </>
  ),
  verify: (
    <>
      <path d="M12 3 4 6v6c0 5 3.5 7.5 8 9 4.5-1.5 8-4 8-9V6z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  overview: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  team: (
    <>
      <circle cx="12" cy="6" r="2.5" />
      <circle cx="5.5" cy="16" r="2.5" />
      <circle cx="18.5" cy="16" r="2.5" />
      <path d="M12 8.5v3M7.5 14.5 10 12M16.5 14.5 14 12" />
    </>
  ),
  access: (
    <>
      <rect x="3" y="4" width="14" height="16" rx="2" />
      <path d="M17 12h5M19.5 9.5 22 12l-2.5 2.5" />
    </>
  ),
  candidates: (
    <>
      <circle cx="12" cy="7" r="3.5" />
      <path d="M6 20a6 6 0 0 1 12 0M12 20v-3" />
    </>
  ),
  states: (
    <>
      <circle cx="12" cy="10" r="3" />
      <path d="M12 21c4-4.5 7-7.3 7-11a7 7 0 1 0-14 0c0 3.7 3 6.5 7 11Z" />
    </>
  ),
  bell: <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 20a2 2 0 0 0 4 0" />,
  layers: <path d="M12 3 3 8l9 5 9-5-9-5ZM3 13l9 5 9-5M3 17.5l9 5 9-5" />,
  inbox: (
    <>
      <path d="M3 13h4l1.5 2.5h7L17 13h4" />
      <path d="M5.5 5h13l2.5 8v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4z" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="19" cy="12" r="1.2" />
    </>
  ),
  signout: <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 12H3m0 0 3.5-3.5M3 12l3.5 3.5" />,
  chevron: <path d="m6 9 6 6 6-6" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.3-4.3" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v5.5M12 16.3v.1" />
    </>
  ),
  announce: <path d="M4 10v4h3l8 4V6l-8 4zM18.5 9.5a4 4 0 0 1 0 5" />,
  filter: <path d="M4 7h16M7 12h10M10 17h4" />,
  card: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="11" r="1.8" />
      <path d="M5.8 16a2.8 2.8 0 0 1 5.4 0M14.5 10.5H18M14.5 14H18" />
    </>
  ),
  trash: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5.5M13.5 11v5.5" />,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  pause: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 9v6M14 9v6" />
    </>
  ),
  "add-place": <path d="M12 3 3 8l9 5 9-5-9-5ZM3 13l6 3.3M18 14v7M14.5 17.5h7" />,
  partners: <path d="M4 21V5h10v16M14 10h6v11M2 21h20M8 9h2M8 13h2M8 17h2" />,
  find: (
    <>
      <circle cx="10" cy="8" r="3.5" />
      <path d="M4 20a6 6 0 0 1 8-5.7M20.5 20.5 19 19" />
      <circle cx="17" cy="17" r="2.7" />
    </>
  ),
  log: (
    <>
      <path d="M12 7v5l3 2" />
      <circle cx="12" cy="12" r="8.5" />
    </>
  ),
  health: <path d="M3 12h4l2.5-6 4 12 2.5-6h5" />,
};

export function Icon({
  name,
  className = "size-5",
  ...props
}: { name: IconName } & ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
