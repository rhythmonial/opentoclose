import "server-only";
import { PDFDocument, PDFString, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { REPORT_AREAS, REPORT_PARTS, type AuditReport } from "@/lib/auditReport";
import { UPSELL_BUNDLE, UPSELL_HOURLY_RATE } from "@/lib/audits";
import { AUDIT_CHECKLIST, REPORT_PAIRS, type ChecklistStep, duplicateNames, prefixCheck, reportLabel, withCommas, type ChecklistItem, type ChecklistValues } from "@/lib/auditChecklist";

// The standard PDF fonts only cover basic Latin, so curly quotes and the
// like become plain ones (anything else outside it becomes "?").
function plain(text: string) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[●▪]/g, "•")
    .replace(/→/g, "->")
    .replace(/\t/g, "  ")
    .replace(/[^\n\x20-\x7E\xA0-\xFF•]/g, "?");
}

const NAVY = rgb(0, 39 / 255, 94 / 255);
const GOLD = rgb(254 / 255, 183 / 255, 41 / 255);
const INK = rgb(13 / 255, 31 / 255, 60 / 255);
const SOFT = rgb(89 / 255, 126 / 255, 162 / 255);
const LINE = rgb(227 / 255, 230 / 255, 234 / 255);
const TINT = rgb(221 / 255, 230 / 255, 240 / 255);
const WHITE = rgb(1, 1, 1);

type Run = { text: string; bold?: boolean; italic?: boolean; link?: string };

// **bold**, *italic* / _italic_, `code` and [text](url) into styled runs
// (a link shows its text, then its address unless that's the text).
function inline(text: string): Run[] {
  const out: Run[] = [];
  const re = /(\*\*|__)(.+?)\1|(\*|_)(?!\s)(.+?)\3|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    if (m[2] !== undefined) out.push(...inline(m[2]).map((r) => ({ ...r, bold: true })));
    else if (m[4] !== undefined) out.push(...inline(m[4]).map((r) => ({ ...r, italic: true })));
    else if (m[5] !== undefined) out.push({ text: m[5] });
    else if (m[6] !== undefined) {
      // A clickable link on its words.
      out.push({ text: m[6], link: m[7] });
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

const W = 612;
const H = 792;
const M = 43; // 0.6in

class Writer {
  page!: PDFPage;
  y = 0;
  doc: PDFDocument;
  font: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
  constructor(doc: PDFDocument, font: PDFFont, bold: PDFFont, italic: PDFFont, boldItalic: PDFFont) {
    this.doc = doc;
    this.font = font;
    this.bold = bold;
    this.italic = italic;
    this.boldItalic = boldItalic;
    this.newPage();
  }

  // Markdown: # headings, - / * bullets and 1. numbered lists (indented
  // for nesting), **bold**, *italic*, [links](url) and blank-line
  // paragraphs.
  markdown(source: string, size = 10.5) {
    const lead = size * 1.45;
    for (const raw of plain(source).split("\n")) {
      if (!raw.trim()) {
        this.y -= lead * 0.5;
        continue;
      }
      const heading = /^\s*(#{1,3})\s+(.*)$/.exec(raw);
      if (heading) {
        const hSize = heading[1].length === 1 ? 12.5 : 11.5;
        this.y -= 3;
        this.runs(inline(heading[2]), { x: M, width: W - 2 * M, size: hSize, color: NAVY, forceBold: true });
        continue;
      }
      const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(raw);
      if (item) {
        const depth = Math.min(3, Math.floor(item[1].replace(/\t/g, "  ").length / 2));
        const x = M + 4 + depth * 14;
        const marker = /\d/.test(item[2]) ? item[2] : "•";
        const markerW = Math.max(10, this.font.widthOfTextAtSize(marker, size) + 5);
        this.ensure(lead);
        this.page.drawText(marker, { x, y: this.y - size, size, font: this.font, color: INK });
        this.runs(inline(item[3]), { x: x + markerW, width: W - M - x - markerW, size });
        continue;
      }
      this.runs(inline(raw.trim()), { x: M, width: W - 2 * M, size });
    }
  }

  // Lays out styled runs across lines, wrapping at word breaks.
  runs(
    parts: Run[],
    opts: { x: number; width: number; size: number; color?: ReturnType<typeof rgb>; forceBold?: boolean },
  ) {
    const { x, width, size } = opts;
    const lead = size * 1.45;
    const fontFor = (r: Run) =>
      (r.bold || opts.forceBold) && r.italic ? this.boldItalic : r.bold || opts.forceBold ? this.bold : r.italic ? this.italic : this.font;
    // Words, each keeping its style (and the space before it).
    const words: { text: string; run: Run; space: boolean }[] = [];
    let pendingSpace = false;
    for (const r of parts) {
      for (const token of r.text.split(/(\s+)/)) {
        if (!token) continue;
        if (/^\s+$/.test(token)) {
          pendingSpace = words.length > 0;
          continue;
        }
        words.push({ text: token, run: r, space: pendingSpace });
        pendingSpace = false;
      }
    }
    let line: typeof words = [];
    let lineW = 0;
    const flush = () => {
      this.ensure(lead);
      let cx = x;
      line.forEach((wd, i) => {
        const f = fontFor(wd.run);
        if (i > 0 && wd.space) cx += f.widthOfTextAtSize(" ", size);
        const color = wd.run.link ? NAVY : (opts.color ?? INK);
        this.page.drawText(wd.text, { x: cx, y: this.y - size, size, font: f, color });
        const ww = f.widthOfTextAtSize(wd.text, size);
        if (wd.run.link) {
          // Underlined and clickable, joined to the word before it when it's
          // the same link.
          const sp = i > 0 && wd.space && line[i - 1].run.link === wd.run.link ? f.widthOfTextAtSize(" ", size) : 0;
          this.page.drawRectangle({ x: cx - sp, y: this.y - size - 1.5, width: ww + sp, height: 0.5, color: NAVY });
          this.link(wd.run.link, cx - sp, this.y - size - 3, ww + sp, size + 4);
        }
        cx += ww;
      });
      this.y -= lead;
      line = [];
      lineW = 0;
    };
    for (const wd of words) {
      const f = fontFor(wd.run);
      const add = (line.length && wd.space ? f.widthOfTextAtSize(" ", size) : 0) + f.widthOfTextAtSize(wd.text, size);
      if (line.length && lineW + add > width) {
        flush();
        line.push({ ...wd, space: false });
        lineW = f.widthOfTextAtSize(wd.text, size);
      } else {
        line.push(wd);
        lineW += add;
      }
    }
    if (line.length) flush();
  }
  // A clickable area on the page that opens `url`.
  link(url: string, x: number, y: number, width: number, height: number) {
    const annot = this.doc.context.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [x, y, x + width, y + height],
      Border: [0, 0, 0],
      A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
    });
    this.page.node.addAnnot(this.doc.context.register(annot));
  }

  newPage() {
    this.page = this.doc.addPage([W, H]);
    this.y = H - M;
  }
  ensure(space: number) {
    if (this.y - space < M) this.newPage();
  }
  wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
    const out: string[] = [];
    for (const para of plain(text).split("\n")) {
      // Keep a list item's indent on its wrapped lines.
      const indent = /^\s*([-*]|\d+[.)])\s+/.exec(para)?.[0].replace(/\S/g, " ") ?? "";
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= maxWidth || !line) line = next;
        else {
          out.push(line);
          line = `${indent}${word}`;
        }
      }
      out.push(line);
    }
    return out;
  }
  text(text: string, opts: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; x?: number; width?: number; lead?: number }) {
    const font = opts.font ?? this.font;
    const size = opts.size ?? 10.5;
    const lead = opts.lead ?? size * 1.45;
    const x = opts.x ?? M;
    for (const line of this.wrap(text, font, size, opts.width ?? W - M - x)) {
      this.ensure(lead);
      this.page.drawText(line, { x, y: this.y - size, size, font, color: opts.color ?? INK });
      this.y -= lead;
    }
  }
}

export async function auditReportPdf({
  name,
  team,
  auditDate,
  delivered,
  videoLink,
  report,
  logo,
  fee,
  payUrl,
  checklist = AUDIT_CHECKLIST,
}: {
  // The audit checklist with Audit Setups' edits.
  checklist?: ChecklistStep[];
  name: string;
  team: string;
  auditDate: string;
  delivered: string;
  videoLink: string | null;
  report: AuditReport;
  // The logo mark (PNG bytes), if it could be loaded.
  logo: Uint8Array | null;
  // What they paid for the audit (credited toward implementation).
  fee: number;
  // Their checkout page; the price boxes link to it with ?plan=hourly|bundle.
  payUrl: string;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`OTC Audit Report - ${name} (${team})`);
  doc.setAuthor("OTC Setup with Josie");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const boldItalic = await doc.embedFont(StandardFonts.HelveticaBoldOblique);
  let mark: PDFImage | null = null;
  if (logo) {
    try {
      mark = await doc.embedPng(logo);
    } catch {}
  }
  const w = new Writer(doc, font, bold, italic, boldItalic);
  const filled = (v: string | undefined) => Boolean(v && v.trim());

  // Header: logo, site name and company on the left; title on the right.
  const top = w.y;
  let x = M;
  if (mark) {
    w.page.drawImage(mark, { x, y: top - 32, width: 32, height: 32 });
    x += 40;
  }
  w.page.drawText("OTC Setup with Josie", { x, y: top - 15, size: 14, font: bold, color: NAVY });
  w.page.drawText("Rhythmonial, LLC (formerly TC Optimize)", { x, y: top - 28, size: 8.5, font, color: SOFT });
  const title = "OTC Audit Report";
  w.page.drawText(title, { x: W - M - bold.widthOfTextAtSize(title, 19), y: top - 22, size: 19, font: bold, color: NAVY });
  w.y = top - 42;
  w.page.drawRectangle({ x: M, y: w.y, width: W - 2 * M, height: 1.6, color: NAVY });
  w.y -= 16;

  // Who it's for, the audit date and when it was delivered.
  const col = (W - 2 * M) / 3;
  const info: [string, string][] = [
    ["PREPARED FOR", `${name} (${team})`],
    ["AUDIT DATE", auditDate],
    ["DELIVERED", delivered],
  ];
  const infoTop = w.y;
  let lowest = infoTop;
  info.forEach(([label, value], i) => {
    w.y = infoTop;
    w.page.drawText(label, { x: M + i * col, y: w.y - 7, size: 7, font: bold, color: SOFT });
    w.y -= 11;
    w.text(value, { x: M + i * col, width: col - 10, size: 10 });
    lowest = Math.min(lowest, w.y);
  });
  w.y = lowest - 4;


  const heading = (label: string, about?: string) => {
    w.y -= 12;
    w.ensure(40);
    w.page.drawText(plain(label), { x: M, y: w.y - 14, size: 14, font: bold, color: NAVY });
    if (about) {
      w.page.drawText(plain(about), {
        x: M + bold.widthOfTextAtSize(plain(label), 14) + 8,
        y: w.y - 13,
        size: 8.5,
        font,
        color: SOFT,
      });
    }
    w.y -= 19;
    w.page.drawRectangle({ x: M, y: w.y, width: W - 2 * M, height: 0.6, color: LINE });
    w.y -= 7;
  };

  // Introduction, and how to work through the report.
  heading("Welcome to your OTC Audit");
  w.markdown(
    `Thank you for trusting me with your Open to Close account! I went through it step by step, from your account details and settings to your fields, templates, intake forms and views. This report is your to-do list: each item is something I recommend changing, with why it helps.`,
  );
  w.y -= 6;
  w.ensure(30);
  w.page.drawText("How to use this report", { x: M, y: w.y - 10.5, size: 10.5, font: bold, color: INK });
  w.y -= 15;
  w.markdown(
    [
      videoLink
        ? `1. **[Open your slideshow walkthrough](${videoLink.replace(/[()\s]/g, encodeURIComponent)})** alongside this report. It shows where to find each correction in your account, in the same order.`
        : "1. **Open your slideshow walkthrough** alongside this report. It shows where to find each correction in your account, in the same order.",
      "2. **Save this PDF** to your computer, then open it in Adobe or Reader, Preview (Mac), or Chrome or Edge.",
      "3. **Tick each box** as you finish that item, then save the file (Ctrl+S, or Cmd+S on a Mac) to keep your progress. Phone apps and email previews may not keep your ticks.",
      "4. **Want me to make these updates for you?** See the last section of this report.",
    ].join("\n"),
  );

  // The checklist: each step with what was found and recommended (steps
  // with nothing filled in are left out).
  checklistBlocks(w, report.checklist, heading, checklist);

  if (filled(report.summary)) {
    heading("Summary");
    w.markdown(report.summary);
  }
  if (filled(report.priorities)) {
    heading("Top priorities");
    w.markdown(report.priorities);
  }
  for (const a of REPORT_AREAS) {
    const parts = REPORT_PARTS.filter((p) => filled(report.areas[a.key]?.[p.key]));
    if (parts.length === 0) continue;
    heading(a.label, a.about);
    for (const p of parts) {
      w.ensure(30);
      w.page.drawText(p.label, { x: M, y: w.y - 10.5, size: 10.5, font: bold, color: INK });
      w.page.drawText(` - ${p.hint}`, {
        x: M + bold.widthOfTextAtSize(p.label, 10.5),
        y: w.y - 10.5,
        size: 9.5,
        font,
        color: SOFT,
      });
      w.y -= 15;
      w.markdown(report.areas[a.key][p.key]);
      w.y -= 4;
    }
  }
  if (filled(report.next_steps)) {
    heading("Next steps");
    w.markdown(report.next_steps);
  }

  // Closing: the implementation offer, two price boxes that open checkout.
  const innerW = W - 2 * M - 28;
  const gap = 14;
  const bw = (innerW - gap) / 2;
  const bh = 76;
  const boxH = 64 + bh + 62;
  w.y -= 16;
  w.ensure(boxH);
  const offerTop = w.y;
  w.page.drawRectangle({ x: M, y: offerTop - boxH, width: W - 2 * M, height: boxH, color: NAVY });
  const centerAt = (t: string, f: PDFFont, size: number, y: number, color: ReturnType<typeof rgb>, x0 = M, width = W - 2 * M) =>
    w.page.drawText(t, { x: x0 + (width - f.widthOfTextAtSize(t, size)) / 2, y, size, font: f, color });
  centerAt("WHAT'S NEXT", bold, 9, offerTop - 20, GOLD);
  centerAt("Want us to make these updates?", bold, 16, offerTop - 42, WHITE);
  const boxes = [
    { plan: "hourly", price: `$${UPSELL_HOURLY_RATE}`, unit: "per hour", note: "Pay as you go for the updates you'd like done." },
    { plan: "bundle", price: `$${UPSELL_BUNDLE.price}`, unit: `for ${UPSELL_BUNDLE.hours} hours`, note: "The 10-hour bundle, about $100/hour." },
  ];
  const boxTop = offerTop - 58;
  boxes.forEach((b, k) => {
    const bx = M + 14 + k * (bw + gap);
    w.page.drawRectangle({ x: bx, y: boxTop - bh, width: bw, height: bh, color: WHITE, borderColor: GOLD, borderWidth: 2 });
    centerAt(b.price, bold, 22, boxTop - 30, NAVY, bx, bw);
    centerAt(b.unit, bold, 10.5, boxTop - 46, NAVY, bx, bw);
    w.wrap(b.note, font, 9.5, bw - 24).forEach((line, j) => centerAt(line, font, 9.5, boxTop - 64 - j * 12, INK, bx, bw));
    w.link(`${payUrl}?plan=${b.plan}`, bx, boxTop - bh, bw, bh);
  });
  centerAt(`Your $${fee} audit fee is credited toward either one. Click a box to get started.`, font, 10, boxTop - bh - 20, WHITE);
  centerAt("Thank you!  -  Josie Cruz  -  OTC Setup with Josie", bold, 10, boxTop - bh - 42, GOLD);
  w.y -= boxH;

  return doc.save();
}

type Heading = (label: string, about?: string) => void;

// What an item says in the report, or null when there's nothing to say.
type Output =
  | { kind: "line"; label: string; text: string }
  | { kind: "block"; label: string; text: string }
  | { kind: "list"; label: string; text: string; list: string[] }
  | { kind: "checklist"; label: string; options: { name: string; on: boolean }[] };

// Facts (plans, counts, settings they have) aren't to-dos; everything else
// gets a box to tick off.
const FACT_TYPES = new Set(["select", "multiselect", "number", "checklist"]);

// What the client's report says for each answered item: its heading and
// its text (a list's names on their own lines), for the presentation.
export function reportEntries(v: ChecklistValues, checklist: ChecklistStep[] = AUDIT_CHECKLIST): Record<string, { label: string; text: string }> {
  const out: Record<string, { label: string; text: string }> = {};
  for (const step of checklist)
    for (const sec of step.sections)
      for (const item of sec.items) {
        const o = itemOutput(item, v);
        if (!o) continue;
        const text =
          o.kind === "checklist"
            ? o.options.filter((x) => x.on).map((x) => x.name).join(", ")
            : o.kind === "list"
              ? [o.text, ...o.list.map((x) => `- ${x}`)].join("\n")
              : o.text;
        if (o.kind === "checklist" && !text) continue;
        out[item.key] = { label: o.label, text: text === o.label ? "" : text };
      }
  return out;
}

export function itemOutput(item: ChecklistItem, v: ChecklistValues): (Output & { key: string; todo: boolean }) | null {
  const label = reportLabel(item);
  if (label === null) return null;
  const out = itemOutputAs(item, v);
  return out ? { ...out, label, key: item.key, todo: !FACT_TYPES.has(item.type) && item.key !== "plan_reason" } : null;
}

function itemOutputAs(item: ChecklistItem, v: ChecklistValues): Output | null {
  const str = (k: string) => (typeof v[k] === "string" ? (v[k] as string).trim() : "");
  const arr = (k: string) => (Array.isArray(v[k]) ? (v[k] as string[]) : []);
  switch (item.type) {
    case "text":
    case "textarea":
      return str(item.key) ? { kind: "block", label: item.label, text: str(item.key) } : null;
    case "select":
      return str(item.key) ? { kind: "line", label: item.label, text: str(item.key) } : null;
    case "multiselect":
      return arr(item.key).length ? { kind: "line", label: item.label, text: arr(item.key).join(", ") } : null;
    case "checklist":
      return { kind: "checklist", label: item.label, options: item.options.map((o) => ({ name: o, on: arr(item.key).includes(o) })) };
    case "number": {
      const raw = str(item.key);
      if (!raw) return null;
      return { kind: "line", label: item.label, text: item.percent ? `${raw}%` : withCommas(raw) };
    }
    case "check": {
      if (v[item.key] !== true) return null;
      const d = v[`${item.key}__detail`];
      const detail = Array.isArray(d) ? d.join(", ") : typeof d === "string" ? d.trim() : "";
      const text = (item.report ?? "").replace(/\{\{detail\}\}/g, detail || "[not filled in]").trim();
      return { kind: "block", label: item.label, text: text || item.label };
    }
    case "yesno":
      return str(item.key) === "yes"
        ? { kind: "block", label: item.label, text: item.reportYes }
        : str(item.key) === "no"
          ? { kind: "block", label: item.label, text: item.reportNo }
          : null;
    case "toggle":
      return v[item.key] === true
        ? { kind: "block", label: item.label, text: item.reportOn }
        : { kind: "block", label: item.label.replace(/ is yes$/i, ""), text: item.reportOff };
    case "duplicates": {
      const dups = duplicateNames(str(item.key), arr(`${item.key}__detail`));
      return dups.length ? { kind: "list", label: item.label.replace(/\s*\(.*\)$/, ""), text: item.report, list: dups } : null;
    }
    case "prefixes": {
      if (!str(item.key)) return null;
      const check = prefixCheck(str(item.key));
      const label = item.label.replace(/\s*\(.*\)$/, "");
      if (!check.style) return { kind: "block", label, text: item.reportNone };
      // The ones unticked are left out.
      const skip = arr(`${item.key}__detail`);
      check.missing = check.missing.filter((m) => !skip.includes(m.name));
      return check.missing.length
        ? {
            kind: "list",
            label,
            text: `${item.report.replace(/:$/, "")} (like ${check.style}):`,
            list: check.missing.map((m) => (m.reason === "no prefix" ? m.name : `${m.name} (different style)`)),
          }
        : null;
    }
  }
}

function checklistBlocks(w: Writer, values: ChecklistValues, heading: Heading, checklist: ChecklistStep[]) {
  const pairOf = new Map(REPORT_PAIRS.flatMap(([a, b]) => [[a, b] as const]));
  // A to-do's heading: a checkbox the client can tick in their PDF viewer
  // (and save), then its title.
  const form = w.doc.getForm();
  const todoTitle = (key: string, label: string, todo: boolean) => {
    w.ensure(30);
    const x = todo ? M + 16 : M;
    if (todo) {
      const box = form.createCheckBox(`todo.${key}`);
      box.addToPage(w.page, {
        x: M + 0.5,
        y: w.y - 11,
        width: 10.5,
        height: 10.5,
        borderColor: NAVY,
        borderWidth: 0.9,
        backgroundColor: WHITE,
        textColor: NAVY,
      });
    }
    w.page.drawText(plain(label), { x, y: w.y - 10.5, size: 10.5, font: w.bold, color: INK });
    w.y -= 15;
  };
  const line = (o: { label: string; text: string }, x: number, width: number) =>
    w.runs([{ text: `${o.label}: `, bold: true }, { text: o.text }], { x, width, size: 10.5 });
  checklist.forEach((step) => {
    const sections = step.sections
      .map((sec) => ({ sec, outs: sec.items.map((i) => itemOutput(i, values)).filter((o) => o !== null) }))
      // A section with only the integrations list still counts if anything's checked.
      .filter(({ outs }) => outs.some((o) => o.kind !== "checklist" || o.options.some((x) => x.on)));
    if (sections.length === 0) return;
    heading(step.title);
    let group: string | undefined;
    for (const { sec, outs } of sections) {
      // A group (Organization Settings) gets the section heading once; its
      // subsections get smaller titles.
      if (sec.group && sec.group !== group) {
        w.ensure(50);
        w.y -= 4;
        w.page.drawText(plain(sec.group).toUpperCase(), { x: M, y: w.y - 12, size: 12, font: w.bold, color: SOFT });
        w.y -= 21;
      }
      group = sec.group;
      if (sec.title && sec.group) {
        w.ensure(28);
        w.page.drawText(plain(sec.title), { x: M, y: w.y - 10, size: 10.5, font: w.bold, color: SOFT });
        w.y -= 17;
      } else if (sec.title) {
        w.ensure(34);
        w.y -= 4;
        w.page.drawText(plain(sec.title).toUpperCase(), { x: M, y: w.y - 12, size: 12, font: w.bold, color: SOFT });
        w.y -= 21;
      }
      // The account health numbers: tiles, three to a row.
      // The health numbers as tiles (the not-account-owner note is drawn
      // like any other item).
      if (step.key === "health" && outs.every((o) => o.kind === "line")) {
        const tiles = outs.filter((o) => o.kind === "line");
        const gap = 10;
        const tileW = (W - 2 * M - 2 * gap) / 3;
        const tileH = 50;
        tiles.forEach((o, i) => {
          if (i % 3 === 0) w.ensure(tileH + gap);
          const x = M + (i % 3) * (tileW + gap);
          const top = w.y;
          w.page.drawRectangle({ x, y: top - tileH, width: tileW, height: tileH, color: TINT });
          w.page.drawText(plain(o.label).toUpperCase(), { x: x + 10, y: top - 15, size: 7.5, font: w.bold, color: SOFT });
          let size = 18;
          const value = plain(o.text);
          while (size > 9 && w.bold.widthOfTextAtSize(value, size) > tileW - 20) size -= 1;
          w.page.drawText(value, { x: x + 10, y: top - 38, size, font: w.bold, color: NAVY });
          if (i % 3 === 2 || i === tiles.length - 1) w.y -= tileH + gap;
        });
        continue;
      }
      const drawn = new Set<string>();
      for (const o of outs) {
        if (drawn.has(o.key)) continue;
        if (o.kind === "line") {
          // Paired facts sit side by side.
          const mate = pairOf.has(o.key) ? outs.find((x) => x.key === pairOf.get(o.key) && x.kind === "line") : undefined;
          if (mate && mate.kind === "line") {
            drawn.add(mate.key);
            w.ensure(30);
            const colW = (W - 2 * M) / 2;
            const top = w.y;
            line(o, M, colW - 10);
            const left = w.y;
            w.y = top;
            line(mate, M + colW, colW - 10);
            w.y = Math.min(left, w.y);
          } else line(o, M, W - 2 * M);
          w.y -= 4;
        } else if (o.kind === "block") {
          todoTitle(o.key, o.label, o.todo);
          w.markdown(o.text);
          w.y -= 4;
        } else if (o.kind === "list") {
          todoTitle(o.key, o.label, o.todo);
          w.markdown(`${o.text}\n${o.list.map((x) => `- ${x}`).join("\n")}`);
          w.y -= 4;
        } else if (o.kind === "checklist") {
          w.ensure(30);
          w.page.drawText(plain(o.label), { x: M, y: w.y - 10.5, size: 10.5, font: w.bold, color: INK });
          w.y -= 17;
          // Two columns of options, a check beside the ones they use.
          const colW = (W - 2 * M) / 2;
          o.options.forEach((opt, i) => {
            if (i % 2 === 0) w.ensure(16);
            const x = M + (i % 2) * colW;
            const y = w.y - 10;
            if (opt.on) {
              // A filled box with a white check.
              w.page.drawRectangle({ x: x + 1, y: y - 0.5, width: 9, height: 9, color: NAVY });
              w.page.drawLine({ start: { x: x + 3, y: y + 4 }, end: { x: x + 5, y: y + 1.8 }, thickness: 1.4, color: WHITE });
              w.page.drawLine({ start: { x: x + 5, y: y + 1.8 }, end: { x: x + 8.4, y: y + 6.6 }, thickness: 1.4, color: WHITE });
            } else {
              w.page.drawRectangle({ x: x + 1, y: y - 0.5, width: 9, height: 9, borderColor: SOFT, borderWidth: 0.8 });
            }
            w.page.drawText(plain(opt.name), { x: x + 16, y, size: 10.5, font: opt.on ? w.bold : w.font, color: opt.on ? INK : SOFT });
            if (i % 2 === 1 || i === o.options.length - 1) w.y -= 16;
          });
          w.y -= 4;
        }
      }
    }
  });
}
