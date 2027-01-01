"use client";

import { useEffect } from "react";

/**
 * Home links to one seat (/app/vote#governor). The browser looks for it while
 * the loading screen is still up, finds nothing and stays at the top, so this
 * goes there once the seats are on the page.
 */
export function ScrollToSeat() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: "instant" });
  }, []);
  return null;
}
