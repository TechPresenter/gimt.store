'use client';

import type { ComponentProps } from 'react';
import { SlideOver, SlideOverForm } from '@/components/admin/kit/slide-over';
import { Button } from '@/components/ui/button';
import { useAdmin } from '@/lib/admin/session';

type FormPanelProps<T extends object> = ComponentProps<typeof SlideOverForm<T>>;

/** SlideOverForm for staff who may edit; the others see the same fields locked, without Save. */
export function RecordPanel<T extends object>({ resource, ...props }: FormPanelProps<T> & { resource: Parameters<ReturnType<typeof useAdmin>['can']>[0] }) {
  const { can } = useAdmin();
  if (can(resource, 'edit')) return <SlideOverForm {...props} />;
  const { open, onClose, title, description, wide, children } = props;
  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      wide={wide}
      footer={
        <Button variant="outline" className="ml-auto flex" onClick={onClose}>
          Close
        </Button>
      }
    >
      <fieldset disabled className="grid min-w-0 gap-4">
        {children}
      </fieldset>
    </SlideOver>
  );
}
