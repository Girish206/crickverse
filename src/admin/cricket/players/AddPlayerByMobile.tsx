import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { toast } from "sonner";
import {
  lookupCricketPlayer,
  useCreateCricketPlayer,
  useSearchKnownCricketPlayers,
} from "../../../api/hooks/cricket/useCricketPlayers";
import { messageFor } from "../../../api/mutationErrors";
import type { CricketPlayer } from "../../../api/types";
import InputComp from "../../dms/components/InputComp";
import { canPickContact, pickContact } from "../contactPicker";
import { formatMobile, normalizeMobile } from "../mobile";
import { roleOf } from "../playerRoles";
import { PlayerAvatar } from "./PlayerAvatar";

// What "Next" found for the entered number.
type Lookup = { kind: "found"; player: CricketPlayer } | { kind: "new"; mobile: string };

// Brings in someone who isn't listed, by mobile number (the whole player list
// is too long to show): enter a number and tap Next — a matching player is
// added straight away (or their card shows why they can't be); an unknown
// number asks for a name and creates the player. Or pick someone from the
// phone's contacts: their number is looked up the same way, and a new one
// comes with the contact's name filled in. Not a <form>, so it can sit inside one (e.g. the team form).
// `searchByName`: the field also takes a name, searched among players whose
// number you already have (as the Add players sheets do).
export function AddPlayerByMobile({
  blockedReason = () => null,
  onAdded,
  searchByName = false,
}: {
  // Why a found player can't be added here, if they can't.
  blockedReason?: (playerId: number) => string | null;
  onAdded: (player: CricketPlayer) => void;
  searchByName?: boolean;
}) {
  const createPlayer = useCreateCricketPlayer();
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [looking, setLooking] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  // A number is looked up on Next; a name is searched once typing pauses.
  const typed = mobile.trim();
  const isNumber = /^[\d\s+()-]+$/.test(typed) && /\d/.test(typed);
  const isName = searchByName && typed.length > 0 && !isNumber;
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(isName ? typed : ""), 250);
    return () => clearTimeout(timer);
  }, [typed, isName]);
  const searching = isName && query.length >= 2;
  const results = useSearchKnownCricketPlayers(searching ? query : "");

  function reset() {
    setMobile("");
    setName("");
    setLookup(null);
    setError(null);
    // Cursor back in the field, ready for the next one.
    boxRef.current?.querySelector("input")?.focus();
  }

  // "Next" on the entered number, or a number picked from contacts (whose
  // name is filled in if it turns out to be a new player).
  async function next(raw = mobile, contactName = "") {
    const number = normalizeMobile(raw);
    if (!number) return setError("Enter a valid 10-digit mobile number");
    setLooking(true);
    try {
      const found = await lookupCricketPlayer(number);
      if (!found) {
        setName(contactName);
        return setLookup({ kind: "new", mobile: number });
      }
      const player = { ...found, mobile: number };
      // Already on RunMitra and free to add: straight in, no second tap.
      // One who can't be added shows their card with why.
      if (!blockedReason(player.id)) {
        add(player);
        return;
      }
      setLookup({ kind: "found", player });
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setLooking(false);
    }
  }

  function add(player: CricketPlayer) {
    onAdded(player);
    reset();
  }

  async function fromContacts() {
    let contact;
    try {
      contact = await pickContact();
    } catch (err) {
      return toast.error(err instanceof Error && err.message ? err.message : "Couldn't open your contacts");
    }
    if (!contact) return;
    setLookup(null);
    setError(null);
    // Shown as picked; the lookup works on the cleaned-up number.
    const number = normalizeMobile(contact.number);
    setMobile(number ?? contact.number);
    if (!number) return setError(`${contact.name || "That contact"}'s number isn't a valid mobile number`);
    await next(number, contact.name);
  }

  async function create() {
    if (lookup?.kind !== "new") return;
    const trimmed = name.trim();
    if (!trimmed) return setError("Enter the player's name");
    try {
      const created = await createPlayer.mutateAsync({ name: trimmed, role: null, mobile: lookup.mobile });
      // A number that's already on RunMitra keeps its own name.
      if (created.name.trim().toLowerCase() !== trimmed.toLowerCase()) {
        toast.info(`Already on RunMitra as ${created.name} — added as them`);
      }
      add(created);
    } catch {
      // Shown as a toast.
    }
  }

  // Enter moves the step on without submitting a form around this.
  const onEnter = (action: () => void) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    action();
  };

  const contacts = canPickContact();
  const found = lookup?.kind === "found" ? lookup.player : null;
  const blocked = found && blockedReason(found.id);
  const foundRole = found && roleOf(found.role);

  return (
    <div ref={boxRef} className="cricket-add-player">
      <div className="cricket-add-player-row">
        <InputComp
          label={searchByName ? "Mobile number or name" : "Add by mobile number"}
          floating
          // A name needs letters, so no phone keypad then.
          type={searchByName ? "text" : "tel"}
          inputMode={searchByName ? "text" : "tel"}
          enterKeyHint="go"
          autoComplete="off"
          maxLength={100}
          value={mobile}
          error={lookup ? undefined : (error ?? undefined)}
          onKeyDown={onEnter(() => void (lookup || isName ? undefined : next()))}
          // Changing the number starts the lookup over.
          onChange={(e: ChangeEvent<HTMLInputElement>) => {
            setMobile(e.target.value);
            setLookup(null);
            setName("");
            setError(null);
          }}
        />
        {lookup ? (
          <button type="button" className="cricket-add-player-btn is-ghost" onClick={reset}>
            Change
          </button>
        ) : (
          !isName && (
            <button type="button" className="cricket-add-player-btn" disabled={looking} onClick={() => void next()}>
              Next <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </button>
          )
        )}
      </div>

      {isName &&
        (!searching ? (
          <p className="cricket-add-player-note">Keep typing to search…</p>
        ) : results.isError ? (
          <p className="cricket-add-player-note">{messageFor(results.error)}</p>
        ) : !results.data ? (
          <p className="cricket-add-player-note">Searching…</p>
        ) : results.data.length === 0 ? (
          <p className="cricket-add-player-note">
            <i className="fa-solid fa-circle-info" aria-hidden="true"></i> No one by that name among players you've added
            before — add them by mobile number.
          </p>
        ) : (
          <ul className="cricket-add-player-results">
            {results.data.map((player) => {
              const reason = blockedReason(player.id);
              const role = roleOf(player.role);
              return (
                <li key={player.id} className="cricket-add-player-card">
                  <PlayerAvatar name={player.name} photoUrl={player.photoUrl} className="cricket-roster-avatar" />
                  <span className="cricket-roster-who">
                    <strong>{player.name}</strong>
                    <small>
                      {player.mobile && formatMobile(player.mobile)}
                      {role && ` · ${role.label}`}
                    </small>
                    {reason && <small className="cricket-add-player-blocked">{reason}</small>}
                  </span>
                  {!reason && (
                    <button type="button" className="cricket-add-player-btn" onClick={() => add(player)}>
                      <i className="fa-solid fa-plus" aria-hidden="true"></i> Add
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        ))}

      {found && (
        <div className="cricket-add-player-card">
          <PlayerAvatar name={found.name} photoUrl={found.photoUrl} className="cricket-roster-avatar" />
          <span className="cricket-roster-who">
            <strong>{found.name}</strong>
            <small>
              {found.mobile && formatMobile(found.mobile)}
              {foundRole && ` · ${foundRole.label}`}
            </small>
            {blocked && <small className="cricket-add-player-blocked">{blocked}</small>}
            {!blocked && <small>Already on RunMitra as {found.name} — added as them</small>}
          </span>
          {!blocked && (
            <button type="button" className="cricket-add-player-btn" onClick={() => add(found)}>
              <i className="fa-solid fa-plus" aria-hidden="true"></i> Add
            </button>
          )}
        </div>
      )}

      {lookup?.kind === "new" && (
        <>
          <p className="cricket-add-player-note">
            <i className="fa-solid fa-circle-info" aria-hidden="true"></i> New number — add a name to create the player.
          </p>
          <div className="cricket-add-player-row">
            <InputComp
              label="Player Name"
              floating
              autoFocus
              maxLength={100}
              value={name}
              error={error ?? undefined}
              onKeyDown={onEnter(() => void create())}
              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                setName(e.target.value);
                setError(null);
              }}
            />
            <button
              type="button"
              className="cricket-add-player-btn"
              disabled={!name.trim() || createPlayer.isPending}
              onClick={create}
            >
              <i className="fa-solid fa-user-plus" aria-hidden="true"></i> Add
            </button>
          </div>
        </>
      )}

      {/* Hidden where the phone has no contact picker (most desktop browsers). */}
      {contacts && !lookup && (
        <div className="cricket-add-player-quick mt-2">
          <button type="button" className="cricket-add-player-alt" disabled={looking} onClick={() => void fromContacts()}>
            <i className="fa-solid fa-address-book" aria-hidden="true"></i> From contacts
          </button>
        </div>
      )}
    </div>
  );
}
