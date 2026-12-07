import { toast } from "sonner";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useCricketPlayers, useSearchKnownCricketPlayers } from "../../../api/hooks/cricket/useCricketPlayers";
import { lookupCricketTeamPlayer, useAddCricketTeamPlayers } from "../../../api/hooks/cricket/useCricketTournaments";
import { messageFor } from "../../../api/mutationErrors";
import type { CricketPlayer, CricketTournament, NewTeamPlayer } from "../../../api/types";
import InputComp from "../../dms/components/InputComp";
import { BottomSheet } from "../BottomSheet";
import { canPickContact, pickContact } from "../contactPicker";
import { formatMobile, normalizeMobile } from "../mobile";
import { roleOf } from "../playerRoles";
import { PlayerAvatar } from "../players/PlayerAvatar";
import { QrScannerSheet, type ScanReply } from "../qr/QrScannerSheet";
import type { QrTarget } from "../qr/qrLinks";
import { EmptyState } from "../../components/EmptyState";

// What "Next" found for the entered number.
type Lookup = { kind: "found"; player: CricketPlayer; blocked: string | null } | { kind: "new"; mobile: string };

// One player waiting to join: a known player (found by number, or scanned
// from their QR code — no number, its signed token instead), or a new
// number with a name.
type Queued = {
  key: string;
  mobile: string | null;
  qr?: string;
  name: string;
  player: CricketPlayer | null;
};

// A tournament team's sheet: super admins, its organiser and its captain.
export function AddTeamPlayersSheet({
  tournament,
  teamIndex,
  onClose,
}: {
  tournament: CricketTournament;
  teamIndex: number;
  onClose: () => void;
}) {
  const addPlayers = useAddCricketTeamPlayers();
  const team = tournament.teams[teamIndex];
  const teamOf = useMemo(
    () => new Map(tournament.teams.flatMap((t, index) => t.playerIds.map((id) => [id, index] as const))),
    [tournament.teams],
  );

  // Why a found player can't be added here, if they can't.
  function blockedReason(player: CricketPlayer) {
    const onTeam = teamOf.get(player.id);
    if (onTeam === teamIndex) return `Already in ${team.name}`;
    if (onTeam !== undefined) return `On ${tournament.teams[onTeam].name} — use Move on that team to bring them here`;
    return null;
  }

  return (
    <AddPlayersByMobileSheet
      title={`Add players to ${team.name}`}
      lookup={(mobile) => lookupCricketTeamPlayer(tournament.id, teamIndex, mobile)}
      blockedReason={blockedReason}
      saving={addPlayers.isPending}
      onSave={(players) => addPlayers.mutateAsync({ id: tournament.id, index: teamIndex, players })}
      onClose={onClose}
    />
  );
}

// Add players to a team by mobile number, several in one go: enter a number
// and tap Next — a matching player goes straight into the list (or their
// card shows why they can't); an unknown number asks for a name. Or search
// by name among the players whose number you already have (added before, or
// in teams and tournaments you run) — they're added by that number. Or scan
// players' QR codes (Account → My QR code), one after another. Nothing is saved until "Done", which creates the new
// players and adds everyone (through onSave).
export function AddPlayersByMobileSheet({
  title,
  note,
  lookup: lookupPlayer,
  blockedReason,
  saving,
  onSave,
  onClose,
}: {
  title: string;
  // A line above the form, e.g. what the players are added to.
  note?: string;
  lookup: (mobile: string) => Promise<CricketPlayer | null>;
  blockedReason: (player: CricketPlayer) => string | null;
  saving: boolean;
  onSave: (players: NewTeamPlayer[]) => Promise<unknown>;
  onClose: () => void;
}) {
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [looking, setLooking] = useState(false);
  const [queued, setQueued] = useState<Queued[]>([]);
  const [scanning, setScanning] = useState(false);
  const [query, setQuery] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const { data: players } = useCricketPlayers();
  // One field takes a mobile number (looked up on Next) or a name (searched
  // among players whose number you have, once typing pauses).
  const typed = mobile.trim();
  const isNumber = /^[\d\s+()-]+$/.test(typed) && /\d/.test(typed);
  const isName = typed.length > 0 && !isNumber;
  useEffect(() => {
    const timer = setTimeout(() => setQuery(isName ? typed : ""), 250);
    return () => clearTimeout(timer);
  }, [typed, isName]);
  const searching = isName && query.length >= 2;
  const results = useSearchKnownCricketPlayers(searching ? query : "");

  function addFound(player: CricketPlayer) {
    if (!player.mobile || blockedReason(player)) return;
    if (queued.some((entry) => entry.player?.id === player.id || entry.mobile === player.mobile)) return;
    setQueued((current) => [
      ...current,
      {
        key: player.mobile!,
        mobile: player.mobile!,
        name: player.name,
        player,
      },
    ]);
    reset();
  }

  // Clears the field and puts the cursor back in it, ready for the next one.
  function reset() {
    setMobile("");
    setName("");
    setLookup(null);
    setError(null);
    formRef.current?.querySelector("input")?.focus();
  }

  function queue(entry: Queued) {
    setQueued((current) => [...current, entry]);
    reset();
  }

  // "Next" on the entered number, or a number picked from contacts (whose
  // name is filled in if it turns out to be a new player).
  async function lookUp(raw: string, contactName = "") {
    const number = normalizeMobile(raw);
    if (!number) return setError("Enter a valid 10-digit mobile number");
    if (queued.some((entry) => entry.mobile === number)) return setError("Already in the list below");
    setLooking(true);
    try {
      const found = await lookupPlayer(number);
      if (!found) {
        setName(contactName);
        return setLookup({ kind: "new", mobile: number });
      }
      if (queued.some((entry) => entry.player?.id === found.id)) return setError("Already in the list below");
      const blocked = blockedReason(found);
      // Already on RunMitra and free to add: into the list, no second tap.
      // One who can't be added shows their card with why.
      if (!blocked) {
        queue({
          key: number,
          mobile: number,
          name: found.name,
          player: { ...found, mobile: number },
        });
        return;
      }
      setLookup({
        kind: "found",
        player: { ...found, mobile: number },
        blocked,
      });
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setLooking(false);
    }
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
    await lookUp(number, contact.name);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!lookup) return isNumber ? lookUp(mobile) : undefined;
    if (lookup.kind === "found") {
      if (queued.some((entry) => entry.player?.id === lookup.player.id)) return setError("Already in the list below");
      const number = lookup.player.mobile!;
      if (!lookup.blocked)
        queue({
          key: number,
          mobile: number,
          name: lookup.player.name,
          player: lookup.player,
        });
      return;
    }
    const trimmed = name.trim();
    if (!trimmed) return setError("Enter the player's name");
    queue({
      key: lookup.mobile,
      mobile: lookup.mobile,
      name: trimmed,
      player: null,
    });
  }

  function onScan(target: QrTarget): ScanReply {
    if (target.kind !== "player") return;
    const player = players?.find((p) => p.id === target.playerId);
    if (!player) return { tone: "error", text: "No player has this QR code" };
    // A code from before tokens, or a link typed in, carries none.
    if (!target.token)
      return {
        tone: "error",
        text: `Ask ${player.name} to open My QR code again and scan that`,
      };
    const qr = target.token;
    if (queued.some((entry) => entry.player?.id === player.id))
      return { tone: "info", text: `${player.name} is already in the list` };
    const blocked = blockedReason(player);
    if (blocked) return { tone: "error", text: `${player.name}: ${blocked}` };
    setQueued((current) => [...current, { key: `id:${player.id}`, mobile: null, qr, name: player.name, player }]);
    return {
      tone: "success",
      text: `${player.name} added to the list — scan the next one, or close`,
    };
  }

  async function done() {
    if (queued.length === 0) return onClose();
    try {
      await onSave(
        queued.map((entry): NewTeamPlayer => {
          if (entry.mobile === null) return { playerQr: entry.qr! };
          return entry.player ? { mobile: entry.mobile } : { mobile: entry.mobile, name: entry.name };
        }),
      );
      onClose();
    } catch {
      // Shown as a toast.
    }
  }

  const contacts = canPickContact();
  const found = lookup?.kind === "found" ? lookup : null;
  const foundRole = found && roleOf(found.player.role);

  return (
    <BottomSheet
      title={title}
      icon="fa-solid fa-user-plus"
      onClose={onClose}
      fullScreen
      footer={
        <button type="button" className="cricket-sheet-submit" disabled={saving} onClick={done}>
          <i className="fa-solid fa-check" aria-hidden="true"></i>{" "}
          {queued.length ? `Done — add ${queued.length} player${queued.length === 1 ? "" : "s"}` : "Done"}
        </button>
      }
    >
      {note && <p className="admin-hint">{note}</p>}
      <form ref={formRef} onSubmit={onSubmit} className="cricket-add-player">
        <div className="cricket-add-player-row">
          <InputComp
            label="Mobile number or name"
            floating
            autoComplete="off"
            autoFocus
            // Fixed: switching it mid-typing (number → name) restarts the
            // Android keyboard, which drops the letter it was composing.
            enterKeyHint="go"
            maxLength={100}
            value={mobile}
            error={lookup ? undefined : (error ?? undefined)}
            // Changing it starts the lookup over.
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
              <button type="submit" className="cricket-add-player-btn" disabled={!typed || looking}>
                {looking ? "Checking…" : "Next"} <i className="fa-solid fa-arrow-right" aria-hidden="true"></i>
              </button>
            )
          )}
        </div>
        {!typed && !lookup && (
          <p className="cricket-add-player-note">
            <i className="fa-solid fa-circle-info" aria-hidden="true"></i> A mobile number, or the name of someone
            you've played with
          </p>
        )}

        {found && (
          <div className="cricket-add-player-card">
            <PlayerAvatar name={found.player.name} photoUrl={found.player.photoUrl} className="cricket-roster-avatar" />
            <span className="cricket-roster-who">
              <strong>{found.player.name}</strong>
              <small>
                {found.player.mobile && formatMobile(found.player.mobile)}
                {foundRole && ` · ${foundRole.label}`}
              </small>
              {found.blocked && <small className="cricket-add-player-blocked">{found.blocked}</small>}
              {!found.blocked && <small>Already on RunMitra as {found.player.name} — added as them</small>}
            </span>
            {!found.blocked && (
              <button type="submit" className="cricket-add-player-btn">
                <i className="fa-solid fa-plus" aria-hidden="true"></i> Add
              </button>
            )}
          </div>
        )}

        {lookup?.kind === "new" && (
          <>
            <p className="cricket-add-player-note">
              <i className="fa-solid fa-circle-info" aria-hidden="true"></i> New number — add a name to create the
              player.
            </p>
            <div className="cricket-add-player-row">
              <InputComp
                label="Player Name"
                floating
                required
                autoFocus
                maxLength={100}
                value={name}
                error={error ?? undefined}
                onChange={(e: ChangeEvent<HTMLInputElement>) => {
                  setName(e.target.value);
                  setError(null);
                }}
              />
              <button type="submit" className="cricket-add-player-btn" disabled={!name.trim()}>
                <i className="fa-solid fa-user-plus" aria-hidden="true"></i> Add
              </button>
            </div>
          </>
        )}

        {isName &&
          (!searching ? (
            <p className="cricket-add-player-note">Keep typing to search…</p>
          ) : results.isError ? (
            <p className="cricket-add-player-note">{messageFor(results.error)}</p>
          ) : !results.data ? (
            <p className="cricket-add-player-note">Searching…</p>
          ) : results.data.length === 0 ? (
            <p className="cricket-add-player-note">
              <i className="fa-solid fa-circle-info" aria-hidden="true"></i> No one by that name among players you've
              added before — add them by mobile number.
            </p>
          ) : (
            <ul className="cricket-add-player-results">
              {results.data.map((player) => {
                const blocked = blockedReason(player);
                const inList = queued.some((entry) => entry.player?.id === player.id || entry.mobile === player.mobile);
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
                      {blocked && <small className="cricket-add-player-blocked">{blocked}</small>}
                    </span>
                    {inList ? (
                      <span className="cricket-add-player-added">
                        <i className="fa-solid fa-check" aria-hidden="true"></i> Added
                      </span>
                    ) : (
                      !blocked && (
                        <button type="button" className="cricket-add-player-btn" onClick={() => addFound(player)}>
                          <i className="fa-solid fa-plus" aria-hidden="true"></i> Add
                        </button>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          ))}
      </form>

      <div className="cricket-add-player-or" aria-hidden="true">
        <span>or</span>
      </div>
      <div className="cricket-add-player-quick">
        <button type="button" className="cricket-add-player-alt" onClick={() => setScanning(true)}>
          <i className="fa-solid fa-qrcode" aria-hidden="true"></i> Scan QR code
        </button>
        {contacts && (
          <button type="button" className="cricket-add-player-alt" disabled={looking} onClick={fromContacts}>
            <i className="fa-solid fa-address-book" aria-hidden="true"></i> From contacts
          </button>
        )}
      </div>

      <h3 className="cricket-add-player-title">To add ({queued.length})</h3>
      {queued.length === 0 ? (
        <EmptyState icon="fa-user-plus" tone="neutral" title="No one added yet" compact>
          Players you add show up here.
        </EmptyState>
      ) : (
        <ul className="cricket-roster cricket-add-player-queue">
          {queued.map((entry) => {
            const role = roleOf(entry.player?.role ?? null);
            return (
              <li key={entry.key}>
                <PlayerAvatar name={entry.name} photoUrl={entry.player?.photoUrl} className="cricket-roster-avatar" />
                <span className="cricket-roster-who">
                  <strong>
                    {entry.name}
                    {!entry.player && <span className="cricket-role-tag">New</span>}
                  </strong>
                  <small>
                    {entry.mobile ? formatMobile(entry.mobile) : "From their QR code"}
                    {role && ` · ${role.label}`}
                  </small>
                </span>
                <button
                  type="button"
                  className="cricket-sheet-close"
                  aria-label={`Remove ${entry.name}`}
                  onClick={() => setQueued((current) => current.filter((e) => e.key !== entry.key))}
                >
                  <i className="fa-solid fa-xmark" aria-hidden="true"></i>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {scanning && (
        <QrScannerSheet
          title="Scan Players"
          hint="Point the camera at a player's QR code (their Account → My QR code)"
          accept={["player"]}
          onScan={onScan}
          onClose={() => setScanning(false)}
        />
      )}
    </BottomSheet>
  );
}
