/**
 * Whether a swipe up or down on the element could scroll the page, or a box
 * around the element. In an iframe the outer page can't be seen, so it counts
 * as one that scrolls.
 */
export function canPageScroll(element) {
  const { body, documentElement, fullscreenElement } = document;
  const overflows = (node) => node.scrollHeight - node.clientHeight > 1;
  const overflowOf = (node) => getComputedStyle(node).overflowY || 'visible';
  // The page takes its overflow from <html>, or from <body> if <html> sets none.
  // In the first case <body> is a box like any other.
  const pageStyle = overflowOf(documentElement) === 'visible' ? body : documentElement;

  for (let node = element; node; node = node.assignedSlot ?? node.parentElement ?? node.getRootNode().host) {
    const { touchAction } = getComputedStyle(node);
    if (touchAction && !/auto|manipulation|pan-(y|up|down)/.test(touchAction)) return false;
    if (node === pageStyle || node === documentElement) continue;
    if (overflows(node) && /auto|scroll/.test(overflowOf(node))) return true;
    if (node === fullscreenElement) return false;
  }
  if (window.parent !== window && !fullscreenElement) return true;
  return !/hidden|clip/.test(overflowOf(pageStyle)) && overflows(document.scrollingElement ?? documentElement);
}
