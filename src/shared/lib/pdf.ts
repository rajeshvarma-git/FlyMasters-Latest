// PDF reading for staff screens: drawing pages and taking the text out. Loaded only when a PDF is opened.
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import worker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = worker;
const bytesOf = (dataUrl: string) => Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0));
// No scripts from a file may run, and none are needed to read it.
const load = (data: Uint8Array): Promise<PDFDocumentProxy> => getDocument({ data, isEvalSupported: false }).promise;
const MAX_PIXELS = 16_000_000;

export type PdfFile = {
  pages: number;
  draw: (number: number, canvas: HTMLCanvasElement, width: number, turn: number, onRatio: (ratio: number) => void) => () => void;
  destroy: () => Promise<void>;
};

export async function openPdf(dataUrl: string): Promise<PdfFile> {
  const file = await load(bytesOf(dataUrl));
  return {
    pages: file.numPages,
    destroy: () => file.destroy(),
    draw(number, canvas, width, turn, onRatio) {
      let stopped = false;
      let task: { cancel: () => void; promise: Promise<void> } | undefined;
      void file.getPage(number).then((page) => {
        if (stopped) return;
        const rotation = (page.rotate + turn) % 360;
        const plain = page.getViewport({ scale: 1, rotation });
        onRatio(plain.height / plain.width);
        let scale = (width / plain.width) * Math.min(window.devicePixelRatio || 1, 2);
        scale *= Math.min(1, Math.sqrt(MAX_PIXELS / (plain.width * plain.height * scale * scale)));
        const view = page.getViewport({ scale, rotation });
        // Drawn aside first, so the page on show does not flash white.
        const sheet = document.createElement("canvas");
        sheet.width = Math.floor(view.width);
        sheet.height = Math.floor(view.height);
        task = page.render({ canvasContext: sheet.getContext("2d")!, viewport: view });
        return task.promise.then(() => {
          if (stopped) return;
          canvas.width = sheet.width;
          canvas.height = sheet.height;
          canvas.getContext("2d")!.drawImage(sheet, 0, 0);
        });
      }).catch(() => undefined);
      return () => { stopped = true; task?.cancel(); };
    },
  };
}

/** The words in a PDF, page after page. A scanned page has none. */
export async function pdfText(data: Uint8Array): Promise<string> {
  const file = await load(data);
  try {
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(file.numPages, 200); n++) {
      const { items } = await (await file.getPage(n)).getTextContent();
      pages.push(items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join(""));
    }
    return pages.join("\n\n");
  } finally { await file.destroy(); }
}
