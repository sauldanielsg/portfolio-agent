import { useState, useEffect, useRef } from 'react';
import { ContactMenu } from '../components/ContactMenu';
import { useChat } from '../hooks/useChat';
import { useProfile } from '../hooks/useProfile';
import { ChatView } from '../views/ChatView';
import { RechargingView } from '../views/RechargingView';
import { ResumeView } from '../views/ResumeView';
import '../styles/App.css';

function isCvPath() {
  return window.location.pathname.replace(/\/$/, '') === '/cv';
}

function App() {
  const [showResume, setShowResume] = useState(isCvPath);
  const [isChatMinimized, setIsChatMinimized] = useState(isCvPath);
  const { profile, profileLoading, profileError } = useProfile();
  const [unavailableMessage, setUnavailableMessage] = useState<string | null>(null);

  const [dismissedCooldown, setDismissedCooldown] = useState<number | null>(null);

  const cvBackRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);

  const chat = useChat(openPublishedResume, setUnavailableMessage);

  function openPublishedResume() {
    if (!isCvPath()) window.history.pushState(null, '', '/cv');
    setUnavailableMessage(null);
    setShowResume(true);
    setIsChatMinimized(true);
  }

  function continueConversation() {
    if (isCvPath()) window.history.pushState(null, '', '/');
    restoreFocus.current = true;
    setIsChatMinimized(false);
  }

  useEffect(() => {
    function syncPath() {
      const cv = isCvPath();
      if (cv) setShowResume(true);
      setIsChatMinimized(cv);
      setUnavailableMessage(null);
    }
    window.addEventListener('popstate', syncPath);
    return () => window.removeEventListener('popstate', syncPath);
  }, []);

  useEffect(() => {
    if (isChatMinimized) cvBackRef.current?.focus();
    else if (restoreFocus.current && !unavailableMessage) {
      inputRef.current?.focus();
      restoreFocus.current = false;
    }
  }, [isChatMinimized, unavailableMessage, dismissedCooldown, chat.coolingDown]);

  const name = profile?.name ?? 'Saul D Silva Garcia';
  const headline = profile?.headline ?? 'Full-Stack Software Engineer';
  const cvOpen = isChatMinimized;
  const notice = chat.limitNotice;
  const cooldownMessage = notice && (notice.kind === 'cooldown' || notice.kind === 'busy') && dismissedCooldown !== notice.until
    ? `Time for a tiny power nap. Ask me again at ${new Date(notice.until).toLocaleTimeString()}.`
    : null;
  const rechargeMessage = unavailableMessage ?? cooldownMessage;
  const directory = cvOpen ? 'cv' : rechargeMessage ? 'away' : 'chat';

  return (
    <main className="terminal">
      <header className="titlebar">
        <span className="window-mark" aria-hidden="true">❯</span>
        <span>{name.split(' ')[0].toLowerCase()}@portfolio</span>
        <span className="path">~/{directory}</span>
        <nav className="header-links" aria-label="Portfolio">
          <ContactMenu />
        </nav>
      </header>
      {rechargeMessage && !cvOpen ? (
        <RechargingView name={name} headline={headline} message={rechargeMessage}
          onOpenCV={openPublishedResume}
          onBack={() => { restoreFocus.current = true; setDismissedCooldown(notice?.until ?? null); setUnavailableMessage(null); }} />
      ) : cvOpen ? (
        <>
          {profile ? <ResumeView profile={profile} /> : (
            <div className="cv-status">
              {profileLoading ? <p role="status">Loading CV…</p> : <p role="alert">{profileError ?? 'Could not load the resume.'} <a href="/cv">Retry</a></p>}
            </div>
          )}
          <footer className="dock cv-dock">
            <nav aria-label="CV actions">
              <button className="portfolio-button primary-outline" ref={cvBackRef} onClick={continueConversation}>
                <span className="terminal-prompt" aria-hidden="true">←</span> Back to chat
              </button>
              <a className="portfolio-button" href="/Saul_Silva_Resume_Full_Stack.pdf" download>
                Download résumé (PDF)
              </a>
            </nav>
          </footer>
        </>
      ) : (
        <ChatView name={name} headline={headline} chat={chat} inputRef={inputRef}
          profileLoading={profileLoading} profile={profile} showResume={showResume}
          openPublishedResume={openPublishedResume} />
      )}
    </main>
  )
}

export default App
