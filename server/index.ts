import type { IncomingMessage, ServerResponse } from "node:http";
import { preview } from "vite";
import { desktopThemeMime, TelegramSession, ThemeUpdateError } from "./session.ts";

const host = "127.0.0.1";
const port = 4174;
const authority = `${host}:${port}`;
const origin = `http://${authority}`;
const telegram = new TelegramSession();

function json(response: ServerResponse, status: number, data: unknown) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(data));
}

async function passwordFrom(request: IncomingMessage) {
  if (request.headers["content-type"] !== "application/json") return undefined;
  let body = "";
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    body += chunk;
    if (Buffer.byteLength(body) > 4096) return undefined;
  }
  try {
    const { password } = JSON.parse(body);
    return typeof password === "string" && password.length > 0 ? password : undefined;
  } catch {
    return undefined;
  }
}

async function readThemeFile(request: IncomingMessage) {
  if (request.headers["content-type"] !== desktopThemeMime) {
    throw new ThemeUpdateError("Ожидается файл .tdesktop-theme.", 415);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 5 * 1024 * 1024) throw new ThemeUpdateError("Файл темы превышает 5 МиБ.", 413);
    chunks.push(chunk);
  }
  if (!size) throw new ThemeUpdateError("Файл темы пуст.", 400);
  return Buffer.concat(chunks, size);
}

async function api(request: IncomingMessage, response: ServerResponse) {
  // This custom header forces a preflight from another origin. We never enable CORS.
  if (request.headers["x-theme-editor"] !== "1" ||
      (request.headers.origin && request.headers.origin !== origin) ||
      (request.method === "POST" && request.headers.origin !== origin)) {
    return json(response, 403, { error: "Запрос отклонён локальным сервисом." });
  }

  try {
    const { pathname, searchParams } = new URL(request.url!, origin);
    if (request.method === "GET" && pathname === "/api/telegram/session") {
      return json(response, 200, telegram.state);
    }
    if (request.method === "GET" && pathname === "/api/telegram/theme") {
      const slug = searchParams.get("slug") ?? "";
      if (!/^[A-Za-z0-9_]{1,128}$/.test(slug)) {
        return json(response, 400, { error: "Укажите короткое имя темы." });
      }
      const theme = await telegram.getTheme(slug);
      return theme ? json(response, 200, theme) : json(response, 409, { error: "Сначала войдите в Telegram." });
    }
    if (request.method === "POST" && pathname === "/api/telegram/theme") {
      const slug = searchParams.get("slug") ?? "";
      const id = searchParams.get("id") ?? "";
      const title = searchParams.get("title")?.trim();
      if (!/^[A-Za-z0-9_]{1,128}$/.test(slug) || !/^-?\d{1,19}$/.test(id)) {
        return json(response, 400, { error: "Сначала проверьте выбранную тему." });
      }
      if (title !== undefined && (!title || title.length > 128 || /[\r\n;]/.test(title))) {
        return json(response, 400, { error: "Проверьте новое название темы." });
      }
      return json(response, 200, await telegram.updateTheme(slug, id, await readThemeFile(request), title));
    }
    if (request.method === "POST" && pathname === "/api/telegram/publication") {
      const slug = searchParams.get("slug") ?? "";
      const title = searchParams.get("title")?.trim() ?? "";
      if (!/^[A-Za-z0-9_]{0,128}$/.test(slug) || !title || title.length > 128 || /[\r\n;]/.test(title)) {
        return json(response, 400, { error: "Проверьте название и короткое имя новой темы." });
      }
      return json(response, 200, await telegram.createTheme(slug, title, await readThemeFile(request)));
    }
    if (request.method === "POST" && pathname === "/api/telegram/publication/check") {
      return json(response, 200, await telegram.createTheme("", ""));
    }
    if (request.method === "POST" && pathname === "/api/telegram/login") {
      if (telegram.start()) return json(response, 202, telegram.state);
    } else if (request.method === "POST" && pathname === "/api/telegram/password") {
      const password = await passwordFrom(request);
      if (!password) return json(response, 400, { error: "Введите пароль двухэтапной проверки." });
      if (telegram.submitPassword(password)) return json(response, 202, telegram.state);
    } else if (request.method === "POST" && pathname === "/api/telegram/logout") {
      if (await telegram.logout()) return json(response, 200, telegram.state);
    } else {
      return json(response, 404, { error: "Действие не найдено." });
    }
    return json(response, 409, { error: "Действие недоступно в текущем состоянии." });
  } catch (error) {
    if (error instanceof ThemeUpdateError) return json(response, error.status, { error: error.message });
    return json(response, 502, { error: "Telegram не выполнил запрос. Проверьте данные и попробуйте снова." });
  }
}

await preview({
  preview: { host, port, strictPort: true, cors: false },
  plugins: [{
    name: "local-telegram-service",
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.headers.host !== authority) {
          json(response, 403, { error: "Откройте локальный адрес редактора." });
        } else if (request.url?.startsWith("/api/telegram/")) {
          void api(request, response);
        } else {
          next();
        }
      });
    },
  }],
});
console.log(`Редактор с подключением Telegram: ${origin}`);
void telegram.restore();
