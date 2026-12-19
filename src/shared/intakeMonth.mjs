const months = "january february march april may june july august september october november december".split(" ");
export function futureIntake(input, now = new Date()) {
  const text = String(input || "").trim().toLowerCase();
  if (text === "not decided") return true;
  const named = /^([a-z]+)\s+(20\d{2})$/.exec(text);
  const iso = /^(20\d{2})-(0[1-9]|1[0-2])$/.exec(text);
  if (!named && !iso) return false;
  const month = named ? months.findIndex(m=>m===named[1] || m.slice(0,3)===named[1] || (m==="september" && named[1]==="sept")) + 1 : Number(iso[2]);
  const year = Number(named ? named[2] : iso[1]);
  // All branches use the same month boundary, independent of the device/server timezone.
  const india = new Date(now.getTime() + 330 * 60000);
  return month>0 && year*12+month > india.getUTCFullYear()*12+india.getUTCMonth()+1;
}
export const intakeError = "Choose a future month and year, or enter Not decided.";
