export interface PeachReceiptPdfInput {
  customerEmail: string;
  tierLabel: string;
  maxDevices: number;
  licenseKey: string;
  purchaseId: string;
  invoiceNumber?: string | null;
  transactionId?: string | null;
  amountMinor?: string | null;
  currency?: string | null;
  issuedAt?: string | null;
  siteUrl?: string | null;
  supportEmail: string;
  isSample?: boolean;
}

const INK = "#111115";
const BLACK = "#09090C";
const PANEL = "#151519";
const PANEL_LIGHT = "#1B1B20";
const LINE = "#34343A";
const MUTED = "#9A9AA3";
const SOFT = "#C9C9D0";
const WHITE = "#F5F5F7";
const PEACH = "#E6A9B9";
const PEACH_DARK = "#B8798B";
const GREEN = "#A8D8BD";

function safeText(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/[\u2012-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2192/g, "->")
    .replace(/\u2022/g, "-")
    .replace(/\u20b9/g, "INR ")
    .replace(/[^\x20-\x7E]/g, "?");
}

function pdfString(value: string): string {
  return safeText(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function hexRgb(hex: string): string {
  const clean = hex.replace("#", "");
  const values = [0, 2, 4].map((offset) => Number.parseInt(clean.slice(offset, offset + 2), 16) / 255);
  return values.map((value) => value.toFixed(3)).join(" ");
}

function fillRect(x: number, y: number, width: number, height: number, color: string): string {
  return hexRgb(color) + " rg " + x + " " + y + " " + width + " " + height + " re f\n";
}

function strokeRect(x: number, y: number, width: number, height: number, color: string, lineWidth = 1): string {
  return hexRgb(color) + " RG " + lineWidth + " w " + x + " " + y + " " + width + " " + height + " re S\n";
}

function drawLine(x1: number, y1: number, x2: number, y2: number, color = LINE, lineWidth = 0.7): string {
  return hexRgb(color) + " RG " + lineWidth + " w " + x1 + " " + y1 + " m " + x2 + " " + y2 + " l S\n";
}

function drawCircle(x: number, y: number, radius: number, color: string, filled = true, lineWidth = 1): string {
  const k = radius * 0.5522847498;
  const path =
    (x + radius) + " " + y + " m " +
    (x + radius) + " " + (y + k) + " " + (x + k) + " " + (y + radius) + " " + x + " " + (y + radius) + " c " +
    (x - k) + " " + (y + radius) + " " + (x - radius) + " " + (y + k) + " " + (x - radius) + " " + y + " c " +
    (x - radius) + " " + (y - k) + " " + (x - k) + " " + (y - radius) + " " + x + " " + (y - radius) + " c " +
    (x + k) + " " + (y - radius) + " " + (x + radius) + " " + (y - k) + " " + (x + radius) + " " + y + " c ";
  return hexRgb(color) + (filled ? " rg " : " RG " + lineWidth + " w ") + path + (filled ? "f\n" : "S\n");
}

function drawText(
  value: string,
  x: number,
  y: number,
  size: number,
  font = "F1",
  color = WHITE,
  tracking = 0,
): string {
  return "BT /" + font + " " + size + " Tf " + tracking + " Tc " + hexRgb(color) +
    " rg 1 0 0 1 " + x + " " + y + " Tm (" + pdfString(value) + ") Tj ET\n";
}

function drawWrapped(
  value: string,
  x: number,
  y: number,
  maxChars: number,
  size: number,
  lineHeight: number,
  font = "F1",
  color = MUTED,
): string {
  const words = safeText(value).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? current + " " + word : word;
    if (next.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.map((part, index) => drawText(part, x, y - index * lineHeight, size, font, color)).join("");
}

function formatMoney(amountMinor?: string | null, currency?: string | null): string {
  const code = (currency || "").trim().toUpperCase();
  if (!code || amountMinor == null || amountMinor.trim() === "") return "See payment provider receipt";
  const amount = Number(amountMinor);
  if (!Number.isFinite(amount)) return "See payment provider receipt";
  try {
    const digits = new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits;
    const formatted = new Intl.NumberFormat("en", { minimumFractionDigits: digits, maximumFractionDigits: digits })
      .format(amount / Math.pow(10, digits));
    return safeText(code + " " + formatted);
  } catch {
    return safeText(code + " " + amountMinor);
  }
}

function formatDate(value?: string | null): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10);
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

function drawBrandMark(x: number, y: number, size: number): string {
  let c = "";
  c += drawCircle(x, y, size, PEACH, false, 1.15);
  c += drawCircle(x, y, size * 0.61, "#777780", false, 0.7);
  c += drawCircle(x + size * 0.47, y + size * 0.34, size * 0.16, PEACH, true);
  c += drawCircle(x - size * 0.13, y - size * 0.12, size * 0.12, WHITE, true);
  return c;
}

function drawLaptop(x: number, y: number, scale = 1, accent = PEACH): string {
  let c = "";
  const w = 98 * scale;
  const h = 59 * scale;
  c += strokeRect(x, y, w, h, "#85858E", 1.05 * scale);
  c += fillRect(x + 4 * scale, y + 4 * scale, w - 8 * scale, h - 8 * scale, "#17171D");
  c += drawLine(x + 4 * scale, y + h - 15 * scale, x + w - 4 * scale, y + h - 15 * scale, "#45454D", 0.55 * scale);
  c += drawCircle(x + 11 * scale, y + h - 8.5 * scale, 1.65 * scale, accent, true);
  c += drawLine(x + 14 * scale, y + 12 * scale, x + 36 * scale, y + 12 * scale, "#777780", 1.2 * scale);
  c += drawLine(x + 14 * scale, y + 7 * scale, x + 48 * scale, y + 7 * scale, "#505059", 1.2 * scale);
  const heights = [9, 16, 11, 23, 14, 28, 16, 22, 12, 19];
  heights.forEach((bar, index) => {
    c += fillRect(x + (54 + index * 3.4) * scale, y + 5 * scale, 1.65 * scale, bar * scale * 0.55, index === 5 ? WHITE : accent);
  });
  c += hexRgb("#777780") + " RG " + (1.1 * scale) + " w " +
    (x - 5 * scale) + " " + (y - 5 * scale) + " m " +
    (x + w + 5 * scale) + " " + (y - 5 * scale) + " l " +
    (x + w - 2 * scale) + " " + (y - 1 * scale) + " l " +
    (x + 2 * scale) + " " + (y - 1 * scale) + " l h S\n";
  return c;
}

function drawDeviceGlyph(x: number, y: number, color: string, scale = 1): string {
  let c = "";
  c += strokeRect(x, y + 5 * scale, 24 * scale, 16 * scale, color, 0.85 * scale);
  c += drawLine(x + 12 * scale, y + 5 * scale, x + 12 * scale, y + 1 * scale, color, 0.85 * scale);
  c += drawLine(x + 7 * scale, y + 1 * scale, x + 17 * scale, y + 1 * scale, color, 0.85 * scale);
  return c;
}

function drawPageHeader(pageLabel: string): string {
  let c = "";
  c += fillRect(0, 0, 595, 842, BLACK);
  c += drawBrandMark(53, 786, 15);
  c += drawText("A5MOS STUDIO", 80, 789, 9, "F2", WHITE, 1.15);
  c += drawText("ATMOS PEACH", 80, 773, 7.5, "F1", PEACH, 1.25);
  c += drawText(pageLabel, 430, 785, 7.2, "F2", MUTED, 0.9);
  c += drawLine(42, 752, 553, 752, LINE, 0.7);
  return c;
}

function buildInvoicePage(input: PeachReceiptPdfInput): string {
  const total = formatMoney(input.amountMinor, input.currency);
  const date = formatDate(input.issuedAt);
  let c = drawPageHeader("PURCHASE DOCUMENT  /  01");
  c += drawText("Purchase receipt", 42, 699, 30, "F2", WHITE, -0.7);
  c += drawText("Lifetime software license", 44, 675, 11, "F1", MUTED);
  c += drawLaptop(443, 682, 0.83, PEACH);
  c += drawText(input.isSample ? "SAMPLE - NOT A REAL LICENSE" : "PAYMENT CONFIRMED", 42, 637, 7.5, "F2", input.isSample ? PEACH : GREEN, 0.9);
  c += drawText("ISSUED", 364, 637, 7, "F2", MUTED, 0.8);
  c += drawText(date, 411, 637, 8.5, "F1", SOFT);

  c += drawLine(42, 613, 553, 613, LINE, 0.75);
  c += drawText("BILLED TO", 42, 592, 7, "F2", MUTED, 1);
  c += drawText(input.customerEmail, 42, 570, 10.5, "F2", WHITE);
  c += drawText("ISSUED BY", 340, 592, 7, "F2", MUTED, 1);
  c += drawText("A5mos Studio", 340, 570, 10.5, "F2", WHITE);
  c += drawText(input.supportEmail, 340, 553, 8, "F1", MUTED);

  c += drawText("PURCHASE SUMMARY", 42, 509, 7.5, "F2", PEACH, 1.0);
  c += drawLine(42, 493, 553, 493, LINE, 0.75);
  c += drawText("DESCRIPTION", 42, 477, 7, "F2", MUTED, 0.8);
  c += drawText("QTY", 383, 477, 7, "F2", MUTED, 0.8);
  c += drawText("AMOUNT", 456, 477, 7, "F2", MUTED, 0.8);
  c += drawLine(42, 464, 553, 464, LINE, 0.45);
  c += drawText("Atmos Peach", 42, 440, 12, "F2", WHITE);
  c += drawText("Lifetime license  /  " + input.maxDevices + " device" + (input.maxDevices === 1 ? "" : "s"), 42, 423, 8.5, "F1", MUTED);
  c += drawText("1", 389, 439, 9.5, "F1", SOFT);
  c += drawText(total, 456, 439, 9.2, "F2", WHITE);
  c += drawLine(42, 403, 553, 403, LINE, 0.75);
  c += drawText("TOTAL PAID", 42, 378, 8, "F2", MUTED, 0.7);
  c += drawText(total, 405, 366, 22, "F2", WHITE, -0.4);
  c += drawText("Payment status", 42, 344, 8, "F1", MUTED);
  c += drawText(input.isSample ? "Sample only" : "Paid", 129, 344, 8, "F2", input.isSample ? PEACH : GREEN);
  c += drawText("Currency", 42, 325, 8, "F1", MUTED);
  c += drawText(input.currency || "As shown at checkout", 129, 325, 8, "F2", SOFT);

  c += drawLine(42, 298, 553, 298, LINE, 0.75);
  c += drawText("ORDER REFERENCES", 42, 279, 7.2, "F2", PEACH, 0.9);
  c += drawText("Order", 42, 256, 8, "F1", MUTED);
  c += drawText(input.purchaseId, 155, 256, 8, "F3", SOFT);
  c += drawText("Payment", 42, 237, 8, "F1", MUTED);
  c += drawText(input.transactionId || "Recorded by payment provider", 155, 237, 8, "F3", SOFT);
  c += drawText("Invoice", 42, 218, 8, "F1", MUTED);
  c += drawText(input.invoiceNumber || "See official Paddle invoice, if attached", 155, 218, 8, "F3", SOFT);

  c += fillRect(42, 111, 511, 78, PANEL);
  c += fillRect(42, 111, 2, 78, PEACH);
  c += drawText("LICENSE CREDENTIAL", 60, 169, 7.2, "F2", PEACH, 0.95);
  c += drawText(input.licenseKey, 60, 144, 11, "F3", WHITE);
  c += drawText("Keep this key private. It grants the device allowance shown above.", 60, 126, 7.7, "F1", MUTED);
  c += drawText("A5MOS STUDIO  /  ATMOS FOR WINDOWS", 42, 76, 7, "F2", MUTED, 0.8);
  c += drawText("This branded receipt is not a substitute for a tax invoice issued by Paddle.", 42, 59, 7, "F1", MUTED);
  c += drawText("01", 526, 59, 8, "F2", PEACH);
  return c;
}

function buildGuidePage(input: PeachReceiptPdfInput): string {
  const site = (input.siteUrl || "").replace(/\/+$/, "");
  const manage = site ? site + "/manage" : "your Atmos website / Manage Devices";
  let c = drawPageHeader("ACTIVATION GUIDE  /  02");
  c += drawText("Set up Atmos Peach.", 42, 699, 28, "F2", WHITE, -0.65);
  c += drawText("One purchase. Your desktop, ready to come alive.", 44, 674, 10, "F1", MUTED);
  c += drawLaptop(444, 673, 0.82, PEACH);

  c += drawLine(42, 632, 553, 632, LINE, 0.75);
  c += drawText("YOUR LICENSE", 42, 612, 7, "F2", MUTED, 0.95);
  c += drawText(input.tierLabel, 42, 590, 13, "F2", WHITE);
  c += drawText("UP TO " + input.maxDevices + " ACTIVE WINDOWS PC" + (input.maxDevices === 1 ? "" : "S"), 42, 570, 7.5, "F2", PEACH, 0.75);

  c += drawText("ACTIVATE YOUR FIRST DEVICE", 42, 526, 7.5, "F2", PEACH, 0.9);
  const steps = [
    ["01", "Install Atmos", "Download and install Atmos for Windows."],
    ["02", "Open License settings", "Launch Atmos. Open Settings, then select License."],
    ["03", "Activate your PC", "Paste the license key from page 1 and select Activate."],
    ["04", "Add another PC", input.maxDevices === 1
      ? "Your plan includes one active PC. Deactivate it before moving the license to a replacement PC."
      : "On each additional PC, repeat the same steps with this key. Your plan allows up to " + input.maxDevices + " active PCs."],
  ];
  let y = 492;
  steps.forEach((step, index) => {
    c += drawCircle(54, y + 1, 12, index === 0 ? PEACH : PANEL_LIGHT, true);
    c += drawText(step[0], 45.5, y - 2, 7.1, "F2", index === 0 ? BLACK : SOFT);
    c += drawText(step[1], 82, y + 5, 10.2, "F2", WHITE);
    c += drawText(step[2], 82, y - 12, 8.2, "F1", MUTED);
    if (index < steps.length - 1) c += drawLine(54, y - 14, 54, y - 54, LINE, 0.8);
    y -= 58;
  });

  c += drawLine(42, 265, 553, 265, LINE, 0.75);
  c += drawText("CHOOSE YOUR DEVICE ALLOWANCE", 42, 245, 7.2, "F2", MUTED, 0.85);
  const tiers = [
    { x: 42, width: 154, count: 1, title: "1 DEVICE" },
    { x: 220, width: 154, count: 3, title: "3 DEVICES" },
    { x: 398, width: 155, count: 5, title: "5 DEVICES" },
  ];
  tiers.forEach((tier) => {
    const active = tier.count === input.maxDevices;
    const border = active ? PEACH : LINE;
    c += strokeRect(tier.x, 151, tier.width, 70, border, active ? 1.2 : 0.65);
    c += drawText(tier.title, tier.x + 12, 201, 8, "F2", active ? PEACH : SOFT, 0.65);
    const glyphCount = Math.min(tier.count, 5);
    for (let i = 0; i < glyphCount; i += 1) {
      c += drawDeviceGlyph(tier.x + 13 + i * 27, 167, active ? PEACH : MUTED, 0.78);
    }
    if (active) c += drawCircle(tier.x + tier.width - 15, 202, 3, PEACH, true);
  });

  c += drawText("DEVICE TRANSFERS", 42, 122, 7.2, "F2", PEACH, 0.8);
  c += drawWrapped(
    "To replace a PC, visit " + manage + " and request a secure management link using the purchase email. The link is valid for 30 minutes.",
    42, 103, 106, 7.7, 11, "F1", MUTED,
  );
  c += drawText("Support  /  " + input.supportEmail, 42, 53, 7.5, "F2", SOFT);
  c += drawText("02", 526, 53, 8, "F2", PEACH);
  return c;
}

function buildPdf(pages: string[]): string {
  const objects: string[] = [];
  const add = (body: string): number => {
    objects.push(body);
    return objects.length;
  };
  const catalogRef = add("");
  const pagesRef = add("");
  const regularFont = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const boldFont = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const monoFont = add("<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>");
  const pageRefs: number[] = [];
  for (const pageContent of pages) {
    const streamRef = add("<< /Length " + pageContent.length + " >>\nstream\n" + pageContent + "endstream");
    const pageRef = add(
      "<< /Type /Page /Parent " + pagesRef + " 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 " +
      regularFont + " 0 R /F2 " + boldFont + " 0 R /F3 " + monoFont + " 0 R >> >> /Contents " +
      streamRef + " 0 R >>",
    );
    pageRefs.push(pageRef);
  }
  objects[catalogRef - 1] = "<< /Type /Catalog /Pages " + pagesRef + " 0 R >>";
  objects[pagesRef - 1] = "<< /Type /Pages /Kids [" + pageRefs.map((item) => item + " 0 R").join(" ") + "] /Count " + pageRefs.length + " >>";

  let output = "%PDF-1.4\n%AtmosPeach\n";
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(output.length);
    output += (index + 1) + " 0 obj\n" + body + "\nendobj\n";
  });
  const xrefOffset = output.length;
  output += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (let index = 1; index <= objects.length; index += 1) {
    output += String(offsets[index]).padStart(10, "0") + " 00000 n \n";
  }
  output += "trailer\n<< /Size " + (objects.length + 1) + " /Root " + catalogRef + " 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF";
  return output;
}

export function createPeachReceiptPdfBase64(input: PeachReceiptPdfInput): string {
  const pdf = buildPdf([buildInvoicePage(input), buildGuidePage(input)]);
  return btoa(pdf);
}
