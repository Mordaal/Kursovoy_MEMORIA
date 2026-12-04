#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

if (!existsSync(viteBin)) {
  console.error('Vite bulunamadı. Önce `npm install` (Windows: `npm.cmd install`) çalıştırın.');
  process.exit(1);
}

const isWin = process.platform === 'win32';
const localPython = path.join(
  root,
  '.venv',
  isWin ? 'Scripts' : 'bin',
  isWin ? 'python.exe' : 'python'
);
const pythonCandidates = [
  ...(existsSync(localPython) ? [localPython] : []),
  ...(isWin ? ['python', 'py'] : ['python3', 'python']),
];

const pythonCmd = pythonCandidates.find(
  (cmd) =>
    spawnSync(cmd, ['-c', 'import uvicorn, fastapi'], {
      cwd: root,
      stdio: 'ignore',
    }).status === 0
);

if (!pythonCmd) {
  console.error(
    'Python API bağımlılıkları bulunamadı. Kurulum: python -m pip install -r backend/requirements.txt'
  );
  process.exit(1);
}

const backendEnv = {
  ...process.env,
  PYTHONPATH: [path.join(root, 'backend'), process.env.PYTHONPATH]
    .filter(Boolean)
    .join(path.delimiter),
};

console.log('API: http://localhost:8000/docs');
console.log('Web arayüzü: http://localhost:3000');

const backend = spawn(
  pythonCmd,
  ['-m', 'uvicorn', 'app.main:app', '--app-dir', 'backend', '--host', '0.0.0.0', '--port', '8000'],
  { cwd: root, env: backendEnv, stdio: 'inherit' }
);

const frontend = spawn(
  process.execPath,
  [viteBin, '--port=3000', '--strictPort', '--host=0.0.0.0'],
  { cwd: root, stdio: 'inherit' }
);

let shuttingDown = false;

function stop(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of [backend, frontend]) {
    try {
      if (child && !child.killed) {
        child.kill();
      }
    } catch {
      // Ignore already-exited child errors on Windows
    }
  }
  process.exit(code);
}

frontend.on('error', (err) => {
  console.error('Frontend başlatılamadı:', err.message);
  stop(1);
});
frontend.on('exit', (code) => stop(code ?? 0));

backend.on('error', (err) => {
  console.error('API başlatılamadı:', err.message);
  stop(1);
});
backend.on('exit', (code) => {
  if (code && !shuttingDown) {
    console.error(`API kapandı (kod ${code}).`);
    stop(code);
  }
});

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
