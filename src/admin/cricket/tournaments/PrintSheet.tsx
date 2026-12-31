import { useCallback, useMemo, useRef, useState } from "react";
import { AwardPreview } from "./AwardPreview";
import { useShareCard } from "./shareCard";
import { drawSheet, labelCount, MAX_COPIES, previewSize, sheetPages, type SheetCache, type SheetItem } from "./trophySheet";
import type { Paper } from "./trophyShape";

// How many of one label: − n +, or typed.
function Copies({ value, award, onChange }: { value: number; award: string; onChange: (copies: number) => void }) {
  // While typing: what's typed (so it can be emptied to type anew).
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <span className="cricket-app-stepper">
      <button type="button" aria-label={`One fewer ${award}`} disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <i className="fa-solid fa-minus" aria-hidden="true"></i>
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_COPIES}
        aria-label={`Copies of ${award}`}
        value={typing ?? String(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setTyping(e.target.value);
          const copies = Math.round(Number(e.target.value));
          if (e.target.value.trim() && copies >= 1) onChange(Math.min(MAX_COPIES, copies));
        }}
        onBlur={() => setTyping(null)}
      />
      <button type="button" aria-label={`One more ${award}`} disabled={value >= MAX_COPIES} onClick={() => onChange(value + 1)}>
        <i className="fa-solid fa-plus" aria-hidden="true"></i>
      </button>
    </span>
  );
}

// Trophy labels to print together: added from the label above, one award or
// all of them, each at the plate's size it was added at and as many times
// as wanted; as many as fit go on each page of the paper picked above, the
// rest on the next.
export function PrintSheet({
  items,
  paper,
  onChange,
  canAdd,
  canAddAll,
  onAdd,
  onAddAll,
  title,
  fileName,
}: {
  items: SheetItem[];
  paper: Paper;
  onChange: (items: SheetItem[]) => void;
  // The label above can be added (its plate's sides make a plate), and
  // every award's at its size.
  canAdd: boolean;
  canAddAll: boolean;
  onAdd: () => void;
  onAddAll: () => void;
  title: string;
  fileName: string;
}) {
  const cache = useRef<SheetCache>(new Map());
  const { pages, tooBig } = useMemo(() => {
    const packed = items.length ? sheetPages(items, paper) : { pages: [] };
    return "pages" in packed ? { pages: packed.pages, tooBig: [] } : { pages: [], tooBig: packed.tooBig };
  }, [items, paper]);
  const draw = useCallback(() => drawSheet(items, pages, paper, cache.current), [items, pages, paper]);
  const count = labelCount(items);
  const { image, failed, drawing, download, share } = useShareCard({
    shareTitle: `${title} trophy labels`,
    what: "print sheet",
    fileName,
    text: `🏆 Trophy labels — ${title}`,
    draw: pages.length ? draw : undefined,
  });

  const setCopies = (key: string, copies: number) => onChange(items.map((item) => (item.key === key ? { ...item, copies } : item)));
  const remove = (key: string) => onChange(items.filter((item) => item.key !== key));

  const ready = pages.length > 0 && Boolean(image) && !drawing;
  const pageWord = pages.length === 1 ? "page" : "pages";

  return (
    <section className="cricket-print-sheet" aria-label="Print sheet">
      <div className="cricket-print-sheet-head">
        <span className="cricket-award-filter-label">Print sheet</span>
        {items.length > 0 && (
          <span className="cricket-print-sheet-count">
            {count} {count === 1 ? "label" : "labels"}
            {pages.length > 0 && ` · ${pages.length} ${paper} ${pageWord}`}
          </span>
        )}
      </div>
      <div className="cricket-print-sheet-add">
        <button type="button" className="cricket-roster-action" onClick={onAdd} disabled={!canAdd}>
          <i className="fa-solid fa-plus" aria-hidden="true"></i> Add this label
        </button>
        <button type="button" className="cricket-roster-action" onClick={onAddAll} disabled={!canAddAll}>
          <i className="fa-solid fa-layer-group" aria-hidden="true"></i> Add all awards
        </button>
      </div>

      {items.length === 0 ? (
        <p className="admin-hint m-0">
          Printing several? Add them here: as many as fit go on each {paper} page, the rest on the next, all in one PDF.
        </p>
      ) : (
        <>
          <ul className="cricket-print-sheet-list">
            {items.map((item) => (
              <li key={item.key} className="cricket-print-sheet-item">
                <div className="cricket-print-sheet-what">
                  <strong>{item.label.award}</strong>
                  <small>{item.label.logoOnly ? item.size : `${item.label.winner ?? "No name"} · ${item.size}`}</small>
                </div>
                <Copies value={item.copies} award={item.label.award} onChange={(copies) => setCopies(item.key, copies)} />
                <button
                  type="button"
                  className="cricket-roster-more"
                  aria-label={`Take ${item.label.award} off the sheet`}
                  onClick={() => remove(item.key)}
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true"></i>
                </button>
              </li>
            ))}
          </ul>

          {tooBig.length > 0 ? (
            <p className="cricket-trophy-plate-error" role="alert">
              {tooBig.map((item) => `${item.label.award} (${item.size})`).join(", ")} {tooBig.length === 1 ? "is" : "are"} too big for{" "}
              {paper}: pick A3 above, or take {tooBig.length === 1 ? "it" : "them"} off the sheet.
            </p>
          ) : (
            <AwardPreview
              image={image}
              failed={failed}
              drawing={drawing}
              size={previewSize(pages)}
              alt={`${count} trophy labels on ${pages.length} ${paper} ${pageWord}`}
            />
          )}

          <div className="cricket-award-actions">
            <button type="button" className="cricket-sheet-submit" onClick={download} disabled={!ready}>
              <i className="fa-solid fa-file-pdf" aria-hidden="true"></i> Download sheet
            </button>
            <button type="button" className="cricket-roster-action" onClick={share} disabled={!ready}>
              <i className="fa-solid fa-share-nodes" aria-hidden="true"></i> Share
            </button>
          </div>
          <button type="button" className="cricket-print-sheet-clear" onClick={() => onChange([])}>
            Clear the sheet
          </button>
        </>
      )}
    </section>
  );
}
