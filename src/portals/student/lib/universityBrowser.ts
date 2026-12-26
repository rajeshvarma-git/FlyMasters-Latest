import type { MouseEvent } from "react";
import { isNative } from "@shared/lib/native";
import { toast } from "@student/hooks/use-toast";

export function universityLink(event: MouseEvent<HTMLAnchorElement>) {
  const { href, protocol } = event.currentTarget;
  if (!["https:", "http:"].includes(protocol)) {
    event.preventDefault();
    return;
  }
  if (!isNative()) return; // the anchor uses target="_blank" on web
  event.preventDefault();
  void import("@capacitor/browser").then(({Browser})=>Browser.open({url:href}))
    .catch(()=>void toast({ title: "Could not open the university website", description: "Please try again.", variant: "destructive" }));
}
