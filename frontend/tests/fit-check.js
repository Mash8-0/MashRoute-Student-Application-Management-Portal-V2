// Browser-side measurement of whether a page fits the screen, shared by the specs (expectNothingClipped) and the capture script.
// Run it with page.evaluate(measureFit); it has no imports, so Playwright can serialize it.
//
// Why it exists: the portal's page shell (<main>) scrolls on its own, so a control that runs a few pixels past the right edge makes the shell
// scroll sideways while the document does not, and the usual `documentElement.scrollWidth - innerWidth` check reports nothing.
//   document : sideways overflow of the document
//   shell    : sideways scrolling inside <main> (only when <main> is a scroller)
//   clipped  : controls, headings, tables and images whose right edge is past the screen and that have no scroller of their own
//              (a tab strip or table inside its own horizontal scroller is fine)
export function measureFit() {
  const scroller = (element) => {
    for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      if (['auto', 'scroll'].includes(getComputedStyle(parent).overflowX) && parent.tagName !== 'MAIN' && parent.scrollWidth > parent.clientWidth + 1) return parent;
    }
    return null;
  };
  const examples = [];
  let clipped = 0;
  for (const element of document.querySelectorAll('button, a, input, select, textarea, [role=radio], [role=tab], [role=button], h1, h2, table, img')) {
    if (element.closest('[aria-hidden=true], [inert]')) continue;
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || getComputedStyle(element).visibility === 'hidden') continue;
    if (box.right > innerWidth + 0.5 && !scroller(element)) {
      clipped++;
      if (examples.length < 5) examples.push(`${element.tagName.toLowerCase()} "${(element.getAttribute('aria-label') || element.textContent || '').trim().slice(0, 30)}" ends at ${Math.round(box.right)} of ${innerWidth}`);
    }
  }
  const main = document.querySelector('main');
  const shell = main && ['auto', 'scroll'].includes(getComputedStyle(main).overflowX) ? main.scrollWidth - main.clientWidth : 0;
  return { document: document.documentElement.scrollWidth - innerWidth, shell, clipped, examples };
}
