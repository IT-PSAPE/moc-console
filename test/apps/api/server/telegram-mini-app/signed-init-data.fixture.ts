import { createHmac } from "node:crypto"

export const FIXTURE_BOT_TOKEN = "123456:FAKE-TEST-TOKEN"

export function signInitData(fields: Record<string, string>, botToken: string = FIXTURE_BOT_TOKEN): string {
  const params = new URLSearchParams(fields)
  const pairs = [...params].map(([key, value]) => `${key}=${value}`).sort()
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest()
  params.set("hash", createHmac("sha256", secret).update(pairs.join("\n")).digest("hex"))
  return params.toString()
}
