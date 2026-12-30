'use client';

import { Modal } from '@/components/ui/overlay';

const KEYS: [keys: string[], text: string][] = [
  [['Ctrl', 'Z'], 'Undo'],
  [['Ctrl', 'Y'], 'Redo'],
  [['Ctrl', 'S'], 'Save now (happens by itself too)'],
  [['Ctrl', '\\'], 'Hide or show the panels'],
  [['Ctrl', 'D'], 'Duplicate the selected section'],
  [['H'], 'Hide or show the selected section'],
  [['Alt', '↑'], 'Move the section up'],
  [['Alt', '↓'], 'Move the section down'],
  [['Delete'], 'Delete the section'],
  [['Esc'], 'Close the settings'],
];
const TIPS = [
  'Click a part of the preview to open its settings. Double-click a text to write directly in the page.',
  'Drag a section by its dots to another place, or use the arrows on the selected section in the preview.',
  'Every text has a Hindi field. Without one the built-in translation is used, or the English text.',
  'Behaviour decides when a section or popup is visible: dates, phones or computers.',
  '“Try it” switches the preview to a normal shop page with working menus and sliders.',
  'Nothing changes in the shop before you press Publish. Every published design is kept under Earlier versions.',
];

export function KeysDialog(props: { open: boolean; onClose: () => void }) {
  return (
    <Modal {...props} size="lg" title="Tips and shortcuts">
      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <h3 className="text-sm">How it works</h3>
          <ul className="mt-3 grid list-disc gap-2.5 pl-4 text-sm text-ink-600 marker:text-brand-500">
            {TIPS.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm">On the keyboard</h3>
          <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
            {KEYS.map(([keys, text]) => (
              <div key={text} className="contents">
                <dt className="flex gap-1">
                  {keys.map((key) => (
                    <kbd key={key} className="min-w-7 rounded-md border border-line bg-soft px-1.5 py-0.5 text-center font-sans text-xs font-semibold text-ink-900">
                      {key}
                    </kbd>
                  ))}
                </dt>
                <dd className="text-ink-600">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Modal>
  );
}
