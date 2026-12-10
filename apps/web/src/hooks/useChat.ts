import { useEffect, useState } from 'react';
import type { ChatResponse, Message } from '../types/chat';

export function useChat(openPublishedResume: () => void, setUnavailableMessage: (message: string) => void) {
  const [messages, setMessages] = useState<Message[]>([{
    role: 'assistant',
    content: "Hi! Ask me about Saul’s full-stack experience, or ask to see his CV."
  }]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState<{
    kind: 'last' | 'exhausted' | 'cooldown' | 'busy';
    until: number;
  } | null>(null);
  const coolingDown = limitNotice !== null && limitNotice.kind !== 'last';

  useEffect(() => {
    if (!limitNotice) return;
    const timer = window.setTimeout(() => setLimitNotice(null), limitNotice.until - Date.now());
    return () => window.clearTimeout(timer);
  }, [limitNotice]);

  async function sendMessage(value: string) {
    const text = value.trim();
    if (!text || isLoading || coolingDown) return;

    setMessages((prev) => [
      ...prev,
      { role: "user", content: text },
    ]);
    setInput("");
    setError(null);
    setIsLoading(true);

    try {
      const body = JSON.stringify({
        message: text,
        history: messages.slice(-10).map(message => ({
          role: message.role, content: message.content.slice(0, 4000),
        })),
      });
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (import.meta.env.VITE_CLOUDFRONT_OAC === 'true') {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
        headers['x-amz-content-sha256'] = Array.from(new Uint8Array(digest),
          byte => byte.toString(16).padStart(2, '0')).join('');
      }
      const response = await fetch('/api/v1/chat', { method: 'POST', headers, body });

      if (response.status === 503 || response.status === 429) {
        const data = await response.json();
        const detail = data.detail ?? data;
        if (detail.error === 'VISITOR_COOLDOWN' || detail.error === 'MODEL_BUSY') {
          const seconds = Number(response.headers.get('Retry-After')) || 60;
          setLimitNotice({
            kind: detail.error === 'MODEL_BUSY' ? 'busy' : 'cooldown',
            until: Date.now() + seconds * 1000,
          });
          return;
        }
        if (detail.error === "AI_UNAVAILABLE" || detail.error === "DAILY_LIMIT_REACHED") {
          setUnavailableMessage(detail.error === "DAILY_LIMIT_REACHED"
            ? "Today's chat battery is empty. I'll be back tomorrow."
            : "Chat is having trouble right now. Give it another try in a moment.");
          return;
        }
      }

      if(!response.ok) {
        throw new Error(`Request failed: ${response.status}`)
      }

      const data: ChatResponse = await response.json();
      const remaining = response.headers.get('X-Questions-Remaining');
      const resetAfter = Number(response.headers.get('X-Question-Reset-After'));
      if ((remaining === '1' || remaining === '0') && resetAfter > 0) {
        setLimitNotice({kind: remaining === '1' ? 'last' : 'exhausted', until: Date.now() + resetAfter * 1000});
      } else {
        setLimitNotice(null);
      }
      const suggestion = data.action === "suggest_about" || data.action === "suggest_meeting"
        ? data.action : undefined;
      const followUp = data.action === "ask_about" || data.action === "ask_meeting" || data.action === "ask_example"
        ? data.action : undefined;
      setMessages((previous) => [
        ...previous,
        { role: "assistant", content: data.message, citations: data.citations ?? [], suggestion, followUp },
      ]);
      if (data.action === "show_resume") {
        openPublishedResume();
      }
    } catch {
      setError("I couldn’t send an answer. Try again in a moment, or open Saul’s CV.");
    } finally {
      setIsLoading(false);
    }
  }

  return { messages, input, setInput, isLoading, error, coolingDown, limitNotice, sendMessage };
}
