import type { IncomingMessage, ServerResponse } from "node:http";
import { preview } from "vite";
import { TelegramSession } from "./session.ts";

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
  } catch {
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
