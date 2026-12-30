/**
 * Tells the page how tall a bar at its edge is, as a CSS variable of <html>, so that what stands above or below it makes room.
 * Use as a ref: const BUY_BAR = heightVar('--buy-h'); <div ref={shown ? BUY_BAR : undefined}>. globals.css reads the variables.
 */
export function heightVar(name: '--top-h' | '--buy-h' | '--bar-h') {
  return (element: HTMLElement | null) => {
    if (!element) return;
    const { style } = document.documentElement;
    const observer = new ResizeObserver(() => style.setProperty(name, `${element.offsetHeight}px`));
    observer.observe(element);
    return () => {
      observer.disconnect();
      style.removeProperty(name);
    };
  };
}

/** Bars that hold the button of a page at the lower edge: product, cart and checkout. */
export const BUY_BAR = heightVar('--buy-h');
