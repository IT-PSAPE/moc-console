import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent, type SyntheticEvent } from "react";
import { getErrorMessage } from "@moc/utils/get-error-message";

export const AVATAR_CROP_VIEWPORT = 288;
const AVATAR_CROP_OUTPUT = 512;
const MAX_ZOOM_MULTIPLIER = 4;
const DECODE_ERROR = { title: "Couldn't open this photo", description: "Choose another image file to continue." };

type NaturalSize = { w: number; h: number };
type PhotoPreview = { file: File; url: string; result: NaturalSize | "failed" | null };

function clampOffset(x: number, y: number, scale: number, natural: NaturalSize) {
  const minimumX = AVATAR_CROP_VIEWPORT - natural.w * scale;
  const minimumY = AVATAR_CROP_VIEWPORT - natural.h * scale;
  return { x: Math.min(0, Math.max(minimumX, x)), y: Math.min(0, Math.max(minimumY, y)) };
}

export function useAvatarCropper(file: File | null, onConfirm: (blob: Blob) => Promise<void> | void) {
  const [preview, setPreview] = useState<PhotoPreview | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<{ title: string; description: string } | null>(null);
  const exportRef = useRef<symbol | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const currentPreview = preview?.file === file ? preview : null;
  const objectUrl = currentPreview?.url ?? null;
  const result = currentPreview?.result ?? null;
  const natural = result === "failed" ? null : result;
  const decodeError = result === "failed" ? DECODE_ERROR : null;

  useEffect(() => {
    setError(null);
    setIsExporting(false);
    dragRef.current = null;
    return () => { exportRef.current = null; };
  }, [file]);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview({ file, url, result: null });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function failImage(event: SyntheticEvent<HTMLImageElement>): void {
    const { src } = event.currentTarget;
    setPreview((current) => current?.url === src ? { ...current, result: "failed" } : current);
  }

  function loadImage(event: SyntheticEvent<HTMLImageElement>): void {
    const { naturalWidth: w, naturalHeight: h, src } = event.currentTarget;
    if (src !== objectUrl) return;
    if (!w || !h) {
      failImage(event);
      return;
    }
    const fit = Math.max(AVATAR_CROP_VIEWPORT / w, AVATAR_CROP_VIEWPORT / h);
    setPreview((current) => current?.url === src ? { ...current, result: { w, h } } : current);
    setFitScale(fit);
    setScale(fit);
    setOffset({ x: (AVATAR_CROP_VIEWPORT - w * fit) / 2, y: (AVATAR_CROP_VIEWPORT - h * fit) / 2 });
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!natural || exportRef.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { startX: event.clientX, startY: event.clientY, originX: offset.x, originY: offset.y };
  }

  function drag(event: PointerEvent<HTMLButtonElement>) {
    if (exportRef.current) return;
    if (!dragRef.current || !natural) return;
    const x = dragRef.current.originX + event.clientX - dragRef.current.startX;
    const y = dragRef.current.originY + event.clientY - dragRef.current.startY;
    setOffset(clampOffset(x, y, scale, natural));
  }

  function stopDrag(event: PointerEvent<HTMLButtonElement>) {
    event.currentTarget.releasePointerCapture(event.pointerId);
    dragRef.current = null;
  }

  function changeZoom(event: ChangeEvent<HTMLInputElement>) {
    if (exportRef.current) return;
    if (!natural) return;
    const nextScale = Number(event.target.value);
    const center = AVATAR_CROP_VIEWPORT / 2;
    const ratio = nextScale / scale;
    setScale(nextScale);
    setOffset(clampOffset(center - (center - offset.x) * ratio, center - (center - offset.y) * ratio, nextScale, natural));
  }

  function movePosition(x: number, y: number) {
    if (exportRef.current) return;
    if (!natural) return;
    setOffset((current) => clampOffset(current.x + x, current.y + y, scale, natural));
  }

  function handlePositionKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const increment = event.shiftKey ? 16 : 4;
    if (event.key === "ArrowUp") {
      event.preventDefault();
      movePosition(0, -increment);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      movePosition(0, increment);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      movePosition(-increment, 0);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      movePosition(increment, 0);
    }
  }

  async function confirm() {
    if (!natural || !objectUrl || exportRef.current) return;
    const operation = Symbol("avatar-export");
    exportRef.current = operation;
    setError(null);
    setIsExporting(true);
    try {
      const image = new Image();
      image.src = objectUrl;
      await new Promise<void>((resolve, reject) => {
        if (image.complete) return resolve();
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("Couldn't decode image"));
      });
      const canvas = document.createElement("canvas");
      canvas.width = AVATAR_CROP_OUTPUT;
      canvas.height = AVATAR_CROP_OUTPUT;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas 2D context unavailable");
      const exportRatio = AVATAR_CROP_OUTPUT / AVATAR_CROP_VIEWPORT;
      context.imageSmoothingQuality = "high";
      context.drawImage(image, offset.x * exportRatio, offset.y * exportRatio, natural.w * scale * exportRatio, natural.h * scale * exportRatio);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error("toBlob returned null")), "image/jpeg", 0.9);
      });
      if (exportRef.current !== operation) return;
      await onConfirm(blob);
    } catch (cause) {
      if (exportRef.current === operation) setError({ title: "Couldn't prepare photo", description: getErrorMessage(cause, "Please try again.") });
    } finally {
      if (exportRef.current === operation) {
        exportRef.current = null;
        setIsExporting(false);
      }
    }
  }

  return {
    state: { isExporting, natural, objectUrl, offset, scale, error, decodeError },
    actions: { changeZoom, confirm, drag, failImage, handlePositionKeyDown, loadImage, startDrag, stopDrag },
    meta: { maxScale: fitScale * MAX_ZOOM_MULTIPLIER, minScale: fitScale },
  };
}
