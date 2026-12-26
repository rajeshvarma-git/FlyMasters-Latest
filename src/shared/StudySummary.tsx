import { destinationsFor } from "./leadFields.mjs";
import { annualBudget } from "./annualBudget";
type StudyRecord = { id: string; academic_score?: unknown; current_qualification?: unknown; preferences?: unknown };

export function StudySummary({ lead }: { lead: StudyRecord }) {
  const preferences = (lead.preferences ?? {}) as Record<string, unknown>;
  const values = [
    ['Home city',preferences.home_city],
    ['Destination',destinationsFor(lead).join(', ')],
    ['Completion year',preferences.completion_year],
    ['English test',preferences.english_test],
    ['Score', lead.academic_score],
    ['Completed qualification', lead.current_qualification],
    ['Next degree wanted', preferences.target_degree],
    ['Intake', preferences.preferred_intake],
    ['Annual budget', annualBudget(preferences.study_budget)],
  ] as const;
  return (
    <dl className="my-3 grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
      {values.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-slate-500">{label}</dt>
          <dd className="break-words font-medium">{typeof value === 'string' && value.trim() || 'Not provided'}</dd>
        </div>
      ))}
    </dl>
  );
}
