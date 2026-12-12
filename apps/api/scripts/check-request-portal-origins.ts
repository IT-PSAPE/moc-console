const publicOrigins = ['https://request.psape.co.za', 'https://moc-request.vercel.app']

function preflight(portal: string, origin: string): Promise<Response> {
  return fetch(`${portal}/api/platform/publicSubmissions`, {
    method: 'OPTIONS',
    headers: {
      Origin: origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,x-moc-workspace',
    },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  })
}

async function checkPortal(origin: string): Promise<string> {
  const response = await preflight(origin, origin)
  if (response.status !== 204 || response.headers.get('access-control-allow-origin') !== origin
    || response.headers.get('access-control-allow-credentials') !== 'true') {
    throw new Error(`${origin} could not use the public submissions API (HTTP ${response.status})`)
  }
  return `${origin} can use the public submissions API`
}

async function checkUnlistedOrigin(): Promise<string> {
  const response = await preflight(publicOrigins[0], 'https://moc-request.vercel.app.example.invalid')
  if (response.status !== 403 || response.headers.has('access-control-allow-origin')) {
    throw new Error(`The public submissions API did not reject an unlisted origin (HTTP ${response.status})`)
  }
  return 'The public submissions API rejected an unlisted origin'
}

const checks = await Promise.allSettled([...publicOrigins.map(checkPortal), checkUnlistedOrigin()])
for (const check of checks) {
  if (check.status === 'fulfilled') console.log(check.value)
  else {
    console.error(check.reason)
    process.exitCode = 1
  }
}
