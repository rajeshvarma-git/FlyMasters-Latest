import { fail as failRequest } from "../lib/operations.mjs";
import { databaseBusy, busyResponse } from "../lib/dbCapacity.mjs";
import { switchCached } from "../lib/switches.mjs";
import {publicVideos} from "../lib/publicVideos.mjs";
import {storeLogin} from "./store";
import {publicPolicy,sendDeletionCode,confirmDeletion,requestErasure} from "../lib/erasure.mjs";
import {normalizeWhatsAppPhone} from "./whatsapp";
import { allowedAttempt, clientIp, creditSuccess } from "../lib/authAttempts.mjs";
import { isPublicMediaPath, allowedPublicMediaType } from "../../src/shared/publicMedia";
import type { IncomingMessage, ServerResponse } from "http";
import {
  getPool,
  deleteStorageFiles,
  ensureSchema,
  mutateAppState,
  pingPostgres,
  readAppState,
  readStorageFile,
  writeAppState,
  writeStorageFile,
} from "./postgres";
import {
  getEmailProvider,
  getResendFromAddress,
  isEmailConfigured,
  verifySmtpConnection,
} from "./emailVerification";
import { sendSignupVerificationCode, verifySignupCode, clearSignupVerification } from "./emailVerification";
import {
  destroySession,
  getSessionByToken,
  readBearerToken,
  signInUser, loginBucket,
  completeMfaSignIn,
  signUpUser,
  updatePasswordForToken,
  requestPasswordReset,
  resetPasswordWithToken, requestMobileReset, whatsappResetEnabled,
} from "./studentAuth";
import { studentPortalAccess, ONBOARDING_REQUIRED, PORTAL_VERIFICATION_REQUIRED } from "../lib/studentChatVerification.mjs";
import { chooseBranchForStudent, listChoosableBranches } from "../lib/studentBranchChoice.mjs";
import { handleWhatsAppRequest, isWhatsAppConfigured, isWhatsAppPath, sendWhatsAppOtpTemplate } from "./whatsapp";
import { checkLoginCode, resendLoginCode } from "../lib/loginMfa.mjs";
import { rowMatches } from "./postgres";
import { branchAdminFolders, canUseFile, checkMutation, routingMutationError, isBranchAdmin, rowsForFilters, viewerFromRequest, visibleRows, visibleStorageListing } from "./dataPolicy";

const API_PATHS = new Set(["/__local_db", "/__db_health", "/__auth", "/__auth/recovery-options", "/__session", "/__storage", "/__public_media", "/__branches", "/__branch_choice"]);
import {documentFormats, normalizeFormat, supportedFormats} from "../../src/shared/documentFormats.mjs";
import {allowsWord, matchesDocumentType} from "../lib/checklistFiles.mjs";
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const MAX_BODY_BYTES = 25 * 1024 * 1024;
async function checkStudentFile(path:string,bytes:Buffer,mime:string,owner:string){
  if(bytes.length>MAX_UPLOAD_BYTES) throw Object.assign(new Error("Maximum file size is 20 MB."),{code:"FILE_LIMIT"});
  const ext = normalizeFormat(path.split(".").pop());
  if (!await matchesDocumentType(ext,bytes,mime.toLowerCase()))
    throw Object.assign(new Error("Choose a file matching its extension: "+supportedFormats.join(", ")),{code:"FILE_TYPE"});
  if (documentFormats[ext].word) {
    // StudentDocuments stores files as userId/documentType_timestamp.ext.
    const type = path.slice(owner.length+1).replace(/_\d{13}\.[^.]+$/, "");
    if (!await allowsWord(getPool(),owner,type,ext,bytes.length))
      throw Object.assign(new Error("Word files are not allowed for this document."),{code:"FILE_TYPE"});
  }
}


export function isApiPath(pathname: string) {
  return API_PATHS.has(pathname) || isWhatsAppPath(pathname);
}

function applyCors(req: IncomingMessage, res: ServerResponse) {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, PUT, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  /**
   * The student API was written as a standalone Node handler that read the
   * request stream itself. Since the merge it runs inside Express, and
   * express.json() drains that stream before this handler ever sees it — so
   * every POST sat here waiting for a "data" event that would never arrive,
   * and the browser gave up after three 15-second attempts with
   * "PostgreSQL request timed out". Nothing was ever wrong with Postgres.
   *
   * When Express has already parsed the body, use it. Raw uploads
   * (/__storage) arrive with a non-JSON content type, are left untouched by
   * express.json(), and still stream through the path below.
   */
  const parsed = (req as IncomingMessage & { body?: unknown }).body;
  if (parsed !== undefined && parsed !== null) {
    if (typeof parsed === "string") return Promise.resolve(parsed);
    if (Buffer.isBuffer(parsed)) return Promise.resolve(parsed.toString("utf8"));
    if (typeof parsed === "object") {
      // express.json() gives {} for an empty body; keep that distinguishable
      // from a body it actually parsed.
      const keys = Object.keys(parsed as Record<string, unknown>);
      if (keys.length > 0) return Promise.resolve(JSON.stringify(parsed));
      if (!req.readable) return Promise.resolve("");
    }
  }

  // The stream was consumed by upstream middleware and there is nothing
  // parsed to fall back on — resolve empty rather than hang forever.
  if (!req.readable) return Promise.resolve("");

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error(`Request body too large (max ${MAX_BODY_BYTES / 1024 / 1024}MB)`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function readRawBody(req: IncomingMessage,limit:number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > limit) {
        if(chunks.length) chunks.length=0;
        reject(Object.assign(new Error("Maximum file size is "+limit/1048576+" MB."),{code:"FILE_LIMIT"}));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  if (status >= 400 && payload && typeof payload === "object") payload = {...payload, requestId:res.getHeader?.("X-Request-Id")};
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(
    JSON.stringify(payload, (_key, value) => {
      if (typeof value === "bigint") return Number(value);
      if (value instanceof Date) return value.toISOString();
      return value;
    })
  );
}

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse) {
  const parsed = new URL(req.url || "/", "http://localhost");
  const url = parsed.pathname;

  applyCors(req, res);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  try {
    if (url === "/__public_media" && req.method === "GET") {
      const path = parsed.searchParams.get("path") || "";
      if (!isPublicMediaPath(path)) { sendJson(res, 404, { error: "Media not found." }); return; }
      const dataUrl = await readStorageFile(path);
      const match = dataUrl?.match(/^data:(image\/(?:png|jpeg|gif|webp|avif)|video\/(?:mp4|webm)|audio\/(?:mpeg|ogg|mp4)|application\/pdf);base64,([a-zA-Z0-9+/=\s]+)$/);
      if (!match) { sendJson(res, 404, { error: "Media not found or unsupported format." }); return; }
      res.statusCode = 200;
      res.setHeader("Content-Type", match[1]);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.end(Buffer.from(match[2], "base64"));
      return;
    }

    if (url === "/__db_health") {
      await ensureSchema();
      const info = await pingPostgres();
      // Anyone can ask "is it up?". The database name, host, mail settings and a live SMTP test are the
      // Super Admin's: they help an attacker and cost a connection each time.
      const viewer = await viewerFromRequest(req).catch(() => null);
      if (!viewer || viewer.role !== "super_admin") {
        sendJson(res, 200, { ok: true });
        return;
      }
      const state = await readAppState({ table: "document_checklists" });
      const emailConfigured = isEmailConfigured();
      const emailProvider = getEmailProvider();
      const smtp = emailConfigured ? await verifySmtpConnection() : { ok: false, error: "Email credentials are missing.", provider: "none" };
      sendJson(res, 200, {
        ok: true,
        ...info,
        emailConfigured,
        emailProvider,
        resendFrom: emailProvider === "resend" ? getResendFromAddress() : undefined,
        smtpOk: smtp.ok,
        smtpError: smtp.ok ? undefined : smtp.error,
        documentChecklists: (state.tables.document_checklists || []).length,
        whatsappConfigured: isWhatsAppConfigured(),
        whatsappProvider: process.env.WHATSAPP_PROVIDER || "meta",
      });
      return;
    }

    // Authentication, OTP and role discovery must work before the portal unlocks.
    let requestViewer: Awaited<ReturnType<typeof viewerFromRequest>> | undefined;
    const bootstrap = req.method === "GET" && parsed.searchParams.get("table") === "user_roles" && url === "/__local_db";
    if (!bootstrap && ["/__local_db", "/__storage", "/__branches", "/__branch_choice",
      "/api/whatsapp/my-thread", "/api/whatsapp/app-message"].includes(url)) {
      const viewer = requestViewer = await viewerFromRequest(req);
      const access = viewer?.role === "student" ? await studentPortalAccess(getPool(), viewer.userId) : null;
      if (access?.required) {
        sendJson(res, 403, access.verified ? ONBOARDING_REQUIRED : PORTAL_VERIFICATION_REQUIRED);
        return;
      }
    }
    if (isWhatsAppPath(url)) {
      await handleWhatsAppRequest(req, res);
      return;
    }

    // Legacy clients may list branches, but only signup may choose one.
    if (url === "/__branches" && req.method === "GET") {
      const viewer = await viewerFromRequest(req);
      if (!viewer) { sendJson(res, 401, { error: "Please sign in." }); return; }
      sendJson(res, 200, { branches: await listChoosableBranches(getPool()) });
      return;
    }
    if (url === "/__branch_choice" && req.method === "POST") {
      const viewer = await viewerFromRequest(req);
      if (!viewer) { sendJson(res, 401, { error: "Please sign in." }); return; }
      const result = await chooseBranchForStudent();
      sendJson(res, result.status, result.body);
      return;
    }

    if (url === "/__auth/recovery-options") {
      if (req.method !== "GET") return sendJson(res, 405, {error:"Method not allowed"});
      if (!await allowedAttempt(getPool(), "recovery-options-ip", clientIp(req), 300))
        return sendJson(res, 429, {error:"Too many requests. Please try again later."});
      res.setHeader("Cache-Control", "public, max-age=60");
      return sendJson(res, 200, {whatsapp:whatsappResetEnabled(), email:isEmailConfigured()});
    }
    if(url==="/__auth" && parsed.searchParams.has("token")){
      sendJson(res,400,{error:"Use the Authorization header."});return;
    }
    if (url === "/__auth" && req.method === "GET") {
      const session = await getSessionByToken(readBearerToken(req));
      sendJson(res, 200, { session });
      return;
    }

    if (url === "/__auth" && req.method === "POST") {
      const body = JSON.parse((await readBody(req)) || "{}");
      let signinBucket="";
      if (["signin","reset_request","reset_confirm","mfa_verify","mfa_resend"].includes(body.action)) {
        const identifier = body.action.startsWith("mfa_") ? body.challengeId :
          body.action==="reset_confirm" ? body.reset_token : body.email;
        const raw = String(identifier || "").trim().toLowerCase();
        const reviewer=body.action==="signin" && process.env.STORE_REVIEW_ENABLED==="1" &&
          raw && raw===process.env.STORE_REVIEW_EMAIL?.trim().toLowerCase();
        if(reviewer && !await allowedAttempt(getPool(),"review-ip",clientIp(req),5)){
          sendJson(res,429,{error:"Too many reviewer attempts. Wait 15 minutes."}); return;
        }
        const identity=body.action==="signin" ? await loginBucket(raw) : raw;
        if(body.action==="signin") signinBucket=identity;
        const recovery=body.action==="reset_request";
        if (!await allowedAttempt(getPool(),body.action+"-ip",clientIp(req),recovery?20:30) ||
            (!reviewer && !await allowedAttempt(getPool(),body.action,identity,recovery?3:8))) {
          sendJson(res,429,{error:"Too many attempts. Try again in 15 minutes."});
          return;
        }
      }
      if(body.action==="erasure_policy"){sendJson(res,200,publicPolicy());return;}
      if(body.action==="erasure_code" || body.action==="erasure_confirm"){
        const phone=normalizeWhatsAppPhone(String(body.phone||""));
        const issue=body.action==="erasure_code";
        if(!phone || !await allowedAttempt(getPool(),body.action+"-ip",clientIp(req),25) ||
           !await allowedAttempt(getPool(),body.action,phone,issue?4:10)){
          sendJson(res,429,{error:"Check the number or retry in 15 minutes."});return;
        }
        if(issue){
          const challenge=await sendDeletionCode(getPool(),phone,sendWhatsAppOtpTemplate);
          sendJson(res,200,{challenge});return;
        }
        const ok=await confirmDeletion(getPool(),String(body.challenge||""),String(body.code||""),phone);
        sendJson(res,ok?202:400,ok?{receipt:publicPolicy().receipt}:{error:"Wrong or expired deletion code."});return;
      }
      if (body.action === "request_erasure") {
        const viewer=await viewerFromRequest(req);
        if (viewer?.role!=="student" || body.confirm!=="DELETE") {
          sendJson(res,403,{error:"Confirm deletion from your student account."}); return;
        }
        if(!await requestErasure(getPool(),viewer.userId)){sendJson(res,403,{error:"Student access required."});return;}
        sendJson(res,202,{requested:true,receipt:publicPolicy().receipt}); return;
      }
      if (body.action === "signin") {
        const review=await storeLogin(getPool(),String(body.email||""),body.password);
        if(review!==null){
          sendJson(res,review?200:401,review?{storeReview:true}:{error:"Invalid email or password"});
          return;
        }
        const result = await signInUser(body.email, body.password, sendWhatsAppOtpTemplate);
        const email = String(body.email || "").trim().toLowerCase();
        const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim() || null;
        const log = (action: string, userId: string | null, detail: Record<string, unknown>) =>
          getPool()
            .query(
              `INSERT INTO audit_log (actor_id, actor_role, action, entity, entity_id, detail, ip) VALUES ($1, 'student', $2, 'auth_users', $1, $3::jsonb, $4)`,
              [userId, action, JSON.stringify(detail), ip],
            )
            .catch(() => null);
        if (!result.error) {
          await creditSuccess(getPool(),"signin-ip",clientIp(req));
          await creditSuccess(getPool(),"signin",signinBucket);

        }
        if (result.error) await log("auth.signin_failed", null, { email, reason: result.error });
        else if (result.mfa) await log("auth.code_sent", null, { email, to: result.mfa.masked });
        else if (result.session) await log("auth.signin", result.session.user.id, { email, withCode: false });
        if (result.mfa) {
          sendJson(res, 200, { mfaRequired: true, challengeId: result.mfa.challengeId, masked: result.mfa.masked });
          return;
        }
        sendJson(res, result.error ? (result.status || 401) : 200, result.error ? { error: result.error } : { session: result.session });
        return;
      }
      if (body.action === "mfa_verify") {
        const checked: any = await checkLoginCode({ pool: getPool(), challengeId: String(body.challengeId || ""), code: body.code });
        if (!checked.ok) { sendJson(res, checked.status || 400, { error: checked.error }); return; }
        const result = await completeMfaSignIn(checked.userId);
        if (result.session) {
          await getPool()
            .query(`INSERT INTO audit_log (actor_id, actor_role, action, entity, entity_id, detail) VALUES ($1, 'student', 'auth.signin', 'auth_users', $1, '{"withCode":true}'::jsonb)`, [checked.userId])
            .catch(() => null);
        }
        sendJson(res, result.error ? (result.status || 400) : 200, result.error ? { error: result.error } : { session: result.session });
        return;
      }
      if (body.action === "mfa_resend") {
        const result: any = await resendLoginCode({ pool: getPool(), challengeId: String(body.challengeId || ""), send: sendWhatsAppOtpTemplate });
        sendJson(res, result.error ? (result.status || 400) : 200, result.error ? { error: result.error } : { ok: true, masked: result.masked });
        return;
      }
      const emailCodeEnabled=switchCached("student_email_code", getPool());
      if(body.action==="signup_email_code"){
        if(!emailCodeEnabled)return sendJson(res,404,{error:"Unavailable"});
        const address=String(body.email||"").trim().toLowerCase();
        if(!await allowedAttempt(getPool(),"signup-email-ip",clientIp(req),20) ||
           !await allowedAttempt(getPool(),"signup-email",address,3))
          return sendJson(res,429,{error:"Try again in 15 minutes."});
        const sent=await sendSignupVerificationCode(address);
        return sendJson(res,sent.status||200,sent);
      }
      if (body.action === "signup") {
        if(emailCodeEnabled && String(body.email||"").trim()){
          const checked=await verifySignupCode(String(body.email),String(body.email_code||""));
          if(!checked.ok)return sendJson(res,checked.status||400,checked);
          await clearSignupVerification(String(body.email));
        }
        const result = await signUpUser({
          branch_id: body.branch_id ?? body.user_metadata?.branch_id ?? body.data?.branch_id, home_city:body.home_city,
          email: body.email,
          password: body.password,
          user_metadata: {...(body.user_metadata || body.data || {}),phone:body.phone ?? body.user_metadata?.phone ?? body.data?.phone},
          referral_code: body.referral_code,
        });
        if (result.error) {
          sendJson(res, result.status || 400, { error: result.error });
          return;
        }
        sendJson(res, 200, { session: result.session });
        return;
      }
      if (body.action === "signout") {
        await destroySession(body.token || readBearerToken(req));
        sendJson(res, 200, { ok: true, session: null });
        return;
      }
      if (["whatsapp_reset_request","whatsapp_reset_confirm"].includes(body.action)) {
        if(!whatsappResetEnabled()) return sendJson(res,404,{error:"Unavailable"});
        const phone=(normalizeWhatsAppPhone(String(body.phone||""))||"").replace(/^\+/,"");
        const issue=body.action==="whatsapp_reset_request";
        if(!/^\d{10,15}$/.test(phone)) return sendJson(res,400,{error:"Check the phone number."});
        if(!await allowedAttempt(getPool(),body.action+"-ip",clientIp(req),20) ||
           !await allowedAttempt(getPool(),body.action,phone,issue?3:5))
          return sendJson(res,429,{error:"Try again in 15 minutes."});
        if(issue) return sendJson(res,200,await requestMobileReset(phone,sendWhatsAppOtpTemplate));
        const result=await resetPasswordWithToken("mobile:"+phone+":"+body.challengeId+":"+body.code,body.password,"+"+phone);
        return sendJson(res,result.status||200,result);
      }
      if (body.action === "reset_request") {
        const result = await requestPasswordReset(body.email, String(req.headers.host || ""));
        sendJson(res, result.error ? (result.status || 400) : 200, result.error ? { error: result.error } : { ok: true });
        return;
      }
      if (body.action === "reset_confirm") {
        const result = await resetPasswordWithToken(body.reset_token, body.password);
        sendJson(res, result.error ? (result.status || 400) : 200, result.error ? { error: result.error } : { ok: true });
        return;
      }
      if (body.action === "password") {
        const result = await updatePasswordForToken(body.token || readBearerToken(req), body.password);
        sendJson(res, result.error ? (result.status || 400) : 200, result.error ? { error: result.error } : { user: result.user });
        return;
      }
      // (A raw "insert auth user" action used to be here, open to anyone.
      // Accounts are created only through signup or Admin -> Users now.)
      sendJson(res, 400, { error: "Unknown auth action" });
      return;
    }

    if (url === "/__session" && req.method === "PUT") {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (url === "/__storage" && req.method === "GET") {
      if (parsed.searchParams.get("action") === "list") {
        const viewer = await viewerFromRequest(req);
        if (!viewer) { sendJson(res, 401, { error: "Sign in required." }); return; }
        const requested = parsed.searchParams.get("prefix") || "";
        const branchAdmin = isBranchAdmin(viewer);
        const prefix = viewer.admin || branchAdmin ? requested : `${viewer.userId}/${requested}`;
        // A branch Admin lists only their students' folders; filter in SQL so the 200-row cap
        // is spent on their files, not on other branches'.
        const folders = branchAdmin ? await branchAdminFolders(viewer) : null;
        const { rows } = folders
          ? await getPool().query(
              "SELECT path, length(data_url) AS encoded_size FROM app_storage WHERE starts_with(path, $1) AND split_part(path, '/', 1) = ANY($2::text[]) ORDER BY path LIMIT 200",
              [prefix, folders],
            )
          : await getPool().query(
              "SELECT path, length(data_url) AS encoded_size FROM app_storage WHERE starts_with(path, $1) ORDER BY path LIMIT 200",
              [prefix],
            );
        const listed = await visibleStorageListing(viewer, rows);
        sendJson(res, 200, { files: listed.map((row) => ({ name: row.path, created_at: null, metadata: { size: Math.floor(Number(row.encoded_size) * 3 / 4) } })) });
        return;
      }

      const filePath = parsed.searchParams.get("path") || "";
      if (!(await canUseFile(await viewerFromRequest(req), filePath, "read"))) {
        sendJson(res, 403, { error: "You don't have access to this file." });
        return;
      }
      const dataUrl = await readStorageFile(filePath);
      if (!dataUrl) {
        sendJson(res, 404, { error: "File not found" });
        return;
      }
      sendJson(res, 200, { dataUrl });
      return;
    }

    if (url === "/__storage" && req.method === "PUT") {
      const contentType = String(req.headers["content-type"] || "");
      const viewer = await viewerFromRequest(req);
      if (contentType.includes("application/json")) {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (!(await canUseFile(viewer, String(body.path || ""), "write"))) {
          sendJson(res, 403, { error: "You can only upload to your own folder." });
          return;
        }
        if (isPublicMediaPath(String(body.path || "")) && !allowedPublicMediaType(String(body.dataUrl || "").match(/^data:([^;]+);base64,/)?.[1] || "")) {
          sendJson(res, 415, { error: "Unsupported public media format. Use PNG, JPEG, WebP, GIF, AVIF, MP4, WebM, audio or PDF." }); return;
        }
        if(viewer?.role==="student"){
          const value=String(body.dataUrl||"");
          const meta=/^data:([^;,]+);base64,/i.exec(value);
          const encoded=meta ? value.slice(meta[0].length) : "";
          if(!meta || encoded.length%4 || /[^A-Za-z0-9+/]/.test(encoded.replace(/={1,2}$/,""))){
            sendJson(res,415,{error:"Choose a valid document file."}); return;
          }
          await checkStudentFile(body.path,Buffer.from(encoded,"base64"),meta[1],viewer.userId);
        }
        await writeStorageFile(body.path, body.dataUrl);
        sendJson(res, 200, { ok: true, path: body.path });
        return;
      }

      const filePath = parsed.searchParams.get("path") || "";
      if (!filePath) {
        sendJson(res, 400, { error: "path query parameter is required" });
        return;
      }
      if (!(await canUseFile(viewer, filePath, "write"))) {
        sendJson(res, 403, { error: "You can only upload to your own folder." });
        return;
      }

      const buffer = await readRawBody(req,viewer?.role==="student"?MAX_UPLOAD_BYTES:MAX_BODY_BYTES);
      const mime = contentType.split(";")[0]?.trim() || "application/octet-stream";
      if(viewer?.role==="student") await checkStudentFile(filePath,buffer,mime,viewer.userId);
      if (isPublicMediaPath(filePath) && !allowedPublicMediaType(mime)) {
        sendJson(res, 415, { error: "Unsupported public media format." }); return;
      }
      const dataUrl = `data:${mime};base64,${buffer.toString("base64")}`;
      await writeStorageFile(filePath, dataUrl);
      sendJson(res, 200, { ok: true, path: filePath });
      return;
    }

    if (url === "/__storage" && req.method === "DELETE") {
      const body = JSON.parse((await readBody(req)) || "{}");
      const viewer = await viewerFromRequest(req);
      const paths = (Array.isArray(body.paths) ? body.paths : []).map(String);
      for (const p of paths) {
        if (!(await canUseFile(viewer, p, "write"))) {
          sendJson(res, 403, { error: "You can only delete your own files." });
          return;
        }
      }
      await deleteStorageFiles(paths);
      sendJson(res, 200, { ok: true });
      return;
    }

    if (url === "/__local_db" && req.method === "GET") {
      await ensureSchema();
      const viewer = requestViewer === undefined ? await viewerFromRequest(req) : requestViewer;
      const table = parsed.searchParams.get("table") || undefined;
      if (!table) {
        // The whole database in one response (every table, every email):
        // admins only. The portal itself never asks for it.
        if (!viewer?.admin) {
          sendJson(res, 403, { error: "Not allowed." });
          return;
        }
        sendJson(res, 200, await readAppState({ includeStorage: false }));
        return;
      }
      if(table==="universities" && parsed.searchParams.has("offset")){
        if(!viewer){sendJson(res,401,{error:"Sign in required."});return;}
        const params=parsed.searchParams;
        const offset=Number(params.get("offset"));
        if(!Number.isSafeInteger(offset)||offset<0){sendJson(res,400,{error:"Invalid offset."});return;}
        const {universityPage}=await import("../lib/catalog/page.mjs");
        sendJson(res,200,await universityPage(getPool(),viewer.userId,params.getAll("country"),params.get("q")||"",offset));
        return;
      }
      const state = await readAppState({ table, includeStorage: false, includeUsers: table !== "documents" });
      const rows = await visibleRows(viewer, table, state.tables[table] || []);
      if (rows === null) {
        sendJson(res, viewer ? 403 : 401, { error: viewer ? "Not allowed." : "Sign in required." });
        return;
      }
      sendJson(res, 200, { rows:publicVideos(table,rows) });
      return;
    }

    if (url === "/__local_db" && req.method === "POST") {
      const mutation = JSON.parse((await readBody(req)) || "{}");
      const viewer = await viewerFromRequest(req);
      const table = String(mutation.table || "");
      if (/^(counselor_salary_records|partner_commissions|commission_notes|student_payments|staff_availability|email_oauth|ai_email_templates)$/i.test(table)) {
        sendJson(res, 403, {error:"Planned for Phase 2."});
        return;
      }
      let matching: any[] = [];
      if (mutation.action === "update" || mutation.action === "delete") {
        matching = await rowsForFilters(table, mutation.filters, rowMatches);
      } else if (mutation.action === "insert" || mutation.action === "upsert") {
        // Inserts overwrite on an existing id, and upserts on their conflict
        // key, so both are checked against the rows they would replace.
        const key = mutation.action === "upsert" ? String(mutation.upsertConflict || "id") : "id";
        const wanted = new Set((mutation.rows || []).map((r: any) => String(r?.[key] ?? "")).filter(Boolean));
        if (wanted.size) {
          matching = (await rowsForFilters(table, undefined, rowMatches)).filter((r) => wanted.has(String(r[key] ?? "")));
        }
      }
      const blocked = async () => {
        await getPool().query("INSERT INTO audit_log(actor_id,actor_role,action,entity,entity_id,detail) VALUES($1,'student','document.approved_change_denied','documents',$2,$3)",
          [viewer?.userId,matching.find(r=>r.status==='approved' && r.user_id===viewer?.userId)?.id || null,JSON.stringify({operation:mutation.action})]);
        sendJson(res,403,{error:"Approved documents cannot be changed or deleted."});
      };
      const denied = await checkMutation(viewer, mutation, matching) || routingMutationError(viewer,mutation,matching);
      if (denied==="Approved documents cannot be changed or deleted.") return await blocked();
      if (denied) {
        sendJson(res, viewer ? 403 : 401, { error: denied });
        return;
      }
      let result;
      try {
        result = await mutateAppState(mutation, viewer?.role === "student" ? viewer.userId : undefined);
      } catch (error: any) {
        if (error?.code === "APPROVED_DOCUMENT") return await blocked();
        if (error?.code === "INVALID_DOCUMENT") return sendJson(res, 400, { error: error.message });
        // The whole mutation was rolled back; nothing was saved.
        if (error?.code === "RECORD_TYPE_CONFLICT" || error?.code === "UNAVAILABLE_UNIVERSITY") {
          sendJson(res, 409, { error: error.message, code: error.code });
          return;
        }
        throw error;
      }
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (url === "/__local_db" && req.method === "PUT") {
      // Replaces the entire database. Only a super admin may, and the
      // portal never does.
      const viewer = await viewerFromRequest(req);
      if (viewer?.role !== "super_admin") {
        sendJson(res, 403, { error: "Not allowed." });
        return;
      }
      await writeAppState(JSON.parse((await readBody(req)) || "{}"));
      sendJson(res, 200, { ok: true });
      return;
    }

    sendJson(res, 405, { error: "Method not allowed" });
  } catch (error: any) {
    if(error?.code==="FILE_LIMIT" || error?.code==="FILE_TYPE"){
      sendJson(res,error.code==="FILE_LIMIT"?413:415,{error:error.message}); return;
    }
    if (databaseBusy(error)) return busyResponse(res);
    failRequest(res, 500, "request", error);
  }
}
