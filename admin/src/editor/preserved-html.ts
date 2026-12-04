// Offset-based edits leave every byte outside the edited text in the saved source.
import { parseDocument } from "htmlparser2";

type Node = ReturnType<typeof parseDocument>["children"][number];
export interface Passage { start: number; end: number; text: string }
export interface Region { label: string; heading: boolean; passages: Passage[] }

const containers = new Set(["section", "article", "main", "div", "aside", "header", "footer", "ul", "ol", "dl", "blockquote"]);
const inline = new Set(["a", "span", "b", "strong", "em", "i", "u", "s", "sup", "sub", "mark", "small", "code", "q"]);
const prose = /^(p|h[1-6]|li|dt|dd)$/;

export function sourceRegions(html: string): Region[] {
  const root = parseDocument(html, { withStartIndices: true, withEndIndices: true });
  const regions: Region[] = [];
  function visit(node: Node, parent?: Region) {
    if (node.type === "text") {
      if (!node.data.trim() || node.startIndex == null || node.endIndex == null) return;
      const region = parent ?? { label: "Text", heading: false, passages: [] };
      if (!parent) regions.push(region);
      region.passages.push({ start: node.startIndex, end: node.endIndex + 1, text: node.data });
      return;
    }
    if (node.type !== "tag") return;
    const name = node.name;
    if (node.attribs["data-chart"] !== undefined || !(containers.has(name) || prose.test(name) || inline.has(name))) {
      regions.push({ label: node.attribs["data-chart"] ? `Chart · ${node.attribs["data-chart"]}` : `Custom HTML · ${name}`, heading: false, passages: [] });
      return;
    }
    let region = parent;
    if (prose.test(name)) {
      region = { label: name.startsWith("h") ? "Heading" : "Paragraph", heading: name.startsWith("h"), passages: [] };
      regions.push(region);
    }
    for (const child of node.children) visit(child, region);
  }
  for (const child of root.children) visit(child);
  return regions;
}

export function replacePassages(source: string, changes: Map<number, { end: number; text: string }>) {
  let result = "", last = 0;
  for (const [start, change] of [...changes].sort(([a], [b]) => a - b)) {
    result += source.slice(last, start) + change.text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    last = change.end;
  }
  return result + source.slice(last);
}

// Detect silently discarded attributes as well as tags rejected by strict parsing.
// TipTap legitimately adds wrappers (table rows, list paragraphs) and default attrs.
export function losesMarkup(source: string, rendered: string) {
  const parse = (html: string) => {
    const template = document.createElement("template");
    template.innerHTML = html;
    return template.content;
  };
  const before = parse(source), after = parse(rendered);
  const tag = (el: Element) => ({ B: "STRONG", I: "EM" }[el.tagName] ?? el.tagName);
  const output = Array.from(after.querySelectorAll("*"));
  let cursor = 0;
  for (const element of before.querySelectorAll("*")) {
    if (["THEAD","TBODY","TFOOT"].includes(element.tagName) && !element.attributes.length) continue;
    const index = output.findIndex((candidate, i) => i >= cursor && tag(candidate) === tag(element) &&
      Array.from(element.attributes).every(a => candidate.getAttribute(a.name) === a.value));
    if (index < 0) return true;
    cursor = index + 1;
  }
  const normalize = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim();
  return normalize(before.textContent) !== normalize(after.textContent) || source.includes("<!--");
}

// Rebuild the preview from inert template content. Only text, structural tags
// and table dimensions cross into the sandbox, never URLs or event handlers.
export function previewDocument(source: string): string {
  const template = document.createElement("template");
  template.innerHTML = source;
  const allowed = new Set("div section article main header footer aside p h1 h2 h3 h4 h5 h6 strong em b i u s small sup sub blockquote ul ol li dl dt dd table caption thead tbody tfoot tr th td figure figcaption pre code br hr span".split(" "));
  function copy(node: globalThis.Node, parent: ParentNode) {
    if (node.nodeType === 3) {
      parent.append(document.createTextNode(node.textContent ?? ""));
      return;
    }
    if (!(node instanceof Element)) return;
    const name = node.localName;
    if (["script", "style", "template", "iframe", "object", "svg"].includes(name)) return;
    let target = parent;
    if (allowed.has(name)) {
      const el = document.createElement(name);
      if (name === "td" || name === "th") {
        for (const key of ["colspan", "rowspan"]) {
          const size = node.getAttribute(key);
          if (size && /^\d{1,3}$/.test(size)) el.setAttribute(key, size);
        }
      }
      parent.append(el);
      target = el;
    }
    for (const child of node.childNodes) copy(child, target);
  }
  const root = document.createElement("div");
  for (const node of template.content.childNodes) copy(node, root);
  return '<meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;">' + root.innerHTML;
}
