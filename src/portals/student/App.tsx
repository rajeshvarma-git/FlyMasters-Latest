import "@fontsource/plus-jakarta-sans/latin-400.css";
import "@fontsource/plus-jakarta-sans/latin-500.css";
import "@fontsource/plus-jakarta-sans/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-700.css";
import "@fontsource/plus-jakarta-sans/latin-800.css";
import {isStoreReview} from "./lib/studentPreviewMock";
const PublicInfo = lazy(() => import("./components/StoreInfo").then(m => ({default:m.PublicInfo})));
import { lazy } from "react";
import React, { useEffect } from 'react';
import { Toaster } from "@student/components/ui/toaster";
import { Toaster as Sonner } from "@student/components/ui/sonner";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Routes, Route, useLocation } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
const VerifiedStudentCaseChat = lazy(() => import("@student/components/dashboard/student/StudentCaseChat").then(module => ({ default: module.VerifiedStudentCaseChat })));
// The shared access boundary still gates every signed-in navigation. Visitors
// should not have to download the OTP composer to read a public service.
import './redesign/student.css';
const WhatsAppVerificationGate = lazy(() => import("@student/components/whatsapp/WhatsAppVerificationGate").then(m => ({default:m.WhatsAppVerificationGate})));
import { AuthProvider, useAuth } from "@student/hooks/useAuth";
import { PWAInstallPrompt } from "@student/components/PWAInstallPrompt";
import { Connectivity } from './redesign/Me';
const MobileHeader = lazy(() => import("@student/components/MobileHeader").then(m => ({default:m.MobileHeader})));
import { MobileAssistiveTouch } from "@student/components/mobile/MobileAssistiveTouch";
import { isPortalRoute } from "@student/hooks/useRouteContext";
const Index = lazy(() => import("./pages/Index"));
const Auth = lazy(() => import("./pages/Auth"));
const Chat = lazy(() => import("./pages/Chat"));
const Universities = lazy(() => import("./pages/Universities"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const NotFound = lazy(() => import("./pages/NotFound"));
const CountryDetail = lazy(() => import("./pages/CountryDetail"));
const Travel = lazy(() => import("./pages/Travel"));
const ServiceDetail = lazy(() => import("./pages/ServiceDetail"));

const queryClient = new QueryClient();

function MobileShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  // ServiceDetail already renders the public header, including its mobile menu.
  const showPublicMobile = !location.pathname.startsWith('/services/') && !isPortalRoute(location.pathname) && location.pathname !== '/auth';

  return (
    <>
      {showPublicMobile && <MobileHeader />}
      <main className={`w-full ${showPublicMobile ? 'pt-14 md:pt-0' : ''}`}>
        {children}
      </main>
    </>
  );
}

function StudentAccess({ children }: { children: React.ReactNode }) {
  const { user, loading, signOut, userRole, roleLoading } = useAuth();
  const { pathname } = useLocation();
  const studentOnly = import.meta.env.MODE === "student-native";
  useEffect(()=>{
    if (studentOnly && user && !roleLoading && userRole && userRole !== "student") void signOut();
  },[studentOnly,user,roleLoading,userRole,signOut]);
  if (studentOnly && user && (roleLoading || userRole !== "student")) return <div role="status">Checking student access…</div>;
  if (loading) return <div role="status">Checking your session…</div>;
  if (isStoreReview() || !user || pathname === "/auth" || ["/privacy","/terms","/delete-account"].includes(pathname)) return <>{children}</>;
  return (
    <WhatsAppVerificationGate key={user.id} portalUserId={user.id} onSignOut={signOut} advisor={<VerifiedStudentCaseChat compact onboarding />}>
      {children}
    </WhatsAppVerificationGate>
  );
}

const App = () => {
  const authScreen = /^\/auth(?:\/|$)/.test(useLocation().pathname);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    if (import.meta.env.DEV) {
      navigator.serviceWorker.getRegistrations().then(async (registrations) => {
        const hadWorker = registrations.length > 0 || Boolean(navigator.serviceWorker.controller);
        await Promise.all(registrations.map((registration) => registration.unregister()));
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
        if (hadWorker && !sessionStorage.getItem("cleared-dev-sw")) {
          sessionStorage.setItem("cleared-dev-sw", "1");
          window.location.reload();
        }
      });
      return;
    }

    // The sign-in flow must never depend on a worker fetch.
    if (authScreen || !window.isSecureContext || window.location.protocol !== 'https:') return;
    const register = () => {
      navigator.serviceWorker.register('/sw.js', {updateViaCache:'none'}).catch((registrationError) => {
        console.log('SW registration failed: ', registrationError);
      });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, [authScreen]);

  return (
    <QueryClientProvider client={queryClient}>
      <HelmetProvider>
        <>
          <AuthProvider>
            <div className="min-h-screen w-full overflow-x-hidden bg-gradient-background">
              <Toaster />
              <Sonner />
              <Connectivity />
              <StudentAccess>
              <MobileShell>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/chat" element={<Chat />} />
                  <Route path="/universities" element={<Universities />} />
                  <Route path="/travel" element={<Travel />} />
                  <Route path="/services/:slug" element={<ServiceDetail />} />
                  <Route path="/destinations/:slug" element={<CountryDetail />} />
                  <Route path="/dashboard/*" element={<Dashboard />} />
                  <Route path="/student/*" element={<Dashboard />} />
                  {["privacy","terms","delete-account"].map(page=><Route key={page} path={"/"+page} element={<PublicInfo page={page}/>}/>)}
                  <Route path="/auth" element={<Auth />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </MobileShell>
              <MobileAssistiveTouch />
              <PWAInstallPrompt />
              </StudentAccess>
            </div>
          </AuthProvider>
        </>
      </HelmetProvider>
    </QueryClientProvider>
  );
};

export default App;
