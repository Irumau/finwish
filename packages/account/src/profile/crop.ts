/** Encuadre de una foto: el lado que se ve (1 = todo lo que entra en el cuadrado) y el centro, de 0 a 1 en cada eje. */
export type Crop = { zoom: number; x: number; y: number };
export const MAX_ZOOM = 4;

/** Cuadrado de la foto que se ve con ese encuadre, en píxeles de la foto. */
export function cropRect(width: number, height: number, { zoom, x, y }: Crop) {
  const side = Math.min(width, height) / zoom;
  return { side, left: x * width - side / 2, top: y * height - side / 2 };
}

/** Corrige el encuadre para que nunca se vea el borde de la foto. */
export function clampCrop(width: number, height: number, crop: Crop): Crop {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, crop.zoom));
  const half = Math.min(width, height) / zoom / 2;
  const inside = (value: number, size: number) => Math.min(1 - half / size, Math.max(half / size, value));
  return { zoom, x: inside(crop.x, width), y: inside(crop.y, height) };
}

const WORK_SIDE = 2048;

/**
 * Abre la foto y la pasa a un lienzo de tamaño manejable, ya derecha (respeta el giro de la cámara).
 * Se lee como `data:` porque la política de seguridad de la página no permite imágenes `blob:`.
 */
export async function loadPhoto(file: File): Promise<HTMLCanvasElement> {
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, WORK_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  draw(canvas, image, 0, 0, image.naturalWidth, image.naturalHeight);
  return canvas;
}

function draw(target: HTMLCanvasElement, source: CanvasImageSource, left: number, top: number, width: number, height: number) {
  const context = target.getContext("2d");
  if (!context) throw new Error("sin canvas");
  context.fillStyle = "#fff"; // las partes transparentes de un PNG, si no, quedarían negras
  context.fillRect(0, 0, target.width, target.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, left, top, width, height, 0, 0, target.width, target.height);
}

export function drawCrop(target: HTMLCanvasElement, photo: HTMLCanvasElement, crop: Crop) {
  const { side, left, top } = cropRect(photo.width, photo.height, crop);
  draw(target, photo, left, top, side, side);
}

/** El recorte final en JPEG. Al redibujarla se pierden los datos ocultos de la foto, como el lugar donde se sacó. */
export function exportCrop(photo: HTMLCanvasElement, crop: Crop): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  drawCrop(canvas, photo, crop);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("sin imagen"))), "image/jpeg", 0.88);
  });
}
