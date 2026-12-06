// Serve a production build with its deployment headers and no live API proxy.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const app = process.argv[2] ?? 'console';
if (!['console', 'request', 'broadcast', 'property-controls'].includes(app)) throw new Error('Unknown preview app');
const isPropertyFixture = app === 'property-controls';
const root = isPropertyFixture ? resolve('output/property-controls-dist') : resolve('apps', app, 'dist');
const entryFile = isPropertyFixture ? 'test/fixtures/property-controls/index.html' : 'index.html';
const configurationApp = isPropertyFixture ? 'console' : app;
const configuration = JSON.parse(await readFile(resolve('apps', configurationApp, 'vercel.json'), 'utf8'));
const headerRules = (configuration.headers ?? []).map(rule => ({
  pattern: new RegExp(`^${rule.source}$`),
  headers: rule.headers,
}));
const contentTypes = {
  '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};
const port = Number(process.env.MOC_BROWSER_PORT ?? 5188);
await stat(resolve(root, entryFile));
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    for (const { pattern, headers } of headerRules) {
      if (!pattern.test(pathname)) continue;
      for (const { key, value } of headers) response.setHeader(key, value);
    }
    if (pathname.startsWith('/api/')) {
      response.writeHead(503, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: { code: 'fixture_required', message: 'This isolated preview has no live API.' } }));
      return;
    }
    const candidate = resolve(root, `.${pathname}`);
    if (candidate !== root && !candidate.startsWith(`${root}${sep}`)) {
      response.writeHead(404).end();
      return;
    }
    let file = candidate;
    try { if (!(await stat(file)).isFile()) file = resolve(root, entryFile); }
    catch { file = resolve(root, entryFile); }
    response.setHeader('Content-Type', contentTypes[extname(file)] ?? 'application/octet-stream');
    response.end(await readFile(file));
  } catch {
    response.writeHead(500).end('Preview could not read the requested file.');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Isolated ${app} preview: http://127.0.0.1:${port}`));
