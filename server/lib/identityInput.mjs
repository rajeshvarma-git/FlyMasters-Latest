import { normalizeEmail, validEmail } from "../../src/shared/identity.mjs";

// Apply to writes only. Login must continue to work for existing accounts.
export function identityInput(req, res, next) {
  if (!["POST","PATCH","PUT"].includes(req.method) ||
      !/^\/api\/(?:auth\/(?:telecaller-)?signup|users|partners(?:\/[^/]+(?:\/login)?)?|(?:(?:telecaller|counselor)\/)?leads(?:\/[^/]+(?:\/details)?)?)\/?$/i.test(req.path)) return next();
  const body = req.body || {};
  if (body.email != null && body.email !== "") {
    if (!validEmail(body.email)) return res.status(400).json({error:"Enter a valid email address."});
    body.email = normalizeEmail(body.email);
  }
  next();
}
