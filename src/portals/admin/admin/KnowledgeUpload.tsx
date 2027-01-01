import { useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { api } from "@admin/lib/api";
import { Button } from "@admin/components/ui/Button";
import { Card } from "@admin/components/ui/Card";
import { Input, Label, Textarea } from "@admin/components/ui/Field";

/**
 * Adds a PDF, Word or text file to the chat answers. The text is shown first, because the chat repeats
 * it to students: a person reads it, corrects it and only then switches it on.
 */
export function KnowledgeUpload({ titles, done }: { titles: string[]; done: () => Promise<void> }) {
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const clear = () => { setFile(""); setTitle(""); setText(""); setError(""); };

  const read = async (chosen: File) => {
    clear(); setSaved(""); setBusy("Reading the file…");
    try {
      const { readTextFile } = await import("@shared/lib/readTextFile");
      const found = await readTextFile(chosen);
      setFile(chosen.name); setText(found);
      setTitle(chosen.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim());
    } catch (err) { setError(err instanceof Error ? err.message : "This file could not be read."); } finally { setBusy(""); }
  };
  const save = async (active: boolean) => {
    const name = title.trim();
    if (!name || !text.trim()) return setError("Write a title and keep some text.");
    const { inParts } = await import("@shared/lib/readTextFile");
    const parts = inParts(text);
    const called = parts.map((_, i) => (parts.length > 1 ? `${name} (part ${i + 1})` : name));
    if (called.some((one) => titles.some((t) => t.toLowerCase() === one.toLowerCase()))) return setError("An entry with this title is already there. Turn the old one off or change this title.");
    setError("");
    let count = 0;
    try {
      for (const content of parts) {
        setBusy(`Saving ${count + 1} of ${parts.length}…`);
        await api("/knowledge", { method: "POST", body: { title: called[count], category: "faq", content, is_active: active, source_file: file } });
        count++;
      }
      clear();
      setSaved(active ? "Saved. The chat uses it now." : "Saved, but off. Turn it on below when it is checked.");
    } catch (err) {
      // What is saved stays. Only the rest is kept here, so pressing again does not double it.
      setText(parts.slice(count).join("\n\n"));
      if (count) setTitle(`${name} continued`);
      setError((err instanceof Error ? err.message : "Not saved.") + (count ? ` ${count} of ${parts.length} parts were saved.` : ""));
    } finally { setBusy(""); await done(); }
  };

  return (
    <Card className="p-5">
      <h2 className="font-semibold text-navy-900">Add from a file</h2>
      <p className="mt-1 text-sm text-slate-600">PDF, Word (.docx) or text, up to 10 MB. You check the text before the chat uses it.</p>
      <input ref={picker} type="file" className="hidden" aria-label="Choose a file" accept=".pdf,.docx,.txt,.md"
        onChange={(event) => { const chosen = event.target.files?.[0]; event.target.value = ""; if (chosen) void read(chosen); }} />
      {!file && <Button type="button" variant="secondary" className="mt-3" disabled={!!busy} onClick={() => picker.current?.click()}><FileUp className="h-4 w-4" /> Choose a file</Button>}
      {file && (
        <div className="mt-4 space-y-3">
          <div><Label htmlFor="upload-title">Title</Label><Input id="upload-title" maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)} /></div>
          <div><Label htmlFor="upload-text">{`Text from ${file}. Correct it here.`}</Label>
            <Textarea id="upload-text" className="min-h-[260px]" value={text} onChange={(event) => setText(event.target.value)} /></div>
          <p className="text-sm text-slate-600">Remove anything private, and any price or rule that is old.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={!!busy} onClick={() => void save(true)}>Checked, use it in the chat</Button>
            <Button type="button" variant="secondary" disabled={!!busy} onClick={() => void save(false)}>Save, but keep it off</Button>
            <Button type="button" variant="ghost" disabled={!!busy} onClick={clear}>Cancel</Button>
          </div>
        </div>
      )}
      {busy && <p role="status" className="mt-2 text-sm text-slate-600">{busy}</p>}
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-rose-700">{error}</p>}
      {saved && <p role="status" className="mt-2 text-sm font-semibold text-emerald-700">{saved}</p>}
    </Card>
  );
}
