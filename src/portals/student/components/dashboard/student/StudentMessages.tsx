import { useEffect } from 'react';
import { StudentCaseChat } from './StudentCaseChat';

/**
 * Chat: one conversation with Fly Masters. The AI advisor answers first, then
 * the telecaller, then the counselor, in the same thread. `defaultTab` is only
 * accepted so that old links keep working.
 */
export function StudentMessages(_props: { defaultTab?: string } = {}) {
  // An open phone keyboard covers the page instead of shrinking it, so the chat takes the height that is left.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => document.documentElement.style.setProperty('--seen', Math.round(view.height) + 'px');
    fit();
    view.addEventListener('resize', fit);
    return () => { view.removeEventListener('resize', fit); document.documentElement.style.removeProperty('--seen'); };
  }, []);
  return <StudentCaseChat />;
}
