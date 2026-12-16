import "server-only";
import { PDFDocument, PDFString, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { UPSELL_BUNDLE, UPSELL_HOURLY_RATE } from "@/lib/audits";

// An audit's presentation as a PDF, one 16:9 page per slide, laid out like
// the slideshow: the cover, each screenshot slide (title, tasks and
// instructions down the left, the screenshot on the right, the brand top
// right, the page number bottom right) and the closing slide.

const W = 960;
const H = 540;
const NAVY = rgb(0, 39 / 255, 94 / 255);
const GOLD = rgb(254 / 255, 183 / 255, 41 / 255);
const INK = rgb(13 / 255, 31 / 255, 60 / 255);
const SOFT = rgb(63 / 255, 82 / 255, 107 / 255);
const FAINT = rgb(140 / 255, 152 / 255, 168 / 255);
const LINE = rgb(220 / 255, 226 / 255, 234 / 255);
const WHITE = rgb(1, 1, 1);
const DIM = rgb(0.75, 0.8, 0.86);

export type PdfSlide = { title: string; tasks: { label: string; text: string }[]; notes: string; image: Uint8Array | null };

// The standard fonts only cover basic Latin.
function plain(text: string) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[→]/g, "->")
    .replace(/[•·]/g, "-")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/[^\x20-\x7E\n]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const para of plain(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width || !line) line = next;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function centered(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = WHITE) {
  const t = plain(text);
  page.drawText(t, { x: (W - font.widthOfTextAtSize(t, size)) / 2, y, size, font, color });
}

async function embed(doc: PDFDocument, bytes: Uint8Array | null): Promise<PDFImage | null> {
  if (!bytes || bytes.length < 4) return null;
  try {
    if (bytes[0] === 0x89 && bytes[1] === 0x50) return await doc.embedPng(bytes);
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return await doc.embedJpg(bytes);
  } catch {}
  return null;
}

export async function presentationPdf({
  name,
  team,
  auditDate,
  deliveredDate,
  fee,
  slides,
  logo,
  logoDark,
  payUrl,
}: {
  name: string;
  team: string;
  auditDate: string | null;
  deliveredDate: string | null;
  fee: number;
  slides: PdfSlide[];
  logo: Uint8Array | null;
  logoDark: Uint8Array | null;
  // Their checkout page; the price boxes link to it with ?plan=hourly|bundle.
  payUrl: string;
}) {
  const doc = await PDFDocument.create();
  doc.setTitle(`OTC Audit Walkthrough - ${team || name}`);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mark = await embed(doc, logo);
  const markDark = await embed(doc, logoDark);

  // Cover.
  {
    const p = doc.addPage([W, H]);
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: NAVY });
    if (markDark) {
      const h = 70;
      const w = (markDark.width / markDark.height) * h;
      p.drawImage(markDark, { x: (W - w) / 2, y: 360, width: w, height: h });
    }
    centered(p, "OTC AUDIT WALKTHROUGH", 325, bold, 14, GOLD);
    centered(p, team || name, 280, bold, 36);
    let y = 248;
    if (team) {
      centered(p, `Prepared for ${name}`, y, font, 17, DIM);
      y -= 40;
    }
    if (auditDate) {
      centered(p, `Audit date: ${auditDate}`, y, font, 13, DIM);
      y -= 20;
    }
    if (deliveredDate) centered(p, `Delivery date: ${deliveredDate}`, y, font, 13, DIM);
    centered(p, "OTC Setup with Josie", 28, font, 11, DIM);
  }

  // Screenshot slides.
  for (let i = 0; i < slides.length; i++) {
    const s = slides[i];
    const p = doc.addPage([W, H]);
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: WHITE });
    const colX = 34;
    const colW = W * 0.34 - colX - 16;
    let y = H - 50;
    for (const line of wrap(s.title || "Untitled slide", bold, 21, colW)) {
      p.drawText(line, { x: colX, y, size: 21, font: bold, color: NAVY });
      y -= 25;
    }
    y -= 6;
    for (const t of s.tasks) {
      if (y < 40) break;
      p.drawRectangle({ x: colX, y: y - 1, width: 9, height: 9, borderColor: NAVY, borderWidth: 1.2 });
      for (const line of wrap(t.label, bold, 11.5, colW - 16)) {
        p.drawText(line, { x: colX + 16, y, size: 11.5, font: bold, color: INK });
        y -= 14;
      }
      if (t.text) {
        for (const line of wrap(t.text, font, 9.5, colW - 16)) {
          if (y < 40) break;
          p.drawText(line, { x: colX + 16, y, size: 9.5, font, color: SOFT });
          y -= 12;
        }
      }
      y -= 8;
    }
    if (s.notes.trim()) {
      for (const line of wrap(s.notes, font, 10, colW)) {
        if (y < 40) break;
        p.drawText(line, { x: colX, y, size: 10, font, color: SOFT });
        y -= 13;
      }
    }

    // The brand, top right.
    const brand = "OTC Setup with Josie";
    const bw = bold.widthOfTextAtSize(brand, 11);
    p.drawText(brand, { x: W - 28 - bw, y: H - 32, size: 11, font: bold, color: NAVY });
    if (mark) {
      const h = 20;
      const w = (mark.width / mark.height) * h;
      p.drawImage(mark, { x: W - 28 - bw - 6 - w, y: H - 37, width: w, height: h });
    }

    // The screenshot: right side, centered top to bottom.
    const img = await embed(doc, s.image);
    const boxX = W * 0.34;
    const boxW = W - boxX - 28;
    const boxTop = H - 50;
    const boxBottom = 40;
    const boxH = boxTop - boxBottom;
    if (img) {
      const scale = Math.min(boxW / img.width, boxH / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      const x = boxX + boxW - w;
      const iy = boxBottom + (boxH - h) / 2;
      p.drawRectangle({ x: x - 0.75, y: iy - 0.75, width: w + 1.5, height: h + 1.5, color: LINE });
      p.drawImage(img, { x, y: iy, width: w, height: h });
    } else {
      const msg = s.image ? "This screenshot's format can't go in a PDF (use PNG or JPG)." : "Screenshot unavailable";
      p.drawText(msg, { x: boxX + 20, y: boxBottom + boxH / 2, size: 11, font, color: FAINT });
    }

    // Page number, bottom right.
    const num = String(i + 1);
    p.drawText(num, { x: W - 28 - bold.widthOfTextAtSize(num, 10), y: 18, size: 10, font: bold, color: FAINT });
  }

  // Closing.
  {
    const p = doc.addPage([W, H]);
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: NAVY });
    centered(p, "WHAT'S NEXT", 430, bold, 14, GOLD);
    centered(p, "Want us to make these updates?", 390, bold, 32);
    const boxes = [
      { plan: "hourly", price: `$${UPSELL_HOURLY_RATE}`, unit: "per hour", note: "Pay as you go for the updates you'd like done." },
      { plan: "bundle", price: `$${UPSELL_BUNDLE.price}`, unit: `for ${UPSELL_BUNDLE.hours} hours`, note: "The 10-hour bundle, about $100/hour." },
    ];
    const bw = 300;
    const gap = 30;
    const startX = (W - (bw * 2 + gap)) / 2;
    boxes.forEach((b, k) => {
      const x = startX + k * (bw + gap);
      const top = 350;
      p.drawRectangle({ x, y: top - 130, width: bw, height: 130, color: WHITE, borderColor: GOLD, borderWidth: 3 });
      const link = doc.context.obj({
        Type: "Annot",
        Subtype: "Link",
        Rect: [x, top - 130, x + bw, top],
        Border: [0, 0, 0],
        A: { Type: "Action", S: "URI", URI: PDFString.of(`${payUrl}?plan=${b.plan}`) },
      });
      p.node.addAnnot(doc.context.register(link));
      const cx = (t: string, size: number, f: PDFFont) => x + (bw - f.widthOfTextAtSize(plain(t), size)) / 2;
      p.drawText(b.price, { x: cx(b.price, 30, bold), y: top - 45, size: 30, font: bold, color: NAVY });
      p.drawText(b.unit, { x: cx(b.unit, 13, bold), y: top - 66, size: 13, font: bold, color: NAVY });
      wrap(b.note, font, 11.5, bw - 40).forEach((line, j) => {
        p.drawText(line, { x: cx(line, 11.5, font), y: top - 94 - j * 14, size: 11.5, font, color: SOFT });
      });
    });
    centered(p, `Your $${fee} audit fee is credited toward either one.`, 180, font, 14, DIM);
    centered(p, "Click a box to get started.", 155, font, 14, DIM);
    centered(p, "Thank you! - Josie Cruz - OTC Setup with Josie", 28, font, 11, GOLD);
  }

  return doc.save();
}
