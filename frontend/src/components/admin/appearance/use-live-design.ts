'use client';

import { useMemo } from 'react';
import { describeChanges, type ChangeGroup } from '@/lib/admin/design/changes';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { DesignVersion, DesignVersionDetail } from '@/types/design';

/** What visitors see now, and in words what the draft changes about it. Null while it loads. */
export function useLiveDesign(): { live: DesignVersionDetail | null; changes: ChangeGroup[] | null } {
  const { schema } = useEditor();
  const doc = useEditorState((state) => state.doc);
  // Publishing makes another version the live one.
  const publishedAt = useEditorState((state) => state.save.publishedAt);
  const { data: versions } = useAdminData<DesignVersion[]>('/design/versions', { at: publishedAt ?? '' });
  const id = versions?.find(({ is_live }) => is_live)?.id;
  const { data: live } = useAdminData<DesignVersionDetail>(id ? `/design/versions/${id}` : null);
  const changes = useMemo(() => live && describeChanges(schema, live.doc, doc), [schema, live, doc]);
  return { live, changes };
}
