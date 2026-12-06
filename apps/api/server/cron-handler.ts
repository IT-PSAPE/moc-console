import { createHash, timingSafeEqual } from "node:crypto"
import { headerValue, type ApiRequest, type ApiResponse } from "./http.js"

type CronJobs = Record<string, () => Promise<object>>

function sameSecret(received: string, expected: string): boolean {
  const digest = (value: string) => createHash("sha256").update(value).digest()
  return timingSafeEqual(digest(received), digest(expected))
}

export function createCronHandler(jobs: CronJobs, env: NodeJS.ProcessEnv = process.env) {
  return async function runCron(request: ApiRequest, response: ApiResponse): Promise<void> {
    response.setHeader("Cache-Control", "no-store")
    if (request.method !== "POST") {
      response.setHeader("Allow", "POST")
      response.status(405).json({ error: "Method not allowed" })
      return
    }
    const secret = env.MOC_SUPABASE_CRON_SECRET
    const authorization = headerValue(request.headers, "authorization")
    if (env.MOC_ENABLE_SUPABASE_JOBS !== "true" || !secret || secret.length < 32 ||
        !authorization || !sameSecret(authorization, `Bearer ${secret}`)) {
      response.status(403).json({ error: "Forbidden" })
      return
    }
    const job = request.query?.job
    if (typeof job !== "string" || !Object.hasOwn(jobs, job)) {
      response.status(404).json({ error: "Unknown job" })
      return
    }
    try {
      response.status(200).json({ ok: true, ...await jobs[job]() })
    } catch (error) {
      console.error("MoC scheduled job failed", job, error instanceof Error ? error.name : "UnknownError")
      response.status(500).json({ error: "Scheduled job failed" })
    }
  }
}
