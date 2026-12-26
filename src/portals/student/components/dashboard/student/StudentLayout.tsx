import {BranchChange} from '../../../redesign/BranchChange';
import { Me, EmailDetails } from '../../../redesign/Me';
import { DeleteAccount } from '../../StoreInfo';
import { StudentNavigation } from '../../../redesign/StudentNavigation';
import { ScreenState, ScreenLoading, LoadFailure } from "@shared/ScreenState";
import { lazy } from "react";
import { ReleaseBadge, ReleaseGate } from "@shared/ReleaseUI";
import { useEffect, useState } from 'react';
import { useAuth } from '@student/hooks/useAuth';
import { Link, Navigate, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { User } from 'lucide-react';
import { ensureStudentCounselorLink } from '@student/lib/ensureStudentCounselorLink';
import { loadStudentInbox } from '@student/lib/studentInbox';
import AlertCenter from "../../../../../shared/components/AlertCenter";
import { getMyCaseUnread, studentAlerts } from '@student/lib/caseChatApi';
const StudentContent = lazy(() => import("./StudentContent").then(module => ({ default: module.StudentContent })));
const StudentProfileForm = lazy(() => import("./StudentProfileForm").then(module => ({ default: module.StudentProfileForm })));
const UniversityShortlists = lazy(() => import("./UniversityShortlists").then(module => ({ default: module.UniversityShortlists })));
const StudentApplications = lazy(() => import("./StudentApplications").then(module => ({ default: module.StudentApplications })));
const StudentUniversities = lazy(() => import("./StudentUniversities").then(module => ({ default: module.StudentUniversities })));
const StudentDocuments = lazy(() => import("./StudentDocuments").then(module => ({ default: module.StudentDocuments })));
const StudentMessages = lazy(() => import("./StudentMessages").then(module => ({ default: module.StudentMessages })));
const StudentNotifications = lazy(() => import("./StudentNotifications").then(module => ({ default: module.StudentNotifications })));

// BUG-45. An address that matches no student screen used to leave the page blank.
function StudentNotFound() {
  return (
    <section className="mobile-page-content" aria-labelledby="student-not-found">
      <h1 id="student-not-found" className="text-2xl font-bold mb-2">Page not found</h1>
      <p className="text-muted-foreground mb-5">This link does not open a page in your account.</p>
      <Link className="fm-action" to="/student">Home</Link>
    </section>
  );
}

export function StudentLayout() {
  const { user, loading, roleLoading, isStudent } = useAuth();
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const [chatUnread, setChatUnread] = useState(0);
  const isLoading = loading || roleLoading;

  useEffect(() => {
    if (user) void ensureStudentCounselorLink(user);
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const load = async () => {
      try {
        const items = await loadStudentInbox(user.id);
        setUnreadCount(items.filter((item) => !item.is_read).length);
      } catch {
        setUnreadCount(0);
      }
    };
    void load();
    const poll = window.setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => window.clearInterval(poll);
  }, [user?.id]);

  // Unread count for the Messages icon and the floating chat button.
  useEffect(() => {
    if (!user?.id) return;
    const load = () =>
      getMyCaseUnread()
        .then((r) => setChatUnread(r.unread))
        .catch(() => setChatUnread(0));
    void load();
    const poll = window.setInterval(() => {
      if (document.hidden) return;
      if (document.visibilityState === 'visible') void load();
    }, 30000);
    return () => window.clearInterval(poll);
  }, [user?.id, location.pathname]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-background flex items-center justify-center">
        <div className="glass-card p-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (!isStudent) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className={`fm fm-shell${/\/messages\/?$/.test(location.pathname) ? ' fm-chat-shell' : ''}`}>
      <AlertCenter fetchJson={studentAlerts} aboveBottomMenu />
      <StudentNavigation unread={unreadCount} chats={chatUnread}/>
      <main>

        <ScreenState><Routes>
          {["visa","enrolled","whatsapp-updates"].map(path=><Route key={path} path={path} element={<ReleaseGate portal="student" route={"/"+path}>{null}</ReleaseGate>}/>)}
          <Route index element={<StudentContent />} />
          <Route path="profile" element={
            location.search==='?section=email'?<EmailDetails email={user.email}/>:
            location.search==='?section=branch'?<BranchChange/>:
            location.search==='?view=me'?<Me/>:
            location.search==='?section=delete'?<section className="mobile-page-content"><h1 className="text-2xl mb-4">Account deletion</h1><DeleteAccount expanded/></section>:
            <div className="mobile-page-content">
              <div className="mb-6">
                <h1 className="text-3xl font-bold flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-primary flex items-center justify-center">
                    <User className="w-5 h-5 text-white" />
                  </div>
                  Edit profile
                </h1>
                <p className="text-muted-foreground mt-2">
                  Keep your contact details, studies and plans up to date.
                </p>
              </div>
              <StudentProfileForm />
            </div>
          } />
          <Route path="universities" element={
            <div className="mobile-page-content">
              <StudentUniversities />
            </div>
          } />
          <Route path="shortlists" element={
            <div className="mobile-page-content">
              <UniversityShortlists />
            </div>
          } />
          <Route path="documents" element={
            <div className="mobile-page-content">
              <StudentDocuments />
            </div>
          } />
          {/* Applications are started and run by the counselor; this page is the student's read-only view of them. */}
          <Route path="applications" element={
            <div className="mobile-page-content">
              <StudentApplications />
            </div>
          } />
          <Route path="messages" element={
            <StudentMessages defaultTab="ai" />
          } />
          <Route path="chat" element={<Navigate replace to="/student/messages"/>}/>
          <Route path="telecaller-chat" element={<Navigate replace to="/student/messages"/>}/>
          <Route path="notifications" element={
            <div className="mobile-page-content">
              <StudentNotifications />
            </div>
          } />
          <Route path="*" element={<StudentNotFound />} />
        </Routes></ScreenState>
      </main>
    </div>
  );
}
