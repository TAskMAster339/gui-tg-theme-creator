import type { Palette } from "./palette.ts";
import { platformColor, type ThemePlatform } from "./platform-themes.ts";
import "./theme-tour.css";

interface Message {
  text: string;
  time: string;
  outgoing?: boolean;
  quote?: string;
  file?: string;
  link?: string;
}

interface Chat {
  name: string;
  avatar: string;
  tone: number;
  summary: string;
  status: string;
  unread?: number;
  muted?: boolean;
  messages: Message[];
}

const chats: Chat[] = [
  {
    name: "Лена Морозова", avatar: "ЛМ", tone: 4, summary: "Встретимся у входа?", status: "в сети",
    messages: [
      { text: "Нашла короткий маршрут через набережную. Встретимся у входа?", time: "16:42" },
      { text: "Да, буду в шесть. Захвачу термос.", time: "16:43", outgoing: true, quote: "Встретимся у входа?" },
      { text: "Сохрани на всякий случай", time: "16:44", file: "Маршрут.pdf" },
      { text: "Я отметила точку встречи на карте.", time: "16:45", outgoing: true, link: "Карта маршрута" },
    ],
  },
  {
    name: "Редакция", avatar: "Р", tone: 5, summary: "Анна: отправила расписание", status: "6 участников", unread: 3,
    messages: [
      { text: "Анна: на эту неделю всё по плану. Новый выпуск выйдет в пятницу.", time: "12:18" },
      { text: "Обновила расписание встреч. Можно сохранить себе.", time: "12:19", file: "Расписание.pdf" },
      { text: "Спасибо, посмотрю сегодня вечером.", time: "12:24", outgoing: true },
    ],
  },
  {
    name: "Книжный клуб", avatar: "КК", tone: 2, summary: "Следующая встреча в субботу", status: "24 участника", unread: 8, muted: true,
    messages: [
      { text: "Следующая встреча в субботу. Начнём с третьей главы.", time: "10:08" },
      { text: "Я принесу свой экземпляр.", time: "10:20", outgoing: true },
      { text: "Здорово! Вот список вопросов к обсуждению.", time: "10:26", file: "Вопросы.pdf" },
    ],
  },
  {
    name: "Заметки", avatar: "З", tone: 7, summary: "Идеи для следующей поездки", status: "Личная папка",
    messages: [
      { text: "Идеи для следующей поездки", time: "09:04", outgoing: true },
      { text: "Сохранить список мест", time: "09:05", outgoing: true, file: "Поездка.pdf" },
    ],
  },
];

const roles = {
  "list-bg": "dialogsBg", "list-title": "dialogsNameFg", "list-text": "dialogsTextFg",
  "row-over": "dialogsBgOver", "row-active": "dialogsBgActive",
  "active-title": "dialogsNameFgActive", "active-text": "dialogsTextFgActive",
  "badge": "dialogsUnreadBg", "badge-muted": "dialogsUnreadBgMuted", "badge-text": "dialogsUnreadFg",
  "bar": "topBarBg", "title": "windowBoldFgOver", "muted": "windowSubTextFg",
  "line": "boxDividerBg", "accent": "windowActiveTextFg",
  "in-bg": "msgInBg", "in-text": "historyTextInFg", "in-link": "historyLinkInFg",
  "in-time": "msgInDateFg", "in-reply": "msgInReplyBarColor", "in-file": "historyFileNameInFg",
  "out-bg": "msgOutBg", "out-text": "historyTextOutFg", "out-link": "historyLinkOutFg",
  "out-time": "msgOutDateFg", "out-reply": "msgOutReplyBarColor", "out-file": "historyFileNameOutFg",
  "checks": "historyOutIconFg", "service-bg": "msgServiceBg", "service-text": "msgServiceFg",
  "compose-bg": "historyComposeAreaBg", "compose-text": "historyComposeAreaFg",
  "placeholder": "historyComposeAreaFgService", "attach": "historyComposeIconFg", "send": "historySendIconFg",
  "avatar-text": "historyPeerUserpicFg",
};

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function paintAvatar(avatar: HTMLElement, chat: Chat) {
  avatar.textContent = chat.avatar;
  avatar.style.setProperty("--tour-avatar-top", `var(--tour-avatar-${chat.tone}-top)`);
  avatar.style.setProperty("--tour-avatar-bottom", `var(--tour-avatar-${chat.tone}-bottom)`);
}

export function setupThemeTour(
  preview: HTMLElement,
  editor: HTMLElement,
  getTheme: () => { palette: Palette; base: Palette; wallpaperUrl?: string; tiled: boolean },
) {
  const platformPicker = preview.querySelector<HTMLSelectElement>("#tour-platform")!;
  const stage = preview.querySelector<HTMLElement>("#tour-window")!;
  const thread = preview.querySelector<HTMLElement>("#tour-thread")!;
  const roster = preview.querySelector<HTMLUListElement>("#tour-chats")!;
  const messages = preview.querySelector<HTMLOListElement>("#tour-messages")!;
  const search = preview.querySelector<HTMLInputElement>("#tour-search")!;
  const compose = preview.querySelector<HTMLInputElement>("#tour-compose")!;
  const noChats = preview.querySelector<HTMLElement>("#tour-no-chats")!;
  const conversationTitle = preview.querySelector<HTMLElement>("#tour-conversation-title")!;
  const conversationStatus = preview.querySelector<HTMLElement>("#tour-conversation-status")!;
  const currentAvatar = preview.querySelector<HTMLElement>("#tour-current-avatar")!;
  const wallpaperNote = preview.querySelector<HTMLElement>("#tour-wallpaper-note")!;

  const entries = chats.map((chat) => {
    const avatar = element("span", "tour-avatar");
    avatar.setAttribute("aria-hidden", "true");
    paintAvatar(avatar, chat);
    const details = element("span", "tour-row-details");
    details.append(element("strong", "tour-row-title", chat.name), element("span", "tour-row-text", chat.summary));
    const button = element("button", "tour-chat");
    button.type = "button";
    button.append(avatar, details);
    if (chat.unread) button.append(element("span", chat.muted ? "tour-badge muted" : "tour-badge", String(chat.unread)));
    const row = element("li", "tour-chat-row");
    row.append(button);
    roster.append(row);
    button.addEventListener("click", () => showChat(chat));
    return { chat, button, row };
  });

  function showChat(chat: Chat) {
    for (const entry of entries) entry.button.setAttribute("aria-pressed", String(entry.chat === chat));
    conversationTitle.textContent = chat.name;
    conversationStatus.textContent = chat.status;
    paintAvatar(currentAvatar, chat);
    messages.replaceChildren(...chat.messages.map((message) => {
      const row = element("li", message.outgoing ? "tour-message outgoing" : "tour-message");
      if (message.quote) row.append(element("blockquote", "tour-quote", message.quote));
      row.append(element("p", "tour-message-text", message.text));
      if (message.file) {
        const file = element("div", "tour-file");
        file.append(element("span", "tour-file-type", "PDF"), element("strong", "tour-file-name", message.file));
        row.append(file);
      }
      if (message.link) row.append(element("span", "tour-message-link", message.link));
      const meta = element("div", "tour-message-meta", message.time);
      if (message.outgoing) meta.append(element("span", "tour-checks", "✓✓"));
      row.append(meta);
      return row;
    }));
    thread.scrollTop = 0;
    compose.value = "";
  }

  function update() {
    if (preview.hidden) return;
    const { palette, base, wallpaperUrl, tiled } = getTheme();
    const platform = platformPicker.value as ThemePlatform;
    for (const [role, key] of Object.entries(roles)) {
      const source = platform !== "tdesktop" && role === "active-title" ? roles["list-title"]
        : platform !== "tdesktop" && role === "active-text" ? roles["list-text"] : key;
      stage.style.setProperty(`--tour-${role}`, platformColor(platform, source, palette, base));
    }
    for (const { tone } of chats) {
      stage.style.setProperty(`--tour-avatar-${tone}-top`, platformColor(platform, `historyPeer${tone}UserpicBg`, palette, base));
      stage.style.setProperty(`--tour-avatar-${tone}-bottom`, platformColor(platform, `historyPeer${tone}UserpicBg2`, palette, base));
    }
    thread.style.setProperty("--tour-wallpaper", wallpaperUrl ? `url("${wallpaperUrl}")` : "");
    thread.classList.toggle("has-wallpaper", Boolean(wallpaperUrl));
    thread.classList.toggle("tiled", tiled);
    wallpaperNote.hidden = !wallpaperUrl || platform === "tdesktop" || platform === "android";
  }

  function showRoute() {
    const show = location.hash === "#preview";
    if (show === !preview.hidden) return;
    editor.hidden = show;
    preview.hidden = !show;
    if (show) {
      update();
      preview.querySelector<HTMLElement>("#theme-tour-title")!.focus({ preventScroll: true });
      preview.scrollIntoView({ block: "start" });
    } else {
      const entry = editor.querySelector<HTMLElement>("#open-theme-preview")!;
      entry.focus({ preventScroll: true });
      entry.scrollIntoView({ block: "nearest" });
    }
  }

  search.addEventListener("input", () => {
    const query = search.value.trim().toLocaleLowerCase();
    for (const { chat, row } of entries) row.hidden = !chat.name.toLocaleLowerCase().includes(query);
    noChats.hidden = entries.some(({ row }) => !row.hidden);
  });
  platformPicker.addEventListener("change", update);
  globalThis.addEventListener("hashchange", showRoute);
  showChat(chats[0]);
  showRoute();
  return update;
}
