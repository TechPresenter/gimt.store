'use client';

import { ImageUp, Trash2, UserRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { ApiError, errorMessage } from '@/lib/api-client';
import { fileSize } from '@/lib/format';
import type { OwnProfile } from '@/types/security';
import { Avatar } from '../kit/avatar';
import { ChartCard } from '../kit/chart-card';
import { Form, PhoneField, TextField } from '../kit/form';
import { Hint } from '../kit/hint';
import { useProfile } from './profile-frame';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 2 * 1024 ** 2;

export function Personal() {
  const { profile, setProfile } = useProfile();
  const { refresh } = useAdmin();
  /** Name and picture also stand in the bar at the top. */
  const show = (next: OwnProfile) => {
    setProfile(next);
    refresh();
  };
  const form = useAdminForm({
    initial: { name: profile.name, phone: profile.phone ?? '', job_title: profile.job_title ?? '' },
    save: (values, saved) => adminApi.patch<OwnProfile>('/profile', changes(saved, values)),
    savedMessage: 'Saved',
    onSaved: show,
    check: ({ name }): Record<string, string> => (name.trim() ? {} : { name: 'Enter your name.' }),
  });
  const byOthers = <Hint label="Who can change this?" text="A Super Admin changes the e-mail and the role under Settings, Staff." />;

  return (
    <ChartCard title="Personal information" icon={<UserRound />}>
      <Picture profile={profile} onChange={show} />
      <Form form={form} className="mt-5 border-t border-line pt-5">
        <div className="grid gap-4 md:grid-cols-2">
          <TextField form={form} name="name" label="Name" required maxLength={120} autoComplete="name" className="md:col-span-2" />
          <TextField form={form} name="job_title" label="Job title" maxLength={80} autoComplete="organization-title" />
          <PhoneField form={form} name="phone" label="Mobile number" />
          <Field label="E-mail" aside={byOthers}>
            <Input value={profile.email} disabled />
          </Field>
          <Field label="Role" aside={byOthers}>
            <Input value={profile.role_label} disabled />
          </Field>
        </div>
        <div className="mt-5 flex justify-end gap-2.5">
          {form.dirty && (
            <Button variant="outline" onClick={() => form.reset()} disabled={form.saving}>
              Discard
            </Button>
          )}
          <Button type="submit" loading={form.saving} disabled={!form.dirty}>
            Save changes
          </Button>
        </div>
      </Form>
    </ChartCard>
  );
}

function Picture({ profile, onChange }: { profile: OwnProfile; onChange: (profile: OwnProfile) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [work, setWork] = useState<'upload' | 'remove' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: 'upload' | 'remove', action: () => Promise<OwnProfile>, done: string) {
    setWork(kind);
    setError(null);
    try {
      onChange(await action());
      toast.success(done);
    } catch (cause) {
      setError((cause instanceof ApiError && cause.fields.file) || errorMessage(cause));
    } finally {
      setWork(null);
    }
  }

  function upload(file: File | undefined) {
    if (input.current) input.current.value = '';
    if (!file) return;
    if (!TYPES.includes(file.type)) return setError('Choose a JPG, PNG or WebP picture.');
    if (file.size > MAX_BYTES) return setError(`This picture has ${fileSize(file.size)}. The limit is ${fileSize(MAX_BYTES)}.`);
    void run('upload', () => adminApi.upload<OwnProfile>('/profile/avatar', { file }), 'Your picture was changed');
  }

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <Avatar name={profile.name} src={profile.avatar} size={84} />
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2.5">
          <Button variant="outline" size="sm" icon={<ImageUp size={16} />} loading={work === 'upload'} disabled={!!work} onClick={() => input.current?.click()}>
            {profile.avatar ? 'Change picture' : 'Add a picture'}
          </Button>
          {profile.avatar && (
            <Button variant="ghost" size="sm" icon={<Trash2 size={16} />} loading={work === 'remove'} disabled={!!work} onClick={() => void run('remove', () => adminApi.del<OwnProfile>('/profile/avatar'), 'Your picture was removed')}>
              Remove
            </Button>
          )}
        </div>
        <p className="mt-1.5 text-[13px] text-ink-500">JPG, PNG or WebP, up to {fileSize(MAX_BYTES)}</p>
        {error && (
          <p role="alert" className="mt-1 text-[13px] font-medium text-rose">
            {error}
          </p>
        )}
        <input ref={input} type="file" accept={TYPES.join(',')} aria-label="Picture" tabIndex={-1} onChange={(e) => upload(e.target.files?.[0])} className="sr-only" />
      </div>
    </div>
  );
}
