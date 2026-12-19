import photos from "../data/jimp-generated.json" with { type: "json" };

const PROSE_SIZES = "(min-width: 48rem) 46rem, calc(100vw - 2rem)";

export function getPictureData(
  key,
  { loading = "lazy", sizes: explicit = "" } = {}
) {
  const photo = photos[key];
  if (!photo?.variants)
    throw new Error(
      `Unknown image "${key}". Add it to src/images/paper and run pnpm images.`
    );
  const { variants, animation } = photo;
  const hint =
    explicit.trim().replace(/^auto(?:\s*,\s*|$)/i, "") || PROSE_SIZES;
  const auto =
    loading === "lazy" &&
    (!explicit.trim() || /^auto(?:\s*,|$)/i.test(explicit.trim()));
  const sizes = auto ? "auto, " + hint : hint;
  const srcset = ext =>
    variants.map(v => `${v.path}.${ext} ${v.width}w`).join(", ");
  const fallback = variants.findLast(v => v.width <= 960) ?? variants[0];
  const { width, height } = variants.at(-1);
  // GIFs retain every frame by default. Offer static first frames for reduced motion.
  const formats = animation ? ["jxl", "avif", "webp"] : ["jxl", "avif"];
  const media = animation ? "(prefers-reduced-motion: reduce)" : undefined;
  const sources = formats.map(ext => ({
    type: `image/${ext}`,
    srcset: srcset(ext),
    sizes,
    media,
  }));
  const img = animation
    ? { src: animation, width, height }
    : {
        src: fallback.path + ".webp",
        srcset: srcset("webp"),
        sizes,
        width,
        height,
      };
  if (key === "portfolio-animation")
    Object.assign(img, { width: 480, height: 318 });
  return { sources, img };
}

export function socialImage(key) {
  const path = photos[key]?.social;
  if (!path)
    throw new Error("Register a social image in scripts/photos.mjs for " + key);
  return path;
}
