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
  return `${hexRgb(color)} rg ${x} ${y} ${width} ${height} re f\n`;
}

function strokeRect(x: number, y: number, width: number, height: number, color: string, lineWidth = 1): string {
  return `${hexRgb(color)} RG ${lineWidth} w ${x} ${y} ${width} ${height} re S\n`;
}

function drawText(
  value: string,
  x: number,
  y: number,
  size: number,
  font = "F1",
  color = "#F6F2F7",
): string {
  return `BT /${font} ${size} Tf ${hexRgb(color)} rg 1 0 0 1 ${x} ${y} Tm (${pdfString(value)}) Tj ET\n`;
}

function wrapText(value: string, maxChars: number): string[] {
  const words = safeText(value).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawWrapped(
  value: string,
  x: number,
  y: number,
  maxChars: number,
  size: number,
  lineHeight: number,
  font = "F1",
  color = "#BDB5C6",
): string {
  return wrapText(value, maxChars)
    .map((part, index) => drawText(part, x, y - index * lineHeight, size, font, color))
    .join("");
}

function moneyLabel(amountMinor?: string | null, currency?: string | null): string {
  const code = (currency || "").toUpperCase();
  if (!code || amountMinor == null || amountMinor.trim() === "") {
    return "See payment provider receipt";
  }
  const amount = Number(amountMinor);
  if (!Number.isFinite(amount)) return "See payment provider receipt";
  try {
    const fractionDigits = new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
    }).resolvedOptions().maximumFractionDigits;
    const major = amount / Math.pow(10, fractionDigits);
    const formatted = new Intl.NumberFormat("en", {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(major);
    return safeText(`${code} ${formatted}`);
  } catch {
    return safeText(`${code} ${amountMinor}`);
  }
}

function issueDate(value?: string | null): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10);
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

function buildInvoicePage(input: PeachReceiptPdfInput): string {
  const paid = moneyLabel(input.amountMinor, input.currency);
  const date = issueDate(input.issuedAt);
  const sampleLabel = input.isSample ? "SAMPLE DOCUMENT - NOT A REAL LICENSE" : "PAYMENT CONFIRMED";
  let c = "";
  c += fillRect(0, 0, 595, 842, "#09080E");
  c += fillRect(0, 650, 595, 192, "#151020");
  c += fillRect(0, 825, 85, 17, "#7C5CFF");
  c += fillRect(85, 825, 85, 17, "#9A6DDE");
  c += fillRect(170, 825, 85, 17, "#BD78C5");
  c += fillRect(255, 825, 85, 17, "#D888B7");
  c += fillRect(340, 825, 85, 17, "#E99AAE");
  c += fillRect(425, 825, 85, 17, "#F2B7A8");
  c += fillRect(510, 825, 85, 17, "#F5C6B8");
  c += drawText("A5MOS STUDIO", 42, 795, 11, "F2", "#D7C4F5");
  c += drawText("ATMOS / PEACH", 42, 772, 10, "F2", "#F0B6C9");
  c += drawText("INVOICE / PAYMENT RECEIPT", 42, 721, 23, "F2", "#FFFFFF");
  c += drawText("Lifetime software license", 42, 697, 11, "F1", "#C6BDCE");
  c += fillRect(419, 764, 134, 26, "#24352F");
  c += drawText(sampleLabel, 430, 773, 7.2, "F2", "#B9F2D4");
  c += drawText("DOCUMENT", 419, 727, 7.5, "F2", "#9289A0");
  const documentReference = input.invoiceNumber?.trim()
    ? "INVOICE / " + input.invoiceNumber.trim()
    : "ORDER / " + input.purchaseId.slice(0, 18);
  c += drawText(documentReference, 419, 711, 8.2, "F3", "#F2EAF8");
  c += drawText("ISSUED", 419, 686, 7.5, "F2", "#9289A0");
  c += drawText(date, 419, 670, 9, "F1", "#E8DDEB");

  c += drawText("BILLED TO", 42, 615, 8, "F2", "#9C91A8");
  c += drawText(input.customerEmail, 42, 592, 13, "F2", "#FFFFFF");
  c += drawText("SELLER", 336, 615, 8, "F2", "#9C91A8");
  c += drawText("A5mos Studio", 336, 592, 13, "F2", "#FFFFFF");
  c += drawText(input.supportEmail, 336, 574, 9, "F1", "#BDB4C5");
  c += line(42, 552, 553, 552, "#30283B", 1);

  c += drawText("PURCHASE SUMMARY", 42, 524, 9, "F2", "#C6B2EA");
  c += fillRect(42, 390, 511, 111, "#14111C");
  c += strokeRect(42, 390, 511, 111, "#3A3048", 0.8);
  c += drawText("ITEM", 58, 476, 7.5, "F2", "#8E849A");
  c += drawText("QTY", 365, 476, 7.5, "F2", "#8E849A");
  c += drawText("TOTAL", 448, 476, 7.5, "F2", "#8E849A");
  c += line(58, 461, 537, 461, "#332B3D", 0.8);
  c += drawText("Atmos Peach - Lifetime license", 58, 438, 11, "F2", "#FFFFFF");
  c += drawText(input.tierLabel, 58, 419, 9, "F1", "#BFB4C8");
  c += drawText("1", 370, 432, 10, "F1", "#E9E1EE");
  c += drawText(paid, 448, 432, 10, "F2", "#FFFFFF");
  c += drawText("PAYMENT STATUS", 58, 401, 7, "F2", "#93899A");
  c += drawText(input.isSample ? "SAMPLE ONLY" : "PAID", 150, 401, 7, "F2", input.isSample ? "#F3C9A8" : "#A9E5C6");

  c += drawText("PAYMENT DETAILS", 42, 357, 8, "F2", "#9C91A8");
  c += drawText("Order reference", 42, 335, 9, "F1", "#B9B0C1");
  c += drawText(input.purchaseId, 165, 335, 8.5, "F3", "#E9E1EE");
  c += drawText("Payment reference", 42, 315, 9, "F1", "#B9B0C1");
  c += drawText(input.transactionId || "Recorded by payment provider", 165, 315, 8.5, "F3", "#E9E1EE");
  c += drawText("Currency", 42, 295, 9, "F1", "#B9B0C1");
  c += drawText(input.currency || "As shown at checkout", 165, 295, 9, "F1", "#E9E1EE");
  c += fillRect(365, 282, 188, 68, "#21172C");
  c += strokeRect(365, 282, 188, 68, "#72558B", 0.8);
  c += drawText("TOTAL PAID", 381, 329, 7.5, "F2", "#C7B5D8");
  c += drawText(paid, 381, 302, 17, "F2", "#FFFFFF");

  c += drawText("YOUR LICENSE KEY", 42, 246, 8, "F2", "#E4AFC4");
  c += fillRect(42, 160, 511, 68, "#171420");
  c += strokeRect(42, 160, 511, 68, "#59445F", 0.9);
  c += drawText(input.licenseKey, 58, 194, 10.5, "F3", "#FFFFFF");
  c += drawText("Keep this activation credential private. Do not post or forward it publicly.", 58, 175, 8, "F1", "#AAA0B2");

  c += drawText("A5mos Studio  /  Atmos for Windows", 42, 104, 9, "F2", "#D2C4DC");
  c += drawText("Your tier includes activation on up to " + input.maxDevices + " Windows " + (input.maxDevices === 1 ? "PC." : "PCs."), 42, 86, 8.5, "F1", "#A59AAA");
  c += drawText("This purchase receipt is not a substitute for any tax invoice issued by the payment provider.", 42, 64, 7.3, "F1", "#807786");
  c += drawText("1 / 2", 526, 38, 8, "F2", "#8D8296");
  return c;
}

function buildGuidePage(input: PeachReceiptPdfInput): string {
  const site = (input.siteUrl || "").replace(/\/+$/, "");
  const manage = site ? site + "/manage" : "Open your Atmos Peach website and choose Manage Devices";
  let c = "";
  c += fillRect(0, 0, 595, 842, "#09080E");
  c += fillRect(0, 650, 595, 192, "#151020");
  c += fillRect(0, 825, 85, 17, "#7C5CFF");
  c += fillRect(85, 825, 85, 17, "#9A6DDE");
  c += fillRect(170, 825, 85, 17, "#BD78C5");
  c += fillRect(255, 825, 85, 17, "#D888B7");
  c += fillRect(340, 825, 85, 17, "#E99AAE");
  c += fillRect(425, 825, 85, 17, "#F2B7A8");
  c += fillRect(510, 825, 85, 17, "#F5C6B8");
  c += drawText("A5MOS STUDIO  /  ATMOS PEACH", 42, 795, 10, "F2", "#D7C4F5");
  c += drawText("Your activation guide", 42, 748, 27, "F2", "#FFFFFF");
  c += drawText("A clear, step-by-step setup for your purchased device allowance.", 42, 721, 10, "F1", "#C6BDCE");

  c += fillRect(42, 634, 511, 58, "#21172C");
  c += strokeRect(42, 634, 511, 58, "#72558B", 0.8);
  c += drawText("YOUR PLAN", 58, 671, 7.5, "F2", "#C7B5D8");
  c += drawText(input.tierLabel, 58, 649, 13, "F2", "#FFFFFF");
  c += drawText("UP TO " + input.maxDevices + " WINDOWS " + (input.maxDevices === 1 ? "PC" : "PCS"), 368, 655, 9, "F2", "#F2B8CA");

  c += drawText("ACTIVATE YOUR FIRST DEVICE", 42, 596, 9, "F2", "#E8B3C7");
  const steps = [
    ["01", "Install Atmos for Windows", "Download and install Atmos on the Windows PC you want to activate."],
    ["02", "Open License settings", "Launch Atmos, open Settings, then choose License."],
    ["03", "Enter your license key", "Paste the key from page 1 and select Activate. Keep the key private."],
    ["04", "Add the remaining PCs", input.maxDevices === 1
      ? "This plan allows one active Windows PC. To move it, deactivate the current PC before activating a replacement."
      : "Repeat the activation steps on each additional Windows PC, using the same key, up to " + input.maxDevices + " active PCs."],
  ];
  let y = 560;
  for (const [number, title, description] of steps) {
    c += fillRect(42, y - 15, 34, 34, "#33223A");
    c += drawText(number, 50, y - 3, 9, "F2", "#F0BDD0");
    c += drawText(title, 90, y + 4, 10, "F2", "#FFFFFF");
    c += drawWrapped(description, 90, y - 13, 70, 8.2, 12, "F1", "#B8AFBF");
    y -= 84;
  }

  c += drawText("DEVICE ALLOWANCE", 42, 214, 8.5, "F2", "#C7B2E3");
  const cards = [
    { x: 42, w: 158, count: "1 DEVICE", description: "One active Windows PC." },
    { x: 218, w: 158, count: "3 DEVICES", description: "Up to three active Windows PCs." },
    { x: 394, w: 159, count: "5 DEVICES", description: "Up to five active Windows PCs." },
  ];
  for (const item of cards) {
    const active = Number.parseInt(item.count, 10) === input.maxDevices;
    c += fillRect(item.x, 136, item.w, 60, active ? "#2A1B31" : "#14111C");
    c += strokeRect(item.x, 136, item.w, 60, active ? "#D58AAE" : "#352D3C", 0.8);
    c += drawText(item.count, item.x + 12, 176, 8, "F2", active ? "#F2B8CA" : "#C0B6C8");
    c += drawWrapped(item.description, item.x + 12, 158, 25, 7.5, 10, "F1", "#AFA6B8");
  }

  c += drawText("MANAGE OR TRANSFER A DEVICE", 42, 111, 8.5, "F2", "#E8B3C7");
  c += drawWrapped("Visit " + manage + " and enter the purchase email. If a completed purchase is found, a secure management link is emailed to that address and expires after 30 minutes.", 42, 92, 104, 8, 12, "F1", "#B8AFBF");
  c += drawText("Support: " + input.supportEmail, 42, 45, 8, "F2", "#D2C4DC");
  c += drawText("2 / 2", 526, 38, 8, "F2", "#8D8296");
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
  const monoFont = add("<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>");
  const pageRefs: number[] = [];

  for (const pageContent of pages) {
    const streamRef = add(`<< /Length ${pageContent.length} >>\nstream\n${pageContent}endstream`);
    const pageRef = add(
      `<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${regularFont} 0 R /F2 ${boldFont} 0 R /F3 ${monoFont} 0 R >> >> /Contents ${streamRef} 0 R >>`,
    );
    pageRefs.push(pageRef);
  }

  objects[catalogRef - 1] = `<< /Type /Catalog /Pages ${pagesRef} 0 R >>`;
  objects[pagesRef - 1] = `<< /Type /Pages /Kids [${pageRefs.map((ref) => `${ref} 0 R`).join(" ")}] /Count ${pageRefs.length} >>`;

  let output = "%PDF-1.4\n%AtmosPeach\n";
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(output.length);
    output += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = output.length;
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index <= objects.length; index += 1) {
    output += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  output += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogRef} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return output;
}

export function createPeachReceiptPdfBase64(input: PeachReceiptPdfInput): string {
  const pdf = buildPdf([buildInvoicePage(input), buildGuidePage(input)]);
  return btoa(pdf);
}
