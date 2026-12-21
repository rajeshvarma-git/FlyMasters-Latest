import helmet from "helmet";
import express from "express";
import cors from "cors";

export function protectHttp(app, origins, limit="20mb") {
  app.disable("x-powered-by");
  app.use(helmet({
    contentSecurityPolicy:{directives:{
      defaultSrc:["'self'"],scriptSrc:["'self'"],scriptSrcAttr:["'none'"],
      connectSrc:["'self'","https://*.ingest.us.sentry.io","https://*.ingest.sentry.io"],
      imgSrc:["'self'","data:","blob:","https:"],mediaSrc:["'self'","blob:","data:"],
      frameSrc:["'self'","blob:"],frameAncestors:["'none'"],workerSrc:["'self'","blob:"],
      styleSrc:["'self'","'unsafe-inline'","https://fonts.googleapis.com"],
      fontSrc:["'self'","data:","https://fonts.gstatic.com"],
      upgradeInsecureRequests:process.env.NODE_ENV==="production"?[]:null,
    }},
    frameguard:{action:"deny"},
    crossOriginResourcePolicy:{policy:"cross-origin"},
    referrerPolicy:{policy:"strict-origin-when-cross-origin"},
  }));
  app.use(cors({ exposedHeaders:["X-Request-Id"], ...(origins.length ? { origin: origins, credentials: true } : {}) }));
  // Keep the raw bytes too: the WhatsApp webhook checks Meta's signature over
  // them, and once express.json has read the stream it cannot be read again.
  app.use(express.json({ limit, verify: (req, _res, buf) => { req.rawBody = buf; } }));

  app.use((error, _req, res, next) => {
    if (error.type==="entity.too.large") return res.status(413).json({error:"Request too large."});
    next(error);
  });
}
