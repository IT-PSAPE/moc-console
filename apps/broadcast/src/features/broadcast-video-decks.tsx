import { cn } from "@moc/utils/cn"
import { CAPTION_LANGUAGE } from "./caption-track"
import { useBroadcastDecks } from "./use-broadcast-decks"

const deckClassName = "absolute inset-0 size-full object-contain transition-opacity duration-150 motion-reduce:transition-none"

export function BroadcastVideoDecks() {
  const {
    firstCaptionTrack,
    firstSource,
    isFirstActive,
    isSecondActive,
    onFirstEnded,
    onFirstError,
    onSecondEnded,
    onSecondError,
    secondCaptionTrack,
    secondSource,
    setFirstMediaElement,
    setFirstTrack,
    setSecondMediaElement,
    setSecondTrack,
  } = useBroadcastDecks()

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-tertiary group-[:fullscreen]/video:aspect-auto group-[:fullscreen]/video:h-full group-[:fullscreen]/video:rounded-none">
      <video
        ref={setFirstMediaElement}
        aria-hidden={!isFirstActive}
        className={cn(deckClassName, isFirstActive ? "opacity-100" : "opacity-0")}
        crossOrigin={firstCaptionTrack?.crossOrigin}
        playsInline
        preload="auto"
        src={firstSource}
        onEnded={onFirstEnded}
        onError={onFirstError}
      >
        {firstCaptionTrack ? <track key={firstCaptionTrack.key} ref={setFirstTrack} kind="captions" label="Captions" src={firstCaptionTrack.src} srcLang={CAPTION_LANGUAGE} /> : null}
      </video>
      <video
        ref={setSecondMediaElement}
        aria-hidden={!isSecondActive}
        className={cn(deckClassName, isSecondActive ? "opacity-100" : "opacity-0")}
        crossOrigin={secondCaptionTrack?.crossOrigin}
        playsInline
        preload="auto"
        src={secondSource}
        onEnded={onSecondEnded}
        onError={onSecondError}
      >
        {secondCaptionTrack ? <track key={secondCaptionTrack.key} ref={setSecondTrack} kind="captions" label="Captions" src={secondCaptionTrack.src} srcLang={CAPTION_LANGUAGE} /> : null}
      </video>
    </div>
  )
}
