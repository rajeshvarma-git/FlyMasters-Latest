// Keys are the canonical extensions. Word is opt-in per document.
export const documentFormats = {
  pdf: { mime: 'application/pdf', prefix: '255044462d' },
  jpg: { mime: 'image/jpeg', prefix: 'ffd8ff' },
  png: { mime: 'image/png', prefix: '89504e470d0a1a0a' },
  doc: { mime: 'application/msword', prefix: 'd0cf11e0a1b11ae1', word: true },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', prefix: '504b0304', word: true },
};
export const supportedFormats = Object.keys(documentFormats);
export const defaultFormats = supportedFormats.filter(ext => !documentFormats[ext].word);
export const normalizeFormat = value => String(value).trim().toLowerCase().replace(/^\./, '').replace(/^jpeg$/, 'jpg');
