import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useCreateCricketPlayer,
  useCreateCricketPlayersBulk,
  useCricketPlayers,
  useGrantCricketPlayerLogin,
  useSetCricketPlayerPhoto,
  useUpdateCricketPlayer,
} from "../../../api/hooks/cricket/useCricketPlayers";
import type { CricketPlayer, CricketPlayerRole } from "../../../api/types";
import { ModalForm } from "../../components/ModalForm";
import { SubmitButton } from "../../components/SubmitButton";
import { confirmAction } from "../../components/confirmDelete";
import InputComp from "../../dms/components/InputComp";
import TextareaInput from "../../dms/components/TextareaInput";
import { ChipChoice } from "../CricketChoices";
import { BATTING_STYLES, BOWLING_STYLES, PLAYER_ROLES } from "../playerRoles";
import { formatMobile, normalizeMobile } from "../mobile";
import { PlayerAvatar } from "./PlayerAvatar";
import { compressImage, MAX_UPLOAD_BYTES, PLAYER_PHOTO } from "../../../utils/compressImage";
import { Loader } from "../../components/Loader";
import { PlayerInvite, ResetPlayerLogin } from "./PlayerInvite";

const schema = z.object({
  name: z.string().trim().min(1, "Required").max(100),
  role: z.string().nullable(),
  battingStyle: z.string().nullable().optional(),
  bowlingStyle: z.string().nullable().optional(),
  mobile: z.string().refine((value) => normalizeMobile(value) !== null, "Enter a valid 10-digit mobile number"),
});
type FormValues = z.infer<typeof schema>;

export interface CricketPlayerFormProps {
  id?: number;
  onSaved: () => void;
}

export function CricketPlayerForm({ id, onSaved }: CricketPlayerFormProps) {
  const { data: players } = useCricketPlayers();
  const existing = id !== undefined ? players?.find((player) => player.id === id) : undefined;
  const createPlayer = useCreateCricketPlayer();
  const updatePlayer = useUpdateCricketPlayer();
  const setPhoto = useSetCricketPlayerPhoto();
  // A new file, null to remove the current photo, undefined to leave it.
  const [photo, setPhotoFile] = useState<File | null | undefined>(undefined);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  const shownPhoto = photo === undefined ? (existing?.photoUrl ?? null) : preview;

  async function pickPhoto(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    if (!picked.type.startsWith("image/")) return setPhotoError("Choose an image file.");
    try {
      const file = await compressImage(picked, PLAYER_PHOTO);
      if (file.size > MAX_UPLOAD_BYTES) return setPhotoError("This photo is too large. Try a smaller one.");
      setPhotoError(null);
      setPhotoFile(file);
    } catch (err) {
      setPhotoError((err as Error).message);
    }
  }

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      name: existing?.name ?? "",
      role: existing?.role ?? null,
      battingStyle: existing?.battingStyle ?? null,
      bowlingStyle: existing?.bowlingStyle ?? null,
      mobile: existing?.mobile ?? "",
    },
  });

  async function onSubmit(values: FormValues) {
    const input = {
      name: values.name,
      role: (values.role || null) as CricketPlayerRole | null,
      battingStyle: (values.battingStyle || null) as import("../../../api/types").CricketBattingStyle | null,
      bowlingStyle: (values.bowlingStyle || null) as import("../../../api/types").CricketBowlingStyle | null,
      mobile: normalizeMobile(values.mobile)!,
    };
    const saved = existing
      ? await updatePlayer.mutateAsync({ id: existing.id, ...input })
      : await createPlayer.mutateAsync(input);
    if (photo !== undefined) await setPhoto.mutateAsync({ id: saved.id, photo });
    onSaved();
  }

  if (id !== undefined && !existing) return <Loader />;

  return (
    <ModalForm onSubmit={handleSubmit(onSubmit)}>
      <div className="cricket-photo-pick">
        <label>
          <input type="file" accept="image/*" hidden onChange={pickPhoto} />
          <PlayerAvatar name={existing?.name || "?"} photoUrl={shownPhoto} className="cricket-player-avatar" />
          <span className="cricket-media-cam">
            <i className="fa-solid fa-camera" aria-hidden="true"></i>
          </span>
        </label>
        <span className="cricket-photo-pick-actions">
          {shownPhoto ? "Profile photo" : "Add a profile photo"}
          {shownPhoto && (
            <button type="button" className="cricket-media-remove" onClick={() => setPhotoFile(null)}>
              Remove photo
            </button>
          )}
        </span>
      </div>
      {photoError && <div className="admin-banner admin-banner-error mb-2">{photoError}</div>}
      <Controller
        name="name"
        control={control}
        render={({ field }) => <InputComp label="Player Name" required {...field} error={errors.name?.message} />}
      />
      <Controller
        name="mobile"
        control={control}
        render={({ field }) => (
          <InputComp
            label="Mobile Number"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            {...field}
            error={errors.mobile?.message}
          />
        )}
      />
      {existing?.hasLogin && (
        <small className="admin-hint d-block ms-1">
          They sign in with this number — changing it changes their login too.
        </small>
      )}
      <Controller
        name="role"
        control={control}
        render={({ field }) => (
          <ChipChoice
            label="Playing role"
            options={PLAYER_ROLES.map((role) => ({ value: role.value, label: role.label }))}
            value={field.value as CricketPlayerRole | null}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        name="battingStyle"
        control={control}
        render={({ field }) => (
          <ChipChoice
            label="Batting style"
            options={BATTING_STYLES.map((b) => ({ value: b.value, label: b.label }))}
            value={field.value as import("../../../api/types").CricketBattingStyle | null}
            onChange={field.onChange}
          />
        )}
      />
      <Controller
        name="bowlingStyle"
        control={control}
        render={({ field }) => (
          <ChipChoice
            label="Bowling style"
            options={BOWLING_STYLES.map((b) => ({ value: b.value, label: b.label }))}
            value={field.value as import("../../../api/types").CricketBowlingStyle | null}
            onChange={field.onChange}
          />
        )}
      />
      <SubmitButton loading={isSubmitting}>Save</SubmitButton>
    </ModalForm>
  );
}

// One player per line: a name and a mobile number, e.g. "Ravi Kumar, 98765 43210".
function parseLines(text: string) {
  const rows: { name: string; mobile: string }[] = [];
  const bad: string[] = [];
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const match = /^(.*?)[\s,;:\t-]+(\+?[\d\s-]{10,})$/.exec(line);
    const mobile = match ? normalizeMobile(match[2]) : null;
    const name = match?.[1].replace(/[\s,;:-]+$/, "").trim();
    if (!name || !mobile) bad.push(line);
    else rows.push({ name, mobile });
  }
  return { rows, bad };
}

export function CricketPlayersBulkForm({
  onSaved,
}: {
  onSaved: (result: { added: number; skipped: number; skippedNames: string[] }) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const bulkCreate = useCreateCricketPlayersBulk();
  const { rows, bad } = parseLines(text);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (bad.length > 0) {
      setError(`Each line needs a name and a 10-digit mobile number. Check: ${bad.slice(0, 3).join(" | ")}`);
      return;
    }
    if (rows.length === 0) {
      setError("Enter at least one player.");
      return;
    }
    onSaved(await bulkCreate.mutateAsync(rows));
  }

  return (
    <ModalForm onSubmit={onSubmit}>
      <TextareaInput
        label="Players — name and mobile number, one per line"
        rows={10}
        placeholder={"Ravi Kumar, 9876543210\nAsha 98765 43211\nKiran - 9876543212"}
        value={text}
        error={error ?? ""}
        onChange={(e: ChangeEvent<HTMLTextAreaElement>) => {
          setText(e.target.value);
          setError(null);
        }}
      />
      <small className="admin-hint">
        {rows.length} player{rows.length === 1 ? "" : "s"} ready
        {bad.length > 0 ? `, ${bad.length} line${bad.length === 1 ? "" : "s"} need fixing` : ""} — anyone whose number
        is already listed is skipped.
      </small>
      <SubmitButton loading={bulkCreate.isPending}>Add Players</SubmitButton>
    </ModalForm>
  );
}

// Sets up a player's sign-in (a password, or their invite code to set their
// own), or changes the password of one who signs in. Deactivating and
// reactivating are in the Players list's menu, not here.
export function CricketPlayerLoginForm({ player, onDone }: { player: CricketPlayer; onDone: () => void }) {
  const grant = useGrantCricketPlayerLogin();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      return setError(player.hasLogin ? "Enter a new password of at least 8 characters." : "Set a password of at least 8 characters.");
    }
    await grant.mutateAsync({ id: player.id, password });
    onDone();
  }

  if (!player.mobile) {
    return <div className="admin-banner admin-banner-error">Add {player.name}'s mobile number first — it's their login.</div>;
  }

  return (
    <ModalForm onSubmit={onSubmit}>
      <p className="mb-2">
        {player.name} signs in with <strong>{formatMobile(player.mobile)}</strong> and sees their own stats, matches and
        tournaments.
      </p>
      <InputComp
        label={player.hasLogin ? "New password" : "Password"}
        type={show ? "text" : "password"}
        autoComplete="new-password"
        icon={`fa-solid ${show ? "fa-eye-slash" : "fa-eye"}`}
        iconOnClick={() => setShow((s) => !s)}
        value={password}
        error={error ?? undefined}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          setPassword(e.target.value);
          setError(null);
        }}
      />
      {player.hasLogin ? (
        <div className="mt-2">
          <small className="admin-hint d-block mb-1">Forgot it? Reset it and send them an invite code to set a new one.</small>
          <ResetPlayerLogin playerId={player.id} name={player.name} mobile={player.mobile} />
        </div>
      ) : (
        <div className="mt-2">
          <small className="admin-hint d-block mb-1">Or let them set their own password: send them their invite code.</small>
          <PlayerInvite playerId={player.id} mobile={player.mobile} />
        </div>
      )}
      <SubmitButton loading={grant.isPending}>{player.hasLogin ? "Change password" : "Give app login"}</SubmitButton>
    </ModalForm>
  );
}

// Asked before deactivating a player's sign-in (the Players list's menu). `signedUp` false: they haven't yet, and
// deactivating stops them.
export function confirmDeactivate(name: string, signedUp = true) {
  return confirmAction(
    signedUp ? "Deactivate this sign-in?" : "Stop them signing up?",
    signedUp
      ? `${name} is signed out everywhere and can't sign in until you reactivate them. Their account stays, so you can reactivate or delete it under Deactivated.`
      : `${name} hasn't signed up yet. Deactivating stops their number signing up until you reactivate or delete it under Deactivated.`,
    "Deactivate",
    "fa-solid fa-ban",
  );
}
