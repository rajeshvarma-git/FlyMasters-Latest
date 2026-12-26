import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { LoadFailure } from '@shared/ScreenState';
import { useAutoRefresh } from '@shared/hooks/useAutoRefresh';
import { useAuth } from '@student/hooks/useAuth';
import { loadStudentInbox, markInboxRead, type StudentInboxItem } from '@student/lib/studentInbox';
import { useSummary } from '../../../redesign/summary';
import { Empty, Loading, Screen, when } from '../../../redesign/ui';

/** Updates: what changed, newest first. Opening one marks it read and goes to the page it is about. */
export function StudentNotifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<StudentInboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();
  const { reload } = useSummary();

  useEffect(() => {
    if (!user) return;
    fetchNotifications();
    const poll = window.setInterval(() => {
      if (document.hidden) return;
      void fetchNotifications(true);
    }, 30000);
    return () => window.clearInterval(poll);
  }, [user?.id]);

  useAutoRefresh(() => fetchNotifications());

  const fetchNotifications = async (silent = false) => {
    if (!user) return;
    
    try {
      if (!silent) setLoading(true);
      const items = await loadStudentInbox(user.id);
      setNotifications(items);
      setFailed(false);
    } catch (error) {
      console.error('Error fetching notifications:', error);
      if (!silent) setFailed(true);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const open = (item: StudentInboxItem) => {
    if (!item.is_read) {
      setNotifications(prev => prev.map(other => other.id === item.id ? { ...other, is_read: true } : other));
      markInboxRead([item.id]).then(reload).catch(() => {});
    }
    if (item.action_url?.startsWith('/')) navigate(item.action_url);
  };

  const markAllAsRead = async () => {
    const unreadIds = notifications.filter(n => !n.is_read).map(n => n.id);
    if (unreadIds.length === 0) return;

    try {
      await markInboxRead(unreadIds);
      setNotifications(prev => 
        prev.map(notif => ({ ...notif, is_read: true }))
      );
      reload();
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      toast.error('Not saved. Please try again.');
    }
  };

  if (loading) return <Loading label="Loading your updates"/>;
  const unread = notifications.some(item => !item.is_read);
  return <Screen read title="Updates" back={{to:'/student',label:'Home'}} side={unread && <button type="button" className="st-link" onClick={() => void markAllAsRead()}>Mark all read</button>}>
    {failed && <LoadFailure message="Your updates could not be loaded." retry={() => void fetchNotifications()}/>}
    {notifications.length ? <div className="st-list">{notifications.map(item => <button key={item.id} type="button" className="st-item" style={{alignItems:'flex-start'}} onClick={() => open(item)}>
      <span className="st-unread" style={{marginTop:7}} data-on={!item.is_read || undefined} role={item.is_read ? undefined : 'img'} aria-label={item.is_read ? undefined : 'New'}/>
      <span className="st-grow st-tight"><span className={item.is_read ? undefined : 'st-strong'}>{item.title}</span>{item.message && <span className="fm-help">{item.message}</span>}<span className="fm-help">{when(item.created_at)}</span></span>
      {item.action_url && <ChevronRight size={18} aria-hidden style={{alignSelf:'center'}}/>}</button>)}</div>
      : !failed && <Empty title="No updates yet">When your counselor checks a document or moves an application, it shows here.</Empty>}
  </Screen>;
}
