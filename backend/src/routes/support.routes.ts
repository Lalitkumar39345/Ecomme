import crypto from "node:crypto";
import { Router, type Response } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { pool } from "../config/db.js";
import {
  authenticate,
  optionalAuthenticate,
  requireAdmin,
  resolveUserFromToken,
} from "../middleware/auth.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { supportHub, type SupportMessageDTO } from "../services/supportHub.js";
import type { AuthRequest } from "../types/index.js";

interface ChatRow extends RowDataPacket {
  id: number;
  user_id: number | null;
  guest_token: string | null;
  customer_name: string;
  customer_email: string | null;
  status: "open" | "closed";
  last_message_at: string;
  created_at: string;
  unreadCount?: number;
  lastMessage?: string | null;
}

interface MessageRow extends RowDataPacket, SupportMessageDTO {}

function getGuestTokenFromReq(req: AuthRequest): string {
  const headerToken = req.headers["x-guest-token"];
  if (typeof headerToken === "string" && headerToken.trim()) {
    return headerToken.trim();
  }
  const queryToken = req.query.guestToken;
  if (typeof queryToken === "string" && queryToken.trim()) {
    return queryToken.trim();
  }
  return "";
}

async function findActiveCustomerChat(
  userId: number | undefined,
  guestToken: string
): Promise<ChatRow | null> {
  if (userId) {
    const [rows] = await pool.query<ChatRow[]>(
      `SELECT * FROM support_chats
       WHERE user_id = ?
       ORDER BY (status = 'open') DESC, last_message_at DESC
       LIMIT 1`,
      [userId]
    );
    return rows[0] ?? null;
  }

  if (guestToken) {
    const [rows] = await pool.query<ChatRow[]>(
      `SELECT * FROM support_chats
       WHERE guest_token = ?
       ORDER BY (status = 'open') DESC, last_message_at DESC
       LIMIT 1`,
      [guestToken]
    );
    return rows[0] ?? null;
  }

  return null;
}

const router = Router();

router.get(
  "/my-chat",
  optionalAuthenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const guestToken = getGuestTokenFromReq(req);
    const chat = await findActiveCustomerChat(req.user?.userId, guestToken);

    if (!chat) {
      res.json({ chat: null, messages: [] });
      return;
    }

    await pool.query(
      "UPDATE support_messages SET is_read = 1 WHERE chat_id = ? AND sender_role = 'admin'",
      [chat.id]
    );

    const [messages] = await pool.query<MessageRow[]>(
      "SELECT * FROM support_messages WHERE chat_id = ? ORDER BY id ASC",
      [chat.id]
    );

    res.json({ chat, messages });
  })
);

router.post(
  "/messages",
  optionalAuthenticate,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const { message, customerName, customerEmail, guestToken, startNew } =
      req.body as {
        message?: string;
        customerName?: string;
        customerEmail?: string;
        guestToken?: string;
        startNew?: boolean;
      };

    const trimmedMsg = message?.trim() ?? "";
    if (!trimmedMsg) {
      throw new HttpError(400, "Message cannot be empty");
    }

    const userId = req.user?.userId;
    let effectiveGuestToken =
      guestToken?.trim() || getGuestTokenFromReq(req) || "";

    if (!userId && !effectiveGuestToken) {
      effectiveGuestToken = crypto.randomUUID();
    }

    let chat = startNew
      ? null
      : await findActiveCustomerChat(userId, effectiveGuestToken);

    if (chat && chat.status === "closed" && startNew !== false) {
      chat = null;
    }

    const senderName =
      req.user?.name ??
      (customerName?.trim() || chat?.customer_name || "Guest Visitor");
    const senderEmail =
      req.user?.email ??
      (customerEmail?.trim() || chat?.customer_email || null);

    if (!chat) {
      const [chatResult] = await pool.query<ResultSetHeader>(
        `INSERT INTO support_chats
          (user_id, guest_token, customer_name, customer_email, status)
         VALUES (?, ?, ?, ?, 'open')`,
        [
          userId ?? null,
          userId ? null : effectiveGuestToken,
          senderName,
          senderEmail,
        ]
      );

      const [newChatRows] = await pool.query<ChatRow[]>(
        "SELECT * FROM support_chats WHERE id = ?",
        [chatResult.insertId]
      );
      chat = newChatRows[0] ?? null;
    }

    if (!chat) {
      throw new HttpError(500, "Could not create support chat");
    }

    const [msgResult] = await pool.query<ResultSetHeader>(
      `INSERT INTO support_messages
        (chat_id, sender_role, sender_name, message, is_read)
       VALUES (?, 'customer', ?, ?, 0)`,
      [chat.id, senderName, trimmedMsg]
    );

    await pool.query(
      "UPDATE support_chats SET last_message_at = CURRENT_TIMESTAMP WHERE id = ?",
      [chat.id]
    );

    const [msgRows] = await pool.query<MessageRow[]>(
      "SELECT * FROM support_messages WHERE id = ?",
      [msgResult.insertId]
    );
    const createdMessage = msgRows[0];

    if (createdMessage) {
      supportHub.broadcastMessage(chat.id, createdMessage);
    }

    res.status(201).json({
      chat,
      message: createdMessage,
      guestToken: effectiveGuestToken || undefined,
    });
  })
);

router.get(
  "/stream",
  asyncHandler(async (req, res: Response) => {
    const chatId = Number(req.query.chatId);
    if (!Number.isInteger(chatId) || chatId <= 0) {
      throw new HttpError(400, "Valid chatId is required");
    }

    const token =
      typeof req.query.token === "string" ? req.query.token.trim() : "";
    const guestToken =
      typeof req.query.guestToken === "string"
        ? req.query.guestToken.trim()
        : "";

    let userId: number | undefined;
    if (token) {
      const user = await resolveUserFromToken(token);
      userId = user.userId;
    }

    const [rows] = await pool.query<ChatRow[]>(
      "SELECT id, user_id, guest_token FROM support_chats WHERE id = ?",
      [chatId]
    );
    const chat = rows[0];
    if (!chat) {
      throw new HttpError(404, "Chat not found");
    }

    const ownsViaUser = Boolean(userId && chat.user_id === userId);
    const ownsViaGuest = Boolean(guestToken && chat.guest_token === guestToken);
    if (!ownsViaUser && !ownsViaGuest) {
      throw new HttpError(403, "Not authorized for this support chat");
    }

    const unsubscribe = supportHub.subscribeCustomer(chatId, res);
    req.on("close", unsubscribe);
  })
);

router.get(
  "/admin/chats",
  authenticate,
  requireAdmin,
  asyncHandler(async (_req, res: Response) => {
    const [chats] = await pool.query<ChatRow[]>(
      `SELECT
        c.*,
        (
          SELECT COUNT(*)
          FROM support_messages m
          WHERE m.chat_id = c.id
            AND m.sender_role = 'customer'
            AND m.is_read = 0
        ) AS unreadCount,
        (
          SELECT m2.message
          FROM support_messages m2
          WHERE m2.chat_id = c.id
          ORDER BY m2.id DESC
          LIMIT 1
        ) AS lastMessage
      FROM support_chats c
      ORDER BY (c.status = 'open') DESC, c.last_message_at DESC`
    );

    res.json({ chats });
  })
);

router.get(
  "/admin/chats/:id/messages",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const chatId = Number(req.params.id);
    if (!Number.isInteger(chatId) || chatId <= 0) {
      throw new HttpError(400, "Invalid chat id");
    }

    const [chatRows] = await pool.query<ChatRow[]>(
      "SELECT * FROM support_chats WHERE id = ?",
      [chatId]
    );
    const chat = chatRows[0];
    if (!chat) {
      throw new HttpError(404, "Support chat not found");
    }

    await pool.query(
      "UPDATE support_messages SET is_read = 1 WHERE chat_id = ? AND sender_role = 'customer'",
      [chatId]
    );

    const [messages] = await pool.query<MessageRow[]>(
      "SELECT * FROM support_messages WHERE chat_id = ? ORDER BY id ASC",
      [chatId]
    );

    res.json({ chat, messages });
  })
);

router.post(
  "/admin/chats/:id/reply",
  authenticate,
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res: Response) => {
    const chatId = Number(req.params.id);
    if (!Number.isInteger(chatId) || chatId <= 0) {
      throw new HttpError(400, "Invalid chat id");
    }

    const { message } = req.body as { message?: string };
    const trimmedMsg = message?.trim() ?? "";
    if (!trimmedMsg) {
      throw new HttpError(400, "Reply message cannot be empty");
    }

    const [chatRows] = await pool.query<ChatRow[]>(
      "SELECT * FROM support_chats WHERE id = ?",
      [chatId]
    );
    const chat = chatRows[0];
    if (!chat) {
      throw new HttpError(404, "Support chat not found");
    }

    const adminName = req.user?.name ?? "Support Admin";

    await pool.query(
      "UPDATE support_messages SET is_read = 1 WHERE chat_id = ? AND sender_role = 'customer'",
      [chatId]
    );

    const [msgResult] = await pool.query<ResultSetHeader>(
      `INSERT INTO support_messages
        (chat_id, sender_role, sender_name, message, is_read)
       VALUES (?, 'admin', ?, ?, 0)`,
      [chatId, adminName, trimmedMsg]
    );

    await pool.query(
      "UPDATE support_chats SET status = 'open', last_message_at = CURRENT_TIMESTAMP WHERE id = ?",
      [chatId]
    );

    const [msgRows] = await pool.query<MessageRow[]>(
      "SELECT * FROM support_messages WHERE id = ?",
      [msgResult.insertId]
    );
    const createdMessage = msgRows[0];

    if (createdMessage) {
      supportHub.broadcastMessage(chatId, createdMessage);
    }

    res.status(201).json({ message: createdMessage });
  })
);

router.patch(
  "/admin/chats/:id/status",
  authenticate,
  requireAdmin,
  asyncHandler(async (req, res: Response) => {
    const chatId = Number(req.params.id);
    if (!Number.isInteger(chatId) || chatId <= 0) {
      throw new HttpError(400, "Invalid chat id");
    }

    const { status } = req.body as { status?: "open" | "closed" };
    if (status !== "open" && status !== "closed") {
      throw new HttpError(400, "Status must be 'open' or 'closed'");
    }

    const [result] = await pool.query<ResultSetHeader>(
      "UPDATE support_chats SET status = ? WHERE id = ?",
      [status, chatId]
    );
    if (result.affectedRows === 0) {
      throw new HttpError(404, "Support chat not found");
    }

    supportHub.broadcastStatus(chatId, status);
    res.json({ id: chatId, status });
  })
);

router.get(
  "/admin/stream",
  asyncHandler(async (req, res: Response) => {
    const token =
      typeof req.query.token === "string" ? req.query.token.trim() : "";
    if (!token) {
      throw new HttpError(401, "Admin token required");
    }

    const user = await resolveUserFromToken(token);
    if (user.role !== "admin") {
      throw new HttpError(403, "Admin access required");
    }

    const unsubscribe = supportHub.subscribeAdmin(res);
    req.on("close", unsubscribe);
  })
);

export default router;
