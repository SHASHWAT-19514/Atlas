import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Send, AlertCircle } from 'lucide-react';
import { buildCatalogContextSummary } from '../engine/chatContext';
import { CanonicalProductCluster } from '../engine/types';

type ChatRole = 'inventory_analyst' | 'pricing_strategist' | 'supplier_auditor';
type ChatSpeedMode = 'standard' | 'fast';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  modelUsed?: string;
  roleLabel?: string;
}

function renderInlineBold(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderFormattedMessage(text: string) {
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
      const headingText = trimmed.replace(/^#{2,3}\s+/, '');
      return (
        <div key={idx} className="font-semibold text-slate-900 mt-2.5 mb-1 first:mt-0">
          {renderInlineBold(headingText)}
        </div>
      );
    }
    if (!trimmed) {
      return <div key={idx} className="h-2" />;
    }
    return (
      <div key={idx} className="leading-relaxed">
        {renderInlineBold(line)}
      </div>
    );
  });
}

interface GeminiChatPanelProps {
  clusters: CanonicalProductCluster[];
  selectedCluster: CanonicalProductCluster | null;
}

const ROLE_OPTIONS: Array<{
  id: ChatRole;
  label: string;
  description: string;
}> = [
  {
    id: 'inventory_analyst',
    label: 'Inventory & Entity Analyst',
    description: 'Explains duplicate merges, room equivalence, and preserved package differences.',
  },
  {
    id: 'pricing_strategist',
    label: 'Pricing & Conversion Strategist',
    description: 'Evaluates 30-day price curves, spreads, and best-value booking trade-offs.',
  },
  {
    id: 'supplier_auditor',
    label: 'Supplier SLA & Risk Auditor',
    description: 'Audits supplier confirmation rates, cancellation policies, and payment risk.',
  },
];

const STARTER_PROMPTS = [
  'Why are Deluxe Double Room and Double Deluxe merged while Premium King is kept separate?',
  'Compare Taj Mahal tour packages and recommend the best booking option beyond just lowest price.',
  'Which supplier offers the strongest reliability and SLA across the catalog?',
];

export function GeminiChatPanel({ clusters, selectedCluster }: GeminiChatPanelProps) {
  const [selectedRole, setSelectedRole] = useState<ChatRole>('inventory_analyst');
  const [speedMode, setSpeedMode] = useState<ChatSpeedMode>('standard');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const threadRef = useRef<HTMLDivElement | null>(null);

  const catalogContext = useMemo(
    () => buildCatalogContextSummary(clusters, selectedCluster),
    [clusters, selectedCluster]
  );

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  const activeRoleMeta =
    ROLE_OPTIONS.find((r) => r.id === selectedRole) ?? ROLE_OPTIONS[0];

  const sendMessageText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isSending) return;

    setErrorMessage(null);
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const priorHistory = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setIsSending(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: priorHistory,
          role: selectedRole,
          speedMode,
          catalogContext,
        }),
      });

      const payload = (await res.json()) as {
        reply?: string;
        model?: string;
        error?: string;
      };

      if (!res.ok || !payload.reply) {
        throw new Error(
          payload.error || `Request failed with status ${res.status}`
        );
      }

      const modelMsg: ChatMessage = {
        id: `model-${Date.now()}`,
        role: 'model',
        text: payload.reply,
        modelUsed: payload.model,
        roleLabel: activeRoleMeta.label,
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reach Gemini chat API.';
      setErrorMessage(msg);
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessageText(inputValue);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col h-[calc(100vh-9.5rem)] min-h-[540px]">
      {/* Chat Header & Role Controls */}
      <div className="p-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Optimization Advisor Chat
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Grounded in {clusters.length} resolved clusters
              {selectedCluster ? ` · Focus: ${selectedCluster.canonicalTitle}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <div
              role="group"
              aria-label="Response mode"
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => setSpeedMode('standard')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  speedMode === 'standard'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Standard (Hydrogen)
              </button>
              <button
                type="button"
                onClick={() => setSpeedMode('fast')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  speedMode === 'fast'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Fast (Flash Lite)
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setErrorMessage(null);
              }}
              disabled={messages.length === 0 && !errorMessage}
              aria-label="Clear conversation history"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* System Instruction Role Selector */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="chat-role-select" className="text-xs font-medium text-slate-700">
              Advisor Role:
            </label>
            <select
              id="chat-role-select"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as ChatRole)}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              {ROLE_OPTIONS.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.label}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-500">{activeRoleMeta.description}</p>
        </div>
      </div>

      {/* Scrollable Message Thread */}
      <div
        ref={threadRef}
        data-testid="chat-message-thread"
        aria-live="polite"
        className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/40"
      >
        {messages.length === 0 ? (
          <div className="max-w-2xl mx-auto py-8 space-y-5">
            <div className="text-center space-y-1.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Ask about entity matches, supplier reliability, or pricing strategy
              </h3>
              <p className="text-xs text-slate-500">
                Multi-turn context is preserved across follow-up questions using the active role instruction.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-500">Suggested questions</div>
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessageText(prompt)}
                  className="w-full text-left px-4 py-3 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-teal-700 hover:text-slate-900 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-teal-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-[11px] mb-1 opacity-75">
                  <span className="font-medium">
                    {msg.role === 'user' ? 'You' : msg.roleLabel || activeRoleMeta.label}
                  </span>
                  {msg.modelUsed && (
                    <span className="font-mono">{msg.modelUsed}</span>
                  )}
                </div>
                <div className="space-y-0.5">
                  {msg.role === 'model' ? renderFormattedMessage(msg.text) : msg.text}
                </div>
              </div>
            </div>
          ))
        )}

        {isSending && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-500">
              Analyzing catalog and generating response...
            </div>
          </div>
        )}
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="mx-5 mb-3 px-4 py-2.5 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2 text-xs text-rose-800"
        >
          <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Composer Form */}
      <form
        onSubmit={handleSubmit}
        className="p-4 bg-white border-t border-slate-200 flex items-center gap-3"
      >
        <label htmlFor="chat-message-input" className="sr-only">
          Ask Optimization Advisor
        </label>
        <input
          id="chat-message-input"
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="Ask about duplicate matching, room tiers, or supplier recommendations..."
          disabled={isSending}
          className="flex-1 px-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700 disabled:bg-slate-50"
        />
        <button
          type="submit"
          disabled={isSending || !inputValue.trim()}
          aria-label="Send message"
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
