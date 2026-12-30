'use client';

import { RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { IconButton } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { joinPath } from '@/lib/admin/design/paths';
import { useAskedField } from '@/lib/admin/design/use-asked-field';
import { SchemaForm, useControls } from '../design/controls';
import { errorsInside, isInside } from '../design/controls/schema';
import { Block } from './block';
import { groupAt, type GroupKey } from './cards';
import { useGroup } from './use-group';

interface SettingsCardProps {
  group: GroupKey;
  startsOpen?: boolean;
  /** Above the fields: samples, ready choices. */
  before?: ReactNode;
  after?: ReactNode;
  /** After a change, with the path below the part. */
  onChanged?: (field: string) => void;
  className?: string;
}

/** A group of settings with its switch, and the way back to the original. Nothing while the server does not offer the group. */
export function SettingsCard({ group: key, startsOpen = false, before, after, onChanged, className }: SettingsCardProps) {
  const { group, fields, value, errors, change, isChanged, reset } = useGroup(key);
  const { disabled } = useControls();
  const asked = useAskedField(group.part);
  const isAsked = asked !== null && groupAt(group.part, asked) === key;
  const [isOpen, setOpen] = useState(startsOpen || isAsked);
  const [seen, setSeen] = useState<string | null>(null);
  if (asked !== seen) {
    setSeen(asked);
    if (isAsked) setOpen(true);
  }
  if (!fields.length) return null;

  const show = fields[0]?.key === 'show' && fields[0].type === 'toggle' ? fields[0] : null;
  const isOn = !show || !!value.show;
  const inside = show ? fields.slice(1) : fields;
  /** Some groups are nothing but a switch. */
  const canOpen = isOn && inside.length > 0;
  const set = (field: string, next: unknown) => {
    change(field, next);
    onChanged?.(field);
  };
  const missing = fields.reduce((count, field) => count + errorsInside(errors, joinPath(group.base, field.key)), 0);

  return (
    <Block
      id={key}
      Icon={group.Icon}
      title={group.title}
      text={missing ? <span className="font-semibold text-rose">{missing === 1 ? 'One value has to be corrected' : `${missing} values have to be corrected`}</span> : group.text}
      isOpen={isOpen && canOpen}
      onOpen={canOpen ? setOpen : undefined}
      className={className}
      action={
        <>
          {isChanged && !disabled && isOpen && <IconButton size="sm" label={`${group.title}: back to the original`} icon={<RotateCcw size={16} />} onClick={reset} />}
          {show && (
            <span data-path={joinPath(group.base, 'show')}>
              <Switch
                hideLabel
                label={`${group.title}: ${show.label.toLowerCase()}`}
                checked={isOn}
                disabled={disabled}
                onChange={(on) => {
                  set(joinPath(group.base, 'show'), on);
                  setOpen(on);
                }}
                className="gap-0!"
              />
            </span>
          )}
        </>
      }
    >
      {before}
      <SchemaForm basePath={group.base} fields={inside} value={value} errors={errors} onChange={set} focusPath={isInside(asked, group.base) || !group.base ? asked : null} />
      {after}
    </Block>
  );
}
