import type { Broadcast } from "@moc/types/broadcast/broadcast"
import { BroadcastPlayer } from "./broadcast-player"
import { BroadcastVideoDecks } from "./broadcast-video-decks"

export function VideoBroadcastPlayer({ broadcast }: { broadcast: Broadcast }) {
  return (
    <BroadcastPlayer.Root broadcast={broadcast}>
      <BroadcastPlayer.Stage className="group/video [&:fullscreen]:flex [&:fullscreen]:tablet:flex-col">
        <BroadcastPlayer.Main>
          <BroadcastPlayer.Screen>
            <BroadcastVideoDecks />
          </BroadcastPlayer.Screen>
          <BroadcastPlayer.NowPlaying secondaryAction={<BroadcastPlayer.Captions />} trailingAction={<BroadcastPlayer.Fullscreen />} />
        </BroadcastPlayer.Main>
        <BroadcastPlayer.Queue />
      </BroadcastPlayer.Stage>
    </BroadcastPlayer.Root>
  )
}
