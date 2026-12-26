// Preserve the entered currency or scale. A legacy number alone has no reliable unit.
export function annualBudget(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (text && !/\d/.test(text)) return text;
  return /\d/.test(text) && /[\p{Sc}]|\b(?:inr|rupees?|rs|usd|eur|gbp|aud|cad|nzd|aed|dollars?|pounds?|euros?)\b|\d\s*(?:lakhs?|lacs?|crores?|[lk]|cr|thousand|million)\b/iu.test(text)
    ? text : "Not provided";
}
