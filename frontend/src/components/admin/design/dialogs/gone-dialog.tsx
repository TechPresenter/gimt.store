'use client';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { useStudio } from '../studio-ui';
import { FieldLinks } from './field-links';

/** A draft that came back from an earlier time links to categories, collections or brands that are no longer there. */
export function GoneDialog() {
  const { gone, setGone, show } = useStudio();
  const count = Object.keys(gone ?? {}).length;
  const close = () => setGone(null);
  return (
    <Modal open={count > 0} onClose={close} size="sm" title={count === 1 ? 'One link leads nowhere' : `${count} links lead nowhere`} description="This design is from a time when these were still in your shop. Choose something else, or hide these parts, before you publish.">
      <div className="max-h-[50dvh] overflow-y-auto text-sm text-ink-600">
        <FieldLinks
          messages={gone ?? {}}
          onOpen={(target, field) => {
            close();
            show(target, field);
          }}
        />
      </div>
      <Button data-autofocus full variant="outline" onClick={close} className="mt-5">
        I will look at them later
      </Button>
    </Modal>
  );
}
