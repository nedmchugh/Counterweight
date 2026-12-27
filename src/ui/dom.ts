type Child = Node | string | null | false;

/** A tiny element builder: `on*`, properties and `aria-*`/`data-*`/`role` attributes, then children. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Omit<HTMLElementTagNameMap[K], 'style'>> & Record<string, unknown> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (/^(aria-|data-|role$|style$)/.test(key)) node.setAttribute(key, String(value));
    else Object.assign(node, { [key]: value });
  }
  node.append(...children.filter((c) => c !== null && c !== false));
  return node;
}

let drawings = 0;

/** For drawings written in this code base. Never pass anything a player could have typed. */
export function svg(markup: string, className = ''): SVGSVGElement {
  // The same drawing may be on the page twice, and gradients are found by id.
  const copy = ++drawings;
  const box = document.createElement('template');
  box.innerHTML = markup.trim().replace(/(id="|url\(#)([\w-]+)/g, `$1$2-${copy}`);
  const node = box.content.firstElementChild as SVGSVGElement;
  node.setAttribute('aria-hidden', 'true');
  if (className) node.setAttribute('class', className);
  return node;
}
