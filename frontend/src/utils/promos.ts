import type { PromoBanner, PromoTheme } from "../types";

const THEME_CYCLE: PromoTheme[] = ["orange", "blue", "dark", "teal", "purple"];

const IMAGE_CYCLE = [
  "/images/headphones.svg",
  "/images/smartwatch.svg",
  "/images/sneakers.svg",
  "/images/lamp.svg",
  "/images/backpack.svg",
];

export const DEFAULT_PROMOS: PromoBanner[] = [
  {
    badge: "UP TO 40% OFF",
    text: "Electronics Mega Sale",
    subtitle: "Headphones & Keyboards from ₹4,999*",
    offerStrip: "BANK OFFER · 10% Instant Discount on UPI & Cards*",
    imageUrl: "/images/headphones.svg",
    theme: "orange",
    category: "electronics",
  },
  {
    badge: "BESTSELLER",
    text: "PulseFit Pro Smartwatch",
    subtitle: "AMOLED GPS · From ₹6,499*",
    offerStrip: "NO COST EMI · Extra ₹500 OFF on Pre-paid Orders*",
    imageUrl: "/images/smartwatch.svg",
    theme: "blue",
    category: "electronics",
  },
  {
    badge: "FRESH DROP",
    text: "UrbanStride Knit Sneakers",
    subtitle: "Everyday Comfort · Starting ₹2,499*",
    offerStrip: "FREE DELIVERY · Easy 7-Day Returns*",
    imageUrl: "/images/sneakers.svg",
    theme: "dark",
    category: "fashion",
  },
  {
    badge: "HOME FEST",
    text: "Workspace & Living Deals",
    subtitle: "Minimal Lamps & Coffee Sets from ₹1,799*",
    offerStrip: "COMBO DEAL · Buy 2 & Save Extra 15%*",
    imageUrl: "/images/lamp.svg",
    theme: "teal",
    category: "home-living",
  },
  {
    badge: "TRAVEL GEAR",
    text: "Nomad Tech Backpack 22L",
    subtitle: "Water-Resistant · Only ₹2,999*",
    offerStrip: "LIMITED OFFER · Free Express Shipping Above ₹999*",
    imageUrl: "/images/backpack.svg",
    theme: "purple",
    category: "accessories",
  },
];

export function parsePromoBanners(raw?: string | null): PromoBanner[] {
  if (!raw) return DEFAULT_PROMOS;
  try {
    const parsed = JSON.parse(raw) as PromoBanner[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_PROMOS;
    }
    const valid = parsed
      .filter(
        (item) =>
          item &&
          typeof item.badge === "string" &&
          typeof item.text === "string" &&
          item.badge.trim() &&
          item.text.trim()
      )
      .map((item, idx) => ({
        ...item,
        subtitle: item.subtitle?.trim() || "Limited-time storewide deal",
        offerStrip:
          item.offerStrip?.trim() ||
          "INSTANT OFFER · Free Delivery on Orders Above ₹999*",
        imageUrl:
          item.imageUrl?.trim() ||
          IMAGE_CYCLE[idx % IMAGE_CYCLE.length] ||
          "/images/headphones.svg",
        theme: item.theme ?? THEME_CYCLE[idx % THEME_CYCLE.length] ?? "orange",
      }));
    return valid.length > 0 ? valid : DEFAULT_PROMOS;
  } catch {
    return DEFAULT_PROMOS;
  }
}
