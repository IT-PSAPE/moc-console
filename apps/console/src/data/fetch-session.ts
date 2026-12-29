import type { MoCSession } from "@moc/sdk/auth"
import { createHeadStart } from "@/lib/head-start"
import { moc } from "@/lib/moc-client"

export const sessionHeadStart = createHeadStart<MoCSession | null>(() => moc.auth.getSession())
