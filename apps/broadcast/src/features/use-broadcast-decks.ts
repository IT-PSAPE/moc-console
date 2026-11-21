import type { SyntheticEvent } from "react"
import { useBroadcastPlaybackContext } from "./broadcast-playback-provider"

/**
 * Playback runs on two media elements so the next item can preload while the
 * current one plays. Ended and error events only count for the deck that is
 * actually on air — the idle deck fires them while it buffers a preload.
 */
export function useBroadcastDecks() {
  const { state, actions } = useBroadcastPlaybackContext()
  const { activeDeck, deckItems, firstCaptionTrack, secondCaptionTrack } = state
  const { handleMediaEnded, handleMediaError, setFirstMediaElement, setFirstTrack, setSecondMediaElement, setSecondTrack } = actions

  function handleFirstEnded(event: SyntheticEvent<HTMLMediaElement>): void {
    if (activeDeck === 0) handleMediaEnded(event.currentTarget)
  }

  function handleSecondEnded(event: SyntheticEvent<HTMLMediaElement>): void {
    if (activeDeck === 1) handleMediaEnded(event.currentTarget)
  }

  function handleFirstError(event: SyntheticEvent<HTMLMediaElement>): void {
    if (activeDeck === 0) handleMediaError(event.currentTarget)
  }

  function handleSecondError(event: SyntheticEvent<HTMLMediaElement>): void {
    if (activeDeck === 1) handleMediaError(event.currentTarget)
  }

  return {
    firstSource: deckItems[0]?.publicUrl,
    firstCaptionTrack,
    isFirstActive: activeDeck === 0,
    isSecondActive: activeDeck === 1,
    onFirstEnded: handleFirstEnded,
    onFirstError: handleFirstError,
    onSecondEnded: handleSecondEnded,
    onSecondError: handleSecondError,
    secondSource: deckItems[1]?.publicUrl,
    secondCaptionTrack,
    setFirstMediaElement,
    setFirstTrack,
    setSecondMediaElement,
    setSecondTrack,
  }
}
