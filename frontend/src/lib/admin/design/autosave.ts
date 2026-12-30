import type { DesignDoc, DesignSaved, DesignState } from '@/types/design';
import { ApiError } from '@/lib/api-client';
import { readStored, writeStored } from '@/lib/storage';
import { adminApi } from '../api';
import type { Editor } from './editor';

const DELAY_MS = 900;
const RETRY_MS = [3_000, 8_000, 20_000, 60_000];
const BACKUP_MS = 250;
const LOOK_AGAIN_MS = 15_000;
const BACKUP_KEY = 'gimt_design_unsaved';

/** Work that had not reached the server, kept in this browser until it has. */
export interface Backup {
  user: number;
  revision: number;
  /** ISO time of the last change. */
  at: string;
  doc: DesignDoc;
}

export function readBackup(user: number): Backup | null {
  const backup = readStored<Backup | null>(BACKUP_KEY, null);
  return backup?.user === user && backup.doc ? backup : null;
}
export const dropBackup = () => writeStored(BACKUP_KEY, null);

/** Saves the draft a moment after every change, keeps trying without a connection and notices when somebody else has saved. */
export class Autosave {
  private readonly editor: Editor;
  private readonly user: number;
  private readonly onForeign: (savedBy: string | null) => void;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private backupTimer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private failures = 0;
  private seen: DesignDoc;
  private lookedAt = Date.now();
  private hasBackup = false;

  /** onForeign is called after the newest draft of somebody else was loaded. */
  constructor(editor: Editor, user: number, onForeign: (savedBy: string | null) => void) {
    this.editor = editor;
    this.user = user;
    this.onForeign = onForeign;
    this.seen = editor.state.doc;
  }

  /** Returns the function that stops it; what still waits is sent first. */
  start(): () => void {
    if (!this.editor.canEdit) return () => undefined;
    const unsubscribe = this.editor.subscribe(() => this.onChange());
    const retry = () => void this.save();
    const onShow = () => document.visibilityState === 'visible' && void this.look();
    const onHide = () => this.backUp();
    window.addEventListener('online', retry);
    window.addEventListener('focus', onShow);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('pagehide', onHide);
    this.onChange();
    return () => {
      unsubscribe();
      window.removeEventListener('online', retry);
      window.removeEventListener('focus', onShow);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('pagehide', onHide);
      this.backUp();
      void this.save();
    };
  }

  private onChange(): void {
    const { doc, save } = this.editor.state;
    if (doc === this.seen && save.phase !== 'waiting') return;
    if (doc !== this.seen) {
      this.seen = doc;
      this.failures = 0;
      clearTimeout(this.backupTimer);
      this.backupTimer = setTimeout(() => this.backUp(), BACKUP_MS);
    } else if (this.timer !== undefined || this.running) return;
    this.wait(DELAY_MS);
  }

  private wait(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), ms);
  }

  private backUp(): void {
    clearTimeout(this.backupTimer);
    const { doc, save } = this.editor.state;
    if (save.phase === 'saved') {
      if (this.hasBackup) dropBackup();
      this.hasBackup = false;
      return;
    }
    this.hasBackup = true;
    writeStored(BACKUP_KEY, { user: this.user, revision: save.revision, at: new Date().toISOString(), doc } satisfies Backup);
  }

  /** Sends what is waiting now. True when the server has the document that is on screen. */
  async save(): Promise<boolean> {
    clearTimeout(this.timer);
    this.timer = undefined;
    while (this.running) await this.running;
    const { phase } = this.editor.state.save;
    if (phase !== 'saved' && phase !== 'conflict') await this.send();
    return this.editor.state.save.phase === 'saved';
  }

  /** Asks the server about the document even when nothing waits: the answer lists what is missing before publishing. */
  async check(): Promise<boolean> {
    while (this.running) await this.running;
    if (this.editor.state.save.phase !== 'conflict') await this.send();
    return this.editor.state.save.phase === 'saved';
  }

  private send(): Promise<void> {
    this.running = this.put().finally(() => {
      this.running = null;
      if (this.editor.state.save.phase === 'waiting') this.wait(DELAY_MS);
    });
    return this.running;
  }

  private async put(): Promise<void> {
    const { doc, save } = this.editor.state;
    if (save.phase !== 'saved') this.editor.setSave({ phase: 'saving' });
    try {
      const saved = await adminApi.put<DesignSaved>('/design', { doc, revision: save.revision });
      this.failures = 0;
      this.lookedAt = Date.now();
      this.editor.stored(saved, doc);
      this.backUp();
    } catch (error) {
      this.fail(error, doc);
    }
  }

  private fail(error: unknown, sent: DesignDoc): void {
    const { status, message, fields } = error instanceof ApiError ? error : new ApiError(0, 'network', 'The draft could not be saved.');
    if (status === 409) return this.editor.setSave({ phase: 'conflict', message });
    if (status === 422) return this.editor.setSave({ phase: this.editor.state.doc === sent ? 'refused' : 'waiting', message, errors: fields });
    this.editor.setSave({ phase: 'offline', message });
    // An ended session leads to the login page; the backup brings the work back afterwards.
    if (status !== 401) this.wait(RETRY_MS[Math.min(this.failures++, RETRY_MS.length - 1)] ?? DELAY_MS);
  }

  /** Coming back to this window: shows what was saved from another one. */
  private async look(): Promise<void> {
    if (this.editor.state.save.phase !== 'saved' || Date.now() - this.lookedAt < LOOK_AGAIN_MS) return;
    this.lookedAt = Date.now();
    const state = await adminApi.get<DesignState>('/design', { quiet: true }).catch(() => null);
    const { save } = this.editor.state;
    if (!state || save.phase !== 'saved') return;
    const isNewer = state.revision !== save.revision;
    this.editor.replace(state, 'Changes from another window');
    if (isNewer) this.onForeign(state.saved_by);
  }

  /** After a 409: take the newest draft, or put the one on screen over it. The other one stays in the history of the editor. */
  async settle(keep: 'theirs' | 'mine'): Promise<void> {
    const state = await adminApi.get<DesignState>('/design');
    const { doc, page, target } = this.editor.state;
    this.editor.replace(state, 'Took the newest version');
    if (keep === 'mine') this.editor.apply(doc, { label: 'Kept my version', view: { page, target } });
    this.backUp();
    await this.save();
  }
}
