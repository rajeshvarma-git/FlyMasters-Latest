// Which chat answers go to the AI with a question. Uploaded files made the list longer than fits in one
// request, so the entries that share words with the question go first. Nothing is dropped while all of it fits.
const LIMIT = 40000;
const STOP = new Set("the and for are you can what how when where which with from this that have has does our your will about".split(" "));
const words = (text) => new Set((String(text).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !STOP.has(w)).map((w) => w.replace(/(ies|es|s)$/, "")));

export function pickArticles(articles, question, limit = LIMIT) {
  const asked = words(question);
  const ranked = articles.map((a, order) => {
    const title = words(a.title), body = words(a.content);
    let score = 0;
    for (const w of asked) score += (title.has(w) ? 3 : 0) + (body.has(w) ? 1 : 0);
    return { a, order, score };
  }).sort((x, y) => y.score - x.score || x.order - y.order);
  let text = "";
  const used = [];
  for (const { a } of ranked) {
    const block = `### ${a.title} [${a.category === "policy" ? "Policy" : "FAQ"}]\n${String(a.content).trim()}\n\n`;
    if (text.length + block.length > limit) continue;
    text += block;
    used.push(a);
  }
  return { text, used };
}
