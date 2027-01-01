// Reads the first sheet of an Excel file, or a CSV file, in the browser. Nothing leaves the computer until the person presses Add.
import JSZip from "jszip";

const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_ROWS = 5000;

export function parseCsv(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, "");
  const first = body.split(/\r?\n/, 1)[0] || "";
  const mark = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === mark) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const column = (ref: string) => [...ref.replace(/\d/g, "")].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
/** Excel keeps a long phone number as 9.1900000012E+11. */
const plainNumber = (value: string) => /e\+/i.test(value) && Number.isSafeInteger(Number(value)) ? String(Number(value)) : value;

async function readXlsx(file: File): Promise<string[][]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer()).catch(() => { throw new Error("This Excel file could not be opened. It may have a password."); });
  const xml = async (path: string) => {
    const part = zip.file(path);
    return part ? new DOMParser().parseFromString(await part.async("string"), "application/xml") : null;
  };
  const all = (node: Document | Element, name: string) => [...node.getElementsByTagNameNS("*", name)];
  const words = (node: Element) => all(node, "t").filter((t) => (t.parentNode as Element | null)?.localName !== "rPh").map((t) => t.textContent || "").join("");
  const book = await xml("xl/workbook.xml"), links = await xml("xl/_rels/workbook.xml.rels");
  const sheet = book && all(book, "sheet").find((item) => !["hidden", "veryHidden"].includes(item.getAttribute("state") || ""));
  const id = sheet && [...sheet.attributes].find((item) => item.localName === "id" && item.name !== "sheetId")?.value;
  const target = links && all(links, "Relationship").find((item) => item.getAttribute("Id") === id)?.getAttribute("Target");
  const page = target && await xml(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  if (!page) throw new Error("No sheet was found in this file.");
  const shared = await xml("xl/sharedStrings.xml");
  const strings = shared ? all(shared, "si").map(words) : [];
  return all(page, "row").map((line) => {
    const cells: string[] = [];
    for (const cell of all(line, "c")) {
      const at = cell.getAttribute("r") ? column(cell.getAttribute("r") as string) : cells.length;
      const value = all(cell, "v")[0]?.textContent || "", kind = cell.getAttribute("t");
      if (at < 200) cells[at] = kind === "s" ? strings[Number(value)] || "" : kind === "inlineStr" ? words(cell) : kind === "e" ? "" : plainNumber(value);
    }
    return Array.from(cells, (value) => value || "");
  });
}

export async function readSheet(file: File): Promise<string[][]> {
  if (file.size > MAX_BYTES) throw new Error("This file is bigger than 10 MB. Split it and try again.");
  const kind = file.name.toLowerCase().split(".").at(-1);
  if (kind === "xls") throw new Error("This is an old Excel file. Open it in Excel, save it as .xlsx and try again.");
  if (kind !== "xlsx" && kind !== "csv") throw new Error("Choose an Excel file (.xlsx) or a CSV file.");
  const rows = (kind === "csv" ? parseCsv(await file.text()) : await readXlsx(file))
    .map((row) => row.map((cell) => cell.trim())).filter((row) => row.some(Boolean));
  if (rows.length < 2) throw new Error("The file needs one line of column names and at least one person below it.");
  if (rows.length - 1 > MAX_ROWS) throw new Error(`This file has ${rows.length - 1} people. Add up to ${MAX_ROWS} at a time.`);
  return rows;
}

export const LEAD_COLUMNS = [
  ["first_name", "Name", /^(full |student |lead |candidate |first )?name$|^(student|lead|candidate)$/],
  ["last_name", "Last name", /^(last name|surname|family name)$/],
  ["phone", "Phone", /phone|mobile|contact (no|num)|whats ?app|^(contact|number|cell)$/],
  ["email", "Email", /e ?mail/],
  ["preferred_countries", "Country", /country|countries|destination/],
  ["field_of_interest", "Subject", /subject|course|program|field|stream|interested in/],
  ["academic_score", "Marks", /\b(marks?|scores?|percent(age)?|cgpa|gpa|grades?)\b/],
  ["notes", "Note", /note|remark|comment|message/],
] as const;

/** Which column of the file holds what. The person can correct it. */
export function guessColumns(head: string[]): Record<string, number> {
  const names = head.map((name) => name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
  const taken = new Set<number>();
  return Object.fromEntries(LEAD_COLUMNS.map(([key, , test]) => {
    const at = names.findIndex((name, index) => !taken.has(index) && test.test(name));
    if (at >= 0) taken.add(at);
    return [key, at];
  }));
}

/** One "Name" column holds the whole name: the first word is the first name. */
export function leadRows(rows: string[][], columns: Record<string, number>) {
  return rows.slice(1).map((cells) => {
    const row = Object.fromEntries(Object.entries(columns).map(([key, at]) => [key, at >= 0 ? cells[at] || "" : ""])) as Record<string, string>;
    if (!(columns.last_name >= 0) && row.first_name) {
      const [first, ...rest] = row.first_name.split(/\s+/);
      return { ...row, first_name: first, last_name: rest.join(" ") };
    }
    return row;
  });
}
