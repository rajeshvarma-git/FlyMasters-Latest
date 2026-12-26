import React, { useRef, useState } from 'react';
import { Send } from 'lucide-react';

type Props = { onSendMessage: (message: string) => Promise<void>; isLoading: boolean; initial?: string; before?: React.ReactNode };

/** One line that grows with the message. Enter sends, Shift and Enter starts a new line. */
export default function ChatInput({ onSendMessage, isLoading, initial = '', before }: Props) {
  const [text, setText] = useState(initial);
  const box = useRef<HTMLTextAreaElement>(null);
  const fit = () => { const el = box.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 2, 132) + 'px'; } };
  React.useEffect(fit, [text]);
  const send = async () => {
    const message = text.trim();
    if (!message || isLoading) return;
    setText('');
    await onSendMessage(message);
    box.current?.focus();
  };
  return <form className="st-compose" onSubmit={(event) => { event.preventDefault(); void send(); }}>
    {before}
    <textarea ref={box} rows={1} aria-label="Write a message" placeholder="Write a message" value={text} onChange={(event) => setText(event.target.value)}
      onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }}/>
    {/* Keep the cursor in the box. Losing it brings the bottom bar back, which would move this button under the finger. */}
    <button className="st-send" onMouseDown={(event) => event.preventDefault()} disabled={isLoading || !text.trim()} aria-label="Send message"><Send size={20} aria-hidden/></button>
  </form>;
}
