import { useState, useEffect, useRef } from 'react';
import { ContactMenu } from '../components/ContactMenu';
import { ExploreMenu } from '../components/ExploreMenu';
import { useChat } from '../hooks/useChat';
import { useProfile } from '../hooks/useProfile';
import { AboutView } from '../views/AboutView';
import { MeetingView } from '../views/MeetingView';
import { ChatView } from '../views/ChatView';
import { RechargingView } from '../views/RechargingView';
import { ResumeView } from '../views/ResumeView';
import '../styles/App.css';

type PortfolioPage = 'cv' | 'about' | 'meet';

function currentPage(): PortfolioPage | null {
  const path = window.location.pathname.replace(/\/$/, '');
  if (path === '/cv' || path === '/about' || path === '/meet') return path.slice(1) as PortfolioPage;
  return null;
}

function App() {
  const [showResume, setShowResume] = useState(() => currentPage() === 'cv');
  const [page, setPage] = useState(currentPage);
  const { profile, profileLoading, profileError } = useProfile();
  const [unavailableMessage, setUnavailableMessage] = useState<string | null>(null);

  const [dismissedCooldown, setDismissedCooldown] = useState<number | null>(null);

  const backRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);

  const chat = useChat(openPublishedResume, setUnavailableMessage);

  function openPage(nextPage: PortfolioPage) {
    if (currentPage() !== nextPage) window.history.pushState(null, '', `/${nextPage}`);
    setUnavailableMessage(null);
    if (nextPage === 'cv') setShowResume(true);
    setPage(nextPage);
  }

  function openPublishedResume() {
    openPage('cv');
  }

  function continueConversation() {
    window.history.pushState(null, '', '/');
    restoreFocus.current = true;
    setPage(null);
  }

  useEffect(() => {
    function syncPath() {
      const nextPage = currentPage();
      if (nextPage === 'cv') setShowResume(true);
      setPage(nextPage);
      setUnavailableMessage(null);
    }
    window.addEventListener('popstate', syncPath);
    return () => window.removeEventListener('popstate', syncPath);
  }, []);

  useEffect(() => {
    if (page) backRef.current?.focus();
    else if (restoreFocus.current && !unavailableMessage) {
      inputRef.current?.focus();
      restoreFocus.current = false;
    }
  }, [page, unavailableMessage, dismissedCooldown, chat.coolingDown]);

  const name = profile?.name ?? 'Saul D Silva Garcia';
  const headline = profile?.headline ?? 'Full-Stack Software Engineer';
  const notice = chat.limitNotice;
  const cooldownMessage = notice && (notice.kind === 'cooldown' || notice.kind === 'busy') && dismissedCooldown !== notice.until
    ? `Time for a tiny power nap. Ask me again at ${new Date(notice.until).toLocaleTimeString()}.`
    : null;
  const rechargeMessage = unavailableMessage ?? cooldownMessage;
  const directory = page ?? (rechargeMessage ? 'away' : 'chat');

  return (
    <main className="terminal">
      <header className="titlebar">
        <span className="window-mark" aria-hidden="true">❯</span>
        <span>{name.split(' ')[0].toLowerCase()}@portfolio</span>
        <span className="path">~/{directory}</span>
        <nav className="header-links" aria-label="Portfolio">
          <ExploreMenu onOpenCV={openPublishedResume} onOpenAbout={() => openPage('about')}
            onOpenMeeting={() => openPage('meet')} />
          <ContactMenu />
        </nav>
      </header>
      {rechargeMessage && !page ? (
        <RechargingView name={name} headline={headline} message={rechargeMessage}
          onOpenCV={openPublishedResume}
          onBack={() => { restoreFocus.current = true; setDismissedCooldown(notice?.until ?? null); setUnavailableMessage(null); }} />
      ) : page ? (
        <>
          {page === 'about' ? <AboutView /> : page === 'meet' ? <MeetingView /> : profile ? <ResumeView profile={profile} /> : (
            <div className="cv-status">
              {profileLoading ? <p role="status">Loading CV…</p> : <p role="alert">{profileError ?? 'Could not load the resume.'} <a href="/cv">Retry</a></p>}
            </div>
          )}
          <footer className="dock cv-dock">
            <nav aria-label={page === 'cv' ? 'CV actions' : 'Page actions'}>
              <button className="portfolio-button primary-outline" ref={backRef} onClick={continueConversation}>
                <span className="terminal-prompt" aria-hidden="true">←</span> Back to chat
              </button>
              {page === 'cv' && (
                <a className="portfolio-button" href="/Saul_Silva_Resume_Full_Stack.pdf" download>
                  Download résumé (PDF)
                </a>
              )}
              {page === 'about' && (
                <button className="portfolio-button" onClick={openPublishedResume}>Full CV →</button>
              )}
            </nav>
          </footer>
        </>
      ) : (
        <ChatView name={name} headline={headline} chat={chat} inputRef={inputRef}
          profile={profile} showResume={showResume}
          openPublishedResume={openPublishedResume} openPage={openPage} />
      )}
    </main>
  )
}

export default App
