import { strToU8, unzipSync, zipSync } from "fflate";
import { Palette, parsePalette } from "./palette.ts";

const paletteFiles = ["colors.tdesktop-theme", "colors.tdesktop-palette"];
const wallpaperFiles = ["background.jpg", "background.png", "tiled.jpg", "tiled.png"];
const paletteLimit = 1024 * 1024;
const wallpaperLimit = 4 * paletteLimit;
const fileLimit = 5 * paletteLimit;

export interface Wallpaper {
  name: string;
  bytes: Uint8Array;
}

async function validateWallpaper(wallpaper: Wallpaper): Promise<Wallpaper> {
  const png = wallpaper.name.toLowerCase().endsWith(".png");
  const signature = png ? [137, 80, 78, 71, 13, 10, 26, 10] : [255, 216, 255];
  if (!signature.every((byte, index) => wallpaper.bytes[index] === byte)) {
    throw new Error(`«${wallpaper.name}» не содержит корректное изображение PNG или JPEG.`);
  }
  try {
    const bitmap = await createImageBitmap(wallpaperBlob(wallpaper));
    bitmap.close();
  } catch {
    throw new Error(`Не удалось прочитать изображение «${wallpaper.name}».`);
  }
  return wallpaper;
}

export function wallpaperBlob(wallpaper: Wallpaper): Blob {
  const type = wallpaper.name.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
  return new Blob([new Uint8Array(wallpaper.bytes)], { type });
}

export async function readWallpaper(file: Blob): Promise<Wallpaper> {
  if (file.size > wallpaperLimit) {
    throw new Error("Изображение превышает 4 МиБ.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  return validateWallpaper({ name: bytes[0] === 137 ? "background.png" : "background.jpg", bytes });
}

export interface CloudThemeVersion {
  id: string;
  slug: string;
  title: string;
  documentId?: string;
}

export interface ImportedTheme {
  cloud?: CloudThemeVersion;
  palette: Palette;
  source: Blob;
  paletteText: string;
  paletteEntry?: string;
  wallpaper?: Wallpaper;
}

export async function readTheme(
  source: Blob,
  defaults: ReadonlyMap<string, string>,
): Promise<ImportedTheme> {
  if (source.size > fileLimit) {
    throw new Error("Файл темы превышает 5 МиБ.");
  }
  let content = new Uint8Array(await source.arrayBuffer());
  let paletteEntry: string | undefined;
  let wallpaper: ImportedTheme["wallpaper"];
  if (content[0] === 0x50 && content[1] === 0x4b) {
    const names = new Map<string, string>();
    let files: ReturnType<typeof unzipSync>;
    try {
      files = unzipSync(content, {
        filter(file) {
          const name = file.name.toLowerCase();
          const isPalette = paletteFiles.includes(name);
          if (!isPalette && !wallpaperFiles.includes(name)) {
            return false;
          }
          if (names.has(name)) {
            throw new Error(`Имя «${file.name}» повторяется.`);
          }
          const limit = isPalette ? paletteLimit : wallpaperLimit;
          if (Math.max(file.originalSize, file.size) > limit) {
            throw new Error(`«${file.name}» превышает допустимый размер.`);
          }
          names.set(name, file.name);
          return true;
        },
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "";
      throw new Error(`Не удалось прочитать ZIP-архив. ${detail}`.trim());
    }
    const paletteName = paletteFiles.map((name) => names.get(name))
      .find((name) => name && files[name].length);
    if (!paletteName) {
      throw new Error("В ZIP-архиве нет палитры colors.tdesktop-theme или colors.tdesktop-palette.");
    }
    paletteEntry = paletteName;
    content = new Uint8Array(files[paletteName]);
    const wallpaperName = wallpaperFiles.map((name) => names.get(name)).find(Boolean);
    if (wallpaperName) {
      wallpaper = await validateWallpaper({ name: wallpaperName, bytes: files[wallpaperName] });
    }
  }
  if (content.length > paletteLimit) {
    throw new Error("Палитра превышает 1 МиБ.");
  }
  let paletteText: string;
  try {
    paletteText = new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    throw new Error("Палитра должна быть текстом в кодировке UTF-8.");
  }
  return { palette: new Palette(defaults, parsePalette(paletteText)), source, paletteText, paletteEntry, wallpaper };
}

export async function exportTheme(
  palette: Palette,
  imported?: ImportedTheme,
  wallpaper: Wallpaper | null | undefined = undefined,
  options?: { includeDefaults?: boolean },
): Promise<Blob> {
  const text = strToU8(palette.toThemeText(options));
  if (text.length > paletteLimit) {
    throw new Error("Палитра превышает 1 МиБ.");
  }
  if (!imported?.paletteEntry && !wallpaper) {
    return new Blob([text], { type: "application/octet-stream" });
  }

  const original = imported?.paletteEntry && new Uint8Array(await imported.source.arrayBuffer());
  let expandedSize = 0;
  const entries = original ? unzipSync(original, {
    filter(entry) {
      expandedSize += Math.max(entry.originalSize, entry.size);
      if (expandedSize > 32 * paletteLimit) {
        throw new Error("Распакованный архив превышает 32 МиБ.");
      }
      return true;
    },
  }) : {};
  if (wallpaper !== undefined) {
    for (const name of Object.keys(entries)) {
      if (wallpaperFiles.includes(name.toLowerCase())) {
        delete entries[name];
      }
    }
    if (wallpaper) {
      entries[wallpaper.name] = new Uint8Array(wallpaper.bytes);
    }
  }
  entries[imported?.paletteEntry ?? paletteFiles[0]] = text;
  const result = zipSync(entries);
  if (result.length > fileLimit) {
    throw new Error("Архив темы превышает 5 МиБ.");
  }
  return new Blob([result], { type: "application/zip" });
}
