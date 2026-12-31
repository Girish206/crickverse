import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useShareCard } from "./shareCard";
import { AwardPreview } from "./AwardPreview";
import { BANNER_EXT, ratioSize, ratioSlug, type BannerRatio } from "./awardBanner";
import { artOf } from "./awardBadges";
import { PrintSheet } from "./PrintSheet";
import { MAX_COPIES, sheetKey, type SheetItem } from "./trophySheet";
import { drawTrophyLabel, drawTrophyPlate, type TrophyLabel } from "./trophyLabel";
import {
  circleOf,
  formatLength,
  MM_PER,
  plateOf,
  type CircleMeasure,
  type LengthUnit,
  type Paper,
  type Plate,
  type PlateSides,
} from "./trophyShape";

// A banner size; "custom", a trophy plate's own shape from its sides; or
// "circle", a round insert from its diameter or radius.
export type TrophySize = BannerRatio | "custom" | "circle";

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
const PAPER_OPTIONS: Paper[] = ["A4", "A3"];
const MEASURES: { value: CircleMeasure; label: string }[] = [
  { value: "diameter", label: "Diameter" },
  { value: "radius", label: "Radius" },
];

// The sides as typed (so "6." stays while typing), a circle's diameter or
// radius likewise, their unit, and the paper it's printed on.
type PlateInput = { unit: LengthUnit; paper: Paper; measure: CircleMeasure; round: string } & Record<Side, string>;

// Kept on this phone: the next label for the same trophies starts there.
const PLATE_KEY = "cv-trophy-plate";
const FIRST_PLATE: PlateInput = { unit: "cm", paper: "A4", measure: "diameter", round: "5", top: "6", bottom: "9", left: "5", right: "5" };

function storedPlate(): PlateInput {
  try {
    const saved = JSON.parse(localStorage.getItem(PLATE_KEY) ?? "null") as Partial<PlateInput> | null;
    if (saved && (saved.unit === "cm" || saved.unit === "in") && SIDES.every(({ key }) => typeof saved[key] === "string")) {
      // Kept before there was a choice of paper, or a circle: A4, and the
      // example circle (in inches if the sides were).
      return {
        ...(saved as PlateInput),
        paper: saved.paper === "A3" ? "A3" : "A4",
        measure: saved.measure === "radius" ? "radius" : "diameter",
        round: typeof saved.round === "string" ? saved.round : saved.unit === "in" ? "2" : "5",
      };
    }
  } catch {
    // None kept, or unreadable: start from the example.
  }
  return FIRST_PLATE;
}

const shapeOf = (input: PlateInput, round: boolean) =>
  round ? circleOf(Number(input.round), input.measure, input.unit, input.paper) : plateOf(sidesOf(input), input.unit, input.paper);

const sidesOf = (input: PlateInput): PlateSides => ({
  top: Number(input.top),
  bottom: Number(input.bottom),
  left: Number(input.left),
  right: Number(input.right),
});

// A circle's diameter, as typed or from its radius.
const diameterOf = (input: PlateInput) => Number(input.round) * (input.measure === "radius" ? 2 : 1);

// "6–9 × 5 cm": across the top to the bottom, by the sides; "5 cm circle".
function sizeText(input: PlateInput, round: boolean) {
  if (round) return `${formatLength(diameterOf(input))} ${input.unit} circle`;
  const [top, bottom, left, right] = [input.top, input.bottom, input.left, input.right].map((t) => formatLength(Number(t)));
  return `${top === bottom ? top : `${top}–${bottom}`} × ${left === right ? left : `${left}/${right}`} ${input.unit}`;
}

// The labels added to a sheet, one more copy of any already on it.
function addTo(items: SheetItem[], labels: TrophyLabel[], plate: Plate, size: string) {
  const out = [...items];
  for (const label of labels) {
    const key = sheetKey(label, plate);
    const at = out.findIndex((item) => item.key === key);
    if (at >= 0) out[at] = { ...out[at], copies: Math.min(MAX_COPIES, out[at].copies + 1) };
    else out.push({ key, label, plate, size, copies: 1 });
  }
  return out;
}

// A trophy label for the award picked above, at the shape picked there:
// with or without the winner's name and photo / logo; downloaded or shared
// like the tournament's other pictures. A plate's own shape or a circle
// comes as a PDF that prints it at its true size (or just the tournament's
// logo in it), and can go on a print sheet with others.
export function TrophyLabelPanel({
  label,
  allLabels,
  size,
  winnerKnown,
  fileStem,
  tournamentStem,
  sheet,
  onSheetChange,
}: {
  // With the winner's name filled in when it's known.
  label: TrophyLabel;
  // Every award's, likewise, for "Add all awards".
  allLabels: TrophyLabel[];
  size: TrophySize;
  winnerKnown: boolean;
  // For the files: the award's ("runmitra-12-mvp"), the tournament's.
  fileStem: string;
  tournamentStem: string;
  sheet: SheetItem[];
  onSheetChange: (items: SheetItem[]) => void;
}) {
  const [withName, setWithName] = useState(true);
  const [withPicture, setWithPicture] = useState(true);
  const winner = withName ? label.winner : null;
  const memento = (label.art ?? artOf(label.award)) === "memento";

  // Printed at a true size: a plate's shape, or a circle.
  const custom = size === "custom" || size === "circle";
  const round = size === "circle";
  // The full label, or just the tournament's logo: a circle starts with the
  // logo (a round insert), a plate with the label.
  const [logoOnly, setLogoOnly] = useState({ plate: false, circle: true });
  const justLogo = custom && logoOnly[round ? "circle" : "plate"];
  const logoLabel = useMemo(
    (): TrophyLabel => ({
      tournament: label.tournament,
      logoUrl: label.logoUrl,
      line: null,
      award: "Tournament logo",
      winner: null,
      pictureUrl: null,
      withPicture: false,
      logoOnly: true,
    }),
    [label.tournament, label.logoUrl],
  );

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
  const shape = useMemo(() => shapeOf(settled, round), [settled, round]);
  const plate = "plate" in shape ? shape.plate : null;
  // Of what's typed now, so a mistake shows straight away.
  const typedShape = useMemo(() => shapeOf(input, round), [input, round]);
  const error = "error" in typedShape ? typedShape.error : null;

  // A length as typed, in another unit or times a factor ("6." kept as is).
  const scaled = (text: string, by: number) => {
    const value = Number(text);
    return text.trim() && Number.isFinite(value) ? formatLength(value * by) : text;
  };
  function changeUnit(unit: LengthUnit) {
    if (unit === input.unit) return;
    // The same plate (and circle) in the other unit.
    const by = MM_PER[input.unit] / MM_PER[unit];
    const [top, bottom, left, right, across] = [input.top, input.bottom, input.left, input.right, input.round].map((t) => scaled(t, by));
    setInput({ ...input, unit, top, bottom, left, right, round: across });
  }
  function changeMeasure(measure: CircleMeasure) {
    if (measure === input.measure) return;
    // The same circle by its other measure.
    setInput({ ...input, measure, round: scaled(input.round, measure === "radius" ? 0.5 : 2) });
  }

  const caption = useMemo(() => {
    const { unit } = settled;
    const print = `Print on ${settled.paper} at 100% (Actual size), then cut along the grey line.`;
    if (round) {
      const d = diameterOf(settled);
      return [`Diameter ${formatLength(d)} ${unit}     Radius ${formatLength(d / 2)} ${unit}`, print];
    }
    return [SIDES.map(({ key, label: name }) => `${name} ${formatLength(Number(settled[key]))} ${unit}`).join("     "), print];
  }, [settled, round]);

  const draw = useCallback(() => {
    const content = justLogo ? logoLabel : { ...label, winner, withPicture };
    if (!custom) return drawTrophyLabel(content, size);
    return plate ? drawTrophyPlate(content, plate, caption, settled.paper) : Promise.resolve(null);
  }, [justLogo, logoLabel, label, winner, withPicture, custom, size, plate, caption, settled.paper]);
  const what = justLogo ? "Tournament logo" : label.award;
  const shapeSlug = round ? "circle" : "plate";
  const { image, failed, drawing, download, share } = useShareCard({
    shareTitle: `${label.tournament} ${what}`,
    what: "label",
    fileName: !custom
      ? `${fileStem}-trophy-${ratioSlug(size)}.${BANNER_EXT}`
      : justLogo
        ? `${tournamentStem}-logo-${shapeSlug}.pdf`
        : `${fileStem}-trophy-${shapeSlug}.pdf`,
    text: `🏆 ${what} — ${label.tournament}`,
    draw,
  });

  const ready = Boolean(image) && !drawing && (!custom || (plate !== null && !error));

  // As they'd print now: with or without the name, the photo / logo.
  const asPrinted = (l: TrophyLabel): TrophyLabel => ({ ...l, winner: withName ? l.winner : null, withPicture });
  const canAdd = plate !== null && !error;
  function addToSheet(labels: TrophyLabel[], done: string) {
    if (!plate) return;
    onSheetChange(addTo(sheet, labels.map(asPrinted), plate, sizeText(settled, round)));
    toast.success(done);
  }
  function addAll() {
    if (!plate) return;
    // Those not already on the sheet at this size.
    const onSheet = new Set(sheet.map((item) => item.key));
    const fresh = allLabels.filter((l) => !onSheet.has(sheetKey(asPrinted(l), plate)));
    if (!fresh.length) {
      toast.info("Every award is on the sheet at this size already");
      return;
    }
    addToSheet(fresh, `${fresh.length} ${fresh.length === 1 ? "label" : "labels"} added to the print sheet`);
  }
  const previewSize = custom ? (plate ?? { width: 3, height: 2 }) : ratioSize(size);

  const segmented = <T extends string>(name: string, options: { value: T; label: string }[], value: T, onPick: (v: T) => void) => (
    <div className="admin-segmented cricket-trophy-plate-unit" role="radiogroup" aria-label={name}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={value === option.value ? "active" : ""}
          onClick={() => onPick(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );

  return (
    <>
      {custom && (
        <div className="cricket-trophy-plate">
          <div className="cricket-trophy-plate-head">
            <span className="cricket-award-filter-label">{round ? "Circle's size" : "Plate's sides"}</span>
            <div className="cricket-trophy-plate-choices">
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
              <div className="admin-segmented cricket-trophy-plate-unit" role="radiogroup" aria-label="Paper">
                {PAPER_OPTIONS.map((paper) => (
                  <button
                    key={paper}
                    type="button"
                    role="radio"
                    aria-checked={input.paper === paper}
                    className={input.paper === paper ? "active" : ""}
                    onClick={() => setInput({ ...input, paper })}
                  >
                    {paper}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {round ? (
            <div className="cricket-trophy-circle">
              {segmented("Measure", MEASURES, input.measure, changeMeasure)}
              <span className="cricket-trophy-plate-input">
                <input
                  className="form-control shadow-none"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={input.unit === "cm" ? 0.1 : 0.05}
                  value={input.round}
                  aria-label={`${input.measure === "radius" ? "Radius" : "Diameter"} (${input.unit})`}
                  onChange={(e) => setInput({ ...input, round: e.target.value })}
                />
                <span aria-hidden="true">{input.unit}</span>
              </span>
            </div>
          ) : (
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
          )}
          {error ? (
            <p className="cricket-trophy-plate-error" role="alert">
              {error}
            </p>
          ) : (
            <p className="admin-hint m-0">
              {round
                ? "Measure across the insert, or from its centre to the edge for the radius."
                : "Measure each edge of the plate. Top and bottom run parallel; the sides can slant."}{" "}
              Prints at its true size on {input.paper}.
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
          alt={justLogo ? "Tournament logo" : `${label.award} trophy label`}
          hasOptions
          plate={custom}
        />
      )}

      <div className="cricket-award-print">
        {custom &&
          segmented(
            "Print",
            [
              { value: "label", label: "Label" },
              { value: "logo", label: "Logo only" },
            ],
            justLogo ? "logo" : "label",
            (v) => setLogoOnly({ ...logoOnly, [round ? "circle" : "plate"]: v === "logo" }),
          )}
        {justLogo ? (
          <span className="admin-hint">The tournament's logo, filling the {round ? "circle" : "plate"}.</span>
        ) : winnerKnown ? (
          <>
            <label className="cricket-award-banners-toggle">
              <input type="checkbox" checked={withName} onChange={(e) => setWithName(e.target.checked)} />{" "}
              {memento ? "Name" : "Winner's name"}
            </label>
            {/* A memento always has the tournament's logo. */}
            {!memento && (
              <label className="cricket-award-banners-toggle">
                <input type="checkbox" checked={withPicture} onChange={(e) => setWithPicture(e.target.checked)} /> Photo / logo
              </label>
            )}
          </>
        ) : (
          <span className="admin-hint">{memento ? "No name: for anyone it's given to." : "No winner yet: printed without a name."}</span>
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

      {custom && (
        <PrintSheet
          items={sheet}
          paper={settled.paper}
          onChange={onSheetChange}
          canAdd={canAdd}
          // The logo's the same for every award.
          canAddAll={canAdd && !justLogo}
          onAdd={() => addToSheet([justLogo ? logoLabel : label], `${what} added to the print sheet`)}
          onAddAll={addAll}
          title={label.tournament}
          fileName={`${tournamentStem}-trophy-labels.pdf`}
        />
      )}
    </>
  );
}
