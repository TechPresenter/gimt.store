'use client';

import { Monitor, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { Segmented } from '@/components/admin/design/controls/parts';
import { Form, FormSection, SaveBar } from '@/components/admin/kit/form';
import { Loaded } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import type { BrandLook, MailTemplate, TemplateKey } from '@/types/email';
import { DEVICES, MailFrame, type Device } from '../builder/frame';
import { usePreview } from '../builder/use-preview';
import { MailFormProvider } from '../form/context';
import { MailForm } from '../form/mail-form';
import { prefixed } from './prefixed';

const PATH = '/email/brand';

export function LookForm() {
  const look = useAdminData<BrandLook>(PATH);
  return <Loaded of={look}>{(data) => <Editor look={data} />}</Loaded>;
}

function Editor({ look }: { look: BrandLook }) {
  const schema = useEmailSchema();
  const mayEdit = useAdmin().can('marketing', 'edit');
  const form = useAdminForm<{ look: BrandLook }, BrandLook>({
    initial: { look },
    save: (values) => prefixed('look', adminApi.put<BrandLook>(PATH, { look: values.look })),
    onSaved: (saved) => form.reset({ look: saved }),
    savedMessage: 'Saved. Every mail has this look from now on.',
  });
  const { values } = form;
  const defaults = Object.fromEntries(schema.brand.map((field) => [field.key, field.default]));
  const isFooter = (key: string) => key.startsWith('footer_');
  const sections = [
    { title: 'Top and logo', fields: schema.brand.filter((field) => field.tab !== 'style' && !isFooter(field.key)) },
    { title: 'Colours, font and shapes', fields: schema.brand.filter((field) => field.tab === 'style') },
    { title: 'Bottom of every mail', description: 'The link to unsubscribe is added to offers by itself; the law asks for it.', fields: schema.brand.filter((field) => isFooter(field.key)) },
  ];
  const change = (key: string, value: unknown) => form.set('look', (now) => ({ ...now, [key]: value }));

  return (
    <MailFormProvider disabled={!mayEdit}>
      <Form form={form} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[26rem_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-4">
          {mayEdit && (
            <Card>
              <h2 className="text-base">Ready-made looks</h2>
              <p className="mt-0.5 text-[13px] text-ink-500">Your logo and the lines at the bottom stay as they are.</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {schema.brand_presets.map((preset) => {
                  const { logo, logo_dark, logo_width, logo_align, ...colours } = { ...defaults, ...preset.brand } as BrandLook;
                  const own = Object.fromEntries(Object.entries(colours).filter(([key]) => !isFooter(key)));
                  const isChosen = Object.entries(own).every(([key, value]) => values.look[key as keyof BrandLook] === value);
                  return (
                    <button key={preset.key} type="button" aria-pressed={isChosen} onClick={() => form.set('look', (now) => ({ ...now, ...own }))} className={cn('overflow-hidden rounded-xl border text-left text-[13px] font-medium text-ink-900 transition-colors', isChosen ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line hover:border-brand-300')}>
                      <span aria-hidden className="block p-2.5" style={{ background: colours.page }}>
                        <span className="block overflow-hidden rounded-md border border-black/5" style={{ background: colours.card }}>
                          <span className="block h-3" style={{ background: colours.header_style === 'band' ? `linear-gradient(90deg, ${colours.band_from}, ${colours.band_to})` : colours.card }} />
                          <span className="grid justify-items-center gap-1 p-2">
                            <span className="h-1.5 w-3/5 rounded-full" style={{ background: colours.heading }} />
                            <span className="h-1 w-4/5 rounded-full opacity-50" style={{ background: colours.text }} />
                            <span className="mt-0.5 h-2.5 w-2/5" style={{ background: colours.accent, borderRadius: Math.min(colours.button_radius, 5) }} />
                          </span>
                        </span>
                      </span>
                      <span className="block px-2.5 py-1.5">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
          {sections.map((section) => (
            <FormSection key={section.title} title={section.title} description={section.description}>
              <MailForm fields={section.fields} values={{ ...values.look }} onChange={change} path="look" errors={form.errors} />
            </FormSection>
          ))}
        </div>
        <LookPreview look={values.look} />
        {mayEdit && <div className="contents *:lg:col-span-2"><SaveBar form={form} /></div>}
      </Form>
    </MailFormProvider>
  );
}

function LookPreview({ look }: { look: BrandLook }) {
  const { templates } = useEmailSchema();
  const [key, setKey] = useState<TemplateKey>('order_placed');
  const [device, setDevice] = useState<Device>('desktop');
  const template = useAdminData<MailTemplate>(`/email/templates/${key}`);
  const { preview, error } = usePreview(template.data ? { design: template.data.design, use: { type: 'template', key }, look } : null);
  const problem = error ?? template.error?.message;
  return (
    <Card className="lg:sticky lg:top-24">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <Field label="Preview" hint="A mail of your shop in this look" className="min-w-44 flex-1">
          <Select value={key} onChange={(e) => setKey(e.target.value as TemplateKey)}>
            {templates.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </Select>
        </Field>
        <Segmented label="Show the mail as on a" value={device} onChange={setDevice} options={[{ value: 'desktop', label: 'Computer', icon: <Monitor size={17} /> }, { value: 'phone', label: 'Phone', icon: <Smartphone size={17} /> }]} />
      </div>
      {problem && <Alert tone="error" className="mb-3">{problem}</Alert>}
      <div className="overflow-y-auto rounded-xl border border-line bg-panel max-lg:max-h-[80vh] lg:max-h-[calc(100dvh-14rem)]">
        {preview ? <MailFrame html={preview.html} title="Preview" width={DEVICES[device]} /> : !problem && <Skeleton className="h-[60vh]" />}
      </div>
    </Card>
  );
}
