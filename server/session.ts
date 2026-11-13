import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Api, Logger, TelegramClient } from "teleproto";
import { RPCError } from "teleproto/errors";
import { StringSession } from "teleproto/sessions";
import { CustomFile } from "teleproto/client/uploads";
import QRCode from "qrcode";

const profile = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "gui-tg-theme-creator");
const sessionFile = join(profile, "telegram.session");
const credentialsFile = join(profile, "telegram.json");

type Credentials = { apiId: number; apiHash: string };
export const desktopThemeMime = "application/x-tgtheme-tdesktop";

export class ThemeUpdateError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function themeDetails(theme: Api.Theme) {
  return { id: theme.id.toString(), title: theme.title, slug: theme.slug, owned: theme.creator === true };
}
type State =
  | { phase: "unconfigured" | "unavailable" | "idle" | "busy"; message?: string }
  | { phase: "qr"; image: string; expires: number }
  | { phase: "password"; message?: string }
  | { phase: "connected"; account: string };

function rpcError(error: unknown): string {
  return typeof error === "object" && error !== null && "errorMessage" in error
    ? String(error.errorMessage) : "";
}

function rejectedRequest(error: unknown) {
  return error instanceof RPCError && [400, 401, 403, 404, 406, 420, 429].includes(error.code ?? 0);
}

function errorCodeSuffix(error: unknown) {
  const code = rpcError(error);
  return /^[A-Z][A-Z0-9_]{0,79}$/.test(code) ? ` (${code})` : "";
}

function createClient(credentials: Credentials, session = "") {
  const logger = new Logger();
  // RPC failures are reported through the API without logging request details.
  logger.handler = () => {};
  return new TelegramClient(new StringSession(session), credentials.apiId, credentials.apiHash, {
    deviceModel: "Telegram Theme Editor",
    connectionRetries: 2,
    requestRetries: 2,
    floodSleepThreshold: 0,
    baseLogger: logger,
  });
}

export class TelegramSession {
  state: State = { phase: "busy", message: "Проверяем сохранённую сессию…" };
  private credentials?: Credentials;
  private client?: TelegramClient;
  private acceptPassword?: (password: string) => void;
  private updatingTheme = false;
  private pendingPublication?: { documentId: string; title: string };
  private lastPublication?: ReturnType<typeof themeDetails>;

  async restore() {
    try {
      const config: Credentials = JSON.parse(await readFile(credentialsFile, "utf8"));
      if (!Number.isSafeInteger(config.apiId) || config.apiId <= 0 || config.apiId > 0x7fffffff ||
          typeof config.apiHash !== "string" || !/^[a-f0-9]{32}$/i.test(config.apiHash)) {
        throw new Error("Invalid API credentials");
      }
      this.credentials = config;
    } catch {
      this.state = { phase: "unconfigured" };
      return;
    }
    let client: TelegramClient | undefined;
    try {
      const saved = await readFile(sessionFile, "utf8");
      client = createClient(this.credentials, saved.trim());
      await client.connect();
      this.setAccount(await client.getMe());
      this.client = client;
    } catch (error) {
      await client?.destroy().catch(() => {});
      if (["AUTH_KEY_UNREGISTERED", "SESSION_REVOKED", "SESSION_EXPIRED"].includes(rpcError(error))) {
        await rm(sessionFile, { force: true }).catch(() => {});
        this.state = { phase: "idle", message: "Сессия завершена. Войдите снова." };
      } else {
        const absent = typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
        this.state = absent ? { phase: "idle" } : {
          phase: "unavailable",
          message: "Не удалось восстановить сессию. Перезапустите сервис для повторной попытки.",
        };
      }
    }
  }

  start() {
    if (!this.credentials || this.state.phase !== "idle") return false;
    this.state = { phase: "busy", message: "Запрашиваем QR-код…" };
    void this.signIn(this.credentials);
    return true;
  }

  private async signIn(credentials: Credentials) {
    const client = createClient(credentials);
    const abort = new AbortController();
    const timeout = setTimeout(() => {
      abort.abort();
      this.acceptPassword?.("");
    }, 5 * 60_000);
    let incorrectPassword = false;
    let user: Api.TypeUser | undefined;
    try {
      await client.connect();
      user = await client.signInUserWithQrCode(credentials, {
        abortSignal: abort.signal,
        qrCode: async ({ token, expires }) => {
          const image = await QRCode.toDataURL(`tg://login?token=${token.toString("base64url")}`, { width: 240 });
          if (!abort.signal.aborted && ["qr", "busy"].includes(this.state.phase)) {
            this.state = { phase: "qr", image, expires };
          }
        },
        password: () => new Promise<string>((resolve) => {
          if (abort.signal.aborted) {
            resolve("");
            return;
          }
          this.acceptPassword = resolve;
          this.state = { phase: "password", message: incorrectPassword ? "Неверный пароль. Попробуйте ещё раз." : undefined };
        }),
        onError: async (error) => {
          incorrectPassword = rpcError(error) === "PASSWORD_HASH_INVALID";
          return abort.signal.aborted || !incorrectPassword;
        },
      });
      await mkdir(profile, { recursive: true, mode: 0o700 });
      const temporary = `${sessionFile}.${process.pid}.tmp`;
      try {
        await writeFile(temporary, client.session.save() as string, { mode: 0o600, flag: "wx" });
        await rename(temporary, sessionFile);
      } finally {
        await rm(temporary, { force: true });
      }
      this.setAccount(user);
      this.client = client;
    } catch {
      if (user) await client.invoke(new Api.auth.LogOut()).catch(() => {});
      await client.destroy().catch(() => {});
      this.state = {
        phase: "idle",
        message: abort.signal.aborted ? "Время входа истекло. Запросите новый QR-код." : "Не удалось войти в Telegram. Проверьте параметры API и подключение.",
      };
    } finally {
      clearTimeout(timeout);
      this.acceptPassword = undefined;
    }
  }

  submitPassword(password: string) {
    if (!this.acceptPassword || this.state.phase !== "password") return false;
    const accept = this.acceptPassword;
    this.acceptPassword = undefined;
    this.state = { phase: "busy", message: "Проверяем пароль…" };
    accept(password);
    return true;
  }

  private setAccount(user: Api.TypeUser) {
    if (!(user instanceof Api.User)) throw new Error("No account");
    const name = [user.firstName, user.lastName].filter(Boolean).join(" ");
    this.state = { phase: "connected", account: user.username ? `${name} (@${user.username})` : name || user.id.toString() };
  }

  async logout() {
    if (!this.client || this.state.phase !== "connected" || this.updatingTheme) return false;
    const client = this.client;
    const connected = this.state;
    this.state = { phase: "busy", message: "Завершаем сессию…" };
    try {
      await client.invoke(new Api.auth.LogOut());
    } catch (error) {
      if (!["AUTH_KEY_UNREGISTERED", "SESSION_REVOKED", "SESSION_EXPIRED"].includes(rpcError(error))) {
        this.state = connected;
        throw error;
      }
    }
    this.client = undefined;
    this.pendingPublication = undefined;
    this.lastPublication = undefined;
    try {
      await rm(sessionFile, { force: true });
    } finally {
      await client.destroy().catch(() => {});
      this.state = { phase: "idle" };
    }
    return true;
  }

  async getTheme(slug: string) {
    if (!this.client || this.state.phase !== "connected") return undefined;
    return themeDetails(await this.findTheme(this.client, slug));
  }

  private async findTheme(client: TelegramClient, slug: string) {
    const theme = await client.invoke(new Api.account.GetTheme({
      format: "tdesktop",
      theme: new Api.InputThemeSlug({ slug }),
    }));
    if (!(theme instanceof Api.Theme)) throw new Error("Missing theme");
    return theme;
  }

  private async uploadTheme(client: TelegramClient, archive: Buffer) {
    const fileName = "theme.tdesktop-theme";
    let document: Api.TypeDocument;
    try {
      const file = await client.uploadFile({
        file: new CustomFile(fileName, archive.length, "", archive),
        workers: 1,
      });
      document = await client.invoke(new Api.account.UploadTheme({ file, fileName, mimeType: desktopThemeMime }));
    } catch (error) {
      if (rejectedRequest(error)) {
        throw new ThemeUpdateError(`Telegram отклонил загрузку файла темы${errorCodeSuffix(error)}.`, 400);
      }
      throw new ThemeUpdateError("Не удалось загрузить файл темы. Проверьте подключение и повторите попытку.", 502);
    }
    if (!(document instanceof Api.Document)) {
      throw new ThemeUpdateError("Telegram не принял файл темы.", 502);
    }
    return new Api.InputDocument({
      id: document.id,
      accessHash: document.accessHash,
      fileReference: document.fileReference,
    });
  }

  private async recoverPublication(client: TelegramClient) {
    const pending = this.pendingPublication;
    if (!pending) return undefined;
    try {
      const list = await client.api.account.getThemes({ format: "tdesktop", hash: 0n }, { timeout: 10_000 });
      if (list instanceof Api.account.Themes) {
        for (const theme of list.themes) {
          if (theme instanceof Api.Theme && theme.creator && theme.document instanceof Api.Document &&
              theme.document.id.toString() === pending.documentId) {
            this.pendingPublication = undefined;
            return this.lastPublication = themeDetails(theme);
          }
        }
      }
    } catch {
      // A failed lookup leaves the original publication unresolved.
    }
    throw new ThemeUpdateError(
      `Telegram не подтвердил публикацию «${pending.title}». Нажмите «Проверить публикацию», чтобы снова поискать тему.`, 425,
    );
  }

  async createTheme(slug: string, title: string, archive?: Buffer) {
    const client = this.client;
    if (!client || this.state.phase !== "connected") {
      throw new ThemeUpdateError("Сначала войдите в Telegram.", 409);
    }
    if (this.updatingTheme) {
      throw new ThemeUpdateError("Дождитесь завершения текущей операции с темой.", 409);
    }
    this.updatingTheme = true;
    try {
      if (this.pendingPublication) {
        if (!archive) return await this.recoverPublication(client);
        throw new ThemeUpdateError("Сначала проверьте предыдущую публикацию.", 425);
      }
      if (!archive) {
        if (this.lastPublication) return this.lastPublication;
        throw new ThemeUpdateError("Нет публикации, ожидающей проверки.", 404);
      }
      this.lastPublication = undefined;
      const document = await this.uploadTheme(client, archive);
      this.pendingPublication = { documentId: document.id.toString(), title };
      try {
        const created = await client.invoke(new Api.account.CreateTheme({ slug, title, document }), undefined, {
          maxRetryCount: 0,
          timeout: 30_000,
        });
        if (created instanceof Api.Theme) {
          this.pendingPublication = undefined;
          return this.lastPublication = themeDetails(created);
        }
      } catch (error) {
        const code = rpcError(error);
        if (["THEME_SLUG_OCCUPIED", "SLUG_OCCUPIED"].includes(code)) {
          this.pendingPublication = undefined;
          throw new ThemeUpdateError("Короткое имя уже занято. Выберите другое или оставьте поле пустым.", 409);
        }
        if (["THEME_TITLE_INVALID", "THEME_SLUG_INVALID", "SLUG_INVALID", "THEME_MIME_INVALID", "THEME_FILE_INVALID"].includes(code)) {
          this.pendingPublication = undefined;
          const field = code === "THEME_TITLE_INVALID" ? "название темы"
            : code.endsWith("SLUG_INVALID") ? "короткое имя" : "файл темы";
          throw new ThemeUpdateError(`Telegram отклонил ${field}${errorCodeSuffix(error)}.`, 400);
        }
        if (rejectedRequest(error)) {
          this.pendingPublication = undefined;
          throw new ThemeUpdateError(`Telegram отклонил создание темы${errorCodeSuffix(error)}.`, 400);
        }
      }
      return await this.recoverPublication(client);
    } finally {
      this.updatingTheme = false;
    }
  }

  async updateTheme(slug: string, expectedId: string, archive: Buffer, title?: string) {
    const client = this.client;
    if (!client || this.state.phase !== "connected") {
      throw new ThemeUpdateError("Сначала войдите в Telegram.", 409);
    }
    if (this.updatingTheme) {
      throw new ThemeUpdateError("Дождитесь завершения текущего обновления.", 409);
    }
    this.updatingTheme = true;
    try {
      const theme = await this.findTheme(client, slug);
      if (theme.id.toString() !== expectedId) {
        throw new ThemeUpdateError("Короткое имя теперь ведёт к другой теме. Проверьте тему заново.", 409);
      }
      if (!theme.creator) {
        throw new ThemeUpdateError("Обновить тему может только её владелец.", 403);
      }
      const document = await this.uploadTheme(client, archive);
      try {
        const updated = await client.invoke(new Api.account.UpdateTheme({
          format: "tdesktop",
          theme: new Api.InputTheme({ id: theme.id, accessHash: theme.accessHash }),
          document,
          title,
        }));
        if (updated instanceof Api.Theme && updated.id.toString() === expectedId) return themeDetails(updated);
      } catch (error) {
        if (rpcError(error) === "THEME_TITLE_INVALID") {
          throw new ThemeUpdateError("Telegram отклонил новое название темы.", 400);
        }
      }
      throw new ThemeUpdateError("Telegram не подтвердил обновление. Проверьте тему перед повторной попыткой.", 502);
    } finally {
      this.updatingTheme = false;
    }
  }
}
