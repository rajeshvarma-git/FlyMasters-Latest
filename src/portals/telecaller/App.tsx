import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@telecaller/context/AuthContext";
import { ErrorBoundary } from "@telecaller/components/ErrorBoundary";
import { RequireTelecaller } from "@telecaller/components/RequireTelecaller";
import RedirectToStaffSignIn from "@shared/RedirectToStaffSignIn";
const SignUp = lazy(() => import("@telecaller/pages/SignUp"));
import NotFound from "@telecaller/pages/NotFound";
import Layout from "@telecaller/screens/Layout";
const Queue = lazy(() => import("@telecaller/screens/Queue"));
const LeadWorkspace = lazy(() => import("@telecaller/screens/LeadWorkspace"));
const Converted = lazy(() => import("@telecaller/screens/Converted"));
const CaseInbox = lazy(() => import("@shared/components/CaseInbox"));
const WhatsAppChat = lazy(() => import("@telecaller/screens/WhatsAppChat"));
import {
  TelecallerAttendance, TelecallerLeave, TelecallerNotifications, TelecallerProfile, TelecallerSalary,
} from "@telecaller/screens/MyWork";

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <>
          <Routes>
            {/* one staff door: /staff. Signup keeps its own page. */}
            <Route path="/" element={<RedirectToStaffSignIn />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/login" element={<RedirectToStaffSignIn />} />
            <Route
              element={
                <RequireTelecaller>
                  <Layout />
                </RequireTelecaller>
              }
            >
              <Route path="/queue" element={<Queue />} />
              <Route path="/leads/:id" element={<LeadWorkspace />} />
              <Route path="/whatsapp" element={<WhatsAppChat />} />
              <Route path="/chat" element={<CaseInbox title="Student Chat" />} />
              <Route path="/converted" element={<Converted />} />
              <Route path="/notifications" element={<TelecallerNotifications />} />
              <Route path="/profile" element={<TelecallerProfile />} />
              <Route path="/attendance" element={<TelecallerAttendance />} />
              <Route path="/leave" element={<TelecallerLeave />} />
              <Route path="/salary" element={<TelecallerSalary />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </>
      </AuthProvider>
    </ErrorBoundary>
  );
}
