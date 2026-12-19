import { readdir, stat } from "node:fs/promises";
import { parse } from "node:path";

// The text column is 736 CSS pixels wide. Include 2x and a capped high-DPI option.
const widths = [
  320, 400, 480, 640, 736, 816, 960, 1120, 1280, 1472, 1600, 1920,
];
const cards = new Set([
  "AstroPaper-v2",
  "AstroPaper-v3",
  "AstroPaper-v4",
  "AstroPaper-v5",
  "AstroPaper-v6",
  "forrest-gump-quote",
  "astropaper-og",
]);
export const photos = Object.create(null);
for (const directory of [
  "src/images/paper",
  "src/assets/images",
  "src/content/posts/_color-schemes/assets",
  "src/content/posts/_releases/assets",
]) {
  for (const filename of (await readdir(directory)).sort()) {
    if (!/\.(jpe?g|png|gif|webp|svg)$/i.test(filename)) continue;
    const key = parse(filename).name;
    if (photos[key]) throw new Error("Duplicate image name: " + key);
    photos[key] = {
      file: directory + "/" + filename,
      widths,
      social: cards.has(key),
      ...(key === "giscus" && {
        aspect: [1, 1],
        widths: [200, ...widths.filter(width => width < 1534), 1534],
      }),
    };
  }
}

// Only publish the selected originals from the existing blog photo archive.
for (const key of [
  "tim-mossholder-pkOWaL-kGI4-unsplash",
  "queensland-australia-OnIfVuoBmC8-unsplash",
]) {
  if (photos[key]) throw new Error("Duplicate image name: " + key);
  photos[key] = { file: "src/images/blog/" + key + ".jpg", widths };
}

// Keep the configurable site fallback independent of the About illustration.
if (await stat("public/default-og.jpg").catch(() => null)) {
  photos["default-og"] = {
    file: "public/default-og.jpg",
    widths,
    social: true,
  };
}
