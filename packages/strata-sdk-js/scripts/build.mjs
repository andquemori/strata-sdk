import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const distDir = path.join(pkgRoot, 'dist');
const tmpEsmDir = path.join(pkgRoot, '.tmp-esm');
const tmpCjsDir = path.join(pkgRoot, '.tmp-cjs');

function resolveTscBin() {
  const candidates = [
    path.join(pkgRoot, 'node_modules/.bin/tsc'),
    path.resolve(pkgRoot, '../../node_modules/.bin/tsc'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return 'tsc';
}

const tscBin = resolveTscBin();

fs.rmSync(distDir, { recursive: true, force: true });
fs.rmSync(tmpEsmDir, { recursive: true, force: true });
fs.rmSync(tmpCjsDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

try {
  // 1) Compile ESM + .d.ts
  execFileSync(
    tscBin,
    [
      '-p',
      path.join(pkgRoot, 'tsconfig.json'),
      '--module',
      'ES2022',
      '--declaration',
      'true',
      '--outDir',
      tmpEsmDir,
    ],
    { stdio: 'inherit' }
  );

  // 2) Compile CJS
  execFileSync(
    tscBin,
    [
      '-p',
      path.join(pkgRoot, 'tsconfig.json'),
      '--module',
      'CommonJS',
      '--moduleResolution',
      'Node',
      '--declaration',
      'false',
      '--outDir',
      tmpCjsDir,
    ],
    { stdio: 'inherit' }
  );

  for (const file of fs.readdirSync(tmpEsmDir)) {
    const srcPath = path.join(tmpEsmDir, file);
    if (file.endsWith('.js')) {
      const content = fs
        .readFileSync(srcPath, 'utf8')
        .replace(/(from\s+['"]\.\/[^'"]+)(['"])/g, (full, p1, p2) =>
          p1.endsWith('.mjs') ? full : `${p1}.mjs${p2}`
        )
        .replace(/(export\s+\*\s+from\s+['"]\.\/[^'"]+)(['"])/g, (full, p1, p2) =>
          p1.endsWith('.mjs') ? full : `${p1}.mjs${p2}`
        );
      fs.writeFileSync(path.join(distDir, file.replace(/\.js$/, '.mjs')), content, 'utf8');
    } else if (file.endsWith('.d.ts')) {
      const dtsContent = fs
        .readFileSync(srcPath, 'utf8')
        .replace(/(from\s+['"]\.\/[^'"]+)(['"])/g, (full, p1, p2) =>
          p1.endsWith('.js') ? full : `${p1}.js${p2}`
        );
      fs.writeFileSync(path.join(distDir, file), dtsContent, 'utf8');
    }
  }

  for (const file of fs.readdirSync(tmpCjsDir)) {
    const srcPath = path.join(tmpCjsDir, file);
    if (file.endsWith('.js')) {
      const content = fs
        .readFileSync(srcPath, 'utf8')
        .replace(/require\((['"]\.\/[^'"]+)(['"])\)/g, (full, p1, p2) =>
          p1.endsWith('.cjs') ? full : `require(${p1}.cjs${p2})`
        );
      fs.writeFileSync(path.join(distDir, file.replace(/\.js$/, '.cjs')), content, 'utf8');
    }
  }
} finally {
  fs.rmSync(tmpEsmDir, { recursive: true, force: true });
  fs.rmSync(tmpCjsDir, { recursive: true, force: true });
}
