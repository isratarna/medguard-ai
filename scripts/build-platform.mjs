import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const apps = [
  { dir: 'medguard-portal', mount: '' },
  { dir: 'medguard-health-profile', mount: 'profile' },
  { dir: 'medguard-ward', mount: 'ward' },
  { dir: 'medguard-ward-dashboard', mount: 'dashboard' },
  { dir: 'medguard-admin-console', mount: 'admin' },
];

for (const app of apps) {
  console.log(`\n=== Building ${app.dir} ===`);
  execFileSync(npmCmd, ['run', 'build'], {
    cwd: path.join(root, app.dir),
    stdio: 'inherit',
    shell: isWin,
  });
}

const outDir = path.join(root, 'dist');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const app of apps) {
  const src = path.join(root, app.dir, 'dist');
  const dest = app.mount ? path.join(outDir, app.mount) : outDir;
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

// GitHub Pages serves one root 404.html for every unknown path, so a deep link such as /medguard-ai/ward/home is
// bounced to its app's index.html with the rest in ?__deep=, and that index.html restores it before the router reads it.
function deepLinkTarget(base, mounts, pathname, rest) {
  const r = pathname.startsWith(base) ? pathname.slice(base.length) : '';
  const a = r.split('/')[0];
  const m = mounts.includes(a) ? `${a}/` : '';
  return `${base}${m}?__deep=${encodeURIComponent(r.slice(m.length) + rest)}`;
}
const base = process.env.VITE_BASE ?? '/';
const mounts = apps.map((a) => a.mount).filter(Boolean);
assert.equal(deepLinkTarget('/m/', ['ward'], '/m/ward/home', '?x=1#h'), '/m/ward/?__deep=home%3Fx%3D1%23h');
assert.equal(deepLinkTarget('/m/', ['ward'], '/m/ward', ''), '/m/ward/?__deep=');
assert.equal(deepLinkTarget('/m/', ['ward'], '/m/nope/x', ''), '/m/?__deep=nope%2Fx');
assert.equal(deepLinkTarget('/', ['admin'], '/admin/hospital', ''), '/admin/?__deep=hospital');

fs.writeFileSync(
  path.join(outDir, '404.html'),
  `<!doctype html><meta charset="utf-8"><title>MedGuard AI</title><script>${deepLinkTarget}
location.replace(deepLinkTarget(${JSON.stringify(base)}, ${JSON.stringify(mounts)}, location.pathname, location.search + location.hash));</script>`,
);
const restore = `<script>(function(){var d=new URLSearchParams(location.search).get('__deep');if(d!==null)history.replaceState(null,'',location.pathname+d)})()</script>`;
for (const app of apps) {
  const idx = path.join(outDir, app.mount, 'index.html');
  fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace('<head>', `<head>${restore}`));
}

console.log('\nUnified MedGuard platform assembled in dist/');
