import { BroadcastFullscreenToggle } from "./broadcast-fullscreen-toggle"
import { BroadcastNowPlaying } from "./broadcast-now-playing"
import { BroadcastCaptions } from "./broadcast-captions"
import { BroadcastPlaybackProvider } from "./broadcast-playback-provider"
import { BroadcastQueue } from "./broadcast-queue"
import { BroadcastMain, BroadcastScreen, BroadcastStage } from "./broadcast-stage"

export const BroadcastPlayer = {
  Captions: BroadcastCaptions,
  Fullscreen: BroadcastFullscreenToggle,
  Main: BroadcastMain,
  NowPlaying: BroadcastNowPlaying,
  Queue: BroadcastQueue,
  Root: BroadcastPlaybackProvider,
  Screen: BroadcastScreen,
  Stage: BroadcastStage,
}
