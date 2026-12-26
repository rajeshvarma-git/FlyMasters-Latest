import { useEffect, useState } from "react";

type Choices = { linked: boolean; choices: { rank: number; name: string }[] };
type Props = { leadId: string; request: <T>(path: string) => Promise<T>; collapsed?: boolean };

export function RankedChoices(props: Props) {
  // Switching leads must never display a previous student's choices.
  return <ChoicePanel key={props.leadId} {...props} />;
}

function ChoicePanel({ leadId, request, collapsed }: Props) {
  const [open, setOpen] = useState(!collapsed);
  const [data, setData] = useState<Choices | null>(null);
  const [reload, setReload] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setFailed(false);
    setData(null);
    request<Choices>(`/case/lead/${encodeURIComponent(leadId)}/preferences`).then(result => {
      if (active) setData(result);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [leadId, open, request, reload]);

  return (
    <section className="my-3 rounded-lg border border-slate-200 p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 font-semibold">Student’s university preferences</h3>
        <button type="button" className="shrink-0 whitespace-nowrap text-xs font-medium text-sky-700"
          onClick={() => open ? setReload(n => n + 1) : setOpen(true)}>
          {!open ? "Show ranking" : failed ? "Retry" : "Refresh"}
        </button>
      </div>
      {open && <div aria-live="polite" className="mt-1 text-slate-600">
        {failed ? "Unable to load these choices." : !data ? "Loading…" :
          !data.linked ? "No student account linked." :
          !data.choices.length ? "No universities saved yet." :
          <>
            <ol className="list-inside list-decimal">
              {data.choices.map(choice => <li key={choice.rank} value={choice.rank}>{choice.name}</li>)}
            </ol>
            <p className="mt-1 text-xs">Saving a university does not give consent to apply.</p>
          </>}
      </div>}
    </section>
  );
}
