import {reloadOnce} from './shared/leadRecovery';
import {PortalBoundary} from "./shared/errorReporting";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { initNative } from "@shared/lib/native";

// A no-op in a browser. Nothing called the old student-only version, so the native shell started with
// its splash screen up and the Android back button unhandled.
void initNative();

window.addEventListener('vite:preloadError',event=>{
  if(location.pathname.startsWith('/admin/') && reloadOnce(sessionStorage,location.pathname)){
    event.preventDefault();
    location.reload();
  }
});

const container = document.getElementById("root");
if (!container) throw new Error("#root is missing from index.html");
const root = createRoot(container);
const mount = () => root.render(<PortalBoundary><App /></PortalBoundary>);

// LOCAL PREVIEW ONLY: dev server + VITE_PREVIEW=true. The whole branch is removed from
// production builds (import.meta.env.DEV is false). Delete this block and
// src/portals/student/lib/studentPreviewMock.ts to remove the student preview.
const staffPrefix = /^\/(staff|admin|counselor|telecaller|partner|r)(\/|$)/;
if (import.meta.env.DEV && import.meta.env.VITE_PREVIEW === "true" && !staffPrefix.test(window.location.pathname)) {
  import("@student/lib/studentPreviewMock").then((m) => { m.installStudentPreview(); mount(); });
} else if (staffPrefix.test(window.location.pathname)) {
  document.documentElement.dataset.staffPortal = 'true';
  const notice = document.createElement('div');
  notice.id = 'staff-network';
  notice.setAttribute('role', 'status');
  document.body.append(notice);
  let slow = false;
  const update = () => {
    notice.textContent = !navigator.onLine ? 'Offline. Keep this page open and retry when connected.'
      : slow ? 'Slow connection. Please wait before trying again.' : '';
  };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  window.addEventListener('staff-network', event => { slow = (event as CustomEvent).detail; update(); });
  update();
  void import("./shared/lib/authClient").then(m=>m.startStaffTab()).then(mount,mount);
} else {
  mount();
}
