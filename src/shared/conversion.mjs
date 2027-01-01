const meaningful = value => typeof value === "string" && !!value.trim() &&
  !/^(not sure|not decided|unknown|n\/a|need guidance|undecided|-)$/i.test(value.trim());

export function conversionDetails(lead) {
  const missing = [];
  if (!Array.isArray(lead.preferred_countries) || !lead.preferred_countries.some(meaningful)) missing.push("preferred countries");
  if (!meaningful(lead.field_of_interest)) missing.push("field of interest");
  const phone = [lead.phone, lead.whatsapp_number]
    .map(value => String(value ?? "").trim().replace(/[ ()-]/g, ""))
    .find(value => /^\+?\d{7,15}$/.test(value));
  if (!phone) missing.push("phone number");
  // Offer letters go to the email, so a student needs a real one. A WhatsApp lead starts with a stand-in.
  const email = String(lead.email ?? "").trim();
  if (!/^\S+@\S+\.\S+$/.test(email) || /@lead\.flymasters\.local$/i.test(email)) missing.push("email");
  return { phone, missing };
}
