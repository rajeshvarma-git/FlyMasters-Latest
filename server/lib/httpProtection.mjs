import {appLog} from "./log.mjs";
import helmet from "helmet";
import express from "express";
import cors from "cors";

export function protectHttp(app, origins, limit="20mb", {enforce=process.env.CSP_ENFORCE==="1",log=appLog}={}) {
  app.disable("x-powered-by");
  app.use(helmet({
    contentSecurityPolicy:{reportOnly:!enforce,directives:{
      reportUri:["/api/csp-report"],
      defaultSrc:["'self'"],scriptSrc:["'self'"],scriptSrcAttr:["'none'"],
      connectSrc:["'self'","https://*.ingest.us.sentry.io","https://*.ingest.sentry.io"],
      imgSrc:["'self'","data:","blob:","https:"],mediaSrc:["'self'","blob:","data:"],
      frameSrc:["'self'","blob:","https://www.youtube.com","https://www.youtube-nocookie.com"],frameAncestors:["'none'"],workerSrc:["'self'","blob:"],
      styleSrc:["'self'","'unsafe-inline'","https://fonts.googleapis.com"],
      fontSrc:["'self'","data:","https://fonts.gstatic.com"],
      upgradeInsecureRequests:process.env.NODE_ENV==="production"?[]:null,
    }},
    frameguard:{action:"deny"},
    crossOriginResourcePolicy:{policy:"cross-origin"},
    referrerPolicy:{policy:"strict-origin-when-cross-origin"},
  }));
  app.use(cors({ exposedHeaders:["X-Request-Id"], ...(origins.length ? { origin: origins, credentials: true } : {}) }));
  // Browser reports are unauthenticated. Only log fixed categories, never
  // document paths, samples, referrers, user-controlled hosts or query text.
  const directives=new Set(['script-src','script-src-elem','script-src-attr','style-src','style-src-elem','style-src-attr','img-src','frame-src','connect-src','media-src','font-src','worker-src','object-src','base-uri','form-action','frame-ancestors','default-src','manifest-src']);
  const sources=new Set(['inline','eval','self','www.youtube.com','www.youtube-nocookie.com','fonts.googleapis.com','fonts.gstatic.com','img.youtube.com','images.unsplash.com']);
  let windowStart=0,events=0;
  app.post('/api/csp-report',express.json({type:['application/csp-report','application/reports+json','application/json'],limit:'16kb'}),(req,res)=>{
    if(Date.now()-windowStart>=60000){events=0;windowStart=Date.now();}
    const reports=Array.isArray(req.body)?req.body:[req.body];
    for(const report of reports.slice(0,10)){
      const detail=report?.['csp-report']||report?.body;
      const rule=detail?.['effective-directive']||detail?.effectiveDirective||detail?.['violated-directive'];
      if(!rule)continue;
      const blocked=detail['blocked-uri']||detail.blockedURL;
      let source=sources.has(blocked)?blocked:'other';
      try{
        const u=new URL(blocked);
        source=sources.has(u.hostname)?u.hostname:['blob:','data:'].includes(u.protocol)?u.protocol:
          u.hostname.endsWith('.sentry.io')?'sentry':'external';
      }catch{}
      if(++events<=100)log.warn('csp_violation',enforce?'enforce':'report-only',directives.has(rule)?rule:'other',source);
    }
    res.sendStatus(204);
  },(_err,_req,res,_next)=>res.sendStatus(400));

  // Keep the raw bytes too: the WhatsApp webhook checks Meta's signature over
  // them, and once express.json has read the stream it cannot be read again.
  // Leave room for the base64 envelope. Storage validates decoded bytes.
  app.put('/__storage',express.json({limit:"27mb"}));
  app.use(express.json({ limit, verify: (req, _res, buf) => { req.rawBody = buf; } }));

  app.use((error, _req, res, next) => {
    if (error.type==="entity.too.large") return res.status(413).json({error:"Request too large."});
    next(error);
  });
}
