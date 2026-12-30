import type { AdminLook, MyAdminLook } from '@/types/appearance';

/** A person's own choice, kept in the browser as well so that the page opens in it at once. */
export const MINE_KEY = 'gimt_admin_look';
/** ?plain=1 shows the original design in this tab until it is closed: the way back when a look went wrong. */
const PLAIN_KEY = 'gimt_admin_plain';
export const LOOK_STYLE = 'panel-look';

export type Mine = Pick<MyAdminLook, 'density' | 'sidebar_collapsed'>;
export const NOTHING_OF_MINE: Mine = { density: null, sidebar_collapsed: false };

/** Density on <html>, before anything is drawn. The style sheet of the look stands before this script. */
export const lookScript = ({ density }: Pick<AdminLook, 'density'>) =>
  `(()=>{const r=document.documentElement;let d=${JSON.stringify(density)},p=/[?&]plain=1(&|$)/.test(location.search);` +
  `try{if(p)sessionStorage.setItem('${PLAIN_KEY}','1');else p=sessionStorage.getItem('${PLAIN_KEY}')==='1';d=(JSON.parse(localStorage.getItem('${MINE_KEY}'))||{}).density||d}catch{}` +
  `if(p){d='designed';r.dataset.plain='';document.getElementById('${LOOK_STYLE}').media='not all'}r.dataset.density=d})()`;

/** Ends ?plain=1 for this tab. */
export function leavePlain(): void {
  sessionStorage.removeItem(PLAIN_KEY);
  location.assign('/admin');
}
