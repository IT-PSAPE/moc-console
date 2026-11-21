import type { ThumbnailSource } from "@/data/mutate-streams";
import type { NotifyDestination } from "@moc/types/streams";
import type { LatencyPreference, Stream, StreamPreset, StreamPrivacy } from "@moc/types/streams/stream";
import { useWorkspace } from "@/lib/workspace-context";
import { useAuth } from "@/lib/auth-context";
import { useSaveFeedback } from "@/hooks/use-save-feedback";
import { useTaskLifetime } from "@/hooks/use-task-lifetime";
import { fetchImageBlob, imageDownloadUrl, INVALID_THUMBNAIL_URL_MESSAGE, THUMBNAIL_MAX_SIZE_BYTES, THUMBNAIL_TOO_LARGE_MESSAGE, UNFETCHABLE_THUMBNAIL_MESSAGE } from "@moc/utils/blob-fetch";
import type { FilePartition } from "@moc/utils/file-constraints";
import { formatUtcIsoForDateTimeInput, validatedDateTimeInputToUtcIso } from "@moc/utils/zoned-date-time";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import type { ThumbnailStatus } from "./stream-thumbnail-field";
import type { ProviderCreateAttempt } from "@moc/types/streams/provider-create-attempt";
import { useProviderCreateDraft } from "./use-provider-create-draft";
import { useStreamOptions } from "./use-stream-options";

export type StreamFormData = {
  title: string;
  description: string;
  privacyStatus: StreamPrivacy;
  isForKids: boolean;
  scheduledStartTime: string | null;
  categoryId: string | null;
  tags: string[];
  latencyPreference: LatencyPreference;
  enableDvr: boolean;
  enableEmbed: boolean;
  enableAutoStart: boolean;
  enableAutoStop: boolean;
  playlistId: string | null;
  thumbnail: ThumbnailSource;
  notifyDestinations: NotifyDestination[];
  savePreset: boolean;
  signal?: AbortSignal;
  originalStream?: Stream;
  createAttempt?: ProviderCreateAttempt;
};

type ThumbSelection =
  | { kind: "file"; file: File }
  | { kind: "url"; url: string }
  | null;

type UseStreamFormOptions = {
  initialTitle?: string;
  initialScheduledAt?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (params: StreamFormData) => Promise<void> | void;
  stream?: Stream | null;
  preset?: StreamPreset | null;
};

function fileNameFromUrl(url: string, fallback: string) {
  return url.split("/").pop() || fallback;
}

export function useStreamForm({ open, onOpenChange, onSubmit, stream, preset, initialTitle, initialScheduledAt }: UseStreamFormOptions) {
  const isEditing = Boolean(stream);
  const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { currentWorkspaceId } = useWorkspace();
  const { user } = useAuth();
  const taskScope = `${currentWorkspaceId}:${user?.id}:${open}:${stream?.id}`;
  const tasks = useTaskLifetime(taskScope);
  const submittingRef = useRef<AbortController | null>(null);
  const originalStream = useRef(stream);
  const seed = stream ?? preset ?? null;
  const seedScheduledStart = stream ? stream.scheduledStartTime : preset?.scheduledStartTime ?? null;
  const presetThumbnailUrl = !isEditing ? preset?.thumbnailUrl ?? null : null;

  const [title, setTitle] = useState(seed?.title ?? "");
  const [description, setDescription] = useState(seed?.description ?? "");
  const [privacyStatus, setPrivacyStatus] = useState<StreamPrivacy>(seed?.privacyStatus ?? "unlisted");
  const [isForKids, setIsForKids] = useState(seed?.isForKids ?? false);
  const [scheduledStartTime, setScheduledStartTime] = useState(
    seedScheduledStart ? formatUtcIsoForDateTimeInput(seedScheduledStart, browserTimeZone) : "",
  );
  const [savePreset, setSavePreset] = useState(false);
  const [notifyDestinations, setNotifyDestinations] = useState<NotifyDestination[]>([]);
  const [thumbSelection, setThumbSelection] = useState<ThumbSelection>(
    presetThumbnailUrl ? { kind: "url", url: presetThumbnailUrl } : null,
  );
  const [thumbName, setThumbName] = useState<string | undefined>(
    presetThumbnailUrl ? fileNameFromUrl(presetThumbnailUrl, "Preset thumbnail") : undefined,
  );
  const [thumbBlob, setThumbBlob] = useState<Blob | null>(null);
  const [thumbStatus, setThumbStatus] = useState<ThumbnailStatus>("idle");
  const [thumbError, setThumbError] = useState<string | null>(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState<string | null>(null);
  const [thumbnailUrlInput, setThumbnailUrlInput] = useState("");
  const [thumbnailMode, setThumbnailMode] = useState<"file" | "url">("file");
  const [categoryId, setCategoryId] = useState<string | null>(stream?.pendingMetadata?.categoryId ?? seed?.categoryId ?? null);
  const [tags, setTags] = useState<string[]>(stream?.pendingMetadata?.tags ?? seed?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [playlistId, setPlaylistId] = useState<string | null>(seed?.playlistId ?? null);
  const [latencyPreference, setLatencyPreference] = useState<LatencyPreference>(seed?.latencyPreference ?? "normal");
  const [enableDvr, setEnableDvr] = useState(seed?.enableDvr ?? true);
  const [enableEmbed, setEnableEmbed] = useState(seed?.enableEmbed ?? true);
  const [enableAutoStart, setEnableAutoStart] = useState(seed?.enableAutoStart ?? false);
  const [enableAutoStop, setEnableAutoStop] = useState(seed?.enableAutoStop ?? true);
  const options = useStreamOptions(open, categoryId, playlistId, isEditing);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [discardChangesOpen, setDiscardChangesOpen] = useState(false);
  const thumbReady = !thumbSelection || (thumbStatus === "ready" && thumbBlob !== null);
  const chosenStartTime = useMemo(() => scheduledStartTime ? validatedDateTimeInputToUtcIso(scheduledStartTime, browserTimeZone) : null, [scheduledStartTime, browserTimeZone]);
  const startTimeError = scheduledStartTime && !chosenStartTime ? "Choose a valid date and time in your browser timezone." : undefined;
  const titleError = submitAttempted && !title.trim() ? "Enter a title." : undefined;
  const validSubmit = !startTimeError && !isSubmitting && thumbReady;
  const feedback = useSaveFeedback({ save: persistSubmit, discard: discardChanges, scope: taskScope, errorTitle: isEditing ? "Failed to update stream" : "Failed to create stream", errorMessage: "The stream could not be saved." });

  const creation = useProviderCreateDraft(`${currentWorkspaceId}:${user?.id}:youtube:${stream?.id ?? "create"}`, feedback.state.cause, feedback.actions.clear);
  const canSubmit = validSubmit && !creation.meta.blocksSubmit && !creation.state.isReviewing;



  async function persistSubmit(params: StreamFormData): Promise<void> { await onSubmit(params); }

  useEffect(() => {
    submittingRef.current = null;
    setIsSubmitting(false);
  }, [taskScope]);

  function resetForm() {
    originalStream.current = stream;
    const reset = stream ?? preset ?? null;
    const resetScheduledStart = initialScheduledAt ?? (stream ? stream.scheduledStartTime : preset?.scheduledStartTime ?? null);
    const resetPresetThumbUrl = !stream ? preset?.thumbnailUrl ?? null : null;
    setTitle(initialTitle ?? reset?.title ?? "");
    setDescription(reset?.description ?? "");
    setPrivacyStatus(reset?.privacyStatus ?? "unlisted");
    setIsForKids(reset?.isForKids ?? false);
    setScheduledStartTime(resetScheduledStart ? formatUtcIsoForDateTimeInput(resetScheduledStart, browserTimeZone) : "");
    setThumbSelection(resetPresetThumbUrl ? { kind: "url", url: resetPresetThumbUrl } : null);
    setThumbName(resetPresetThumbUrl ? fileNameFromUrl(resetPresetThumbUrl, "Preset thumbnail") : undefined);
    setThumbnailUrlInput("");
    setThumbnailMode("file");
    setCategoryId(stream?.pendingMetadata?.categoryId ?? reset?.categoryId ?? null);
    setTags(stream?.pendingMetadata?.tags ?? reset?.tags ?? []);
    setTagInput("");
    setPlaylistId(reset?.playlistId ?? null);
    setLatencyPreference(reset?.latencyPreference ?? "normal");
    setEnableDvr(reset?.enableDvr ?? true);
    setEnableEmbed(reset?.enableEmbed ?? true);
    setEnableAutoStart(reset?.enableAutoStart ?? false);
    setEnableAutoStop(reset?.enableAutoStop ?? true);
    setSavePreset(false);
    setNotifyDestinations([]);
    setIsDirty(false);
    setSubmitAttempted(false);
  }

  useEffect(() => {
    if (!open) return;
    resetForm();
    // Re-seed on a genuine open or identity change, retaining same-record drafts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stream?.id]);

  useEffect(() => {
    if (latencyPreference === "ultraLow") setEnableDvr(false);
  }, [latencyPreference]);

  useEffect(() => {
    const selection = thumbSelection;
    if (!open || !selection) {
      setThumbBlob(null);
      setThumbStatus("idle");
      setThumbError(null);
      setThumbPreviewUrl(null);
      return;
    }

    let active = true;
    if (selection.kind === "file") {
      const objectUrl = URL.createObjectURL(selection.file);
      setThumbBlob(selection.file);
      setThumbStatus("ready");
      setThumbError(null);
      setThumbPreviewUrl(objectUrl);
      return () => URL.revokeObjectURL(objectUrl);
    }

    setThumbStatus("resolving");
    setThumbError(null);
    setThumbBlob(null);
    setThumbPreviewUrl(null);
    let objectUrl: string | null = null;
    const controller = new AbortController();
    fetchImageBlob(selection.url, controller.signal)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setThumbBlob(blob);
        setThumbStatus("ready");
        setThumbPreviewUrl(objectUrl);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setThumbBlob(null);
        setThumbStatus("error");
        setThumbError(error instanceof RangeError ? error.message : UNFETCHABLE_THUMBNAIL_MESSAGE);
        setThumbPreviewUrl(null);
      });
    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, thumbSelection]);

  function requestClose() {
    if (isDirty) {
      setDiscardChangesOpen(true);
      return;
    }
    resetForm();
    onOpenChange(false);
  }

  function discardChanges() {
    creation.actions.retainReview();
    resetForm();
    setDiscardChangesOpen(false);
    onOpenChange(false);
  }

  function cancelDiscardChanges() {
    setDiscardChangesOpen(false);
  }

  function updateTitle(value: string) { if (submittingRef.current) return; setTitle(value); setIsDirty(true); }
  function updateDescription(value: string) { if (submittingRef.current) return; setDescription(value); setIsDirty(true); }
  function updatePrivacyStatus(value: StreamPrivacy) { if (submittingRef.current) return; setPrivacyStatus(value); setIsDirty(true); }
  function updateIsForKids(value: boolean) { if (submittingRef.current) return; setIsForKids(value); setIsDirty(true); }
  function updateScheduledStartTime(value: string) { if (submittingRef.current) return; setScheduledStartTime(value); setIsDirty(true); }
  function updateNotifyDestinations(value: NotifyDestination[]) { if (submittingRef.current) return; setNotifyDestinations(value); setIsDirty(true); }
  function updateThumbnailUrlInput(value: string) { if (submittingRef.current) return; setThumbnailUrlInput(value); setIsDirty(true); }
  function updateThumbnailMode(value: "file" | "url") { if (submittingRef.current) return; setThumbnailMode(value); setIsDirty(true); }
  function updateCategoryId(value: string | null) { if (submittingRef.current) return; setCategoryId(value); setIsDirty(true); }
  function updateTagInput(value: string) { if (submittingRef.current) return; setTagInput(value); setIsDirty(true); }
  function updatePlaylistId(value: string | null) { if (submittingRef.current) return; setPlaylistId(value); setIsDirty(true); }
  function updateLatencyPreference(value: LatencyPreference) { if (submittingRef.current) return; setLatencyPreference(value); setIsDirty(true); }
  function updateEnableDvr(value: boolean) { if (submittingRef.current) return; setEnableDvr(value); setIsDirty(true); }
  function updateEnableEmbed(value: boolean) { if (submittingRef.current) return; setEnableEmbed(value); setIsDirty(true); }
  function updateEnableAutoStart(value: boolean) { if (submittingRef.current) return; setEnableAutoStart(value); setIsDirty(true); }
  function updateEnableAutoStop(value: boolean) { if (submittingRef.current) return; setEnableAutoStop(value); setIsDirty(true); }

  function handleFileSelect(file: File | null) {
    if (submittingRef.current) return;
    if (!file) {
      clearThumbnail();
      return;
    }
    setThumbSelection({ kind: "file", file });
    setThumbName(file.name);
    setIsDirty(true);
  }

  function handleThumbnailFilesChange(batch: FilePartition): void {
    if (submittingRef.current) return;
    const rejection = batch.rejections[0];
    if (!rejection || batch.acceptedFiles.length) return;
    setThumbStatus("error");
    setThumbError(rejection.file.size > THUMBNAIL_MAX_SIZE_BYTES ? THUMBNAIL_TOO_LARGE_MESSAGE : rejection.reason);
  }

  function handleThumbnailUrlConfirm() {
    if (submittingRef.current) return;
    const input = thumbnailUrlInput.trim();
    if (!input) return;
    let url: string;
    try {
      url = imageDownloadUrl(input);
    } catch {
      setThumbStatus("error");
      setThumbError(INVALID_THUMBNAIL_URL_MESSAGE);
      return;
    }
    setThumbSelection({ kind: "url", url });
    setThumbName(fileNameFromUrl(url, "Image from URL"));
    setIsDirty(true);
  }

  function clearThumbnail() {
    if (submittingRef.current) return;
    setThumbSelection(null);
    setThumbName(undefined);
    setThumbnailUrlInput("");
    setIsDirty(true);
  }

  function handleAddTag(value: string) {
    if (submittingRef.current) return;
    const tag = value.trim();
    if (!tag || tags.includes(tag)) return;
    setTags((current) => [...current, tag]);
    setTagInput("");
    setIsDirty(true);
  }

  function handleRemoveTag(tag: string) {
    if (submittingRef.current) return;
    setTags((current) => current.filter((currentTag) => currentTag !== tag));
    setIsDirty(true);
  }

  function handleTagInputBlur() {
    handleAddTag(tagInput);
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (submittingRef.current) return;
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      handleAddTag(tagInput);
    } else if (event.key === "Backspace" && !tagInput && tags.length > 0) {
      setTags((current) => current.slice(0, -1));
      setIsDirty(true);
    }
  }

  function handleSavePresetChange(event: ChangeEvent<HTMLInputElement>) {
    if (submittingRef.current) return;
    setSavePreset(event.target.checked);
    setIsDirty(true);
  }

  async function handleSubmit() {
    if (submittingRef.current) return;
    if (!title.trim()) {
      setSubmitAttempted(true);
      return;
    }
    if (!canSubmit) return;
    const controller = tasks.start();
    if (controller.signal.aborted) return;
    submittingRef.current = controller;
    const thumbnail: ThumbnailSource = thumbSelection && thumbBlob && thumbStatus === "ready"
      ? { blob: thumbBlob, origin: thumbSelection.kind, sourceUrl: thumbSelection.kind === "file" ? null : thumbSelection.url }
      : null;

    setIsSubmitting(true);
    try {
      const originalSchedule = originalStream.current?.scheduledStartTime;
      const saved = await feedback.actions.save({
        title: title.trim(), description: description.trim(), privacyStatus, isForKids,
        scheduledStartTime: originalSchedule && scheduledStartTime === formatUtcIsoForDateTimeInput(originalSchedule, browserTimeZone) ? originalSchedule : chosenStartTime,
        categoryId, tags, latencyPreference, enableDvr, enableEmbed, enableAutoStart, enableAutoStop,
        playlistId, savePreset, thumbnail, notifyDestinations, createAttempt: isEditing ? undefined : creation.attempt.current, signal: controller.signal, originalStream: originalStream.current ?? undefined,
      });
      if (!saved || controller.signal.aborted) return;
      if (!isEditing) await creation.actions.complete();
      if (controller.signal.aborted) return;
      resetForm();
      setDiscardChangesOpen(false);
      onOpenChange(false);
    } finally {
      tasks.finish(controller);
      if (submittingRef.current === controller) {
        submittingRef.current = null;
        setIsSubmitting(false);
      }
    }
  }

  return {
    state: {
      title, titleError, description, privacyStatus, isForKids, scheduledStartTime, startTimeError, savePreset, notifyDestinations,
      thumbSelection, thumbName, thumbStatus, thumbError, thumbPreviewUrl, thumbnailUrlInput, thumbnailMode,
      categoryId, tags, tagInput, playlistId, latencyPreference, enableDvr, enableEmbed, enableAutoStart,
      enableAutoStop, options, isSubmitting, discardChangesOpen, saveError: feedback.state.error ?? creation.state.reviewError, creation: { ...creation.state, ...creation.meta },
    },
    actions: {
      updateTitle, updateDescription, updatePrivacyStatus, updateIsForKids, updateScheduledStartTime, updateNotifyDestinations,
      updateThumbnailUrlInput, updateThumbnailMode, updateCategoryId, updateTagInput, updatePlaylistId, updateLatencyPreference,
      updateEnableDvr, updateEnableEmbed, updateEnableAutoStart, updateEnableAutoStop, requestClose, discardChanges: feedback.actions.discard, cancelDiscardChanges, handleFileSelect,
      handleThumbnailUrlConfirm, handleThumbnailFilesChange, clearThumbnail, handleRemoveTag, handleTagInputBlur, handleTagKeyDown,
      handleSavePresetChange, handleSubmit, resetAfterReview: creation.actions.resetAfterReview,
    },
    meta: { isEditing, canSubmit, isDirty, stream },
  };
}
