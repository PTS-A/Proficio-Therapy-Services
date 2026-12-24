import React, { useState, useEffect, useCallback } from 'react';
import { useCredentialing } from '../../context/CredentialingContext';
import { isDeveloper, isSuperAdmin } from '../../utils/rbac';
import { formatDateTimeMMDDYYYY } from '../../utils/dateFormat';
import { realtimeClient } from '../../services/realtimeClient';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  FileText,
  Mail,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  Terminal,
  UserX,
  X,
} from 'lucide-react';

interface DevSystemAlertItem {
  id: string;
  category: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  actorEmail?: string;
  actorName?: string;
  path?: string;
  timestamp: string;
  read: boolean;
  emailStatus: 'sent' | 'simulated' | 'cooldown_skipped' | 'disabled' | 'failed';
  emailError?: string;
}

interface DevAlertConfigSummary {
  enabled: boolean;
  recipients: string[];
  cooldownMinutes: number;
}

interface MessengerNotifItem {
  id: string;
  recipientEmail: string;
  conversationId: string;
  conversationName: string;
  conversationType: 'direct' | 'group';
  senderEmail: string;
  senderName: string;
  preview: string;
  timestamp: string;
  read: boolean;
}

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectRecord: (recordId: string) => void;
  onSelectProvider: (providerId: string) => void;
  onOpenObservability?: () => void;
  onOpenConversation?: (conversationId: string) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  CRITICAL_ERROR: 'Server Error',
  FAILED_LOGIN: 'Security / Login',
  ACCESS_CHANGE: 'Access / Role',
  SYSTEM_MUTATION: 'System Change',
  JOB_FAILURE: 'Job Failure',
  MIGRATION: 'Schema Migration',
};

const EMAIL_STATUS_LABELS: Record<
  DevSystemAlertItem['emailStatus'],
  { label: string; className: string }
> = {
  sent: { label: 'Email Sent', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  simulated: { label: 'Email Simulated', className: 'bg-sky-50 text-sky-700 border-sky-200' },
  cooldown_skipped: {
    label: 'Dedup Cooldown',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  disabled: { label: 'Email Off', className: 'bg-slate-100 text-slate-500 border-slate-200' },
  failed: { label: 'Email Failed', className: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  onSelectRecord,
  onSelectProvider,
  onOpenObservability,
  onOpenConversation,
}) => {
  const { notifications, markNotificationRead, markAllNotificationsRead, currentAccount } =
    useCredentialing();

  const canSeeDevAlerts =
    isDeveloper(currentAccount) ||
    currentAccount?.canAccessDev === true ||
    isSuperAdmin(currentAccount);

  const myEmail = (currentAccount?.email || '').trim().toLowerCase();
  const [activeTab, setActiveTab] = useState<'credentialing' | 'messages' | 'system'>('credentialing');
  const [msgNotifs, setMsgNotifs] = useState<MessengerNotifItem[]>([]);
  const [msgUnreadCount, setMsgUnreadCount] = useState(0);
  const [devAlerts, setDevAlerts] = useState<DevSystemAlertItem[]>([]);
  const [devUnreadCount, setDevUnreadCount] = useState(0);
  const [devConfig, setDevConfig] = useState<DevAlertConfigSummary | null>(null);
  const [loadingDev, setLoadingDev] = useState(false);
  const [devError, setDevError] = useState<string | null>(null);

  const fetchMsgNotifs = useCallback(async () => {
    if (!myEmail) return;
    try {
      const res = await fetch(`/api/messenger/notifications?email=${encodeURIComponent(myEmail)}`);
      const data = await res.json();
      if (data?.success) {
        setMsgNotifs(Array.isArray(data.notifications) ? data.notifications : []);
        setMsgUnreadCount(Number(data.unreadCount) || 0);
      }
    } catch {
      // ignore
    }
  }, [myEmail]);

  useEffect(() => {
    if (isOpen && myEmail) void fetchMsgNotifs();
  }, [isOpen, myEmail, fetchMsgNotifs]);

  useEffect(() => {
    const off = realtimeClient.on('notification:created', (n: MessengerNotifItem) => {
      if (n.recipientEmail?.toLowerCase() !== myEmail) return;
      setMsgNotifs((prev) => (prev.some((x) => x.id === n.id) ? prev : [n, ...prev]));
      setMsgUnreadCount((prev) => prev + 1);
    });
    return () => off();
  }, [myEmail]);

  const handleMarkMsgNotifRead = async (notificationId?: string) => {
    if (!myEmail) return;
    await fetch('/api/messenger/notifications/mark-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(notificationId ? { email: myEmail, notificationId } : { email: myEmail }),
    }).catch(() => {});
    setMsgNotifs((prev) =>
      prev.map((n) => (!notificationId || n.id === notificationId ? { ...n, read: true } : n))
    );
    setMsgUnreadCount((prev) =>
      notificationId ? Math.max(0, prev - (msgNotifs.find((x) => x.id === notificationId && !x.read) ? 1 : 0)) : 0
    );
  };

  const fetchDevAlerts = useCallback(async () => {
    if (!canSeeDevAlerts) return;
    setLoadingDev(true);
    setDevError(null);
    try {
      const res = await fetch('/api/dev/observability/alerts');
      const data = await res.json();
      if (data?.success) {
        setDevAlerts(Array.isArray(data.alerts) ? data.alerts : []);
        setDevUnreadCount(typeof data.unreadCount === 'number' ? data.unreadCount : 0);
        if (data.config) {
          setDevConfig({
            enabled: Boolean(data.config.enabled),
            recipients: Array.isArray(data.config.recipients) ? data.config.recipients : [],
            cooldownMinutes: Number(data.config.cooldownMinutes) || 15,
          });
        }
      } else {
        setDevError(data?.error || 'Could not load system alerts');
      }
    } catch (err: any) {
      setDevError(err?.message || 'Network error loading system alerts');
    } finally {
      setLoadingDev(false);
    }
  }, [canSeeDevAlerts]);

  useEffect(() => {
    if (isOpen && canSeeDevAlerts) {
      void fetchDevAlerts();
    }
  }, [isOpen, canSeeDevAlerts, fetchDevAlerts]);

  const handleMarkDevAlertRead = async (alertId?: string) => {
    try {
      const res = await fetch('/api/dev/observability/alerts/mark-read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(alertId ? { alertId } : {}),
      });
      if (res.ok) {
        setDevAlerts((prev) =>
          prev.map((a) => (!alertId || a.id === alertId ? { ...a, read: true } : a))
        );
        setDevUnreadCount((prev) =>
          alertId ? Math.max(0, prev - (devAlerts.find((a) => a.id === alertId && !a.read) ? 1 : 0)) : 0
        );
      }
    } catch {
      // Keep current state if request fails
    }
  };

  if (!isOpen) return null;

  const credUnreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col">
          {/* Header */}
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center space-x-2">
              {activeTab === 'system' ? (
                <Terminal className="w-5 h-5 text-purple-400" />
              ) : (
                <Bell className="w-5 h-5 text-sky-400" />
              )}
              <h2 className="text-base font-bold">
                {activeTab === 'system'
                  ? 'System Alerts (Dev)'
                  : 'Credentialing Alerts & SLA Center'}
              </h2>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close notifications"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Tab Switcher */}
          <div className="px-3 pt-2.5 bg-slate-900 border-b border-slate-800 flex items-center gap-1">
            <button
              onClick={() => setActiveTab('credentialing')}
              className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-t-lg transition-colors cursor-pointer ${
                activeTab === 'credentialing'
                  ? 'bg-slate-50 text-slate-900'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Alerts</span>
              {credUnreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold tabular-nums rounded bg-sky-100 text-sky-800">
                  {credUnreadCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('messages')}
              className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-t-lg transition-colors cursor-pointer ${
                activeTab === 'messages'
                  ? 'bg-slate-50 text-slate-900'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Messages</span>
              {msgUnreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold tabular-nums rounded bg-[#2B4C9D] text-white">
                  {msgUnreadCount}
                </span>
              )}
            </button>
            {canSeeDevAlerts && (
              <button
                onClick={() => setActiveTab('system')}
                className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-t-lg transition-colors cursor-pointer ${
                  activeTab === 'system'
                    ? 'bg-slate-50 text-slate-900'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Dev</span>
                {devUnreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold tabular-nums rounded bg-rose-100 text-rose-800">
                    {devUnreadCount}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Action strip */}
          {activeTab === 'credentialing' ? (
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span>{credUnreadCount} unread notification(s)</span>
              <button
                onClick={markAllNotificationsRead}
                className="text-sky-600 hover:text-sky-800 font-semibold flex items-center space-x-1 cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all as read</span>
              </button>
            </div>
          ) : activeTab === 'messages' ? (
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span className="tabular-nums font-medium">{msgUnreadCount} unread message(s)</span>
              <button
                onClick={() => void handleMarkMsgNotifRead()}
                disabled={msgUnreadCount === 0}
                className="text-[#2B4C9D] hover:text-sky-900 disabled:text-slate-400 font-semibold flex items-center space-x-1 cursor-pointer disabled:cursor-not-allowed"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            </div>
          ) : (
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="tabular-nums font-medium">
                  {devUnreadCount} unread system alert(s)
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => void fetchDevAlerts()}
                    className="text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
                    title="Refresh system alerts"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingDev ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    onClick={() => void handleMarkDevAlertRead()}
                    disabled={devUnreadCount === 0}
                    className="text-purple-700 hover:text-purple-900 disabled:text-slate-400 font-semibold flex items-center space-x-1 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                </div>
              </div>
              {devConfig && (
                <div className="flex items-center justify-between gap-2 text-[11px] bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-600">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Mail className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                    <span className="truncate">
                      {devConfig.enabled
                        ? `Auto-email: ${devConfig.recipients.join(', ') || 'None configured'}`
                        : 'Auto-email alerts paused'}
                    </span>
                  </div>
                  {onOpenObservability && (
                    <button
                      onClick={() => {
                        onOpenObservability();
                        onClose();
                      }}
                      className="text-purple-700 hover:text-purple-900 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Configure
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Content List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {activeTab === 'credentialing' ? (
              notifications.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  <Check className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
                  <p>No active alerts. All credentialing tasks and follow-ups are up to date.</p>
                </div>
              ) : (
                notifications.map((notif) => {
                  const getSeverityStyle = () => {
                    switch (notif.severity) {
                      case 'error':
                        return 'bg-rose-50 border-rose-200 text-rose-900';
                      case 'warning':
                        return 'bg-amber-50 border-amber-200 text-amber-900';
                      case 'success':
                        return 'bg-emerald-50 border-emerald-200 text-emerald-900';
                      default:
                        return 'bg-sky-50 border-sky-200 text-sky-900';
                    }
                  };

                  const getIcon = () => {
                    switch (notif.type) {
                      case 'OVERDUE_FOLLOWUP':
                      case 'ESCALATION':
                        return <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />;
                      case 'LICENSE_EXPIRING':
                        return <UserX className="w-5 h-5 text-amber-600 shrink-0" />;
                      case 'CAQH_ATTESTATION':
                        return <Clock className="w-5 h-5 text-amber-600 shrink-0" />;
                      case 'LINKING_PENDING':
                        return <AlertCircle className="w-5 h-5 text-sky-600 shrink-0" />;
                      default:
                        return <FileText className="w-5 h-5 text-slate-500 shrink-0" />;
                    }
                  };

                  return (
                    <div
                      key={notif.id}
                      className={`p-3.5 rounded-xl border transition-all ${getSeverityStyle()} ${
                        notif.isRead ? 'opacity-70 bg-white border-slate-200 text-slate-700' : 'shadow-xs'
                      }`}
                    >
                      <div className="flex items-start space-x-3">
                        {getIcon()}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-bold truncate">{notif.title}</h4>
                            <span className="text-[10px] text-slate-500 shrink-0">{notif.timestamp}</span>
                          </div>
                          <p className="text-xs mt-1 text-slate-700 leading-relaxed">{notif.message}</p>

                          <div className="mt-2.5 flex items-center space-x-2 pt-2 border-t border-slate-200/60">
                            {notif.recordId && (
                              <button
                                onClick={() => {
                                  onSelectRecord(notif.recordId!);
                                  markNotificationRead(notif.id);
                                  onClose();
                                }}
                                className="text-xs font-semibold text-sky-700 hover:text-sky-900 flex items-center space-x-1 cursor-pointer"
                              >
                                <span>View Application ({notif.recordId})</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            )}
                            {notif.providerId && !notif.recordId && (
                              <button
                                onClick={() => {
                                  onSelectProvider(notif.providerId!);
                                  markNotificationRead(notif.id);
                                  onClose();
                                }}
                                className="text-xs font-semibold text-sky-700 hover:text-sky-900 flex items-center space-x-1 cursor-pointer"
                              >
                                <span>View Staff Profile</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            )}

                            <div className="flex-1" />

                            {!notif.isRead && (
                              <button
                                onClick={() => markNotificationRead(notif.id)}
                                className="text-[11px] text-slate-500 hover:text-slate-900 font-medium cursor-pointer"
                              >
                                Mark Read
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            ) : activeTab === 'messages' ? (
              msgNotifs.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  <MessageSquare className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                  <p>No message notifications yet.</p>
                </div>
              ) : (
                msgNotifs.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-xl border transition-all ${
                      m.read ? 'bg-white border-slate-200 opacity-75' : 'bg-sky-50/70 border-sky-200 shadow-xs'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[#2B4C9D] text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                        {m.senderName.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {m.conversationType === 'group' ? `${m.senderName} in ${m.conversationName}` : m.senderName}
                          </span>
                          {!m.read && <span className="w-2 h-2 rounded-full bg-[#2B4C9D] shrink-0" />}
                        </div>
                        <p className="text-xs text-slate-700 mt-0.5 line-clamp-2">{m.preview}</p>
                        <div className="mt-2 pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                          <button
                            onClick={() => {
                              void handleMarkMsgNotifRead(m.id);
                              onOpenConversation?.(m.conversationId);
                              onClose();
                            }}
                            className="text-xs font-semibold text-[#2B4C9D] hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <span>Open Conversation</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                          <span className="text-[10px] text-slate-500 tabular-nums">
                            {formatDateTimeMMDDYYYY(m.timestamp)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )
            ) : loadingDev && devAlerts.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-xs">
                <RefreshCw className="w-6 h-6 mx-auto animate-spin text-purple-500 mb-2" />
                <p>Loading system alerts...</p>
              </div>
            ) : devError ? (
              <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs">
                {devError}
              </div>
            ) : devAlerts.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-sm">
                <Check className="w-8 h-8 mx-auto text-emerald-500 mb-2" />
                <p>No major system alerts recorded yet.</p>
                <p className="text-xs mt-1 text-slate-400">
                  Critical errors, failed sign-ins, migrations, and major changes appear here and email the developer.
                </p>
              </div>
            ) : (
              devAlerts.map((alert) => {
                const emailBadge = EMAIL_STATUS_LABELS[alert.emailStatus] || EMAIL_STATUS_LABELS.disabled;
                const severityBorder =
                  alert.severity === 'critical'
                    ? 'border-rose-200 bg-rose-50/70'
                    : alert.severity === 'warning'
                    ? 'border-amber-200 bg-amber-50/70'
                    : 'border-slate-200 bg-slate-50/70';
                const severityIcon =
                  alert.severity === 'critical' ? (
                    <ShieldAlert className="w-4.5 h-4.5 text-rose-600 shrink-0 mt-0.5" />
                  ) : alert.severity === 'warning' ? (
                    <AlertCircle className="w-4.5 h-4.5 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <Terminal className="w-4.5 h-4.5 text-purple-600 shrink-0 mt-0.5" />
                  );

                return (
                  <div
                    key={alert.id}
                    className={`p-3.5 rounded-xl border transition-all ${
                      alert.read ? 'bg-white border-slate-200 opacity-75' : `${severityBorder} shadow-xs`
                    }`}
                  >
                    <div className="flex items-start space-x-2.5">
                      {severityIcon}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              {CATEGORY_LABELS[alert.category] || alert.category}
                            </span>
                            <h4 className="text-xs font-bold text-slate-900 leading-snug">
                              {alert.title}
                            </h4>
                          </div>
                          {!alert.read && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0 mt-1" />
                          )}
                        </div>

                        <p className="text-xs mt-1 text-slate-700 leading-relaxed break-words">
                          {alert.message}
                        </p>

                        {(alert.actorEmail || alert.actorName || alert.path) && (
                          <div className="mt-1.5 text-[10px] font-mono text-slate-500 truncate">
                            {alert.actorName || alert.actorEmail
                              ? `Actor: ${alert.actorName || alert.actorEmail}`
                              : ''}
                            {(alert.actorName || alert.actorEmail) && alert.path ? ' · ' : ''}
                            {alert.path ? alert.path : ''}
                          </div>
                        )}

                        <div className="mt-2.5 pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border ${emailBadge.className}`}
                              title={alert.emailError || undefined}
                            >
                              <Mail className="w-2.5 h-2.5" />
                              {emailBadge.label}
                            </span>
                            <span className="text-[10px] text-slate-500 tabular-nums">
                              {formatDateTimeMMDDYYYY(alert.timestamp, alert.timestamp)}
                            </span>
                          </div>

                          {!alert.read && (
                            <button
                              onClick={() => void handleMarkDevAlertRead(alert.id)}
                              className="text-[11px] text-purple-700 hover:text-purple-900 font-semibold cursor-pointer"
                            >
                              Mark Read
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
