import type { CustomScript } from '@/types/appearance';

/** GET /scripts: `hide_on` already names the pages where private things are typed, `hosts` the host of a file. */
export type ActiveScript = Pick<CustomScript, 'id' | 'kind' | 'code' | 'place' | 'consent' | 'show_on' | 'hide_on' | 'hosts'>;
