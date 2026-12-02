import type { ReleaseNoteItem, ReleaseNoteKind } from "../api/types";

// "Paste a list": turns pasted notes into changes, one per line.
//   - Headings ("New", "Improvements", "Bug fixes") set the section of the
//     lines below them.
//   - "Title: description" or "Title - description" split into the two.
//   - A tag at the start, "[fixed] Title", sets that line's section.
// Bullets and numbering at the start are dropped.

const HEADINGS: Record<string, ReleaseNoteKind> = {
  new: "new",
  "new features": "new",
  features: "new",
  added: "new",
  improved: "improved",
  improvement: "improved",
  improvements: "improved",
  changed: "improved",
  fixed: "fixed",
  fix: "fixed",
  fixes: "fixed",
  "bug fix": "fixed",
  "bug fixes": "fixed",
  bugfixes: "fixed",
};

const kindOf = (word: string): ReleaseNoteKind | undefined => HEADINGS[word.trim().toLowerCase()];

export function parsePastedList(text: string, fallback: ReleaseNoteKind = "new"): ReleaseNoteItem[] {
  const items: ReleaseNoteItem[] = [];
  let section = fallback;
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) continue;

    // "## Bug fixes", "New:", "**Improvements**"
    const heading = kindOf(line.replace(/^#+\s*/, "").replace(/[*_:]+/g, ""));
    if (heading) {
      section = heading;
      continue;
    }

    line = line.replace(/^(?:[-*•–·]|\d+[.)])\s*/, "");
    let kind = section;
    const tag = line.match(/^\[([^\]]+)\]\s*/);
    if (tag && kindOf(tag[1])) {
      kind = kindOf(tag[1])!;
      line = line.slice(tag[0].length);
    }

    // The first ": " or " - " / " – " / " — " splits title from description.
    const split = line.match(/^(.+?)(?::\s+|\s+[-–—]\s+)(.+)$/);
    const title = (split ? split[1] : line).replace(/\*\*/g, "").trim();
    const description = split ? split[2].trim() : "";
    if (title) items.push({ kind, title, text: description });
  }
  return items;
}
