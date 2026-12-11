import { CheckCircle2, MessageSquare, RotateCcw, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, apiUrl, getStoredToken } from "../api/client";
import type { SupportChat, SupportMessage } from "../types";
import { formatDate } from "../utils/format";

interface AdminSupportTabProps {
  onUnreadCountChange?: (count: number) => void;
  onNotify: (message: string) => void;
}

export function AdminSupportTab({
  onUnreadCountChange,
  onNotify,
}: AdminSupportTabProps) {
  const [chats, setChats] = useState<SupportChat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<number | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [reply, setReply] = useState("");
  const [loadingChats, setLoadingChats] = useState(true);
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);

  const selectedChatIdRef = useRef<number | null>(null);
  selectedChatIdRef.current = selectedChatId;
  const endRef = useRef<HTMLDivElement | null>(null);

  async function refreshChats(autoSelect = false): Promise<void> {
    try {
      const res = await api.support.adminChats();
      setChats(res.chats);
      const totalUnread = res.chats.reduce(
        (sum, c) => sum + (c.unreadCount ?? 0),
        0
      );
      onUnreadCountChange?.(totalUnread);

      if (autoSelect && !selectedChatIdRef.current && res.chats[0]) {
        setSelectedChatId(res.chats[0].id);
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Failed to load support chats"
      );
    } finally {
      setLoadingChats(false);
    }
  }

  async function loadChatMessages(chatId: number): Promise<void> {
    try {
      const res = await api.support.adminMessages(chatId);
      setMessages(res.messages);
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
      );
      const unreadAfter = chats.reduce(
        (sum, c) => sum + (c.id === chatId ? 0 : c.unreadCount ?? 0),
        0
      );
      onUnreadCountChange?.(unreadAfter);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Failed to load chat messages"
      );
    }
  }

  useEffect(() => {
    void refreshChats(true);
  }, []);

  useEffect(() => {
    if (selectedChatId !== null) {
      void loadChatMessages(selectedChatId);
    } else {
      setMessages([]);
    }
  }, [selectedChatId]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;

    const es = new EventSource(
      apiUrl(`/support/admin/stream?token=${encodeURIComponent(token)}`)
    );

    es.addEventListener("connected", () => {
      setConnected(true);
    });

    es.addEventListener("message", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        chatId: number;
        message: SupportMessage;
      };

      if (selectedChatIdRef.current === payload.chatId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === payload.message.id)) return prev;
          return [...prev, payload.message];
        });
      }

      void refreshChats(false);
    });

    es.addEventListener("status", () => {
      void refreshChats(false);
    });

    es.onerror = () => {
      setConnected(false);
    };

    return () => {
      es.close();
      setConnected(false);
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedChatId]);

  const activeChat = chats.find((c) => c.id === selectedChatId) ?? null;

  async function handleSendReply(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!activeChat || !reply.trim()) return;

    setSending(true);
    try {
      const res = await api.support.adminReply(activeChat.id, reply.trim());
      setMessages((prev) => {
        if (prev.some((m) => m.id === res.message.id)) return prev;
        return [...prev, res.message];
      });
      setReply("");
      await refreshChats(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to send reply");
    } finally {
      setSending(false);
    }
  }

  async function handleToggleStatus(): Promise<void> {
    if (!activeChat) return;
    const nextStatus = activeChat.status === "open" ? "closed" : "open";
    try {
      await api.support.adminUpdateStatus(activeChat.id, nextStatus);
      onNotify(`Chat #${activeChat.id} marked ${nextStatus}.`);
      await refreshChats(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to update chat");
    }
  }

  return (
    <div className="admin-support-layout">
      <aside className="card support-inbox-list">
        <div className="table-head-row">
          <h3>Customer Chats ({chats.length})</h3>
          <span className="support-live-pill">
            <span className={`dot ${connected ? "dot-online" : ""}`} />
            {connected ? "Live" : "Offline"}
          </span>
        </div>

        {loadingChats ? (
          <p className="muted small">Loading chats...</p>
        ) : chats.length === 0 ? (
          <div className="empty-state small">
            <MessageSquare size={28} />
            <p>No customer support chats yet.</p>
          </div>
        ) : (
          <div className="chat-thread-items">
            {chats.map((chat) => (
              <button
                key={chat.id}
                type="button"
                className={`chat-thread-btn ${
                  selectedChatId === chat.id ? "active" : ""
                }`}
                onClick={() => setSelectedChatId(chat.id)}
              >
                <div className="chat-thread-top">
                  <strong>{chat.customer_name}</strong>
                  {(chat.unreadCount ?? 0) > 0 && (
                    <span className="cart-badge">{chat.unreadCount}</span>
                  )}
                </div>
                <div className="chat-thread-preview">
                  {chat.lastMessage ?? "No messages"}
                </div>
                <div className="chat-thread-meta">
                  <span
                    className={`status-pill ${
                      chat.status === "open"
                        ? "status-delivered"
                        : "status-cancelled"
                    }`}
                  >
                    {chat.status}
                  </span>
                  <span className="muted small">
                    {formatDate(chat.last_message_at)}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </aside>

      <section className="card admin-chat-pane">
        {!activeChat ? (
          <div className="empty-state">
            <MessageSquare size={36} />
            <p>Select a customer conversation on the left to reply live.</p>
          </div>
        ) : (
          <>
            <div className="admin-chat-header">
              <div>
                <h3>{activeChat.customer_name}</h3>
                <span className="muted small">
                  {activeChat.customer_email ?? "Guest visitor"} · Chat #
                  {activeChat.id}
                </span>
              </div>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => void handleToggleStatus()}
              >
                {activeChat.status === "open" ? (
                  <>
                    <CheckCircle2 size={15} />
                    <span>Mark Resolved</span>
                  </>
                ) : (
                  <>
                    <RotateCcw size={15} />
                    <span>Reopen Chat</span>
                  </>
                )}
              </button>
            </div>

            <div className="admin-chat-messages">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`chat-bubble ${
                    msg.sender_role === "admin" ? "bubble-me" : "bubble-other"
                  }`}
                >
                  <div className="bubble-meta">
                    <span>
                      {msg.sender_role === "admin"
                        ? msg.sender_name
                        : activeChat.customer_name}
                    </span>
                    <span>{formatDate(msg.created_at)}</span>
                  </div>
                  <p>{msg.message}</p>
                </div>
              ))}
              <div ref={endRef} />
            </div>

            <form
              className="admin-chat-reply"
              onSubmit={(e) => void handleSendReply(e)}
            >
              <input
                type="text"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder={`Reply to ${activeChat.customer_name}...`}
                disabled={sending}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={sending || !reply.trim()}
              >
                <Send size={16} />
                <span>Send Reply</span>
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
