import { useEffect, useState } from "react";
import { fetchImageBlob, UNFETCHABLE_THUMBNAIL_MESSAGE } from "@moc/utils/blob-fetch";
import type { ThumbnailStatus } from "./stream-thumbnail-field";

export type ThumbnailSelection =
  | { kind: "file"; file: File }
  | { kind: "url"; url: string }
  | null;

type Loaded = { selection: ThumbnailSelection; blob: Blob | null; previewUrl: string | null; error: string | null };
type Rejection = { selection: ThumbnailSelection; message: string };

/** Turns the chosen file or link into an image that can be previewed and uploaded. */
export function useStreamThumbnailSource(open: boolean, selection: ThumbnailSelection) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [rejection, setRejection] = useState<Rejection | null>(null);
  // A refused file says nothing about the next choice, nor about having none.
  if (rejection && (!open || rejection.selection !== selection)) setRejection(null);

  useEffect(() => {
    if (!open || !selection) return;
    const controller = new AbortController();
    let previewUrl: string | null = null;

    async function load(chosen: NonNullable<ThumbnailSelection>): Promise<void> {
      try {
        const blob = chosen.kind === "file" ? chosen.file : await fetchImageBlob(chosen.url, controller.signal);
        if (controller.signal.aborted) return;
        previewUrl = URL.createObjectURL(blob);
        setLoaded({ selection: chosen, blob, previewUrl, error: null });
      } catch (reason) {
        if (controller.signal.aborted) return;
        setLoaded({ selection: chosen, blob: null, previewUrl: null, error: reason instanceof RangeError ? reason.message : UNFETCHABLE_THUMBNAIL_MESSAGE });
      }
    }

    void load(selection);
    return () => {
      controller.abort();
      setLoaded(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [open, selection]);

  function reject(message: string): void {
    setRejection({ selection, message });
  }

  const current = open && selection && loaded?.selection === selection ? loaded : null;
  const error = rejection?.message ?? current?.error ?? null;
  const settled: ThumbnailStatus = current ? "ready" : open && selection ? "resolving" : "idle";
  const status: ThumbnailStatus = error ? "error" : settled;

  return { state: { blob: current?.blob ?? null, status, error, previewUrl: current?.previewUrl ?? null }, actions: { reject } };
}
