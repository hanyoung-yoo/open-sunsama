// An options object, not `true`: Node's EventTarget (used by the tests)
// ignores a bare boolean when removing a listener.
const CAPTURE = { capture: true } as const;

/**
 * Browsers fire a click after the mouseup that ends a drag. It lands on
 * whatever the press and release share, often the day column, which then
 * opens the "새 일정" dialog. Call this when a drag commits: the next
 * click is stopped in the capture phase, before React's root listener
 * sees it, so no onClick runs.
 *
 * The guard ends at that click, at the next press (a new gesture), or
 * after `timeoutMs` if no click comes, such as when the pressed element
 * was removed from the page.
 */
export function swallowNextClick(
  target: EventTarget = document,
  timeoutMs = 400
): () => void {
  const onClick = (e: Event) => {
    e.stopImmediatePropagation();
    e.preventDefault();
    stop();
  };
  const stop = () => {
    clearTimeout(timer);
    target.removeEventListener("click", onClick, CAPTURE);
    target.removeEventListener("mousedown", stop, CAPTURE);
  };
  target.addEventListener("click", onClick, CAPTURE);
  target.addEventListener("mousedown", stop, CAPTURE);
  const timer = setTimeout(stop, timeoutMs);
  return stop;
}
