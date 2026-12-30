"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function NavigationProgress() {
  const pathname = usePathname();

  useEffect(() => {
    // When route changes, smoothly scroll the main scrollable container to top
    const mainContainer = document.querySelector("main");
    if (mainContainer) {
      mainContainer.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [pathname]);

  return null;
}
