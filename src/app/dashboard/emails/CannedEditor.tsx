"use client";

import { useMemo, useRef, useState } from "react";
import { EMAIL_COLORS, emailHtml } from "@/lib/auditEmails";
import { MERGE_FIELDS } from "@/lib/cannedFill";

export type LinkGroup = { group: string; links: { url: string; label: string; depth: number }[] };

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink outline-none focus:border-accent";
const NEW = "__new";
const LINK = "__link";

// Writing a canned response: name, section (pick one or type a new one),
// subject and the email in markdown (**bold**, [linked words](address)).
// Insert drops a merge field, or a link on its own words, where the cursor
// was in the subject or the email.
export function CannedEditor({
  id,
  label = "",
  category = "",
  subject: startSubject = "",
  body: startBody = "",
  font: startFont = "site",
  fields = [],
  sections,
  links,
  action,
  onDelete,
  submitLabel,
  extra,
}: {
  id?: string;
  label?: string;
  category?: string;
  subject?: string;
  body?: string;
  font?: string;
  // This email's own fill-ins (the automatic ones).
  fields?: string[];
  sections: string[];
  links: LinkGroup[];
  action: (form: FormData) => Promise<void>;
  onDelete?: (form: FormData) => Promise<void>;
  submitLabel: string;
  extra?: React.ReactNode;
}) {
  const [name, setName] = useState(label);
  const [section, setSection] = useState(category || sections[0] || "Other");
  const [newSection, setNewSection] = useState("");
  const [subject, setSubject] = useState(startSubject);
  const [body, setBody] = useState(startBody);
  const [pick, setPick] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkText, setLinkText] = useState("");
  const [linkQuery, setLinkQuery] = useState("");
  const [preview, setPreview] = useState(false);
  const [font, setFont] = useState(startFont);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  // Where the cursor was: which box, and the selection in it.
  const cursor = useRef<{ field: "subject" | "body"; start: number; end: number }>({ field: "body", start: startBody.length, end: startBody.length });

  function remember(e: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const el = e.currentTarget;
    const field = el.name === "subject" ? "subject" : "body";
    cursor.current = { field, start: el.selectionStart ?? el.value.length, end: el.selectionEnd ?? el.value.length };
  }

  function insert(text: string, wrap?: [string, string]) {
    const { field, start, end } = cursor.current;
    const value = field === "subject" ? subject : body;
    const s = Math.min(start, value.length);
    const e = Math.min(end, value.length);
    const piece = wrap ? `${wrap[0]}${value.slice(s, e) || text}${wrap[1]}` : text;
    const next = value.slice(0, s) + piece + value.slice(e);
    if (field === "subject") setSubject(next);
    else setBody(next);
    const at = s + piece.length;
    cursor.current = { field, start: at, end: at };
    requestAnimationFrame(() => {
      const el = field === "subject" ? subjectRef.current : bodyRef.current;
      el?.focus();
      el?.setSelectionRange(at, at);
    });
  }

  // Formatting works on the email's selected words (or lines).
  function bodySelection() {
    const el = bodyRef.current;
    const start = el?.selectionStart ?? cursor.current.start;
    const end = el?.selectionEnd ?? cursor.current.end;
    return { start: Math.min(start, body.length), end: Math.min(end, body.length) };
  }

  function setBodyKeep(next: string, start: number, end: number) {
    setBody(next);
    cursor.current = { field: "body", start, end };
    requestAnimationFrame(() => {
      bodyRef.current?.focus();
      bodyRef.current?.setSelectionRange(start, end);
    });
  }

  function wrap(before: string, after: string, placeholder: string) {
    const { start, end } = bodySelection();
    const words = body.slice(start, end) || placeholder;
    const next = body.slice(0, start) + before + words + after + body.slice(end);
    setBodyKeep(next, start + before.length, start + before.length + words.length);
  }

  const PREFIX = /^(#{1,3}\s+|\s*[-*]\s+|\s*\d+[.)]\s+)/;
  function lines(kind: "h1" | "h2" | "h3" | "ul" | "ol") {
    const { start, end } = bodySelection();
    const from = body.lastIndexOf("\n", start - 1) + 1;
    const nl = body.indexOf("\n", end);
    const to = nl === -1 ? body.length : nl;
    const chosen = body.slice(from, to).split("\n");
    const mark = (i: number) => (kind === "h1" ? "# " : kind === "h2" ? "## " : kind === "h3" ? "### " : kind === "ul" ? "- " : `${i + 1}. `);
    const has = (line: string) =>
      kind === "ul" ? /^\s*[-*]\s+/.test(line) : kind === "ol" ? /^\s*\d+[.)]\s+/.test(line) : line.startsWith(mark(0)) && !line.startsWith(mark(0) + "#");
    const all = chosen.every((l) => !l.trim() || has(l));
    const changed = chosen.map((l, i) => (!l.trim() ? l : all ? l.replace(PREFIX, "") : mark(i) + l.replace(PREFIX, ""))).join("\n");
    setBodyKeep(body.slice(0, from) + changed + body.slice(to), from, from + changed.length);
  }

  function format(kind: "bold" | "italic" | "h1" | "h2" | "h3" | "ul" | "ol") {
    if (kind === "bold") wrap("**", "**", "bold words");
    else if (kind === "italic") wrap("*", "*", "italic words");
    else lines(kind);
  }

  function insertPick() {
    if (!pick || pick === LINK) return;
    insert(`{{${pick}}}`);
  }

  function insertLink() {
    const url = linkUrl.trim();
    if (!url) return;
    if (cursor.current.field === "subject") insert(url);
    else {
      const { start, end } = cursor.current;
      const selected = body.slice(start, end);
      const words = linkText.trim() || selected || url;
      const s = Math.min(start, body.length);
      const e = Math.min(end, body.length);
      const piece = `[${words}](${url})`;
      setBody(body.slice(0, s) + piece + body.slice(e));
      const at = s + piece.length;
      cursor.current = { field: "body", start: at, end: at };
      requestAnimationFrame(() => {
        bodyRef.current?.focus();
        bodyRef.current?.setSelectionRange(at, at);
      });
    }
    setLinkUrl("");
    setLinkText("");
    setLinkQuery("");
    setPick("");
  }

  const needle = linkQuery.trim().toLowerCase();
  const shownLinks = useMemo(
    () =>
      links
        .map((g) => ({ ...g, links: needle ? g.links.filter((l) => `${g.group} ${l.label} ${l.url}`.toLowerCase().includes(needle)) : g.links }))
        .filter((g) => g.links.length > 0),
    [links, needle],
  );

  async function submit(form: FormData) {
    await action(form);
    if (!id) {
      setName("");
      setSubject("");
      setBody("");
      setNewSection("");
      setPreview(false);
    }
  }

  return (
    <form action={submit} className="flex flex-col gap-2">
      {id && <input type="hidden" name="id" value={id} />}
      <input type="hidden" name="category" value={section === NEW ? newSection : section} />
      <div className="flex flex-wrap gap-2">
        <input name="label" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name" className={`${INPUT} min-w-[200px] flex-1`} />
        <select value={section} onChange={(e) => setSection(e.target.value)} aria-label="Section" className={INPUT}>
          {sections.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
          <option value={NEW}>+ New section&hellip;</option>
        </select>
        {section === NEW && (
          <input autoFocus required value={newSection} onChange={(e) => setNewSection(e.target.value)} placeholder="New section" aria-label="New section" className={INPUT} />
        )}
      </div>
      <input
        ref={subjectRef}
        name="subject"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        onSelect={remember}
        onFocus={remember}
        placeholder="Subject"

        aria-label="Subject"
        className={INPUT}
      />

      <div className="flex flex-wrap items-center gap-1">
        {(
          [
            ["B", "Bold", "font-bold", "bold"],
            ["I", "Italic", "italic", "italic"],
            ["H1", "Big heading", "font-bold", "h1"],
            ["H2", "Heading", "font-bold", "h2"],
            ["H3", "Small heading", "font-bold", "h3"],
            ["\u2022 List", "Bulleted list", "", "ul"],
            ["1. List", "Numbered list", "", "ol"],
          ] as const
        ).map(([text, title, style, kind]) => (
          <button
            key={title}
            type="button"
            title={`${title} (select the words or lines first)`}
            disabled={preview}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => format(kind)}
            className={`rounded-md border border-border px-2 py-1 text-xs text-ink-soft hover:text-ink disabled:opacity-40 ${style}`}
          >
            {text}
          </button>
        ))}
        <button
          type="button"
          title="Lighter blue (select the words first)"
          disabled={preview}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => wrap("[", "]{light}", "light blue words")}
          className="flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-ink-soft hover:text-ink disabled:opacity-40"
        >
          <span className="h-3 w-3 rounded-full" style={{ background: EMAIL_COLORS.light }} aria-hidden />
          Light blue
        </button>
        <select value={font} onChange={(e) => setFont(e.target.value)} aria-label="Font" className={`${INPUT} py-1 text-xs`}>
          <option value="site">Site font (Josefin Sans)</option>
          <option value="verdana">Verdana</option>
        </select>
        <button type="button" onClick={() => setPreview(!preview)} className="ml-auto text-xs font-semibold text-ink-soft hover:text-ink">
          {preview ? "Write" : "Preview"}
        </button>
      </div>
      {preview ? (
        <div className="rounded-lg border border-border bg-white p-3" dangerouslySetInnerHTML={{ __html: emailHtml(body, font) }} />
      ) : (
        <textarea
          ref={bodyRef}
          name="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onSelect={remember}
          onFocus={remember}
          rows={12}
          placeholder="Email (select words and use the buttons above, or type markdown)"
          aria-label="Email"
          className={`${INPUT} font-mono text-[13px]`}
        />
      )}
      {preview && <input type="hidden" name="body" value={body} />}
      <input type="hidden" name="font" value={font} />
      <div className="flex flex-wrap items-center gap-2">
        <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Merge field" className={`${INPUT} py-1 text-xs`}>
          <option value="">Merge field or link&hellip;</option>
          <option value={LINK}>Link&hellip;</option>
          {fields.length > 0 && (
            <optgroup label="This email">
              {fields.map((f) => (
                <option key={f} value={f}>
                  {f.replace(/_/g, " ")}
                </option>
              ))}
            </optgroup>
          )}
          {MERGE_FIELDS.map((g) => (
            <optgroup key={g.group} label={g.group}>
              {g.fields.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {pick && pick !== LINK && (
          <button type="button" onClick={insertPick} className="rounded-md bg-accent px-3 py-1 text-xs font-semibold text-white">
            Insert
          </button>
        )}
      </div>

      {pick === LINK && (
        <div className="rounded-lg border border-border bg-bg p-2">
          <input value={linkQuery} onChange={(e) => setLinkQuery(e.target.value)} placeholder="Search your site's pages" aria-label="Search pages" className={`${INPUT} w-full bg-surface`} />
          <ul className="mt-2 max-h-52 overflow-y-auto text-sm">
            {shownLinks.map((g) => (
              <li key={g.group} className="mt-1">
                <div className="px-2 pt-1 text-xs font-bold uppercase tracking-wide text-ink">{g.group}</div>
                <ul>
                  {g.links.map((l) => (
                    <li key={`${g.group}${l.url}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setLinkUrl(l.url);
                          if (!linkText) setLinkText(l.label);
                        }}
                        style={{ paddingLeft: `${0.5 + l.depth * 0.9}rem` }}
                        className={`w-full rounded py-1 pr-2 text-left hover:bg-surface ${l.depth > 0 ? "italic text-ink-soft" : "text-ink"} ${
                          l.url === linkUrl ? "bg-accent-soft font-semibold text-accent" : ""
                        }`}
                      >
                        {l.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
            {shownLinks.length === 0 && <li className="px-2 py-2 text-ink-faint">No pages match. Type the link below.</li>}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="Link (pick above or type one)" aria-label="Link" className={`${INPUT} min-w-[200px] flex-1 bg-surface`} />
            <input value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="Linked words" aria-label="Linked words" className={`${INPUT} min-w-[160px] flex-1 bg-surface`} />
            <button type="button" onClick={insertLink} disabled={!linkUrl.trim()} className="rounded-md bg-accent px-3 py-1 text-xs font-semibold text-white disabled:opacity-50">
              Insert
            </button>
          </div>
          <p className="mt-1 text-[11px] text-ink-faint">In the subject, just the link goes in.</p>
        </div>
      )}


      <div className="flex items-center justify-end gap-4">
        {onDelete && (
          <button type="submit" formAction={onDelete} formNoValidate className="text-xs font-semibold text-ink-soft hover:text-danger">
            Delete
          </button>
        )}
        {extra}
        <button type="submit" className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
