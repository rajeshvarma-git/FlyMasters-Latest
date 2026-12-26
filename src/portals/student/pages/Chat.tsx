import { Navigate, useLocation } from 'react-router-dom';
import { Loading } from '../redesign/ui';
import { useAuth } from '@student/hooks/useAuth';
import { CHAT_PATH, getAuthRedirectPath } from '@student/lib/auth-utils';

/** The old chat address. The conversation lives on the Chat page of the student's account. */
export default function Chat() {
  const { user, loading, profileLoading } = useAuth();
  const location = useLocation();
  if (loading || profileLoading) return <div className="fm"><Loading label="Loading your chat"/></div>;
  if (!user) return <Navigate to={getAuthRedirectPath(CHAT_PATH)} state={{ from: location }} replace/>;
  return <Navigate to="/student/messages" replace/>;
}
