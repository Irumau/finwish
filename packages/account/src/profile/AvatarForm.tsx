import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from "react";
import { errorMessage } from "@finwish/api-client";
import { Avatar, Button, MinusIcon, Notice, PlusIcon, Slider } from "@finwish/ui";
import { api } from "../api";
import { useAuth } from "../store";
import { clampCrop, cropRect, drawCrop, exportCrop, loadPhoto, MAX_ZOOM, type Crop } from "./crop";

const MAX_FILE = 25 * 1024 * 1024;
/** Lo que se puede elegir. Al no nombrar HEIC, el iPhone convierte sus fotos a JPEG solo. */
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const ZOOM_STEP = 0.25;
const CENTERED: Crop = { zoom: 1, x: 0.5, y: 0.5 };
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Poner, encuadrar o quitar la foto de perfil. */
export function AvatarForm({ onDone }: { onDone: (message: string | null) => void }) {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [crop, setCrop] = useState(CENTERED);
  const [busy, setBusy] = useState<"open" | "save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // así se puede volver a elegir la misma
    if (!file) return;
    setError(null);
    if (!TYPES.includes(file.type)) return setError("Ese archivo no sirve como foto. Elegí una JPG, PNG o WebP.");
    if (file.size > MAX_FILE) return setError("Esa foto pesa demasiado. Elegí una de menos de 25 MB.");
    setBusy("open");
    try {
      setPhoto(await loadPhoto(file));
      setCrop(CENTERED);
    } catch {
      setError("No pudimos abrir esa imagen. Probá con una foto JPG, PNG o WebP.");
    } finally {
      setBusy(null);
    }
  }

  async function run(kind: "save" | "remove", action: () => ReturnType<typeof api.users.removeAvatar>, message: string, fallback: string) {
    setError(null);
    setBusy(kind);
    try {
      setUser((await action()).user);
      onDone(message);
    } catch (e) {
      setError(errorMessage(e, fallback));
      setBusy(null);
    }
  }

  const choose = () => input.current?.click();

  return (
    <div className="flex flex-col gap-4">
      <input ref={input} type="file" accept={TYPES.join(",")} className="hidden" aria-label="Elegir una foto" onChange={(e) => void onFile(e)} />

      {photo ? (
        <CropEditor photo={photo} crop={crop} onChange={setCrop} />
      ) : (
        <Avatar url={user.avatarUrl} name={`${user.firstName} ${user.lastName}`} size={160} className="self-center border-pop border-outline" />
      )}

      {error ? <Notice tone="error">{error}</Notice> : null}

      {photo ? (
        <div className="grid grid-cols-2 gap-3">
          <Button variant="plain" disabled={busy !== null} onClick={choose}>
            Elegir otra
          </Button>
          <Button
            disabled={busy !== null}
            onClick={() =>
              void run("save", async () => api.users.setAvatar(await exportCrop(photo, crop)), "Listo, guardamos tu foto.", "No se pudo guardar la foto.")
            }
          >
            {busy === "save" ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Button className="w-full" disabled={busy !== null} aria-describedby="avatar-formats" onClick={choose}>
            {busy === "open" ? "Abriendo…" : user.avatarUrl ? "Cambiar foto" : "Elegir una foto"}
          </Button>
          <p id="avatar-formats" className="text-center text-sm text-muted">
            JPG, PNG o WebP, de hasta 25 MB.
          </p>
          {user.avatarUrl ? (
            <Button
              variant="plain"
              className="w-full"
              disabled={busy !== null}
              onClick={() => void run("remove", api.users.removeAvatar, "Listo, quitamos tu foto.", "No se pudo quitar la foto.")}
            >
              {busy === "remove" ? "Quitando…" : "Quitar foto"}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}

/** La foto se arrastra (o se mueve con las flechas) dentro del círculo y se acerca con el control de abajo. */
function CropEditor({ photo, crop, onChange }: { photo: HTMLCanvasElement; crop: Crop; onChange: (crop: Crop) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (canvas.current) drawCrop(canvas.current, photo, crop);
  }, [photo, crop]);

  /** Corre lo que se ve una parte del lado del círculo (0,1 = un décimo). */
  const move = (dx: number, dy: number) => {
    const { side } = cropRect(photo.width, photo.height, crop);
    onChange(clampCrop(photo.width, photo.height, { ...crop, x: crop.x + (dx * side) / photo.width, y: crop.y + (dy * side) / photo.height }));
  };

  const zoomTo = (zoom: number) => onChange(clampCrop(photo.width, photo.height, { ...crop, zoom }));

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const size = event.currentTarget.clientWidth;
    move((last.current.x - event.clientX) / size, (last.current.y - event.clientY) / size);
    last.current = { x: event.clientX, y: event.clientY };
  };
  const release = () => {
    last.current = null;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    move(arrow[0] * 0.05, arrow[1] * 0.05);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <canvas
        ref={canvas}
        width={512}
        height={512}
        tabIndex={0}
        role="img"
        aria-label="Vista previa de tu foto. Movela con las flechas."
        onPointerDown={(event) => {
          // Con un segundo dedo la foto saltaría de uno a otro
          if (!event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          last.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          if (event.isPrimary) onPointerMove(event);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={onKeyDown}
        className="h-56 w-56 cursor-grab touch-none rounded-full border-pop border-outline outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-purple active:cursor-grabbing"
      />
      <p className="text-sm text-muted">Arrastrá la foto para acomodarla.</p>
      <div className="flex w-full items-center gap-3">
        <Button variant="plain" className="w-11 shrink-0 !px-0" aria-label="Alejar" disabled={crop.zoom <= 1} onClick={() => zoomTo(crop.zoom - ZOOM_STEP)}>
          <MinusIcon />
        </Button>
        <Slider aria-label="Acercamiento" aria-valuetext={`${Math.round(crop.zoom * 100)} %`} min={1} max={MAX_ZOOM} step={0.05} value={crop.zoom} onValue={zoomTo} />
        <Button
          variant="plain"
          className="w-11 shrink-0 !px-0"
          aria-label="Acercar"
          disabled={crop.zoom >= MAX_ZOOM}
          onClick={() => zoomTo(crop.zoom + ZOOM_STEP)}
        >
          <PlusIcon />
        </Button>
      </div>
    </div>
  );
}
