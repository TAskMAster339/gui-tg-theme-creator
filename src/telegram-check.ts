import { Long, TelegramClient } from "@mtcute/web";
import QRCode from "qrcode";
import defaultsText from "../catalog/palette.tsv?raw";
import { readDefaults } from "./palette.ts";
import { readTheme } from "./theme.ts";

declare const __TELEGRAM_DEV_API_ID__: string;
declare const __TELEGRAM_DEV_API_HASH__: string;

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
const writeForm = document.querySelector<HTMLFormElement>("#write-theme")!;
const testFile = document.querySelector<HTMLInputElement>("#test-file")!;
const updateTest = document.querySelector<HTMLButtonElement>("#update-test")!;
const testLink = document.querySelector<HTMLAnchorElement>("#test-link")!;
let testTheme: { id: string; slug: string } | undefined;
let creationSent = false;
const defaults = readDefaults(defaultsText);
let client: TelegramClient | undefined;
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
  for (const theme of result.themes) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = theme.title;
    row.append(button);
    button.addEventListener("click", () => void run(async () => {
      status.textContent = "Загружаем файл темы…";
      const selected = await tg.call({
        _: "account.getTheme",
        format: "tdesktop",
        theme: { _: "inputThemeSlug", slug: theme.slug },
      });
      const document = selected.document;
      if (document?._ !== "document") throw new Error("У темы нет файла для Telegram Desktop.");
      if (document.size > 5 * 1024 * 1024) throw new Error("Файл темы превышает 5 МиБ.");
      const bytes = await tg.downloadAsBuffer({
        _: "inputDocumentFileLocation",
        id: document.id,
        accessHash: document.accessHash,
        fileReference: document.fileReference,
        thumbSize: "",
      }, { dcId: document.dcId, fileSize: document.size });
      const imported = await readTheme(new Blob([new Uint8Array(bytes)]), defaults);
      status.textContent = `«${selected.title}»: прочитано полей — ${imported.palette.fields.size}, встроенные обои — ${imported.wallpaper ? "есть" : "нет"}.`;
    }));
    themes.append(row);
  }
  status.textContent = result.themes.length ? `Получено тем: ${result.themes.length}.` : "В Telegram нет тем для показа.";
}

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
    const tg = new TelegramClient({ apiId, apiHash, storage: "telegram-theme-editor-t026" });
    client = tg;
    try {
      status.textContent = "Подключаемся к Telegram…";
      await tg.start({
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
      });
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
    library.hidden = false;
    await listThemes(tg);
  });
});

refresh.addEventListener("click", () => void run(async () => {
  if (client) await listThemes(client);
}));

writeForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const tg = client;
  const file = testFile.files?.[0];
  const action = event.submitter?.getAttribute("value");
  const target = testTheme;
  if (!tg || !file || (action !== "create" && action !== "update")) return;
  if (action === "create" ? creationSent : !target) return;
  void run(async () => {
    await readTheme(file, defaults);
    status.textContent = "Загружаем тестовый файл…";
    const fileName = "test.tdesktop-theme";
    const upload = await tg.uploadFile({ file, fileName });
    const uploaded = await tg.call({
      _: "account.uploadTheme", file: upload.inputFile, fileName, mimeType: "application/x-tgtheme-tdesktop",
    });
    if (uploaded._ !== "document") throw new Error("Telegram не вернул загруженный файл.");
    const document = {
      _: "inputDocument" as const, id: uploaded.id,
      accessHash: uploaded.accessHash, fileReference: uploaded.fileReference,
    };
    if (action === "create") {
      creationSent = true;
      const button = event.submitter as HTMLButtonElement;
      button.disabled = true;
      try {
        const created = await tg.call({
          _: "account.createTheme", title: "T026 Desktop Test", slug: "", document,
        }, { maxRetryCount: 0, timeout: 30_000 });
        testTheme = { id: created.id.toString(), slug: created.slug };
        testLink.href = `https://t.me/addtheme/${encodeURIComponent(created.slug)}`;
        testLink.hidden = updateTest.hidden = false;
        status.textContent = `Тема создана. ID: ${testTheme.id}. Короткое имя: ${testTheme.slug}.`;
      } catch (error) {
        const detail = error instanceof Error ? error.message : "Нет ответа.";
        throw new Error(`Создание не подтверждено. Проверьте список тем перед новой попыткой. ${detail}`);
      }
      return;
    }
    if (!target) return;
    const current = await tg.call({
      _: "account.getTheme", format: "tdesktop", theme: { _: "inputThemeSlug", slug: target.slug },
    });
    if (!current.creator || current.id.toString() !== target.id) {
      throw new Error("Telegram вернул другую тему или аккаунт не является владельцем.");
    }
    const theme = { _: "inputTheme" as const, id: current.id, accessHash: current.accessHash };
    await tg.call({ _: "account.updateTheme", format: "tdesktop", theme, document });
    const saved = await tg.call({ _: "account.getTheme", format: "tdesktop", theme });
    if (saved.id.toString() !== target.id || saved.slug !== target.slug ||
        saved.document?._ !== "document" || !saved.document.id.equals(uploaded.id)) {
      throw new Error("Telegram не подтвердил новый файл по прежнему ID и короткому имени.");
    }
    status.textContent = `Файл обновлён. ID и короткое имя сохранены: ${target.id} · ${target.slug}.`;
  });
});

logout.addEventListener("click", () => void run(async () => {
  if (!client) return;
  await client.logOut();
  await client.destroy();
  client = undefined;
  testTheme = undefined;
  creationSent = false;
  writeForm.reset();
  writeForm.querySelector("button")!.disabled = false;
  testLink.hidden = updateTest.hidden = true;
  testLink.removeAttribute("href");
  themes.replaceChildren();
  library.hidden = true;
  connect.hidden = false;
  status.textContent = "Сессия Telegram отключена.";
}));
