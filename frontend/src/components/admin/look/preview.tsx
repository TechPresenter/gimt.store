'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { LookOverride } from '@/lib/admin/look/context';
import { lookCss } from '@/lib/admin/look/css';
import { LOOK_STYLE } from '@/lib/admin/look/mine';
import type { AdminLook } from '@/types/appearance';
import { Dashboard } from '../dashboard/dashboard';
import { Segmented } from '../design/controls/parts';
import { ScreenContext } from '../kit/data-table';
import { Sidebar } from '../shell/sidebar';
import { TopBar } from '../shell/top-bar';
import { LoginFrame } from './login-frame';

export type PreviewPage = 'dashboard' | 'login';
const WIDTH = { computer: 1440, phone: 390 } as const;
type Screen = keyof typeof WIDTH;

interface LookPreviewProps {
  look: AdminLook;
  page: PreviewPage;
  onPage: (page: PreviewPage) => void;
}

/** The real dashboard and the login page in a look that is not saved yet. */
export function LookPreview({ look, page, onPage }: LookPreviewProps) {
  const [screen, setScreen] = useState<Screen>('computer');

  return (
    <section aria-label="Preview" className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-2">
        <Segmented label="Page in the preview" value={page} onChange={onPage} options={[{ value: 'dashboard', label: 'Dashboard' }, { value: 'login', label: 'Login page' }]} />
        <Segmented label="Screen of the preview" value={screen} onChange={setScreen} options={[{ value: 'computer', label: 'Computer' }, { value: 'phone', label: 'Phone' }]} className="ml-auto" />
      </div>
      <Screenful width={WIDTH[screen]} look={look}>
        <LookOverride look={look}>{page === 'login' ? <LoginPage look={look} /> : <Panel phone={screen === 'phone'} />}</LookOverride>
      </Screenful>
    </section>
  );
}

const nothing = () => {};

const Panel = ({ phone }: { phone: boolean }) => (
  <div className="flex min-h-dvh bg-panel">
    {!phone && (
      <div className="sticky top-0 h-dvh w-(--side-width) shrink-0">
        <Sidebar path="/admin" />
      </div>
    )}
    <div className="flex min-w-0 flex-1 flex-col">
      <TopBar onSearch={nothing} onToggleMenu={nothing} menuLabel="Menu" path="/admin" />
      <div className="flex-1 px-4 py-5 lg:px-6 lg:py-6">
        <Dashboard />
      </div>
    </div>
  </div>
);

const LoginPage = ({ look }: { look: AdminLook }) => (
  <LoginFrame login={look.login} logo={look.logo}>
    <Card className="sm:p-7!">
      <p className="text-center text-xl font-bold tracking-[-0.01em] text-ink-950">Sign in to the admin panel</p>
      <div className="mt-6 grid gap-4">
        <Field label="E-mail">
          <Input type="email" readOnly value="" />
        </Field>
        <Field label="Password">
          <Input type="password" readOnly value="" />
        </Field>
        <Button size="lg" full>
          Sign in
        </Button>
      </div>
    </Card>
  </LoginFrame>
);

/** A page of its own inside this one, so that breakpoints, sticky bars and the colours of the look work as in a real window. */
function Screenful({ width, look, children }: { width: number; look: AdminLook; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [page, setPage] = useState<Document | null>(null);
  const css = useMemo(() => lookCss(look), [look]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => entry && setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  function open(frame: HTMLIFrameElement) {
    const inner = frame.contentDocument;
    if (!inner) return;
    inner.documentElement.className = document.documentElement.className;
    inner.documentElement.lang = 'en';
    inner.body.className = document.body.className;
    for (const sheet of document.querySelectorAll<HTMLElement>('link[rel=stylesheet], style')) if (sheet.id !== LOOK_STYLE) inner.head.append(inner.importNode(sheet, true));
    inner.head.append(Object.assign(inner.createElement('style'), { id: LOOK_STYLE }));
    setPage(inner);
  }

  useLayoutEffect(() => {
    if (!page) return;
    page.documentElement.dataset.density = look.density;
    const style = page.getElementById(LOOK_STYLE);
    if (style) style.textContent = css;
  }, [page, css, look.density]);

  // A phone is not blown up on a wide screen.
  const scale = size ? Math.min(1, size.width / width) : 1;
  return (
    <div ref={box} className="relative h-[min(72vh,46rem)] overflow-hidden bg-soft xl:h-auto xl:min-h-0 xl:flex-1">
      <iframe
        title="Preview of the admin panel"
        srcDoc="<!doctype html><title>Preview</title>"
        tabIndex={-1}
        onLoad={(e) => open(e.currentTarget)}
        className="absolute top-0 left-1/2 origin-top-left"
        style={{ width, height: (size?.height ?? 600) / scale, transform: `scale(${scale}) translateX(-50%)` }}
      />
      {page ? createPortal(<ScreenContext value={page.defaultView}><div inert>{children}</div></ScreenContext>, page.body) : <Spinner size={30} label="Loading the preview" className="absolute top-1/2 left-1/2 -translate-1/2" />}
    </div>
  );
}
