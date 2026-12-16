import manifest from "../data/cloudinary-images.json" with { type: "json" };

export const DEFAULT_CLOUD = "paulapplegate-com";
export const FORMATS = Object.freeze(["jxl", "avif", "webp"]);
export const DEFAULT_WIDTHS = [320, 480, 640, 800, 960, 1280, 1600, 1920];
export const PROSE_SIZES = "(max-width: 48rem) calc(100vw - 2rem), 46rem";
const PROSE_FALLBACK_WIDTH = 736;

export function normalizeWidths(widths) {
  if (
    !Array.isArray(widths) ||
    !widths.length ||
    widths.some(w => !Number.isInteger(w) || w < 1)
  ) {
    throw new Error(
      "Image widths must be a nonempty list of positive integers."
    );
  }
  return [...new Set(widths)].sort((a, b) => a - b);
}

function positiveDimension(value, name) {
  if (!Number.isInteger(value) || value < 1)
    throw new Error(`Image ${name} must be a positive integer.`);
  return value;
}

function identity(publicId, cloudName) {
  if (typeof publicId !== "string" || !publicId.trim())
    throw new Error("A Cloudinary public ID is required.");
  const id = publicId.replace(/^cloudinary:/, "").replace(/^\/+/, "");
  if (
    id.includes("://") ||
    id.split("/").some(part => !part || part === "." || part === "..")
  ) {
    throw new Error(
      "Use a Cloudinary public ID, not a URL or local file path."
    );
  }
  const cloud = cloudName?.trim() || DEFAULT_CLOUD;
  if (!/^[a-zA-Z0-9_-]+$/.test(cloud))
    throw new Error("Invalid Cloudinary cloud name.");
  return { id, cloud, asset: manifest[`${cloud}/${id}`] };
}

// For animations, the total pixel budget spans every frame. The largest
// verified width can therefore be smaller than the original image width.
function animationLimit(asset, format) {
  if (asset?.animated) return asset.widths?.[format]?.at(-1) ?? asset.width;
}

export function getImageUrl(publicId, options = {}) {
  const { id, cloud, asset } = identity(publicId, options.cloudName);
  const format = options.format ?? "webp";
  if (!FORMATS.includes(format))
    throw new Error(`Unsupported image format: ${format}`);
  const quality = options.quality ?? "auto";
  if (
    quality !== "auto" &&
    !(Number.isInteger(quality) && quality >= 1 && quality <= 100)
  )
    throw new Error(
      "Image quality must be auto or an integer between 1 and 100."
    );
  const t = [`f_${format}`, `q_${quality}`];
  const limit = options.still ? undefined : animationLimit(asset, format);
  const width = options.width ?? limit;
  if (width !== undefined) {
    positiveDimension(width, "width");
    t.push(`w_${Math.min(width, limit ?? width)}`);
  }
  if (options.height !== undefined)
    t.push(`h_${positiveDimension(options.height, "height")}`);
  if (options.crop) {
    if (
      !["fill", "limit", "scale", "crop", "thumb", "pad"].includes(options.crop)
    )
      throw new Error("Unsupported crop mode.");
    t.push(`c_${options.crop}`);
  }
  if (options.gravity) {
    if (!["auto", "face", "center", "north", "south"].includes(options.gravity))
      throw new Error("Unsupported gravity.");
    t.push(`g_${options.gravity}`);
  }
  if (options.blur !== undefined) {
    if (
      !Number.isInteger(options.blur) ||
      options.blur < 1 ||
      options.blur > 2000
    )
      throw new Error("Blur must be between 1 and 2000.");
    t.push(`e_blur:${options.blur}`);
  }
  if (options.grayscale) t.push("e_grayscale");
  if (asset?.animated && options.still) t.push("pg_1");
  else if (asset?.animated && format === "webp") t.push("fl_awebp");
  // v1 disambiguates public IDs containing folders when no upload version is saved.
  const version = asset?.version ?? 1;
  const path = id
    .split("/")
    .map(part => encodeURIComponent(part))
    .join("/");
  return `https://res.cloudinary.com/${cloud}/image/upload/${t.join(",")}/v${version}/${path}`;
}

function imageCandidates(publicId, widths, options) {
  const { asset } = identity(publicId, options.cloudName);
  const format = options.format ?? "webp";
  const requested = widths ?? asset?.widths?.[format] ?? DEFAULT_WIDTHS;
  const ratio =
    options.width && options.height
      ? options.height / options.width
      : undefined;
  let maxWidth =
    animationLimit(asset, format) ?? asset?.width ?? options.width ?? Infinity;
  // A tall crop of a wide photo can run out of source height first.
  if (asset && ratio && ["fill", "crop", "thumb"].includes(options.crop)) {
    maxWidth = Math.min(
      maxWidth,
      Math.max(1, Math.round(asset.height / ratio))
    );
  }
  const limitedWidths = new Set(
    normalizeWidths(requested).map(width => Math.min(width, maxWidth))
  );
  return Array.from(limitedWidths, width => {
    const height =
      ratio && options.crop !== "limit"
        ? Math.max(1, Math.round(width * ratio))
        : undefined;
    return { width, url: getImageUrl(publicId, { ...options, width, height }) };
  });
}

function formatSrcSet(candidates) {
  return candidates.map(({ url, width }) => `${url} ${width}w`).join(", ");
}

export function getSrcSet(publicId, widths, options = {}) {
  return formatSrcSet(imageCandidates(publicId, widths, options));
}

export function getPictureData(publicId, options = {}) {
  const { asset } = identity(publicId, options.cloudName);
  let { width, height } = options;
  if (asset) {
    width ??= height
      ? Math.round((height * asset.width) / asset.height)
      : asset.width;
    height ??= Math.round((width * asset.height) / asset.width);
  }
  positiveDimension(width, "width");
  positiveDimension(height, "height");
  const sizes = options.sizes || asset?.sizes || PROSE_SIZES;
  const crop =
    asset?.animated && (!options.crop || options.crop === "limit")
      ? undefined
      : (options.crop ?? "fill");
  const transforms = {
    ...options,
    width,
    height: crop ? height : undefined,
    crop,
    gravity: options.gravity ?? (crop === "fill" ? "auto" : undefined),
  };
  // Cloudinary returns a still frame for animated GIFs converted to JXL.
  const formats = asset?.animated
    ? FORMATS.filter(format => format !== "jxl")
    : FORMATS;
  const webp = imageCandidates(publicId, options.widths, {
    ...transforms,
    format: "webp",
  });
  const srcset = formatSrcSet(webp);
  const fallback =
    webp.findLast(candidate => candidate.width <= PROSE_FALLBACK_WIDTH) ??
    webp[0];
  return {
    sources: formats.map(format => ({
      type: `image/${format}`,
      srcset:
        format === "webp"
          ? srcset
          : getSrcSet(publicId, options.widths, { ...transforms, format }),
      sizes,
    })),
    img: {
      src: fallback.url,
      srcset,
      sizes,
      width,
      height,
    },
  };
}

// Social metadata takes a single URL, so use the same explicit WebP fallback.
export function getOgImageUrl(publicId, options = {}) {
  return getImageUrl(publicId, {
    ...options,
    width: 1200,
    height: 630,
    crop: "fill",
    gravity: "auto",
    format: "webp",
    still: true,
  });
}
