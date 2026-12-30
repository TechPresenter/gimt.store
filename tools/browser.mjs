// Shared headless Chrome launcher (uses the installed Chrome; nothing is downloaded).
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const paths = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

// Scripts started at the same time share a few browsers' worth of memory: the others wait for a free slot.
const SLOTS = Number(process.env.BROWSER_SLOTS ?? 2);
const slotFile = (i) => new URL(`../.runtime/browser-${i}.lock`, import.meta.url);

function isFree(file) {
  try {
    process.kill(Number(readFileSync(file, 'utf8')), 0);
    return false;
  } catch (error) {
    // No such file or process. A lock being written at this moment is empty for an instant.
    return error.code !== 'EPERM' && !(existsSync(file) && Date.now() - statSync(file).mtimeMs < 2000);
  }
}

const owner = (file) => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
};

async function takeSlot() {
  mkdirSync(new URL('../.runtime/', import.meta.url), { recursive: true });
  const mine = `${process.pid}`;
  for (;;) {
    for (let i = 0; i < SLOTS; i++) {
      const file = slotFile(i);
      if (!isFree(file)) continue;
      rmSync(file, { force: true });
      try {
        writeFileSync(file, mine, { flag: 'wx' });
      } catch {
        continue; // Another script was faster.
      }
      // Two scripts can find the same abandoned lock; the one that wrote last keeps it.
      await sleep(80);
      // Called when the browser closes and again at the end of the script, when the slot may be someone else's.
      if (owner(file) === mine) return () => owner(file) === mine && rmSync(file, { force: true });
    }
    await sleep(400 + Math.random() * 400);
  }
}

export const BASE = process.env.BASE_URL ?? 'http://localhost:3100';

export async function launch() {
  const free = await takeSlot();
  process.once('exit', free);
  const browser = await chromium.launch({ executablePath: paths.find((p) => existsSync(p)), headless: true }).catch((error) => {
    free();
    throw error;
  });
  browser.once('disconnected', free);
  return browser;
}
