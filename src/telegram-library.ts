import { Long, TelegramClient, type tl } from "@mtcute/web";
import QRCode from "qrcode";
import defaultsText from "../catalog/palette.tsv?raw";
import { beginPublication, clearPublication, loadPendingPublication } from "./editor-draft.ts";
import { Palette, readDefaults } from "./palette.ts";
import { nativePlatforms, platforms, type ThemePlatform } from "./platform-themes.ts";
import libraryMarkup from "./telegram-library.html?raw";
import { readTheme, type ImportedTheme, type CloudThemeVersion } from "./theme.ts";

declare const __TELEGRAM_DEV_API_ID__: string;
declare const __TELEGRAM_DEV_API_HASH__: string;
const sessionStorageName = "telegram-theme-editor-t026";

function clearSessionStorage() {
  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(sessionStorageName);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Закройте другие вкладки редактора, чтобы очистить данные сессии."));
  });
}

interface CloudDraft {
  title: string;
  slug: string;
  source?: CloudThemeVersion;
  hasLocalWallpaper: boolean;
  exportFile(platform: ThemePlatform): Promise<Blob>;
  onSaved(version: CloudThemeVersion): void;
}

export function setupTelegramLibrary(
  openInEditor: (theme: ImportedTheme, name: string) => void,
  getDraft: () => CloudDraft | undefined,
  switchDraftAccount: (account?: number) => Promise<void>,
) {
  const container = document.querySelector("#telegram-library")!;
  const panel = container.closest("details")!;
  const entry = panel.querySelector("summary")!;
  container.innerHTML = libraryMarkup;
  const connect = document.querySelector<HTMLFormElement>("#connect")!;
  const apiIdInput = document.querySelector<HTMLInputElement>("#api-id")!;
  const apiHashInput = document.querySelector<HTMLInputElement>("#api-hash")!;
  apiIdInput.defaultValue = __TELEGRAM_DEV_API_ID__;
  apiHashInput.defaultValue = __TELEGRAM_DEV_API_HASH__;
  const passwordForm = document.querySelector<HTMLFormElement>("#password-form")!;
  const password = document.querySelector<HTMLInputElement>("#password")!;
  const status = document.querySelector("#status")!;
  const qr = document.querySelector<HTMLImageElement>("#qr")!;
  const library = document.querySelector<HTMLElement>("#library")!;
  const themes = document.querySelector("#themes")!;
  const refresh = document.querySelector<HTMLButtonElement>("#refresh")!;
  const logout = document.querySelector<HTMLButtonElement>("#logout")!;
  const writeForm = document.querySelector<HTMLFormElement>("#write-theme");
  const diagnostics = document.querySelector<HTMLElement>("#telegram-diagnostics");
  const owner = document.querySelector<HTMLSelectElement>("#theme-owner")!;
  const filter = document.querySelector<HTMLInputElement>("#theme-filter")!;
  const linkForm = document.querySelector<HTMLFormElement>("#open-theme-link")!;
  const linkInput = document.querySelector<HTMLInputElement>("#theme-link")!;
  const defaults = readDefaults(defaultsText);
  let client: TelegramClient | undefined;
  let account: number | undefined;
  let acceptPassword: ((value: string) => void) | undefined;
  let qrGeneration = 0;
  let busy = false;

  function clearQr() {
    qrGeneration++;
    qr.hidden = true;
    qr.removeAttribute("src");
  }

  function showError(error: unknown) {
    status.textContent = error instanceof Error ? error.message : "Операция не выполнена.";
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    refresh.disabled = logout.disabled = true;
    try {
      await action();
    } catch (error) {
      showError(error);
    } finally {
      busy = false;
      refresh.disabled = logout.disabled = false;
    }
  }

  async function listThemes(tg: TelegramClient) {
    status.textContent = "Загружаем список тем…";
    const result = await tg.call({ _: "account.getThemes", format: "tdesktop", hash: Long.ZERO });
    if (result._ !== "account.themes") throw new Error("Telegram не вернул список тем.");
    themes.replaceChildren();
    for (const theme of [...result.themes].sort((a, b) => Number(Boolean(b.creator)) - Number(Boolean(a.creator)))) {
      const row = document.createElement("li");
      const card = document.createElement("article");
      card.className = "library-card";
      const label = document.createElement("p");
      label.className = "library-ownership";
      label.textContent = theme.creator ? "Моя тема" : "Другой автор";
      const title = document.createElement("h3");
      title.textContent = theme.title;
      const slug = document.createElement("p");
      slug.className = "library-slug";
      slug.textContent = theme.slug;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = !theme.creator ? "Открыть копию" : "Открыть тему";
      button.setAttribute("aria-label", `${button.textContent} «${theme.title}»`);
      row.dataset.search = `${theme.title} ${theme.slug}`.toLocaleLowerCase();
      row.dataset.owner = theme.creator ? "mine" : "other";
      card.append(label, title, slug, button);
      row.append(card);
      button.addEventListener("click", () => void run(() => openTheme(tg, theme.slug)));
      themes.append(row);
    }
    filterThemes();
    if (account !== undefined) await recoverPublication(account, result.themes);
  }

  function filterThemes() {
    const query = filter.value.trim().toLocaleLowerCase();
    let count = 0;
    for (const row of themes.querySelectorAll("li")) {
      row.hidden = !row.dataset.search?.includes(query) ||
        (owner.value !== "all" && row.dataset.owner !== owner.value);
      count += Number(!row.hidden);
    }
    status.textContent = count ? `Тем найдено: ${count}.`
      : query || owner.value !== "all" ? "Подходящих тем нет." : "В Telegram нет тем для показа.";
  }

  async function openTheme(tg: TelegramClient, slug: string) {
    status.textContent = "Загружаем файл темы…";
    const selected = await tg.call({
      _: "account.getTheme", format: "tdesktop", theme: { _: "inputThemeSlug", slug },
    });
    const document = selected.document;
    let file: File;
    if (document?._ === "document") {
      if (document.size > 5 * 1024 * 1024) throw new Error("Файл темы превышает 5 МиБ.");
      const bytes = await tg.downloadAsBuffer({
        _: "inputDocumentFileLocation", id: document.id, accessHash: document.accessHash,
        fileReference: document.fileReference, thumbSize: "",
      }, { dcId: document.dcId, fileSize: document.size });
      file = new File([new Uint8Array(bytes)], `${selected.slug}.tdesktop-theme`);
    } else if (selected.creator) {
      const base = new Palette(defaults).toThemeText({ includeDefaults: true });
      file = new File([base], `${selected.slug}.tdesktop-palette`);
    } else {
      throw new Error("У темы нет файла Telegram Desktop. Импортируйте локальный файл или начните с базовой палитры.");
    }
    const imported = await readTheme(file, defaults);
    if (selected.creator) {
      imported.cloud = {
        id: selected.id.toString(), slug: selected.slug, title: selected.title,
        documentId: document?._ === "document" ? document.id.toString() : undefined,
      };
    }
    const title = selected.title.replace(/[;\r\n]/g, " ").trim();
    imported.palette = imported.palette.withCloudField("name", title)
      .withCloudField("shortname", selected.creator ? selected.slug : "");
    openInEditor(imported, selected.title);
    status.textContent = `«${selected.title}»: прочитано полей — ${imported.palette.fields.size}, встроенные обои — ${imported.wallpaper ? "есть" : "нет"}.`;
  }

  filter.addEventListener("input", filterThemes);
  owner.addEventListener("change", filterThemes);
  linkForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const tg = client;
    if (!tg) return;
    const slug = /^(?:(?:https:\/\/)?t\.me\/addtheme\/)?([A-Za-z0-9_]{1,128})\/?$/i.exec(linkInput.value.trim())?.[1];
    if (!slug) {
      status.textContent = "Введите короткое имя или ссылку t.me/addtheme.";
      return;
    }
    void run(() => openTheme(tg, slug));
  });

  passwordForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const accept = acceptPassword;
    acceptPassword = undefined;
    accept?.(password.value);
    passwordForm.reset();
    passwordForm.hidden = true;
  });

  connect.addEventListener("submit", (event) => {
    event.preventDefault();
    if (busy || client) return;
    const apiId = Number(apiIdInput.value);
    if (!Number.isSafeInteger(apiId) || apiId < 1 || apiId > 0x7fffffff) {
      status.textContent = "Проверьте API ID.";
      apiIdInput.focus();
      return;
    }
    const apiHash = apiHashInput.value;
    connect.reset();
    connect.hidden = true;
    void run(async () => {
      const tg = new TelegramClient({ apiId, apiHash, storage: sessionStorageName });
      client = tg;
      try {
        status.textContent = "Подключаемся к Telegram…";
        const user = await tg.start({
          qrCodeHandler: (url) => {
            const generation = ++qrGeneration;
            void QRCode.toDataURL(url, { width: 220 }).then((image) => {
              if (generation !== qrGeneration) return;
              qr.src = image;
              qr.hidden = false;
              status.textContent = "Отсканируйте код в Telegram через «Настройки → Устройства».";
            }).catch(showError);
          },
          password: () => new Promise<string>((resolve) => {
            clearQr();
            status.textContent = "Введите пароль двухэтапной проверки.";
            acceptPassword = resolve;
            passwordForm.hidden = false;
            password.focus();
          }),
          invalidCodeCallback: () => {
            status.textContent = "Telegram отклонил пароль. Попробуйте ещё раз.";
          },
        });
        account = user.id;
      } catch (error) {
        client = undefined;
        await tg.destroy();
        connect.hidden = false;
        throw error;
      } finally {
        clearQr();
        acceptPassword = undefined;
        passwordForm.reset();
        passwordForm.hidden = true;
      }
      await switchDraftAccount(account);
      library.hidden = false;
      panel.dataset.connected = "true";
      entry.textContent = "Мои темы Telegram";
      saveButton.textContent = "Сохранить в Telegram";
      await listThemes(tg);
    });
  });

  refresh.addEventListener("click", () => void run(async () => {
    if (client) await listThemes(client);
  }));

  const saveButton = document.querySelector<HTMLButtonElement>("#save-cloud")!;
  const dialog = document.querySelector<HTMLDialogElement>("#cloud-save-dialog")!;
  const target = document.querySelector("#cloud-save-target")!;
  const metadataTarget = document.querySelector<HTMLElement>("#cloud-metadata-target")!;
  const copyTarget = document.querySelector<HTMLElement>("#cloud-copy-target")!;
  const platformInputs = new Map(nativePlatforms.map((platform) =>
    [platform, dialog.querySelector<HTMLInputElement>(`#cloud-platforms [value="${platform}"]`)!]));
  const androidSettings = dialog.querySelector<HTMLElement>("#cloud-android-settings")!;
  const replaceAndroidSettings = dialog.querySelector<HTMLInputElement>("#cloud-replace-android-settings")!;
  const androidInput = platformInputs.get("android")!;
  androidInput.addEventListener("change", () => {
    androidSettings.hidden = !draft?.source || !androidInput.checked;
    if (androidSettings.hidden) replaceAndroidSettings.checked = false;
  });
  const cloudWallpaperNote = dialog.querySelector<HTMLElement>("#cloud-platform-wallpaper")!;
  const copy = document.querySelector<HTMLButtonElement>("#cloud-save-copy")!;
  const renameOption = document.querySelector<HTMLElement>("#cloud-rename-option")!;
  const rename = document.querySelector<HTMLInputElement>("#cloud-rename")!;
  const update = document.querySelector<HTMLButtonElement>("#cloud-save-update")!;
  const saveStatus = document.querySelector("#cloud-save-status")!;
  const result = document.querySelector<HTMLElement>("#cloud-save-result")!;
  const link = document.querySelector<HTMLAnchorElement>("#cloud-saved-link")!;
  let draft: CloudDraft | undefined;
  const publicationPending = "Telegram не подтвердил публикацию. Обновите библиотеку, чтобы проверить результат.";

  function showSavedLink(slug: string, message: string) {
    link.href = `https://t.me/addtheme/${encodeURIComponent(slug)}`;
    result.hidden = false;
    saveStatus.textContent = message;
  }

  async function recoverPublication(
    accountId: number,
    available: tl.RawTheme[],
  ) {
    try {
      const pending = await loadPendingPublication(accountId);
      if (!pending) return;
      const published = available.find((theme) =>
        theme.creator && theme.document?._ === "document" && theme.document.id.toString() === pending);
      if (!published) {
        saveStatus.textContent = publicationPending;
        return;
      }
      await clearPublication(accountId, pending);
      showSavedLink(published.slug, "Публикация найдена в Telegram.");
    } catch {
      saveStatus.textContent = "Не удалось прочитать состояние публикации в браузере.";
    }
  }

  saveButton.addEventListener("click", async () => {
    const accountId = account;
    if (!client || accountId === undefined || library.hidden || busy) return;
    let publicationBlocked = false;
    let publicationMessage = publicationPending;
    try {
      publicationBlocked = Boolean(await loadPendingPublication(accountId));
    } catch {
      publicationBlocked = true;
      publicationMessage = "Для публикации требуется доступ к хранилищу браузера.";
    }
    if (account !== accountId || busy || dialog.open) return;
    draft = getDraft();
    if (!draft) return;
    if (!draft.source && !draft.title && !publicationBlocked) {
      document.querySelector<HTMLDetailsElement>("#theme-settings")!.open = true;
      document.querySelector<HTMLInputElement>("#cloud-name")!.focus();
      saveStatus.textContent = "Введите название и нажмите «Сохранить в Telegram».";
      return;
    }
    update.hidden = renameOption.hidden = !draft.source;
    copy.disabled = publicationBlocked || !draft.title;
    for (const input of platformInputs.values()) input.checked = !draft.source;
    androidSettings.hidden = true;
    replaceAndroidSettings.checked = false;
    cloudWallpaperNote.hidden = !draft.hasLocalWallpaper;
    copy.textContent = draft.source ? "Опубликовать копию" : "Опубликовать новую тему";
    rename.checked = false;
    metadataTarget.hidden = true;
    copyTarget.hidden = !draft.source;
    const publication = `«${draft.title || "Без названия"}». Короткое имя: ${copySlug(draft) || "назначит Telegram"}.`;
    target.textContent = draft.source
      ? `${draft.source.documentId ? "Обновить" : "Добавить"} Desktop-версию «${draft.source.title}» (t.me/addtheme/${draft.source.slug}).`
      : `Новая тема ${publication}`;
    copyTarget.textContent = `Копия ${publication}`;
    if (!draft.title) {
      (draft.source ? copyTarget : target).textContent += " Укажите название в редакторе, чтобы опубликовать тему.";
    }
    if (publicationBlocked) {
      (draft.source ? copyTarget : target).textContent += ` ${publicationMessage}`;
    }
    dialog.showModal();
  });

  function copySlug(selected: CloudDraft) {
    return selected.source?.slug.toLowerCase() === selected.slug.toLowerCase() ? "" : selected.slug;
  }

  rename.addEventListener("change", () => {
    if (!draft?.source) return;
    metadataTarget.hidden = !rename.checked;
    const slug = draft.slug || draft.source.slug;
    metadataTarget.textContent = `Название «${draft.title}». Ссылка t.me/addtheme/${slug}.`;
    if (slug !== draft.source.slug) metadataTarget.textContent += " Прежняя ссылка изменится.";
  });

  dialog.querySelector("form")!.addEventListener("submit", (event) => {
    const action = event.submitter?.getAttribute("value");
    if (action !== "update" && action !== "create") return;
    event.preventDefault();
    const tg = client;
    const accountId = account;
    const selected = draft;
    const changeMetadata = rename.checked;
    if (!tg || accountId === undefined || !selected || busy) return;
    const source = action === "update" ? selected.source : undefined;
    if (action === "update" && !source) return;
    const title = selected.title.trim();
    const slug = selected.slug.trim();
    const variants = nativePlatforms.filter((platform) => platformInputs.get(platform)!.checked);
    const allowReplacingAndroidSettings = replaceAndroidSettings.checked;
    if ((!source || changeMetadata) && !title) {
      target.textContent = "Укажите название в редакторе и откройте окно сохранения снова.";
      return;
    }
    dialog.close();
    void run(async () => {
      saveButton.disabled = true;
      result.hidden = true;
      let pending: string | undefined;
      const uploadVersion = async (platform: ThemePlatform) => {
        const file = await selected.exportFile(platform);
        const fileName = `theme.${platforms[platform].extension}`;
        const upload = await tg.uploadFile({ file, fileName });
        const uploaded = await tg.call({
          _: "account.uploadTheme",
          file: upload.inputFile,
          fileName,
          mimeType: `application/x-tgtheme-${platform}`,
        });
        if (uploaded._ !== "document") throw new Error("Telegram не принял файл темы.");
        return {
          _: "inputDocument" as const, id: uploaded.id, accessHash: uploaded.accessHash, fileReference: uploaded.fileReference,
        };
      };
      const readVersion = async (format: ThemePlatform, theme: tl.TypeInputTheme) => {
        try {
          return await tg.call({ _: "account.getTheme", format, theme });
        } catch (error) {
          if (error instanceof Error && error.message.includes("THEME_FORMAT_INVALID")) return undefined;
          throw error;
        }
      };
      const documentIdOf = (theme?: tl.RawTheme) =>
        theme?.document?._ === "document" ? theme.document.id.toString() : undefined;
      try {
        const assertCurrent = async (version: CloudThemeVersion) => {
          const current = await tg.call({
            _: "account.getTheme", format: "tdesktop", theme: { _: "inputThemeSlug", slug: version.slug },
          });
          if (!current.creator || current.id.toString() !== version.id) {
            throw new Error("Эту тему может обновить только её владелец.");
          }
          if (current.slug !== version.slug || current.title !== version.title ||
              (current.document?._ === "document" ? current.document.id.toString() : undefined) !== version.documentId) {
            throw new Error("Тема изменилась в Telegram. Откройте её из библиотеки заново перед обновлением.");
          }
          return { _: "inputTheme" as const, id: current.id, accessHash: current.accessHash };
        };
        saveStatus.textContent = "Подготавливаем файл темы…";
        const existing = new Map<ThemePlatform, string | undefined>();
        if (source) {
          const theme = await assertCurrent(source);
          for (const platform of variants) {
            existing.set(platform, documentIdOf(await readVersion(platform, theme)));
          }
        }
        const document = await uploadVersion("tdesktop");
        const documentId = document.id.toString();
        if (!source) {
          try {
            await beginPublication(accountId, documentId);
            pending = documentId;
          } catch {
            throw new Error("Публикация уже выполняется или браузер не смог сохранить её состояние. Обновите библиотеку.");
          }
        }
        saveStatus.textContent = "Сохраняем тему в Telegram…";
        const saved = source
          ? await tg.call({
              _: "account.updateTheme", format: "tdesktop", theme: await assertCurrent(source), document,
              ...(changeMetadata ? { title, ...(slug ? { slug } : {}) } : {}),
            }, { maxRetryCount: 0, timeout: 30_000 })
          : await tg.call({
              _: "account.createTheme", title, slug: copySlug(selected), document,
            }, { maxRetryCount: 0, timeout: 30_000 });
        if (source && saved.id.toString() !== source.id) throw new Error("Telegram вернул другой ID темы.");
        if (source && (!changeMetadata || !slug) && saved.slug !== source.slug) {
          throw new Error("Telegram изменил короткое имя темы. Откройте её заново из библиотеки.");
        }
        const version = { id: saved.id.toString(), slug: saved.slug, title: saved.title,
          documentId: documentIdOf(saved) ?? documentId };
        showSavedLink(saved.slug, variants.length
          ? "Desktop сохранён. Проверяем выбранные версии."
          : source ? "Тема обновлена." : "Тема опубликована.");
        selected.onSaved(version);
        if (pending) {
          await clearPublication(accountId, pending).catch(() => {
            saveStatus.textContent += " Не удалось очистить запись о публикации в браузере.";
          });
        }
        if (variants.length) {
          const theme = { _: "inputTheme" as const, id: saved.id, accessHash: saved.accessHash };
          const themeBySlug = { _: "inputThemeSlug" as const, slug: version.slug };
          const completed = [platforms.tdesktop.label as string];
          const failed: string[] = [];
          for (const platform of variants) {
            const label = platforms[platform].label;
            saveStatus.textContent = `Сохраняем ${label}… Готово: ${completed.join(", ")}.`;
            try {
              const document = await uploadVersion(platform);
              const current = await readVersion(platform, platform === "android" ? themeBySlug : theme);
              if (current && (!current.creator || current.id.toString() !== version.id ||
                  current.title !== version.title || current.slug !== version.slug)) {
                throw new Error("Тема изменилась. Откройте её из библиотеки заново.");
              }
              if (documentIdOf(current) !== existing.get(platform)) {
                throw new Error("Версия изменилась в Telegram. Откройте тему заново.");
              }
              const hasAndroidSettings = platform === "android" && Boolean(current?.settings?.length);
              if (hasAndroidSettings && !allowReplacingAndroidSettings) {
                throw new Error("Android открывает облачную цветовую схему. Разрешите её замену в окне сохранения или опубликуйте копию.");
              }

              let updateError: unknown;
              try {
                const updated = await tg.call({
                  _: "account.updateTheme", format: platform, theme, document,
                  ...(hasAndroidSettings ? { settings: [] } : {}),
                }, { maxRetryCount: 0, timeout: 30_000 });
                if (updated.id.toString() !== version.id || updated.slug !== version.slug) {
                  throw new Error("Telegram вернул другую тему.");
                }
              } catch (error) {
                updateError = error;
                if (platform !== "android") {
                  const result = await readVersion(platform, theme).catch(() => undefined);
                  if (documentIdOf(result) !== document.id.toString()) throw error;
                }
              }
              if (platform === "android") {
                // Android opens themes by slug and prioritizes settings over the document.
                const confirmed = await readVersion("android", themeBySlug);
                if (confirmed?.settings?.length) {
                  throw new Error("По ссылке всё ещё открывается облачная цветовая схема. Скачайте файл Android или опубликуйте копию.",
                    { cause: updateError });
                }
                if (confirmed?.id.toString() !== version.id || documentIdOf(confirmed) !== document.id.toString()) {
                  throw new Error("Telegram ещё не отдаёт новый файл Android по ссылке.", { cause: updateError });
                }
              }
              completed.push(label);
            } catch (error) {
              failed.push(`${label} (${error instanceof Error ? error.message : "ошибка записи"})`);
            }
          }
          showSavedLink(saved.slug, `Сохранены версии: ${completed.join(", ")}.` +
            (failed.length ? ` Не подтверждены: ${failed.join(", ")}. Откройте сохранение и отметьте эти платформы для повтора.` : ""));
        }
        await listThemes(tg).catch(() => {
          saveStatus.textContent += " Обновите список тем вручную.";
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Операция не выполнена.";
        const code = typeof error === "object" && error !== null && "code" in error ? Number(error.code) : 0;
        if (pending && code >= 400 && code < 500) {
          try {
            await clearPublication(accountId, pending);
            pending = undefined;
          } catch {
            saveStatus.textContent = "Telegram отклонил публикацию. Не удалось очистить запись в браузере.";
            return;
          }
        }
        saveStatus.textContent = message.includes("SLUG_OCCUPIED") ? "Короткое имя занято. Выберите другое."
          : message.includes("SLUG_INVALID") ? "Telegram отклонил короткое имя. Выберите другое."
          : message.includes("TITLE_INVALID") ? "Telegram отклонил название темы. Измените его в редакторе."
          : /THEME_(FILE|MIME)_INVALID/.test(message) ? "Telegram отклонил файл темы. Попробуйте уменьшить встроенные обои."
          : pending ? publicationPending : message;
      } finally {
        saveButton.disabled = false;
      }
    });
  });

  document.querySelector("#cloud-copy-link")!.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(link.href);
      saveStatus.textContent = "Ссылка скопирована.";
    } catch {
      saveStatus.textContent = "Не удалось скопировать ссылку. Используйте ссылку «Открыть в Telegram».";
    }
  });

  logout.addEventListener("click", () => void run(async () => {
    if (!client) return;
    await client.logOut();
    await client.destroy();
    client = undefined;
    account = undefined;
    await switchDraftAccount();
    filter.value = linkInput.value = "";
    owner.value = "all";
    themes.replaceChildren();
    library.hidden = true;
    delete panel.dataset.connected;
    entry.textContent = "Войти в Telegram";
    saveButton.textContent = "Войти для сохранения в Telegram";
    result.hidden = true;
    saveStatus.textContent = "";
    connect.hidden = false;
    status.textContent = "Сессия Telegram отключена.";
    await clearSessionStorage();
  }));
}
