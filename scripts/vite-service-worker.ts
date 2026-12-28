// Builds the service worker for an app: copies its template to /sw.js with the
// build's asset list and an id derived from it. The id changes whenever any
// hashed asset changes, so each deployment gets its own cache and the worker
// file itself differs byte for byte, which is what makes browsers update it.
// Fonts are cached on first use: most visitors only ever need one of the files.
//
// Deliberately no `vite` import, for the same reason as vite-tailscale.ts: this
// file sits above the workspaces that depend on Vite.

import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"

type EmittedFile = { type: "asset"; fileName: string; source: string }
type PluginContext = { emitFile: (file: EmittedFile) => string }

const buildIdMarker = "__BUILD_ID__"
const precacheMarker = "/* @precache */ []"

export function serviceWorker(templatePath: string) {
  return {
    name: "moc-service-worker",
    apply: "build" as const,
    generateBundle(this: PluginContext, _options: unknown, bundle: Record<string, unknown>) {
      const assets = Object.keys(bundle).filter((fileName) => fileName.startsWith("assets/") && !fileName.endsWith(".woff2")).sort().map((fileName) => `/${fileName}`)
      const buildId = createHash("sha256").update(assets.join("\n")).digest("hex").slice(0, 12)
      const source = readFileSync(templatePath, "utf8").replace(buildIdMarker, buildId).replace(precacheMarker, JSON.stringify(assets))
      this.emitFile({ type: "asset", fileName: "sw.js", source })
    },
  }
}
