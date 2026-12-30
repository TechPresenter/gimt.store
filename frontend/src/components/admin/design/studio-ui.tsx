'use client';

import { createContext, use, type RefObject } from 'react';
import type { DesignPart, DesignVersionDetail, NewSection, Popup } from '@/types/design';
import type { Autosave } from '@/lib/admin/design/autosave';
import type { Target } from '@/lib/admin/design/document';

export type ResetPart = DesignPart;
export type Device = 'desktop' | 'tablet' | 'phone';
export type Dialog =
  | { kind: 'publish' }
  | { kind: 'history' }
  | { kind: 'keys' }
  | { kind: 'new-page' }
  | { kind: 'new-popup' }
  /** Back to the original design of one part. */
  | { kind: 'reset'; part: ResetPart }
  /** Position of the new section on the page. */
  | { kind: 'library'; index: number }
  | { kind: 'save-block'; block: { kind: 'section'; name: string; data: NewSection } | { kind: 'popup'; name: string; data: Omit<Popup, 'id'> } };

/** What is open around the document, in the design studio and in the Appearance section. Nothing of this is saved. */
export interface StudioUi {
  autosave: Autosave;
  /** Leads to the place where a part, or one of its fields, can be changed. */
  show: (target: Target, field: string | null) => void;
  device: Device;
  setDevice: (device: Device) => void;
  /** The preview behaves like the shop: links, menus and sliders work. */
  interactive: boolean;
  setInteractive: (on: boolean) => void;
  dialog: Dialog | null;
  open: (dialog: Dialog) => void;
  close: () => void;
  /** An earlier version shown in the preview instead of the draft. */
  viewing: DesignVersionDetail | null;
  view: (version: DesignVersionDetail | null) => void;
  /** Links of a draft that was brought back which lead nowhere any more, by path; a window tells about them. */
  gone: Record<string, string> | null;
  setGone: (gone: Record<string, string> | null) => void;
  /** Plays the entrance animation of a part in the preview. */
  replay: (target: Target) => void;
  /** The canvas puts its player here. */
  player: RefObject<((target: Target) => void) | null>;
}

export const StudioContext = createContext<StudioUi | null>(null);

export function useStudio(): StudioUi {
  const ui = use(StudioContext);
  if (!ui) throw new Error('useStudio needs a <DesignWorkspace>');
  return ui;
}

export type Panel = 'sections' | 'theme' | 'popups' | 'extras' | 'pages';

/** The panels at both sides of the design studio. */
export interface StudioPanels {
  panel: Panel;
  setPanel: (panel: Panel) => void;
  /** Both sides are hidden. */
  isWide: boolean;
  setWide: (on: boolean) => void;
}

export const PanelsContext = createContext<StudioPanels | null>(null);

export function usePanels(): StudioPanels {
  const panels = use(PanelsContext);
  if (!panels) throw new Error('usePanels is only available in the design studio');
  return panels;
}
