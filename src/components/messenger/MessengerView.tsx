import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  CheckCheck,
  Mail,
  MessageSquare,
  Plus,
  Search,
  Send,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCredentialing } from '../../context/CredentialingContext';
import { realtimeClient } from '../../services/realtimeClient';
import { formatDateTimeMMDDYYYY } from '../../utils/dateFormat';

interface Member {
  email: string;
  name: string;
  role?: string;
}

interface Conversation {
  id: string;
  type: 'direct' | 'group';
  name: string;
  participants: Member[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastMessageText?: string;
  lastMessageSender?: string;
  lastMessageAt?: string;
  unreadCount?: number;
}

interface ChatMessage {
  id: string;
  conversationId: string;
  senderEmail: string;
  senderName: string;
  text: string;
  timestamp: string;
  readBy: string[];
  emailNotified?: boolean;
}

interface PendingEmailPrompt {
  conversationId: string;
  messageId: string;
  recipientNames: string[];
  recipientEmails: string[];
  isGroup: boolean;
  groupName?: string;
}

interface MessengerViewProps {
  initialConversationId?: string | null;
  onConversationOpened?: () => void;
}

export const MessengerView: React.FC<MessengerViewProps> = ({
  initialConversationId,
  onConversationOpened,
}) => {
  const { currentAccount, accounts, addToast } = useCredentialing();
  const myEmail = (currentAccount?.email || '').trim().toLowerCase();
  const myName = currentAccount?.name || myEmail;
  const myRole = currentAccount?.systemRole || 'Staff';

  const [employees, setEmployees] = useState<Member[]>([]);
  const [onlineEmails, setOnlineEmails] = useState<Set<string>>(new Set());
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId || null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingConv, setLoadingConv] = useState(true);
  const [wsConnected, setWsConnected] = useState(realtimeClient.isConnected);

  // Modals
  const [showNewChat, setShowNewChat] = useState(false);
  const [newChatMode, setNewChatMode] = useState<'direct' | 'group'>('direct');
  const [groupName, setGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [showAddMembers, setShowAddMembers] = useState(false);

  // Post-send email notification confirmation prompt
  const [emailPrompt, setEmailPrompt] = useState<PendingEmailPrompt | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const selectedIdRef = useRef<string | null>(selectedId);
  selectedIdRef.current = selectedId;

  const mergeEmployeesWithAccounts = useCallback(
    (serverList: Member[]) => {
      const map = new Map<string, Member>();
      for (const e of serverList) {
        const em = (e.email || '').trim().toLowerCase();
        if (em) map.set(em, { email: em, name: e.name || em, role: e.role || 'Staff' });
      }
      for (const acc of accounts || []) {
        const em = (acc.email || '').trim().toLowerCase();
        if (!em || map.has(em)) continue;
        if (acc.status === 'DISABLED') continue;
        map.set(em, {
          email: em,
          name: acc.name || em,
          role: acc.systemRole || 'Staff',
        });
      }
      return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    },
    [accounts]
  );

  const loadInitial = useCallback(async () => {
    if (!myEmail) return;
    setLoadingConv(true);
    try {
      const [empRes, convRes] = await Promise.all([
        fetch('/api/messenger/employees').then((r) => r.json()).catch(() => null),
        fetch(`/api/messenger/conversations?email=${encodeURIComponent(myEmail)}`)
          .then((r) => r.json())
          .catch(() => null),
      ]);
      if (empRes?.success) {
        setEmployees(mergeEmployeesWithAccounts(empRes.employees || []));
        const online = new Set<string>(
          (empRes.onlineUsers || []).map((u: any) => String(u.email || '').toLowerCase())
        );
        setOnlineEmails(online);
      } else {
        setEmployees(mergeEmployeesWithAccounts([]));
      }
      if (convRes?.success && Array.isArray(convRes.conversations)) {
        setConversations(convRes.conversations);
        if (!selectedIdRef.current && convRes.conversations.length > 0) {
          setSelectedId(initialConversationId || convRes.conversations[0].id);
        }
      }
    } finally {
      setLoadingConv(false);
    }
  }, [myEmail, mergeEmployeesWithAccounts, initialConversationId]);

  const loadMessages = useCallback(
    async (convId: string) => {
      if (!myEmail || !convId) return;
      try {
        const res = await fetch(
          `/api/messenger/conversations/${encodeURIComponent(convId)}/messages?email=${encodeURIComponent(myEmail)}`
        );
        const data = await res.json();
        if (data?.success) {
          setMessages(data.messages || []);
          // Mark read on server
          void fetch(`/api/messenger/conversations/${encodeURIComponent(convId)}/read`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: myEmail }),
          });
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
          );
        }
      } catch {
        // ignore
      }
    },
    [myEmail]
  );

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (initialConversationId) {
      setSelectedId(initialConversationId);
      onConversationOpened?.();
    }
  }, [initialConversationId, onConversationOpened]);

  useEffect(() => {
    if (selectedId) {
      void loadMessages(selectedId);
    } else {
      setMessages([]);
    }
  }, [selectedId, loadMessages]);

  // Real-time WebSocket event subscriptions (no polling!)
  useEffect(() => {
    const offConn = realtimeClient.on('connection:state', (p) => {
      setWsConnected(Boolean(p?.connected));
    });
    const offPresence = realtimeClient.on('presence:update', (p) => {
      const next = new Set<string>(
        (p?.onlineUsers || []).map((u: any) => String(u.email || '').toLowerCase())
      );
      setOnlineEmails(next);
    });
    const offConvNew = realtimeClient.on('conversation:created', (conv: Conversation) => {
      setConversations((prev) => {
        if (prev.some((c) => c.id === conv.id)) return prev;
        return [{ ...conv, unreadCount: 0 }, ...prev];
      });
    });
    const offConvUpd = realtimeClient.on('conversation:updated', (conv: Conversation) => {
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === conv.id);
        const mapped = exists
          ? prev.map((c) =>
              c.id === conv.id
                ? {
                    ...conv,
                    unreadCount: selectedIdRef.current === conv.id ? 0 : c.unreadCount || 0,
                  }
                : c
            )
          : [{ ...conv, unreadCount: 0 }, ...prev];
        return mapped.sort((a, b) =>
          (b.lastMessageAt || b.updatedAt).localeCompare(a.lastMessageAt || a.updatedAt)
        );
      });
    });
    const offMsg = realtimeClient.on('message:created', (msg: ChatMessage) => {
      if (msg.conversationId === selectedIdRef.current) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (msg.senderEmail.toLowerCase() !== myEmail) {
          void fetch(`/api/messenger/conversations/${encodeURIComponent(msg.conversationId)}/read`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: myEmail }),
          });
        }
      } else if (msg.senderEmail.toLowerCase() !== myEmail) {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === msg.conversationId ? { ...c, unreadCount: (c.unreadCount || 0) + 1 } : c
          )
        );
      }
    });

    return () => {
      offConn();
      offPresence();
      offConvNew();
      offConvUpd();
      offMsg();
    };
  }, [myEmail]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedId]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === selectedId) || null,
    [conversations, selectedId]
  );

  const getDisplayTitle = (conv: Conversation): string => {
    if (conv.type === 'group') return conv.name;
    const other = conv.participants.find((p) => p.email.toLowerCase() !== myEmail);
    return other?.name || other?.email || conv.name;
  };

  const getOtherEmail = (conv: Conversation): string => {
    const other = conv.participants.find((p) => p.email.toLowerCase() !== myEmail);
    return (other?.email || '').toLowerCase();
  };

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const title = getDisplayTitle(c).toLowerCase();
      return (
        title.includes(q) ||
        (c.lastMessageText || '').toLowerCase().includes(q) ||
        c.participants.some((p) => p.email.toLowerCase().includes(q) || p.name.toLowerCase().includes(q))
      );
    });
  }, [conversations, search, myEmail]);

  const selectablePeople = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (e.email === myEmail) return false;
      if (!q) return true;
      return e.name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q) || (e.role || '').toLowerCase().includes(q);
    });
  }, [employees, myEmail, peopleSearch]);

  const handleStartDirect = async (target: Member) => {
    try {
      const res = await fetch('/api/messenger/conversations/direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creator: { email: myEmail, name: myName, role: myRole },
          target,
        }),
      });
      const data = await res.json();
      if (data?.success && data.conversation) {
        setConversations((prev) =>
          prev.some((c) => c.id === data.conversation.id)
            ? prev
            : [{ ...data.conversation, unreadCount: 0 }, ...prev]
        );
        setSelectedId(data.conversation.id);
        setShowNewChat(false);
        setPeopleSearch('');
      } else {
        addToast(data?.error || 'Could not start conversation.', 'error');
      }
    } catch {
      addToast('Failed to start conversation.', 'error');
    }
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim()) {
      addToast('Please enter a group name.', 'error');
      return;
    }
    if (selectedMembers.length === 0) {
      addToast('Select at least one colleague.', 'error');
      return;
    }
    const members = selectedMembers
      .map((em) => employees.find((e) => e.email === em))
      .filter(Boolean) as Member[];

    try {
      const res = await fetch('/api/messenger/conversations/group', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creator: { email: myEmail, name: myName, role: myRole },
          name: groupName.trim(),
          members,
        }),
      });
      const data = await res.json();
      if (data?.success && data.conversation) {
        setConversations((prev) =>
          prev.some((c) => c.id === data.conversation.id)
            ? prev
            : [{ ...data.conversation, unreadCount: 0 }, ...prev]
        );
        setSelectedId(data.conversation.id);
        setShowNewChat(false);
        setGroupName('');
        setSelectedMembers([]);
        setPeopleSearch('');
        addToast(`Group "${data.conversation.name}" created.`, 'success');
      } else {
        addToast(data?.error || 'Could not create group.', 'error');
      }
    } catch {
      addToast('Failed to create group.', 'error');
    }
  };

  const handleAddGroupMembers = async () => {
    if (!activeConversation || selectedMembers.length === 0) return;
    const members = selectedMembers
      .map((em) => employees.find((e) => e.email === em))
      .filter(Boolean) as Member[];
    try {
      const res = await fetch(
        `/api/messenger/conversations/${encodeURIComponent(activeConversation.id)}/members`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requesterEmail: myEmail, members }),
        }
      );
      const data = await res.json();
      if (data?.success) {
        setShowAddMembers(false);
        setSelectedMembers([]);
        setPeopleSearch('');
        addToast('Members added to group.', 'success');
      } else {
        addToast(data?.error || 'Could not add members.', 'error');
      }
    } catch {
      addToast('Failed to add members.', 'error');
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeConversation || !draft.trim() || sending) return;
    const text = draft.trim();
    const clientMessageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setDraft('');
    setSending(true);

    try {
      const res = await fetch('/api/messenger/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: activeConversation.id,
          senderEmail: myEmail,
          senderName: myName,
          text,
          clientMessageId,
        }),
      });
      const data = await res.json();
      if (data?.success && data.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
        );
        // Immediately ask if user wants to send an email notification too
        const recipients: Member[] = data.recipients || [];
        if (recipients.length > 0) {
          setEmailPrompt({
            conversationId: activeConversation.id,
            messageId: data.message.id,
            recipientNames: recipients.map((r) => r.name || r.email),
            recipientEmails: recipients.map((r) => r.email),
            isGroup: activeConversation.type === 'group',
            groupName: activeConversation.type === 'group' ? activeConversation.name : undefined,
          });
        }
      } else {
        setDraft(text);
        addToast(data?.error || 'Failed to send message.', 'error');
      }
    } catch {
      setDraft(text);
      addToast('Network error sending message.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmSendEmail = async () => {
    if (!emailPrompt) return;
    setSendingEmail(true);
    try {
      const res = await fetch('/api/messenger/send-email-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: emailPrompt.conversationId,
          messageId: emailPrompt.messageId,
          senderEmail: myEmail,
          senderName: myName,
        }),
      });
      const data = await res.json();
      if (data?.success) {
        setMessages((prev) =>
          prev.map((m) => (m.id === emailPrompt.messageId ? { ...m, emailNotified: true } : m))
        );
        if (data.sentCount > 0) {
          addToast(
            `Email notification sent to ${data.sentCount} recipient(s): "You got a new message — log in to CREDORA."`,
            'success'
          );
        } else if (data.simulatedCount > 0) {
          addToast(
            `Email notification queued in simulation mode for ${data.simulatedCount} recipient(s).`,
            'info'
          );
        } else {
          addToast('Could not deliver email notification.', 'error');
        }
      } else {
        addToast(data?.error || 'Email notification failed.', 'error');
      }
    } catch {
      addToast('Network error sending email notification.', 'error');
    } finally {
      setSendingEmail(false);
      setEmailPrompt(null);
    }
  };

  const toggleMember = (email: string) => {
    setSelectedMembers((prev) =>
      prev.includes(email) ? prev.filter((e) => e !== email) : [...prev, email]
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col md:flex-row h-[calc(100vh-140px)] min-h-[560px]">
        {/* Left Sidebar: Conversations & Groups */}
        <div className="w-full md:w-80 lg:w-96 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col bg-slate-50/60 shrink-0">
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4 text-sky-400" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm font-bold truncate">Internal Messenger</h1>
                <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      wsConnected || !loadingConv ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                    }`}
                  />
                  <span>{wsConnected ? 'Live' : !loadingConv ? 'Online' : 'Syncing'}</span>
                  <span>&middot;</span>
                  <span>{onlineEmails.size} online</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewChatMode('direct');
                setSelectedMembers([]);
                setGroupName('');
                setPeopleSearch('');
                setShowNewChat(true);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[#2B4C9D] hover:bg-[#1e3a8a] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>

          <div className="p-3 border-b border-slate-200 bg-white">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search colleagues or groups..."
                className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {loadingConv ? (
              <div className="p-6 text-center text-xs text-slate-400">Loading conversations...</div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <MessageSquare className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-500 font-medium">No conversations yet</p>
                <button
                  type="button"
                  onClick={() => setShowNewChat(true)}
                  className="text-xs font-semibold text-[#2B4C9D] hover:underline cursor-pointer"
                >
                  Start a message or create a group
                </button>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = conv.id === selectedId;
                const title = getDisplayTitle(conv);
                const otherEm = conv.type === 'direct' ? getOtherEmail(conv) : '';
                const isOnline = conv.type === 'direct' && onlineEmails.has(otherEm);
                const unread = conv.unreadCount || 0;

                return (
                  <motion.button
                    key={conv.id}
                    type="button"
                    whileHover={{ x: 2 }}
                    transition={{ duration: 0.12 }}
                    onClick={() => setSelectedId(conv.id)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50/90 border-l-3 border-l-[#2B4C9D]'
                        : 'bg-white hover:bg-slate-50 border-l-3 border-l-transparent'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold ${
                          conv.type === 'group'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-sky-100 text-[#2B4C9D]'
                        }`}
                      >
                        {conv.type === 'group' ? (
                          <Users className="w-4 h-4" />
                        ) : (
                          title.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      {isOnline && (
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white absolute -bottom-0.5 -right-0.5" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">{title}</span>
                        {conv.lastMessageAt && (
                          <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                            {formatDateTimeMMDDYYYY(conv.lastMessageAt).split(',')[1]?.trim() ||
                              formatDateTimeMMDDYYYY(conv.lastMessageAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-[11px] text-slate-500 truncate">
                          {conv.lastMessageText
                            ? conv.type === 'group' && conv.lastMessageSender
                              ? `${conv.lastMessageSender}: ${conv.lastMessageText}`
                              : conv.lastMessageText
                            : conv.type === 'group'
                            ? `${conv.participants.length} members`
                            : 'No messages yet'}
                        </p>
                        {unread > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#2B4C9D] text-white rounded-full tabular-nums shrink-0">
                            {unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </motion.button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Active Chat */}
        <div className="flex-1 flex flex-col bg-white min-w-0 relative">
          {!activeConversation ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-3">
                <MessageSquare className="w-7 h-7 text-slate-400" />
              </div>
              <h2 className="text-sm font-bold text-slate-800">Select a conversation</h2>
              <p className="text-xs text-slate-500 mt-1 max-w-xs">
                Message any CREDORA employee directly or create a group chat with instant push notifications and optional email alerts.
              </p>
              <div className="flex items-center gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setNewChatMode('direct');
                    setShowNewChat(true);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#2B4C9D] hover:bg-[#1e3a8a] text-white text-xs font-semibold cursor-pointer"
                >
                  New Direct Message
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewChatMode('group');
                    setSelectedMembers([]);
                    setShowNewChat(true);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Create Group</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Conversation Header */}
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-white">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                      activeConversation.type === 'group'
                        ? 'bg-purple-100 text-purple-800'
                        : 'bg-sky-100 text-[#2B4C9D]'
                    }`}
                  >
                    {activeConversation.type === 'group' ? (
                      <Users className="w-4 h-4" />
                    ) : (
                      getDisplayTitle(activeConversation).slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-slate-900 truncate">
                      {getDisplayTitle(activeConversation)}
                    </h2>
                    <p className="text-[11px] text-slate-500 truncate">
                      {activeConversation.type === 'group'
                        ? `${activeConversation.participants.length} members: ${activeConversation.participants
                            .map((p) => p.name)
                            .join(', ')}`
                        : onlineEmails.has(getOtherEmail(activeConversation))
                        ? 'Online now'
                        : getOtherEmail(activeConversation)}
                    </p>
                  </div>
                </div>
                {activeConversation.type === 'group' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMembers([]);
                      setPeopleSearch('');
                      setShowAddMembers(true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Members</span>
                  </button>
                )}
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/40">
                {messages.length === 0 ? (
                  <div className="text-center py-12 text-xs text-slate-400">
                    Say hello to start this conversation.
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {messages.map((msg) => {
                      const isMine = msg.senderEmail.toLowerCase() === myEmail;
                      return (
                        <motion.div
                          key={msg.id}
                          initial={{ opacity: 0, y: 8, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ duration: 0.16 }}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          {!isMine && activeConversation.type === 'group' && (
                            <span className="text-[10px] font-semibold text-slate-500 mb-0.5 ml-1">
                              {msg.senderName}
                            </span>
                          )}
                          <div
                            className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                              isMine
                                ? 'bg-[#2B4C9D] text-white rounded-br-sm'
                                : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                            <div
                              className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] tabular-nums ${
                                isMine ? 'text-sky-100' : 'text-slate-400'
                              }`}
                            >
                              {msg.emailNotified && (
                                <span
                                  className="inline-flex items-center gap-0.5"
                                  title="Email notification sent"
                                >
                                  <Mail className="w-2.5 h-2.5" />
                                  Emailed
                                </span>
                              )}
                              <span>{formatDateTimeMMDDYYYY(msg.timestamp)}</span>
                              {isMine &&
                                (msg.readBy && msg.readBy.length > 1 ? (
                                  <CheckCheck className="w-3 h-3 text-emerald-300" />
                                ) : (
                                  <Check className="w-3 h-3 opacity-75" />
                                ))}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Post-Send Email Notification Prompt */}
              <AnimatePresence>
                {emailPrompt && (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 12 }}
                    className="mx-4 mb-2 p-3.5 bg-sky-50 border border-sky-200 rounded-xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#2B4C9D] text-white flex items-center justify-center shrink-0">
                        <Mail className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900">
                          Send an email notification too?
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Notify{' '}
                          <span className="font-semibold">
                            {emailPrompt.isGroup
                              ? `${emailPrompt.groupName} (${emailPrompt.recipientEmails.length} members)`
                              : emailPrompt.recipientNames.join(', ')}
                          </span>{' '}
                          with: <em>&ldquo;You got a new message — log in to CREDORA.&rdquo;</em>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEmailPrompt(null)}
                        disabled={sendingEmail}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        No Thanks
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmSendEmail()}
                        disabled={sendingEmail}
                        className="px-3 py-1.5 rounded-lg bg-[#2B4C9D] hover:bg-[#1e3a8a] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {sendingEmail ? 'Sending...' : 'Yes, Send Email'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Composer */}
              <form
                onSubmit={handleSendMessage}
                className="p-3.5 border-t border-slate-200 bg-white flex items-end gap-2"
              >
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendMessage();
                    }
                  }}
                  rows={1}
                  placeholder={`Message ${getDisplayTitle(activeConversation)}... (Enter to send)`}
                  className="flex-1 resize-none max-h-28 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  className="h-10 px-4 rounded-xl bg-[#2B4C9D] hover:bg-[#1e3a8a] disabled:bg-slate-300 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* New Chat / Group Modal */}
      <AnimatePresence>
        {showNewChat && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowNewChat(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
                <h3 className="text-sm font-bold">
                  {newChatMode === 'group' ? 'Create Group Chat' : 'New Direct Message'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowNewChat(false)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <div className="flex gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setNewChatMode('direct');
                      setSelectedMembers([]);
                    }}
                    className={`flex-1 py-1.5 rounded-md cursor-pointer transition-colors ${
                      newChatMode === 'direct' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    Direct Message
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewChatMode('group')}
                    className={`flex-1 py-1.5 rounded-md cursor-pointer transition-colors ${
                      newChatMode === 'group' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    Group Chat
                  </button>
                </div>

                {newChatMode === 'group' && (
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Group name (e.g. Credentialing Team)"
                    className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-purple-500/30"
                  />
                )}

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={peopleSearch}
                    onChange={(e) => setPeopleSearch(e.target.value)}
                    placeholder="Search employees..."
                    className="w-full h-9 pl-9 pr-3 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none"
                  />
                </div>

                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {selectablePeople.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">
                      No matching employees found.
                    </div>
                  ) : (
                    selectablePeople.map((person) => {
                      const isOnline = onlineEmails.has(person.email);
                      const checked = selectedMembers.includes(person.email);
                      return (
                        <button
                          key={person.email}
                          type="button"
                          onClick={() =>
                            newChatMode === 'direct'
                              ? void handleStartDirect(person)
                              : toggleMember(person.email)
                          }
                          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              <div className="w-8 h-8 rounded-full bg-sky-100 text-[#2B4C9D] flex items-center justify-center text-[11px] font-bold">
                                {person.name.slice(0, 2).toUpperCase()}
                              </div>
                              {isOnline && (
                                <span className="w-2 h-2 rounded-full bg-emerald-500 border border-white absolute bottom-0 right-0" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                {person.name}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {person.email} &middot; {person.role}
                              </p>
                            </div>
                          </div>
                          {newChatMode === 'group' && (
                            <span
                              className={`w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 ${
                                checked
                                  ? 'bg-[#2B4C9D] border-[#2B4C9D] text-white'
                                  : 'border-slate-300'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>

                {newChatMode === 'group' && (
                  <button
                    type="button"
                    onClick={() => void handleCreateGroup()}
                    disabled={!groupName.trim() || selectedMembers.length === 0}
                    className="w-full h-9 rounded-lg bg-[#2B4C9D] hover:bg-[#1e3a8a] disabled:bg-slate-300 text-white text-xs font-semibold cursor-pointer"
                  >
                    Create Group ({selectedMembers.length} selected)
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Members to Group Modal */}
      <AnimatePresence>
        {showAddMembers && activeConversation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowAddMembers(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
            >
              <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
                <h3 className="text-sm font-bold">Add Members to {activeConversation.name}</h3>
                <button
                  type="button"
                  onClick={() => setShowAddMembers(false)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <input
                  type="text"
                  value={peopleSearch}
                  onChange={(e) => setPeopleSearch(e.target.value)}
                  placeholder="Search employees to add..."
                  className="w-full h-9 px-3 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {selectablePeople
                    .filter(
                      (p) =>
                        !activeConversation.participants.some(
                          (m) => m.email.toLowerCase() === p.email
                        )
                    )
                    .map((person) => {
                      const checked = selectedMembers.includes(person.email);
                      return (
                        <button
                          key={person.email}
                          type="button"
                          onClick={() => toggleMember(person.email)}
                          className="w-full px-3.5 py-2.5 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">{person.name}</p>
                            <p className="text-[11px] text-slate-500 truncate">{person.email}</p>
                          </div>
                          <span
                            className={`w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-[#2B4C9D] border-[#2B4C9D] text-white'
                                : 'border-slate-300'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                        </button>
                      );
                    })}
                </div>
                <button
                  type="button"
                  onClick={() => void handleAddGroupMembers()}
                  disabled={selectedMembers.length === 0}
                  className="w-full h-9 rounded-lg bg-[#2B4C9D] hover:bg-[#1e3a8a] disabled:bg-slate-300 text-white text-xs font-semibold cursor-pointer"
                >
                  Add {selectedMembers.length} Member(s)
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
