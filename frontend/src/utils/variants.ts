import { useEffect, useState } from "react";
import { resolveAssetUrl } from "../api/client";
import type { Product } from "../types";
import { COLOR_PHOTO_MAP, type ColorTone } from "./colorPhotoMap";

export function parseJsonStringArray(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.trim() !== "")
      : [];
  } catch {
    return [];
  }
}

interface ColorPalette {
  swatch: string;
  primary: string;
  secondary: string;
  bgStart: string;
  bgEnd: string;
}

const COLOR_PALETTES: Record<string, ColorPalette> = {
  "matte black": {
    swatch: "#1e293b",
    primary: "#1e293b",
    secondary: "#0f172a",
    bgStart: "#f1f5f9",
    bgEnd: "#e2e8f0",
  },
  "jet black": {
    swatch: "#0f172a",
    primary: "#111827",
    secondary: "#030712",
    bgStart: "#f1f5f9",
    bgEnd: "#cbd5e1",
  },
  "obsidian black": {
    swatch: "#111827",
    primary: "#18181b",
    secondary: "#09090b",
    bgStart: "#f4f4f5",
    bgEnd: "#d4d4d8",
  },
  "titanium black": {
    swatch: "#27272a",
    primary: "#27272a",
    secondary: "#18181b",
    bgStart: "#f4f4f5",
    bgEnd: "#e4e4e7",
  },
  obsidian: {
    swatch: "#111827",
    primary: "#18181b",
    secondary: "#09090b",
    bgStart: "#f4f4f5",
    bgEnd: "#d4d4d8",
  },
  black: {
    swatch: "#0f172a",
    primary: "#1e293b",
    secondary: "#0f172a",
    bgStart: "#f1f5f9",
    bgEnd: "#e2e8f0",
  },
  "midnight blue": {
    swatch: "#1e3a8a",
    primary: "#1d4ed8",
    secondary: "#1e3a8a",
    bgStart: "#eff6ff",
    bgEnd: "#bfdbfe",
  },
  "midnight navy": {
    swatch: "#172554",
    primary: "#1e40af",
    secondary: "#172554",
    bgStart: "#eff6ff",
    bgEnd: "#c7d2fe",
  },
  "cobalt blue": {
    swatch: "#2563eb",
    primary: "#2563eb",
    secondary: "#1d4ed8",
    bgStart: "#eff6ff",
    bgEnd: "#93c5fd",
  },
  cobalt: {
    swatch: "#2563eb",
    primary: "#2563eb",
    secondary: "#1d4ed8",
    bgStart: "#eff6ff",
    bgEnd: "#bfdbfe",
  },
  navy: {
    swatch: "#1e3a8a",
    primary: "#1e40af",
    secondary: "#172554",
    bgStart: "#eff6ff",
    bgEnd: "#dbeafe",
  },
  blue: {
    swatch: "#3b82f6",
    primary: "#2563eb",
    secondary: "#1e40af",
    bgStart: "#eff6ff",
    bgEnd: "#dbeafe",
  },
  "olive green": {
    swatch: "#4d7c0f",
    primary: "#4d7c0f",
    secondary: "#365314",
    bgStart: "#f7fee7",
    bgEnd: "#d9f99d",
  },
  "forest green": {
    swatch: "#166534",
    primary: "#15803d",
    secondary: "#14532d",
    bgStart: "#f0fdf4",
    bgEnd: "#bbf7d0",
  },
  "sage green": {
    swatch: "#65a30d",
    primary: "#65a30d",
    secondary: "#3f6212",
    bgStart: "#f7fee7",
    bgEnd: "#bef264",
  },
  green: {
    swatch: "#16a34a",
    primary: "#16a34a",
    secondary: "#15803d",
    bgStart: "#f0fdf4",
    bgEnd: "#bbf7d0",
  },
  "arctic white": {
    swatch: "#f8fafc",
    primary: "#e2e8f0",
    secondary: "#94a3b8",
    bgStart: "#e2e8f0",
    bgEnd: "#cbd5e1",
  },
  "cloud white": {
    swatch: "#ffffff",
    primary: "#f1f5f9",
    secondary: "#94a3b8",
    bgStart: "#e2e8f0",
    bgEnd: "#cbd5e1",
  },
  white: {
    swatch: "#ffffff",
    primary: "#e2e8f0",
    secondary: "#94a3b8",
    bgStart: "#e2e8f0",
    bgEnd: "#cbd5e1",
  },
  silver: {
    swatch: "#cbd5e1",
    primary: "#cbd5e1",
    secondary: "#64748b",
    bgStart: "#f8fafc",
    bgEnd: "#cbd5e1",
  },
  "slate grey": {
    swatch: "#64748b",
    primary: "#64748b",
    secondary: "#334155",
    bgStart: "#f1f5f9",
    bgEnd: "#cbd5e1",
  },
  "space grey": {
    swatch: "#475569",
    primary: "#475569",
    secondary: "#1e293b",
    bgStart: "#f1f5f9",
    bgEnd: "#cbd5e1",
  },
  charcoal: {
    swatch: "#334155",
    primary: "#334155",
    secondary: "#1e293b",
    bgStart: "#f1f5f9",
    bgEnd: "#cbd5e1",
  },
  "sand beige": {
    swatch: "#d6c5a9",
    primary: "#b59d79",
    secondary: "#786446",
    bgStart: "#fefce8",
    bgEnd: "#fef08a",
  },
  "espresso brown": {
    swatch: "#451a03",
    primary: "#78350f",
    secondary: "#451a03",
    bgStart: "#fffbeb",
    bgEnd: "#fde68a",
  },
  "tortoise brown": {
    swatch: "#78350f",
    primary: "#92400e",
    secondary: "#451a03",
    bgStart: "#fffbeb",
    bgEnd: "#fde68a",
  },
  tan: {
    swatch: "#b45309",
    primary: "#b45309",
    secondary: "#78350f",
    bgStart: "#fff7ed",
    bgEnd: "#fed7aa",
  },
  terracotta: {
    swatch: "#c2410c",
    primary: "#ea580c",
    secondary: "#9a3412",
    bgStart: "#fff7ed",
    bgEnd: "#fed7aa",
  },
  coral: {
    swatch: "#fb7185",
    primary: "#e11d48",
    secondary: "#9f1239",
    bgStart: "#fff1f2",
    bgEnd: "#fecdd3",
  },
  burgundy: {
    swatch: "#881337",
    primary: "#9f1239",
    secondary: "#4c0519",
    bgStart: "#fff1f2",
    bgEnd: "#fecdd3",
  },
  gold: {
    swatch: "#eab308",
    primary: "#ca8a04",
    secondary: "#854d0e",
    bgStart: "#fefce8",
    bgEnd: "#fef08a",
  },
  teal: {
    swatch: "#0d9488",
    primary: "#0d9488",
    secondary: "#115e59",
    bgStart: "#f0fdfa",
    bgEnd: "#99f6e4",
  },
};

const DEFAULT_PALETTE: ColorPalette = {
  swatch: "#6366f1",
  primary: "#4f46e5",
  secondary: "#312e81",
  bgStart: "#eef2ff",
  bgEnd: "#c7d2fe",
};

export function getColorPalette(colorName: string): ColorPalette {
  const key = colorName.trim().toLowerCase();
  if (COLOR_PALETTES[key]) return COLOR_PALETTES[key]!;

  for (const [token, palette] of Object.entries(COLOR_PALETTES)) {
    if (key.includes(token)) return palette;
  }
  return DEFAULT_PALETTE;
}

export function getColorHex(colorName: string): string {
  return getColorPalette(colorName).swatch;
}

export function formatVariantLabel(options: {
  color?: string | null;
  size?: string | null;
  variant?: string | null;
}): string | null {
  const parts = [options.color, options.size, options.variant]
    .map((p) => (p ? p.trim() : ""))
    .filter(Boolean);
  if (parts.length === 0) return null;
  return parts.join(" · ");
}

export function getDefaultVariantLabel(product: Product): string | null {
  const colors = parseJsonStringArray(product.colors);
  const sizes = parseJsonStringArray(product.sizes);
  const variants = parseJsonStringArray(product.variants);

  return formatVariantLabel({
    color: colors[0] ?? null,
    size: sizes[0] ?? null,
    variant: colors.length === 0 && sizes.length === 0 ? variants[0] ?? null : null,
  });
}

export function computeVariantUnitPrice(
  basePrice: number,
  sizesInput?: string | string[] | null,
  selectedVariantOrSize?: string | null
): number {
  const cleanBase = Number(basePrice);
  if (!Number.isFinite(cleanBase) || cleanBase <= 0 || !selectedVariantOrSize) {
    return cleanBase;
  }

  const sizes = Array.isArray(sizesInput)
    ? sizesInput
    : parseJsonStringArray(sizesInput);
  if (sizes.length <= 1) return cleanBase;

  const tokens = selectedVariantOrSize
    .split(/·|\||\/|,/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  let matchedIndex = -1;
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const idx = sizes.findIndex((s) => s.toLowerCase() === tokens[i]);
    if (idx !== -1) {
      matchedIndex = idx;
      break;
    }
  }

  if (matchedIndex <= 0) return cleanBase;

  const joined = sizes.join(" ").toLowerCase();
  let stepRate = 0.12;
  if (/(gb|tb|inch|mah)/.test(joined)) {
    stepRate = 0.18;
  } else if (/(^|\s)(xs|s|m|l|xl|xxl|uk\s*\d+)(\s|$)/.test(joined)) {
    stepRate = 0.04;
  }

  const rawPrice = cleanBase * (1 + matchedIndex * stepRate);
  if (cleanBase % 100 === 99 && rawPrice >= 199) {
    return Math.round((rawPrice + 1) / 100) * 100 - 1;
  }
  if (cleanBase % 10 === 9 && rawPrice >= 49) {
    return Math.round((rawPrice + 1) / 50) * 50 - 1;
  }
  return Math.round(rawPrice);
}

const svgRawCache = new Map<string, Promise<string>>();

function loadSvgTemplate(url: string): Promise<string> {
  const existing = svgRawCache.get(url);
  if (existing) return existing;

  const promise = fetch(url)
    .then((res) => (res.ok ? res.text() : ""))
    .catch(() => "");
  svgRawCache.set(url, promise);
  return promise;
}

const PRIMARY_HEXES =
  /#(0f172a|1e1b4b|ea580c|064e3b|14532d|581c87|9a3412|0e7490|451a03|ca8a04|4338ca)\b/gi;
const SECONDARY_HEXES =
  /#(1e293b|334155|312e81|7c2d12|78350f)\b/gi;

function recolorSvg(svgText: string, colorName: string): string {
  const palette = getColorPalette(colorName);
  let next = svgText
    .replace(
      /(<stop[^>]*offset="0%"[^>]*stop-color=")#[0-9a-fA-F]{3,8}(")/i,
      `$1${palette.bgStart}$2`
    )
    .replace(
      /(<stop[^>]*offset="100%"[^>]*stop-color=")#[0-9a-fA-F]{3,8}(")/i,
      `$1${palette.bgEnd}$2`
    )
    .replace(PRIMARY_HEXES, palette.primary)
    .replace(SECONDARY_HEXES, palette.secondary);

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(next)}`;
}

function matchColorTone(colorName: string): ColorTone | null {
  const key = colorName.trim().toLowerCase();
  if (/(black|obsidian|charcoal|space grey|titanium)/.test(key)) return "black";
  if (/(blue|navy|cobalt|teal)/.test(key)) return "blue";
  if (/(green|olive|sage)/.test(key)) return "green";
  if (/(white|silver|slate|grey|gray)/.test(key)) return "white";
  if (
    /(brown|tan|beige|terracotta|coral|burgundy|gold|copper|orange|red)/.test(
      key
    )
  ) {
    return "brown";
  }
  return null;
}

export function resolveColorTone(colorName: string): ColorTone {
  return matchColorTone(colorName) ?? "black";
}

export function resolveOrderItemImageUrl(
  imageUrl?: string | null,
  selectedVariant?: string | null
): string | null {
  const raw = imageUrl?.trim();
  if (!raw) return null;

  if (selectedVariant) {
    const colorPart = selectedVariant.split("·")[0]?.trim() ?? "";
    const matchedTone = matchColorTone(colorPart);
    if (matchedTone) {
      const variantUrl = COLOR_PHOTO_MAP[raw]?.[matchedTone];
      if (variantUrl) return resolveAssetUrl(variantUrl);
    }
  }
  return resolveAssetUrl(raw);
}

export function useColorizedProductImage(
  imageUrl: string,
  selectedColor: string | null,
  colorIndex = 0,
  galleryImages?: string[]
): string {
  const effectiveUrl = resolveAssetUrl(imageUrl);
  const isLocalSvg =
    effectiveUrl.startsWith("/images/") &&
    effectiveUrl.toLowerCase().endsWith(".svg");

  const galleryMatch =
    selectedColor &&
    galleryImages &&
    galleryImages.length > 1 &&
    colorIndex > 0 &&
    galleryImages[colorIndex]
      ? resolveAssetUrl(galleryImages[colorIndex]!)
      : null;

  const toneMatch =
    !isLocalSvg && selectedColor
      ? COLOR_PHOTO_MAP[imageUrl]?.[resolveColorTone(selectedColor)] ?? null
      : null;

  const targetPhotoUrl = galleryMatch ?? toneMatch ?? effectiveUrl;
  const [resolvedUrl, setResolvedUrl] = useState<string>(targetPhotoUrl);

  useEffect(() => {
    if (!isLocalSvg || !selectedColor) {
      setResolvedUrl(targetPhotoUrl);
      return;
    }

    let cancelled = false;
    void loadSvgTemplate(effectiveUrl).then((svgText) => {
      if (cancelled) return;
      if (!svgText || !svgText.includes("<svg")) {
        setResolvedUrl(effectiveUrl);
        return;
      }
      setResolvedUrl(recolorSvg(svgText, selectedColor));
    });

    return () => {
      cancelled = true;
    };
  }, [effectiveUrl, targetPhotoUrl, selectedColor, isLocalSvg]);

  return resolvedUrl;
}
