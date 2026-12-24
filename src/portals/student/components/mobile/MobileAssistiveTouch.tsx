import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@student/hooks/useAuth';
import {
  Bell,
  Smartphone,
  SlidersHorizontal,
  Mic,
  Home,
  MessageCircle,
  FileText,
  GraduationCap,
  Plane,
  LogIn,
  Users,
  Phone,
  BookOpen,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@student/lib/utils';
import { CHAT_PATH, getAuthRedirectPath } from '@student/lib/auth-utils';

type MenuSlot = 'top' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'bottom';

interface ShortcutItem {
  id: string;
  label: string;
  icon: LucideIcon;
  path: string;
  slot: MenuSlot;
  isHome?: boolean;
}

const SLOT_CLASS: Record<MenuSlot, string> = {
  top: 'top-3 left-1/2 -translate-x-1/2',
  'top-left': 'top-14 left-5',
  'top-right': 'top-14 right-5',
  'bottom-left': 'bottom-14 left-5',
  'bottom-right': 'bottom-14 right-5',
  bottom: 'bottom-3 left-1/2 -translate-x-1/2',
};

function useAssistiveShortcuts(): ShortcutItem[] {
  const { user, userRole } = useAuth();
  const { pathname } = useLocation();

  return useMemo(() => {
    if (pathname.startsWith('/counselor')) {
      return [
        { id: 'notifications', label: 'Notifications', icon: Bell, path: '/counselor/notifications', slot: 'top' },
        { id: 'leads', label: 'My Leads', icon: Phone, path: '/counselor/leads', slot: 'top-left' },
        { id: 'students', label: 'Students', icon: Users, path: '/counselor/students', slot: 'top-right' },
        { id: 'chat', label: 'Student Chat', icon: MessageCircle, path: '/counselor/chat', slot: 'bottom-left' },
        { id: 'documents', label: 'Documents', icon: SlidersHorizontal, path: '/counselor/documents', slot: 'bottom-right' },
        { id: 'home', label: 'Home', icon: Home, path: '/counselor', slot: 'bottom', isHome: true },
      ];
    }

    // A signed-in student keeps student shortcuts on public pages too.
    if (userRole === 'student' || pathname.startsWith('/student') || (pathname.startsWith('/dashboard') && !pathname.includes('/admin'))) {
      return [
        { id: 'notifications', label: 'Notifications', icon: Bell, path: '/student/notifications', slot: 'top' },
        { id: 'universities', label: 'Universities', icon: BookOpen, path: '/student/universities', slot: 'top-left' },
        { id: 'profile', label: 'Profile', icon: Smartphone, path: '/student/profile', slot: 'top-right' },
        { id: 'chat', label: 'Messages', icon: MessageCircle, path: '/student/messages', slot: 'bottom-left' },
        { id: 'documents', label: 'Documents', icon: SlidersHorizontal, path: '/student/documents', slot: 'bottom-right' },
        { id: 'home', label: 'Home', icon: Home, path: '/student', slot: 'bottom', isHome: true },
      ];
    }

    const portalPath =
      userRole === 'telecaller' ? '/telecaller/queue' : userRole === 'counselor'
        ? '/counselor'
        : userRole === 'admin' || userRole === 'super_admin'
          ? '/admin'
          : user
            ? '/student'
            : '/auth';

    return [
      { id: 'chat', label: 'AI Chat', icon: MessageCircle, path: CHAT_PATH, slot: 'top' },
      { id: 'universities', label: 'Universities', icon: GraduationCap, path: '/universities', slot: 'top-left' },
      { id: 'travel', label: 'Travel', icon: Plane, path: '/travel', slot: 'top-right' },
      {
        id: 'portal',
        label: user ? 'My Portal' : 'Sign In',
        icon: user ? Smartphone : LogIn,
        path: portalPath,
        slot: 'bottom-left',
      },
      { id: 'documents', label: 'Documents', icon: FileText, path: user ? '/student/documents' : '/auth', slot: 'bottom-right' },
      { id: 'home', label: 'Home', icon: Home, path: '/', slot: 'bottom', isHome: true },
    ];
  }, [pathname, user, userRole]);
}

function ShortcutButton({
  item,
  onSelect,
}: {
  item: ShortcutItem;
  onSelect: (path: string) => void;
}) {
  const Icon = item.icon;

  return (
    <button
      type="button"
      onClick={() => onSelect(item.path)}
      className={cn('assistive-shortcut absolute flex flex-col items-center gap-1.5 w-[72px] active:opacity-70 transition-opacity', SLOT_CLASS[item.slot])}
    >
      {item.isHome ? (
        <span className="assistive-home-ring flex items-center justify-center w-[52px] h-[52px] rounded-full border-[3px] border-white/90 bg-transparent">
          <span className="w-[42px] h-[42px] rounded-full border-2 border-white/70" />
        </span>
      ) : item.id === 'chat' && item.label === 'AI Chat' ? (
        <span className="flex items-center justify-center w-11 h-11 rounded-full bg-white">
          <Icon className="w-5 h-5 text-neutral-700" strokeWidth={2} />
        </span>
      ) : (
        <Icon className="w-9 h-9 text-white" strokeWidth={1.5} />
      )}
      <span className="text-[11px] text-white text-center leading-tight font-normal max-w-[80px]">
        {item.label}
      </span>
    </button>
  );
}

export function MobileAssistiveTouch() {
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fabPos, setFabPos] = useState({ x: 10, y: 96 });
  const [hidden,setHidden] = useState(false);
  const fab = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const shortcuts = useAssistiveShortcuts();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const handleSelect = useCallback(
    (path: string) => {
      setOpen(false);
      if (path === CHAT_PATH && !user) {
        navigate(getAuthRedirectPath(CHAT_PATH), {
          state: { from: { pathname: CHAT_PATH } },
        });
        return;
      }
      if (/^\/(admin|telecaller|counselor)(\/|$)/.test(path)) window.location.assign(path);
      else navigate(path);
    },
    [navigate, user]
  );

  const onFabPointerDown = (e: React.PointerEvent) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: fabPos.x,
      origY: fabPos.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onFabPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = dragRef.current.startX - e.clientX;
    const dy = dragRef.current.startY - e.clientY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) setDragging(true);
    if (!dragging && Math.abs(dx) <= 6 && Math.abs(dy) <= 6) return;

    const maxX = Math.min(window.innerWidth - 64, Math.max(8, dragRef.current.origX + dx));
    const maxY = Math.min(window.innerHeight - 64, Math.max(80, dragRef.current.origY + dy));
    setFabPos({ x: maxX, y: maxY });
  };

  const onFabPointerUp = (e: React.PointerEvent) => {
    if (!dragging && e.type !== "pointercancel") setOpen((v) => !v);
    setDragging(false);
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  useEffect(() => {
    const button = fab.current;
    if (!button || open || dragging) return;
    let timer = 0;
    const check = () => {
      if (dragRef.current) return;
      if (document.activeElement?.matches("input,textarea,select,[contenteditable=true]")) {
        setHidden(true);
        return;
      }
      const rect = button.getBoundingClientRect();
      if (!rect.width) return;
      const controls = document.querySelectorAll("input,textarea,select,button,a[href],[role=button],[contenteditable=true]");
      const blocked = Array.from(controls).some(control=>{
        if (control === button) return false;
        const r = control.getBoundingClientRect();
        return r.width && r.height && r.left<rect.right+4 && r.right>rect.left-4 && r.top<rect.bottom+4 && r.bottom>rect.top-4;
      });
      setHidden(blocked);
    };
    const pause = () => {
      if (dragRef.current) return;
      setHidden(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(check,250);
    };
    const observer = new MutationObserver(check);
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden","class","style"]});
    const resize = new ResizeObserver(check);
    resize.observe(document.body);
    document.addEventListener("scroll",pause,true);
    document.addEventListener("focusin",check);
    document.addEventListener("focusout",pause);
    window.addEventListener("resize",pause);
    check();
    return ()=>{
      observer.disconnect(); resize.disconnect(); window.clearTimeout(timer);
      document.removeEventListener("scroll",pause,true);
      document.removeEventListener("focusin",check);
      document.removeEventListener("focusout",pause);
      window.removeEventListener("resize",pause);
    };
  },[location.pathname,open,dragging,fabPos]);

  if (/^\/(?:auth|chat|student)(?:\/|$)/.test(location.pathname)) return null;

  return (
    <div className="md:hidden">
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-200"
          onClick={() => setOpen(false)}
        >
          <div
            className="assistive-menu-panel relative w-[280px] h-[280px] rounded-[28px] bg-neutral-700/95 backdrop-blur-xl shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
            role="menu"
            aria-label="Quick shortcuts"
          >
            {shortcuts.map((item) => (
              <ShortcutButton key={item.id} item={item} onSelect={handleSelect} />
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        ref={fab}
        aria-label={open ? 'Close shortcuts' : 'Open shortcuts'}
        className={cn(
          'assistive-fab fixed z-[101] w-[42px] h-[42px] rounded-full',
          'bg-white/90 backdrop-blur-md border border-black/10 shadow-lg',
          'flex items-center justify-center touch-none select-none',
          'active:scale-95 transition-transform',
          open && 'ring-2 ring-primary/40'
        )}
        style={{ right: fabPos.x, bottom: fabPos.y, visibility:hidden && !open && !dragging ? "hidden" : undefined }}
        onPointerDown={onFabPointerDown}
        onPointerMove={onFabPointerMove}
        onPointerUp={onFabPointerUp}
        onPointerCancel={onFabPointerUp}
      >
        <span className="assistive-fab-inner w-[32px] h-[32px] rounded-full border-[2.5px] border-neutral-400/80 flex items-center justify-center bg-neutral-100/80">
          <span className="w-[22px] h-[22px] rounded-full border border-neutral-400/60" />
        </span>
      </button>
    </div>
  );
}
