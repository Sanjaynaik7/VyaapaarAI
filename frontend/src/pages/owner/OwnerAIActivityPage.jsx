import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bot,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Cpu,
  CheckSquare,
  ArrowRight,
} from 'lucide-react';
import { apiRequest, formatDurationMs, formatINR } from '../../lib/api';
import { getSocket } from '../../lib/socket';

export default function OwnerAIActivityPage() {
  const [activities, setActivities] = useState([]);
  const [workflows, setWorkflows] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState({
    pendingQuotations: [],
    shortageWorkflows: [],
    totalPendingCount: 0,
  });
  const [recoveryQueue, setRecoveryQueue] = useState({
    failedWorkflows: [],
    failedNotifications: [],
    totalErrorsCount: 0,
  });
  const [activeAgentState, setActiveAgentState] = useState({
    isWorking: false,
    currentAgent: 'Idle (Standby)',
    currentTask: 'Waiting for new enquiries or owner queries',
  });
  const [severityFilter, setSeverityFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  const loadActivities = async () => {
    try {
      const res = await apiRequest('/api/owner/activities');
      setActivities(res.activities || []);
      setWorkflows(res.workflows || []);
      setNotifications(res.notifications || []);
      if (res.pendingApprovals) setPendingApprovals(res.pendingApprovals);
      if (res.recoveryQueue) setRecoveryQueue(res.recoveryQueue);
      if (res.activeAgentState) setActiveAgentState(res.activeAgentState);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadActivities();
    const socket = getSocket();

    const onActivity = (act) => {
      setActivities((prev) => {
        if (prev.some((p) => p._id === act._id)) return prev;
        return [act, ...prev].slice(0, 80);
      });
      if (act.eventType === 'agent_started') {
        setActiveAgentState({
          isWorking: true,
          currentAgent: act.agentName,
          currentTask: act.title,
        });
      } else if (['agent_completed', 'error', 'waiting_owner_approval'].includes(act.eventType)) {
        loadActivities();
      }
    };
    const onWorkflow = () => loadActivities();

    socket.on('ai_activity', onActivity);
    socket.on('workflow_update', onWorkflow);
    return () => {
      socket.off('ai_activity', onActivity);
      socket.off('workflow_update', onWorkflow);
    };
  }, []);

  const handleRetryNotification = async (id) => {
    setFeedback('');
    try {
      const res = await apiRequest(`/api/owner/notifications/${id}/retry`, { method: 'POST' });
      setFeedback(
        res.success
          ? 'Notification delivered on retry without recreating the order!'
          : `Retry failed: ${res.error}`
      );
      await loadActivities();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const handleRetryWorkflow = async (id) => {
    setFeedback('');
    try {
      await apiRequest(`/api/owner/workflows/${id}/retry`, { method: 'POST' });
      setFeedback('Workflow resumed safely from preserved state.');
      await loadActivities();
    } catch (err) {
      setFeedback(err.message);
    }
  };

  const filteredActivities =
    severityFilter === 'all'
      ? activities
      : activities.filter((a) => a.severity === severityFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">AI Activity Centre</h1>
          <p className="text-sm text-slate-500">
            Real-time Socket.IO monitor of active agents, workflow status, approvals, and error recovery
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {['all', 'info', 'success', 'warning', 'error'].map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`rounded-full px-3 py-1 text-xs font-semibold capitalize cursor-pointer ${
                severityFilter === sev
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {/* Live Agent & Status Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Active Agent
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                activeAgentState.isWorking
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  activeAgentState.isWorking ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              {activeAgentState.isWorking ? 'Working' : 'Standby'}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Cpu className="h-5 w-5 text-indigo-600 shrink-0" />
            <p className="text-sm font-extrabold text-slate-900">{activeAgentState.currentAgent}</p>
          </div>
          <p className="mt-1 text-xs text-slate-600 line-clamp-2">{activeAgentState.currentTask}</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
              Pending Owner Approvals
            </span>
            <CheckSquare className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {pendingApprovals.totalPendingCount}
          </p>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-600">
            <span>
              {pendingApprovals.pendingQuotations.length} quote(s),{' '}
              {pendingApprovals.shortageWorkflows.length} shortage(s)
            </span>
            <Link
              to="/owner/approvals"
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
            >
              Review <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-700">
              Errors &amp; Recovery Status
            </span>
            <AlertCircle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {recoveryQueue.totalErrorsCount}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {recoveryQueue.totalErrorsCount === 0
              ? 'All workflows and notifications healthy'
              : `${recoveryQueue.failedWorkflows.length} workflow(s), ${recoveryQueue.failedNotifications.length} notification(s) recoverable`}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3.5 text-xs font-medium text-indigo-800">
          {feedback}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Live Activity Feed */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Activity className="h-4 w-4 text-indigo-600" />
              Completed Actions &amp; Live Agent Timeline
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Real-Time Socket.IO
            </span>
          </div>

          {loading ? (
            <div className="mt-4 h-48 animate-pulse rounded-xl bg-slate-100" />
          ) : (
            <div className="mt-4 space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {filteredActivities.map((act) => {
                const badgeCls =
                  act.severity === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : act.severity === 'warning'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : act.severity === 'error'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200';
                const Icon =
                  act.severity === 'success'
                    ? CheckCircle2
                    : act.severity === 'warning'
                      ? AlertTriangle
                      : act.severity === 'error'
                        ? AlertCircle
                        : Bot;

                return (
                  <div
                    key={act._id}
                    className="rounded-xl border border-slate-200 p-3.5 transition hover:border-indigo-200"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeCls}`}
                      >
                        <Icon className="h-3 w-3" />
                        {act.agentName}
                      </span>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        {act.isDemoMode && (
                          <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                            Demo Mode
                          </span>
                        )}
                        <span>{new Date(act.createdAt).toLocaleTimeString()}</span>
                      </div>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">{act.title}</p>
                    {act.description && (
                      <p className="mt-0.5 text-xs text-slate-600">{act.description}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Pending Approvals, Workflows & Notifications */}
        <div className="lg:col-span-5 space-y-6">
          {pendingApprovals.pendingQuotations.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-amber-900">Pending Owner Approvals</h2>
                <Link to="/owner/approvals" className="text-xs font-semibold text-indigo-600 hover:underline">
                  Open Approval Centre
                </Link>
              </div>
              <div className="mt-3 space-y-2">
                {pendingApprovals.pendingQuotations.map((q) => (
                  <div key={q._id} className="flex items-center justify-between rounded-xl bg-white p-2.5 text-xs border border-amber-100">
                    <div>
                      <p className="font-bold text-slate-900">{q.quotationNumber}</p>
                      <p className="text-slate-500">{q.customerName}</p>
                    </div>
                    <span className="font-bold text-indigo-600">{formatINR(q.totalAmount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Clock className="h-4 w-4 text-violet-600" />
              Workflow Status
            </h2>
            <div className="mt-4 space-y-2.5 max-h-72 overflow-y-auto">
              {workflows.map((wf) => (
                <div key={wf._id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {wf.enquiryId?.customerName || 'Customer'}
                    </span>
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                      {wf.currentStep.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-500 line-clamp-1">{wf.enquiryId?.rawMessage}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                    <span>Status: {wf.status}</span>
                    {wf.timeSavedMs > 0 && (
                      <span className="font-semibold text-emerald-700">
                        Saved {formatDurationMs(wf.timeSavedMs)}
                      </span>
                    )}
                  </div>
                  {wf.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => handleRetryWorkflow(wf._id)}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Retry Workflow
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Notification &amp; Delivery Status</h2>
            <div className="mt-3 space-y-2.5 max-h-64 overflow-y-auto">
              {notifications.map((n) => (
                <div key={n._id} className="rounded-xl border border-slate-100 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{n.subject}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        n.status === 'sent'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {n.status} ({n.attempts}x)
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{n.message}</p>
                  {n.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() => handleRetryNotification(n._id)}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Retry Notification Only
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
