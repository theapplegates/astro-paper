Original implementation notes (historical)

Commit f486617
f4866178c48b9340a7ec776baadb476bc120d5fc


Add responsive Cloudinary image pipeline (JXL/AVIF/WebP)
Bring the responsive-image setup over from paulapplegate.com: explicit
JXL, AVIF, and WebP <picture> fallbacks with Cloudinary-analyzed
per-format breakpoint widths, an upload/analysis script, a Markdown/
MDX rehype plugin, and an Astro picture component.

- src/lib/cloudinary-core.mjs + cloudinary.ts: URL, crop, format, and
  breakpoint logic with typed exports
- src/plugins/rehype-cloudinary-picture.mjs: import-free support for
  ![alt](cloudinary:id) and <cloudinary-picture> in .md and .mdx
  (matches the mdxJsxFlowElement node shape MDX produces)
- scripts/cloudinary-breakpoints.mjs + manifest in src/data: signed
  uploads and per-format breakpoint analysis
- tests/cloudinary.test.mjs: 9 contract tests (npm test)
- astro.config.mjs: plugin registration; package.json: scripts and
  hast-util-from-html / @astrojs/markdown-remark (Astro 7 needs the
  latter for legacy unified rehype plugins)
- .env.example, CLOUDINARY.md, README pointer, .cloudinary-picture CSS
- First uploaded image (queensland) rendered in the harbour post

Co-Authored-By: Claude Code <noreply@anthropic.com>


# Responsive images: JXL → AVIF → WebP

All displayed Cloudinary photos use this order, with a responsive `srcset` for each format:

1. `<source type="image/jxl">` — explicit `f_jxl` URLs.
2. `<source type="image/avif">` — explicit `f_avif` URLs.
3. `<source type="image/webp">` — explicit `f_webp` URLs.
4. `<img>` — WebP `src` and WebP `srcset` as the final fallback.

The format is always explicit. `q_auto` controls quality only. The browser chooses the first supported format, then an appropriate candidate width using `sizes` and display density. It does not download all three formats. A failed image request does not cause `<picture>` to retry the next format.

The animated portfolio example uses AVIF and WebP with `fl_awebp`. Cloudinary returned a single frame for JXL and rejected the full 600px animation. The manifest marks this asset with `"animated": true` and lists the verified widths of 320px and 480px for both formats. Keep these limits when editing this example. See [Cloudinary’s animation guide](https://cloudinary.com/documentation/animated_images#converting_an_existing_animated_image_to_other_animated_formats).

## Complete workflow

1. Use the Node version in `.nvmrc` and run `npm ci`. Existing posts build without credentials. Steps 2–5 cover adding a new photo.

2. Create `.env.local` in the project root with:

   ```dotenv
   PUBLIC_CLOUDINARY_CLOUD_NAME=paulapplegate-com
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret
   ```

   If you already have a `.env`, you can keep it. The uploader loads `.env`, then `.env.local`; values already in the terminal environment take priority. Only the cloud name has a `PUBLIC_` prefix. Both environment files are ignored by Git. The build and the browser do not need the key or secret.

3. Put a photograph in `src/images/blog/`, creating that folder if needed. For example, `src/images/blog/photo.jpg`.

4. Upload it and generate responsive breakpoints:

   ```bash
   npm run cloudinary:breakpoints -- "src/images/blog/photo.jpg" --alt="Describe your photo"
   ```

   This uploads as public ID `images/blog/photo`, asks Cloudinary to analyze **each format separately**, and saves its returned widths in `src/data/cloudinary-images.json`. No Sharp conversion is used. Cloudinary retains the generated breakpoint variants; this uses your Cloudinary transformation/storage allowance. Run uploads one at a time, including in batch loops.

5. Copy the `<cloudinary-picture ...></cloudinary-picture>` snippet printed by the command into a Markdown or MDX post under `src/content/posts/`. Keep a blank line before and after it. **No import and no MDX conversion are needed.** Restart the dev server after generating a new manifest entry if it is already running.

   Once an image is in the manifest, this shorter Markdown form also works:

   ```markdown
   ![Describe your photo](cloudinary:images/blog/photo)
   ```

   That shorthand uses the configured default cloud. The printed HTML snippet includes the specific cloud name, dimensions, and sizes explicitly.

6. Preview and verify:

   ```bash
   npm test
   npm run build
   npm run dev
   ```

   The build checks Cloudinary URLs in generated image tags, preloads and social metadata. If it flags a direct or proxied image, use the custom tag with the original public ID and cloud name.

   Commit the post and `src/data/cloudinary-images.json` with your site changes. Upload credentials are unnecessary on the hosting service. If using another cloud, configure the same public cloud name when building there.

## Existing images and optional settings

To analyze an image already uploaded to Cloudinary:

```bash
npm run cloudinary:breakpoints -- "images/blog/photo" --existing --alt="Describe your photo"
```

To choose a different public ID, sizes hint, or maximum candidate width:

```bash
npm run cloudinary:breakpoints -- "src/images/blog/photo.jpg" --public-id="blog/my-photo" --sizes="100vw" --max-width=2160
```

Defaults are a minimum width of 50, maximum width of 1920, a 20,000-byte step, and up to 20 candidates per format. Cloudinary can return fewer widths and limits analysis to the original image's width. Other options are `--min-width`, `--bytes-step`, and `--max-images`.

Reusing an existing public ID does not overwrite the remote image by default. Use `--existing` to analyze it, or deliberately add `--overwrite` to replace it with your local file and save its new version. For a file outside the project, supply `--public-id` explicitly.

Without saved breakpoint data, an image still works when you provide dimensions. It uses standard candidate widths: 320, 480, 640, 800, 960, 1280, 1600, 1920. These are fallback widths, not claimed Cloudinary analysis. You can override them with `widths`. Responsive widths are capped at the original width in the manifest, or at the supplied width when the original is unknown. The plain WebP fallback uses the largest offered WebP width up to 736px, or the smallest offered width if all are larger. The HTML dimensions still reserve the intended aspect ratio.

## Using the Astro component

Use `CloudinaryImage` directly in `.astro` templates:

```astro
---
import CloudinaryImage from "@/components/CloudinaryImage.astro";
---

<CloudinaryImage
  publicId="images/blog/photo"
  alt="Describe your photo"
  width={1200}
  height={800}
  sizes="(max-width: 48rem) calc(100vw - 2rem), 46rem"
/>
```

`width` and `height` can be omitted when the manifest supplies them. They also set the desired crop proportions: a 16:9 image stays 16:9 at every candidate width. Options include `cloudName`, `widths`, `sizes`, `crop`, `gravity`, `blur`, `grayscale`, `loading`, `fetchpriority`, `class` for the image, and `pictureClass` for the wrapper. Use `loading="eager"` and `fetchpriority="high"` for the main above-the-fold photo.

The default prose `sizes` hint, `(max-width: 48rem) calc(100vw - 2rem), 46rem`, matches this theme's 48rem layout with 1rem of padding on each side (46rem for the photo). Use `sizes="100vw"` for a full-width image, or supply a hint matching your layout. Avoid separate WebP preload hints for a picture that may select JXL or AVIF; these can download an extra format.

For different crops by viewport, use `Picture.astro` with `src` set to the public ID. For example, `devices="768|50|16:9,0|100|1:1"` uses a half-viewport landscape image from 768px up and a full-viewport square image below that. Match the CSS widths to these hints. Each crop has its own sources, and the smallest crop supplies the responsive WebP fallback. The component uses the shared Cloudinary helpers and accepts `breakpoints` to override the saved widths.

## Social previews

`getOgImageUrl` in `src/lib/cloudinary.ts` builds a 1200 × 630 WebP URL for social metadata. For a Cloudinary `ogImage` in post frontmatter, use the full URL with an explicit `f_webp` transformation. The theme’s existing local previews and generated PNGs are independent of Cloudinary.

## Files

| File                                        | Purpose                                                    |
| ------------------------------------------- | ---------------------------------------------------------- |
| `src/lib/cloudinary-core.mjs`               | Shared URL, format order, crop, and breakpoint logic       |
| `src/lib/cloudinary.ts`                     | Astro environment configuration and typed exports          |
| `src/data/cloudinary-images.json`           | Generated public image metadata and format-specific widths |
| `src/components/CloudinaryImage.astro`      | Responsive Astro picture component                         |
| `src/plugins/rehype-cloudinary-picture.mjs` | Import-free Markdown image support                         |
| `scripts/cloudinary-breakpoints.mjs`        | Upload and per-format breakpoint analysis                  |
| `astro.config.ts`                           | Markdown and MDX plugin registration                       |
| `src/components/Picture.astro`              | Responsive images with optional device-specific crops      |
| `scripts/check-cloudinary.mjs`              | Format checks on generated HTML                            |
| `src/styles/global.css`                     | The `.cloudinary-picture` rules                            |
| `tests/cloudinary.test.mjs`                 | Format, crop, Markdown, and upload contract tests          |

Cloudinary references: [responsive breakpoint API](https://cloudinary.com/documentation/image_upload_api_reference#upload), [request signatures](https://cloudinary.com/documentation/authentication_signatures).
