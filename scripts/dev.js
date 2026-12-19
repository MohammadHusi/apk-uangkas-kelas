const { spawn } = require('child_process');

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';
const npxCmd = isWindows ? 'npx.cmd' : 'npx';

const serverProc = spawn(npmCmd, ['run', 'server:dev'], {
  stdio: 'inherit',
  shell: isWindows,
});

const expoProc = spawn(npxCmd, ['expo', 'start', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: isWindows,
});

function shutdown(signal) {
  if (!serverProc.killed) serverProc.kill(signal);
  if (!expoProc.killed) expoProc.kill(signal);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

serverProc.on('exit', (code) => {
  if (code !== null && code !== 0) {
    console.error(`Backend server berhenti dengan kode ${code}`);
    shutdown('SIGTERM');
    process.exit(code);
  }
});

expoProc.on('exit', (code) => {
  shutdown('SIGTERM');
  process.exit(code ?? 0);
});

