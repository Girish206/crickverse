import { useCallback, useEffect, useMemo, useState } from "react";
import { useShareCard } from "./shareCard";
import { AwardPreview } from "./AwardPreview";
import { BANNER_EXT, ratioSize, ratioSlug, type BannerRatio } from "./awardBanner";
import { drawTrophyLabel, drawTrophyPlate, type TrophyLabel } from "./trophyLabel";
import { formatLength, MM_PER, plateOf, type LengthUnit, type PlateSides } from "./trophyShape";

// A banner size, or "custom": a trophy plate's own shape from its sides.
export type TrophySize = BannerRatio | "custom";

type Side = keyof PlateSides;
const SIDES: { key: Side; label: string }[] = [
  { key: "top", label: "Top" },
  { key: "bottom", label: "Bottom" },
  { key: "left", label: "Left" },
  { key: "right", label: "Right" },
];
const UNITS: { value: LengthUnit; label: string }[] = [
  { value: "cm", label: "cm" },
  { value: "in", label: "inches" },
];

// The sides as typed (so "6." stays while typing), and their unit.
type PlateInput = { unit: LengthUnit } & Record<Side, string>;

// Kept on this phone: the next label for the same trophies starts there.
const PLATE_KEY = "cv-trophy-plate";
const FIRST_PLATE: PlateInput = { unit: "cm", top: "6", bottom: "9", left: "5", right: "5" };

function storedPlate(): PlateInput {
  try {
    const saved = JSON.parse(localStorage.getItem(PLATE_KEY) ?? "null") as Partial<PlateInput> | null;
    if (saved && (saved.unit === "cm" || saved.unit === "in") && SIDES.every(({ key }) => typeof saved[key] === "string")) {
      return saved as PlateInput;
    }
  } catch {
    // None kept, or unreadable: start from the example.
  }
  return FIRST_PLATE;
}

const sidesOf = (input: PlateInput): PlateSides => ({
  top: Number(input.top),
  bottom: Number(input.bottom),
  left: Number(input.left),
  right: Number(input.right),
});

// A trophy label for the award picked above, at the shape picked there:
// with or without the winner's name and photo / logo; downloaded or shared
// like the tournament's other pictures. A plate's own shape comes as a PDF
// that prints it at its true size.
export function TrophyLabelPanel({
  label,
  size,
  winnerKnown,
  fileStem,
}: {
  // With the winner's name filled in when it's known.
  label: TrophyLabel;
  size: TrophySize;
  winnerKnown: boolean;
  fileStem: string;
}) {
  const [withName, setWithName] = useState(true);
  const [withPicture, setWithPicture] = useState(true);
  const winner = withName ? label.winner : null;

  const custom = size === "custom";
  const [input, setInput] = useState(storedPlate);
  // Drawn once typing stops for a moment, not at every key.
  const [settled, setSettled] = useState(input);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(input), 350);
    return () => clearTimeout(timer);
  }, [input]);
  useEffect(() => {
    try {
      localStorage.setItem(PLATE_KEY, JSON.stringify(settled));
    } catch {
      // Not kept; it still works this time.
    }
  }, [settled]);
  const shape = useMemo(() => plateOf(sidesOf(settled), settled.unit), [settled]);
  const plate = "plate" in shape ? shape.plate : null;
  // Of what's typed now, so a mistake shows straight away.
  const typedShape = useMemo(() => plateOf(sidesOf(input), input.unit), [input]);
  const error = "error" in typedShape ? typedShape.error : null;

  function changeUnit(unit: LengthUnit) {
    if (unit === input.unit) return;
    // The same plate in the other unit.
    const convert = (text: string) => {
      const value = Number(text);
      return text.trim() && Number.isFinite(value) ? formatLength((value * MM_PER[input.unit]) / MM_PER[unit]) : text;
    };
    setInput({ unit, top: convert(input.top), bottom: convert(input.bottom), left: convert(input.left), right: convert(input.right) });
  }

  const caption = useMemo(() => {
    const { unit } = settled;
    const sides = SIDES.map(({ key, label: name }) => `${name} ${formatLength(Number(settled[key]))} ${unit}`).join("     ");
    return [sides, "Print at 100% (Actual size), then cut along the grey line."];
  }, [settled]);

  const draw = useCallback(() => {
    const content = { ...label, winner, withPicture };
    if (!custom) return drawTrophyLabel(content, size);
    return plate ? drawTrophyPlate(content, plate, caption) : Promise.resolve(null);
  }, [label, winner, withPicture, custom, size, plate, caption]);
  const { image, failed, drawing, download, share } = useShareCard({
    shareTitle: `${label.tournament} ${label.award}`,
    what: "label",
    fileName: custom ? `${fileStem}-trophy-plate.pdf` : `${fileStem}-trophy-${ratioSlug(size)}.${BANNER_EXT}`,
    text: `🏆 ${label.award} — ${label.tournament}`,
    draw,
  });

  const ready = Boolean(image) && !drawing && (!custom || (plate !== null && !error));
  const previewSize = custom ? (plate ?? { width: 3, height: 2 }) : ratioSize(size);

  return (
    <>
      {custom && (
        <div className="cricket-trophy-plate">
          <div className="cricket-trophy-plate-head">
            <span className="cricket-award-filter-label">Plate's sides</span>
            <div className="admin-segmented cricket-trophy-plate-unit" role="radiogroup" aria-label="Unit">
              {UNITS.map((unit) => (
                <button
                  key={unit.value}
                  type="button"
                  role="radio"
                  aria-checked={input.unit === unit.value}
                  className={input.unit === unit.value ? "active" : ""}
                  onClick={() => changeUnit(unit.value)}
                >
                  {unit.label}
                </button>
              ))}
            </div>
          </div>
          <div className="cricket-trophy-plate-sides">
            {SIDES.map(({ key, label: name }) => (
              <label key={key} className="cricket-trophy-plate-side">
                <span>{name}</span>
                <span className="cricket-trophy-plate-input">
                  <input
                    className="form-control shadow-none"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={input.unit === "cm" ? 0.1 : 0.05}
                    value={input[key]}
                    aria-label={`${name} (${input.unit})`}
                    onChange={(e) => setInput({ ...input, [key]: e.target.value })}
                  />
                  <span aria-hidden="true">{input.unit}</span>
                </span>
              </label>
            ))}
          </div>
          {error ? (
            <p className="cricket-trophy-plate-error" role="alert">
              {error}
            </p>
          ) : (
            <p className="admin-hint m-0">
              Measure each edge of the plate. Top and bottom run parallel; the sides can slant. Prints at its true size on A4.
            </p>
          )}
        </div>
      )}

      {/* Sides that can't make a plate say why above; there's nothing to show. */}
      {!(custom && (error || !plate)) && (
        <AwardPreview
          image={image}
          failed={failed}
          drawing={drawing}
          size={previewSize}
          alt={`${label.award} trophy label`}
          hasOptions
          plate={custom}
        />
      )}

      <div className="cricket-award-print">
        {winnerKnown ? (
          <>
            <label className="cricket-award-banners-toggle">
              <input type="checkbox" checked={withName} onChange={(e) => setWithName(e.target.checked)} /> Winner's name
            </label>
            <label className="cricket-award-banners-toggle">
              <input type="checkbox" checked={withPicture} onChange={(e) => setWithPicture(e.target.checked)} /> Photo / logo
            </label>
          </>
        ) : (
          <span className="admin-hint">No winner yet: printed without a name.</span>
        )}
      </div>

      <div className="cricket-award-actions">
        <button type="button" className="cricket-sheet-submit" onClick={download} disabled={!ready}>
          <i className={`fa-solid ${custom ? "fa-file-pdf" : "fa-download"}`} aria-hidden="true"></i> {custom ? "Download PDF" : "Download"}
        </button>
        <button type="button" className="cricket-roster-action" onClick={share} disabled={!ready}>
          <i className="fa-solid fa-share-nodes" aria-hidden="true"></i> Share
        </button>
      </div>
    </>
  );
}
