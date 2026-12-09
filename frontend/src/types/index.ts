export type UserRole = "customer" | "admin";

export type AdminSection =
  | "overview"
  | "products"
  | "categories"
  | "orders"
  | "users"
  | "support"
  | "settings";

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active?: number;
  phone?: string | null;
  address?: string | null;
  created_at?: string;
}

export interface ProfileUpdateInput {
  name?: string;
  email?: string;
  phone?: string | null;
  address?: string | null;
  currentPassword?: string;
  newPassword?: string;
}

export interface AdminUser extends User {
  is_active: number;
  created_at: string;
  orderCount: number;
  totalSpent: number;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  productCount: number;
}

export interface Product {
  id: number;
  category_id: number | null;
  category_name: string | null;
  category_slug: string | null;
  name: string;
  slug: string;
  description: string;
  price: number;
  stock: number;
  image_url: string;
  featured: number;
  created_at: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type OrderStatus =
  | "pending"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export type PaymentMethod = "cod" | "card" | "upi";

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
  unit_price: number;
  quantity: number;
}

export interface Order {
  id: number;
  user_id: number;
  customer_name?: string;
  customer_email?: string;
  total_amount: number;
  status: OrderStatus;
  shipping_name: string;
  shipping_phone: string;
  shipping_address: string;
  payment_method: PaymentMethod;
  created_at: string;
  items: OrderItem[];
}

export type ProductInput = {
  name: string;
  description: string;
  price: number;
  stock: number;
  category_id: number | null;
  image_url: string;
  featured: boolean;
};

export type PromoTheme = "orange" | "blue" | "dark" | "teal" | "purple";

export interface PromoBanner {
  badge: string;
  text: string;
  subtitle?: string;
  offerStrip?: string;
  imageUrl?: string;
  theme?: PromoTheme;
  category?: string;
}

export interface StoreSettings {
  store_name: string;
  hero_title: string;
  hero_subtitle: string;
  shipping_fee: number;
  free_shipping_above: number;
  allow_registration: number;
  maintenance_mode: number;
  promo_banners?: string | null;
}

export interface AdminOverview {
  stats: {
    totalRevenue: number;
    totalOrders: number;
    pendingOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    totalProducts: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalUsers: number;
    activeUsers: number;
    adminCount: number;
  };
  lowStockProducts: Array<{
    id: number;
    name: string;
    stock: number;
    price: number;
  }>;
  recentOrders: Array<{
    id: number;
    customer_name: string;
    total_amount: number;
    status: OrderStatus;
    created_at: string;
  }>;
}

export interface SupportChat {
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

export interface SupportMessage {
  id: number;
  chat_id: number;
  sender_role: "customer" | "admin";
  sender_name: string;
  message: string;
  is_read: number;
  created_at: string;
}
