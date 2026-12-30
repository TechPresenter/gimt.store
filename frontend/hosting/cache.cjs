'use strict';
// Next's own store for pages and answers of the API, with one addition: what the panel marked as changed is known to every
// process of the shop, and still after a restart. The hosting ends a quiet process after some minutes and may run two.
const { readFileSync, renameSync, statSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const FileSystemCache = require('next/dist/server/lib/incremental-cache/file-system-cache').default;
const { tagsManifest } = require('next/dist/server/lib/incremental-cache/tags-manifest.external.js');

const FILE = join(__dirname, 'changed.json');
const LOOK_EVERY_MS = 1_000;
let lookedAt = 0;
let version = 0;

const read = () => {
  try {
    return JSON.parse(readFileSync(FILE, 'utf8'));
  } catch {
    return {}; // Nothing was changed yet.
  }
};

/** Takes over what another process has written. */
function look() {
  if (Date.now() - lookedAt < LOOK_EVERY_MS) return;
  lookedAt = Date.now();
  const current = statSync(FILE, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (current === version) return;
  version = current;
  for (const [tag, { stale = 0, expired = 0 }] of Object.entries(read())) {
    const known = tagsManifest.get(tag);
    tagsManifest.set(tag, { stale: Math.max(stale, known?.stale ?? 0), expired: Math.max(expired, known?.expired ?? 0) });
  }
}

module.exports = class SharedCache extends FileSystemCache {
  async get(...args) {
    look();
    return super.get(...args);
  }

  async revalidateTag(tags, durations) {
    await super.revalidateTag(tags, durations);
    const changed = read();
    for (const tag of [tags].flat()) changed[tag] = tagsManifest.get(tag);
    // Renamed, so that nobody reads half a file.
    const draft = `${FILE}.${process.pid}`;
    writeFileSync(draft, JSON.stringify(changed));
    renameSync(draft, FILE);
  }
};
