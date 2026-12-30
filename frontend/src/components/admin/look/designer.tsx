'use client';

import { ChartPie, History, LayoutDashboard, LogIn, Palette, PanelLeft, PanelTop, RotateCcw, Save, SquareRoundCorner, SwatchBook, Type, UserRound } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useLookState } from '@/lib/admin/look/use-look-state';
import { useUnsavedWarning } from '@/lib/admin/use-unsaved-warning';
import { dateTime } from '@/lib/format';
import type { AdminLook, AdminLookState } from '@/types/appearance';
import type { Hex } from '@/types/design';
import { Block } from '../appearance/block';
import { BackgroundEditor } from '../design/controls/background-editor';
import { ColorPicker } from '../design/controls/color-picker';
import { ControlsProvider, useControls } from '../design/controls/context';
import { FontPicker } from '../design/controls/font-picker';
import { ImageField } from '../design/controls/image-field';
import { InlineField, NumberBox, Segmented, Slider } from '../design/controls/parts';
import { useConfirm } from '../kit/confirm';
import { Hint } from '../kit/hint';
import { ErrorState } from '../kit/states';
import { DashboardCards } from './dashboard-cards';
import { LookPresets } from './look-presets';
import { DENSITIES, MyView } from './my-view';
import { LookPreview, type PreviewPage } from './preview';

/** The look of the admin panel: for everybody, with a preview, and each person's own view. Lives inside the Appearance section. */
export function AdminLookDesigner() {
  const look = useLookState();
  if (look.error && !look.state)
    return (
      <Card>
        <ErrorState message={look.error.message} onRetry={look.reload} />
      </Card>
    );
  if (!look.state)
    return (
      <div role="status" aria-label="Loading the look of the panel" className="grid gap-4 xl:grid-cols-[27rem_1fr]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  if (!look.state.can_edit)
    return (
      <Block Icon={UserRound} title="My view" text="A Super Admin chooses the look for everybody." className="max-w-xl">
        <MyView />
      </Block>
    );
  return <Designer {...look} state={look.state} />;
}

/** Names for the question before saving. */
const NAMES = {
  brand: 'main colour', accent: 'second colour', page: 'page colour', sidebar: 'menu', topbar: 'top bar', card: 'cards', button: 'buttons',
  fonts: 'fonts', density: 'spacing', charts: 'colours of charts', motion: 'animations', logo: 'logo', login: 'login page', dashboard: 'dashboard',
} satisfies Partial<Record<keyof AdminLook, string>>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const WHITE: Hex[] = ['#ffffff'];

type Part = 'mine' | 'looks' | 'colors' | 'menu' | 'shapes' | 'fonts' | 'charts' | 'login' | 'dashboard' | 'history';

function Designer({ state, save, restore }: ReturnType<typeof useLookState> & { state: AdminLookState }) {
  const confirm = useConfirm();
  const controls = useControls();
  const [saved, setSaved] = useState(state.look);
  const [draft, setDraft] = useState(state.look);
  const [open, setOpen] = useState<Part | null>('looks');
  const [page, setPage] = useState<PreviewPage>('dashboard');
  // After saving, or going back to an earlier look, the designer continues from there.
  if (saved !== state.look) {
    setSaved(state.look);
    setDraft(state.look);
  }

  const changes = (Object.keys(NAMES) as (keyof typeof NAMES)[]).filter((key) => !same(draft[key], saved[key]));
  const busy = save.pending || restore.pending;
  useUnsavedWarning(changes.length > 0 && !busy);

  const set = <K extends keyof AdminLook>(key: K, value: AdminLook[K]) => setDraft((look) => ({ ...look, [key]: value }));
  const { brand, accent, sidebar, card, button, fonts, login, charts } = draft;
  const value = useMemo(
    () => ({ ...controls, disabled: false, palette: [brand, accent, ...charts.slice(1, 5)], fonts: { ...controls.fonts, heading: fonts.heading, body: fonts.body } }),
    [controls, brand, accent, charts, fonts],
  );

  /** One part is open at a time, and the preview shows the page it is about. */
  const part = (key: Part) => ({
    id: `look-${key}`,
    isOpen: open === key,
    onOpen: (isOpen: boolean) => {
      setOpen(isOpen ? key : null);
      if (isOpen) setPage(key === 'login' ? 'login' : 'dashboard');
    },
  });

  async function saveForAll() {
    const names = changes.map((key) => NAMES[key]);
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
    if (await confirm({ title: 'Change the panel for everybody?', text: `New: ${list}. All colleagues see it with the next page they open. You can go back to the present look under “Earlier looks”.`, confirmLabel: 'Save for everybody' })) await save.run(draft);
  }
  async function goBackTo({ id, saved_at }: AdminLookState['history'][number]) {
    if (await confirm({ title: 'Use this earlier look again?', text: `Everybody in the panel sees the look of ${dateTime(saved_at)} again. The present one stays in this list.${changes.length ? ' Your changes that are not saved are lost.' : ''}`, confirmLabel: 'Use this look' })) await restore.run(id);
  }

  const problem = save.error ?? restore.error;
  return (
    <ControlsProvider value={value}>
      <div className="flex flex-col gap-4">
        <div className="sticky z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 py-2.5 shadow-card max-xl:bottom-2 max-xl:order-last xl:-top-4">
          <p role="status" className="min-w-40 flex-1 text-sm">
            <span className="font-semibold text-ink-900">{changes.length ? 'Not saved yet' : 'Saved'}</span>
            <span className="max-sm:hidden"> · {changes.length ? 'only you see this in the preview' : 'everybody in the panel sees this look'}</span>
          </p>
          <Button variant="ghost" size="sm" icon={<RotateCcw size={16} />} disabled={busy || same(draft, state.standard)} onClick={() => setDraft(state.standard)}>
            Original design
          </Button>
          <Button variant="outline" size="sm" disabled={busy || !changes.length} onClick={() => setDraft(saved)}>
            Undo changes
          </Button>
          <Button size="sm" icon={<Save size={16} />} loading={busy} disabled={!changes.length} onClick={() => void saveForAll()}>
            Save for everybody
          </Button>
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(24rem,29rem)_minmax(0,1fr)]">
          <div className="xl:order-last">
            {/* As high as the room below the tabs and the bar above. */}
            <div className="grid xl:sticky xl:top-14 xl:h-[calc(100dvh-(--spacing(90)))] xl:min-h-72">
              <LookPreview look={draft} page={page} onPage={setPage} />
            </div>
          </div>

          <div className="grid content-start gap-3">
            {problem && (
              <Alert tone="error" title={problem.message}>
                {Object.values(problem.fields ?? {}).join(' ')}
              </Alert>
            )}
            <Block Icon={Palette} title="Ready-made looks" {...part('looks')}>
              <LookPresets presets={state.presets} value={draft} onApply={setDraft} />
              <p className="mt-3 text-[13px]">Your logo, the login page and the order of the dashboard stay as they are.</p>
            </Block>

            <Block Icon={SwatchBook} title="Colours" {...part('colors')}>
              <Stack>
                <InlineField label="Main colour" help="Links, buttons and fields.">
                  <ColorPicker label="Main colour" value={brand} onChange={(hex) => hex && set('brand', hex)} against={WHITE} />
                </InlineField>
                <InlineField label="Second colour" help="Icons, and the chosen entry of the menu.">
                  <ColorPicker label="Second colour" value={accent} onChange={(hex) => hex && set('accent', hex)} against={WHITE} />
                </InlineField>
                <InlineField label="Page behind the cards" help="A light colour. A dark one is lightened until texts on it can be read.">
                  <ColorPicker label="Page behind the cards" value={draft.page} onChange={(hex) => hex && set('page', hex)} />
                </InlineField>
              </Stack>
            </Block>

            <Block Icon={PanelLeft} title="Menu and top bar" {...part('menu')}>
              <Stack>
                <Labelled text="Menu at the left">
                  <Segmented label="Style of the menu" value={sidebar.style} onChange={(style) => set('sidebar', { ...sidebar, style })} options={[{ value: 'gradient', label: 'Two colours' }, { value: 'solid', label: 'One colour' }, { value: 'light', label: 'Light' }, { value: 'image', label: 'Picture' }]} />
                </Labelled>
                {sidebar.style === 'image' && <ImageField label="Picture of the menu" value={sidebar.image} onChange={(image) => set('sidebar', { ...sidebar, image })} nullable cover folder="misc" />}
                {sidebar.style !== 'light' && (
                  <>
                    <InlineField label={sidebar.style === 'gradient' ? 'Colour at the top' : sidebar.style === 'image' ? 'Colour over the picture' : 'Colour'}>
                      <ColorPicker label="Colour of the menu" value={sidebar.from} onChange={(hex) => hex && set('sidebar', { ...sidebar, from: hex })} />
                    </InlineField>
                    {sidebar.style === 'gradient' && (
                      <InlineField label="Colour at the bottom">
                        <ColorPicker label="Colour of the menu at the bottom" value={sidebar.to} onChange={(hex) => hex && set('sidebar', { ...sidebar, to: hex })} />
                      </InlineField>
                    )}
                    <InlineField label="Words and icons" help="When they could not be read, the panel takes white or black instead.">
                      <ColorPicker label="Words of the menu" value={sidebar.text} onChange={(hex) => hex && set('sidebar', { ...sidebar, text: hex })} against={sidebar.style === 'gradient' ? [sidebar.from, sidebar.to] : [sidebar.from]} />
                    </InlineField>
                  </>
                )}
                <Labelled text="Width">
                  <Segmented label="Width of the menu" value={sidebar.width} onChange={(width) => set('sidebar', { ...sidebar, width })} options={[{ value: 'narrow', label: 'Narrow' }, { value: 'designed', label: 'Standard' }, { value: 'wide', label: 'Wide' }]} />
                </Labelled>
                <Switch label="Session time and Log out" checked={sidebar.show_card} onChange={(show_card) => set('sidebar', { ...sidebar, show_card })} />
                <Labelled text="Logo" note="Instead of the name and the book. Best with a transparent ground.">
                  <ImageField label="Logo of the panel" value={draft.logo} onChange={(logo) => set('logo', logo)} nullable emptyLabel="The original logo is shown" folder="misc" />
                </Labelled>
                <Labelled text="Bar at the top">
                  <Segmented label="Bar at the top" value={draft.topbar} onChange={(topbar) => set('topbar', topbar)} options={[{ value: 'white', label: 'White' }, { value: 'brand', label: 'Coloured' }, { value: 'glass', label: 'Glass' }]} />
                </Labelled>
              </Stack>
            </Block>

            <Block Icon={SquareRoundCorner} title="Cards and buttons" {...part('shapes')}>
              <Stack>
                <Amount label="Corners of cards" value={card.radius} max={28} onChange={(radius) => set('card', { ...card, radius })} />
                <Labelled text="Shadow of cards">
                  <Segmented label="Shadow of cards" value={card.shadow} onChange={(shadow) => set('card', { ...card, shadow })} options={[{ value: 'none', label: 'None' }, { value: 'soft', label: 'Soft' }, { value: 'strong', label: 'Strong' }]} />
                </Labelled>
                <Switch label="Border around cards" checked={card.border} onChange={(border) => set('card', { ...card, border })} />
                <Labelled text="Buttons">
                  <Segmented label="Style of buttons" value={button.style} onChange={(style) => set('button', { ...button, style })} options={[{ value: 'gradient', label: 'Colour gradient' }, { value: 'solid', label: 'One colour' }]} />
                </Labelled>
                <Amount label="Corners of buttons" value={button.radius} max={28} onChange={(radius) => set('button', { ...button, radius })} />
                <Switch label="Animations" checked={draft.motion} onChange={(motion) => set('motion', motion)} />
              </Stack>
            </Block>

            <Block Icon={Type} title="Fonts and spacing" {...part('fonts')}>
              <Stack>
                <Labelled text="Headings">
                  <FontPicker label="Font of headings" role="heading" value={fonts.heading} onChange={(heading) => set('fonts', { ...fonts, heading })} />
                </Labelled>
                <Labelled text="Text">
                  <FontPicker label="Font of texts" value={fonts.body} onChange={(body) => set('fonts', { ...fonts, body })} />
                </Labelled>
                <Amount label="Size of letters" unit="%" value={fonts.scale} min={90} max={115} onChange={(scale) => set('fonts', { ...fonts, scale })} />
                <Labelled text="Spacing for everybody" note="Compact shows more rows on a screen. Phones keep the standard, fingers need the room.">
                  <Segmented label="Spacing for everybody" value={draft.density} onChange={(density) => set('density', density)} options={DENSITIES} />
                </Labelled>
              </Stack>
            </Block>

            <Block Icon={ChartPie} title="Charts" {...part('charts')}>
              <ol className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                {CHART_NAMES.map(([at, name]) => (
                  <li key={at} className="flex items-center justify-between gap-2 text-[13px] font-semibold text-ink-900">
                    {name}
                    <ColorPicker compact label={`${name}, colour in charts`} value={charts[at] ?? null} onChange={(hex) => hex && set('charts', charts.with(at, hex))} />
                  </li>
                ))}
              </ol>
            </Block>

            <Block Icon={LogIn} title="Login page" {...part('login')}>
              <Stack>
                <Field label="Name">
                  <Input value={login.title} maxLength={60} onChange={(e) => set('login', { ...login, title: e.target.value })} />
                </Field>
                <Field label="Text">
                  <Textarea value={login.text} maxLength={200} rows={3} onChange={(e) => set('login', { ...login, text: e.target.value })} />
                </Field>
                <Labelled text="Picture">
                  <ImageField label="Picture of the login page" value={login.image} onChange={(image) => set('login', { ...login, image })} nullable emptyLabel="No picture" folder="misc" />
                </Labelled>
                <Labelled text="Behind it" note="Always dark enough for white words.">
                  <BackgroundEditor label="Behind the login page" value={login.background} onChange={(background) => background && set('login', { ...login, background })} />
                </Labelled>
              </Stack>
            </Block>

            <Block Icon={LayoutDashboard} title="Dashboard" {...part('dashboard')}>
              <DashboardCards value={draft.dashboard} onChange={(dashboard) => set('dashboard', dashboard)} />
            </Block>

            <Block Icon={History} title="Earlier looks" {...part('history')}>
              {state.history.length ? (
                <ul className="grid gap-2">
                  {state.history.map((entry, i) => (
                    <li key={entry.id} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
                      <span className="min-w-0 flex-1 text-[13px]">
                        <span className="block font-semibold text-ink-900">{dateTime(entry.saved_at)}</span>
                        {entry.saved_by && <span className="block truncate text-ink-500">{entry.saved_by}</span>}
                      </span>
                      {i === 0 ? (
                        <span className="text-[13px] font-semibold text-mint-ink">In use</span>
                      ) : (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void goBackTo(entry)}>
                          Use again
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm">Nothing yet. Every look you save is kept here. The original design is always in the bar above.</p>
              )}
            </Block>

            <Block Icon={UserRound} title="My view" {...part('mine')}>
              <MyView />
            </Block>
            <p className="flex items-start gap-2 px-1 text-[13px]">
              <PanelTop size={16} aria-hidden className="mt-0.5 shrink-0" />
              <span>
                Something went wrong with a look? The address <code className="font-semibold">/admin/login?plain=1</code> always shows the original design.
              </span>
            </p>
          </div>
        </div>
      </div>
    </ControlsProvider>
  );
}

/** By place in AdminLook.charts. The seventh is a spare one: charts show six groups and put the rest into “Others”. */
const CHART_NAMES: [at: number, name: string][] = [[0, 'First'], [1, 'Second'], [2, 'Third'], [3, 'Fourth'], [4, 'Fifth'], [5, 'Sixth'], [7, 'Others']];

const Stack = ({ children }: { children: ReactNode }) => <div className="grid gap-4">{children}</div>;

const Labelled = ({ text, note, children }: { text: string; note?: string; children: ReactNode }) => (
  <div className="min-w-0">
    <div className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
      <span aria-hidden>{text}</span>
      {note && <Hint label={text} text={note} />}
    </div>
    {children}
  </div>
);

interface AmountProps {
  label: string;
  value: number;
  min?: number;
  max: number;
  unit?: string;
  onChange: (value: number) => void;
}

const Amount = ({ label, value, min = 0, max, unit = 'px', onChange }: AmountProps) => (
  <div>
    <div className="flex items-center justify-between gap-3">
      <span aria-hidden className="text-[13px] font-semibold text-ink-900">{label}</span>
      <NumberBox label={label} unit={unit} min={min} max={max} value={value} onChange={(next) => next !== null && onChange(next)} className="w-18" />
    </div>
    <Slider label={label} valueText={`${value} ${unit}`} min={min} max={max} value={value} onChange={onChange} />
  </div>
);
