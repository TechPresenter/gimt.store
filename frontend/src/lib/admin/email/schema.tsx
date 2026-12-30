'use client';

import { createContext, use, type ReactNode } from 'react';
import { Loaded } from '@/components/admin/kit/states';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { EmailSchema } from '@/types/email';

const SchemaContext = createContext<EmailSchema | null>(null);

/** Loads the description of blocks, steps and conditions once for all pages of the e-mail studio. */
export function EmailSchemaProvider({ children }: { children: ReactNode }) {
  const schema = useAdminData<EmailSchema>('/email/schema');
  return <Loaded of={schema}>{(data) => <SchemaContext value={data}>{children}</SchemaContext>}</Loaded>;
}

export function useEmailSchema(): EmailSchema {
  const schema = use(SchemaContext);
  if (!schema) throw new Error('useEmailSchema needs <EmailSchemaProvider>');
  return schema;
}
