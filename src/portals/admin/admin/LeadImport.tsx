import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@admin/lib/api";
import { refreshStore, useAdminStore } from "@admin/lib/store";
import { displayName } from "@admin/lib/utils";
import { LEAD_COLUMNS, guessColumns, leadRows, readSheet } from "@shared/lib/readSheet";

type Result = { row: number; state: "new" | "added" | "known" | "repeat" | "wrong"; problem: string; phone: string };
type Branch = { id: string; name: string; is_active: boolean };
const STEP = 200;
const box = "mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal";

/** Adds many leads from an Excel or CSV file: choose, check, then add. Nothing is saved before the last button. */
export function LeadImport() {
  const store = useAdminStore();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<string[][]>([]);
  const [fileName, setFileName] = useState("");
  const [columns, setColumns] = useState<Record<string, number>>({});
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branch, setBranch] = useState("");
  const [callers, setCallers] = useState<string[]>([]);
  const [source, setSource] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [done, setDone] = useState(0);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || branches.length) return;
    void api<{ branches: Branch[] }>("/branches").then((r) => {
      const active = r.branches.filter((b) => b.is_active);
      setBranches(active);
      if (active.length === 1) setBranch(active[0].id);
    }).catch(() => setProblem("Could not load branches. Close and try again."));
  }, [open, branches.length]);

  const people = useMemo(() => rows.length ? leadRows(rows, columns) : [], [rows, columns]);
  const staff = store.telecallers.filter((row) => row.is_active && row.branch_ids?.includes(branch));
  const fresh = results?.filter((row) => row.state === "new") || [];
  const problems = results?.filter((row) => row.state !== "new" && row.state !== "added") || [];
  const again = () => { setRows([]); setResults(null); setDone(0); setProblem(""); if (file.current) file.current.value = ""; };

  const choose = async (next?: File) => {
    if (!next) return;
    again();
    setBusy("Reading the file…");
    try {
      const sheet = await readSheet(next);
      setRows(sheet);
      setColumns(guessColumns(sheet[0]));
      setFileName(next.name);
    } catch (error) { setProblem(error instanceof Error ? error.message : "This file could not be read."); }
    finally { setBusy(""); if (file.current) file.current.value = ""; }
  };

  /** Sends the rows in groups. `only` names the rows to add; without it nothing is saved. */
  const send = async (only: number[] | null) => {
    const list = only || people.map((_, index) => index);
    const out: Result[] = [], seen: string[] = [];
    let added = 0;
    for (let start = 0; start < list.length; start += STEP) {
      setBusy(`${only ? "Adding" : "Checking"} ${Math.min(start + STEP, list.length)} of ${list.length}…`);
      const part = list.slice(start, start + STEP);
      const reply = await api<{ results: Result[]; added: number }>("/leads/import", { method: "POST", body: {
        rows: part.map((index) => people[index]), dryRun: !only, branchId: branch, telecallerIds: callers, source: source.trim(), seen, start: added,
      } });
      added += reply.added;
      for (const row of reply.results) {
        out.push({ ...row, row: part[row.row] });
        if (row.phone && (row.state === "new" || row.state === "added")) seen.push(row.phone);
      }
      if (only) setDone(added);
    }
    return { out, added };
  };
  const check = async () => {
    setProblem("");
    if (columns.phone < 0 || columns.first_name < 0) return setProblem("Choose which columns hold the name and the phone.");
    if (!branch) return setProblem("Choose the branch.");
    setResults(null); setDone(0);
    try { setResults((await send(null)).out); }
    catch (error) { setProblem(error instanceof Error ? error.message : "The file could not be checked."); }
    finally { setBusy(""); }
    return undefined;
  };
  const add = async () => {
    setProblem("");
    try {
      const { out } = await send(fresh.map((row) => row.row));
      setResults([...out, ...problems].sort((a, b) => a.row - b.row));
    } catch (error) {
      setResults(null);
      setProblem(`${error instanceof Error ? error.message : "The connection stopped."} Press Check again: the people already added are found and are not added twice.`);
    } finally { setBusy(""); void refreshStore(); }
  };

  const problemList = () => {
    const quote = (value: string) => `"${(/^[=+\-@\t]/.test(value) ? "'" : "") + value.replace(/"/g, '""')}"`;
    const lines = [["Line", "Name", "Phone", "Why"], ...problems.map((row) => [String(row.row + 2), `${people[row.row].first_name} ${people[row.row].last_name || ""}`.trim(), people[row.row].phone, row.problem])];
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF" + lines.map((line) => line.map(quote).join(",")).join("\r\n")], { type: "text/csv" }));
    link.download = "leads not added.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };

  if (!open) return <button type="button" className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 font-medium" onClick={() => setOpen(true)}>Add from Excel</button>;
  return (
    <section className="w-full rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="mr-auto">
          <h2 className="text-lg font-bold">Add leads from Excel</h2>
          <p className="text-sm text-slate-600">An .xlsx or .csv file, with column names in the first line. Only the name and the phone are needed.</p>
        </div>
        <button type="button" className="min-h-10 px-2 font-semibold" disabled={!!busy} onClick={() => { again(); setOpen(false); }}>Close</button>
      </div>
      <input ref={file} type="file" accept=".xlsx,.csv" aria-label="Choose the file" className="mt-3 block w-full text-sm file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-sky-700 file:px-4 file:font-semibold file:text-white" disabled={!!busy} onChange={(event) => void choose(event.target.files?.[0])} />

      {rows.length > 0 && !done && (
        <fieldset disabled={!!busy} onChange={() => setResults(null)}>
          <p className="mt-4 font-semibold">{fileName}: {rows.length - 1} people</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {LEAD_COLUMNS.map(([key, label]) => (
              <label key={key} className="text-sm font-semibold">{label}{key === "first_name" || key === "phone" ? "" : ", if any"}
                <select className={box} value={columns[key]} onChange={(event) => setColumns((now) => ({ ...now, [key]: Number(event.target.value) }))}>
                  <option value={-1}>Not in the file</option>
                  {rows[0].map((name, index) => <option key={index} value={index}>{name || `Column ${index + 1}`}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full min-w-[560px] text-left text-sm">
              <caption className="bg-slate-50 px-3 py-2 text-left font-semibold">The first people, as the app reads them</caption>
              <thead><tr>{["Name", "Phone", "Country", "Subject"].map((name) => <th key={name} className="px-3 py-2 font-semibold text-slate-600">{name}</th>)}</tr></thead>
              <tbody>{people.slice(0, 3).map((row, index) => (
                <tr key={index} className="border-t border-slate-200"><td className="px-3 py-2">{row.first_name} {row.last_name}</td><td className="px-3 py-2">{row.phone}</td><td className="px-3 py-2">{row.preferred_countries}</td><td className="px-3 py-2">{row.field_of_interest}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Branch
              <select className={box} value={branch} onChange={(event) => { setBranch(event.target.value); setCallers([]); }}>
                <option value="">Choose the branch</option>{branches.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold">Where did these people come from?
              <input className={box} maxLength={60} value={source} placeholder="For example: Education fair, January" onChange={(event) => setSource(event.target.value)} />
            </label>
          </div>
          {branch && (
            <fieldset className="mt-4">
              <legend className="text-sm font-semibold">Who calls them? With more than one, the leads are shared equally.</legend>
              {staff.length ? <div className="mt-2 flex flex-wrap gap-2">{staff.map((row) => (
                <label key={row.id} className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm">
                  <input type="checkbox" className="h-4 w-4" checked={callers.includes(row.id)} onChange={(event) => setCallers((now) => event.target.checked ? [...now, row.id] : now.filter((id) => id !== row.id))} />
                  {displayName(row.first_name, row.last_name, row.email)}
                </label>
              ))}</div> : <p className="mt-1 text-sm text-slate-600">This branch has no active telecaller.</p>}
              {!callers.length && <p className="mt-2 text-sm text-slate-600">Nobody chosen: the leads wait without a telecaller.</p>}
            </fieldset>
          )}
          {!results && <button type="button" className="mt-4 min-h-11 rounded-lg bg-sky-700 px-5 font-semibold text-white disabled:opacity-50" onClick={() => void check()}>Check the file</button>}
        </fieldset>
      )}

      {results && (
        <div className="mt-4 rounded-lg bg-slate-50 p-4">
          <p className="font-bold">{done ? `${done} leads added.` : `${fresh.length} new people can be added.`}{problems.length > 0 && ` ${problems.length} ${done ? "were" : "will be"} left out.`}</p>
          {problems.length > 0 && <>
            <ul className="mt-2 max-h-56 divide-y divide-slate-200 overflow-auto text-sm">{problems.slice(0, 50).map((row) => (
              <li key={row.row} className="py-2">Line {row.row + 2}, {[people[row.row]?.first_name, people[row.row]?.last_name].filter(Boolean).join(" ") || "no name"}: {row.problem}</li>
            ))}</ul>
            <button type="button" className="mt-2 min-h-10 text-sm font-semibold text-sky-700 underline" onClick={problemList}>Download these {problems.length} as a file</button>
          </>}
          <div className="mt-3 flex flex-wrap gap-2">
            {!done && fresh.length > 0 && <button type="button" disabled={!!busy} className="min-h-11 rounded-lg bg-sky-700 px-5 font-semibold text-white disabled:opacity-50" onClick={() => void add()}>Add {fresh.length} {fresh.length === 1 ? "lead" : "leads"}</button>}
            {done > 0 && !busy && <button type="button" className="min-h-11 rounded-lg border border-slate-300 bg-white px-5 font-semibold" onClick={again}>Add another file</button>}
          </div>
        </div>
      )}
      {busy && <p role="status" className="mt-3 text-sm font-semibold">{busy}</p>}
      {problem && <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">{problem}</p>}
    </section>
  );
}
