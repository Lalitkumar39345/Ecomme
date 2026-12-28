import type {
  AdminOverview,
  AdminReview,
  AdminUser,
  Category,
  Coupon,
  DiscountType,
  EmailLog,
  OAuthProvidersStatus,
  Order,
  OrderStatus,
  PaymentIntentResponse,
  PaymentMethod,
  Product,
  ProductInput,
  ProductReview,
  ProfileUpdateInput,
  StoreSettings,
  SupportChat,
  SupportMessage,
  User,
  UserRole,
} from "../types";

const TOKEN_KEY = "ecomme_token";
const GUEST_SUPPORT_KEY = "ecomme_guest_support_token";
const API_ORIGIN = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

export function apiUrl(path: string): string {
  return `${API_ORIGIN}/api${path}`;
}

export function resolveAssetUrl(url: string): string {
  if (API_ORIGIN && url.startsWith("/uploads/")) {
    return `${API_ORIGIN}${url}`;
  }
  return url;
}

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
  const isFormData = init.body instanceof FormData;
  if (!headers.has("Content-Type") && init.body && !isFormData) {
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

  const response = await fetch(apiUrl(path), {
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

async function downloadFile(path: string, filename: string): Promise<void> {
  const headers = new Headers();
  const token = getStoredToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(apiUrl(path), { headers });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error ?? `Download failed (${res.status})`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  settings: {
    getPublic: () =>
      request<{ settings: StoreSettings | null }>("/settings"),
  },

  auth: {
    captcha: () =>
      request<{ captchaToken: string; svg: string }>("/auth/captcha"),
    oauthProviders: () =>
      request<OAuthProvidersStatus>("/auth/oauth/providers"),
    sendRegisterOtp: (payload: {
      name: string;
      email: string;
      password: string;
      captchaToken: string;
      captchaAnswer: string;
    }) =>
      request<{
        sent: boolean;
        email: string;
        expiresInSeconds: number;
        deliveryMode: "smtp" | "console";
      }>("/auth/register/send-otp", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    register: (payload: {
      name: string;
      email: string;
      password: string;
      otp: string;
    }) =>
      request<{ token: string; user: User }>("/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    login: (payload: { email: string; password: string }) =>
      request<{ token: string; user: User }>("/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    sendResetOtp: (payload: {
      email: string;
      captchaToken: string;
      captchaAnswer: string;
    }) =>
      request<{ sent: boolean; email: string; expiresInSeconds: number }>(
        "/auth/forgot-password/send-otp",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      ),
    resetPassword: (payload: {
      email: string;
      otp: string;
      newPassword: string;
    }) =>
      request<{ reset: boolean; message: string }>(
        "/auth/forgot-password/reset",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      ),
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
    uploadImage: (file: File) => {
      const formData = new FormData();
      formData.append("image", file);
      return request<{ imageUrl: string }>("/products/upload", {
        method: "POST",
        body: formData,
      });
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
    reviews: (productId: number) =>
      request<{ reviews: ProductReview[] }>(`/products/${productId}/reviews`),
    addReview: (productId: number, payload: { rating: number; comment: string }) =>
      request<{ reviews: ProductReview[] }>(`/products/${productId}/reviews`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    deleteReview: (reviewId: number) =>
      request<{ deleted: boolean; id: number }>(
        `/products/reviews/${reviewId}`,
        { method: "DELETE" }
      ),
  },

  wishlist: {
    list: () =>
      request<{ productIds: number[]; products: Product[] }>("/wishlist"),
    toggle: (productId: number) =>
      request<{ productId: number; saved: boolean }>(
        `/wishlist/${productId}/toggle`,
        { method: "POST" }
      ),
    remove: (productId: number) =>
      request<{ deleted: boolean; productId: number }>(
        `/wishlist/${productId}`,
        { method: "DELETE" }
      ),
  },

  coupons: {
    validate: (code: string, subtotal: number) =>
      request<{
        valid: boolean;
        discountAmount: number;
        coupon: {
          id: number;
          code: string;
          discount_type: DiscountType;
          discount_value: number;
        };
      }>("/coupons/validate", {
        method: "POST",
        body: JSON.stringify({ code, subtotal }),
      }),
    list: () => request<{ coupons: Coupon[] }>("/coupons"),
    create: (payload: {
      code: string;
      discount_type: DiscountType;
      discount_value: number;
      min_order_amount?: number;
      max_discount?: number | null;
      usage_limit?: number | null;
      expires_at?: string | null;
    }) =>
      request<{ coupon: Coupon }>("/coupons", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    toggle: (id: number, is_active: boolean) =>
      request<{ coupon: Coupon }>(`/coupons/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active }),
      }),
    remove: (id: number) =>
      request<{ deleted: boolean; id: number }>(`/coupons/${id}`, {
        method: "DELETE",
      }),
  },

  payments: {
    createIntent: (payload: {
      items: Array<{
        productId: number;
        quantity: number;
        selectedVariant?: string | null;
      }>;
      couponCode?: string;
    }) =>
      request<PaymentIntentResponse>("/payments/create-intent", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    verify: (payload: {
      mode: "razorpay" | "sandbox";
      gatewayOrderId: string;
      paymentId: string;
      signature: string;
      amountPaise?: number;
    }) =>
      request<{ verified: boolean; paymentReference: string }>(
        "/payments/verify",
        {
          method: "POST",
          body: JSON.stringify(payload),
        }
      ),
  },

  orders: {
    create: (payload: {
      items: Array<{
        productId: number;
        quantity: number;
        selectedVariant?: string | null;
      }>;
      shipping_name: string;
      shipping_phone: string;
      shipping_address: string;
      payment_method: PaymentMethod;
      couponCode?: string;
      paymentReference?: string;
    }) =>
      request<{ order: Order }>("/orders", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    myOrders: () => request<{ orders: Order[] }>("/orders/my"),
    cancel: (id: number) =>
      request<{ order: Order }>(`/orders/${id}/cancel`, { method: "POST" }),
    downloadInvoice: (id: number) =>
      downloadFile(`/orders/${id}/invoice`, `invoice-order-${id}.pdf`),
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
    reviews: () => request<{ reviews: AdminReview[] }>("/admin/reviews"),
    emailLogs: () => request<{ logs: EmailLog[] }>("/admin/email-logs"),
    exportOrdersCsv: () =>
      downloadFile("/admin/export/orders.csv", "orders-export.csv"),
    exportProductsCsv: () =>
      downloadFile("/admin/export/products.csv", "inventory-export.csv"),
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
      smtp_host?: string;
      smtp_port?: number;
      smtp_user?: string;
      smtp_pass?: string;
      smtp_from?: string;
      google_client_id?: string;
      google_client_secret?: string;
      facebook_app_id?: string;
      facebook_app_secret?: string;
      github_client_id?: string;
      github_client_secret?: string;
    }) =>
      request<{ settings: StoreSettings }>("/admin/settings", {
        method: "PUT",
        body: JSON.stringify(payload),
      }),
    sendTestEmail: (toEmail: string) =>
      request<{ sent: boolean; to: string }>("/admin/settings/test-email", {
        method: "POST",
        body: JSON.stringify({ toEmail }),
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
