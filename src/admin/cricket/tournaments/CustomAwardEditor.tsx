import { useId } from "react";
import { PillSelect } from "../PillSelect";
import { AWARD_ARTS, type AwardArt } from "./awardBadges";
import { CUSTOM_PRESETS, MESSAGE_MAX, MESSAGE_PRESETS, NAME_MAX, type CustomAward, type Memento } from "./customAwards";

// Who an award goes to: typed, with the tournament's teams and players
// suggested (whose logo or photo it then shows).
function WhoField({
  label,
  placeholder,
  value,
  names,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  names: string[];
  onChange: (value: string) => void;
}) {
  const listId = useId();
  return (
    <label className="cricket-custom-award-field">
      <span>
        {label} <small>(optional)</small>
      </span>
      <input
        className="form-control shadow-none"
        value={value}
        list={listId}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={listId}>
        {names.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </label>
  );
}

// The words under the name, wrapped on the label and banner (and a new line
// where Enter starts one); with the usual memento messages to pick from, and
// what's left of the room once it's nearly full.
function MessageField({
  value,
  placeholder,
  suggest,
  onChange,
}: {
  value: string;
  placeholder: string;
  suggest: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <>
      <label className="cricket-custom-award-field">
        <span>
          Message <small>(optional)</small>
        </span>
        <textarea
          className="form-control shadow-none"
          // Taller once there's more than a line or two to see.
          rows={value.length > 60 || value.includes("\n") ? 4 : 2}
          value={value}
          maxLength={MESSAGE_MAX}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
        {value.length > MESSAGE_MAX - 50 && (
          <small className="cricket-custom-award-count">
            {value.length}/{MESSAGE_MAX}
          </small>
        )}
      </label>
      {suggest && (
        <div className="cricket-custom-award-picks" role="group" aria-label="Messages">
          {MESSAGE_PRESETS.map((message) => (
            <button
              key={message}
              type="button"
              className={value === message ? "is-active" : ""}
              aria-pressed={value === message}
              onClick={() => onChange(message)}
            >
              {message}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

// A custom award's name (typed, or one of the starting points), the picture
// it goes with, its winner and a message under them.
export function CustomAwardEditor({
  award,
  winners,
  onChange,
  onDelete,
}: {
  award: CustomAward;
  // The teams' and players' names, to suggest.
  winners: string[];
  onChange: (award: CustomAward) => void;
  onDelete: () => void;
}) {
  const set = (change: Partial<CustomAward>) => onChange({ ...award, ...change });

  return (
    <div className="cricket-custom-award">
      <div className="cricket-custom-award-head">
        <span className="cricket-award-filter-label">Custom award</span>
        <button type="button" className="cricket-custom-award-delete" onClick={onDelete}>
          <i className="fa-solid fa-trash-can" aria-hidden="true"></i> Delete
        </button>
      </div>

      <label className="cricket-custom-award-field">
        <span>Award name</span>
        <input
          className="form-control shadow-none"
          value={award.name}
          maxLength={NAME_MAX}
          placeholder="e.g. Exceptional Performer"
          onChange={(e) => set({ name: e.target.value })}
        />
      </label>
      <div className="cricket-custom-award-picks" role="group" aria-label="Quick picks">
        {CUSTOM_PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            className={award.name === preset.name ? "is-active" : ""}
            aria-pressed={award.name === preset.name}
            onClick={() => set({ name: preset.name, art: preset.art })}
          >
            {preset.name}
          </button>
        ))}
      </div>

      <div className="cricket-custom-award-field">
        <span>Picture</span>
        <PillSelect<AwardArt> label="Picture" value={award.art} options={AWARD_ARTS} onChange={(art) => set({ art })} />
      </div>

      <WhoField label="Winner" placeholder="A player or team" value={award.winner} names={winners} onChange={(winner) => set({ winner })} />
      <MessageField
        value={award.message}
        placeholder="e.g. For outstanding performance"
        suggest={award.art === "memento"}
        onChange={(message) => set({ message })}
      />
    </div>
  );
}

// The memento: always the tournament's logo and name; who it's given to, if
// it's for someone in particular, and its message.
export function MementoEditor({ memento, names, onChange }: { memento: Memento; names: string[]; onChange: (memento: Memento) => void }) {
  return (
    <div className="cricket-custom-award">
      <div className="cricket-custom-award-head">
        <span className="cricket-award-filter-label">Memento</span>
      </div>
      <p className="admin-hint m-0">The tournament's logo and name, with your message under them.</p>
      <WhoField
        label="Given to"
        placeholder="A player, team or guest"
        value={memento.recipient}
        names={names}
        onChange={(recipient) => onChange({ ...memento, recipient })}
      />
      <MessageField
        value={memento.message}
        placeholder="e.g. With best compliments"
        suggest
        onChange={(message) => onChange({ ...memento, message })}
      />
    </div>
  );
}
