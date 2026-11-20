// The site-system checker, pinned two ways:
//
//  1. It must not cry wolf. The REAL manifesto template + the REAL parts must come
//     back clean, because a checker with false positives gets switched off.
//  2. It must agree with the ENGINE. For each failure it reports, the same template
//     is rendered through frontend/lib/template-render.ts and asserted to actually
//     misbehave (empty output, dropped tail). A checker that disagrees with the
//     engine either blesses a broken page or blocks a working one — both worse than
//     no checker at all.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

import {
  checkTemplate,
  checkPart,
  checkFieldsJson,
  parseTemplate,
  shapeOfFields,
  CHECKS,
  checkTemplateSafety,
  UNTRUSTED_AUTHOR_CODES,
  POSITIONS,
  WIDGETS,
  siteSystemContract,
  checkSite,
} from "../functions/_lib/site-system.mjs";
import { render } from "../frontend/lib/template-render.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const readJson = (p) => JSON.parse(read(p));

const errors = (ps) => ps.filter((p) => p.level === "error");
const codes = (ps) => ps.map((p) => p.code);

describe("no false positives on the real site", () => {
  test("the manifesto template is clean", () => {
    const problems = checkTemplate({
      name: "manifesto",
      html: read("templates/manifesto/template.html"),
      fields: readJson("templates/manifesto/fields.json"),
    });
    assert.deepEqual(problems, [], `real template reported: ${JSON.stringify(problems, null, 2)}`);
  });

  for (const part of ["header", "footer"]) {
    test(`the ${part} part is clean`, () => {
      const problems = checkPart(part, read(`templates/parts/${part}.html`));
      assert.deepEqual(problems, [], `real part reported: ${JSON.stringify(problems, null, 2)}`);
    });
  }
});

describe("scope resolution mirrors the engine", () => {
  // The manifesto uses {{ body }} and {{ cta }} INSIDE {{#each}} blocks, where they
  // are an item's own fields — a flat name check would call both undeclared. This is
  // the case that makes the checker non-trivial, so it is pinned directly.
  const html = `{{#each steps}}<p>{{ body }}</p>{{/each}}`;
  const fields = {
    name: "t",
    fields: [{ name: "steps", label: "Steps", widget: "list", fields: [{ name: "body", label: "Body", widget: "text" }] }],
  };

  test("an item field is not reported as undeclared", () => {
    assert.deepEqual(checkTemplate({ name: "t", html, fields }), []);
  });

  test("and the engine really does resolve it", () => {
    const out = render(html, { steps: [{ body: "hello" }] });
    assert.match(out, /hello/);
  });

  test("an outer slot still resolves from inside a loop (innermost-out)", () => {
    const t = `{{#each steps}}<p>{{ siteTag }}</p>{{/each}}`;
    const f = {
      name: "t",
      fields: [
        { name: "siteTag", label: "Tag", widget: "string" },
        { name: "steps", label: "Steps", widget: "list", fields: [{ name: "x", label: "X", widget: "string" }] },
      ],
    };
    assert.deepEqual(errors(checkTemplate({ name: "t", html: t, fields: f })), []);
    assert.match(render(t, { siteTag: "OUTER", steps: [{ x: "1" }] }), /OUTER/);
  });
});

describe("catches what silently renders wrong", () => {
  test("a misspelled placeholder is an error, and the engine renders it empty", () => {
    const html = `<h1>{{ headlne }}</h1>`;
    const fields = { name: "t", fields: [{ name: "headline", label: "Headline", widget: "string" }] };
    const problems = checkTemplate({ name: "t", html, fields });
    assert.ok(codes(problems).includes("undeclared-slot"));
    // The engine's behaviour is exactly why this must be caught statically:
    assert.equal(render(html, { headline: "Real headline" }), "<h1></h1>");
  });

  test("{{#each}} over a scalar is an error, and the engine renders nothing", () => {
    const html = `{{#each tags}}<li>{{ label }}</li>{{/each}}`;
    const fields = { name: "t", fields: [{ name: "tags", label: "Tags", widget: "string" }] };
    assert.ok(codes(checkTemplate({ name: "t", html, fields })).includes("each-over-scalar"));
    assert.equal(render(html, { tags: "a,b" }), "");
  });

  test("an unclosed block is an error, and the engine drops the rest of the page", () => {
    const html = `<p>before</p>{{#if flag}}<p>inside</p><footer>after</footer>`;
    const fields = { name: "t", fields: [{ name: "flag", label: "Flag", widget: "boolean" }] };
    assert.ok(codes(checkTemplate({ name: "t", html, fields })).includes("unclosed-block"));
    const out = render(html, { flag: false });
    assert.match(out, /before/);
    assert.doesNotMatch(out, /after/, "the tail really is swallowed");
  });

  test("a loop variable outside a loop is an error", () => {
    const problems = checkTemplate({ name: "t", html: `<p>{{ @number }}</p>`, fields: { name: "t", fields: [] } });
    assert.ok(codes(problems).includes("loop-var-outside-each"));
  });

  test("{{ @index }} inside a loop is fine", () => {
    const fields = { name: "t", fields: [{ name: "rows", label: "Rows", widget: "list", fields: [{ name: "v", label: "V", widget: "string" }] }] };
    assert.deepEqual(errors(checkTemplate({ name: "t", html: `{{#each rows}}{{ @index }}{{ v }}{{/each}}`, fields })), []);
  });

  test("a stray close tag is an error", () => {
    assert.ok(codes(checkTemplate({ name: "t", html: `<p>x</p>{{/each}}`, fields: { name: "t", fields: [] } })).includes("stray-close"));
  });
});

describe("the body slot", () => {
  test("{{{ body }}} without body:true is an error", () => {
    const problems = checkTemplate({ name: "t", html: `<article>{{{ body }}}</article>`, fields: { name: "t", body: false, fields: [] } });
    assert.ok(codes(problems).includes("body-used-undeclared"));
  });

  test("body:true without {{{ body }}} is a warning", () => {
    const problems = checkTemplate({ name: "t", html: `<article>nothing</article>`, fields: { name: "t", body: true, fields: [] }, position: "detail" });
    assert.ok(codes(problems).includes("body-declared-unused"));
    assert.equal(errors(problems).length, 0, "a canvas that goes nowhere is wrong, not fatal");
  });

  test("the matched pair is clean in the detail position", () => {
    assert.deepEqual(checkTemplate({ name: "t", html: `<article>{{{ body }}}</article>`, fields: { name: "t", body: true, fields: [] }, position: "detail" }), []);
  });

  test("a triple-brace on any other slot is an error — it emits unescaped input", () => {
    const problems = checkTemplate({
      name: "t",
      html: `<div>{{{ intro }}}</div>`,
      fields: { name: "t", fields: [{ name: "intro", label: "Intro", widget: "text" }] },
    });
    assert.ok(codes(problems).includes("raw-non-body"));
  });
});

describe("dead inputs", () => {
  test("a declared field the template never uses is a warning", () => {
    const problems = checkTemplate({
      name: "t",
      html: `<h1>{{ headline }}</h1>`,
      fields: {
        name: "t",
        fields: [
          { name: "headline", label: "Headline", widget: "string" },
          { name: "subhead", label: "Subhead", widget: "string" },
        ],
      },
    });
    const unused = problems.filter((p) => p.code === "unused-field");
    assert.equal(unused.length, 1);
    assert.match(unused[0].message, /subhead/);
  });
});

describe("fields.json structure", () => {
  test("an unknown widget is an error", () => {
    assert.ok(codes(checkFieldsJson([{ name: "a", label: "A", widget: "wysiwyg" }], "x")).includes("unknown-widget"));
  });

  test("a select with no options is an error", () => {
    assert.ok(codes(checkFieldsJson([{ name: "a", label: "A", widget: "select" }], "x")).includes("select-without-options"));
  });

  test("duplicate field names are an error", () => {
    const ps = checkFieldsJson(
      [
        { name: "a", label: "A", widget: "string" },
        { name: "a", label: "A again", widget: "string" },
      ],
      "x",
    );
    assert.ok(codes(ps).includes("duplicate-field"));
  });

  test("a folder/name mismatch is an error — a page's preset names the folder", () => {
    const problems = checkTemplate({ name: "events", html: ``, fields: { name: "event-list", fields: [] } });
    assert.ok(codes(problems).includes("template-name-mismatch"));
  });
});

describe("parts are checked against Base.astro's data, not fields.json", () => {
  test("showNav — which the docs wrongly advertise — is reported", () => {
    // docs/authoring-templates.md lists {{#if showNav}}; Base.astro supplies
    // `showSwitcher`. An agent following the doc writes a guard that is false forever.
    const problems = checkPart("header", `{{#if showNav}}<nav>x</nav>{{/if}}`);
    assert.ok(codes(problems).includes("undeclared-slot"));
  });

  test("the real part data resolves", () => {
    const html = `{{ siteName }}{{#each menuHeader}}<a href="{{ url }}">{{ label }}</a>{{/each}}`;
    assert.deepEqual(checkPart("header", html), []);
  });
});

describe("shapeOfFields", () => {
  test("a list of variants exposes the union of every variant's fields plus `type`", () => {
    const shape = shapeOfFields([
      {
        name: "blocks",
        label: "Blocks",
        widget: "list",
        types: [
          { name: "hero", label: "Hero", fields: [{ name: "heading", label: "H", widget: "string" }] },
          { name: "text", label: "Text", fields: [{ name: "body", label: "B", widget: "text" }] },
        ],
      },
    ]);
    const item = shape.children.get("blocks");
    assert.deepEqual([...item.names].sort(), ["body", "heading", "type"]);
  });
});

describe("parseTemplate", () => {
  test("reports every unclosed block", () => {
    const { unclosed } = parseTemplate(`{{#each a}}{{#if b}}`);
    assert.equal(unclosed.length, 2);
  });
});

// The registry is what /site-system.json and the MCP describe_site_system tool serve.
// If it drifts from the codes the checker actually emits, the published contract
// documents a system nobody is running — which is exactly how docs/authoring-templates.md
// came to advertise a `showNav` that never existed.
describe("the published contract matches the enforced one", () => {
  // Both call sites: problem("error", "code", …) in the checker, and the raw
  // {level, code} objects validate-site.mjs pushes for the filesystem-level checks.
  const emitted = () => {
    const found = new Set();
    for (const file of ["functions/_lib/site-system.mjs", "scripts/validate-site.mjs"]) {
      const src = read(file);
      for (const m of src.matchAll(/problem\(\s*"(?:error|warning)",\s*"([a-z-]+)"/g)) found.add(m[1]);
      for (const m of src.matchAll(/code:\s*"([a-z-]+)"/g)) found.add(m[1]);
    }
    return found;
  };

  test("every code the checker can emit is in CHECKS", () => {
    const registered = new Set(CHECKS.map((c) => c.code));
    const missing = [...emitted()].filter((c) => !registered.has(c)).sort();
    assert.deepEqual(missing, [], `emitted but undocumented in CHECKS: ${missing.join(", ")}`);
  });

  test("CHECKS documents no code the checker cannot emit", () => {
    const found = emitted();
    const stale = CHECKS.map((c) => c.code).filter((c) => !found.has(c)).sort();
    assert.deepEqual(stale, [], `documented in CHECKS but never emitted: ${stale.join(", ")}`);
  });

  test("the contract carries the real positions, widgets and codes", () => {
    const c = siteSystemContract();
    assert.deepEqual(
      c.positions.map((p) => p.id).sort(),
      [...POSITIONS].sort(),
      "positions in the contract must be the positions checkTemplate accepts",
    );
    assert.deepEqual([...c.widgets].sort(), [...WIDGETS].sort());
    assert.equal(c.checks.length, CHECKS.length);
    // Serving it means it has to survive JSON — a Set or a Map here would publish `{}`.
    assert.deepEqual(JSON.parse(JSON.stringify(c)), c);
  });
});

// A template is raw markup emitted with `set:html` — nothing sanitizes it, unlike a post
// body. That was fine while the author was a human with repo write access. An agent
// authoring over MCP may be acting on injected input, and the origin it would get JS on
// is the one that serves /admin. These pin BOTH directions, and the second matters more:
// a safety check that fires on ordinary markup is a safety check that gets switched off.
describe("template safety", () => {
  const codesOf = (html) => [...new Set(checkTemplateSafety(html, "t").map((p) => p.code))];
  const refused = (html) => codesOf(html).some((c) => UNTRUSTED_AUTHOR_CODES.has(c));

  const REFUSE = [
    ["a script element", `<script>alert(1)</script>`, "template-executes-js"],
    ["an event handler", `<img src=x onerror=alert(1)>`, "template-executes-js"],
    ["a javascript: URL", `<a href="javascript:alert(1)">x</a>`, "template-executes-js"],
    // The scheme check has to be case-insensitive; a browser's is.
    ["a javascript: URL in mixed case", `<a HREF="JaVaScRiPt:alert(1)">x</a>`, "template-executes-js"],
    // Same-origin framing is the documented sandbox escape — see sanitize.ts.
    ["a same-origin iframe", `<iframe src="/admin/"></iframe>`, "template-embeds-document"],
    ["a script smuggled through srcdoc", `<iframe srcdoc="&lt;script&gt;x()&lt;/script&gt;"></iframe>`, "template-executes-js"],
    ["a meta refresh", `<meta http-equiv="refresh" content="0;url=https://evil.example">`, "template-redirects-visitor"],
    ["a <base> retarget", `<base href="https://evil.example/">`, "template-redirects-visitor"],
    // Two things a regex over the source would miss and a parser does not.
    ["a script inside <svg>", `<svg><script>alert(1)</script></svg>`, "template-executes-js"],
    ["a script after a bogus comment close", `<!-- --!><script>alert(1)</script>`, "template-executes-js"],
  ];

  for (const [name, html, code] of REFUSE) {
    test(`refuses ${name}`, () => {
      assert.ok(codesOf(html).includes(code), `expected ${code}, got: ${codesOf(html).join(", ") || "nothing"}`);
      assert.ok(refused(html), `${name} must be refused from an untrusted author`);
    });
  }

  // Everything a real template is MADE of. A false positive here would refuse an
  // agent's perfectly good work, or fail a human's `check:site --strict`.
  const ALLOW = [
    ["a <style> block", `<style>.card{color:red;background:url(/i.png)}</style>`],
    ["a background-image style attribute", `<div style="background:url(/img/x.png)">a</div>`],
    ["an SVG sprite reference", `<svg><use href="#icon"/></svg>`],
    ["a placeholder in an href", `<a href="{{ url }}">{{ label }}</a>`],
    ["a placeholder inside a loop", `{{#each cards}}<a href="/p/{{slug}}">{{ heading }}</a>{{/each}}`],
    ["a placeholder in an img src", `<img src="{{ image }}" alt="{{ alt }}">`],
    ["the body slot", `<article>{{{ body }}}</article>`],
    // parse5 agrees with a browser here: this is a bogus element named `scr<script`,
    // not a script, so nothing executes. A regex for `<script` would refuse it.
    ["a bogus nested tag name", `<scr<script>ipt>alert(1)</script>`],
  ];

  for (const [name, html] of ALLOW) {
    test(`allows ${name}`, () => {
      assert.deepEqual(checkTemplateSafety(html, "t"), [], `${name} must not be flagged`);
    });
  }

  test("a remote form is reported but NOT refused", () => {
    const html = `<form action="https://forms.example/x"><input name="email"></form>`;
    assert.deepEqual(codesOf(html), ["template-loads-remote"]);
    assert.equal(refused(html), false, "a contact form posting to a form service is ordinary");
  });

  // A same-origin stylesheet or form is not "off this site". La Perle's header and
  // find templates were warned for `/media/site.css`. Everything that can leave the
  // origin, however it is spelled, must still be reported.
  const loadsRemote = (html) => codesOf(html).includes("template-loads-remote");
  const SAME_ORIGIN = [
    ["a root-relative stylesheet", `<link rel="stylesheet" href="/media/site.css">`],
    ["a root-relative form action", `<form action="/api/contact"><input name="email"></form>`],
    ["a form with no action", `<form><input name="q"></form>`],
    ["a placeholder inside a same-origin path", `<link rel="stylesheet" href="/css/{{ theme }}.css">`],
    ["a page-relative stylesheet", `<link rel="stylesheet" href="styles/site.css">`],
  ];
  for (const [name, html] of SAME_ORIGIN) {
    test(`does not report ${name} as remote`, () => assert.equal(loadsRemote(html), false, html));
  }
  const CROSS_ORIGIN = [
    ["an https stylesheet", `<link rel="stylesheet" href="https://fonts.example/x.css">`],
    ["a mixed-case scheme", `<link rel="stylesheet" href="HtTpS://fonts.example/x.css">`],
    ["a protocol-relative URL", `<link rel="stylesheet" href="//evil.example/x.css">`],
    ["leading whitespace and controls", `<link rel="stylesheet" href=" \t\x01//evil.example/x.css">`],
    ["a tab splitting the slashes", `<link rel="stylesheet" href="/\t/evil.example/x.css">`],
    ["a backslash host", `<link rel="stylesheet" href="/\\evil.example/x.css">`],
    ["two backslashes", `<link rel="stylesheet" href="\\\\evil.example/x.css">`],
    ["a data: URL", `<link rel="stylesheet" href="data:text/css,body{display:none}">`],
    ["a javascript: action", `<form action="javascript:alert(1)"></form>`],
    ["a remote form", `<form action="https://forms.example/x"></form>`],
    ["a placeholder deciding the origin", `<link rel="stylesheet" href="{{ url }}">`],
    ["a placeholder as the host", `<link rel="stylesheet" href="//{{ host }}/x.css">`],
    ["a link with no href", `<link rel="stylesheet" imagesrcset="https://evil.example/x.png">`],
    ["a remote formaction inside a local form", `<form action="/ok"><button formaction="https://evil.example/x">Go</button></form>`],
    ["a remote formaction outside the form", `<form id="f" action="/ok"></form><button form="f" FORMACTION="https://evil.example/x">Go</button>`],
    ["a remote formaction on a form with no action", `<form><input type="submit" formaction="//evil.example/x"></form>`],
    ["a local href with a remote imagesrcset", `<link rel="preload" as="image" href="/x.png" imagesrcset="/a.png 1x, https://evil.example/y.png 2x">`],
    ["a local href with a srcset", `<link rel="preload" as="image" href="/x.png" srcset="https://evil.example/y.png">`],
    ["a control character before the placeholder", `<link rel="stylesheet" href="\x01{{ url }}">`],
    ["an encoded control character before the placeholder", `<link rel="stylesheet" href="&#1;{{ url }}">`],
    ["a tab before the placeholder", `<form action="\t{{ url }}"></form>`],
  ];
  for (const [name, html] of CROSS_ORIGIN) {
    test(`reports ${name} as remote`, () => assert.ok(loadsRemote(html), html));
  }

  test("only codes refused from an agent say they are refused", () => {
    const html = `<link rel="stylesheet" href="https://fonts.example/x.css"><a href="about">x</a><script>1</script>`;
    for (const p of checkTemplateSafety(html, "t")) {
      assert.equal(/refused from an agent/.test(p.message), UNTRUSTED_AUTHOR_CODES.has(p.code), p.code);
    }
  });

  test("a relative URL is reported but NOT refused", () => {
    // It cannot reach code or another origin, so refusing it would be a lie about
    // why. It is still reported, because a page at /services/x/ resolves `about`
    // against its OWN directory and nothing else in the system notices the dead link.
    const html = `<a href="about">x</a><img src="images/hero.jpg">`;
    assert.deepEqual(codesOf(html), ["template-relative-url"]);
    assert.equal(refused(html), false);
  });

  test("a protocol-relative URL is still refused", () => {
    // `//host/x` is not relative — it inherits the scheme and reaches another origin.
    assert.ok(refused(`<img src="//evil.example/x.png">`));
  });

  test("a construct hidden inside <template> is refused", () => {
    // parse5 hangs a <template>'s children off `content`, not childNodes, so a walk
    // that follows only childNodes saw an EMPTY element and passed this.
    assert.ok(refused(`<template><script>alert(1)</script></template>`));
    assert.ok(refused(`<template><img src=x onerror=alert(1)></template>`));
  });

  test("a placeholder cannot launder a scheme", () => {
    // The inert substitution must not make `javascript:` look safe.
    assert.ok(refused(`<a href="javascript:{{ x }}">go</a>`));
  });

  test("every refusal code is a code the registry documents", () => {
    const registered = new Set(CHECKS.map((c) => c.code));
    for (const c of UNTRUSTED_AUTHOR_CODES) assert.ok(registered.has(c), `${c} missing from CHECKS`);
  });
});

describe("a designed page has no free body", () => {
  test('a page-position preset with "body": true is an error', () => {
    const problems = checkTemplate({ name: "about", html: `<h1>{{ title }}</h1><article>{{{ body }}}</article>`, fields: { name: "about", body: true, fields: [{ name: "title", label: "Title", widget: "string" }] } });
    assert.ok(errors(problems).some((p) => p.code === "page-body"));
    assert.ok(codes(checkTemplate({ name: "about", html: `<h1>x</h1>`, fields: { name: "about", body: true, fields: [] }, position: "page" })).includes("page-body"));
  });
  test("detail templates keep their body", () => {
    for (const position of ["detail"]) {
      const problems = checkTemplate({ name: "event", html: `<article>{{{ body }}}</article>`, fields: { name: "event", body: true, fields: [] }, position });
      assert.ok(!codes(problems).includes("page-body"));
    }
  });
  test("the published page position no longer offers a body", () => {
    const page = siteSystemContract().positions.find((p) => p.id === "page");
    assert.doesNotMatch(page.note, /Also gets `body`/);
    assert.match(page.note, /page-body/);
  });
});

describe("rich-text fields", () => {
  const rich = (html, fields) => checkTemplate({ name: "t", html, fields: { name: "t", fields } });
  const intro = { name: "intro", label: "Introduction", widget: "richtext" };
  test("richtext is a widget the CMS renders", () => assert.ok(WIDGETS.has("richtext")));
  test("{{{ field }}} on a top-level richtext field is allowed", () => {
    assert.deepEqual(rich(`<section>{{{ intro }}}</section>`, [intro]), []);
    assert.deepEqual(rich(`{{#if intro}}<section>{{{ intro }}}</section>{{/if}}`, [intro]), []);
  });
  test("raw interpolation stays an error for every other field", () => {
    assert.ok(codes(rich(`<div>{{{ intro }}}</div>`, [{ ...intro, widget: "text" }])).includes("raw-non-body"));
    assert.ok(codes(rich(`<div>{{{ intro.x }}}</div>`, [intro])).includes("raw-non-body"));
  });
  test("a richtext field inside a loop is not sanitized, so raw there is an error", () => {
    const problems = rich(`{{#each cards}}<div>{{{ intro }}}</div>{{/each}}`, [intro, { name: "cards", label: "Cards", widget: "list", fields: [{ name: "heading", label: "Heading", widget: "string" }] }]);
    assert.ok(codes(problems).includes("raw-non-body"));
  });
  test("richtext nested in a list or object is an error", () => {
    const ps = checkFieldsJson([{ name: "cards", label: "Cards", widget: "list", fields: [intro] }], "x");
    assert.ok(errors(ps).some((p) => p.code === "richtext-nested"));
    assert.ok(codes(checkFieldsJson([{ name: "box", label: "Box", widget: "object", fields: [intro] }], "x")).includes("richtext-nested"));
  });
});

describe("page-body follows where a template is actually used", () => {
  const site = (files, pagePresets) => checkSite({
    readText: (p) => files[p] ?? null,
    listTemplates: () => [...new Set(Object.keys(files).filter((k) => k.startsWith("templates/")).map((k) => k.split("/")[1]))],
    ...(pagePresets ? { pagePresets: () => pagePresets } : {}),
  });
  const schema = (extra = []) => JSON.stringify([{ kind: "folder", name: "posts", folder: "content/posts", body: "rich", fields: [{ name: "title", widget: "string" }] }, ...extra]);
  const journal = {
    "templates/journal/template.html": "<section>{{{ body }}}{{#each entries}}<h2>{{ title }}</h2>{{/each}}</section>",
    "templates/journal/fields.json": JSON.stringify({ name: "journal", body: true, fields: [], listing: { of: "posts", item: ["title"] } }),
  };
  test("an unrouted listing preset with body:true is a page-body error", async () => {
    const { problems } = await site({ "data/schema.json": schema(), ...journal });
    assert.ok(errors(problems).some((p) => p.code === "page-body"), JSON.stringify(problems));
  });
  const eventFiles = {
    "data/schema.json": schema([{ kind: "folder", name: "events", folder: "content/events", body: "rich", fields: [{ name: "title", widget: "string" }], route: { base: "events", template: "event" } }]),
    "templates/event/template.html": "<h1>{{ title }}</h1>{{{ body }}}",
    "templates/event/fields.json": JSON.stringify({ name: "event", body: true, fields: [{ name: "title", label: "Title", widget: "string" }] }),
  };
  test("a routed detail template keeps its body", async () => {
    const { problems } = await site(eventFiles);
    assert.ok(!codes(problems).includes("page-body"), JSON.stringify(problems));
  });
  test("a detail template that pages also select is checked as a page too", async () => {
    const { problems } = await site(eventFiles, ["event"]);
    assert.ok(errors(problems).some((p) => p.code === "page-body"), JSON.stringify(problems));
    assert.equal(problems.filter((p) => p.code === "page-body").length, 1, "reported once");
  });
});

describe("raw interpolation only in markup", () => {
  for (const tag of ["script", "style", "title", "textarea"]) {
    test(`{{{ }}} inside <${tag}> is refused for body and richtext`, () => {
      const rich = checkTemplate({ name: "t", html: `<${tag}>{{{ intro }}}</${tag}>`, fields: { name: "t", fields: [{ name: "intro", label: "I", widget: "richtext" }] } });
      assert.ok(errors(rich).some((p) => p.code === "raw-unsafe-position"), tag);
      const body = checkTemplate({ name: "t", html: `<${tag} class="x">{{{ body }}}</${tag}>`, fields: { name: "t", body: true, fields: [] }, position: "detail" });
      assert.ok(errors(body).some((p) => p.code === "raw-unsafe-position"), tag);
    });
  }
  test("raw in ordinary markup is still fine", () => {
    assert.deepEqual(checkTemplate({ name: "t", html: `<style>.a{}</style><section>{{{ intro }}}</section>`, fields: { name: "t", fields: [{ name: "intro", label: "I", widget: "richtext" }] } }), []);
  });
});

describe("richtext names cannot shadow engine-supplied names", () => {
  for (const name of ["body", "entries", "latest", "rest", "count", "isEmpty", "url", "slug", "indexUrl", "lanzaProvenance"]) {
    test(`a richtext field named ${name} is refused`, () => {
      assert.ok(codes(checkFieldsJson([{ name, label: "X", widget: "richtext" }], "x")).includes("richtext-reserved"), name);
    });
  }
  test("ordinary names are fine", () => assert.ok(!codes(checkFieldsJson([{ name: "intro", label: "X", widget: "richtext" }], "x")).includes("richtext-reserved")));
});
