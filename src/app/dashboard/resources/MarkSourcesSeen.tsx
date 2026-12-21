"use client";

import { useEffect } from "react";
import { markSourcesSeen } from "./source-actions";

// On the Sources tab: clears the new-idea bubbles, then tells the menu.
export function MarkSourcesSeen() {
  useEffect(() => {
    markSourcesSeen().then(() => window.dispatchEvent(new Event("ideas-seen")));
  }, []);
  return null;
}
