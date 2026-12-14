const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');

async function serve(t) {
  const root = path.resolve(__dirname, '../src/renderer/dist');
  const files = new Map();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const name = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
    try {
      const bytes = files.get(name) || await fs.readFile(path.join(root, name));
      res.writeHead(200, { 'Content-Type': mime[path.extname(name)] || 'application/octet-stream' });
      res.end(bytes);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { url: `http://127.0.0.1:${server.address().port}/`, files };
}

module.exports = { serve };
