import type { MouseEvent } from "react";
import { isNative } from "@shared/lib/native";

export function universityLink(event: MouseEvent<HTMLAnchorElement>) {
  const { href, protocol } = event.currentTarget;
  if (!["https:", "http:"].includes(protocol)) {
    event.preventDefault();
    return;
  }
  if (!isNative()) return; // the anchor uses target="_blank" on web
  event.preventDefault();
  void import("@capacitor/browser").then(({Browser})=>Browser.open({url:href}))
    .catch(()=>window.alert("Could not open the university website. Please try again."));
}
