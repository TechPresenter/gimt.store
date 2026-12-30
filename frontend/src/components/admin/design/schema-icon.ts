import { Shapes } from 'lucide-react';
import { ICONS } from '@/lib/design/icons';

/** Icon of a section type, by its name in the schema. */
export const schemaIcon = (name: string | undefined) => ICONS[name ?? '']?.[0] ?? Shapes;
