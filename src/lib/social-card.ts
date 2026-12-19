import { readFile } from "node:fs/promises";
import { Jimp } from "jimp";
import sharp from "sharp";

// Reading the installed Geist files also works in offline static builds.
const directory = "node_modules/geist/dist/fonts/geist-sans";
export const cardFonts = Promise.all([
  readFile(directory + "/Geist-Regular.ttf"),
  readFile(directory + "/Geist-Bold.ttf"),
]);

export async function renderCard(svg: string) {
  // Satori produces vector artwork. Hand the rasterized pixels to Jimp for PNG encoding.
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const image = Jimp.fromBitmap({
    data,
    width: info.width,
    height: info.height,
  });
  const png = await image.getBuffer("image/png");
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png" },
  });
}
