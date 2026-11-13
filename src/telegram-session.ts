type SessionState = {
  phase: "unconfigured" | "unavailable" | "idle" | "busy" | "qr" | "password" | "connected";
  message?: string;
  image?: string;
  expires?: number;
  account?: string;
};

type CloudTheme = { id: string; title: string; slug: string; owned: boolean };

class ResponseError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function element<T extends HTMLElement>(id: string) {
  return document.querySelector<T>(`#telegram-${id}`)!;
}

export async function setupTelegramSession(
  shortName: HTMLInputElement,
  draftName: HTMLInputElement,
  exportDraft: () => Promise<Blob | undefined>,
) {
  const section = element("session");
  const status = element("status");
  const result = element("result");
  const qr = element<HTMLImageElement>("qr");
  const form = element<HTMLFormElement>("password-form");
  const password = element<HTMLInputElement>("password");
  const login = element<HTMLButtonElement>("login");
  const lookup = element<HTMLButtonElement>("lookup");
  const update = element<HTMLButtonElement>("update");
  const publish = element<HTMLButtonElement>("publish");
  const checkPublication = element<HTMLButtonElement>("publication-check");
  const publishDialog = element<HTMLDialogElement>("publish-dialog");
  const publicationLinks = element("publication-links");
  const dialog = element<HTMLDialogElement>("update-dialog");
  const target = element("update-target");
  const renameOption = element("rename-option");
  const rename = element<HTMLInputElement>("rename");
  const renameLabel = element("rename-label");
  const logout = element<HTMLButtonElement>("logout");
  const confirm = form.querySelector("button")!;
  let state: SessionState;
  let pending = false;
  let refreshTimer: number | undefined;
  let selection: { slug: string; theme: CloudTheme } | undefined;
  let confirmation: { selection: NonNullable<typeof selection>; title: string } | undefined;
  let publication: URLSearchParams;

  function selectTheme(next?: typeof selection) {
    selection = next;
    update.hidden = state?.phase !== "connected" || !next?.theme.owned;
  }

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
    if (!response.ok) throw new ResponseError(data.error, response.status);
    return data as T;
  }

  function render(next: SessionState) {
    const previous = state?.phase;
    state = next;
    section.hidden = false;
    login.hidden = next.phase !== "idle";
    lookup.hidden = logout.hidden = next.phase !== "connected";
    publish.hidden = next.phase !== "connected";
    if (next.phase !== "connected") {
      checkPublication.hidden = true;
      publicationLinks.hidden = true;
    }
    if (next.phase !== "connected") selectTheme();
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
      selectTheme();
      const slug = shortName.value.trim();
      if (!slug || !shortName.reportValidity()) {
        shortName.focus();
        result.textContent = "Укажите короткое имя темы.";
        return;
      }
      const theme = await request<CloudTheme>(`theme?slug=${encodeURIComponent(slug)}`);
      if (shortName.value.trim() !== slug) return;
      selectTheme({ slug, theme });
      result.textContent = theme.owned ? `${theme.title} · ${theme.slug}`
        : `${theme.title} · ${theme.slug}. Обновить тему может только её владелец.`;
    });
  });
  shortName.addEventListener("input", () => {
    selectTheme();
    result.textContent = "";
  });

  update.addEventListener("click", () => {
    if (pending || !selection) return;
    const { slug, theme } = selection;
    if (shortName.value.trim() !== slug) {
      selectTheme();
      result.textContent = "Проверьте выбранную тему заново.";
      return;
    }
    const title = draftName.value.trim();
    confirmation = { selection, title };
    rename.checked = false;
    renameOption.hidden = !title || title === theme.title;
    renameLabel.textContent = `Переименовать в «${title}»`;
    target.textContent = `${theme.title} · ${theme.slug}`;
    dialog.returnValue = "";
    dialog.showModal();
  });
  dialog.querySelector("form")!.addEventListener("submit", (event) => {
    if ((event.submitter as HTMLButtonElement | null)?.value !== "update") return;
    event.preventDefault();
    dialog.close();
    const confirmed = confirmation;
    confirmation = undefined;
    if (!confirmed || confirmed.selection !== selection) return;
    const { slug, theme } = confirmed.selection;
    if (shortName.value.trim() !== slug) return;
    const params = new URLSearchParams({ slug, id: theme.id });
    if (rename.checked) params.set("title", confirmed.title);
    void act(update, async () => {
      const file = await exportDraft();
      if (!file) return;
      selectTheme();
      if (document.activeElement === document.body) lookup.focus();
      result.textContent = "Отправляем файл темы в Telegram…";
      const updated = await request<CloudTheme>(`theme?${params}`, {
        method: "POST",
        headers: { "Content-Type": "application/x-tgtheme-tdesktop" },
        body: file,
      });
      if (shortName.value.trim() === slug) selectTheme({ slug, theme: updated });
      result.textContent = `Тема «${updated.title}» обновлена для Desktop · ${updated.slug}`;
    });
  });

  function showPublication(theme: CloudTheme) {
    checkPublication.hidden = true;
    shortName.value = theme.slug;
    shortName.dispatchEvent(new Event("input"));
    selectTheme({ slug: theme.slug, theme });
    const slug = encodeURIComponent(theme.slug);
    element<HTMLAnchorElement>("published-theme").href = `https://t.me/addtheme/${slug}`;
    element<HTMLAnchorElement>("published-editor").href = `https://themes.contest.com/theme/${slug}?format=tdesktop`;
    publicationLinks.hidden = false;
    result.textContent = `Тема «${theme.title}» опубликована · ${theme.slug}`;
  }

  publish.addEventListener("click", () => {
    if (pending) return;
    if (!checkPublication.hidden) {
      checkPublication.focus();
      result.textContent = "Сначала проверьте результат предыдущей публикации.";
      return;
    }
    const title = draftName.value.trim();
    const slug = shortName.value.trim();
    if (!draftName.reportValidity() || !shortName.reportValidity()) return;
    if (!title || title.length > 128) {
      draftName.focus();
      result.textContent = "Введите название новой темы длиной до 128 символов.";
      return;
    }
    publication = new URLSearchParams({ title, slug });
    element("publish-target").textContent = slug
      ? `«${title}» · ${slug}`
      : `«${title}». Короткое имя назначит Telegram.`;
    publishDialog.showModal();
  });
  publishDialog.querySelector("form")!.addEventListener("submit", (event) => {
    if ((event.submitter as HTMLButtonElement | null)?.value !== "publish") return;
    event.preventDefault();
    publishDialog.close();
    void act(publish, async () => {
      const file = await exportDraft();
      if (!file) return;
      publicationLinks.hidden = true;
      result.textContent = "Публикуем тему в Telegram…";
      try {
        const theme = await request<CloudTheme>(`publication?${publication}`, {
          method: "POST",
          headers: { "Content-Type": "application/x-tgtheme-tdesktop" },
          body: file,
        });
        showPublication(theme);
      } catch (error) {
        if (!(error instanceof ResponseError) || error.status === 425) {
          checkPublication.hidden = false;
          throw new Error("Результат публикации неизвестен. Нажмите «Проверить публикацию».");
        }
        throw error;
      }
    });
  });
  checkPublication.addEventListener("click", () => {
    void act(checkPublication, async () => {
      try {
        showPublication(await request<CloudTheme>("publication/check", { method: "POST" }));
      } catch (error) {
        if (error instanceof ResponseError && error.status === 404) checkPublication.hidden = true;
        throw error;
      }
    });
  });

  await refresh();
}
