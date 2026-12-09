import { Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { EmailLog } from "../types";
import { formatDate } from "../utils/format";

interface AdminEmailsTabProps {
  onNotify: (message: string) => void;
}

export function AdminEmailsTab({ onNotify }: AdminEmailsTabProps) {
  const [logs, setLogs] = useState<EmailLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.admin
      .emailLogs()
      .then((res) => setLogs(res.logs))
      .catch((err: unknown) =>
        onNotify(
          err instanceof Error ? err.message : "Failed to load email logs"
        )
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="card table-card">
      <div className="table-head-row">
        <h3>Notification Email Logs ({logs.length})</h3>
        <span className="muted small">
          Configure SMTP_* in backend/.env to dispatch live emails via
          Nodemailer
        </span>
      </div>

      {loading ? (
        <p className="muted small">Loading email logs...</p>
      ) : logs.length === 0 ? (
        <div className="empty-state">
          <Mail size={32} />
          <p>No notification emails recorded yet.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Recipient</th>
                <th>Subject</th>
                <th>Message Preview</th>
                <th>Status</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>{log.recipient_email}</td>
                  <td>
                    <strong>{log.subject}</strong>
                  </td>
                  <td className="muted small">{log.body}</td>
                  <td>
                    <span
                      className={`status-pill ${
                        log.status === "sent"
                          ? "status-delivered"
                          : log.status === "failed"
                            ? "status-cancelled"
                            : "status-processing"
                      }`}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="muted small">{formatDate(log.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
