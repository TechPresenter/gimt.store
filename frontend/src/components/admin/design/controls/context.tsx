'use client';

import { createContext, use, useEffect, type ReactNode } from 'react';
import type { DesignSchema, Hex, ThemeDesign } from '@/types/design';
import type { Device } from './devices';

export interface ControlsValue {
  /** Colours of the theme, offered first by every colour picker. */
  palette: Hex[];
  /** Fonts of the theme: for samples and matching pairs. */
  fonts: ThemeDesign['fonts'];
  /** Hindi by English text. */
  hi: Record<string, string>;
  /** null removes the translation. */
  setHi(english: string, hindi: string | null): void;
  /** Viewers see every value but cannot change it. */
  disabled: boolean;
  /** From GET /admin/design. Section library, popup templates, theme presets and footer columns are built from it. */
  schema: DesignSchema;
  /** Landing pages of the document, offered by the link picker. */
  pages?: { slug: string; title: string }[];
  /** Popups that open by a click, offered by the link picker: selector is "#my-offer". */
  popups?: { name: string; selector: string }[];
  /** Turns the preview to the device whose value is changed. */
  showDevice?(device: Device): void;
}

const ControlsContext = createContext<ControlsValue | null>(null);

export function ControlsProvider({ value, children }: { value: ControlsValue; children: ReactNode }) {
  // A click into the preview frame does not reach this page, so the browser leaves open panels and menus standing.
  useEffect(() => {
    const onBlur = () => document.activeElement instanceof HTMLIFrameElement && document.querySelectorAll<HTMLElement>('[popover=auto]:popover-open').forEach((panel) => panel.hidePopover());
    window.addEventListener('blur', onBlur);
    return () => window.removeEventListener('blur', onBlur);
  }, []);
  return <ControlsContext value={value}>{children}</ControlsContext>;
}

export function useControls(): ControlsValue {
  const value = use(ControlsContext);
  if (!value) throw new Error('Editor controls must be inside <ControlsProvider>');
  return value;
}
