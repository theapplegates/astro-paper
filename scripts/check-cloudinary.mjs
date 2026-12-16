import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { fromHtml } from "hast-util-from-html";
import { FORMATS } from "../src/lib/cloudinary-core.mjs";

// Check final HTML too. Raw markup, remote Markdown images and social metadata
// can bypass both the Astro components and the Markdown plugin.
export function checkCloudinary(html, file = "HTML") {
  function checkUrl(url, type) {
    if (!/res\.cloudinary\.com|^cloudinary:/i.test(url)) return;
    const path = url.match(
      /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/([^?#]+)/i
    )?.[1];
    const params = path?.split(/\/v\d+\//)[0].split(/[,/]/) ?? [];
    const formats = params.filter(part => part.startsWith("f_"));
    const format = formats[0]?.slice(2);
    if (
      formats.length !== 1 ||
      !FORMATS.includes(format) ||
      (type && type !== `image/${format}`)
    ) {
      throw new Error(
        `${file}: invalid Cloudinary image format in ${url}. Use <cloudinary-picture> or an explicit ${FORMATS.join(", ")} URL.`
      );
    }
  }

  function checkSrcSet(srcset, type) {
    // Commas inside a Cloudinary transformation belong to the URL.
    for (const entry of srcset?.split(/,\s*(?=https?:\/\/|cloudinary:)/) ??
      []) {
      checkUrl(entry.trim().split(/\s+/)[0], type);
    }
  }

  function visit({ tagName, properties: props, children }) {
    if (tagName === "cloudinary-picture")
      throw new Error(`${file}: unprocessed Cloudinary picture.`);
    if (tagName === "img" || tagName === "source") {
      const type = tagName === "source" ? props.type : undefined;
      if (props.src) checkUrl(props.src, type);
      checkSrcSet(props.srcSet, type);
    } else if (
      tagName === "meta" &&
      /^(og|twitter):image(:url|:secure_url)?$/.test(
        props.property ?? props.name
      )
    ) {
      checkUrl(props.content);
    } else if (tagName === "link" && props.as === "image") {
      checkUrl(props.href);
      checkSrcSet(props.imageSrcSet, props.type);
    }
    children?.forEach(visit);
  }
  if (/res\.cloudinary\.com|cloudinary:|<cloudinary-picture/i.test(html))
    visit(fromHtml(html));
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  for (const file of readdirSync("dist", { recursive: true })) {
    if (file.endsWith(".html"))
      checkCloudinary(readFileSync(resolve("dist", file), "utf8"), file);
  }
}
