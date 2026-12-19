import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { fromHtml } from "hast-util-from-html";
import photos from "../src/data/jimp-generated.json" with { type: "json" };

const paths = new Set();
for (const photo of Object.values(photos)) {
  for (const [file, size] of Object.entries(photo.files)) {
    assert.equal((await stat(`dist/jimp/${file}`)).size, size, file);
    paths.add(`/jimp/${file}`);
  }
}

const cards = new Set();
let count = 0;
let animations = 0;
function visit(node, parent, page) {
  const p = node.properties;
  if (
    node.tagName === "meta" &&
    [p.property, p.name].some(k => ["og:image", "twitter:image"].includes(k))
  ) {
    const url = new URL(p.content);
    assert.match(url.pathname, /\.(jpg|png)$/, page);
    cards.add(url.pathname);
  }
  if (node.tagName === "img" && !p.src?.endsWith(".svg")) {
    assert.equal(parent.tagName, "picture", page);
    const sources = parent.children
      .filter(c => c.tagName === "source")
      .map(c => c.properties);
    const animated = p.src.endsWith(".gif");
    assert.deepEqual(
      sources.map(s => s.type),
      animated
        ? ["image/jxl", "image/avif", "image/webp"]
        : ["image/jxl", "image/avif"],
      page
    );
    assert.ok(
      paths.has(p.src) && (animated || p.src.endsWith(".webp")),
      page + " " + p.src
    );
    assert.ok(typeof p.alt === "string" && p.width > 0 && p.height > 0, page);
    if (animated) {
      animations++;
      assert.ok(
        sources.every(s => s.media === "(prefers-reduced-motion: reduce)"),
        page
      );
    }
    const sets = animated ? sources : [...sources, p];
    for (const [i, part] of sets.entries()) {
      assert.ok(
        part.sizes && part.sizes === sets[0].sizes && part.srcSet,
        page
      );
      const ext = ["jxl", "avif", "webp"][i];
      for (const candidate of part.srcSet.split(",")) {
        const [url, width] = candidate.trim().split(/\s+/);
        assert.ok(
          paths.has(url) && url.endsWith("." + ext),
          `${page} → ${url}`
        );
        assert.equal(width, url.match(/-(\d+)x/)[1] + "w", page);
      }
    }
    count++;
  }
  for (const child of node.children ?? []) visit(child, node, page);
}

const pages = (await readdir("dist", { recursive: true })).filter(name =>
  name.endsWith(".html")
);
for (const page of pages) {
  const html = await readFile(`dist/${page}`, "utf8");
  assert.doesNotMatch(
    html,
    /res\.cloudinary\.com|<(?:jimp|cloudinary)-picture\b/i,
    page
  );
  visit(fromHtml(html), null, page);
}
for (const card of cards) assert.ok((await stat("dist" + card)).size > 0, card);
assert.ok(
  count && cards.size,
  "Missing pictures or social images in production HTML"
);
process.stdout.write(
  `Verified ${count} pictures (${animations} animations), ${cards.size} social cards, ${pages.length} pages and ${paths.size} local files.\n`
);
