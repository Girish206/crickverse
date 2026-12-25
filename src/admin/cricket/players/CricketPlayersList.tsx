import { useState } from "react";
import { toast } from "sonner";
import {
  useCricketPlayers,
  useDeleteCricketPlayer,
  useDeactivatePlayerLogin,
  useDeactivatedAccounts,
  useDeleteDeactivatedAccount,
  useReactivateAccount,
} from "../../../api/hooks/cricket/useCricketPlayers";
import type { CricketPlayer, DeactivatedAccount } from "../../../api/types";
import { ListCard } from "../../components/ListCard";
import { Button } from "../../components/Button";
import { confirmAction, confirmDelete } from "../../components/confirmDelete";
import { BottomSheet } from "../BottomSheet";
import { CricketPlayerForm, CricketPlayerLoginForm, CricketPlayersBulkForm, confirmDeactivate } from "./CricketPlayerForm";
import { formatMobile } from "../mobile";
import { roleOf } from "../playerRoles";
import { MergePlayerSheet } from "./MergePlayerSheet";
import { PlayerAvatar } from "./PlayerAvatar";
import { PlayerLink, useOpenPlayerProfile } from "./PlayerProfileSheet";
import { useCricketTournaments } from "../../../api/hooks/cricket/useCricketTournaments";
import { useCricketMatches } from "../../../api/hooks/cricket/useCricketMatches";
import { CricketKpis } from "../CricketKpis";
import { HomeSection } from "../HomeSection";
import "../../dms/css/adminDisplays.css";
import "../../admin.css";
import "../cricket.css";
import { Loader } from "../../components/Loader";
import { EmptyState } from "../../components/EmptyState";

type ModalState =
  | { mode: "new" }
  | { mode: "bulk" }
  | { mode: "edit"; id: number }
  | { mode: "login"; id: number }
  | { mode: "merge"; id: number }
  | { mode: "actions"; id: number }
  | null;

// The roster's filters. "Deactivated" lists sign-ins instead of players:
// ones that can't be used, to reactivate, or to delete so the number can sign
// up again (some have no player any more).
type Filter = "all" | "signs-in" | "not-joined" | "picked" | "not-picked" | "no-mobile" | "deactivated";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "signs-in", label: "Signs in" },
  { value: "not-joined", label: "Not signed up" },
  { value: "picked", label: "In a tournament" },
  { value: "not-picked", label: "Not in a tournament" },
  { value: "no-mobile", label: "No mobile" },
  { value: "deactivated", label: "Deactivated" },
];

export function CricketPlayersList() {
  const { data: players, isLoading } = useCricketPlayers();
  const deletePlayer = useDeleteCricketPlayer();
  const { data: offAccounts } = useDeactivatedAccounts();
  const deactivate = useDeactivatePlayerLogin();
  const reactivate = useReactivateAccount();
  const deleteAccount = useDeleteDeactivatedAccount();
  const [modal, setModal] = useState<ModalState>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // The profile sheet a player's name opens; the menu's View profile too.
  const openProfile = useOpenPlayerProfile();
  const { data: tournaments } = useCricketTournaments();
  const inSquads = new Set((tournaments ?? []).flatMap((t) => t.playerIds));
  // Anyone named in a match's teams has a record to keep, so they can't be
  // deleted (the server refuses too): they get Deactivate instead, and
  // everyone else Delete. Neither shows until the matches load.
  const { data: matches } = useCricketMatches();
  const played = new Set((matches ?? []).flatMap((m) => m.teams.flatMap((t) => t.playerIds)));
  const pickedCount = (players ?? []).filter((player) => inSquads.has(player.id)).length;

  // Each deactivated sign-in by the player on its number.
  const offByPlayer = new Map(
    (offAccounts ?? []).flatMap((account) => (account.player ? [[account.player.id, account] as const] : [])),
  );

  const term = search.trim().toLowerCase();
  const digits = term.replace(/\D/g, "");
  const found = (name: string | null | undefined, mobile?: string | null, email?: string | null) =>
    !term ||
    Boolean(name?.toLowerCase().includes(term)) ||
    (digits.length > 2 && Boolean(mobile?.includes(digits))) ||
    Boolean(email?.toLowerCase().includes(term));
  const inFilter = (player: CricketPlayer, f: Filter) => {
    switch (f) {
      case "signs-in":
        return Boolean(player.hasLogin);
      case "not-joined":
        return !player.hasLogin && !player.deactivated && !offByPlayer.has(player.id);
      case "picked":
        return inSquads.has(player.id);
      case "not-picked":
        return !inSquads.has(player.id);
      case "no-mobile":
        return !player.mobile;
      case "deactivated":
        return false;
      default:
        return true;
    }
  };
  const countOf = (f: Filter) =>
    f === "deactivated" ? (offAccounts?.length ?? 0) : (players ?? []).filter((player) => inFilter(player, f)).length;
  const visible = (players ?? []).filter((player) => inFilter(player, filter) && found(player.name, player.mobile));
  const visibleAccounts = (offAccounts ?? []).filter((account) =>
    found(account.name, account.mobile, account.email) || found(account.player?.name),
  );
  const missingMobile = (players ?? []).filter((player) => !player.mobile).length;
  const modalPlayer = modal && "id" in modal ? players?.find((p) => p.id === modal.id) : undefined;

  async function handleDelete(player: CricketPlayer) {
    const hasSignIn = player.hasLogin || offByPlayer.has(player.id);
    const text = hasSignIn
      ? `"${player.name}" will be deleted, and so will their sign-in, so ${player.mobile ? formatMobile(player.mobile) : "their number"} can sign up again. This can't be undone.`
      : undefined;
    if (await confirmDelete("player", player.name, text)) {
      deletePlayer.mutate(player.id);
    }
  }

  async function handleDeactivate(player: CricketPlayer) {
    if (await confirmDeactivate(player.name, Boolean(player.hasLogin))) {
      deactivate.mutate(player.id, { onSuccess: () => toast.success(`${player.name} is deactivated`) });
    }
  }

  async function handleReactivate(account: DeactivatedAccount) {
    const who = account.player?.name ?? account.name ?? "They";
    const after = account.signedUp
      ? `${who} can sign in again with the password they had.`
      : `${who} hadn't signed up, so they're back to not signed up: send them their invite code to join.`;
    if (await confirmAction("Reactivate this sign-in?", after, "Reactivate", "fa-solid fa-user-check")) {
      reactivate.mutate(account.id, {
        onSuccess: () => toast.success(account.signedUp ? `${who} can sign in again` : `${who} can sign up again`),
      });
    }
  }

  async function handleDeleteAccount(account: DeactivatedAccount) {
    const who = account.name ?? (account.mobile ? formatMobile(account.mobile) : account.email) ?? "This account";
    const frees = [account.mobile && formatMobile(account.mobile), account.email].filter(Boolean).join(" and ");
    const text = `${who}'s sign-in will be deleted${frees ? `, so ${frees} can sign up again` : ""}.${
      account.player ? ` The player ${account.player.name} stays.` : ""
    } This can't be undone.`;
    if (await confirmDelete("sign-in", who, text)) {
      deleteAccount.mutate(account.id, { onSuccess: () => toast.success("Sign-in deleted") });
    }
  }

  return (
    <ListCard
      title="Players"
      icon="fa-solid fa-users"
      subtitle="Everyone on the roster, and who can sign in"
      plain
      action={
        <div className="d-flex gap-2 flex-wrap">
          <Button variant="outline" onClick={() => setModal({ mode: "bulk" })}>
            <i className="fa-solid fa-list" aria-hidden="true"></i> Add List
          </Button>
          <Button variant="primary" onClick={() => setModal({ mode: "new" })}>
            + New
          </Button>
        </div>
      }
    >
      {isLoading ? (
        <Loader />
      ) : !players?.length ? (
        <EmptyState icon="fa-users" title="No players yet">
          Add them one by one or paste a whole list.
        </EmptyState>
      ) : (
        <>
          <CricketKpis
            variant="hero"
            art="players"
            items={[
              { label: "Players", value: players.length, icon: "fa-users", tone: "total" },
              { label: "In a tournament", value: pickedCount, icon: "fa-trophy", tone: "active" },
              { label: "Not in a tournament", value: players.length - pickedCount, icon: "fa-user-clock", tone: "login" },
              {
                label: "Can sign in",
                value: players.filter((player) => player.hasLogin).length,
                icon: "fa-key",
                tone: "guest",
              },
            ]}
          />
          {missingMobile > 0 && (
            <div className="admin-banner admin-banner-error mb-3">
              {missingMobile} player{missingMobile === 1 ? " has" : "s have"} no mobile number yet — edit them to add one.
            </div>
          )}
          <HomeSection title="Roster" icon="fa-solid fa-users" tone="following">
            <div className="cricket-toolbar">
              <input
                type="search"
                className="form-control shadow-none"
                placeholder="Search by name or mobile"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <span className="admin-filter-count">
                {filter === "deactivated"
                  ? `${visibleAccounts.length} sign-in${visibleAccounts.length === 1 ? "" : "s"}`
                  : visible.length === players.length
                    ? `${players.length} players`
                    : `${visible.length} of ${players.length} players`}
              </span>
            </div>
            <div className="cricket-status-chips cricket-roster-filters" role="tablist" aria-label="Show players">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.value}
                  className={`cricket-status-chip is-${f.value}${filter === f.value ? " active" : ""}`}
                  onClick={() => setFilter(f.value)}
                >
                  {f.value !== "all" && <span className="cricket-status-chip-dot" aria-hidden="true" />}
                  {f.label}
                  <span className="cricket-status-chip-count">{countOf(f.value)}</span>
                </button>
              ))}
            </div>
            {filter === "deactivated" ? (
              <DeactivatedList
                accounts={visibleAccounts}
                searching={Boolean(term)}
                onReactivate={handleReactivate}
                onDelete={handleDeleteAccount}
              />
            ) : !visible.length ? (
              <EmptyState icon="fa-users" title={term ? "No players match" : "No players here"}>
                {term ? "Try another name or number." : "Pick another filter to see the rest."}
              </EmptyState>
            ) : (
              <div className="cricket-player-grid">
                {visible.map((player) => {
                  const role = roleOf(player.role);
                  const offAccount = offByPlayer.get(player.id);
                  return (
                    <div className="cricket-player-row" key={player.id}>
                      <PlayerAvatar name={player.name} photoUrl={player.photoUrl} className="cricket-player-avatar" />
                      <div className="cricket-player-info">
                        <strong>
                          <PlayerLink playerId={player.id}>{player.name}</PlayerLink>
                          {player.hasLogin && (
                            <i className="fa-solid fa-key cricket-login-icon" title="Can sign in" aria-label="Can sign in"></i>
                          )}
                        </strong>
                        <small>
                          {player.mobile ? (
                            formatMobile(player.mobile)
                          ) : (
                            <span className="text-danger">No mobile</span>
                          )}
                          {role && (
                            <>
                              {" · "}
                              {role.label}
                            </>
                          )}
                        </small>
                        {/* A line of its own: on a phone the name and number lines are cut short. */}
                        {(offAccount || player.deactivated) && (
                          <span
                            className={`cricket-off-tag is-lead${!offAccount || offAccount.deactivated ? " is-off" : ""}`}
                          >
                            {!offAccount || offAccount.deactivated ? "Deactivated" : "App login off"}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="cricket-roster-more"
                        onClick={() => setModal({ mode: "actions", id: player.id })}
                        aria-label={`More for ${player.name}`}
                      >
                        <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </HomeSection>
        </>
      )}

      {modal?.mode === "actions" && modalPlayer && (
        <PlayerActionsSheet
          player={modalPlayer}
          offAccount={offByPlayer.get(modalPlayer.id)}
          matchesLoaded={Boolean(matches)}
          hasPlayed={played.has(modalPlayer.id)}
          onOpen={(mode) => setModal({ mode, id: modalPlayer.id })}
          onViewProfile={
            openProfile
              ? () => {
                  setModal(null);
                  openProfile(modalPlayer.id);
                }
              : undefined
          }
          onDeactivate={() => {
            setModal(null);
            handleDeactivate(modalPlayer);
          }}
          onReactivate={(account) => {
            setModal(null);
            handleReactivate(account);
          }}
          onDelete={() => {
            setModal(null);
            handleDelete(modalPlayer);
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal?.mode === "merge" && modalPlayer && <MergePlayerSheet player={modalPlayer} onClose={() => setModal(null)} />}

      {modal?.mode === "login" && modalPlayer && (
        <BottomSheet title={modalPlayer.hasLogin ? "Change Password" : "Set Up Sign-in"} onClose={() => setModal(null)}>
          <CricketPlayerLoginForm player={modalPlayer} onDone={() => setModal(null)} />
        </BottomSheet>
      )}

      {modal && modal.mode !== "login" && modal.mode !== "merge" && modal.mode !== "actions" && (
        <BottomSheet
          title={modal.mode === "edit" ? "Edit Player" : modal.mode === "bulk" ? "Add Players List" : "New Player"}
          onClose={() => setModal(null)}
          wide={modal.mode === "bulk"}
        >
          {modal.mode === "bulk" ? (
            <CricketPlayersBulkForm
              onSaved={({ added, skipped, skippedNames }) => {
                setModal(null);
                toast.success(`Added ${added} player${added === 1 ? "" : "s"}${skipped ? `, skipped ${skipped} already listed (${skippedNames.slice(0, 3).join(", ")}${skipped > 3 ? "…" : ""})` : ""}.`);
              }}
            />
          ) : (
            <CricketPlayerForm id={modal.mode === "edit" ? modal.id : undefined} onSaved={() => setModal(null)} />
          )}
        </BottomSheet>
      )}
    </ListCard>
  );
}

const joinedOn = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

// Players → Deactivated: sign-ins that can't be used. Each holds on to its
// number (signing in says the account has been deactivated, and it can't
// sign up afresh) until it's reactivated or deleted here. One whose player
// was deleted can only be deleted.
function DeactivatedList({
  accounts,
  searching,
  onReactivate,
  onDelete,
}: {
  accounts: DeactivatedAccount[];
  searching: boolean;
  onReactivate: (account: DeactivatedAccount) => void;
  onDelete: (account: DeactivatedAccount) => void;
}) {
  const [menuFor, setMenuFor] = useState<DeactivatedAccount | null>(null);
  if (!accounts.length) {
    return (
      <EmptyState icon="fa-user-slash" title={searching ? "No sign-ins match" : "No deactivated sign-ins"}>
        {searching ? "Try another name or number." : "Deactivate a player's sign-in from their row to see it here."}
      </EmptyState>
    );
  }
  return (
    <>
      <p className="admin-hint mb-2">
        These sign-ins can't be used, but each still holds its number. Reactivate one to let them back in, or delete
        it so the number can sign up again; a player with the same number stays.
      </p>
      <div className="cricket-player-grid">
        {accounts.map((account) => (
          <div className="cricket-player-row" key={account.id}>
            <PlayerAvatar name={account.name ?? "?"} className="cricket-player-avatar" viewable={false} />
            <div className="cricket-player-info">
              <strong>{account.name ?? "No name"}</strong>
              <small>
                {[account.mobile && formatMobile(account.mobile), account.email].filter(Boolean).join(" · ") || "No number"}
              </small>
              <small>
                {account.player ? (
                  <>
                    Player: <PlayerLink playerId={account.player.id}>{account.player.name}</PlayerLink>
                  </>
                ) : (
                  "No player"
                )}
                {!account.signedUp && " · never signed up"}
                {" · since "}
                {joinedOn.format(new Date(account.createdAt))}
              </small>
              <span className={`cricket-off-tag is-lead${account.deactivated ? " is-off" : ""}`}>
                {account.deactivated ? "Deactivated" : "App login off"}
              </span>
            </div>
            <button
              type="button"
              className="cricket-roster-more"
              onClick={() => setMenuFor(account)}
              aria-label={`More for ${account.name ?? "this sign-in"}`}
            >
              <i className="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
            </button>
          </div>
        ))}
      </div>
      {menuFor && (
        <BottomSheet title={menuFor.name ?? "Sign-in"} icon="fa-solid fa-user-slash" onClose={() => setMenuFor(null)}>
          <div className="cricket-settings-list">
            {menuFor.player && (
              <MenuItem
                icon="fa-user-check"
                tone="is-success"
                label="Reactivate"
                hint={menuFor.signedUp ? "They sign in again with the password they had" : "Back to not signed up"}
                onClick={() => {
                  setMenuFor(null);
                  onReactivate(menuFor);
                }}
              />
            )}
            <MenuItem
              icon="fa-trash"
              tone="is-danger"
              label="Delete sign-in"
              hint={menuFor.player ? "For good; the player stays" : "For good, freeing the number to sign up"}
              onClick={() => {
                setMenuFor(null);
                onDelete(menuFor);
              }}
            />
          </div>
        </BottomSheet>
      )}
    </>
  );
}

// A row in an actions sheet; `opens` another sheet (a chevron).
function MenuItem({
  icon,
  label,
  hint,
  tone = "",
  opens = false,
  onClick,
}: {
  icon: string;
  label: string;
  hint: string;
  tone?: string;
  opens?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`cricket-settings-item ${tone}`} onClick={onClick}>
      <i className={`fa-solid ${icon}`} aria-hidden="true"></i>
      <span>
        {label}
        <small>{hint}</small>
      </span>
      {opens && <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>}
    </button>
  );
}

// A player's ⋮ menu on the roster: everything that can be done to them, in
// one sheet rather than a row of icons, each in one place. View profile is
// the sheet their name opens. The sign-in item is the one their state needs
// (set it up, or change the password), and none while they're deactivated:
// Reactivate brings them back. Delete only for someone who hasn't played
// (their record is kept otherwise); they get Deactivate instead.
function PlayerActionsSheet({
  player,
  offAccount,
  matchesLoaded,
  hasPlayed,
  onOpen,
  onViewProfile,
  onDeactivate,
  onReactivate,
  onDelete,
  onClose,
}: {
  player: CricketPlayer;
  offAccount: DeactivatedAccount | undefined;
  matchesLoaded: boolean;
  hasPlayed: boolean;
  onOpen: (mode: "edit" | "login" | "merge") => void;
  onViewProfile: (() => void) | undefined;
  onDeactivate: () => void;
  onReactivate: (account: DeactivatedAccount) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const deactivated = Boolean(offAccount) || Boolean(player.deactivated);
  const canDeactivate = matchesLoaded && hasPlayed && Boolean(player.mobile) && !player.organiser && !deactivated;
  return (
    <BottomSheet title={player.name} icon="fa-solid fa-user" onClose={onClose}>
      <div className="cricket-settings-list">
        {onViewProfile && (
          <MenuItem icon="fa-eye" label="View profile" hint="Stats, matches and teams" opens onClick={onViewProfile} />
        )}
        <MenuItem icon="fa-pen" label="Edit" hint="Name, number, role and styles" opens onClick={() => onOpen("edit")} />
        {player.mobile && !deactivated && (
          <MenuItem
            icon="fa-key"
            label={player.hasLogin ? "Change password" : "Set up sign-in"}
            hint={player.hasLogin ? "Set a new one, or reset a forgotten one" : "Give a password, or send their invite code"}
            opens
            onClick={() => onOpen("login")}
          />
        )}
        <MenuItem
          icon="fa-code-merge"
          label="Merge into another player"
          hint="The same person added twice"
          opens
          onClick={() => onOpen("merge")}
        />
        {offAccount && (
          <MenuItem
            icon="fa-user-check"
            tone="is-success"
            label="Reactivate"
            hint={offAccount.signedUp ? "They sign in again with the password they had" : "Back to not signed up"}
            onClick={() => onReactivate(offAccount)}
          />
        )}
        {canDeactivate && (
          <MenuItem
            icon="fa-ban"
            tone="is-warn"
            label="Deactivate"
            hint={player.hasLogin ? "Signs them out, and they can't sign in" : "Stops their number signing up"}
            onClick={onDeactivate}
          />
        )}
        {matchesLoaded && !hasPlayed && (
          <MenuItem
            icon="fa-trash"
            tone="is-danger"
            label="Delete player"
            hint="Hasn't played a match, so they can go for good"
            onClick={onDelete}
          />
        )}
      </div>
    </BottomSheet>
  );
}
