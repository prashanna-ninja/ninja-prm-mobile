/**
 * Find emails, phone numbers and web links inside free text (SMS bodies,
 * transcripts, summaries, notes) so they can be rendered as tappable links.
 * Pure — no React — so it is easy to reason about and test.
 */

export type LinkKind = "email" | "phone" | "url";

export type TextPart =
  | { type: "text"; text: string }
  | { type: "link"; kind: LinkKind; text: string; href: string };

// One alternation, tried left to right at each position. Order matters:
// email before url (so "bob@site.com" isn't read as a bare domain), and url
// before phone (so digits inside a link stay part of the link).
const PATTERN = new RegExp(
  [
    // email
    String.raw`([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})`,
    // url: needs http(s):// or www. — bare "site.com" is too easy to misfire on
    String.raw`((?:https?:\/\/|www\.)[^\s<>"']+)`,
    // phone: optional +, then digits with spaces / dashes / dots / brackets
    String.raw`(\+?\(?\d[\d\s().-]{6,}\d)`,
  ].join("|"),
  "g",
);

// Trailing punctuation that ends a sentence, not the link: "call 0403 123 456."
const TRAILING = /[.,;:!?)\]}'"]+$/;

/** 8–15 digits: long enough for a local AU number, short of a bank number. */
function isPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return false;
  // "2024-2025", "10.30-11.45": a short run, a separator, another short run.
  const t = raw.trim();
  if (/^\d{1,4}[-.]\d{1,4}$/.test(t)) return false;
  // Time range "10.30-11.45" / "9.00 - 17.30".
  if (/^\d{1,2}[.:]\d{2}\s*-\s*\d{1,2}[.:]\d{2}$/.test(t)) return false;
  // Date "12.05.2026" / "12-05-2026".
  if (/^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(t)) return false;
  return true;
}

export function linkify(input: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;

  for (const m of input.matchAll(PATTERN)) {
    let text = m[0];
    const start = m.index ?? 0;

    const trail = text.match(TRAILING)?.[0] ?? "";
    // Keep a closing bracket if the link also opened one: "(0403 123 456)".
    if (trail && !(trail.startsWith(")") && text.includes("("))) {
      text = text.slice(0, -trail.length);
    }
    // Phones can swallow surrounding spaces; keep those as plain text.
    let lead = text.length - text.trimStart().length;
    text = text.trim();
    // "(0403 123 456)": the number can't end on ")", so an unmatched "(" in
    // front belongs to the sentence.
    if (text.startsWith("(") && !text.includes(")")) {
      text = text.slice(1).trimStart();
      lead = m[0].indexOf(text);
    }

    let kind: LinkKind;
    let href: string;
    if (m[1]) {
      kind = "email";
      href = `mailto:${text}`;
    } else if (m[2]) {
      kind = "url";
      href = text.startsWith("www.") ? `https://${text}` : text;
    } else {
      if (!isPhone(text)) continue;
      kind = "phone";
      href = `tel:${text.replace(/[^\d+]/g, "")}`;
    }

    const linkStart = start + lead;
    if (linkStart > last) parts.push({ type: "text", text: input.slice(last, linkStart) });
    parts.push({ type: "link", kind, text, href });
    last = linkStart + text.length;
  }

  if (last < input.length) parts.push({ type: "text", text: input.slice(last) });
  return parts;
}
