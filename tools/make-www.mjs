// Builds www/ from the repository root (GitHub Pages keeps serving the root).
// The iOS project syncs from www/, so the browser and the app bundle run the
// same files. assets/icon/ holds the icon master and the splash, which the iOS
// asset catalog uses and which are not shipped inside the web bundle.
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const www = path.join(root, 'www');
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });

const FILES = [
  'index.html', 'manifest.webmanifest', 'style.css',
  'data.js', 'engine.js', 'i18n.js', 'pro.js', 'app.js',
  'privacy.html', 'english-lexicon-notices.txt',
  'icon-192.png', 'icon-512.png', 'icon-180.png', 'icon-1024.png',
];
for (const file of FILES) {
  const from = path.join(root, file);
  if (!fs.existsSync(from)) throw new Error('missing web file: ' + file);
  fs.copyFileSync(from, path.join(www, file));
}

const count = (p) =>
  fs.statSync(p).isDirectory()
    ? fs.readdirSync(p).reduce((n, f) => n + count(path.join(p, f)), 0)
    : 1;
const bytes = (p) =>
  fs.statSync(p).isDirectory()
    ? fs.readdirSync(p).reduce((n, f) => n + bytes(path.join(p, f)), 0)
    : fs.statSync(p).size;

console.log(`Built www/ for English Puzzle — ${count(www)} files, ${(bytes(www) / 1024).toFixed(0)} KB`);
