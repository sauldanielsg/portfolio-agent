import { useEffect, useRef, type RefObject } from 'react';
import { SourceCitations } from '../components/SourceCitations';
import type { Profile } from '../types/profile';
import type { useChat } from '../hooks/useChat';

type Props = {
  name: string;
  headline: string;
  chat: ReturnType<typeof useChat>;
  inputRef: RefObject<HTMLInputElement | null>;
  profileLoading: boolean;
  profile: Profile | null;
  showResume: boolean;
  openPublishedResume: () => void;
};

export function ChatView({ name, headline, chat, inputRef, profileLoading, profile, showResume, openPublishedResume }: Props) {
  const { messages, input, setInput, isLoading, error, coolingDown, limitNotice, sendMessage } = chat;
  const logRef = useRef<HTMLDivElement>(null);
  const landing = messages.length === 1;
  const resumeRequest = `Show me ${name.split(' ')[0]}’s full resume`;
  const reactQuestion = `What has ${name.split(' ')[0]} built with React?`;

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, isLoading]);

  return (
    <section className="chat" aria-label="Portfolio assistant">
      <div className="transcript" ref={logRef}>
        <div className={landing ? 'intro' : 'intro compact'}>
          <div className="signal" aria-hidden="true">❯<i /></div>
          <h1>{name}</h1><p className="headline">{headline}</p>
        </div>
        <div role="log" aria-label="Conversation" aria-live="polite">
          {messages.map((message, index) => (
            <div className={`message ${message.role}`} key={index}>
              {!landing && <span className="speaker">{message.role === 'user' ? 'You' : 'Portfolio assistant'}</span>}
              <p>{message.content}</p>
              {message.role === 'assistant' && <SourceCitations citations={message.citations ?? []} profile={profile} />}
            </div>
          ))}
        </div>
        <div role="status" aria-atomic="true">
          {isLoading && (
            <div className="chat-thinking">
              <span className="chat-thinking-prompt" aria-hidden="true">❯</span>
              <span>Thinking…</span>
              <span className="chat-thinking-track" aria-hidden="true" />
            </div>
          )}
        </div>
        {landing && <div className="suggestions">
          <button onClick={() => void sendMessage(reactQuestion)}><b aria-hidden="true">&lt;/&gt;</b>{reactQuestion}<span aria-hidden="true">›</span></button>
          <button disabled={profileLoading} onClick={() => void sendMessage(resumeRequest)}><b aria-hidden="true">≡</b>Show {name.split(' ')[0]}’s CV<span aria-hidden="true">›</span></button>
        </div>}
      </div>
      <footer className="dock">
        {limitNotice && <div className="limit-notice">
          <p role="status">{limitNotice.kind === 'last'
            ? "My little cursor is getting sleepy :s One more question before my break. Want a peek at the full CV?"
            : <>{limitNotice.kind === 'busy' ? "A few people are typing at once!" : "Time for a tiny power nap :s"} Ask me again at {new Date(limitNotice.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}. {profile && "You can browse the CV meanwhile."}</>}</p>
          {profile && <button onClick={openPublishedResume}>Open full CV</button>}
        </div>}
        {error && <div className="limit-notice">
          <p role="alert">{error}</p>
          <button onClick={openPublishedResume}>Open full CV</button>
        </div>}
        {showResume && <button className="minimize" onClick={openPublishedResume}>Minimize conversation</button>}
        <form onSubmit={event => { event.preventDefault(); void sendMessage(input); }}>
          <span aria-hidden="true">❯</span>
          <input ref={inputRef} aria-label="Your message" placeholder="Ask a question…" value={input} onChange={e => setInput(e.target.value)} maxLength={200} disabled={isLoading || coolingDown} />
          <button aria-label="Send" disabled={isLoading || coolingDown || !input.trim()}>Send ↵</button>
        </form>
      </footer>
    </section>
  );
}
