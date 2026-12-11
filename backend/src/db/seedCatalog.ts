import type { RowDataPacket } from "mysql2/promise";
import { ensureSchemaAndSeed, pool } from "../config/db.js";

interface CategoryDef {
  name: string;
  slug: string;
  description: string;
}

interface ProductTemplate {
  categorySlug: string;
  name: string;
  description: string;
  price: number;
  stock: number;
  imageUrl: string;
  featured: 0 | 1;
  variants?: string[];
  colors?: string[];
  sizes?: string[];
}

const COLOR_PALETTES: Record<string, string[]> = {
  electronics: ["Matte Black", "Midnight Blue", "Silver", "Slate Grey"],
  fashion: ["Jet Black", "Midnight Navy", "Olive Green", "Arctic White", "Terracotta"],
  "home-living": ["Charcoal", "Sand Beige", "Forest Green", "Arctic White"],
  accessories: ["Obsidian Black", "Espresso Brown", "Cobalt Blue", "Olive Green"],
  "sports-fitness": ["Jet Black", "Coral", "Cobalt Blue", "Forest Green"],
  "books-stationery": ["Midnight Navy", "Terracotta", "Forest Green", "Slate Grey"],
};

function resolveColorsAndSizes(
  categorySlug: string,
  imageUrl: string,
  name: string
): { colors: string[]; sizes: string[] } {
  const lower = `${imageUrl} ${name}`.toLowerCase();

  let colors = COLOR_PALETTES[categorySlug] ?? COLOR_PALETTES.electronics!;
  if (lower.includes("wallet") || lower.includes("folio")) {
    colors = ["Espresso Brown", "Jet Black", "Tan", "Midnight Navy"];
  } else if (lower.includes("sneakers") || lower.includes("runner") || lower.includes("loafer")) {
    colors = ["Obsidian Black", "Arctic White", "Cobalt Blue", "Coral"];
  } else if (lower.includes("sunglasses") || lower.includes("glasses")) {
    colors = ["Matte Black", "Tortoise Brown", "Silver", "Gold"];
  }

  let sizes = ["Standard", "Medium", "Large"];
  if (lower.includes("sneakers") || lower.includes("runner") || lower.includes("loafer")) {
    sizes = ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"];
  } else if (
    lower.includes("hoodie") ||
    lower.includes("jacket") ||
    lower.includes("tshirt") ||
    lower.includes("tee") ||
    lower.includes("overshirt") ||
    lower.includes("shirt")
  ) {
    sizes = ["S", "M", "L", "XL", "XXL"];
  } else if (lower.includes("smartwatch") || lower.includes("watch") || lower.includes("band")) {
    sizes = ["40mm", "44mm", "46mm"];
  } else if (lower.includes("tablet")) {
    sizes = ["64GB", "128GB", "256GB"];
  } else if (lower.includes("monitor")) {
    sizes = ["24-inch", "27-inch", "32-inch"];
  } else if (lower.includes("backpack") || lower.includes("duffel") || lower.includes("bag") || lower.includes("tote")) {
    sizes = ["18L", "22L", "28L"];
  } else if (lower.includes("bottle") || lower.includes("flask") || lower.includes("kettle") || lower.includes("jug") || lower.includes("mug")) {
    sizes = ["500ml", "750ml", "1L"];
  } else if (lower.includes("notebook") || lower.includes("planner") || lower.includes("pad") || lower.includes("journal")) {
    sizes = ["A6 Pocket", "A5 Standard", "A4 Studio"];
  } else if (lower.includes("sunglasses") || lower.includes("glasses")) {
    sizes = ["Narrow (48mm)", "Medium (52mm)", "Wide (55mm)"];
  } else if (lower.includes("earbuds") || lower.includes("headphones") || lower.includes("headset") || lower.includes("speaker")) {
    sizes = ["Standard", "Pro ANC"];
  } else if (lower.includes("powerbank") || lower.includes("bank")) {
    sizes = ["10000mAh", "20000mAh"];
  } else if (lower.includes("chair")) {
    sizes = ["Standard", "Tall Back"];
  }

  return { colors, sizes };
}

interface CategoryIdRow extends RowDataPacket {
  id: number;
  slug: string;
}

const EXTRA_CATEGORIES: CategoryDef[] = [
  {
    name: "Electronics",
    slug: "electronics",
    description: "Headphones, smartwatches, and everyday tech essentials",
  },
  {
    name: "Fashion",
    slug: "fashion",
    description: "Modern apparel, sneakers, and accessories",
  },
  {
    name: "Home & Living",
    slug: "home-living",
    description: "Minimal decor, lamps, and workspace upgrades",
  },
  {
    name: "Accessories",
    slug: "accessories",
    description: "Backpacks, bottles, and daily carry gear",
  },
  {
    name: "Sports & Fitness",
    slug: "sports-fitness",
    description: "Gym gear, hydration, running essentials, and recovery",
  },
  {
    name: "Books & Stationery",
    slug: "books-stationery",
    description: "Notebooks, desk planners, pens, and productivity tools",
  },
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const CATALOG_PRODUCTS: ProductTemplate[] = [
  // Electronics (24)
  {
    categorySlug: "electronics",
    name: "SonicBuds Pro TWS Earbuds",
    description: "Hybrid ANC true wireless earbuds with 36-hour charging case, quad-mic ENC, and IPX5 splash resistance.",
    price: 2499,
    stock: 42,
    imageUrl: "/images/earbuds.svg",
    featured: 1,
    variants: ["Obsidian Black", "Arctic White", "Cobalt Blue"],
  },
  {
    categorySlug: "electronics",
    name: "BassPulse Mini Bluetooth Speaker",
    description: "Compact 16W wireless speaker with passive radiator bass, stereo pairing, and 14-hour playback.",
    price: 1899,
    stock: 35,
    imageUrl: "/images/speaker.svg",
    featured: 0,
    variants: ["Charcoal", "Forest Green"],
  },
  {
    categorySlug: "electronics",
    name: "GlideMaster Wireless Ergonomic Mouse",
    description: "Silent multi-device Bluetooth & 2.4GHz mouse with 4000 DPI optical sensor and USB-C fast charging.",
    price: 1599,
    stock: 48,
    imageUrl: "/images/mouse.svg",
    featured: 0,
    variants: ["Graphite", "Silver"],
  },
  {
    categorySlug: "electronics",
    name: "VoltCore 20000mAh 65W Power Bank",
    description: "Laptop-grade PD 3.0 power bank with digital wattage display and dual USB-C fast output ports.",
    price: 2999,
    stock: 29,
    imageUrl: "/images/powerbank.svg",
    featured: 1,
  },
  {
    categorySlug: "electronics",
    name: "SlateTab 11-Inch Productivity Tablet",
    description: "2K IPS display tablet with octa-core processor, 128GB storage, stylus support, and quad speakers.",
    price: 18999,
    stock: 14,
    imageUrl: "/images/tablet.svg",
    featured: 1,
    variants: ["128GB Wi-Fi", "256GB Wi-Fi"],
  },
  {
    categorySlug: "electronics",
    name: "ClearView 2K QHD Autofocus Webcam",
    description: "Studio-clarity webcam with built-in privacy shutter, dual stereo mics, and low-light correction.",
    price: 2799,
    stock: 26,
    imageUrl: "/images/webcam.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "UltraSharp 27-Inch QHD IPS Monitor",
    description: "Frameless 100Hz creator monitor with 99% sRGB color accuracy, USB-C display input, and height-adjustable stand.",
    price: 17499,
    stock: 11,
    imageUrl: "/images/monitor.svg",
    featured: 1,
  },
  {
    categorySlug: "electronics",
    name: "AeroBeats Studio Lite Over-Ear Headset",
    description: "Lightweight wireless over-ear headphones tuned for balanced vocals, fold-flat hinges, and 32-hour battery.",
    price: 3199,
    stock: 31,
    imageUrl: "/images/headphones.svg",
    featured: 0,
    variants: ["Matte Black", "Sand Beige"],
  },
  {
    categorySlug: "electronics",
    name: "ChronoFit Active AMOLED Band",
    description: "Slim fitness band with SpO2 sensor, 100+ sports modes, sleep insights, and 10-day standby.",
    price: 2699,
    stock: 50,
    imageUrl: "/images/smartwatch.svg",
    featured: 0,
    variants: ["Black", "Navy", "Coral"],
  },
  {
    categorySlug: "electronics",
    name: "TypePro 65% Low-Profile Wireless Keyboard",
    description: "Ultra-slim aluminum mechanical keyboard with Mac/Windows layout switch and white LED backlight.",
    price: 4699,
    stock: 19,
    imageUrl: "/images/keyboard.svg",
    featured: 0,
    variants: ["Red Switch", "Brown Switch"],
  },
  {
    categorySlug: "electronics",
    name: "PocketPod Air Gaming Earbuds",
    description: "45ms ultra-low latency TWS earbuds with RGB breathing case and crisp positional audio.",
    price: 1499,
    stock: 60,
    imageUrl: "/images/earbuds.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "BoomBox 360 Waterproof Outdoor Speaker",
    description: "IP67 dust and waterproof 30W party speaker with fabric wrap and lanyard strap.",
    price: 3999,
    stock: 22,
    imageUrl: "/images/speaker.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "SwiftClick Vertical Ergo Mouse",
    description: "57-degree wrist-friendly vertical wireless mouse designed to reduce forearm strain during long workdays.",
    price: 1799,
    stock: 27,
    imageUrl: "/images/mouse.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "MagSnap 10000mAh Magnetic Power Bank",
    description: "Snap-on 15W wireless charging bank with foldable kickstand and 20W USB-C wired fast charge.",
    price: 2199,
    stock: 38,
    imageUrl: "/images/powerbank.svg",
    featured: 0,
    variants: ["Slate Grey", "Cobalt"],
  },
  {
    categorySlug: "electronics",
    name: "NotePad E-Ink Reading Tablet 8-Inch",
    description: "Glare-free warm front-lit reader tablet with weeks-long battery life and note-taking pen.",
    price: 12999,
    stock: 12,
    imageUrl: "/images/tablet.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "StreamCam 1080p Ring-Light Webcam",
    description: "Built-in 3-level LED ring light webcam ideal for video calls, online classes, and live streaming.",
    price: 2299,
    stock: 33,
    imageUrl: "/images/webcam.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "ViewDock 24-Inch Full HD Desk Monitor",
    description: "Crisp 75Hz anti-glare office monitor with flicker-free eye care and HDMI + VGA inputs.",
    price: 9499,
    stock: 16,
    imageUrl: "/images/monitor.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "SoundWave Wired USB-C Hi-Res Headphones",
    description: "Built-in 24-bit DAC studio wired headphones with detachable braided cable and inline mic.",
    price: 1999,
    stock: 40,
    imageUrl: "/images/headphones.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "TrailWatch GPS Rugged Smartwatch",
    description: "5ATM waterproof outdoor smartwatch with compass, altimeter, dual-band GPS, and titanium bezel.",
    price: 8999,
    stock: 13,
    imageUrl: "/images/smartwatch.svg",
    featured: 1,
  },
  {
    categorySlug: "electronics",
    name: "KeyMaster Full-Size Wireless Combo",
    description: "Scissor-switch wireless keyboard and quiet mouse combo sharing a single nano USB receiver.",
    price: 2099,
    stock: 44,
    imageUrl: "/images/keyboard.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "NanoCharge 10000mAh Pocket Bank",
    description: "Credit-card-sized ultra-slim power bank with 22.5W SuperCharge support and braided lanyard cable.",
    price: 1399,
    stock: 55,
    imageUrl: "/images/powerbank.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "EchoBar Compact Desktop Soundbar",
    description: "Sleek under-monitor USB/Bluetooth stereo soundbar with angled drivers and rotary volume knob.",
    price: 2499,
    stock: 25,
    imageUrl: "/images/speaker.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "PrecisionTrack Gaming Mouse 16K",
    description: "Ultralight 62g wired gaming mouse with PTFE feet, paracord cable, and programmable side buttons.",
    price: 2399,
    stock: 30,
    imageUrl: "/images/mouse.svg",
    featured: 0,
  },
  {
    categorySlug: "electronics",
    name: "ClarityPod ANC Neckband Earphones",
    description: "Magnetic-clasp Bluetooth neckband with fast 10-minute charge for 10 hours of playback.",
    price: 1299,
    stock: 64,
    imageUrl: "/images/earbuds.svg",
    featured: 0,
  },

  // Fashion (20)
  {
    categorySlug: "fashion",
    name: "CloudFleece Heavyweight Pullover Hoodie",
    description: "420 GSM brushed French terry hoodie with double-lined hood, kangaroo pocket, and ribbed cuffs.",
    price: 1999,
    stock: 36,
    imageUrl: "/images/hoodie.svg",
    featured: 1,
    variants: ["S", "M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "StormGuard All-Weather Bomber Jacket",
    description: "Windproof water-repellent outer shell with breathable mesh lining and zippered utility sleeve pocket.",
    price: 3499,
    stock: 22,
    imageUrl: "/images/jacket.svg",
    featured: 1,
    variants: ["M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "Supima Essential Crewneck T-Shirt",
    description: "Combed 100% long-staple cotton tee with pre-shrunk relaxed fit and reinforced collar.",
    price: 799,
    stock: 85,
    imageUrl: "/images/tshirt.svg",
    featured: 0,
    variants: ["S", "M", "L", "XL", "XXL"],
  },
  {
    categorySlug: "fashion",
    name: "Horizon Polarized Wayfarer Sunglasses",
    description: "UV400 polarized acetate frame sunglasses reducing road and water glare with hard protective case.",
    price: 1499,
    stock: 45,
    imageUrl: "/images/sunglasses.svg",
    featured: 0,
    variants: ["Matte Black", "Tortoise Shell"],
  },
  {
    categorySlug: "fashion",
    name: "AeroDash Marathon Running Shoes",
    description: "Ultralight nitrogen-foam midsole running shoes with engineered mesh upper and high-traction rubber.",
    price: 4199,
    stock: 28,
    imageUrl: "/images/sneakers.svg",
    featured: 1,
    variants: ["UK 7", "UK 8", "UK 9", "UK 10"],
  },
  {
    categorySlug: "fashion",
    name: "LinenBreeze Summer Button-Down Shirt",
    description: "Airy European flax linen shirt tailored for breathable comfort in warm weather.",
    price: 1899,
    stock: 32,
    imageUrl: "/images/overshirt.svg",
    featured: 0,
    variants: ["S", "M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "StreetZip Fleece Track Hoodie",
    description: "Full-zip athletic hoodie with reflective chest tape, thumbhole sleeves, and zippered side pockets.",
    price: 2299,
    stock: 27,
    imageUrl: "/images/hoodie.svg",
    featured: 0,
    variants: ["S", "M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "Alpine Quilted Packable Puffer Jacket",
    description: "Featherlight thermal insulated jacket that folds into its own travel pouch.",
    price: 3899,
    stock: 19,
    imageUrl: "/images/jacket.svg",
    featured: 0,
    variants: ["M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "BoxyDrop Graphic Streetwear Tee",
    description: "240 GSM drop-shoulder oversized cotton t-shirt with minimalist tonal back print.",
    price: 999,
    stock: 70,
    imageUrl: "/images/tshirt.svg",
    featured: 0,
    variants: ["S", "M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "CourtClassic Retro Low Sneakers",
    description: "Clean vegan leather court sneakers with memory foam insole and stitched cupsole.",
    price: 2899,
    stock: 34,
    imageUrl: "/images/sneakers.svg",
    featured: 0,
    variants: ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"],
  },
  {
    categorySlug: "fashion",
    name: "AviatorPro Titanium Frame Sunglasses",
    description: "Featherlight polarized pilot sunglasses with spring hinges and anti-smudge coating.",
    price: 1799,
    stock: 38,
    imageUrl: "/images/sunglasses.svg",
    featured: 0,
  },
  {
    categorySlug: "fashion",
    name: "OxfordTailored Everyday Formal Shirt",
    description: "Wrinkle-resistant 100% cotton oxford weave shirt suited for office and smart-casual wear.",
    price: 1699,
    stock: 41,
    imageUrl: "/images/overshirt.svg",
    featured: 0,
    variants: ["S", "M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "CozyKnit Waffle Thermal Hoodie",
    description: "Breathable waffle-knit cotton blend hoodie ideal for mild winters and indoor lounging.",
    price: 1749,
    stock: 30,
    imageUrl: "/images/hoodie.svg",
    featured: 0,
    variants: ["M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "DenimCraft Selvedge Utility Jacket",
    description: "Structured 12oz stretch denim jacket with brass hardware and dual chest flap pockets.",
    price: 3299,
    stock: 18,
    imageUrl: "/images/jacket.svg",
    featured: 0,
    variants: ["M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "DryFit Active Training Tee",
    description: "Moisture-wicking micro-perforated gym t-shirt with four-way stretch and flatlock seams.",
    price: 699,
    stock: 90,
    imageUrl: "/images/tshirt.svg",
    featured: 0,
    variants: ["S", "M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "TrailGrip Waterproof Hiking Sneakers",
    description: "Rugged trail shoes with deep lug outsole, toe-cap guard, and quick-lace bungee lock.",
    price: 4499,
    stock: 21,
    imageUrl: "/images/sneakers.svg",
    featured: 0,
    variants: ["UK 7", "UK 8", "UK 9", "UK 10"],
  },
  {
    categorySlug: "fashion",
    name: "FlannelCheck Brushed Overshirt",
    description: "Soft double-brushed cotton flannel shirt jacket with relaxed fit and side welt pockets.",
    price: 2199,
    stock: 26,
    imageUrl: "/images/overshirt.svg",
    featured: 0,
    variants: ["S", "M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "RoundRetro Blue-Light Glasses",
    description: "Anti-glare blue-light filtering eyewear designed to reduce eye fatigue during screen work.",
    price: 1199,
    stock: 52,
    imageUrl: "/images/sunglasses.svg",
    featured: 0,
  },
  {
    categorySlug: "fashion",
    name: "PoloEdge Pique Cotton T-Shirt",
    description: "Breathable honeycomb pique polo tee with clean two-button placket and tailored sleeves.",
    price: 1099,
    stock: 58,
    imageUrl: "/images/tshirt.svg",
    featured: 0,
    variants: ["S", "M", "L", "XL"],
  },
  {
    categorySlug: "fashion",
    name: "SlipEase Canvas Loafers",
    description: "Easy slip-on breathable canvas loafers with cushioned cork-foam footbed for all-day errands.",
    price: 1999,
    stock: 37,
    imageUrl: "/images/sneakers.svg",
    featured: 0,
    variants: ["UK 7", "UK 8", "UK 9"],
  },

  // Home & Living (20)
  {
    categorySlug: "home-living",
    name: "ErgoFlex Mesh High-Back Office Chair",
    description: "Breathable lumbar-support ergonomic chair with 3D armrests, tilt lock, and heavy-duty nylon base.",
    price: 11499,
    stock: 12,
    imageUrl: "/images/chair.svg",
    featured: 1,
    variants: ["Jet Black", "Slate Grey"],
  },
  {
    categorySlug: "home-living",
    name: "BrewMaster Gooseneck Electric Kettle",
    description: "Precision 0.9L stainless steel kettle with 1200W rapid boil, hold-temp mode, and matte finish.",
    price: 3499,
    stock: 24,
    imageUrl: "/images/kettle.svg",
    featured: 1,
  },
  {
    categorySlug: "home-living",
    name: "HaloBar Monitor Light Bar",
    description: "Asymmetric screen-mounted desk light illuminating your keyboard with zero screen glare.",
    price: 2299,
    stock: 33,
    imageUrl: "/images/lamp.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "Kyoto Stoneware Espresso Cup Set (4 Pcs)",
    description: "Speckled matte ceramic espresso cups crafted for heat retention and comfortable grip.",
    price: 1299,
    stock: 38,
    imageUrl: "/images/coffee-set.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "AuraGlow Touch Bedside Ambient Lamp",
    description: "Warm 2700K-4000K dimmable linen-shade night lamp with gentle tap control and USB output.",
    price: 1699,
    stock: 41,
    imageUrl: "/images/lamp.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "PosturePro Swivel Study Stool",
    description: "Compact cushioned task chair with 360-degree smooth casters and pneumatic height adjustment.",
    price: 5999,
    stock: 15,
    imageUrl: "/images/chair.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "RapidBoil 1.5L Double-Wall Kettle",
    description: "Cool-touch stainless steel interior electric kettle with auto shut-off and boil-dry protection.",
    price: 1899,
    stock: 44,
    imageUrl: "/images/kettle.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "Artisan French Press Coffee Maker 600ml",
    description: "Borosilicate glass and stainless dual-filter French press for rich, grit-free cold brew or hot coffee.",
    price: 1499,
    stock: 32,
    imageUrl: "/images/coffee-set.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "FoldBeam Rechargeable Clip Study Lamp",
    description: "360-degree flexible gooseneck clamp lamp with 2000mAh battery and 3 brightness modes.",
    price: 899,
    stock: 56,
    imageUrl: "/images/lamp.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "CloudRest Executive Leatherette Chair",
    description: "Contoured dual-layer padded desk chair with smooth recline tension knob and quiet wheels.",
    price: 13999,
    stock: 9,
    imageUrl: "/images/chair.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "TeaInfuse Glass Herbal Kettle 1.2L",
    description: "Removable stainless infuser basket electric kettle with blue LED boil ring.",
    price: 2399,
    stock: 27,
    imageUrl: "/images/kettle.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "Nordic Double-Wall Insulated Mug Pair",
    description: "Set of 2 thermal ceramic-coated tumblers keeping beverages hot for 4 hours without condensation.",
    price: 1199,
    stock: 47,
    imageUrl: "/images/coffee-set.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "Architect Swing-Arm Aluminum Desk Lamp",
    description: "Weighted-base studio drafting lamp covering wide workspaces with high-CRI natural daylight LEDs.",
    price: 2799,
    stock: 21,
    imageUrl: "/images/lamp.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "SmartScale Digital Coffee Drip Scale",
    description: "0.1g precision kitchen and pour-over timer scale with removable silicone heat mat.",
    price: 1599,
    stock: 29,
    imageUrl: "/images/coffee-set.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "ErgoSeat Memory Foam Chair Cushion",
    description: "U-shaped coccyx relief seat pad with breathable washable mesh cover for home office chairs.",
    price: 1399,
    stock: 51,
    imageUrl: "/images/chair.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "Barista Milk Frother & Pitcher",
    description: "USB-C rechargeable high-torque handheld frother paired with 350ml laser-etched stainless pitcher.",
    price: 1099,
    stock: 45,
    imageUrl: "/images/kettle.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "Sunrise Smart Wake-Up Bedside Light",
    description: "Gradual sunrise simulation lamp with 10 soothing ambient sounds and snooze tap surface.",
    price: 2599,
    stock: 19,
    imageUrl: "/images/lamp.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "Matcha Ceremonial Bamboo Whisk Set",
    description: "Ceramic pouring bowl, 100-prong bamboo chasen, scoop, and holder for smooth daily matcha.",
    price: 1699,
    stock: 22,
    imageUrl: "/images/coffee-set.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "DraftPro Standing Desk Footrest",
    description: "Textured massage-roller under-desk footrest improving posture and circulation while seated.",
    price: 1499,
    stock: 34,
    imageUrl: "/images/chair.svg",
    featured: 0,
  },
  {
    categorySlug: "home-living",
    name: "MiniBrew Travel Electric Kettle 450ml",
    description: "Compact leak-proof personal boiler cup for tea, coffee, or oatmeal while traveling.",
    price: 1799,
    stock: 30,
    imageUrl: "/images/kettle.svg",
    featured: 0,
  },

  // Accessories (18)
  {
    categorySlug: "accessories",
    name: "HydroPeak Vacuum Insulated Bottle 1L",
    description: "Food-grade 304 stainless steel double-wall flask keeping water ice-cold for 24h or hot for 12h.",
    price: 999,
    stock: 68,
    imageUrl: "/images/bottle.svg",
    featured: 1,
    variants: ["Matte Black", "Teal", "Slate"],
  },
  {
    categorySlug: "accessories",
    name: "VaultSlim RFID Full-Grain Leather Wallet",
    description: "Hand-stitched minimalist bifold wallet with RFID-blocking shield, 8 card slots, and quick-pull tab.",
    price: 1299,
    stock: 44,
    imageUrl: "/images/wallet.svg",
    featured: 0,
    variants: ["Espresso Brown", "Jet Black"],
  },
  {
    categorySlug: "accessories",
    name: "MetroPack Anti-Theft Laptop Backpack 26L",
    description: "USB pass-through commuter backpack with concealed rear zipper, rain cover, and water bottle pockets.",
    price: 3499,
    stock: 25,
    imageUrl: "/images/backpack.svg",
    featured: 1,
  },
  {
    categorySlug: "accessories",
    name: "TechPouch Cable & Charger Organizer",
    description: "Water-resistant clamshell travel organizer with elastic loops for SSDs, adapters, dongles, and pens.",
    price: 899,
    stock: 57,
    imageUrl: "/images/wallet.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "SipSmart Temperature Display Flask 500ml",
    description: "Touch-LED cap thermos bottle showing exact drink temperature in real time.",
    price: 749,
    stock: 72,
    imageUrl: "/images/bottle.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "Voyager Cabin Weekender Duffle 35L",
    description: "Overhead-bin friendly travel bag with ventilated shoe compartment and padded shoulder strap.",
    price: 3799,
    stock: 19,
    imageUrl: "/images/backpack.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "MagCard Aluminum Pop-Up Cardholder",
    description: "Machined aerospace aluminum card slider holding 6 embossed cards with money clip.",
    price: 1149,
    stock: 48,
    imageUrl: "/images/wallet.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "DayHike Ultralight Foldable Backpack 18L",
    description: "Packs into a palm-sized pocket; ripstop nylon daypack with breathable shoulder mesh.",
    price: 1299,
    stock: 43,
    imageUrl: "/images/backpack.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "CopperPure Ayurvedic Water Bottle 900ml",
    description: "Leak-proof hammered pure copper wellness bottle with silicone grip ring.",
    price: 1199,
    stock: 36,
    imageUrl: "/images/bottle.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "PassportShield Family Travel Wallet",
    description: "Zip-around travel organizer holding 4 passports, boarding passes, SIM pin, and foreign currency.",
    price: 1499,
    stock: 31,
    imageUrl: "/images/wallet.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "SleeveGuard 16-Inch Laptop Briefcase",
    description: "360-degree corner-armor plush-lined laptop sleeve with front accessory pocket and shoulder strap.",
    price: 1699,
    stock: 34,
    imageUrl: "/images/backpack.svg",
    featured: 0,
    variants: ["14-inch", "16-inch"],
  },
  {
    categorySlug: "accessories",
    name: "AeroTumbler Straw Travel Mug 750ml",
    description: "Cup-holder friendly insulated stainless tumbler with splash-proof lid and reusable metal straw.",
    price: 1099,
    stock: 50,
    imageUrl: "/images/bottle.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "Crossbody Sling Messenger Bag 6L",
    description: "Compact urban sling bag for iPad mini, mirrorless camera, wallet, and daily essentials.",
    price: 1899,
    stock: 29,
    imageUrl: "/images/backpack.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "KeyClip Titanium Carabiner Organizer",
    description: "Silent rattle-free key stack holding up to 8 keys with quick-release belt loop.",
    price: 699,
    stock: 62,
    imageUrl: "/images/wallet.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "ChillJug Half-Gallon Sports Bottle 2L",
    description: "Wide-mouth motivational hydration jug with ergonomic carry handle and flip-straw.",
    price: 899,
    stock: 46,
    imageUrl: "/images/bottle.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "SnapCase Watch & Earbuds Valet Tray",
    description: "Vegan leather bedside catchall tray keeping keys, coins, watch, and earbuds neatly organized.",
    price: 949,
    stock: 39,
    imageUrl: "/images/wallet.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "CampusRoll Canvas Rolltop Backpack",
    description: "Expandable 24L-30L water-repellent rolltop bag with side-access laptop zip.",
    price: 2699,
    stock: 23,
    imageUrl: "/images/backpack.svg",
    featured: 0,
  },
  {
    categorySlug: "accessories",
    name: "MagHold Silicone Card Sticker Sleeve",
    description: "Magnetic Snap-On phone wallet holding 3 daily transit or payment cards securely.",
    price: 649,
    stock: 74,
    imageUrl: "/images/wallet.svg",
    featured: 0,
  },

  // Sports & Fitness (14)
  {
    categorySlug: "sports-fitness",
    name: "ProHydrate Electrolyte Shaker 700ml",
    description: "BPA-free leakproof protein shaker with stainless steel whisk ball and bottom powder storage cup.",
    price: 599,
    stock: 75,
    imageUrl: "/images/bottle.svg",
    featured: 0,
  },
  {
    categorySlug: "sports-fitness",
    name: "StrideMax Carbon-Plate Track Runners",
    description: "High-rebound road racing sneakers built for 5K-21K pace days with ventilated upper.",
    price: 5499,
    stock: 18,
    imageUrl: "/images/sneakers.svg",
    featured: 1,
    variants: ["UK 7", "UK 8", "UK 9", "UK 10"],
  },
  {
    categorySlug: "sports-fitness",
    name: "SportPod Ear-Hook Workout Earbuds",
    description: "Sweatproof IPX7 wrap-around ear-hook TWS earbuds that stay locked during sprints and HIIT.",
    price: 2299,
    stock: 34,
    imageUrl: "/images/earbuds.svg",
    featured: 0,
  },
  {
    categorySlug: "sports-fitness",
    name: "GymHaul Ventilated Training Duffel",
    description: "28L gym bag with wet-clothes pocket, dual bottle sleeves, and reinforced waterproof base.",
    price: 2199,
    stock: 28,
    imageUrl: "/images/backpack.svg",
    featured: 0,
  },
  {
    categorySlug: "sports-fitness",
    name: "AeroPulse Triathlon GPS Watch",
    description: "Open-water swim & cycling cadence tracking smartwatch with heart-rate recovery score.",
    price: 7999,
    stock: 15,
    imageUrl: "/images/smartwatch.svg",
    featured: 1,
  },
  {
    categorySlug: "sports-fitness",
    name: "CompressionFit Seamless Gym Tee",
    description: "Sculpting four-way stretch athletic shirt engineered for maximum mobility and quick drying.",
    price: 949,
    stock: 56,
    imageUrl: "/images/tshirt.svg",
    featured: 0,
    variants: ["S", "M", "L", "XL"],
  },
  {
    categorySlug: "sports-fitness",
    name: "ReflectRun Windbreaker Jacket",
    description: "360-degree reflective safety running shell with back vents for dawn and night runs.",
    price: 2499,
    stock: 24,
    imageUrl: "/images/jacket.svg",
    featured: 0,
    variants: ["M", "L", "XL"],
  },
  {
    categorySlug: "sports-fitness",
    name: "WrapShield Polarized Cycling Glasses",
    description: "Aerodynamic wraparound sport sunglasses shielding eyes from wind, dust, and UV rays.",
    price: 1399,
    stock: 41,
    imageUrl: "/images/sunglasses.svg",
    featured: 0,
  },
  {
    categorySlug: "sports-fitness",
    name: "WarmUp Zip Tech Fleece Hoodie",
    description: "Lightweight thermal pre-workout hoodie retaining body heat without bulk.",
    price: 2199,
    stock: 30,
    imageUrl: "/images/hoodie.svg",
    featured: 0,
    variants: ["S", "M", "L", "XL"],
  },
  {
    categorySlug: "sports-fitness",
    name: "TrailHydrate Soft Flask 500ml Pair",
    description: "Collapsible TPU soft hydration flasks with bite valves designed for running vests.",
    price: 899,
    stock: 48,
    imageUrl: "/images/bottle.svg",
    featured: 0,
  },
  {
    categorySlug: "sports-fitness",
    name: "CrossTrain Flat-Sole Lifting Sneakers",
    description: "Wide-toe stable heel cross-training shoes engineered for squats, deadlifts, and box jumps.",
    price: 3999,
    stock: 21,
    imageUrl: "/images/sneakers.svg",
    featured: 0,
    variants: ["UK 7", "UK 8", "UK 9", "UK 10"],
  },
  {
    categorySlug: "sports-fitness",
    name: "SweatBand Bone-Conduction Open Headphones",
    description: "Open-ear safety headphones letting you hear traffic clearly while jogging or cycling.",
    price: 3699,
    stock: 22,
    imageUrl: "/images/headphones.svg",
    featured: 0,
  },
  {
    categorySlug: "sports-fitness",
    name: "WristWallet Zip Running Armband",
    description: "Breathable neoprene zippered pouch for keys, gym card, and earbuds during workouts.",
    price: 499,
    stock: 80,
    imageUrl: "/images/wallet.svg",
    featured: 0,
  },
  {
    categorySlug: "sports-fitness",
    name: "CoolDown Insulated Stainless Jug 1.5L",
    description: "Rugged powder-coated sports thermos keeping ice water chilled through long cricket or football matches.",
    price: 1399,
    stock: 33,
    imageUrl: "/images/bottle.svg",
    featured: 0,
  },

  // Books & Stationery (12)
  {
    categorySlug: "books-stationery",
    name: "DotGrid Hardcover Studio Notebook A5",
    description: "192 pages of thick 120 GSM ivory acid-free fountain-pen-friendly paper with lay-flat binding.",
    price: 449,
    stock: 95,
    imageUrl: "/images/notebook.svg",
    featured: 1,
    variants: ["Midnight Navy", "Forest Green", "Terracotta"],
  },
  {
    categorySlug: "books-stationery",
    name: "DeepWork 90-Day Undated Productivity Planner",
    description: "Structured daily time-blocking, habit tracker, and weekly reflection hardcover planner.",
    price: 699,
    stock: 60,
    imageUrl: "/images/notebook.svg",
    featured: 0,
  },
  {
    categorySlug: "books-stationery",
    name: "SketchPro Spiral Mixed-Media Pad A4",
    description: "160 GSM textured cold-press art pad suitable for fineliners, graphite, and light watercolor.",
    price: 549,
    stock: 50,
    imageUrl: "/images/notebook.svg",
    featured: 0,
  },
  {
    categorySlug: "books-stationery",
    name: "CodeNotes Engineering Ruled Journal Pack (3 Pcs)",
    description: "Set of 3 softcover sewn-bound notebooks with numbered index pages for system architecture notes.",
    price: 599,
    stock: 65,
    imageUrl: "/images/notebook.svg",
    featured: 0,
  },
  {
    categorySlug: "books-stationery",
    name: "PaperSlate Smart Reusable Writing Tablet 10-Inch",
    description: "Pressure-sensitive LCD e-writer for instant sketches, math scratchwork, and paperless checklists.",
    price: 999,
    stock: 42,
    imageUrl: "/images/tablet.svg",
    featured: 1,
  },
  {
    categorySlug: "books-stationery",
    name: "DeskMat Felt & Vegan Leather Pad",
    description: "Large 90×40cm acoustic wool-felt desk mat framing your keyboard, mouse, and notebook.",
    price: 1199,
    stock: 38,
    imageUrl: "/images/keyboard.svg",
    featured: 0,
  },
  {
    categorySlug: "books-stationery",
    name: "FolioZip Leather Document & Notebook Cover",
    description: "A5 zippered portfolio case with pen loop, sticky-note sleeve, and card slots.",
    price: 1499,
    stock: 27,
    imageUrl: "/images/wallet.svg",
    featured: 0,
  },
  {
    categorySlug: "books-stationery",
    name: "FocusLight Clip-On Book Reading Lamp",
    description: "Warm amber eye-care book light with 30-minute auto timer and USB-C charging.",
    price: 699,
    stock: 58,
    imageUrl: "/images/lamp.svg",
    featured: 0,
  },
  {
    categorySlug: "books-stationery",
    name: "BulletJournal Stencil & Fineliner Kit",
    description: "Hardcover dotted journal bundled with 6 archival pigment fineliners and layout stencils.",
    price: 899,
    stock: 44,
    imageUrl: "/images/notebook.svg",
    featured: 0,
  },
  {
    categorySlug: "books-stationery",
    name: "CampusTote Book & Laptop Canvas Bag",
    description: "Heavy 16oz cotton canvas book tote with internal bottle sleeve and key clip.",
    price: 1099,
    stock: 49,
    imageUrl: "/images/backpack.svg",
    featured: 0,
  },
  {
    categorySlug: "books-stationery",
    name: "PocketIdea Mini Memo Pad Set (6 Pcs)",
    description: "3.5×5.5 inch pocket field notebooks for quick daily captures, shopping lists, and travel logs.",
    price: 399,
    stock: 88,
    imageUrl: "/images/notebook.svg",
    featured: 0,
  },
  {
    categorySlug: "books-stationery",
    name: "StudySip Spill-Proof Desk Mug 400ml",
    description: "Silicone-sealed matte ceramic desk mug keeping tea warm next to your laptop safely.",
    price: 749,
    stock: 53,
    imageUrl: "/images/coffee-set.svg",
    featured: 0,
  },
];

async function seedCatalog(): Promise<void> {
  await ensureSchemaAndSeed();

  for (const cat of EXTRA_CATEGORIES) {
    await pool.query(
      `INSERT INTO categories (name, slug, description)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
         description = COALESCE(description, VALUES(description))`,
      [cat.name, cat.slug, cat.description]
    );
  }

  const [catRows] = await pool.query<CategoryIdRow[]>(
    "SELECT id, slug FROM categories"
  );
  const catMap = new Map(catRows.map((c) => [c.slug, c.id]));

  let insertedCount = 0;
  for (const item of CATALOG_PRODUCTS) {
    const categoryId = catMap.get(item.categorySlug) ?? null;
    const slug = slugify(item.name);
    const resolved = resolveColorsAndSizes(
      item.categorySlug,
      item.imageUrl,
      item.name
    );
    const colorsJson = JSON.stringify(item.colors ?? resolved.colors);
    const sizesJson = JSON.stringify(item.sizes ?? resolved.sizes);
    const variantsJson =
      item.variants && item.variants.length > 0
        ? JSON.stringify(item.variants)
        : null;

    const [result] = await pool.query<import("mysql2/promise").ResultSetHeader>(
      `INSERT INTO products
        (category_id, name, slug, description, price, stock, image_url, variants, colors, sizes, featured)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         colors = COALESCE(colors, VALUES(colors)),
         sizes = COALESCE(sizes, VALUES(sizes))`,
      [
        categoryId,
        item.name,
        slug,
        item.description,
        item.price,
        item.stock,
        item.imageUrl,
        variantsJson,
        colorsJson,
        sizesJson,
        item.featured,
      ]
    );
    if (result.affectedRows === 1) {
      insertedCount += 1;
    }
  }

  // Also backfill any pre-existing products that don't have colors/sizes yet
  const [missingRows] = await pool.query<
    (RowDataPacket & {
      id: number;
      name: string;
      image_url: string;
      category_slug: string | null;
      colors: string | null;
      sizes: string | null;
    })[]
  >(
    `SELECT p.id, p.name, p.image_url, c.slug AS category_slug, p.colors, p.sizes
     FROM products p
     LEFT JOIN categories c ON p.category_id = c.id
     WHERE p.colors IS NULL OR p.sizes IS NULL`
  );

  for (const row of missingRows) {
    const resolved = resolveColorsAndSizes(
      row.category_slug ?? "electronics",
      row.image_url,
      row.name
    );
    await pool.query(
      `UPDATE products
       SET colors = COALESCE(colors, ?),
           sizes = COALESCE(sizes, ?)
       WHERE id = ?`,
      [JSON.stringify(resolved.colors), JSON.stringify(resolved.sizes), row.id]
    );
  }

  const [countRows] = await pool.query<(RowDataPacket & { total: number })[]>(
    "SELECT COUNT(*) AS total FROM products"
  );

  console.log(
    `Catalog seed complete: inserted ${insertedCount} new products (total in DB: ${
      countRows[0]?.total ?? 0
    }).`
  );
  await pool.end();
}

seedCatalog().catch((err: unknown) => {
  console.error("Catalog seed failed:", err);
  process.exit(1);
});
