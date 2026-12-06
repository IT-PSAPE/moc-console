import { getErrorMessage } from "@moc/utils/get-error-message";
import { canonicalJson } from "@moc/utils/json-value";
import { reconcileEdit, reapplyNewerEdits, resolveEditConflict, type EditConflictChoice, type EditFieldGroup } from "@moc/utils/reconcile-edit";
import { compareEntityVersions } from "@/data/entity-cache-version";
import { EditableConflictError } from "@/utils/editable-conflict-error";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from "react";

type Identifiable = { id: string };

type EditableStoreState<T> = {
  scope: string;
  original: T;
  draft: T;
  conflicts: readonly EditFieldGroup<T>[];
  isSaving: boolean;
  error: string | null;
  saveId: symbol | null;
};

type EditableStoreAction<T> =
  | { type: "UPDATE_FIELD"; field: keyof T; value: T[keyof T] }
  | { type: "RESOLVE_CONFLICT"; field: string; choice: EditConflictChoice }
  | { type: "SAVE_START"; saveId: symbol }
  | { type: "SAVE_SUCCESS"; value: T; submitted: T; saveId: symbol }
  | { type: "SAVE_ERROR"; error: string; saveId: symbol }
  | { type: "SAVE_CONFLICT"; value: T; error: string; saveId: symbol }
  | { type: "DISCARD" }
  | { type: "RESET"; value: T; scope: string };

type UseEditableStoreOptions<T> = {
  persist: (value: T) => Promise<T>;
  errorMessage: string;
  scope?: string;
  sync?: (value: T) => void;
  prepare?: (value: T) => T;
};

function initialState<T>(value: T, scope: string): EditableStoreState<T> {
  return { scope, original: value, draft: value, conflicts: [], isSaving: false, error: null, saveId: null };
}

function reducer<T extends Identifiable>(state: EditableStoreState<T>, action: EditableStoreAction<T>): EditableStoreState<T> {
  switch (action.type) {
    case "UPDATE_FIELD":
      return { ...state, draft: { ...state.draft, [action.field]: action.value } };
    case "RESOLVE_CONFLICT":
      return { ...state, ...resolveEditConflict(state.draft, state.original, state.conflicts, action.field, action.choice), error: null };
    case "SAVE_START":
      return { ...state, isSaving: true, error: null, saveId: action.saveId };
    case "SAVE_SUCCESS":
      if (state.saveId !== action.saveId) return state;
      return { ...initialState(action.value, state.scope), draft: reapplyNewerEdits(action.submitted, state.draft, action.value) };
    case "SAVE_ERROR":
      if (state.saveId !== action.saveId) return state;
      return { ...state, isSaving: false, error: action.error, saveId: null };
    case "DISCARD":
      return { ...state, draft: state.original, conflicts: [], error: null };
    case "SAVE_CONFLICT":
      if (state.saveId !== action.saveId) return state;
      return { ...initialState(action.value, state.scope), ...reconcileEdit(state.original, state.draft, action.value), error: action.error };
    case "RESET":
      return initialState(action.value, action.scope);
  }
}

export function useEditableStore<T extends Identifiable>(initialValue: T, options: UseEditableStoreOptions<T>) {
  const scope = options.scope ?? initialValue.id;
  const [state, dispatch] = useReducer(reducer<T>, initialState(initialValue, scope));
  const lifetime = useMemo(() => ({ scope, id: initialValue.id, active: false, generation: 0, requiresReview: false }), [initialValue.id, scope]);
  const pendingSave = useRef<{ lifetime: typeof lifetime; promise: Promise<T> } | null>(null);
  // Replace an identity before committing the new editor, so its first input
  // event can never write into the previously selected record's draft.
  if (state.scope !== scope || state.original.id !== initialValue.id) dispatch({ type: "RESET", value: initialValue, scope });

  useLayoutEffect(() => {
    lifetime.active = true;
    return () => {
      lifetime.active = false;
      lifetime.generation += 1;
    };
  }, [lifetime]);

  const hasConflicts = state.conflicts.length > 0;
  const isDirty = hasConflicts || canonicalJson(state.draft) !== canonicalJson(state.original);

  useLayoutEffect(() => {
    lifetime.requiresReview = state.conflicts.length > 0;
  }, [lifetime, state.conflicts]);

  useEffect(() => {
    if (state.original !== initialValue && !isDirty && !state.isSaving && compareEntityVersions(initialValue, state.original) >= 0) {
      dispatch({ type: "RESET", value: initialValue, scope });
    }
  }, [initialValue, isDirty, scope, state.isSaving, state.original]);

  const updateField = useCallback(<K extends keyof T>(field: K, value: T[K]) => {
    dispatch({ type: "UPDATE_FIELD", field, value });
  }, []);

  const resolveConflict = useCallback((field: string, choice: EditConflictChoice): void => {
    dispatch({ type: "RESOLVE_CONFLICT", field, choice });
  }, []);

  const save = useCallback((): Promise<T> => {
    if (!lifetime.active || lifetime.scope !== state.scope || lifetime.id !== state.original.id) {
      return Promise.reject(new DOMException("Save cancelled", "AbortError"));
    }
    if (pendingSave.current?.lifetime === lifetime) return pendingSave.current.promise;
    if (hasConflicts || lifetime.requiresReview) return Promise.reject(new Error("Choose which values to keep before saving."));
    const generation = lifetime.generation;
    const isCurrent = () => lifetime.active && generation === lifetime.generation;
    const previous = state.original;
    const submitted = state.draft;
    const next = options.prepare?.(submitted) ?? submitted;
    const saveId = Symbol("save");

    dispatch({ type: "SAVE_START", saveId });
    const promise = Promise.resolve().then(async () => {
      try {
        if (!isCurrent()) throw new DOMException("Save cancelled", "AbortError");
        options.sync?.(next);
        const persisted = await options.persist(next);
        if (isCurrent()) {
          options.sync?.(persisted);
          dispatch({ type: "SAVE_SUCCESS", value: persisted, submitted, saveId });
        }
        return persisted;
      } catch (error) {
        const message = getErrorMessage(error, options.errorMessage);
        if (!isCurrent()) throw error instanceof Error ? error : new Error(message);
        if (error instanceof EditableConflictError && error.latest.id === previous.id) {
          const latest = error.latest as T;
          options.sync?.(latest);
          const rebased = reconcileEdit(previous, submitted, latest);
          if (canonicalJson(rebased.draft) === canonicalJson(latest)) {
            dispatch({ type: "SAVE_SUCCESS", value: latest, submitted, saveId });
            return latest;
          }
          lifetime.requiresReview = true;
          dispatch({ type: "SAVE_CONFLICT", value: latest, error: message, saveId });
        } else {
          options.sync?.(previous);
          dispatch({ type: "SAVE_ERROR", error: message, saveId });
        }
        throw error instanceof Error ? error : new Error(message);
      } finally {
        if (pendingSave.current?.promise === promise) pendingSave.current = null;
      }
    });
    pendingSave.current = { lifetime, promise };
    return promise;
  }, [hasConflicts, lifetime, options, state.draft, state.original, state.scope]);

  const discard = useCallback(() => dispatch({ type: "DISCARD" }), []);
  const reset = useCallback((value: T) => {
    if (!lifetime.active) return;
    lifetime.generation += 1;
    lifetime.requiresReview = false;
    pendingSave.current = null;
    dispatch({ type: "RESET", value, scope });
  }, [lifetime, scope]);

  return {
    state: { original: state.original, draft: state.draft, isSaving: state.isSaving, error: state.error, isDirty, conflicts: state.conflicts, hasConflicts },
    actions: { updateField, save, discard, reset, resolveConflict },
  };
}
