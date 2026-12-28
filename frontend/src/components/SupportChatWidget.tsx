import { MessageCircle, Send, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  api,
  apiUrl,
  getGuestSupportToken,
  getStoredToken,
  setGuestSupportToken,
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { SupportChat, SupportMessage } from "../types";
import { formatDate } from "../utils/format";

export function SupportChatWidget() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState<SupportChat | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [connected, setConnected] = useState(false);

  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  async function loadMyChat(): Promise<void> {
    try {
      const res = await api.support.myChat();
      setChat(res.chat);
      setMessages(res.messages);
      if (openRef.current) {
        setUnreadCount(0);
      }
    } catch {
      // ignore initial offline errors
    }
  }

  useEffect(() => {
    void loadMyChat();
  }, [user?.id]);

  useEffect(() => {
    if (!chat) {
      setConnected(false);
      return;
    }

    const params = new URLSearchParams({ chatId: String(chat.id) });
    const token = getStoredToken();
    const guestToken = getGuestSupportToken();
    if (token) params.set("token", token);
    if (guestToken) params.set("guestToken", guestToken);

    const es = new EventSource(apiUrl(`/support/stream?${params.toString()}`));

    es.addEventListener("connected", () => {
      setConnected(true);
    });

    es.addEventListener("message", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        message: SupportMessage;
      };
      setMessages((prev) => {
        if (prev.some((m) => m.id === payload.message.id)) return prev;
        return [...prev, payload.message];
      });
      if (!openRef.current && payload.message.sender_role === "admin") {
        setUnreadCount((c) => c + 1);
      }
    });

    es.addEventListener("status", (event) => {
      const payload = JSON.parse((event as MessageEvent).data) as {
        status: "open" | "closed";
      };
      setChat((prev) => (prev ? { ...prev, status: payload.status } : prev));
    });

    es.onerror = () => {
      setConnected(false);
    };

    return () => {
      es.close();
      setConnected(false);
    };
  }, [chat?.id, user?.id]);

  useEffect(() => {
    if (open) {
      setUnreadCount(0);
      listEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages.length]);

  async function handleSend(
    e: FormEvent,
    startNew = false
  ): Promise<void> {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;

    if (!user && !chat && !guestName.trim()) {
      setError("Please enter your name to start live chat.");
      return;
    }

    setError(null);
    setSending(true);
    try {
      const res = await api.support.sendMessage({
        message: trimmed,
        customerName: user?.name ?? guestName.trim(),
        customerEmail: user?.email ?? (guestEmail.trim() || undefined),
        guestToken: getGuestSupportToken() || undefined,
        startNew,
      });

      if (res.guestToken) {
        setGuestSupportToken(res.guestToken);
      }

      setChat(res.chat);
      setMessages((prev) => {
        const base = startNew ? [] : prev;
        if (base.some((m) => m.id === res.message.id)) return base;
        return [...base, res.message];
      });
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="support-widget">
      {open ? (
        <div className="support-box">
          <div className="support-box-header">
            <div>
              <strong>Live Support Chat</strong>
              <span className="support-status">
                <span
                  className={`dot ${connected || !chat ? "dot-online" : ""}`}
                />
                {chat
                  ? chat.status === "closed"
                    ? "Resolved"
                    : connected
                      ? "Live connected"
                      : "Connecting..."
                  : "Online · Reply in minutes"}
              </span>
            </div>
            <button
              type="button"
              className="icon-btn support-close"
              onClick={() => setOpen(false)}
              aria-label="Close live chat"
            >
              <X size={18} />
            </button>
          </div>

          <div className="support-messages">
            {messages.length === 0 ? (
              <div className="support-empty">
                <p>
                  Hi {user ? user.name.split(" ")[0] : "there"}! Need help with
                  an order, product, or delivery? Send a message to chat live
                  with our Admin.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`chat-bubble ${
                    msg.sender_role === "customer"
                      ? "bubble-me"
                      : "bubble-other"
                  }`}
                >
                  <div className="bubble-meta">
                    <span>
                      {msg.sender_role === "admin" ? "Admin Support" : "You"}
                    </span>
                    <span>{formatDate(msg.created_at)}</span>
                  </div>
                  <p>{msg.message}</p>
                </div>
              ))
            )}
            <div ref={listEndRef} />
          </div>

          {chat?.status === "closed" ? (
            <form
              className="support-form"
              onSubmit={(e) => void handleSend(e, true)}
            >
              <div className="muted small">
                This chat was marked resolved by Admin. Send a message below to
                start a new live chat.
              </div>
              <div className="support-input-row">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Start a new conversation..."
                  disabled={sending}
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={sending || !draft.trim()}
                >
                  <Send size={15} />
                </button>
              </div>
            </form>
          ) : (
            <form
              className="support-form"
              onSubmit={(e) => void handleSend(e, false)}
            >
              {!user && !chat && (
                <div className="support-guest-fields">
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your name *"
                  />
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="Email (optional)"
                  />
                </div>
              )}

              {error && <div className="alert-error small">{error}</div>}

              <div className="support-input-row">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type your message..."
                  disabled={sending}
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={sending || !draft.trim()}
                  aria-label="Send message"
                >
                  <Send size={15} />
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        <button
          type="button"
          className="support-fab"
          aria-label="Live Support"
          onClick={() => {
            setOpen(true);
            setUnreadCount(0);
            void loadMyChat();
          }}
        >
          <MessageCircle size={20} />
          <span>Live Support</span>
          {unreadCount > 0 && <span className="cart-badge">{unreadCount}</span>}
        </button>
      )}
    </div>
  );
}
