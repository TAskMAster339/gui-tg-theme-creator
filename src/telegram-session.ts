type SessionState = {
  phase: "unconfigured" | "unavailable" | "idle" | "busy" | "qr" | "password" | "connected";
  message?: string;
  image?: string;
  expires?: number;
  account?: string;
};

function element<T extends HTMLElement>(id: string) {
  return document.querySelector<T>(`#telegram-${id}`)!;
}

export async function setupTelegramSession(shortName: HTMLInputElement) {
  const section = element("session");
  const status = element("status");
  const result = element("result");
  const qr = element<HTMLImageElement>("qr");
  const form = element<HTMLFormElement>("password-form");
  const password = element<HTMLInputElement>("password");
  const login = element<HTMLButtonElement>("login");
  const lookup = element<HTMLButtonElement>("lookup");
  const logout = element<HTMLButtonElement>("logout");
  const confirm = form.querySelector("button")!;
  let state: SessionState;
  let pending = false;
  let refreshTimer: number | undefined;

  async function request<T>(path: string, options: RequestInit = {}) {
    const response = await fetch(`/api/telegram/${path}`, {
      ...options,
      headers: { ...options.headers, "X-Theme-Editor": "1" },
      cache: "no-store",
    });
    if (!response.headers.get("content-type")?.includes("application/json")) {
      throw new Error("Локальный сервис Telegram недоступен.");
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data as T;
  }

  function render(next: SessionState) {
    const previous = state?.phase;
    state = next;
    section.hidden = false;
    login.hidden = next.phase !== "idle";
    lookup.hidden = logout.hidden = next.phase !== "connected";
    form.hidden = next.phase !== "password";
    const validQr = next.phase === "qr" && Boolean(next.expires && next.expires * 1000 > Date.now());
    qr.hidden = !validQr;
    if (validQr && next.image) {
      if (qr.getAttribute("src") !== next.image) qr.src = next.image;
    } else {
      qr.removeAttribute("src");
    }
    const messages = {
      unconfigured: "Чтобы подключить Telegram, укажите параметры API в локальном профиле и перезапустите сервис.",
      unavailable: "Сессия Telegram недоступна.",
      idle: "Telegram не подключён.",
      busy: "Подключаемся к Telegram…",
      qr: validQr
        ? "В Telegram на телефоне откройте «Настройки → Устройства → Подключить устройство» и отсканируйте QR-код."
        : "QR-код истёк. Ждём новый код…",
      password: "Введите пароль двухэтапной проверки Telegram.",
      connected: `Подключён аккаунт ${next.account}.`,
    };
    const message = next.message ?? messages[next.phase];
    if (status.textContent !== message) status.textContent = message;
    if (next.phase === "password" && previous !== "password") password.focus();

    window.clearTimeout(refreshTimer);
    if (["qr", "password", "busy"].includes(next.phase)) {
      refreshTimer = window.setTimeout(refresh, 1000);
    }
  }

  async function refresh() {
    if (pending) return;
    try {
      const next = await request<SessionState>("session");
      if (!pending) render(next);
    } catch {
      if (!section.hidden) {
        result.textContent = "Связь с локальным сервисом потеряна. Обновите страницу.";
        qr.hidden = true;
        qr.removeAttribute("src");
      }
    }
  }

  async function act(button: HTMLButtonElement, action: () => Promise<void>) {
    if (pending) return;
    pending = true;
    button.disabled = true;
    result.textContent = "";
    try {
      await action();
    } catch (error) {
      result.textContent = error instanceof Error ? error.message : "Запрос не выполнен.";
    } finally {
      pending = false;
      button.disabled = false;
      if (state && ["qr", "password", "busy"].includes(state.phase)) void refresh();
    }
  }

  function post(path: string, options: RequestInit = {}) {
    return request<SessionState>(path, { method: "POST", ...options });
  }

  login.addEventListener("click", () => void act(login, async () => render(await post("login"))));
  logout.addEventListener("click", () => void act(logout, async () => render(await post("logout"))));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void act(confirm, async () => {
      const body = JSON.stringify({ password: password.value });
      form.reset();
      render(await post("password", { headers: { "Content-Type": "application/json" }, body }));
    });
  });
  lookup.addEventListener("click", () => {
    void act(lookup, async () => {
      const slug = shortName.value.trim();
      if (!slug || !shortName.reportValidity()) {
        shortName.focus();
        result.textContent = "Укажите короткое имя темы.";
        return;
      }
      const theme = await request<{ title: string; slug: string }>(`theme?slug=${encodeURIComponent(slug)}`);
      result.textContent = `${theme.title} · ${theme.slug}`;
    });
  });
  shortName.addEventListener("input", () => { result.textContent = ""; });

  await refresh();
}
