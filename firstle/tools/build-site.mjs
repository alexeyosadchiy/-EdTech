import { readFile, mkdir, writeFile, cp, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The no-dependency Worker embeds only an explicit allowlist of public assets.
// Source, tests, the private brief and drawings cannot become HTTP assets.
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const out = resolve(process.argv[2] || resolve(root, '.site-build'));
if (out === root || !out.startsWith(root + '\\') && !out.startsWith(root + '/')) {
  throw new Error('Build destination must be a subdirectory of the game project');
}
const assets = {};
const add = async (path, file, type) => { assets[path] = { body: await readFile(resolve(root, file), 'utf8'), type }; };
await add('/index.html', 'index.html', 'text/html; charset=utf-8');
await add('/style.css', 'style.css', 'text/css; charset=utf-8');
for (const name of await readdir(resolve(root, 'src'))) {
  if (/^[a-z.]+\.js$/.test(name)) await add(`/src/${name}`, `src/${name}`, 'text/javascript; charset=utf-8');
}
for (const name of ['stats.html', 'stats-login.html', 'stats.css', 'stats.js']) {
  const type = name.endsWith('.html') ? 'text/html' : name.endsWith('.css') ? 'text/css' : 'text/javascript';
  await add(`/${name}`, `server/${name}`, `${type}; charset=utf-8`);
}
const worker = await readFile(resolve(root, 'server/worker.js'), 'utf8');
await mkdir(resolve(out, 'server'), { recursive: true });
await mkdir(resolve(out, '.openai/drizzle/meta'), { recursive: true });
try { await cp(resolve(root, '.openai/hosting.json'), resolve(out, '.openai/hosting.json')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
await writeFile(resolve(out, 'server/index.js'), `const ASSETS = ${JSON.stringify(assets)};\n${worker}`);
await cp(resolve(root, 'server/migrations/0000_analytics.sql'), resolve(out, '.openai/drizzle/0000_analytics.sql'));
await writeFile(resolve(out, '.openai/drizzle/meta/_journal.json'), JSON.stringify({ version: '7', dialect: 'sqlite', entries: [
  { idx: 0, version: '6', when: 1795795200000, tag: '0000_analytics', breakpoints: true },
] }, null, 2) + '\n');
console.log(JSON.stringify({ out, publicAssets: Object.keys(assets).length }));
