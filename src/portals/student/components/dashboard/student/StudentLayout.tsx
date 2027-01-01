import {ReportProblem} from '../../../redesign/Report';
import {BranchChange} from '../../../redesign/BranchChange';
import { Me } from '../../../redesign/Me';
import { StudyPlan, PassportAndMarks, ContactDetails } from '../../../redesign/profile';
import { SummaryProvider, useSummary } from '../../../redesign/summary';
import { Loading, Screen } from '../../../redesign/ui';
import { DeleteAccount } from '../../StoreInfo';
import { StudentNavigation } from '../../../redesign/StudentNavigation';
import { ScreenState } from "@shared/ScreenState";
import { lazy } from "react";
import { ReleaseGate } from "@shared/ReleaseUI";
import { useEffect, useState } from 'react';
import { useAuth } from '@student/hooks/useAuth';
import { Link, Navigate, Routes, Route, useLocation } from 'react-router-dom';
import { ensureStudentCounselorLink } from '@student/lib/ensureStudentCounselorLink';
import AlertCenter from "../../../../../shared/components/AlertCenter";
import { getMyCaseUnread, studentAlerts } from '@student/lib/caseChatApi';
const StudentContent = lazy(() => import("./StudentContent").then(module => ({ default: module.StudentContent })));
const UniversityShortlists = lazy(() => import("./UniversityShortlists").then(module => ({ default: module.UniversityShortlists })));
const StudentApplications = lazy(() => import("./StudentApplications").then(module => ({ default: module.StudentApplications })));
const StudentUniversities = lazy(() => import("./StudentUniversities").then(module => ({ default: module.StudentUniversities })));
const StudentDocuments = lazy(() => import("./StudentDocuments").then(module => ({ default: module.StudentDocuments })));
const StudentMessages = lazy(() => import("./StudentMessages").then(module => ({ default: module.StudentMessages })));
const StudentNotifications = lazy(() => import("./StudentNotifications").then(module => ({ default: module.StudentNotifications })));

// BUG-45. An address that matches no student screen used to leave the page blank.
function StudentNotFound() {
  return (
    <Screen read title="Page not found" sub="This link does not open a page in your account.">
      <Link className="st-btn" to="/student">Home</Link>
    </Screen>
  );
}

/** Me and the pages it opens. Old links with ?view=me still open Me. */
function ProfilePages() {
  const section = new URLSearchParams(useLocation().search).get('section');
  if (section === 'plan') return <StudyPlan/>;
  if (section === 'marks') return <PassportAndMarks/>;
  if (section === 'contact' || section === 'email') return <ContactDetails/>;
  if (section === 'branch') return <BranchChange/>;
  if (section === 'report') return <ReportProblem/>;
  if (section === 'delete') return <Screen read title="Delete my account" back={{to:'/student/profile',label:'Me'}}><DeleteAccount expanded/></Screen>;
  return <Me/>;
}

export function StudentLayout() {
  const { user, loading, roleLoading, isStudent } = useAuth();
  const isLoading = loading || roleLoading;

  useEffect(() => {
    if (user) void ensureStudentCounselorLink(user);
  }, [user?.id]);

  if (isLoading) return <div className="fm"><Loading label="Loading your account"/></div>;

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (!isStudent) {
    return <Navigate to="/dashboard" replace />;
  }

  return <SummaryProvider><StudentShell/></SummaryProvider>;
}

function StudentShell() {
  const { user } = useAuth();
  const location = useLocation();
  const { inbox } = useSummary();
  const [chatUnread, setChatUnread] = useState(0);
  // Unread count for the Chat tab.
  useEffect(() => {
    if (!user?.id) return;
    const load = () => getMyCaseUnread().then((r) => setChatUnread(r.unread)).catch(() => setChatUnread(0));
    void load();
    const poll = window.setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => window.clearInterval(poll);
  }, [user?.id, location.pathname]);
  // A new page starts at its top, not where the last one was left.
  useEffect(() => { if (!location.hash) window.scrollTo(0, 0); }, [location.pathname, location.search]);

  return (
    <div className={`fm fm-shell${/\/messages\/?$/.test(location.pathname) ? ' fm-chat-shell' : ''}`}>
      <AlertCenter fetchJson={studentAlerts} aboveBottomMenu />
      <StudentNavigation unread={inbox.filter((item) => !item.is_read).length} chats={chatUnread}/>
      <div className="fm-page">
        <ScreenState><Routes>
          {["visa","enrolled","whatsapp-updates"].map(path=><Route key={path} path={path} element={<ReleaseGate portal="student" route={"/"+path}>{null}</ReleaseGate>}/>)}
          <Route index element={<StudentContent />} />
          <Route path="profile" element={<ProfilePages />} />
          <Route path="universities" element={<StudentUniversities />} />
          <Route path="shortlists" element={<UniversityShortlists />} />
          <Route path="documents" element={<StudentDocuments />} />
          {/* Applications are started and run by the counselor; this page is the student's read-only view of them. */}
          <Route path="applications" element={<StudentApplications />} />
          <Route path="messages" element={<StudentMessages defaultTab="ai" />} />
          <Route path="chat" element={<Navigate replace to="/student/messages"/>}/>
          <Route path="telecaller-chat" element={<Navigate replace to="/student/messages"/>}/>
          <Route path="notifications" element={<StudentNotifications />} />
          <Route path="*" element={<StudentNotFound />} />
        </Routes></ScreenState>
      </div>
    </div>
  );
}
