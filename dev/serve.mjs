// Serves a build the way a strict host does: in a sandboxed frame from another origin, no workers.
//   node dev/serve.mjs <folder> <port>
// Open http://localhost:<port + 1>. It frames http://localhost:<port>.
import { createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
const [root, port] = [process.argv[2], Number(process.argv[3])];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
createServer((req, res) => {
  const path = normalize(new URL(req.url, 'http://x').pathname);
  const file = join(root, path === '/' ? 'index.html' : path);
  if (!existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': 'private, no-store',
    'referrer-policy': 'no-referrer',
    'content-security-policy': `frame-ancestors http://localhost:${port + 1}; worker-src 'none'`,
  });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1');
createServer((_, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(`<!doctype html><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style>
<iframe src="http://localhost:${port}/" allow="display-capture; microphone; camera; fullscreen; autoplay; clipboard-write"
sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"></iframe>`);
}).listen(port + 1, '127.0.0.1');
