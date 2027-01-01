import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { degrees } from "@shared/AcademicDetails";
import { annualBudget } from "@shared/annualBudget";
import { leadError } from "@shared/leadFields.mjs";
import { api } from "@telecaller/lib/api";
import { refreshStore } from "@telecaller/lib/store";
import { toast } from "@telecaller/lib/toast";
import { cn } from "@telecaller/lib/utils";
import { Button } from "@telecaller/components/ui/Button";
import { Card } from "@telecaller/components/ui/Card";
import type { Lead } from "@telecaller/lib/types";

type Field = { key: string; label: string; hint?: string; fixed?: string; options?: string[]; type?: string };
export const SECTIONS: { id: string; title: string; fields: Field[] }[] = [
  { id: "contact", title: "Contact", fields: [{ key: "first_name", label: "First name" }, { key: "last_name", label: "Last name" }, { key: "phone", label: "Phone", type: "tel" }, { key: "email", label: "Email", type: "email" }, { key: "home_city", label: "Home city" }] },
  { id: "wishes", title: "What they want", fields: [{ key: "preferred_countries", label: "Countries", hint: "UK, Canada" }, { key: "field_of_interest", label: "Subject", hint: "Nursing" }, { key: "target_degree", label: "Degree wanted", options: degrees }, { key: "preferred_intake", label: "Start", hint: "Sept 2027" }, { key: "study_budget", label: "Yearly budget", hint: "25 lakh" }] },
  { id: "studies", title: "Studies until now", fields: [{ key: "highest_qualification", label: "Qualification", hint: "12th, Bachelors" }, { key: "completion_year", label: "Year finished", hint: "2026" }, { key: "academic_score", label: "Marks", hint: "78% or 7.8 CGPA" }, { key: "english_test", label: "English test", hint: "IELTS 7, or Not taken" }] },
];
const STAND_IN = /@lead\.flymasters\.local$/i;

/** The saved answers as plain text. Older records keep some of them in other places. */
export function leadValues(lead: Lead): Record<string, string> {
  const plan = (lead.preferences || {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "");
  return {
    first_name: text(lead.first_name), last_name: text(lead.last_name), phone: text(lead.phone) || text(lead.whatsapp_number), email: STAND_IN.test(lead.email || "") ? "" : text(lead.email),
    home_city: text(plan.home_city) || text(lead.home_city), preferred_countries: (lead.preferred_countries || []).join(", "), field_of_interest: text(lead.field_of_interest),
    target_degree: text(plan.target_degree), preferred_intake: text(plan.preferred_intake), study_budget: text(plan.study_budget),
    highest_qualification: text(lead.current_qualification) || text(plan.highest_qualification), completion_year: text(plan.completion_year), academic_score: text(lead.academic_score), english_test: text(plan.english_test),
  };
}

/** Three boxes with Edit in the corner. `edit` names the open box, `focus` the field to start in. */
export function LeadDetails({ lead, missing, ownEmail, edit, setEdit, focus }: {
  lead: Lead; missing: string[]; ownEmail: boolean; edit: string; setEdit: (id: string, field?: string) => void; focus: string;
}) {
  const values = leadValues(lead);
  return <>{SECTIONS.map((section) => (
    <Card key={section.id} className="px-4 pb-5 pt-2 sm:px-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-[17px] font-bold">{section.title}</h2>
        {edit !== section.id && <button type="button" aria-label={`Edit: ${section.title}`} className="min-h-10 px-1 text-[15px] font-semibold text-sky-700 hover:underline" onClick={() => setEdit(section.id)}>Edit</button>}
      </div>
      {edit === section.id ? <SectionForm lead={lead} section={section} values={values} ownEmail={ownEmail} focus={focus} close={() => setEdit("")} /> : (
        <dl className="mt-1 grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-[15px]">
          {section.fields.map(({ key, label }) => {
            const needed = missing.includes(key);
            const shown = key === "study_budget" && values[key] ? annualBudget(values[key]).replace("Not provided", `${values[key]} (unclear)`) : values[key];
            return <Row key={key} label={label}>{shown || <button type="button" className={cn("font-semibold hover:underline", needed ? "text-amber-800" : "text-sky-700")} onClick={() => setEdit(section.id, key)}>{needed ? "Needed, add it" : "Add"}</button>}</Row>;
          })}
        </dl>
      )}
    </Card>
  ))}</>;
}
export const Row = ({ label, children }: { label: string; children: ReactNode }) => <><dt className="text-slate-600">{label}</dt><dd className="min-w-0 break-words font-medium">{children}</dd></>;

function SectionForm({ lead, section, values, ownEmail, focus, close }: { lead: Lead; section: (typeof SECTIONS)[number]; values: Record<string, string>; ownEmail: boolean; focus: string; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const field = form.current?.elements.namedItem(focus || section.fields[0].key) as HTMLElement | null;
    field?.focus();
    field?.scrollIntoView({ block: "center" });
  }, []);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    // Only what was changed is sent, so an old answer in another field can never stop this save.
    const body: Record<string, unknown> = {};
    for (const { key } of section.fields) if (data.has(key) && String(data.get(key)).trim() !== values[key]) body[key] = String(data.get(key)).trim();
    if (!Object.keys(body).length) return close();
    body.preferred_countries = String(body.preferred_countries ?? values.preferred_countries).split(",").map((name) => name.trim()).filter(Boolean);
    const wrong = leadError(body);
    if (wrong) return setProblem(wrong);
    setBusy(true); setProblem("");
    try { await api(`/telecaller/leads/${lead.id}/details`, { method: "PATCH", body }); await refreshStore(); toast("Saved."); close(); }
    catch (error) { setProblem(error instanceof Error ? error.message : "The details could not be saved."); setBusy(false); }
    return undefined;
  };
  return (
    <form ref={form} onSubmit={(event) => void save(event)} className="mt-1 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
      {section.fields.map(({ key, label, hint, options, type }) => {
        const locked = key === "email" && ownEmail;
        return (
          <label key={key} className="grid min-w-0 content-start gap-1 text-[13px] font-semibold">{label}
            {options ? <select name={key} defaultValue={values[key]} className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-[15px] font-normal sm:min-h-10">
              <option value="">Not chosen</option>{values[key] && !options.includes(values[key]) && <option>{values[key]}</option>}{options.map((value) => <option key={value}>{value}</option>)}
            </select> : <input name={key} type={type || "text"} maxLength={200} defaultValue={values[key]} placeholder={hint && `Like ${hint}`} disabled={locked}
              className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-[15px] font-normal disabled:bg-slate-100 sm:min-h-10" />}
            {locked && <span className="font-normal text-slate-600">It is their sign-in. Only they can change it.</span>}
          </label>
        );
      })}
      {problem && <p role="alert" className="text-[15px] font-semibold text-rose-700 sm:col-span-2">{problem}</p>}
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button><Button type="button" variant="secondary" disabled={busy} onClick={close}>Cancel</Button></div>
    </form>
  );
}
