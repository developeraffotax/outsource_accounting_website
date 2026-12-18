"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// How the visitor arrived, captured once per page load and sent with every
// page view so later pages are credited to the same source.
let landing = null;
// Stops the same path being sent twice in a row (React runs effects twice in
// development).
let lastSentPath = null;

/**
 * First-party page-view counter. It sets no cookies and stores nothing in the
 * browser; the server turns each beacon into an anonymous daily visitor id.
 */
export default function PageViewTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname === lastSentPath) return;
    lastSentPath = pathname;

    // Automated browsers (tests, scrapers) are not visitors.
    if (navigator.webdriver) return;

    if (!landing) {
      landing = {
        referrer: document.referrer || "",
        query: window.location.search || "",
      };
    }

    fetch("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: pathname, ...landing }),
      keepalive: true,
    }).catch(() => {
      // Offline or blocked: analytics is best-effort.
    });
  }, [pathname]);

  return null;
}
