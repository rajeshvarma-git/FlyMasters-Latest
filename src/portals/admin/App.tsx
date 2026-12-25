import { lazy } from "react";
const BranchCoverage = lazy(() => import("@admin/admin/BranchCoverage"));
import { RequireAuth } from "@admin/components/RequireAuth";
const CaseInbox = lazy(() => import("@shared/components/CaseInbox"));
import RedirectToStaffSignIn from "@shared/RedirectToStaffSignIn";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { adminRedirect } from "@admin/admin/adminMenu";
import { AuthProvider, useAuth } from "@admin/context/AuthContext";
const Auth = lazy(() => import("@admin/pages/Auth"));
import NotFound from "@admin/pages/NotFound";
import AdminLayout from "@admin/admin/AdminLayout";
const Dashboard = lazy(() => import("@admin/admin/Dashboard"));
const LeadAlerts = lazy(() => import("@admin/admin/Leadalerts"));
const PipelineHub = lazy(() => import("@admin/admin/PipelineHub"));
const TransferWork = lazy(() => import("@admin/admin/TransferWork"));
const Students = lazy(() => import("@admin/admin/Students"));
const TeamStatus = lazy(() => import("@admin/admin/TeamStatus"));

function DirectoryRedirect() {
  const {pathname,search} = useLocation();
  const target = adminRedirect(pathname.replace(/\/+$/, ""),search);
  return target ? <Navigate to={target} replace /> : <Students />;
}

function ControlsRoute() {
  const {user} = useAuth();
  return user?.role === "super_admin" ? <SuperControls /> : <Navigate to="/" replace />;
}

const LeadDetail = lazy(() => import("@admin/admin/Leaddetail"));
const CounselorDetail = lazy(() => import("@admin/admin/Counselordetail"));
const StudentDetail = lazy(() => import("@admin/admin/Studentdetail"));
const Documents = lazy(() => import("@admin/admin/Documents"));
const Shortlists = lazy(() => import("@admin/admin/Shortlists"));
const WhatsAppChat = lazy(() => import("@admin/admin/WhatsAppChat"));
const UsersPage = lazy(() => import("@admin/admin/Users"));
const Branches = lazy(() => import("@admin/admin/Branches"));
const Partners = lazy(() => import("@admin/admin/Partners"));
const Finance = lazy(() => import("@admin/admin/Finance"));
const HR = lazy(() => import("@admin/admin/HR"));
const Universities = lazy(() => import("@admin/admin/Universities"));
import DocumentSetup from "@shared/components/DocumentSetup";
const ChecklistBuilder = lazy(() => import("@admin/admin/ChecklistBuilder"));
const StatusVocabulary = lazy(() => import("@admin/admin/StatusVocabulary"));
const AlertSettings = lazy(() => import("@admin/admin/AlertSettings"));
const MessageTemplates = lazy(() => import("@admin/admin/MessageTemplates"));
const Automation = lazy(() => import("@admin/admin/Automation"));
const CommsLog = lazy(() => import("@admin/admin/CommsLog"));
const ChatSupervision = lazy(() => import("@admin/admin/ChatSupervision"));
const Escalations = lazy(() => import("@admin/admin/Escalations"));
const ChangeHistory = lazy(() => import("@admin/admin/ChangeHistory"));
const SuperControls = lazy(() => import("@admin/admin/SuperControls"));
const Notifications = lazy(() => import("@admin/admin/Notifications"));
const TelecallerDetail = lazy(() => import("@admin/admin/TelecallerDetail"));
const Help = lazy(() => import("@admin/admin/Help"));
import { HR_ENABLED } from "@shared/lib/features";
const KnowledgeBase = lazy(() => import("@admin/admin/KnowledgeBase"));



export default function App() {
  return (
      <AuthProvider>
        <>
          <Routes>
            {/* one staff door: /staff. Signup keeps its own page. */}
            <Route path="/login" element={<RedirectToStaffSignIn />} />
            <Route path="/signup" element={<Auth />} />
            <Route path="/auth" element={<RedirectToStaffSignIn />} />
            <Route
              path="/"
              element={
                <RequireAuth>
                  <AdminLayout />
                </RequireAuth>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="alerts" element={<LeadAlerts />} />
              <Route path="leads" element={<PipelineHub />} />
              <Route path="leads/:id" element={<LeadDetail />} />
              <Route path="unassigned" element={<DirectoryRedirect />} />
              <Route path="students" element={<DirectoryRedirect />} />
              <Route path="students/:id" element={<StudentDetail />} />
              <Route path="documents" element={<Documents />} />
              <Route path="applications" element={<Navigate to="/leads?view=applications" replace />} />
              <Route path="shortlists" element={<Shortlists />} />
              {/* Retired pages. Old bookmarks land on the page that replaced them. */}
              <Route path="chat" element={<Navigate to="/student-chat" replace />} />
              <Route path="whatsapp" element={<WhatsAppChat />} />
              <Route path="ai-chat" element={<Navigate to="/" replace />} />
              <Route path="users" element={<UsersPage />} />
              <Route path="branch-coverage" element={<BranchCoverage />} />
              <Route path="branches" element={<Branches />} />
              <Route path="partners" element={<Partners />} />
              <Route path="finance" element={<Finance />} />
              <Route path="counselors" element={<DirectoryRedirect />} />
              <Route path="counselors/:id" element={<CounselorDetail />} />
              <Route path="hr" element={<HR />} />
              <Route path="universities" element={<Universities />} />
              <Route path="checklists" element={<Navigate to="/documents-master" replace />} />
              {/* CRM 2.6 — document master, versioned checklists, status words */}
              <Route path="documents-master" element={<DocumentSetup />} />
              <Route path="checklist-builder" element={<ChecklistBuilder />} />
              <Route path="statuses" element={<StatusVocabulary />} />
              <Route path="alert-settings" element={<AlertSettings />} />
              {/* CRM 2.7 — templates, automation, supervision */}
              <Route path="templates" element={<MessageTemplates />} />
              <Route path="knowledge" element={<KnowledgeBase />} />
              <Route path="student-chat" element={<CaseInbox title="Student chats" />} />
              <Route path="automation" element={<Automation />} />
              <Route path="comms-log" element={<CommsLog />} />
              <Route path="supervision" element={<ChatSupervision />} />
              <Route path="escalations" element={<Escalations />} />
              <Route path="change-history" element={<ChangeHistory />} />
              <Route path="deletion-requests" element={<DirectoryRedirect />} />
              <Route path="controls" element={<ControlsRoute />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="team-status" element={<DirectoryRedirect />} />
              <Route path="staff-directory" element={<TeamStatus />} />
              <Route path="transfer-work" element={<TransferWork />} />
              <Route path="telecallers" element={<DirectoryRedirect />} />
              <Route path="telecallers/:id" element={<TelecallerDetail />} />
              <Route path="help" element={<Help />} />
              <Route path="health" element={<Navigate to="/help" replace />} />
            {['visa', 'enrolled', 'whatsapp-updates', 'salary', 'outreach/config', 'outreach/templates'].map(path=><Route key={path} path={path} element={null}/>)}
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </>
      </AuthProvider>
  );
}
