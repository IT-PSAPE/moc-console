import { useDetailLinkState } from "./use-detail-return";
import { useCallback, useEffect, type RefObject } from "react";
import { useNavigate } from "react-router-dom";
import { useUnsavedNavigationGuard } from "./use-unsaved-navigation-guard";
import { useDrawerCloseGuard } from "@moc/ui/components/overlays/use-drawer-close-guard";

type DrawerEditorGuardOptions = {
  close: () => void;
  discard: () => void;
  href: string;
  isDirty: boolean;
  isDirtyRef?: RefObject<boolean>;
  requestCloseRef?: RefObject<(() => void) | null>;
  save: () => Promise<boolean | void>;
};

export function useDrawerEditorGuard({ close, discard, href, isDirty, isDirtyRef, requestCloseRef, save }: DrawerEditorGuardOptions) {
  const navigate = useNavigate();
  const linkState = useDetailLinkState();
  const guard = useUnsavedNavigationGuard({ isDirty, save, discard });
  const { requestContinue } = guard.actions;

  useEffect(() => {
    if (isDirtyRef) isDirtyRef.current = isDirty;
    return () => { if (isDirtyRef) isDirtyRef.current = false; };
  }, [isDirty, isDirtyRef]);

  const requestClose = useCallback(() => requestContinue(close), [close, requestContinue]);
  useDrawerCloseGuard(requestClose);

  useEffect(() => {
    if (requestCloseRef) requestCloseRef.current = requestClose;
    return () => { if (requestCloseRef) requestCloseRef.current = null; };
  }, [requestClose, requestCloseRef]);

  function navigateFullPage() {
    navigate(href, { state: linkState });
  }

  function openFullPage() {
    requestContinue(navigateFullPage);
  }

  return { state: { isPromptOpen: guard.state.isBlocked }, actions: { cancel: guard.actions.cancel, discardAndClose: guard.actions.discardAndContinue, openFullPage, requestClose, saveAndClose: guard.actions.saveAndContinue } };
}
