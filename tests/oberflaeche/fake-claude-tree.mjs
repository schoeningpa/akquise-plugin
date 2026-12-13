// Test stand-in for a Claude whose own subprocesses (tools) live outside Node's job object.
// Starts a detached, long-lived grandchild, runs fake-claude.mjs with the remaining
// arguments on the same stdio and stays alive until it is killed.
//   argv: <pid file> <fake-claude.mjs> ...claude arguments
// The pid file gets {"wrapper", "fake", "grandchild"} as JSON.
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const [pidFile, fake, ...args] = process.argv.slice(2);
const grandchild = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
  detached: true,
  stdio: 'ignore',
  windowsHide: true,
});
grandchild.unref();
const child = spawn(process.execPath, [fake, ...args], { stdio: 'inherit', windowsHide: true });
fs.writeFileSync(pidFile, JSON.stringify({ wrapper: process.pid, fake: child.pid, grandchild: grandchild.pid }));
setInterval(() => {}, 1000);
