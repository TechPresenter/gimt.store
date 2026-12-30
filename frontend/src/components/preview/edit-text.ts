/** Lets the owner type over a text of the page. Only plain text; the result goes to `onDone`, or null when nothing changed. */
export function editText(element: HTMLElement, raw: string, onDone: (value: string | null) => void): () => void {
  // React keeps its own nodes: they come back untouched, and the next document brings the new text.
  const nodes = [...element.childNodes];
  const isMultiline = getComputedStyle(element).whiteSpace.startsWith('pre');
  const { cssText } = element.style;
  let isDone = false;

  element.replaceChildren(raw);
  element.contentEditable = 'plaintext-only';
  element.style.cssText += ';outline:2px solid #6d28d9;outline-offset:3px;border-radius:3px;cursor:text;user-select:text;min-width:1ch';
  element.focus({ preventScroll: true });
  getSelection()?.selectAllChildren(element);

  function finish(save: boolean) {
    if (isDone) return;
    isDone = true;
    const typed = element.innerText.replaceAll('\u00a0', ' ');
    const value = (isMultiline ? typed : typed.replace(/\s+/g, ' ')).trim();
    element.removeEventListener('keydown', onKeyDown);
    element.removeEventListener('blur', onBlur);
    element.removeAttribute('contenteditable');
    element.style.cssText = cssText;
    element.replaceChildren(...nodes);
    onDone(save && value !== raw ? value : null);
  }
  const onBlur = () => finish(true);
  function onKeyDown(event: KeyboardEvent) {
    // The shortcuts of the editor, such as Delete, stay out of it while typing.
    event.stopPropagation();
    if (event.key === 'Escape') finish(false);
    if (event.key !== 'Enter' || (isMultiline && !event.ctrlKey && !event.metaKey)) return;
    event.preventDefault();
    finish(true);
  }
  element.addEventListener('keydown', onKeyDown);
  element.addEventListener('blur', onBlur);
  return () => finish(false);
}
