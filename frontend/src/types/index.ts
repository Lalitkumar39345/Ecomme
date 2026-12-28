export type UserRole = "customer" | "admin";

export type AdminSection =
  | "overview"
  | "products"
  | "categories"
  | "orders"
  | "users"
  | "coupons"
  | "reviews"
  | "support"
  | "emails"
  | "settings";

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  auth_provider?: "local" | "google" | "facebook" | "github";
  hasPassword?: boolean;
  is_active?: number;
  phone?: string | null;
  address?: string | null;
  created_at?: string;
}

export interface OAuthProvidersStatus {
  google: boolean;
  facebook: boolean;
  github: boolean;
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
  gallery_urls?: string | null;
  variants?: string | null;
  colors?: string | null;
  sizes?: string | null;
  featured: number;
  avgRating?: number;
  reviewCount?: number;
  created_at: string;
}

export interface ProductReview {
  id: number;
  product_id: number;
  user_id: number;
  user_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface AdminReview extends ProductReview {
  product_name: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedVariant?: string | null;
}

export type OrderStatus =
  | "pending"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export type PaymentMethod = "cod" | "card" | "upi";

export type PaymentStatus = "unpaid" | "paid" | "refunded";

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
  product_image_url?: string | null;
  selected_variant?: string | null;
  unit_price: number;
  quantity: number;
}

export interface Order {
  id: number;
  user_id: number;
  customer_name?: string;
  customer_email?: string;
  total_amount: number;
  discount_amount?: number;
  shipping_fee?: number;
  coupon_code?: string | null;
  status: OrderStatus;
  shipping_name: string;
  shipping_phone: string;
  shipping_address: string;
  payment_method: PaymentMethod;
  payment_status?: PaymentStatus;
  payment_reference?: string | null;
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
  gallery_urls?: string[];
  variants?: string[];
  colors?: string[];
  sizes?: string[];
  featured: boolean;
};

export type DiscountType = "percent" | "flat";

export interface Coupon {
  id: number;
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  min_order_amount: number;
  max_discount: number | null;
  usage_limit: number | null;
  used_count: number;
  is_active: number;
  expires_at: string | null;
  created_at: string;
}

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
  smtp_host?: string | null;
  smtp_port?: number;
  smtp_user?: string | null;
  smtp_from?: string | null;
  hasSmtpPass?: boolean;
  google_client_id?: string | null;
  hasGoogleSecret?: boolean;
  facebook_app_id?: string | null;
  hasFacebookSecret?: boolean;
  github_client_id?: string | null;
  hasGithubSecret?: boolean;
}

export interface DailySale {
  day: string;
  revenue: number;
  orders: number;
}

export interface CategorySale {
  categoryName: string;
  revenue: number;
  units: number;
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
  dailySales: DailySale[];
  categorySales: CategorySale[];
}

export interface EmailLog {
  id: number;
  recipient_email: string;
  subject: string;
  body: string;
  status: "sent" | "logged" | "failed";
  created_at: string;
}

export interface PaymentIntentResponse {
  mode: "razorpay" | "sandbox";
  keyId?: string;
  gatewayOrderId: string;
  amount: number;
  amountPaise: number;
  currency: string;
  sandboxToken?: string;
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
