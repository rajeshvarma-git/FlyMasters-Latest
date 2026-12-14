// React Router supplies the /admin basename. Never follow another portal's URL.
export function adminNotificationTarget(url?: string) {
  const path = (url || "").trim().replace(/^\/admin(?=\/|$)/, "") || (url === "/admin" ? "/" : "");
  if (!/^\/(?!\/)/.test(path) || path.includes("\\") || /(^|\/)\.\.(\/|$)/.test(path)) return "";
  if (/^\/(admin|student|telecaller|counselor|partner|staff)(?:[/?#]|$)/.test(path)) return "";
  return path;
}
