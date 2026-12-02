import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

const server = spawn(process.execPath, ['dist/main.js'], { stdio: 'inherit' });
const port = Number(process.env.PORT ?? 3000);

async function portIsOpen() {
  return new Promise((resolve) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => { socket.end(); resolve(true); });
    socket.once('error', () => resolve(false));
  });
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    if (await portIsOpen()) { ready = true; break; }
    if (server.exitCode !== null) break;
    await delay(500);
  }
  if (!ready) throw new Error('Backend server ishga tushmadi');

  const response = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      username: process.env.SEED_ADMIN_USERNAME ?? 'admin',
      password: process.env.SEED_ADMIN_PASSWORD,
    }),
  });
  if (response.status !== 200) {
    throw new Error(`Seed admin login: HTTP ${response.status}, kutilgan 200`);
  }
  const body = await response.json();
  if (typeof body.accessToken !== 'string' || body.user?.username !== (process.env.SEED_ADMIN_USERNAME ?? 'admin')) {
    throw new Error('Seed admin login javobi noto‘g‘ri');
  }
  console.log('Seed admin bilan HTTP login 200 tekshirildi.');
} finally {
  server.kill();
}
