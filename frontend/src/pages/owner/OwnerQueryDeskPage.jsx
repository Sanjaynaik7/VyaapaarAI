import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Database,
  Bot,
  Sparkles,
  RefreshCw,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  FileText,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';

const SUGGESTED_QUESTIONS = [
  'Which products are selling the most?',
  'Which products may run out soon?',
  'What should I restock this week?',
  'Why are my sales decreasing?',
  'Which products have low demand?',
  'What business opportunities should I consider?',
];

export default function OwnerQueryDeskPage() {
  const [messages, setMessages] = useState([]);
  const [ragStatus, setRagStatus] = useState(null);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(true);
  const [asking, setAsking] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [showIndexHelp, setShowIndexHelp] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/owner/query-desk/history');
      setMessages(res.messages || []);
      setRagStatus(res.ragStatus || null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, asking]);

  const handleAsk = async (qText) => {
    const text = (qText ?? question).trim();
    if (!text || asking) return;
    setError('');
    setAsking(true);
    if (!qText) setQuestion('');

    // Optimistic user bubble
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { _id: tempId, role: 'owner', content: text, createdAt: new Date().toISOString() },
    ]);

    try {
      const res = await apiRequest('/api/owner/query-desk/ask', {
        method: 'POST',
        body: JSON.stringify({ question: text }),
      });
      setMessages((prev) => [
        ...prev.filter((m) => m._id !== tempId),
        res.userMessage,
        res.assistantMessage,
      ]);
      if (res.ragStatus) setRagStatus(res.ragStatus);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      setError(err.message);
    } finally {
      setAsking(false);
    }
  };

  const handleSyncRag = async () => {
    setSyncing(true);
    setSyncMsg('');
    setError('');
    try {
      const res = await apiRequest('/api/owner/rag/sync', {
        method: 'POST',
        body: JSON.stringify({ forceReembed: false }),
      });
      setRagStatus(res.status);
      setSyncMsg(
        `Synced ${res.syncedCount} business record(s) into searchable documents (${res.embeddedNowCount} newly embedded).${
          res.embeddingError ? ` Note: ${res.embeddingError}` : ''
        }`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSyncing(false);
    }
  };

  const handleClearHistory = async () => {
    if (!window.confirm('Clear your Owner Query Desk chat history for this store?')) return;
    try {
      await apiRequest('/api/owner/query-desk/history', { method: 'DELETE' });
      setMessages([]);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Owner Query Desk</h1>
          <p className="text-sm text-slate-500">
            Ask operational questions in plain English — powered by exact MongoDB queries, Forecasting &amp; Atlas Vector Search RAG
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncRag}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Syncing RAG...' : 'Sync & Embed Knowledge Base'}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearHistory}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {/* Honest RAG & Atlas Vector Search Status Card */}
      {ragStatus && (
        <div
          className={`rounded-2xl border p-4 text-xs ${
            ragStatus.available
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
              : 'border-amber-200 bg-amber-50/70 text-amber-900'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold">
              {ragStatus.available ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-600" />
              )}
              <span>
                RAG Vector Search Status:{' '}
                {ragStatus.available
                  ? `Active (${ragStatus.vectorIndexName} · ${ragStatus.embeddedDocuments}/${ragStatus.totalDocuments} docs embedded)`
                  : `Unavailable (${ragStatus.totalDocuments} text docs indexed, ${ragStatus.embeddedDocuments} embedded)`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowIndexHelp((v) => !v)}
              className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
            >
              Atlas Vector Index Config
              {showIndexHelp ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
          {ragStatus.reason && <p className="mt-1.5 text-[11px]">{ragStatus.reason}</p>}
          {showIndexHelp && ragStatus.recommendedIndex && (
            <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-900 p-3 text-[11px] text-slate-100">
              {JSON.stringify(ragStatus.recommendedIndex, null, 2)}
            </pre>
          )}
        </div>
      )}

      {syncMsg && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs font-medium text-indigo-800">
          {syncMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Suggested Questions */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((sq) => (
          <button
            key={sq}
            type="button"
            disabled={asking}
            onClick={() => handleAsk(sq)}
            className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm transition hover:bg-indigo-50 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="h-3 w-3" />
            {sq}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm flex flex-col h-[520px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading ? (
            <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center text-slate-500">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <Bot className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-bold text-slate-900">Ask Your Operations Copilot</h3>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                Click any suggested question above or type your own. Exact numbers come from MongoDB &amp; Moving Average calculations, and historical context comes from RAG.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isOwner = msg.role === 'owner';
              return (
                <div
                  key={msg._id}
                  className={`flex ${isOwner ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-3xl rounded-2xl p-4 text-sm ${
                      isOwner
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    {!isOwner && (
                      <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                          <Bot className="h-3.5 w-3.5" />
                          Main Orchestrator
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            msg.isDemoMode
                              ? 'bg-violet-100 text-violet-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {msg.isDemoMode ? 'Demo Mode Summary' : 'Gemini Synthesized'}
                        </span>
                        {msg.ragStatus?.usedAtlasVectorSearch && (
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                            Atlas Vector RAG ({msg.ragStatus.retrievedCount} docs)
                          </span>
                        )}
                      </div>
                    )}

                    <div className="whitespace-pre-line leading-relaxed">{msg.content}</div>

                    {/* Data Sources & RAG Sources Used */}
                    {!isOwner && msg.sources?.length > 0 && (
                      <div className="mt-3 border-t border-slate-200/80 pt-2.5 space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          Sources Used
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {(msg.dataSourcesUsed || []).map((ds, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                            >
                              <Database className="h-2.5 w-2.5 text-indigo-500" />
                              {ds}
                            </span>
                          ))}
                        </div>
                        <div className="space-y-1.5">
                          {msg.sources.map((src, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg bg-white border border-slate-200 p-2 text-[11px]"
                            >
                              <div className="flex items-center justify-between font-semibold text-slate-800">
                                <span className="inline-flex items-center gap-1">
                                  <FileText className="h-3 w-3 text-indigo-500" />
                                  {src.title}
                                </span>
                                {src.score !== null && src.score !== undefined && (
                                  <span className="text-[10px] font-mono text-blue-600">
                                    score: {src.score}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-slate-500">{src.snippet}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {asking && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-semibold text-indigo-700 animate-pulse">
                Main Orchestrator querying MongoDB, Forecasting &amp; RAG...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="border-t border-slate-200 bg-slate-50 p-3 flex gap-2.5"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about top products, stockout risks, restocking, sales drops, or opportunities..."
            className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
