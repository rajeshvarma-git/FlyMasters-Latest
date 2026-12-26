import type { LocalNotification } from "@counselor/lib/store";
import { Bell, FileText, MessageCircle, Phone, Users } from "lucide-react";

export function notificationIcon(note: LocalNotification) {
  if (note.category === "chat" || note.type === "chat") return MessageCircle;
  if (note.category === "document" || String(note.title || "").toLowerCase().includes("document")) return FileText;
  if (String(note.title || "").toLowerCase().includes("lead")) return Phone;
  if (String(note.title || "").toLowerCase().includes("student")) return Users;
  return Bell;
}

export function notificationUrl(note: LocalNotification, store?: Pick<ReturnType<typeof import("@counselor/lib/store").useLocalStore>, "leads" | "callingHistory">) {
  const id = note.lead_id || note.additional_data?.lead_id;
  if (id && store && !store.leads.some(row => row.id === id) &&
      store.callingHistory?.some(event => event.leadId === id)) {
    return "/leads?history=" + encodeURIComponent(id);
  }
  if (note.title === "New student document") {
    const student = note.additional_data?.student_id;
    if (student) return "/documents?student="+encodeURIComponent(student);
    if (!note.action_url?.includes("/documents")) return "/documents";
  }
  // Server links are written portal-absolute ("/counselor/chat"); this
  // router already runs under /counselor, so drop the prefix or the link
  // lands on /counselor/counselor/… (a blank Not Found page).
  if (note.action_url) return String(note.action_url).replace(/^\/counselor(?=\/|$)/, "") || "/";
  const title = String(note.title || "").toLowerCase();
  if (note.type === "chat" || title.includes("message")) return "/chat";
  if (title.includes("document")) return "/documents";
  if (title.includes("lead")) return "/leads";
  if (title.includes("student")) return "/students";
  return "/notifications";
}

export function notificationTone(note: LocalNotification) {
  if (note.category === "chat" || note.type === "chat") return "border-violet-200 bg-violet-50";
  if (note.category === "document") return "border-emerald-200 bg-emerald-50";
  if (String(note.title || "").toLowerCase().includes("lead")) return "border-orange-200 bg-orange-50";
  return "border-sky-200 bg-sky-50";
}
