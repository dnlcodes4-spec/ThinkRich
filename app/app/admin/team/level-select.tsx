"use client";

import { useRouter } from "next/navigation";
import { startNavProgress } from "@/components/app-shell/nav-progress";
import { Select } from "@/components/ui/select";

/**
 * Which role is listed, on a phone. As buttons, seven roles filled half the
 * screen before the first name; a computer has the room and keeps them.
 */
export function LevelSelect({
  current,
  levels,
}: {
  current: string;
  levels: { value: string; label: string }[];
}) {
  const router = useRouter();
  return (
    <Select
      // Follow the URL on back/forward, not the last choice made here.
      key={current}
      label="Role"
      defaultValue={current}
      onChange={(e) => {
        startNavProgress();
        router.push(`/app/admin/team?level=${e.target.value}`);
      }}
    >
      {levels.map((l) => (
        <option key={l.value} value={l.value}>
          {l.label}
        </option>
      ))}
    </Select>
  );
}
