/**
 * Helps a telecaller decide what to do next for one lead. Plain rules, no guessing by a model:
 * every sign and every suggestion comes from something the person did or from a note of a call.
 */
// Study papers only. A passport, a bank paper or a birth certificate holds private details, so its state is shown and the file stays closed.
const STUDY = /mark ?sheets?|\bmarks\b|transcript|\bdegree\b|provisional|consolidated|\bielts\b|\btoefl\b|\bpte\b|duolingo|\bdet\b|\bgre\b|\bgmat\b|\bsat\b|english test|resume|\bcv\b|statement of purpose|\bsop\b|recommendation|\blor\b/i;
const PRIVATE = /passport|aadha?ar|\bpan\b|identity|\bid\b|birth|bank|financ|income|salary|tax|\bitr\b|affidavit|caste|police|medical|visa|photo/i;
export const mayOpen = (name) => STUDY.test(String(name || "")) && !PRIVATE.test(String(name || ""));

const real = (value) => { const text = String(value ?? "").trim(); return text && !/^(not (sure|decided|provided|taken)|need guidance|results pending|unknown|-)$/i.test(text) ? text : ""; };
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);

/** What speaks for joining, what holds the person back, and the interest these signs point to. */
export function leadSigns(lead, profile, missing = []) {
  const plan = lead.preferences || {}, docs = profile.documents || [];
  const sent = docs.filter((doc) => doc.state !== "missing"), good = [], back = [];
  if (sent.length) good.push(`Uploaded ${count(sent.length, "document", "documents")}`);
  if (profile.choices?.length) good.push(`Saved ${count(profile.choices.length, "university", "universities")}`);
  if (profile.replies) good.push("Writes back");
  if (profile.connected) good.push("Talked to you");
  if (real(plan.preferred_intake)) good.push(`Wants to start: ${real(plan.preferred_intake)}`);
  if (real(plan.study_budget)) good.push("Told us the budget");
  for (const doc of docs.filter((row) => row.state === "problem")) back.push(`${doc.name}: ${doc.note ? lower(doc.note) : "needs a new file"}`);
  if (Number(lead.no_answer_count || 0) > 2) back.push("Does not pick up");
  const note = profile.notes || String(lead.last_note || "");
  if (/\b(father|mother|parents?|family|husband|wife)\b/i.test(note)) back.push("The family decides too");
  if (/\b(costly|expensive|budget|loan|fees?)\b/i.test(note)) back.push("Money is a question");
  for (const name of missing) back.push(`Missing: ${name}`);
  const strong = good.filter((text) => !/^(Wants|Told)/.test(text)).length;
  return { good, back, interest: strong >= 3 || (strong === 2 && good.length >= 4) ? "hot" : strong >= 1 || good.length >= 2 ? "warm" : "cold" };
}

/** One next step. `message` is a draft the telecaller reads, changes and sends. Nothing is sent by itself. */
export function nextAdvice(lead, profile, missing = []) {
  const name = String(lead.first_name || "").trim() || "this person", hi = `Hello${lead.first_name ? ` ${name}` : ""}, `;
  const problem = (profile.documents || []).find((doc) => doc.state === "problem");
  const note = profile.notes || String(lead.last_note || "");
  if (lead.unread > 0) return { title: "Answer the message first", why: `A quick answer keeps ${name} with us.`, open: "messages" };
  if (problem) return { title: `Help ${name} with the ${problem.name}`, why: problem.note || "It needs a new file.", button: "Write a help message",
    message: `${hi}thank you for your ${problem.name}. ${problem.note ? `${problem.note.replace(/[.\s]*$/, "")}. ` : "We need a clearer copy. "}Please put it on a table near a window, take the photo from above, and upload it again. Tell me here if you need help.` };
  if (!lead.last_contact_date) return { title: "Call now", why: `Ask one thing first: what does ${name} want to study, and where?` };
  if (Number(lead.no_answer_count || 0) > 2) return { title: "Write in place of the next call", why: `No answer ${lead.no_answer_count} times.`, button: "Write a message",
    message: `${hi}we tried to call you about your study plans. What time is good for a 5 minute call? You can also ask your questions here.` };
  if (/\b(father|mother|parents?|family|husband|wife)\b/i.test(note)) return { title: "Speak to the family on this call", why: "Talk about cost, safety and work after study.", button: "Ask for a family call",
    message: `${hi}would your family like to join our next call? We can explain the costs and answer their questions.` };
  if (missing.length) return { title: `Ask for one thing: ${missing[0]}`, why: "One question on this call is enough. The rest can wait." };
  if (!profile.choices?.length) return { title: "Talk about real universities", why: "People decide faster when they see names.", button: "Write a message",
    message: `${hi}shall we look at universities for you on our next call? You can also open Universities in the app and save the ones you like.` };
  return { title: `${name} is ready for a counselor`, why: "Everything needed is here. Convert to a student." };
}
