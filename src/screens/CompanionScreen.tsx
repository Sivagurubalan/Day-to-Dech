import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Globe,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import {Button, Card, Chip, ScreenHeader} from '../components/ui';
import {useApp, type TabKey} from '../store/AppContext';

const QUICK_PROMPTS = [
  'What should I prioritize first today?',
  'Summarize my important emails & spam',
  'Latest major tech news today',
  'Explain quantum computing simply',
];

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className="rounded bg-black/5 px-1 py-0.5 font-mono text-[12px] dark:bg-white/10"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function FormattedMessage({text}: {text: string}) {
  const segments = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2">
      {segments.map((seg, idx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white p-3 font-mono text-xs leading-relaxed text-[#0F172A] dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
            >
              <code>{inner.trimEnd()}</code>
            </pre>
          );
        }
        const lines = seg.split('\n');
        return (
          <div key={idx} className="space-y-1">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={lIdx} className="h-1" />;
              if (/^[-*•]\s+/.test(trimmed)) {
                return (
                  <div key={lIdx} className="flex gap-2 pl-1">
                    <span className="select-none text-[#475569] dark:text-[#94A3B8]">•</span>
                    <span>{renderInlineFormatting(trimmed.replace(/^[-*•]\s+/, ''))}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInlineFormatting(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

export function CompanionScreen() {
  const {
    state,
    isCompanionStreaming,
    navigate,
    askCompanion,
    stopCompanionStream,
    clearCompanionChat,
    setDraft,
  } = useApp();
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const input = state.drafts.companionInput;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({behavior: isCompanionStreaming ? 'auto' : 'smooth'});
  }, [state.companionMessages, isCompanionStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '42px';
    el.style.height = `${Math.min(140, el.scrollHeight)}px`;
  }, [input]);

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || isCompanionStreaming) return;
    setDraft('companionInput', '');
    await askCompanion(clean, {useWebSearch});
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  const lastMsg = state.companionMessages[state.companionMessages.length - 1];
  const showThinking =
    isCompanionStreaming && (!lastMsg || lastMsg.role !== 'assistant' || !lastMsg.text);

  return (
    <div className="space-y-6 dtd-enter">
      <ScreenHeader
        eyebrow="Assistant"
        title="Companion"
        subtitle="Ask anything — general knowledge, coding, live web updates, or questions about your workspace."
        right={
          <>
            <button
              type="button"
              onClick={() => setUseWebSearch((v) => !v)}
              aria-pressed={useWebSearch}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                useWebSearch
                  ? 'border-[#2563EB] bg-[#F1F5F9] text-[#2563EB] dark:border-[#3B82F6] dark:bg-[#3B82F6]/15 dark:text-[#3B82F6]'
                  : 'border-[#E2E8F0] bg-white text-[#475569] dark:border-[#1E293B] dark:bg-[#121826] dark:text-[#94A3B8]'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Live web {useWebSearch ? 'on' : 'off'}
            </button>
            <Button tone="secondary" size="sm" onClick={clearCompanionChat}>
              <Trash2 className="h-3.5 w-3.5" />
              Clear chat
            </Button>
          </>
        }
      />

      <Card className="flex flex-col">
        <div className="mb-4 flex flex-wrap gap-1.5 border-b border-[#E2E8F0] pb-4 dark:border-[#1E293B]">
          {QUICK_PROMPTS.map((prompt) => (
            <Chip key={prompt} label={prompt} onClick={() => void send(prompt)} />
          ))}
        </div>

        <div className="max-h-[520px] min-h-[320px] space-y-4 overflow-y-auto py-2 pr-1">
          {state.companionMessages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[88%] rounded-lg px-4 py-2.5 text-sm leading-relaxed sm:max-w-[78%] ${
                    isUser
                      ? 'whitespace-pre-wrap bg-[#2563EB] text-white dark:bg-[#3B82F6] dark:text-white'
                      : 'border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] dark:border-[#1E293B] dark:bg-[#182235] dark:text-[#F1F5F9]'
                  }`}
                >
                  {isUser ? msg.text : <FormattedMessage text={msg.text || '…'} />}
                </div>

                {/* Grounded web citations */}
                {!isUser && msg.sources && msg.sources.length > 0 ? (
                  <div className="mt-1.5 flex max-w-[85%] flex-wrap gap-x-3 gap-y-1 text-xs">
                    {msg.sources.map((src, i) => {
                      let host = src.url;
                      try {
                        host = new URL(src.url).hostname.replace(/^www\./, '');
                      } catch {
                        // keep url
                      }
                      return (
                        <a
                          key={`${src.url}-${i}`}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[#2563EB] hover:underline dark:text-[#3B82F6]"
                        >
                          <Globe className="h-3 w-3 shrink-0" />
                          <span className="max-w-[180px] truncate">{src.title || host}</span>
                        </a>
                      );
                    })}
                  </div>
                ) : null}

                {/* Subtle metadata + actions row for assistant replies */}
                {!isUser && msg.text ? (
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[#475569] dark:text-[#94A3B8]">
                    <span>
                      {msg.engine === 'gemini' ? 'Gemini' : 'Local'}
                      {msg.webGrounded ? ' · Web verified' : ''}
                      {typeof msg.responseTimeMs === 'number'
                        ? ` · ${(msg.responseTimeMs / 1000).toFixed(1)}s`
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(msg.id, msg.text)}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-[#0F172A] dark:hover:text-white"
                    >
                      {copiedId === msg.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy
                        </>
                      )}
                    </button>
                    {msg.suggestedRoute && msg.suggestedActionLabel ? (
                      <button
                        type="button"
                        onClick={() => navigate(msg.suggestedRoute as TabKey)}
                        className="inline-flex cursor-pointer items-center gap-0.5 font-semibold text-[#2563EB] hover:underline dark:text-[#3B82F6]"
                      >
                        {msg.suggestedActionLabel}
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          {showThinking ? (
            <div className="text-xs font-medium text-[#475569] dark:text-[#94A3B8]">
              Thinking…
            </div>
          ) : null}
          <div ref={bottomRef} />
        </div>

        <form
          className="mt-4 flex items-end gap-2 border-t border-[#E2E8F0] pt-4 dark:border-[#1E293B]"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setDraft('companionInput', e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            placeholder="Ask anything — science, coding, live news, math, or your day…"
            className="min-h-[42px] max-h-[140px] flex-1 resize-none rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 dark:border-[#334155] dark:bg-[#090D16] dark:text-[#F1F5F9]"
          />
          {isCompanionStreaming ? (
            <Button type="button" tone="danger" onClick={stopCompanionStream}>
              <Square className="h-3.5 w-3.5 fill-current" />
              Stop
            </Button>
          ) : (
            <Button type="submit" tone="primary" disabled={!input.trim()}>
              <Send className="h-4 w-4" />
              Send
            </Button>
          )}
        </form>
      </Card>
    </div>
  );
}
