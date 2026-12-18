import { useEffect } from "react";
import { legacyAdminTarget } from "@shared/releaseStatus";
import { useAuth } from '@student/hooks/useAuth';
import { Navigate } from 'react-router-dom';
import { StudentLayout } from '@student/components/dashboard/student/StudentLayout';

const Dashboard = () => {
  const { user, loading, roleLoading, userRole, isAdmin } = useAuth();
  const isLoading = loading || roleLoading;

  const staff = ["admin","super_admin","branch_head","accountant","telecaller","counselor"].includes(userRole || "");
  useEffect(() => {
    if (!user || isLoading || !staff) return;
    // Portal basenames are chosen on first load, so this must be a full navigation.
    window.location.replace(userRole === "telecaller" ? "/telecaller/queue" :
      userRole === "counselor" ? "/counselor" : legacyAdminTarget(window.location.pathname));
  }, [isLoading, user, userRole, staff]);
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-background flex items-center justify-center">
        <div className="glass-card p-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  // Ensure we have role loaded before deciding layout
  if (!userRole) {
    return (
      <div className="min-h-screen bg-gradient-background flex items-center justify-center">
        <div className="glass-card p-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading your profile...</p>
        </div>
      </div>
    );
  }

  if (staff) return null;
  return <StudentLayout />;
};

export default Dashboard;