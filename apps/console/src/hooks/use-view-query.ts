import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";

export function useViewQuery<const T extends string>(views: readonly T[], defaultView: T, queryKey = "view", normalize = false) {
  const [searchParams, setSearchParams] = useSearchParams();
  const candidate = searchParams.get(queryKey);
  const requestedView = views.find((value) => value === candidate);
  const view = requestedView ?? defaultView;

  useEffect(() => {
    if (!normalize || candidate === null || requestedView) return;
    const next = new URLSearchParams(searchParams);
    next.delete(queryKey);
    setSearchParams(next, { replace: true });
  }, [candidate, normalize, queryKey, requestedView, searchParams, setSearchParams]);

  function setView(nextView: string) {
    const nextSearchParams = new URLSearchParams(searchParams);
    if (nextView === defaultView) nextSearchParams.delete(queryKey);
    else nextSearchParams.set(queryKey, nextView);
    setSearchParams(nextSearchParams, { replace: true });
  }

  return [view, setView] as const;
}
