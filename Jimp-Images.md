# Living Life image guide

## Add a picture to a post

1. Save a photo with a unique name such as `cincinnati-skyline.jpg` in `src/images/paper/`. Use letters, numbers and hyphens. This directory is public at build time. Keep private photos elsewhere.
2. In a Markdown or MDX post, use the filename without the extension and describe the picture.

   ```md
   ![Cincinnati skyline from the Kentucky riverbank](jimp:cincinnati-skyline)
   ```

3. Run `pnpm dev`. If the server is running when you add or replace an original, restart it to refresh the picture files.

Use this form for a prominent photo visible when the post opens. Keep other images lazy.

```html
<jimp-picture src="cincinnati-skyline" alt="Cincinnati skyline from the Kentucky riverbank" loading="eager" fetchpriority="high"></jimp-picture>
```

For a decorative image, supply `alt=""`. Captions and photo credit links can stay inside a figure. Astro templates can import `src/components/Picture.astro` with the same image key and alt text.

## Preview and verify

From the project root, run these in order. The first run processes the entire collection and can take several minutes. Further runs reuse local files.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm preview
```

Open the preview URL printed by Astro. Check the beach photo in **How to update dependencies**, the square image in the Giscus post and the movements in the terminal portfolio examples. Turn on Reduce Motion and reload to see the still versions.

## What the build does

- `scripts/photos.mjs` lists source directories, cover images, target widths and the square crop. New images in `src/images/paper/` are discovered automatically. Keep original files in Git.
- `scripts/images.mjs` runs Jimp with its WASM codecs before Astro. For each width, the browser gets a choice of JPEG XL, AVIF and WebP, in that order. The default column tops out at 736 CSS pixels. High-density screens can request larger files up to the source width or 1920 pixels, whichever is smaller. The square photo stops at 1534.
- The five GIFs use the original animation for ordinary playback and responsive first frames for reduced motion. Navigation icons and the favicon remain vectors. Sharp rasterizes SVG artwork, including the output from Satori. Jimp encodes the social cards as JPEG or PNG. The dynamic OG tutorial shows a snapshot of its original example.
- For a custom post card, add the image key to `cards` in `scripts/photos.mjs` and set `ogImage: jimp:cincinnati-skyline` in frontmatter. Omit the field for a generated title card. The default site card uses `public/default-og.jpg`.
- No Cloudinary account, API keys or remote photo fetches are required. The generated files under `public/jimp/` and the manifest in `src/data/jimp-generated.json` stay out of Git. Run `pnpm images` to refresh them independently.
- `pnpm test` decodes the resized files and checks dimensions, formats and markup. `pnpm build` checks the finished HTML and verifies referenced image files, including social cards.
