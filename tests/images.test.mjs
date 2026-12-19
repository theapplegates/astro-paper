import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import { createJimp } from "@jimp/core";
import { defaultFormats } from "jimp";
import jxl from "@jimp/wasm-jxl";
import avif from "@jimp/wasm-avif";
import webp from "@jimp/wasm-webp";
import { getPictureData, socialImage } from "../src/lib/jimp-picture.mjs";
import photos from "../src/data/jimp-generated.json" with { type: "json" };
import rehypeJimpPicture from "../src/plugins/rehype-jimp-picture.mjs";

test("every generated file decodes at the advertised size without upscaling", async () => {
  const Jimp = createJimp({ formats: [...defaultFormats, jxl, avif, webp] });
  const checked = new Set();
  for (const [key, photo] of Object.entries(photos)) {
    let last = 0;
    for (const v of photo.variants) {
      assert.ok(
        v.width > last && v.width <= photo.width && v.height <= photo.height,
        key
      );
      last = v.width;
      for (const ext of [
        "jxl",
        "avif",
        "webp",
        ...(photo.social === v.path + ".jpg" ? ["jpg"] : []),
      ]) {
        const path = v.path + "." + ext;
        if (checked.has(path)) continue;
        const file = await Jimp.fromBuffer(await readFile("public" + path));
        assert.deepEqual([file.width, file.height], [v.width, v.height], path);
        assert.equal(
          file.mime,
          ext === "jpg" ? "image/jpeg" : "image/" + ext,
          path
        );
        checked.add(path);
      }
    }
  }
});

test("page sources prefer JXL then AVIF, with a responsive WebP fallback", () => {
  const { sources, img } = getPictureData("giscus", { sizes: "162px" });
  assert.deepEqual(
    sources.map(s => s.type),
    ["image/jxl", "image/avif"]
  );
  assert.ok([...sources, img].every(s => s.sizes === "162px"));
  assert.match(img.srcset, /-1534x1534\.webp 1534w$/);
  assert.match(img.src, /\.webp$/);
  assert.match(socialImage("forrest-gump-quote"), /-1200x630\.jpg$/);
  assert.throws(() => socialImage("giscus"), /Register a social/);
  assert.throws(() => getPictureData("unknown"), /Unknown image/);
});

test("only lazy images use auto sizes and explicit hints win", () => {
  assert.match(getPictureData("desk").img.sizes, /^auto, /);
  assert.equal(
    getPictureData("equations", { loading: "eager", sizes: "auto, 631px" }).img
      .sizes,
    "631px"
  );
  assert.equal(
    getPictureData("astropaper-og", { sizes: "751px" }).img.sizes,
    "751px"
  );
});

test("Markdown keeps captions, code, alt text and priority", async () => {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    rehypePlugins: [rehypeJimpPicture],
  });
  const { code } = await processor.render(
    [
      '![A lake](jimp:giscus "Day one")',
      '<figure>\n<jimp-picture src="desk" alt="" loading="eager" fetchpriority="high"></jimp-picture>\n<figcaption>View</figcaption>\n</figure>',
      '`<jimp-picture src="missing" alt="code">`',
    ].join("\n\n")
  );
  assert.equal(code.match(/<picture /g)?.length, 2);
  assert.match(code, /title="Day one"/);
  assert.match(code, /alt="A lake"/);
  assert.match(code, /fetchpriority="high"/i);
  assert.match(code, /<figcaption>View<\/figcaption>/);
  assert.match(code, /<code>.*jimp-picture/);
});

test("MDX rejects missing alt text, expressions and invalid priority", () => {
  const convert = attrs =>
    rehypeJimpPicture()(
      {
        type: "root",
        children: [
          {
            type: "mdxJsxFlowElement",
            name: "jimp-picture",
            attributes: Object.entries({ src: "desk", ...attrs }).map(
              ([name, value]) => ({ type: "mdxJsxAttribute", name, value })
            ),
          },
        ],
      },
      {
        fail(message) {
          throw new Error(message);
        },
      }
    );
  assert.throws(() => convert({}), /alt text/);
  assert.throws(
    () => convert({ alt: { type: "mdxJsxAttributeValueExpression" } }),
    /literal value/
  );
  assert.throws(
    () => convert({ alt: "", fetchpriority: "now" }),
    /fetchpriority/
  );
});

test("GIFs keep motion and supply still images for reduced motion", () => {
  const { img, sources } = getPictureData("portfolio-animation");
  assert.match(img.src, /\.gif$/);
  assert.equal(img.width, 480);
  assert.deepEqual(
    sources.map(s => s.type),
    ["image/jxl", "image/avif", "image/webp"]
  );
  assert.ok(sources.every(s => s.media === "(prefers-reduced-motion: reduce)"));
});
