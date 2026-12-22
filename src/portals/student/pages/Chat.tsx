import { PublicFrame } from '@student/public/PublicFrame';
import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, GraduationCap, LayoutDashboard } from 'lucide-react';
import { StudentCaseChat } from '@student/components/dashboard/student/StudentCaseChat';
import ErrorBoundary from '@student/components/ErrorBoundary';
import { useAuth } from '@student/hooks/useAuth';
import { CHAT_PATH, getAuthRedirectPath } from '@student/lib/auth-utils';

const Chat: React.FC = () => {
  const { user, loading, profileLoading } = useAuth();
  const location = useLocation();


  if (loading || profileLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background via-background to-primary/5 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!user) {
    return <section className="pub-sheet pub-panel space-y-5">
      <p className="pub-kicker">University Advisor AI</p>
      <h1>Fly Masters assistant</h1>
      <p>Hi! Ask me about countries, courses or costs. Sign in to get a personal plan.</p>
      <div className="pub-links">
        <Link className="pub-link" state={{from:location}} to={getAuthRedirectPath(CHAT_PATH)}>Get my free plan</Link>
        <Link className="pub-link alt" to="/universities">Find universities</Link>
      </div>
    </section>
  }

  return (
    <section className="pub-sheet">
      <div className="pub-panel space-y-4">
        <div className="pub-links"><Link to="/">Home</Link><Link to="/student">My Dashboard</Link></div>
        <p>Get personalized university recommendations and expert guidance for your study abroad journey</p>
        <ErrorBoundary>
          <StudentCaseChat />
        </ErrorBoundary>
      </div>
    </section>
  );
};

export default function ChatPage(){
  return <PublicFrame page="Chat"><Chat/></PublicFrame>;
}
