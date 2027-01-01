// Takes the text out of a PDF, Word or text file in the browser, so a person can check it before the chat uses it.
import JSZip from "jszip";
import { pdfText } from "./pdf";

const MAX_BYTES = 10 * 1024 * 1024;
/** One chat entry holds this much. A longer file becomes several entries. */
export const PART = 8000;

const tidy = (text: string) => text.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();

async function wordText(file: File) {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const body = zip.file("word/document.xml");
  if (!body) throw new Error("This is not a Word file the app can read. Save it as .docx and try again.");
  const xml = new DOMParser().parseFromString(await body.async("string"), "application/xml");
  return [...xml.getElementsByTagName("w:p")].map((line) =>
    [...line.getElementsByTagName("*")].map((node) => node.nodeName === "w:t" ? node.textContent : node.nodeName === "w:tab" ? " " : node.nodeName === "w:br" ? "\n" : "").join("")).join("\n");
}

export async function readTextFile(file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error("This file is bigger than 10 MB. Split it and try again.");
  const kind = file.name.toLowerCase().split(".").at(-1);
  let text: string;
  if (kind === "pdf") {
    try { text = await pdfText(new Uint8Array(await file.arrayBuffer())); }
    catch { throw new Error("This PDF could not be opened. It may have a password."); }
  } else if (kind === "docx") text = await wordText(file);
  else if (kind === "txt" || kind === "md") text = await file.text();
  else throw new Error("Choose a PDF, a Word file (.docx) or a text file.");
  text = tidy(text);
  if (text.length < 20) throw new Error("No text was found. If it is a scan, type the text by hand.");
  return text;
}

/** Cuts long text at the end of a paragraph, or of a line, never in the middle of a word. */
export function inParts(text: string, size = PART): string[] {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > size) {
    const room = rest.slice(0, size);
    const cut = [room.lastIndexOf("\n\n"), room.lastIndexOf("\n"), room.lastIndexOf(". ") + 1, room.lastIndexOf(" ")].find((n) => n > size / 2) ?? size;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}
