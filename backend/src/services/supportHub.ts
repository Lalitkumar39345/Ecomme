import type { Response } from "express";

export interface SupportMessageDTO {
  id: number;
  chat_id: number;
  sender_role: "customer" | "admin";
  sender_name: string;
  message: string;
  is_read: number;
  created_at: string;
}

class SupportHub {
  private readonly customerClients = new Map<number, Set<Response>>();
  private readonly adminClients = new Set<Response>();

  private initSse(res: Response): void {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
  }

  private sendEvent(res: Response, event: string, data: unknown): void {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  subscribeCustomer(chatId: number, res: Response): () => void {
    this.initSse(res);
    this.sendEvent(res, "connected", { chatId });

    let set = this.customerClients.get(chatId);
    if (!set) {
      set = new Set();
      this.customerClients.set(chatId, set);
    }
    set.add(res);

    const heartbeat = setInterval(() => {
      res.write(": ping\n\n");
    }, 20000);

    return () => {
      clearInterval(heartbeat);
      const current = this.customerClients.get(chatId);
      if (current) {
        current.delete(res);
        if (current.size === 0) {
          this.customerClients.delete(chatId);
        }
      }
    };
  }

  subscribeAdmin(res: Response): () => void {
    this.initSse(res);
    this.sendEvent(res, "connected", { role: "admin" });
    this.adminClients.add(res);

    const heartbeat = setInterval(() => {
      res.write(": ping\n\n");
    }, 20000);

    return () => {
      clearInterval(heartbeat);
      this.adminClients.delete(res);
    };
  }

  broadcastMessage(chatId: number, message: SupportMessageDTO): void {
    const customers = this.customerClients.get(chatId);
    if (customers) {
      for (const client of customers) {
        this.sendEvent(client, "message", { chatId, message });
      }
    }

    for (const admin of this.adminClients) {
      this.sendEvent(admin, "message", { chatId, message });
    }
  }

  broadcastStatus(chatId: number, status: "open" | "closed"): void {
    const customers = this.customerClients.get(chatId);
    if (customers) {
      for (const client of customers) {
        this.sendEvent(client, "status", { chatId, status });
      }
    }

    for (const admin of this.adminClients) {
      this.sendEvent(admin, "status", { chatId, status });
    }
  }
}

export const supportHub = new SupportHub();
