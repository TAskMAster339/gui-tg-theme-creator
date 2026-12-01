import bindings from "../catalog/bindings.tsv?raw";
import palette from "../catalog/palette.tsv?raw";
import coverage from "../catalog/coverage.tsv?raw";
import extraFields from "../catalog/fields.tsv?raw";
import statuses from "../catalog/status.tsv?raw";
import { Palette, readDefaults } from "./palette.ts";
import { readTheme, readWallpaper, wallpaperBlob, type ImportedTheme, type Wallpaper } from "./theme.ts";
import { exportPlatformTheme, platforms, type ThemePlatform } from "./platform-themes.ts";
import { loadDraft, saveDraft } from "./editor-draft.ts";
import { setupThemeTour } from "./theme-tour.ts";
import "./style.css";
import "./workspace.css";
import "./catalog-scenes.css";

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing element: ${id}`);
  }
  return element as T;
}

const defaults = readDefaults(palette);
const basePalette = new Palette(defaults);
let activeTheme: ImportedTheme | undefined;
let currentPalette = basePalette;
let edited = false;
let draftWrite = Promise.resolve();
let draftAccount: number | undefined;
let draftRevision = 0;
let updateThemeTour: (() => void) | undefined;

const catalogBindings = bindings.trimEnd().split("\n").slice(1).map((row) => {
  const [key, component, state, property, description, source, implementation] = row.split("\t");
  return { key, component, state, property, description, source, implementation };
});
const paletteComments = new Map(coverage.trimEnd().split("\n").slice(1).map((row) => {
  const [key, , comment] = row.split("\t");
  return [key, comment];
}));
const paletteStatuses = new Map(statuses.trimEnd().split("\n").slice(1).map((row) => {
  const [key, description, source] = row.split("\t");
  return [key, { description, source }];
}));

function sourceUrl(source: string): string {
  const [path, line] = source.split(":");
  const libPrefix = "Telegram/lib_ui/";
  if (path.startsWith(libPrefix)) {
    return `https://github.com/desktop-app/lib_ui/blob/42c6f1e88db81e6d9e8006f3e7b1c3ba39f9cac4/${path.slice(libPrefix.length)}#L${line}`;
  }
  return `https://github.com/telegramdesktop/tdesktop/blob/157f5cfc85e2dd1fa67f129a5e31a81db5ddeb19/${path}#L${line}`;
}

const state = getElement<HTMLSelectElement>("state");
const badgeState = getElement<HTMLSelectElement>("badge-state");
for (const option of state.options) {
  badgeState.add(new Option(option.text, option.value));
}

const sceneMemoryKey = "editor-scene-position";
let sceneMemory: {
  component?: string;
  selections?: Record<string, { state?: string; property?: string }>;
} = {};
try {
  const saved = JSON.parse(localStorage.getItem(sceneMemoryKey) ?? "{}");
  if (saved && typeof saved === "object") sceneMemory = saved;
} catch { /* The editor also works without storage. */ }

function saveSceneMemory() {
  try { localStorage.setItem(sceneMemoryKey, JSON.stringify(sceneMemory)); } catch { /* Keep the current selection in memory. */ }
}

interface ColorControl {
  key: string;
  label: HTMLElement;
  value: HTMLElement;
  picker: HTMLInputElement;
  hex: HTMLInputElement;
}

const examples = [...document.querySelectorAll<HTMLElement>(".component-example")].map((card) => ({
  card,
  properties: card.querySelector<HTMLDListElement>(".binding-properties")!,
  targets: [...card.querySelectorAll<HTMLElement>("[data-property]")],
  state: card.querySelector<HTMLSelectElement>(".scene-state select"),
  propertyPicker: card.querySelector<HTMLSelectElement>(".property-picker")!,
  bindings: catalogBindings.filter(({ component }) => component === card.dataset.component),
  controls: new Map<string, ColorControl>(),
}));

const previewKeys = new Set(examples.flatMap((example) => example.bindings
  .filter((binding) => binding.implementation !== "-" && defaults.has(binding.key))
  .map((binding) => binding.key)));
const progress = getElement<HTMLProgressElement>("palette-progress");
progress.max = defaults.size;
progress.value = previewKeys.size;
const percent = new Intl.NumberFormat("ru", { style: "percent", maximumFractionDigits: 1 });
getElement("palette-coverage-count").textContent =
  `${previewKeys.size} из ${defaults.size} · ${percent.format(previewKeys.size / defaults.size)}`;

const scenePreview = getElement("scene-preview");
const sceneColors = {
  surface: "windowBg",
  text: "windowFg",
  hover: "windowBgOver",
  border: "menuSeparatorFg",
  "menu-hover": "menuBgOver",
  "incoming": "msgInBg",
  "outgoing": "msgOutBg",
  "incoming-text": "historyTextInFg",
  "active-text": "windowFgActive",
  "avatar-text": "historyPeerUserpicFg",
  avatar: "historyPeer4UserpicBg",
} as const;

function updatePreview() {
  for (const [role, key] of Object.entries(sceneColors)) {
    scenePreview.style.setProperty(`--scene-${role}`, currentPalette.color(key));
  }
  updateThemeTour?.();
  for (const example of examples) {
    for (const [property, control] of example.controls) {
      const color = currentPalette.color(control.key);
      example.card.style.setProperty(`--example-${property}`, color);
      control.picker.value = color.slice(0, 7);
      control.hex.value = color;
      control.hex.setCustomValidity("");
    }
  }
}

function applyColor(key: string, value: string) {
  if (currentPalette.color(key) === value.toUpperCase()) {
    return;
  }
  const next = currentPalette.withColor(key, value);
  rememberEdit();
  currentPalette = next;
  queueDraft();
  getElement<HTMLButtonElement>("reset-theme").disabled = false;
  updatePreview();
  updateCatalogEditor();
}

function createColorInputs(key: string, label: string) {
  const picker = document.createElement("input");
  picker.type = "color";
  picker.setAttribute("aria-label", `Палитра — ${label}`);
  const hex = document.createElement("input");
  hex.type = "text";
  hex.className = "hex-input";
  hex.maxLength = 9;
  hex.spellcheck = false;
  hex.setAttribute("aria-label", `HEX — ${label}`);
  picker.addEventListener("input", () => {
    const alpha = currentPalette.color(key).slice(7);
    applyColor(key, picker.value + alpha);
  });
  const commitHex = () => {
    try {
      applyColor(key, hex.value.trim());
    } catch (error) {
      hex.setCustomValidity(error instanceof Error ? error.message : "Некорректный цвет.");
      hex.reportValidity();
    }
  };
  hex.addEventListener("input", () => hex.setCustomValidity(""));
  hex.addEventListener("change", commitHex);
  hex.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      commitHex();
    }
  });
  return { picker, hex };
}

function showProperty(example: typeof examples[number], property: string, remember = true) {
  const component = example.card.dataset.component!;
  if (remember) {
    sceneMemory.component = component;
    sceneMemory.selections ??= {};
    sceneMemory.selections[component] = { state: example.state?.value, property };
    saveSceneMemory();
  }
  example.propertyPicker.value = property;
  for (const [id, control] of example.controls) {
    control.value.hidden = id !== property;
  }
  for (const target of example.targets) {
    target.toggleAttribute("data-editing", target.dataset.property === property && example.controls.has(property));
  }
}

function renderControls(example: typeof examples[number], preferredProperty = example.propertyPicker.value) {
  for (const property of example.controls.keys()) example.card.style.removeProperty(`--example-${property}`);
  example.controls.clear();
  example.properties.replaceChildren();
  example.propertyPicker.replaceChildren();
  const selected = example.state?.value ?? "normal";
  example.card.dataset.state = selected;
  for (const binding of example.bindings.filter(({ state }) => state === selected)) {
    const label = document.createElement("dt");
    label.textContent = binding.description;
    label.hidden = true;
    const value = document.createElement("dd");
    const link = document.createElement("a");
    link.href = sourceUrl(binding.source);
    link.textContent = binding.key;
    link.target = "_blank";
    link.rel = "noopener";
    const { picker, hex } = createColorInputs(binding.key, binding.description);
    value.append(picker, hex, link);
    const linkedComponents = new Set(catalogBindings
      .filter(({ key }) => key === binding.key)
      .map(({ component }) => component));
    if (linkedComponents.size > 1) {
      const usage = document.createElement("span");
      usage.className = "shared-color";
      usage.textContent = `Примеров с этим ключом: ${linkedComponents.size}`;
      value.append(usage);
    }
    example.properties.append(label, value);
    example.propertyPicker.add(new Option(binding.description, binding.property));
    example.controls.set(binding.property, { key: binding.key, label, value, picker, hex });
  }
  example.propertyPicker.disabled = !example.controls.size;
  showProperty(example, example.controls.has(preferredProperty) ? preferredProperty : example.propertyPicker.value, false);
  for (const target of example.targets) {
    const control = example.controls.get(target.dataset.property ?? "");
    target.tabIndex = control ? 0 : -1;
    if (control) {
      target.setAttribute("role", "button");
      target.setAttribute("aria-label", control.label.textContent ?? "");
    } else {
      target.removeAttribute("role");
      target.removeAttribute("aria-label");
    }
  }
}

for (const example of examples) {
  const saved = sceneMemory.selections?.[example.card.dataset.component!];
  if (example.state && Array.from(example.state.options).some(({ value }) => value === saved?.state)) {
    example.state.value = saved!.state!;
  }
  renderControls(example, saved?.property);
  example.propertyPicker.addEventListener("change", () => showProperty(example, example.propertyPicker.value));
  example.state?.addEventListener("change", () => {
    renderControls(example);
    showProperty(example, example.propertyPicker.value);
    updatePreview();
  });
  for (const target of example.targets) {
    const selectProperty = (event: Event) => {
      const control = example.controls.get(target.dataset.property ?? "");
      if (!control) {
        return;
      }
      event.stopPropagation();
      showProperty(example, target.dataset.property ?? "");
      control.hex.focus();
      control.hex.select();
    };
    target.addEventListener("click", selectProperty);
    target.addEventListener("keydown", (event) => {
      if (event.target === target && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        selectProperty(event);
      }
    });
  }
}
updatePreview();

const fileInput = getElement<HTMLInputElement>("theme-file");
const resetTheme = getElement<HTMLButtonElement>("reset-theme");
const exportButton = getElement<HTMLButtonElement>("export-theme");
const themeStatus = getElement("theme-status");
const downloadStatus = getElement("download-status");
const exportPlatform = getElement<HTMLSelectElement>("export-platform");
const metadataInputs = new Map(
  ["name", "shortname", "wallpaper"].map((key) => [key, getElement<HTMLInputElement>(`cloud-${key}`)]),
);
const onlineTheme = getElement<HTMLAnchorElement>("online-theme");

function updateOnlineLink() {
  const shortname = currentPalette.fields.get("shortname") ?? "";
  const validShortname = shortname && metadataInputs.get("shortname")?.validity.valid;
  onlineTheme.href = validShortname
    ? `https://themes.contest.com/theme/${encodeURIComponent(shortname)}?format=tdesktop`
    : "https://themes.contest.com/";
  onlineTheme.textContent = validShortname ? "Открыть тему в онлайн-редакторе" : "Открыть онлайн-редактор";
}

function showMetadata() {
  for (const [key, input] of metadataInputs) {
    input.value = currentPalette.fields.get(key) ?? "";
  }
  updateOnlineLink();
}

for (const [key, input] of metadataInputs) {
  input.addEventListener("input", () => {
    if (input.validity.valid) {
      rememberEdit();
      currentPalette = currentPalette.withCloudField(key, input.value.trim());
      queueDraft();
    }
    updateOnlineLink();
    resetTheme.disabled = false;
  });
}

function validateMetadata() {
  const invalid = [...metadataInputs.values()].find((input) => !input.validity.valid);
  if (!invalid) return true;
  getElement<HTMLDetailsElement>("theme-settings").open = true;
  return invalid.reportValidity();
}

const copyTheme = getElement<HTMLButtonElement>("copy-theme");
const copyFallback = getElement("copy-theme-fallback");
const copyText = getElement<HTMLTextAreaElement>("copy-theme-text");
copyTheme.addEventListener("click", async () => {
  if (!validateMetadata()) {
    return;
  }
  const invalidColor = document.querySelector<HTMLInputElement>(".hex-input:invalid");
  if (invalidColor) {
    invalidColor.reportValidity();
    return;
  }
  const text = currentPalette.toCloudText();
  copyFallback.hidden = true;
  try {
    await navigator.clipboard.writeText(text);
    themeStatus.textContent = "Палитра скопирована. Вставьте её в онлайн-редактор.";
  } catch {
    copyText.value = text;
    copyFallback.hidden = false;
    copyText.focus();
    copyText.select();
    themeStatus.textContent = "Браузер не дал доступ к буферу. Скопируйте выделенный текст вручную.";
  }
  if (currentWallpaper()) {
    themeStatus.textContent += " Для локальных обоев скачайте файл .tdesktop-theme.";
  }
});
const themeDetails = getElement<HTMLDetailsElement>("theme-details");
const themeFields = getElement("theme-fields");
const wallpaperInput = getElement<HTMLInputElement>("wallpaper-file");
const wallpaperTiled = getElement<HTMLInputElement>("wallpaper-tiled");
const wallpaperRemove = getElement<HTMLButtonElement>("wallpaper-remove");
const wallpaperPreview = getElement("wallpaper-preview");
const wallpaperStatus = getElement("wallpaper-status");
let wallpaperOverride: Wallpaper | null | undefined;
let wallpaperUrl: string | undefined;

function currentWallpaper() {
  return wallpaperOverride === undefined ? activeTheme?.wallpaper : wallpaperOverride;
}

function showWallpaper() {
  queueDraft();
  const wallpaper = currentWallpaper();
  if (wallpaperUrl) {
    URL.revokeObjectURL(wallpaperUrl);
  }
  wallpaperUrl = wallpaper ? URL.createObjectURL(wallpaperBlob(wallpaper)) : undefined;
  wallpaperPreview.style.backgroundImage = wallpaperUrl ? `url("${wallpaperUrl}")` : "";
  wallpaperPreview.hidden = !wallpaper;
  wallpaperTiled.checked = wallpaper?.name.toLowerCase().startsWith("tiled.") ?? false;
  wallpaperPreview.classList.toggle("tiled", wallpaperTiled.checked);
  wallpaperStatus.textContent = wallpaper?.name ?? "";
  wallpaperTiled.disabled = wallpaperRemove.disabled = !wallpaper;
  resetTheme.disabled = currentPalette === basePalette && wallpaperOverride === undefined
    && [...metadataInputs.values()].every((input) => !input.value);
  showThemeFields();
  updateThemeTour?.();
}

function showThemeFields() {
  themeFields.replaceChildren();
  const extras = new Map(
    [...currentPalette.fields].filter(([key]) => !defaults.has(key) && !metadataInputs.has(key)),
  );
  const wallpaper = currentWallpaper();
  if (wallpaper) {
    extras.set("Файл обоев", wallpaper.name);
  }
  for (const [key, value] of extras) {
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = key;
    description.textContent = value;
    themeFields.append(term, description);
  }
  themeDetails.hidden = !extras.size;
}

wallpaperInput.addEventListener("change", async () => {
  const file = wallpaperInput.files?.[0];
  if (!file) {
    return;
  }
  wallpaperInput.disabled = fileInput.disabled = exportButton.disabled = resetTheme.disabled = true;
  wallpaperTiled.disabled = wallpaperRemove.disabled = true;
  const revision = draftRevision;
  try {
    const wallpaper = await readWallpaper(file);
    if (revision !== draftRevision) return;
    rememberEdit();
    wallpaperOverride = wallpaperTiled.checked
      ? { ...wallpaper, name: wallpaper.name.replace(/^background/, "tiled") }
      : wallpaper;
    showWallpaper();
  } catch (error) {
    showWallpaper();
    wallpaperStatus.textContent = error instanceof Error ? error.message : "Не удалось открыть обои.";
  } finally {
    wallpaperInput.value = "";
    wallpaperInput.disabled = fileInput.disabled = exportButton.disabled = false;
  }
});

wallpaperTiled.addEventListener("change", () => {
  const wallpaper = currentWallpaper();
  if (wallpaper) {
    const extension = wallpaper.name.split(".").at(-1)?.toLowerCase();
    rememberEdit();
    wallpaperOverride = { ...wallpaper, name: `${wallpaperTiled.checked ? "tiled" : "background"}.${extension}` };
    showWallpaper();
  }
});

wallpaperRemove.addEventListener("click", () => {
  rememberEdit();
  wallpaperOverride = activeTheme?.wallpaper ? null : undefined;
  showWallpaper();
});

function openImportedTheme(theme: ImportedTheme, name: string) {
  rememberEdit();
  activeTheme = theme;
  wallpaperOverride = undefined;
  currentPalette = theme.palette;
  showMetadata();
  updatePreview();
  updateCatalogEditor();
  showWallpaper();
  themeStatus.textContent = `Открыта тема «${name}».`;
}

const myThemes = getElement<HTMLDetailsElement>("my-themes");
let libraryLoading = false;
function loadLibrary() {
  if (!myThemes.open || libraryLoading) return;
  libraryLoading = true;
  const container = getElement("telegram-library");
  container.textContent = "Загружаем подключение Telegram…";
  void import("./telegram-library.ts").then(({ setupTelegramLibrary }) => {
    setupTelegramLibrary((theme, name) => {
      if (fileInput.disabled || wallpaperInput.disabled) {
        throw new Error("Дождитесь завершения операции с файлом и откройте тему снова.");
      }
      openImportedTheme(theme, name);
      if (theme.cloud && !theme.cloud.documentId) {
        themeStatus.textContent = `У темы «${name}» ещё нет Desktop-версии. Можно сохранить версию на основе базовой палитры.`;
      }
      myThemes.open = false;
      themeStatus.tabIndex = -1;
      themeStatus.focus();
    }, () => {
      if (!validateThemeExport() || fileInput.disabled || wallpaperInput.disabled) return;
      const { palette, theme, wallpaper } = snapshot();
      const account = draftAccount;
      return {
        title: palette.fields.get("name") ?? "",
        slug: palette.fields.get("shortname") ?? "",
        source: theme?.cloud,
        hasLocalWallpaper: Boolean(currentWallpaper()),
        exportFile: (platform: ThemePlatform) =>
          exportPlatformTheme(platform, palette, basePalette, theme, wallpaper, { includeDefaults: true }),
        onSaved: (version) => {
          if (activeTheme !== theme || draftAccount !== account) return;
          let fields = currentPalette;
          if (fields.fields.get("name") === palette.fields.get("name")) {
            fields = fields.withCloudField("name", version.title.replace(/[;\r\n]/g, " "));
          }
          if (fields.fields.get("shortname") === palette.fields.get("shortname")) {
            fields = fields.withCloudField("shortname", version.slug);
          }
          const paletteText = theme?.paletteText ?? basePalette.toThemeText({ includeDefaults: true });
          const savedTheme = theme ? { ...theme, cloud: version } : {
            source: new Blob([paletteText]), palette: basePalette, paletteText, cloud: version,
          };
          if (theme && theme.cloud?.id === version.id) {
            for (const entry of [...past, ...future]) {
              if (entry.theme === theme) entry.theme = savedTheme;
            }
          }
          activeTheme = savedTheme;
          currentPalette = fields;
          edited = true;
          showMetadata();
          showWallpaper();
        },
      };
    }, switchDraftAccount);
  }).catch(() => {
    libraryLoading = false;
    container.textContent = "Не удалось загрузить подключение Telegram. Откройте раздел заново.";
  });
}
myThemes.addEventListener("toggle", loadLibrary);
getElement("save-cloud").addEventListener("click", () => {
  if (myThemes.dataset.connected) return;
  myThemes.open = true;
  myThemes.querySelector("summary")?.focus();
});
if (location.hash === "#my-themes") myThemes.open = true;

fileInput.addEventListener("change", async () => {
  const file = fileInput.files?.[0];
  if (!file) {
    return;
  }
  fileInput.disabled = true;
  for (const input of metadataInputs.values()) {
    input.disabled = true;
  }
  wallpaperInput.disabled = wallpaperTiled.disabled = wallpaperRemove.disabled = true;
  copyTheme.disabled = true;
  exportButton.disabled = true;
  resetTheme.disabled = true;
  themeStatus.textContent = "Читаем файл темы…";
  const revision = draftRevision;
  try {
    const theme = await readTheme(file, defaults);
    if (revision === draftRevision) openImportedTheme(theme, file.name);
  } catch (error) {
    themeStatus.textContent = error instanceof Error ? error.message : "Не удалось открыть тему.";
  } finally {
    fileInput.value = "";
    fileInput.disabled = false;
    for (const input of metadataInputs.values()) {
      input.disabled = false;
    }
    copyTheme.disabled = false;
    wallpaperInput.disabled = false;
    exportButton.disabled = false;
    showWallpaper();
  }
});

function validateThemeExport() {
  if (!validateMetadata()) return false;
  const invalidColor = document.querySelector<HTMLInputElement>(".hex-input:invalid");
  if (!invalidColor) return true;
  const example = examples.find(({ card }) => card.contains(invalidColor));
  if (example) {
    const property = [...example.controls].find(([, control]) => control.hex === invalidColor)?.[0];
    if (property) showProperty(example, property);
    scenePicker.value = example.card.dataset.component ?? "";
    showScene();
  } else {
    paletteCatalog.open = true;
  }
  return invalidColor.reportValidity();
}

exportButton.addEventListener("click", async () => {
  if (!validateThemeExport()) return;
  downloadStatus.textContent = "";
  exportButton.disabled = true;
  fileInput.disabled = true;
  const imported = activeTheme;
  const platform = exportPlatform.value as ThemePlatform;
  const localWallpaper = currentWallpaper();
  try {
    const file = await exportPlatformTheme(platform, currentPalette, basePalette, imported, wallpaperOverride);
    const originalName = imported?.source instanceof File ? imported.source.name : "telegram";
    const name = originalName.replace(/\.(tdesktop-theme|tdesktop-palette|zip|txt)$/i, "");
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name}-edited.${platforms[platform].extension}`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    downloadStatus.textContent = `Подготовлен файл «${link.download}».`;
    if (localWallpaper && (platform === "ios" || platform === "macos")) {
      downloadStatus.textContent += " Для обоев в этом формате нужна ссылка t.me/bg.";
    }
  } catch (error) {
    downloadStatus.textContent = error instanceof Error ? error.message : "Не удалось сохранить тему.";
  } finally {
    fileInput.disabled = false;
    exportButton.disabled = false;
  }
});

resetTheme.addEventListener("click", () => {
  rememberEdit();
  activeTheme = undefined;
  wallpaperOverride = undefined;
  currentPalette = basePalette;
  showMetadata();
  resetTheme.disabled = true;
  themeStatus.textContent = "Используется базовая палитра Telegram Desktop.";
  updatePreview();
  showWallpaper();
  updateCatalogEditor();
});


const paletteCatalog = getElement<HTMLDetailsElement>("palette-catalog");
const catalogEditor = getElement("catalog-editor");
const catalogColor = getElement("catalog-color");
const catalogRestore = getElement<HTMLButtonElement>("catalog-restore");
const catalogSwatches = new Map<string, HTMLElement>();
let catalogSelection: (ReturnType<typeof createColorInputs> & { key: string }) | undefined;

function purpose(key: string): string {
  const comment = paletteComments.get(key);
  return catalogBindings.find((binding) => binding.key === key)?.description
    ?? paletteStatuses.get(key)?.description
    ?? (comment === "-" ? "" : comment ?? "");
}

function updateCatalogEditor() {
  for (const [key, swatch] of catalogSwatches) {
    const color = currentPalette.color(key);
    swatch.style.setProperty("--swatch-color", color);
    swatch.title = color;
  }
  if (!catalogSelection) {
    return;
  }
  const { key, picker, hex } = catalogSelection;
  const original = activeTheme?.palette ?? basePalette;
  const color = currentPalette.color(key);
  getElement("catalog-original").textContent = original.declaration(key) ?? "";
  getElement("catalog-current").textContent = currentPalette.declaration(key) ?? "";
  getElement("catalog-resolved").textContent = color;
  picker.value = color.slice(0, 7);
  hex.value = color;
  hex.setCustomValidity("");
  catalogRestore.disabled = original.fields.get(key) === currentPalette.fields.get(key);
}

function selectCatalogKey(key: string) {
  catalogSelection = { key, ...createColorInputs(key, key) };
  getElement("catalog-key").textContent = key;
  getElement("catalog-purpose").textContent = purpose(key) || "Назначение ещё проверяется.";
  catalogColor.replaceChildren(catalogSelection.picker, catalogSelection.hex);
  catalogEditor.hidden = false;
  updateCatalogEditor();
  catalogSelection.hex.focus();
  catalogSelection.hex.select();
}

catalogRestore.addEventListener("click", () => {
  if (catalogSelection) {
    rememberEdit();
    currentPalette = currentPalette.restoreColor(catalogSelection.key, activeTheme?.palette ?? basePalette);
    queueDraft();
    updatePreview();
    updateCatalogEditor();
    catalogSelection.hex.focus();
  }
});

paletteCatalog.addEventListener("toggle", () => {
  const list = getElement("catalog-keys");
  if (!paletteCatalog.open || list.childElementCount) {
    return;
  }
  for (const key of defaults.keys()) {
    const term = document.createElement("dt");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "catalog-key-button";
    const name = document.createElement("span");
    name.className = "catalog-key-name";
    name.textContent = key;
    name.title = key;
    button.addEventListener("click", () => selectCatalogKey(key));
    const swatch = document.createElement("span");
    swatch.className = "catalog-key-swatch";
    swatch.setAttribute("aria-hidden", "true");
    button.append(name, swatch);
    catalogSwatches.set(key, swatch);
    term.append(button);
    const description = document.createElement("dd");
    const matches = catalogBindings.filter((binding) => binding.key === key);
    const auditStatus = paletteStatuses.get(key);
    if (auditStatus) {
      const link = document.createElement("a");
      link.href = sourceUrl(auditStatus.source);
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Объявление в палитре";
      description.append(auditStatus.description, ". ", link);
    } else if (!matches.length) {
      description.textContent = purpose(key) || "Привязка пока не подтверждена";
    }
    for (const binding of matches) {
      const line = document.createElement("div");
      const link = document.createElement("a");
      link.href = sourceUrl(binding.source);
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = binding.description;
      const status = binding.implementation === "-" ? ", пример пока не добавлен" : "";
      line.append(link, document.createTextNode(` (${binding.component}, ${binding.state})${status}`));
      if (binding.implementation !== "-") {
        const scene = document.createElement("button");
        scene.type = "button";
        scene.className = "catalog-open-scene";
        scene.textContent = "Показать в сцене";
        scene.addEventListener("click", () => showBindingScene(binding));
        line.append(" ", scene);
      }
      description.append(line);
    }
    list.append(term, description);
  }
  for (const row of extraFields.trimEnd().split("\n").slice(1)) {
    const [key, , description] = row.split("\t");
    const term = document.createElement("dt");
    const detail = document.createElement("dd");
    term.textContent = key;
    detail.textContent = description;
    list.append(term, detail);
  }
  updateCatalogEditor();
  filterCatalog();
});

const search = getElement<HTMLInputElement>("catalog-search");
const scenePicker = getElement<HTMLSelectElement>("scene-picker");
const previewGuide = getElement<HTMLInputElement>("preview-guide");
function showPreviewGuide() {
  scenePreview.toggleAttribute("data-show-boundaries", previewGuide.checked);
}
previewGuide.addEventListener("change", showPreviewGuide);
showPreviewGuide();
const sceneGroups = {
  "Чаты": ["unread-dot", "unread-badge", "active-button", "chat-folder", "chat-archive", "chat-search", "peer-avatar", "scroll-track", "chat-row-details", "chat-list-press", "chat-toolbar", "search-results-markers", "contact-list-colors", "sidebar-navigation-colors", "chat-event-icons", "extra-forward", "saved-avatar", "extra-active-controls"],
  "Сообщения": ["reply", "compose-reply", "service-message", "unread-separator", "chat-to-bottom", "message-status", "peer-name", "pinned-message", "link-preview", "poll", "reaction", "bot-keyboard", "compose", "channel-join", "comments", "message-notification", "location-pin", "message-surface-details", "compose-toolbar-icons", "admin-ranks", "extra-spellcheck", "extra-reply-sticker", "extra-message-status", "extra-bot-reply", "extra-bot-inline", "paid-reaction"],
  "Медиа и истории": ["round-video", "voice-media", "photo-media", "video-media", "file-media", "audio-media", "shared-attachments", "shared-selection", "media-viewer", "viewer-document", "video-playback", "audio-player", "picture-in-picture", "web-video", "story-ring", "story-playback", "message-media-overlays", "emoji-panel-colors", "viewer-controls-colors", "extra-audio-file", "extra-media-quiz", "extra-thumb-loading", "extra-media-actions", "extra-media-bars", "extra-photo-crop"],
  "Звонки": ["call-panel", "group-members", "group-menu", "group-call-bar", "call-leave", "call-history-arrows", "call-message-arrows", "active-group-call-bar", "extra-call-window", "extra-call-video"],
  "Меню и диалоги": ["menu-action", "toast", "short-tooltip", "light-dialog-button", "confirm-dialog", "context-submenu", "main-menu-header", "settings-section-icons", "profile-details", "login-illustration", "notification-setup-sample", "premium-accent", "important-hint", "extra-window-depth", "extra-slide", "extra-destructive-action", "extra-box-chrome", "extra-session-close", "extra-poll-options", "extra-tip", "extra-settings-glyphs", "credits-icon", "profile-balance"],
  "Окно и трей": ["window-title", "windows-title-controls", "tray-counter", "mac-tray-counter", "os-support-warning"],
} as const;

const sceneOptions = new Map(examples.map(({ card }) => {
  const component = card.dataset.component ?? "";
  return [component, new Option(card.querySelector("h2")?.textContent ?? component, component)] as const;
}));
for (const [label, components] of Object.entries(sceneGroups)) {
  const group = document.createElement("optgroup");
  group.label = label;
  for (const component of components) {
    const option = sceneOptions.get(component);
    if (option) group.append(option);
    sceneOptions.delete(component);
  }
  scenePicker.append(group);
}
const settingsGroup = document.createElement("optgroup");
settingsGroup.label = "Настройки и другие элементы";
settingsGroup.append(...sceneOptions.values());
scenePicker.append(settingsGroup);

const previousScene = getElement<HTMLButtonElement>("scene-previous");
const nextScene = getElement<HTMLButtonElement>("scene-next");
if (Array.from(scenePicker.options).some(({ value }) => value === sceneMemory.component)) {
  scenePicker.value = sceneMemory.component!;
}

function showScene() {
  sceneMemory.component = scenePicker.value;
  saveSceneMemory();
  previousScene.setAttribute("aria-disabled", String(scenePicker.selectedIndex === 0));
  nextScene.setAttribute("aria-disabled", String(scenePicker.selectedIndex === scenePicker.length - 1));
  for (const { card } of examples) card.hidden = card.dataset.component !== scenePicker.value;
}
function showBindingScene(binding: typeof catalogBindings[number]) {
  const example = examples.find(({ card }) => card.dataset.component === binding.component);
  if (!example) return;
  scenePicker.value = binding.component;
  if (example.state) {
    example.state.value = binding.state;
    renderControls(example);
    updatePreview();
  }
  showScene();
  showProperty(example, binding.property);
  example.controls.get(binding.property)?.hex.focus({ preventScroll: true });
  example.card.scrollIntoView({ block: "nearest" });
}

for (const [button, step] of [[previousScene, -1], [nextScene, 1]] as const) {
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-disabled") === "true") return;
    scenePicker.selectedIndex += step;
    showScene();
  });
}
scenePicker.addEventListener("change", showScene);
showScene();

function filterCatalog() {
  const query = search.value.trim().toLocaleLowerCase();
  let catalogMatches = 0;
  for (const term of document.querySelectorAll<HTMLElement>("#catalog-keys dt")) {
    const detail = term.nextElementSibling as HTMLElement;
    const text = `${term.textContent} ${detail.textContent}`.toLocaleLowerCase();
    term.hidden = detail.hidden = !text.includes(query);
    catalogMatches += Number(!term.hidden);
  }
  getElement("no-catalog-keys").hidden = catalogMatches > 0;
}

search.addEventListener("input", filterCatalog);

type Snapshot = {
  palette: Palette;
  theme?: ImportedTheme;
  wallpaper?: Wallpaper | null;
};
const undo = getElement<HTMLButtonElement>("undo-edit");
const redo = getElement<HTMLButtonElement>("redo-edit");
const draftStatus = getElement("draft-status");
const past: Snapshot[] = [];
const future: Snapshot[] = [];


function snapshot(): Snapshot {
  return { palette: currentPalette, theme: activeTheme, wallpaper: wallpaperOverride };
}

function updateHistory() {
  undo.disabled = !past.length;
  redo.disabled = !future.length;
}

function rememberEdit() {
  edited = true;
  past.push(snapshot());
  if (past.length > 50) past.shift();
  future.length = 0;
  updateHistory();
}

function renderSnapshot(next: Snapshot) {
  currentPalette = next.palette;
  activeTheme = next.theme;
  wallpaperOverride = next.wallpaper;
  showMetadata();
  updatePreview();
  updateCatalogEditor();
  showWallpaper();
}

function queueDraft() {
  if (!edited) return;
  // Queue each change immediately so refreshing does not lose a debounced edit.
  const pending = snapshot();
  const account = draftAccount;
  const revision = draftRevision;
  draftWrite = draftWrite.then(() => saveDraft(account, pending.palette.fields, pending.theme, pending.wallpaper)).then(() => {
    if (revision === draftRevision) draftStatus.textContent = "";
  }, () => {
    if (revision === draftRevision) {
      draftStatus.textContent = "Черновик не сохранился в браузере. Скачайте файл, чтобы сохранить правки.";
    }
  });
}

function moveHistory(from: Snapshot[], to: Snapshot[]) {
  if (fileInput.disabled || wallpaperInput.disabled) return;
  const next = from.pop();
  if (!next) return;
  to.push(snapshot());
  renderSnapshot(next);
  updateHistory();
  themeStatus.textContent = "Черновик обновлён.";
}
undo.addEventListener("click", () => moveHistory(past, future));
redo.addEventListener("click", () => moveHistory(future, past));

async function restoreDraft() {
  const revision = draftRevision;
  try {
    await draftWrite;
    if (revision !== draftRevision || edited) return;
    const draft = await loadDraft(draftAccount);
    if (!draft || revision !== draftRevision || edited) return;
    const theme = draft.imported ? await readTheme(draft.imported.source, defaults) : undefined;
    if (revision !== draftRevision || edited) return;
    if (theme && draft.imported) {
      theme.palette = new Palette(defaults, draft.imported.fields);
      theme.cloud = draft.imported.cloud;
    }
    renderSnapshot({ palette: new Palette(defaults, draft.fields), theme, wallpaper: draft.wallpaper });
    draftStatus.textContent = "Черновик восстановлен.";
  } catch {
    if (revision === draftRevision) draftStatus.textContent = "Не удалось восстановить черновик.";
  }
}

async function switchDraftAccount(account?: number) {
  draftAccount = account;
  draftRevision++;
  edited = false;
  past.length = future.length = 0;
  updateHistory();
  renderSnapshot({ palette: basePalette });
  themeStatus.textContent = "Используется базовая палитра Telegram Desktop.";
  draftStatus.textContent = "";
  await restoreDraft();
}

updateThemeTour = setupThemeTour(getElement("preview"), getElement("editor-page"), () => ({
  palette: currentPalette, base: basePalette, wallpaperUrl, tiled: wallpaperTiled.checked,
}));
void restoreDraft();

const appearance = getElement<HTMLButtonElement>("editor-appearance");
function showAppearance(dark: boolean) {
  document.documentElement.toggleAttribute("data-editor-dark", dark);
  appearance.setAttribute("aria-pressed", String(dark));
}
try {
  showAppearance(localStorage.getItem("editor-appearance") === "dark");
} catch {
  showAppearance(false);
}
appearance.addEventListener("click", () => {
  const dark = !document.documentElement.hasAttribute("data-editor-dark");
  showAppearance(dark);
  try { localStorage.setItem("editor-appearance", dark ? "dark" : "light"); } catch { /* Appearance remains usable. */ }
});
