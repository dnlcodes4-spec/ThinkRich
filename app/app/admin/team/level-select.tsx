"use client";

import { useRouter } from "next/navigation";
import { startNavProgress } from "@/components/app-shell/nav-progress";
import { Select } from "@/components/ui/select";

/**
 * The level filter on a phone. As chips, eight levels filled half the screen
 * before the first name; desktop has the room and keeps them.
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
      label="Show"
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
