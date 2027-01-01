// The words on the home pages that depend on a number. Kept apart from the
// pages so each case (none, one, many, past the goal) can be tested.

/** A first goal, not a limit (CR-0009 §3.4). Paused voters count towards it. */
export const FIRST_GOAL = 10;

/** "4,218": totals are always written in full. */
export function number(n: number): string {
  return n.toLocaleString("en-GB");
}

/** "1 voter", "4,218 voters". */
export function counted(n: number, one: string, many: string): string {
  return `${number(n)} ${n === 1 ? one : many}`;
}

export function joinedLine(n: number): string {
  if (n === 0) return "No one has joined in the last 30 days.";
  return `${number(n)} joined in the last 30 days.`;
}

export function leaderHeadline(count: number, firstName: string): { title: string; sub: string } {
  if (count < FIRST_GOAL) {
    return {
      title: `${count} of ${FIRST_GOAL} voters registered`,
      sub:
        count === 0
          ? "Start with your first voter. You can keep going after ten."
          : `${FIRST_GOAL - count} more to reach your first ten. You can keep going after that.`,
    };
  }
  // The client asked for congratulations that stay (CR-0009 §3.4). Worked out
  // from the count, so it also goes if the leader drops back under ten.
  return {
    title: `${number(count)} voters registered`,
    sub: `Congratulations${firstName ? `, ${firstName}` : ""}. You ${
      count === FIRST_GOAL ? "have reached" : "are past"
    } your first ten, and there is no limit.`,
  };
}

/** "1 needs a login, 1 needs an email". A login needs an email first. */
export function cannotSignInDetail(total: number, noEmail: number): string {
  const logins = total - noEmail;
  const part = (n: number, what: string) => `${number(n)} ${n === 1 ? "needs" : "need"} ${what}`;
  return [logins > 0 ? part(logins, "a login") : "", noEmail > 0 ? part(noEmail, "an email") : ""]
    .filter(Boolean)
    .join(", ");
}
