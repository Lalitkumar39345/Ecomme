import type {
  AdminOverview,
  AdminUser,
  Category,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductInput,
  ProfileUpdateInput,
  StoreSettings,
  SupportChat,
  SupportMessage,
  User,
  UserRole,
} from "../types";

const TOKEN_KEY = "ecomme_token";
const GUEST_SUPPORT_KEY = "ecomme_guest_support_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function getGuestSupportToken(): string {
  return localStorage.getItem(GUEST_SUPPORT_KEY) ?? "";
}

export function setGuestSupportToken(token: string): void {
  if (token) {
    localStorage.setItem(GUEST_SUPPORT_KEY, token);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  const token = getStoredToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const guestToken = getGuestSupportToken();
  if (guestToken && !headers.has("x-guest-token")) {
    headers.set("x-guest-token", guestToken);
  }

  const response = await fetch(`/api${path}`, {
    ...init,
    headers,
  });

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error ?? `Request failed (${response.status})`);
  }

  return data as T;
}

export const api = {
  settings: {
    getPublic: () =>
      request<{ settings: StoreSettings | null }>("/settings"),
  },

  auth: {
    register: (payload: { name: string; email: string; password: string }) =>
      request<{ token: string; user: User }>("/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    login: (payload: { email: string; password: string }) =>
      request<{ token: string; user: User }>("/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    adminLogin: (payload: { email: string; password: string }) =>
      request<{ token: string; user: User }>("/auth/admin/login", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    me: () => request<{ user: User }>("/auth/me"),
    updateProfile: (payload: ProfileUpdateInput) =>
      request<{ token: string; user: User }>("/auth/profile", {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
  },

  categories: {
    list: () => request<{ categories: Category[] }>("/categories"),
    create: (payload: { name: string; description?: string }) =>
      request<{ category: Category }>("/categories", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (id: number, payload: { name?: string; description?: string | null }) =>
      request<{ category: Category }>(`/categories/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    remove: (id: number) =>
      request<{ deleted: boolean; id: number }>(`/categories/${id}`, {
        method: "DELETE",
      }),
  },

  products: {
    list: (params?: { search?: string; category?: string; sort?: string }) => {
      const qs = new URLSearchParams();
      if (params?.search) qs.set("search", params.search);
      if (params?.category && params.category !== "all") {
        qs.set("category", params.category);
      }
      if (params?.sort) qs.set("sort", params.sort);
      const query = qs.toString();
      return request<{ products: Product[] }>(
        `/products${query ? `?${query}` : ""}`
      );
    },
    create: (payload: ProductInput) =>
      request<{ product: Product }>("/products", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    update: (id: number, payload: Partial<ProductInput>) =>
      request<{ product: Product }>(`/products/${id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    remove: (id: number) =>
      request<{ deleted: boolean; id: number }>(`/products/${id}`, {
        method: "DELETE",
      }),
  },

  orders: {
    create: (payload: {
      items: Array<{ productId: number; quantity: number }>;
      shipping_name: string;
      shipping_phone: string;
      shipping_address: string;
      payment_method: PaymentMethod;
    }) =>
      request<{ order: Order }>("/orders", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    myOrders: () => request<{ orders: Order[] }>("/orders/my"),
    allOrders: () => request<{ orders: Order[] }>("/orders"),
    updateStatus: (id: number, status: OrderStatus) =>
      request<{ order: Order }>(`/orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }),
    remove: (id: number) =>
      request<{ deleted: boolean; id: number }>(`/orders/${id}`, {
        method: "DELETE",
      }),
  },

  admin: {
    overview: () => request<AdminOverview>("/admin/overview"),
    users: () => request<{ users: AdminUser[] }>("/admin/users"),
    updateUser: (id: number, payload: { role?: UserRole; is_active?: boolean }) =>
      request<{ user: AdminUser }>(`/admin/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      }),
    deleteUser: (id: number) =>
      request<{ deleted: boolean; id: number }>(`/admin/users/${id}`, {
        method: "DELETE",
      }),
    getSettings: () => request<{ settings: StoreSettings }>("/admin/settings"),
    updateSettings: (payload: {
      store_name: string;
      hero_title: string;
      hero_subtitle: string;
      shipping_fee: number;
      free_shipping_above: number;
      allow_registration: boolean;
      maintenance_mode: boolean;
      promo_banners?: string;
    }) =>
      request<{ settings: StoreSettings }>("/admin/settings", {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
  },

  support: {
    myChat: () =>
      request<{ chat: SupportChat | null; messages: SupportMessage[] }>(
        "/support/my-chat"
      ),
    sendMessage: (payload: {
      message: string;
      customerName?: string;
      customerEmail?: string;
      guestToken?: string;
      startNew?: boolean;
    }) =>
      request<{
        chat: SupportChat;
        message: SupportMessage;
        guestToken?: string;
      }>("/support/messages", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    adminChats: () =>
      request<{ chats: SupportChat[] }>("/support/admin/chats"),
    adminMessages: (chatId: number) =>
      request<{ chat: SupportChat; messages: SupportMessage[] }>(
        `/support/admin/chats/${chatId}/messages`
      ),
    adminReply: (chatId: number, message: string) =>
      request<{ message: SupportMessage }>(
        `/support/admin/chats/${chatId}/reply`,
        {
          method: "POST",
          body: JSON.stringify({ message }),
        }
      ),
    adminUpdateStatus: (chatId: number, status: "open" | "closed") =>
      request<{ id: number; status: "open" | "closed" }>(
        `/support/admin/chats/${chatId}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }
      ),
  },
};
