import { setupTelegramSession } from "./telegram-session";
import bindings from "../catalog/bindings.tsv?raw";
import palette from "../catalog/palette.tsv?raw";
import coverage from "../catalog/coverage.tsv?raw";
import extraFields from "../catalog/fields.tsv?raw";
import statuses from "../catalog/status.tsv?raw";
import { Palette, readDefaults } from "./palette.ts";
import { exportTheme, readTheme, readWallpaper, wallpaperBlob, type ImportedTheme, type Wallpaper } from "./theme.ts";
import { loadDraft, saveDraft } from "./editor-draft.ts";
import "./style.css";
import "./workspace.css";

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
  state: card.querySelector("select"),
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

function updatePreview() {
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

function renderControls(example: typeof examples[number]) {
  example.controls.clear();
  example.properties.replaceChildren();
  const selected = example.state?.value ?? "normal";
  example.card.dataset.state = selected;
  for (const binding of example.bindings.filter(({ state }) => state === selected)) {
    const label = document.createElement("dt");
    label.textContent = binding.description;
    const value = document.createElement("dd");
    const link = document.createElement("a");
    link.href = sourceUrl(binding.source);
    link.textContent = binding.key;
    link.target = "_blank";
    link.rel = "noopener";
    const { picker, hex } = createColorInputs(binding.key, binding.description);
    value.append(link, picker, hex);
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
    example.controls.set(binding.property, { key: binding.key, label, value, picker, hex });
  }
  for (const target of example.targets) {
    const control = example.controls.get(target.dataset.property ?? "");
    if (control) {
      target.setAttribute("aria-label", control.label.textContent ?? "");
    }
  }
}

for (const example of examples) {
  renderControls(example);
  example.state?.addEventListener("change", () => {
    renderControls(example);
    updatePreview();
  });
  for (const target of example.targets) {
    target.tabIndex = 0;
    target.setAttribute("role", "button");
    const selectProperty = (event: Event) => {
      const control = example.controls.get(target.dataset.property ?? "");
      if (!control) {
        return;
      }
      event.stopPropagation();
      for (const item of example.controls.values()) {
        item.value.classList.toggle("selected-property", item === control);
      }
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
  return [...metadataInputs.values()].every((input) => input.reportValidity());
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
  try {
    const wallpaper = await readWallpaper(file);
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
  void import("./telegram-check.ts").then(({ setupTelegramLibrary }) => {
    setupTelegramLibrary((theme, name) => {
      if (fileInput.disabled || wallpaperInput.disabled) {
        throw new Error("Дождитесь завершения операции с файлом и откройте тему снова.");
      }
      openImportedTheme(theme, name);
      myThemes.open = false;
      themeStatus.tabIndex = -1;
      themeStatus.focus();
    });
  }).catch(() => {
    libraryLoading = false;
    container.textContent = "Не удалось загрузить подключение Telegram. Откройте раздел заново.";
  });
}
myThemes.addEventListener("toggle", loadLibrary);
for (const link of document.querySelectorAll<HTMLAnchorElement>('a[href="#my-themes"]')) {
  link.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    myThemes.open = true;
    // Run after fragment navigation so the disclosure keeps keyboard focus.
    requestAnimationFrame(() => myThemes.querySelector("summary")?.focus({ preventScroll: true }));
  });
}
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
  try {
    openImportedTheme(await readTheme(file, defaults), file.name);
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
  return invalidColor?.reportValidity() ?? true;
}

exportButton.addEventListener("click", async () => {
  if (!validateThemeExport()) return;
  exportButton.disabled = true;
  fileInput.disabled = true;
  const imported = activeTheme;
  try {
    const file = await exportTheme(currentPalette, imported, wallpaperOverride);
    const originalName = imported?.source instanceof File ? imported.source.name : "telegram";
    const name = originalName.replace(/\.(tdesktop-theme|tdesktop-palette|zip|txt)$/i, "");
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name}-edited.tdesktop-theme`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    themeStatus.textContent = `Подготовлен файл «${link.download}».`;
  } catch (error) {
    themeStatus.textContent = error instanceof Error ? error.message : "Не удалось сохранить тему.";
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
  filterSearch();
});

const search = getElement<HTMLInputElement>("component-search");
const sceneGroup = getElement<HTMLSelectElement>("scene-group");
const sceneGroups = {
  chats: ["unread-dot", "unread-badge", "active-button", "chat-folder", "chat-archive", "chat-search"],
  messages: ["reply", "service-message", "message-status", "photo-media", "video-media", "file-media", "audio-media", "voice-media", "link-preview", "poll", "reaction", "bot-keyboard", "compose", "comments", "message-notification"],
  menus: ["menu-action", "toast"],
} as const;
sceneGroup.addEventListener("change", filterSearch);
document.querySelector('a[href="#palette-catalog"]')?.addEventListener("click", () => { paletteCatalog.open = true; });


function filterSearch() {
  const query = search.value.trim().toLocaleLowerCase();
  let visible = 0;
  for (const example of examples) {
    const title = example.card.querySelector(".component-header")?.textContent ?? "";
    const matches = example.bindings.some(({ key, description }) =>
      key.toLocaleLowerCase().includes(query) || description.toLocaleLowerCase().includes(query));
    const component = example.card.dataset.component ?? "";
    const group = Object.entries(sceneGroups).find(([, keys]) => (keys as readonly string[]).includes(component))?.[0] ?? "settings";
    example.card.hidden = (sceneGroup.value !== "all" && sceneGroup.value !== group)
      || (!title.toLocaleLowerCase().includes(query) && !matches);
    if (!example.card.hidden) {
      visible++;
    }
  }
  getElement("no-components").hidden = visible !== 0;
  let catalogMatches = 0;
  for (const term of document.querySelectorAll<HTMLElement>("#catalog-keys dt")) {
    const detail = term.nextElementSibling as HTMLElement;
    const text = `${term.textContent} ${detail.textContent}`.toLocaleLowerCase();
    term.hidden = detail.hidden = !text.includes(query);
    catalogMatches += Number(!term.hidden);
  }
  getElement("no-catalog-keys").hidden = catalogMatches > 0;
}

search.addEventListener("input", () => {
  if (search.value.trim()) {
    paletteCatalog.open = true;
  }
  filterSearch();
});

if (location.origin === "http://127.0.0.1:4174") {
  void setupTelegramSession(
    getElement<HTMLInputElement>("cloud-shortname"),
    getElement<HTMLInputElement>("cloud-name"),
    async () => {
      if (!validateThemeExport()) return;
      return exportTheme(currentPalette, activeTheme, wallpaperOverride, { includeDefaults: true });
    },
  );
}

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
  draftWrite = draftWrite.then(() => saveDraft(pending.palette.fields, pending.theme, pending.wallpaper)).then(() => {}, () => {
    draftStatus.textContent = "Не удалось сохранить черновик в браузере.";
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

void (async () => {
  try {
    const draft = await loadDraft();
    if (!draft || edited) return;
    const theme = draft.imported ? await readTheme(draft.imported.source, defaults) : undefined;
    if (edited) return;
    if (theme && draft.imported) theme.palette = new Palette(defaults, draft.imported.fields);
    renderSnapshot({ palette: new Palette(defaults, draft.fields), theme, wallpaper: draft.wallpaper });
    draftStatus.textContent = "Черновик восстановлен.";
  } catch {
    draftStatus.textContent = "Не удалось восстановить черновик.";
  }
})();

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
