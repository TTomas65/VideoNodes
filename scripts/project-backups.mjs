import { access, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultDirectory = fileURLToPath(new URL('../backups/saves/', import.meta.url));
const presetDirectory = fileURLToPath(new URL('../presets/text/', import.meta.url));
const backupId = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const idPattern = new RegExp(`^${backupId}$`);
const assetPath = new RegExp(`^/(${backupId})/(project\\.json|preset\\.json|preview\\.jpg)$`);
const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

function send(response, status, data, contentType = 'application/json; charset=utf-8') {
  response.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(Buffer.isBuffer(data) ? data : JSON.stringify(data));
}

async function listBackups(directory, isPreset) {
  const directories = await readdir(directory, { withFileTypes: true }).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return [];
  });
  const entries = await Promise.all(directories.filter((entry) => entry.isDirectory() && idPattern.test(entry.name)).map(async ({ name }) => {
    const raw = await readFile(join(directory, name, 'info.json'), 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (!raw) return null;
    try {
      const { title, at, kind } = JSON.parse(raw);
      if (typeof title !== 'string' || !Number.isFinite(at)) return null;
      if (!isPreset) return { id: name, title, at };
      if (kind !== 'style' && kind !== 'card') return null;
      const hidden = await access(join(directory, name, '.hidden')).then(() => true, () => false);
      return { id: name, title, at, kind, hidden };
    } catch {
      return null;
    }
  }));
  return entries.filter(Boolean).sort((a, b) => b.at - a.at);
}

async function handle(request, response, directory, isPreset) {
  if (!loopback.test(request.headers.host ?? '')
    || (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`)
    || (isPreset && !/^(?:::1|(?:::ffff:)?127\.0\.0\.1)$/i.test(request.socket.remoteAddress ?? ''))) {
    send(response, 403, { error: 'A mentési mappa helyben érhető el.' });
    return;
  }
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    send(response, 405, { error: 'A korábbi mentések csak olvashatók.' });
    return;
  }
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/') {
    send(response, 200, { [isPreset ? 'localPresets' : 'localBackups']: true, entries: await listBackups(directory, isPreset) });
    return;
  }
  const asset = assetPath.exec(pathname);
  if (asset && (asset[2] === 'preview.jpg' || asset[2] === (isPreset ? 'preset.json' : 'project.json'))) {
    const [, id, file] = asset;
    const content = await readFile(join(directory, id, file)).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (content) {
      send(response, 200, content, file.endsWith('.jpg') ? 'image/jpeg' : 'application/json; charset=utf-8');
      return;
    }
  }
  send(response, 404, { error: 'Ez a mentés nem található.' });
}

function diskGallery(name, route, directory, isPreset) {
  const configure = (server) => {
    server.middlewares.use(route, (request, response) => {
      handle(request, response, directory, isPreset).catch(() => {
        if (!response.headersSent) send(response, 500, { error: 'A mentési mappa olvasása sikertelen.' });
      });
    });
  };
  return { name, configureServer: configure, configurePreviewServer: configure };
}

export const projectBackups = (directory = defaultDirectory) => diskGallery('videonodes-project-backups', '/api/backups', directory, false);
export const textPresets = (directory = presetDirectory) => diskGallery('videonodes-text-presets', '/api/text-presets', directory, true);
