import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import { env } from "../config/env.js";
import type { OrderStatus, PaymentMethod, PaymentStatus } from "../types/index.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");
const FRONTEND_PUBLIC_DIR = path.resolve(__dirname, "../../../frontend/public");

export interface InvoiceOrderItem {
  product_name: string;
  product_image_url?: string | null;
  selected_variant: string | null;
  unit_price: number;
  quantity: number;
}

export interface InvoiceOrderData {
  id: number;
  created_at: string;
  shipping_name: string;
  shipping_phone: string;
  shipping_address: string;
  customer_email?: string | null;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  discount_amount: number;
  shipping_fee: number;
  coupon_code: string | null;
  total_amount: number;
  items: InvoiceOrderItem[];
}

function isSupportedPdfImageBuffer(buf: Buffer): boolean {
  if (buf.length < 4) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return true;
  }
  return false;
}

function resolveColorTone(colorName: string): string {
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
  return "black";
}

function buildCandidateImageUrls(
  imageUrl?: string | null,
  selectedVariant?: string | null
): string[] {
  const raw = imageUrl?.trim();
  if (!raw) return [];

  const candidates: string[] = [];
  if (selectedVariant) {
    const colorPart = selectedVariant.split("·")[0]?.trim();
    const match = raw.match(/^\/images\/([^/]+)\.(jpg|jpeg|png)$/i);
    if (colorPart && match?.[1]) {
      const tone = resolveColorTone(colorPart);
      candidates.push(`/images/variants/${match[1]}-${tone}.jpg`);
    }
  }
  candidates.push(raw);
  return candidates;
}

async function readLocalImage(assetUrl: string): Promise<Buffer | null> {
  let filePath: string | null = null;
  if (assetUrl.startsWith("/uploads/")) {
    const rel = assetUrl.slice("/uploads/".length);
    const resolved = path.resolve(UPLOADS_DIR, rel);
    if (resolved.startsWith(UPLOADS_DIR)) {
      filePath = resolved;
    }
  } else if (assetUrl.startsWith("/images/")) {
    const rel = assetUrl.slice(1);
    const resolved = path.resolve(FRONTEND_PUBLIC_DIR, rel);
    if (resolved.startsWith(FRONTEND_PUBLIC_DIR)) {
      filePath = resolved;
    }
  }

  if (!filePath) return null;
  try {
    const buf = await fs.readFile(filePath);
    return isSupportedPdfImageBuffer(buf) ? buf : null;
  } catch {
    return null;
  }
}

async function fetchRemoteImage(assetUrl: string): Promise<Buffer | null> {
  let targetUrl: string | null = null;
  if (/^https?:\/\//i.test(assetUrl)) {
    targetUrl = assetUrl;
  } else if (assetUrl.startsWith("/uploads/") && env.apiPublicUrl) {
    targetUrl = `${env.apiPublicUrl}${assetUrl}`;
  } else if (assetUrl.startsWith("/") && env.corsOrigin) {
    targetUrl = `${env.corsOrigin}${assetUrl}`;
  }

  if (!targetUrl) return null;
  try {
    const res = await fetch(targetUrl, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return isSupportedPdfImageBuffer(buf) ? buf : null;
  } catch {
    return null;
  }
}

async function loadItemThumbnail(
  imageUrl?: string | null,
  selectedVariant?: string | null
): Promise<Buffer | null> {
  const candidates = buildCandidateImageUrls(imageUrl, selectedVariant);
  for (const candidate of candidates) {
    const localBuf = await readLocalImage(candidate);
    if (localBuf) return localBuf;
  }
  for (const candidate of candidates) {
    const remoteBuf = await fetchRemoteImage(candidate);
    if (remoteBuf) return remoteBuf;
  }
  return null;
}

/**
 * Generates an official A4 PDF tax invoice buffer for the given order.
 */
export async function generateInvoicePdfBuffer(
  order: InvoiceOrderData,
  storeName: string
): Promise<Buffer> {
  const thumbnails = await Promise.all(
    order.items.map((item) =>
      loadItemThumbnail(item.product_image_url, item.selected_variant)
    )
  );

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 0 });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const formatInr = (amount: number): string =>
      `INR ${amount.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;

    const pageWidth = doc.page.width;
    const marginX = 40;
    const contentWidth = pageWidth - marginX * 2;
    const invoiceNumber = `INV-${String(order.id).padStart(5, "0")}`;
    const formattedDate = new Date(order.created_at).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });

    // Top dark navy banner
    doc.rect(0, 0, pageWidth, 94).fill("#0f172a");
    doc.rect(0, 94, pageWidth, 4).fill("#4f46e5");

    doc
      .font("Helvetica-Bold")
      .fontSize(22)
      .fillColor("#ffffff")
      .text(storeName, marginX, 26, { width: 280 });
    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor("#cbd5e1")
      .text("Official Tax Invoice & Order Receipt", marginX, 55, {
        width: 280,
      });

    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .fillColor("#a5b4fc")
      .text("TAX INVOICE", marginX, 24, {
        width: contentWidth,
        align: "right",
      });
    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor("#ffffff")
      .text(invoiceNumber, marginX, 39, {
        width: contentWidth,
        align: "right",
      });
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#cbd5e1")
      .text(formattedDate, marginX, 61, {
        width: contentWidth,
        align: "right",
      });

    // Two-column billing and order metadata cards
    let y = 118;
    const gap = 14;
    const cardWidth = (contentWidth - gap) / 2;
    const rightCardX = marginX + cardWidth + gap;
    const addressText = order.shipping_address.trim();
    const addressHeight = doc
      .font("Helvetica")
      .fontSize(9.5)
      .heightOfString(addressText, { width: cardWidth - 28 });
    const cardHeight = Math.max(104, 88 + addressHeight);

    doc
      .roundedRect(marginX, y, cardWidth, cardHeight, 8)
      .fillAndStroke("#f8fafc", "#e2e8f0");
    doc
      .roundedRect(rightCardX, y, cardWidth, cardHeight, 8)
      .fillAndStroke("#f8fafc", "#e2e8f0");

    // Left card: Billed & Shipped To
    doc
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .fillColor("#4f46e5")
      .text("BILLED & SHIPPED TO", marginX + 14, y + 12);
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor("#0f172a")
      .text(order.shipping_name, marginX + 14, y + 27, {
        width: cardWidth - 28,
      });
    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor("#475569")
      .text(`Phone: ${order.shipping_phone}`, marginX + 14, y + 44, {
        width: cardWidth - 28,
      });
    if (order.customer_email) {
      doc.text(`Email: ${order.customer_email}`, marginX + 14, y + 58, {
        width: cardWidth - 28,
      });
    }
    doc.text(
      addressText,
      marginX + 14,
      order.customer_email ? y + 73 : y + 59,
      { width: cardWidth - 28 }
    );

    // Right card: Order & Payment Details
    doc
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .fillColor("#4f46e5")
      .text("ORDER & PAYMENT DETAILS", rightCardX + 14, y + 12);

    const metaPairs: Array<[string, string, string?]> = [
      ["Order ID", `#${order.id}`],
      ["Order Status", order.status.toUpperCase()],
      ["Payment Method", order.payment_method.toUpperCase()],
      [
        "Payment Status",
        order.payment_status.toUpperCase(),
        order.payment_status === "paid" ? "#16a34a" : "#b45309",
      ],
    ];
    let metaY = y + 30;
    for (const [label, value, valueColor] of metaPairs) {
      doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor("#64748b")
        .text(label, rightCardX + 14, metaY, { width: 100 });
      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor(valueColor ?? "#0f172a")
        .text(value, rightCardX + 114, metaY, {
          width: cardWidth - 128,
          align: "right",
        });
      metaY += 17;
    }

    // Items table
    y += cardHeight + 22;
    const colItemW = 258;
    const colQtyW = 48;
    const colRateW = 102;
    const colTotalW = contentWidth - colItemW - colQtyW - colRateW;
    const colQtyX = marginX + colItemW;
    const colRateX = colQtyX + colQtyW;
    const colTotalX = colRateX + colRateW;

    const drawTableHeader = (headerY: number): number => {
      doc
        .roundedRect(marginX, headerY, contentWidth, 28, 6)
        .fill("#1e293b");
      doc
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .fillColor("#f8fafc");
      doc.text("ITEM DESCRIPTION", marginX + 12, headerY + 10, {
        width: colItemW - 12,
      });
      doc.text("QTY", colQtyX, headerY + 10, {
        width: colQtyW,
        align: "center",
      });
      doc.text("UNIT PRICE", colRateX, headerY + 10, {
        width: colRateW,
        align: "right",
      });
      doc.text("TOTAL", colTotalX, headerY + 10, {
        width: colTotalW - 12,
        align: "right",
      });
      return headerY + 32;
    };

    y = drawTableHeader(y);

    let itemsSubtotal = 0;
    order.items.forEach((item, index) => {
      const unitPrice = Number(item.unit_price);
      const lineTotal = unitPrice * item.quantity;
      itemsSubtotal += lineTotal;

      const thumbBuf = thumbnails[index] ?? null;
      const thumbSize = 28;
      const hasThumb = thumbBuf !== null;
      const textX = hasThumb ? marginX + 10 + thumbSize + 10 : marginX + 12;
      const textWidth = hasThumb
        ? colItemW - (10 + thumbSize + 18)
        : colItemW - 18;

      const nameHeight = doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .heightOfString(item.product_name, { width: textWidth });
      const rowHeight = Math.max(
        hasThumb ? 42 : item.selected_variant ? 40 : 32,
        nameHeight + (item.selected_variant ? 22 : 14)
      );

      if (y + rowHeight > doc.page.height - 170) {
        doc.addPage();
        y = 42;
        y = drawTableHeader(y);
      }

      if (index % 2 === 1) {
        doc.rect(marginX, y, contentWidth, rowHeight).fill("#f8fafc");
      }

      if (thumbBuf) {
        const thumbX = marginX + 10;
        const thumbY = y + (rowHeight - thumbSize) / 2;
        try {
          doc.save();
          doc.roundedRect(thumbX, thumbY, thumbSize, thumbSize, 5).clip();
          doc.rect(thumbX, thumbY, thumbSize, thumbSize).fill("#ffffff");
          doc.image(thumbBuf, thumbX, thumbY, {
            fit: [thumbSize, thumbSize],
            align: "center",
            valign: "center",
          });
          doc.restore();
          doc
            .roundedRect(thumbX, thumbY, thumbSize, thumbSize, 5)
            .lineWidth(0.6)
            .strokeColor("#cbd5e1")
            .stroke();
        } catch {
          // Ignore malformed thumbnail image so invoice generation stays resilient
        }
      }

      const contentBlockHeight =
        nameHeight + (item.selected_variant ? 13 : 0);
      const textStartY =
        hasThumb && rowHeight > contentBlockHeight + 12
          ? y + (rowHeight - contentBlockHeight) / 2
          : y + 8;

      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor("#0f172a")
        .text(item.product_name, textX, textStartY, {
          width: textWidth,
        });

      if (item.selected_variant) {
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor("#64748b")
          .text(
            `Variant: ${item.selected_variant}`,
            textX,
            textStartY + nameHeight + 2,
            {
              width: textWidth,
            }
          );
      }

      const numericY = y + (rowHeight - 10) / 2;
      doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor("#334155")
        .text(String(item.quantity), colQtyX, numericY, {
          width: colQtyW,
          align: "center",
        })
        .text(formatInr(unitPrice), colRateX, numericY, {
          width: colRateW,
          align: "right",
        });

      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor("#0f172a")
        .text(formatInr(lineTotal), colTotalX, numericY, {
          width: colTotalW - 12,
          align: "right",
        });

      y += rowHeight;
      doc
        .moveTo(marginX, y)
        .lineTo(marginX + contentWidth, y)
        .lineWidth(0.75)
        .strokeColor("#e2e8f0")
        .stroke();
    });

    // Summary totals box on the right
    y += 18;
    const summaryWidth = 248;
    const summaryX = marginX + contentWidth - summaryWidth;
    const discountAmount = Number(order.discount_amount);
    const shippingFee = Number(order.shipping_fee);
    const hasDiscount = discountAmount > 0;
    const summaryHeight = hasDiscount ? 114 : 94;

    if (y + summaryHeight > doc.page.height - 70) {
      doc.addPage();
      y = 48;
    }

    doc
      .roundedRect(summaryX, y, summaryWidth, summaryHeight, 8)
      .fillAndStroke("#f8fafc", "#e2e8f0");

    let sy = y + 14;
    const drawSummaryRow = (
      label: string,
      value: string,
      color = "#334155"
    ): void => {
      doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor("#64748b")
        .text(label, summaryX + 14, sy, { width: 120 });
      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor(color)
        .text(value, summaryX + 124, sy, {
          width: summaryWidth - 138,
          align: "right",
        });
      sy += 19;
    };

    drawSummaryRow("Items Subtotal", formatInr(itemsSubtotal));
    if (hasDiscount) {
      drawSummaryRow(
        `Discount (${order.coupon_code ?? "COUPON"})`,
        `- ${formatInr(discountAmount)}`,
        "#16a34a"
      );
    }
    drawSummaryRow(
      "Shipping Fee",
      shippingFee === 0 ? "FREE" : formatInr(shippingFee),
      shippingFee === 0 ? "#16a34a" : "#334155"
    );

    const totalStripY = y + summaryHeight - 36;
    doc.roundedRect(summaryX, totalStripY, summaryWidth, 36, 8).fill("#eef2ff");
    doc.rect(summaryX, totalStripY, summaryWidth, 6).fill("#eef2ff");
    doc
      .moveTo(summaryX, totalStripY)
      .lineTo(summaryX + summaryWidth, totalStripY)
      .lineWidth(1)
      .strokeColor("#c7d2fe")
      .stroke();

    doc
      .font("Helvetica-Bold")
      .fontSize(10.5)
      .fillColor("#1e1b4b")
      .text("Grand Total", summaryX + 14, totalStripY + 11, { width: 100 });
    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor("#4f46e5")
      .text(
        formatInr(Number(order.total_amount)),
        summaryX + 110,
        totalStripY + 10,
        {
          width: summaryWidth - 124,
          align: "right",
        }
      );

    // Footer
    const footerY = Math.max(y + summaryHeight + 36, doc.page.height - 64);
    doc
      .moveTo(marginX, footerY - 12)
      .lineTo(marginX + contentWidth, footerY - 12)
      .lineWidth(0.75)
      .strokeColor("#e2e8f0")
      .stroke();
    doc
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .fillColor("#334155")
      .text(`Thank you for shopping with ${storeName}!`, marginX, footerY, {
        width: contentWidth,
        align: "center",
      });
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor("#94a3b8")
      .text(
        "This is a computer-generated tax invoice and does not require a signature.",
        marginX,
        footerY + 14,
        { width: contentWidth, align: "center" }
      );

    doc.end();
  });
}
