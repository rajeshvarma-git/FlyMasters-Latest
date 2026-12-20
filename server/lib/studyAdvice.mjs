const note = "Your counselor will confirm the details for your course and intake.";
export function generalAdvice(question) {
  const text = question.trim().toLowerCase();
  if (/\b(my (case|status|payment|application status)|guarantee|refund|approved|refused|rejected|fly\s?masters|exact|deadline|eligibility|eligible|scholarship amount)\b/.test(text)) return null;
  let reply;
  if (/\b(costs?|budget|fees?|expenses|breakdown)\b/.test(text))
    reply = "Separate one-time costs (applications, tests, visa, flights and housing deposit) from recurring costs (tuition, rent, food, transport and insurance). For the first year, add annual tuition to twelve months of living costs and the one-time costs. Which city and course should we use?";
  else if (/\bvisas?\b/.test(text))
    reply = "Start with the official student visa checklist for your destination and nationality. Check admission evidence, passport validity, proof of funds and insurance requirements before booking an appointment. Which country are you applying to?";
  else if (/\b(apply|applications?|admissions?|germany)\b/.test(text) && /\b(how|process|steps|start|procedure)\b/.test(text))
    reply = "Shortlist courses, check academic and language requirements and deadlines, then prepare transcripts, language evidence and any required references or statement of purpose. " +
      (/\bgerman(y)?\b/.test(text) ? "For Germany, check each program’s application page to see whether to apply directly or via uni-assist. " : "Apply through the route specified by each university. ") +
      "Track the decision and prepare funding and visa documents.";
  return reply ? {reply:reply+" "+note,sources:[]} : null;
}
export const confirmedAdvice = reply => reply+" "+note;
