import { useLocation } from "react-router-dom";
import { ReleaseBadge, ReleaseGate, PlannedLinks } from "@shared/ReleaseUI";
import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";

export interface HubTab {
  key: string;
  label: string;
  /** How many records the view lists. Always a total, so the badge matches the list underneath it. */
  count?: number;
  /** Optional: how many of those need action. Shown separately so it is never mistaken for the total. */
  attention?: number;
  attentionLabel?: string;
  element: ReactNode;
}

/** One page, several views. The active view lives in ?view= so links and the back button work. */
export default function TabbedHub({ tabs, param = "view" }: { tabs: HubTab[]; param?: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const active = tabs.find((tab) => tab.key === searchParams.get(param)) || tabs[0];

  const select = (key: string) => {
    const next = new URLSearchParams(searchParams);
    if (key === tabs[0].key) next.delete(param);
    else next.set(param, key);
    setSearchParams(next, { replace: true });
  };

  return (
    <div>
      <div className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => select(tab.key)}
            className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              active.key === tab.key ? "border-sky-500 text-navy-900" : "border-transparent text-slate-500 hover:text-navy-900"
            }`}
          >
            {tab.label}<ReleaseBadge portal="admin" route={location.pathname+"?"+param+"="+tab.key}/>
            {typeof tab.count === "number" && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600" title={`${tab.count} in total`}>{tab.count}</span>
            )}
            {typeof tab.attention === "number" && tab.attention > 0 && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                {tab.attention} {tab.attentionLabel || "need action"}
              </span>
            )}
          </button>
        ))}
      </div>
      {active.element}
    </div>
  );
}
