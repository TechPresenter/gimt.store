import type { Device, FloatCorner, FloatingItem, FromPreview } from '@/types/design';
import { deviceNow } from '@/lib/design/devices';

type Place = FloatingItem['place'][Device];
const MOVED_PX = 5;
const MAX_PX = 200;

const limit = (value: number) => Math.round(Math.min(MAX_PX, Math.max(0, value)));

/** What a height of globals.css is in pixels just now. */
function heightOf(name: '--head' | '--dock'): number {
  const ruler = document.createElement('div');
  ruler.style.cssText = `position:absolute;visibility:hidden;height:var(${name})`;
  document.body.append(ruler);
  const height = ruler.offsetHeight;
  ruler.remove();
  return height;
}

/** The nearest corner of the window, and the distance from it. */
function placeOf(box: DOMRect): Place {
  const { innerWidth: width, innerHeight: height } = window;
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const side = x < width * 0.36 ? 'left' : x > width * 0.64 ? 'right' : 'center';
  const edge = side === 'center' || y > height * 0.62 ? 'bottom' : y < height * 0.3 ? 'top' : 'middle';
  return {
    corner: `${edge}-${side}` as FloatCorner,
    x: side === 'center' ? 0 : limit(side === 'left' ? box.left : document.documentElement.clientWidth - box.right),
    y: limit(edge === 'top' ? box.top - heightOf('--head') : edge === 'bottom' ? height - box.bottom - heightOf('--dock') : y - height / 2),
  };
}

const PART = '[data-edit^="floating:"]';
const idOf = (part: Element | null | undefined) => (part as HTMLElement | null | undefined)?.dataset.edit?.slice('floating:'.length);

/**
 * Moves a floating button with the pointer. Buttons in one corner stand on top of each other and move together; dropped near
 * another corner, a button goes there alone. Answers whether the pointer has one.
 */
export function dragFloat(event: PointerEvent, placeById: (id: string) => FloatingItem['place'] | undefined, onPlace: (message: Extract<FromPreview, { type: 'design:place' }>) => void): boolean {
  const target = event.target instanceof Element ? event.target.closest(`.floating ${PART}`) : null;
  const stack = target?.closest<HTMLElement>('.floating');
  const id = idOf(target);
  if (!target || !stack || !id || event.button !== 0) return false;
  const item = [...stack.children].find((child) => child.contains(target)) as HTMLElement;
  const device = deviceNow();
  let isMoving = false;

  function onMove({ clientX, clientY }: PointerEvent) {
    const x = clientX - event.clientX;
    const y = clientY - event.clientY;
    if (!isMoving && Math.hypot(x, y) < MOVED_PX) return;
    isMoving = true;
    item.style.translate = `${x}px ${y}px`;
    item.style.transition = 'none';
  }
  function onEnd() {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onEnd);
    window.removeEventListener('pointercancel', onEnd);
    if (!isMoving) return;
    const place = placeOf(item.getBoundingClientRect());
    const first = idOf(stack!.querySelector(PART)) ?? id!;
    const leads = first === id;
    const staysHere = placeById(id!)?.[device].corner === place.corner;
    if (staysHere && !leads) {
      const old = item.getBoundingClientRect();
      item.style.translate = '';
      const rest = item.getBoundingClientRect();
      const moved = stack!.getBoundingClientRect();
      onPlace({ type: 'design:place', id: first, device, place: placeOf(new DOMRect(moved.x + old.x - rest.x, moved.y + old.y - rest.y, moved.width, moved.height)) });
    } else {
      onPlace({ type: 'design:place', id: id!, device, place });
    }
    // The new document draws it at its new place.
    setTimeout(() => {
      item.style.translate = '';
      item.style.transition = '';
    }, 150);
  }
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onEnd);
  window.addEventListener('pointercancel', onEnd);
  return true;
}
