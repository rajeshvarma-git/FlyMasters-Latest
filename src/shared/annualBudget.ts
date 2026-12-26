// Preserve the entered currency or scale. A full amount without a unit is shown, and says so.
// A small number alone ("25") could mean lakhs or thousands, so it is not shown as a budget.
export function annualBudget(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (text && !/\d/.test(text)) return text;
  if (/\d/.test(text) && /[\p{Sc}]|\b(?:inr|rupees?|rs|usd|eur|gbp|aud|cad|nzd|aed|dollars?|pounds?|euros?)\b|\d\s*(?:lakhs?|lacs?|crores?|[lk]|cr|thousand|million)\b/iu.test(text)) return text;
  return /^[\d,. ]+$/.test(text) && Number(text.replace(/[, ]/g, "")) >= 10000 ? text + " (currency not given)" : "Not provided";
}
