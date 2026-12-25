// In Arabic, a Latin name, a number or a score such as “3 / 36” gets reordered by the right-to-left text around it.
// These are the runs to wrap in <bdi dir="ltr">: quoted words first, then plain names and numbers.
export const latinRuns =
  /(«[^«»\u0600-\u06ff]*[A-Za-z0-9][^«»\u0600-\u06ff]*»|“[^“”\u0600-\u06ff]*[A-Za-z0-9][^“”\u0600-\u06ff]*”|"[^"\u0600-\u06ff]*[A-Za-z0-9][^"\u0600-\u06ff]*"|[A-Za-z0-9]+(?:[.,]\d+)*(?:[ .'’:/+%-]+[A-Za-z0-9]+)*(?:[%٪])?)/;
// Browsers may break a line after the hyphen in a name such as GPT-4, so titles and the home page keep it in one piece
// with <span class="model-name">.
export const modelNames = /(GPT-\d)/;
/** Wraps those runs in every text node under `root` that is not isolated already. Works on built and live pages. */
export function isolateLatin(root: Element, skip = '') {
  const document = root.ownerDocument, nodes: Text[] = [];
  const collect = (node: Node) => {
    if (node.nodeType === 3) { if (!node.parentElement?.closest(`bdi,time,svg,script,style${skip && `,${skip}`}`)) nodes.push(node as Text); }
    else for (const child of node.childNodes) collect(child);
  };
  collect(root);
  for (const node of nodes) {
    const parts = (node.textContent ?? '').split(latinRuns);
    if (parts.length > 1) node.replaceWith(...parts.map((part, index) => {
      if (index % 2 === 0) return document.createTextNode(part);
      const bdi = document.createElement('bdi');
      bdi.setAttribute('dir', 'ltr');
      bdi.textContent = part;
      return bdi;
    }));
  }
}
