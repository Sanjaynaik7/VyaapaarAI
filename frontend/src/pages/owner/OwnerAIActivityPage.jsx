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
          <h1 className="text-2xl font-extrabold text-charcoal">AI Activity Centre</h1>
          <p className="text-sm text-muted-sage">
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
                  ? 'bg-forest text-ivory'
                  : 'border border-beige-border bg-ivory text-muted-sage hover:text-charcoal'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      {/* Live Agent & Status Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-sage/35 bg-ivory p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-forest">
              Active Agent
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                activeAgentState.isWorking
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-cream text-muted-sage'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  activeAgentState.isWorking ? 'bg-emerald-500 animate-pulse' : 'bg-muted-sage'
                }`}
              />
              {activeAgentState.isWorking ? 'Working' : 'Standby'}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Cpu className="h-5 w-5 text-forest shrink-0" />
            <p className="text-sm font-extrabold text-charcoal">{activeAgentState.currentAgent}</p>
          </div>
          <p className="mt-1 text-xs text-muted-sage line-clamp-2">{activeAgentState.currentTask}</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-ivory p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
              Pending Owner Approvals
            </span>
            <CheckSquare className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-charcoal">
            {pendingApprovals.totalPendingCount}
          </p>
          <div className="mt-1 flex items-center justify-between text-xs text-muted-sage">
            <span>
              {pendingApprovals.pendingQuotations.length} quote(s),{' '}
              {pendingApprovals.shortageWorkflows.length} shortage(s)
            </span>
            <Link
              to="/owner/approvals"
              className="inline-flex items-center gap-1 font-semibold text-forest hover:underline"
            >
              Review <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-ivory p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-700">
              Errors &amp; Recovery Status
            </span>
            <AlertCircle className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-charcoal">
            {recoveryQueue.totalErrorsCount}
          </p>
          <p className="mt-1 text-xs text-muted-sage">
            {recoveryQueue.totalErrorsCount === 0
              ? 'All workflows and notifications healthy'
              : `${recoveryQueue.failedWorkflows.length} workflow(s), ${recoveryQueue.failedNotifications.length} notification(s) recoverable`}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-sage/35 bg-pale-sage/60 p-3.5 text-xs font-medium text-forest">
          {feedback}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Live Activity Feed */}
        <div className="lg:col-span-7 rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-beige-border pb-3">
            <h2 className="flex items-center gap-2 text-base font-bold text-charcoal">
              <Activity className="h-4 w-4 text-forest" />
              Completed Actions &amp; Live Agent Timeline
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Real-Time Socket.IO
            </span>
          </div>

          {loading ? (
            <div className="mt-4 h-48 animate-pulse rounded-xl bg-pale-sage/50" />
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
                        : 'bg-pale-sage text-forest border-sage/30';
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
                    className="rounded-xl border border-beige-border p-3.5 transition hover:border-sage"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeCls}`}
                      >
                        <Icon className="h-3 w-3" />
                        {act.agentName}
                      </span>
                      <div className="flex items-center gap-2 text-[11px] text-muted-sage">
                        {act.isDemoMode && (
                          <span className="rounded bg-coral/15 px-1.5 py-0.5 text-[10px] font-semibold text-charcoal">
                            Demo Mode
                          </span>
                        )}
                        <span>{new Date(act.createdAt).toLocaleTimeString()}</span>
                      </div>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-charcoal">{act.title}</p>
                    {act.description && (
                      <p className="mt-0.5 text-xs text-muted-sage">{act.description}</p>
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
                <Link to="/owner/approvals" className="text-xs font-semibold text-forest hover:underline">
                  Open Approval Centre
                </Link>
              </div>
              <div className="mt-3 space-y-2">
                {pendingApprovals.pendingQuotations.map((q) => (
                  <div key={q._id} className="flex items-center justify-between rounded-xl bg-ivory p-2.5 text-xs border border-amber-200">
                    <div>
                      <p className="font-bold text-charcoal">{q.quotationNumber}</p>
                      <p className="text-muted-sage">{q.customerName}</p>
                    </div>
                    <span className="font-bold text-forest">{formatINR(q.totalAmount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-charcoal">
              <Clock className="h-4 w-4 text-sage" />
              Workflow Status
            </h2>
            <div className="mt-4 space-y-2.5 max-h-72 overflow-y-auto">
              {workflows.map((wf) => (
                <div key={wf._id} className="rounded-xl border border-beige-border bg-cream/60 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-charcoal">
                      {wf.enquiryId?.customerName || 'Customer'}
                    </span>
                    <span className="rounded-full bg-pale-sage px-2 py-0.5 text-[10px] font-bold uppercase text-forest">
                      {wf.currentStep.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-sage line-clamp-1">{wf.enquiryId?.rawMessage}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-muted-sage">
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
                      className="mt-2 inline-flex items-center gap-1 rounded-lg bg-forest px-2.5 py-1 text-[11px] font-semibold text-ivory hover:bg-emerald-hover cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Retry Workflow
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-beige-border bg-ivory p-5 shadow-sm">
            <h2 className="text-base font-bold text-charcoal">Notification &amp; Delivery Status</h2>
            <div className="mt-3 space-y-2.5 max-h-64 overflow-y-auto">
              {notifications.map((n) => (
                <div key={n._id} className="rounded-xl border border-beige-border p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-charcoal">{n.subject}</span>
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
                  <p className="mt-1 text-muted-sage">{n.message}</p>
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
