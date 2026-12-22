import { useState, useEffect, useCallback, useRef } from 'react';
import {getMyCase} from '../lib/caseChatApi';
import {supabase, universityPage} from '@student/integrations/supabase/client';

export interface SearchResult {
  id: string;
  title: string;
  description: string;
  category: string;
  path: string;
  icon?: string;
}

interface UseGlobalSearchProps {
  userRole: string | null;
  userId: string | undefined;
  open?:boolean;
}

export function useGlobalSearch({ userRole, userId, open }: UseGlobalSearchProps) {
  const [recentSearches, setRecentSearches] = useState<SearchResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const sources=useRef<Promise<SearchResult[]> | null>(null);
  const sequence=useRef(0);
  useEffect(()=>{
    sources.current=null;
    sequence.current++;
    setIsLoading(false);
  },[userId,userRole,open]);

  // Load recent searches from localStorage
  useEffect(() => {
    setRecentSearches([]);
    if (userId) {
      const stored = localStorage.getItem(`recent-searches-${userId}`);
      if (stored) {
        try {
          const rows: SearchResult[]=JSON.parse(stored);
          setRecentSearches(userRole==='student'?rows.filter(row=>/^\/student(?:\/|$)/.test(row.path)):rows);
        } catch (error) {
          console.error('Error loading recent searches:', error);
        }
      }
    }
  }, [userId,userRole]);

  // Save recent searches to localStorage
  const saveRecentSearch = (result: SearchResult) => {
    if (!userId || result.id.startsWith('private:')) return;
    const updated = [result, ...recentSearches.filter(r => r.id !== result.id)].slice(0, 5);
    setRecentSearches(updated);
    localStorage.setItem(`recent-searches-${userId}`, JSON.stringify(updated));
  };

  // Get search results based on role
  const search = useCallback(async (query: string): Promise<SearchResult[]> => {
    const request=++sequence.current;
    if (!query.trim()) return [];
    
    setIsLoading(true);
    try {
      const results: SearchResult[] = [];
      const lowerQuery = query.toLowerCase();

      if (userRole === 'admin' || userRole === 'super_admin') {
        // Admin search options
        const adminOptions: SearchResult[] = [
          { id: 'admin-users', title: 'User Management', description: 'Manage users, roles and permissions', category: 'Admin', path: '/admin/users', icon: 'Users' },
          { id: 'admin-students', title: 'Student Leads', description: 'View and manage student applications', category: 'Admin', path: '/admin/students', icon: 'GraduationCap' },
          { id: 'admin-counselors', title: 'Counselor Management', description: 'Manage counselor assignments and performance', category: 'Admin', path: '/admin/counselors', icon: 'UserCheck' },
          { id: 'admin-hr', title: 'HR Management', description: 'Employee attendance, leave, and salary', category: 'Admin', path: '/admin/hr', icon: 'Briefcase' },
          { id: 'admin-universities', title: 'Universities', description: 'Manage university listings and courses', category: 'Admin', path: '/admin/universities', icon: 'Building' },
          { id: 'admin-documents', title: 'Document Management', description: 'Review and manage student documents', category: 'Admin', path: '/admin/documents', icon: 'FileText' },
          { id: 'admin-analytics', title: 'Analytics', description: 'View system analytics and reports', category: 'Admin', path: '/admin', icon: 'BarChart' },
          { id: 'admin-chat', title: 'Chat Monitoring', description: 'Monitor live chat conversations', category: 'Admin', path: '/admin/chat', icon: 'MessageSquare' },
          { id: 'admin-whatsapp', title: 'WhatsApp Inbox', description: 'Reply to student WhatsApp messages', category: 'Admin', path: '/admin/whatsapp', icon: 'MessageSquare' },
          { id: 'admin-marketing', title: 'Marketing Automation', description: 'Manage campaigns and outreach', category: 'Admin', path: '/admin/automation', icon: 'Megaphone' },
          { id: 'admin-settings', title: 'System Settings', description: 'Configure system settings', category: 'Admin', path: '/admin', icon: 'Settings' },
        ];

        // Search students
        try {
          const { data: students, error } = await supabase
            .from('profiles')
            .select('*')
            .or(`full_name.ilike.%${query}%`)
            .limit(5);

          if (students && !error) {
            students.forEach((student: any) => {
              results.push({
                id: `student-${student.id}`,
                title: student.full_name || 'Unknown',
                description: student.id,
                category: 'Students',
                path: `/admin/students?search=${student.id}`,
                icon: 'User'
              });
            });
          }
        } catch (error) {
          console.error('Error searching students:', error);
        }

        // Add matching admin options
        adminOptions.forEach(option => {
          if (option.title.toLowerCase().includes(lowerQuery) || 
              option.description.toLowerCase().includes(lowerQuery)) {
            results.push(option);
          }
        });

      } else if (userRole === 'counselor') {
        // Counselor search options
        const counselorOptions: SearchResult[] = [
          { id: 'counselor-dashboard', title: 'Dashboard', description: 'View your dashboard overview', category: 'Navigation', path: '/dashboard', icon: 'LayoutDashboard' },
          { id: 'counselor-leads', title: 'My Leads', description: 'View assigned student leads', category: 'Students', path: '/dashboard', icon: 'Users' },
          { id: 'counselor-attendance', title: 'Attendance', description: 'Track your attendance and shifts', category: 'HR', path: '/dashboard', icon: 'Clock' },
          { id: 'counselor-leave', title: 'Leave Requests', description: 'Apply for leave and check status', category: 'HR', path: '/dashboard', icon: 'Calendar' },
          { id: 'counselor-salary', title: 'Salary Records', description: 'View your salary details', category: 'HR', path: '/dashboard', icon: 'DollarSign' },
          { id: 'counselor-profile', title: 'My Profile', description: 'Update your profile information', category: 'Settings', path: '/dashboard/profile', icon: 'User' },
        ];

        // Search assigned students
        setRecentSearches([]);
    if (userId) {
          try {
            const { data: assignedStudents } = await supabase
              .from('student_leads')
              .select(`
                user_id,
                profiles!student_leads_user_id_fkey(first_name, last_name, email)
              `)
              .eq('assigned_counselor_id', userId);

            if (assignedStudents) {
              assignedStudents.forEach((lead: any) => {
                const profile = lead.profiles;
                if (profile) {
                  const fullName = `${profile.first_name} ${profile.last_name}`;
                  if (fullName.toLowerCase().includes(lowerQuery) || 
                      profile.email.toLowerCase().includes(lowerQuery)) {
                    results.push({
                      id: `student-${lead.user_id}`,
                      title: fullName,
                      description: profile.email,
                      category: 'My Students',
                      path: `/dashboard?student=${lead.user_id}`,
                      icon: 'User'
                    });
                  }
                }
              });
            }
          } catch (error) {
            console.error('Error searching assigned students:', error);
          }
        }

        // Add matching counselor options
        counselorOptions.forEach(option => {
          if (option.title.toLowerCase().includes(lowerQuery) || 
              option.description.toLowerCase().includes(lowerQuery)) {
            results.push(option);
          }
        });

      } else if (userRole === 'student') {
        // Student search options
        const studentOptions: SearchResult[] = [
          { id: 'student-dashboard', title: 'Home', description: 'View your dashboard', category: 'Navigation', path: '/student', icon: 'LayoutDashboard' },
          { id: 'student-profile', title: 'My Profile', description: 'Update your profile information', category: 'Settings', path: '/student/profile', icon: 'User' },
          { id: 'student-universities', title: 'Matches', description: 'Browse and search universities', category: 'Applications', path: '/student/universities', icon: 'Building' },
          { id: 'student-shortlists', title: 'My list', description: 'View your university shortlists', category: 'Applications', path: '/student/shortlists', icon: 'Bookmark' },
          { id: 'student-applications', title: 'Applications', description: 'Track your application status', category: 'Applications', path: '/student/applications', icon: 'FileCheck' },
          { id: 'student-documents', title: 'Documents', description: 'Manage your documents', category: 'Documents', path: '/student/documents', icon: 'FileText' },
          { id: 'student-chat', title: 'Chat with Counselor', description: 'Message your assigned counselor', category: 'Support', path: '/student/messages', icon: 'MessageSquare' },
          { id: 'student-notifications', title: 'Notifications', description: 'View your notifications', category: 'Updates', path: '/student/notifications', icon: 'Bell' },
        ];

        if(userId && open && lowerQuery.trim().length>=2){
          // Only retain personal results for the lifetime of this search dialog.
          sources.current ??= Promise.all([
            getMyCase().then(data=>data.messages.map(m=>({
              id:'private:chat:'+m.id,title:m.body.slice(0,120),description:'Open chat',category:'Chat',path:'/student/messages'
            }))).catch(()=>[]),
            Promise.resolve(supabase.from('documents').select('id,document_type,status').eq('user_id',userId))
              .then(({data})=>(data||[]).map(doc=>({
                id:'private:doc:'+doc.id,title:doc.document_type,description:doc.status || '',category:'Documents',path:'/student/documents'
              }))).catch(()=>[])
          ]).then(groups=>groups.flat());
          const [local,page]=await Promise.all([sources.current,universityPage([],query.trim(),0).catch(()=>null)]);
          results.push(...local.filter(row=>row.title?.toLowerCase().includes(lowerQuery)).slice(0,8));
          for(const row of (page?.rows || []).slice(0,5)){
            results.push({id:'private:school:'+row.id,title:row.name,description:row.country || '',category:'Universities',
              path:'/student/universities?'+new URLSearchParams({school:row.id,q:query.trim()})});
          }
        }
        // Add matching student options
        studentOptions.forEach(option => {
          if (option.title.toLowerCase().includes(lowerQuery) || 
              option.description.toLowerCase().includes(lowerQuery)) {
            results.push(option);
          }
        });
      }

      return results;
    } catch (error) {
      console.error('Search error:', error);
      return [];
    } finally {
      if(sequence.current===request)setIsLoading(false);
    }
  },[userId,userRole,open]);

  return {
    search,
    recentSearches,
    saveRecentSearch,
    isLoading
  };
}
