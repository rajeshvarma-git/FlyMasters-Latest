import { format } from "date-fns";
import { Card } from "@admin/components/ui/Card";
import { studentOwns } from "@admin/lib/utils";
import { displayRole } from "@shared/timelineWords";
import type { Lead } from "@admin/lib/types";

export type CaseChatMessage = { id: string; sender_id: string; sender_role?: string; message: string; created_at?: string | null };

/** The person's one conversation, from the first message to today, whoever was looking after them. Read only. */
export function CaseChat({ person, messages }: { person: Lead; messages: CaseChatMessage[] }) {
  if (!messages.length) return <Card className="p-8 text-center text-sm text-slate-500">No messages yet.</Card>;
  return (
    <Card className="flex max-h-[62vh] flex-col overflow-hidden">
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto bg-slate-50 p-4">
        {messages.map((msg) => {
          const at = msg.created_at ? format(new Date(msg.created_at), "PP p") : "";
          if (msg.sender_role === "system") {
            return <p key={msg.id} className="self-center rounded-xl bg-slate-200 px-3 py-1 text-center text-xs text-slate-700">{msg.message}{at && ` · ${at}`}</p>;
          }
          const fromStudent = msg.sender_role ? msg.sender_role === "student" : studentOwns(person, msg.sender_id);
          return (
            <div key={msg.id} className={`max-w-[76%] rounded-2xl px-3.5 py-2.5 text-sm ${fromStudent
              ? "self-start rounded-bl-sm border border-slate-200 bg-white" : "self-end rounded-br-sm bg-navy-900 text-white"}`}>
              <p className={`text-[11px] font-semibold ${fromStudent ? "text-slate-600" : "text-white/80"}`}>
                {fromStudent ? person.first_name || "Student" : msg.sender_role ? displayRole(msg.sender_role) : "Staff"}
              </p>
              <p className="whitespace-pre-wrap break-words">{msg.message}</p>
              {at && <p className={`mt-1 text-[11px] ${fromStudent ? "text-slate-500" : "text-white/70"}`}>{at}</p>}
            </div>
          );
        })}
      </div>
      <p className="border-t border-slate-200 bg-white p-3 text-xs text-slate-500">Read only. To write, use Student Chat.</p>
    </Card>
  );
}
