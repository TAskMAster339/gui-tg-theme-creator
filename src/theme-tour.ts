import type { Palette } from "./palette.ts";
import { androidThemeFields, contrastingText, macosThemeFields, platformColor, type ThemePlatform } from "./platform-themes.ts";
import "./theme-tour.css";

import { tourChats, type TourMessage } from "./tour-fixtures.ts";
import pierImage from "../design/tour/baltic.webp";
import pierVideo from "../design/tour/pier.webm";
import pierVideoFallback from "../design/tour/pier.mp4";
import voiceSample from "../design/tour/voice.mp3";
import musicSample from "../design/tour/music.mp3";

type Chat = typeof tourChats[number];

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
  "avatar-text": "historyPeerUserpicFg", "search-bg": "boxSearchBg",
  "nav-bg": "sideBarBg", "nav-active": "sideBarBgActive", "nav-icon": "sideBarIconFg",
  "nav-active-icon": "sideBarIconFgActive", "nav-text": "sideBarTextFg", "nav-active-text": "sideBarTextFgActive",
  "story-start": "groupCallLive1", "story-end": "groupCallMuted1", "story-played": "mediaviewPlaybackActiveOver",
  "story-rest": "mediaviewPlaybackActive", "story-icon": "mediaviewPlaybackIconFgOver",
  "round-progress": "historyVideoMessageProgressFg", "video-played": "mediaviewPlaybackActiveOver",
  "video-rest": "mediaviewPlaybackActive", "video-icon": "mediaviewPlaybackIconFg",
  "in-audio-bg": "msgFileInBg", "out-audio-bg": "msgFileOutBg",
  "in-audio-icon": "historyFileInIconFg", "out-audio-icon": "historyFileOutIconFg",
  "in-audio-played": "msgWaveformInActive", "out-audio-played": "msgWaveformOutActive",
  "in-audio-rest": "msgWaveformInInactive", "out-audio-rest": "msgWaveformOutInactive",
  "in-detail": "mediaInFg", "out-detail": "mediaOutFg",
  "verify-bg": "dialogsVerifiedIconBg", "verify-fg": "dialogsVerifiedIconFg",
};

const androidRoles = {
  "list-bg": "windowBackgroundWhite",
  "list-service": "chats_actionMessage",
  "folder-active": "actionBarTabActiveText",
  "folder-inactive": "actionBarTabUnactiveText",
  "folder-line": "actionBarTabLine",
  "bar-icon": "actionBarDefaultIcon",
  "open-bg": "featuredStickers_addButton",
  "open-text": "featuredStickers_buttonText",
  "saved-top": "avatar_backgroundSaved",
  "saved-bottom": "avatar_background2Saved",
} as const;

const macosRoles = {
  "list-bg": "background", "list-title": "text", "list-text": "grayText",
  "row-over": "grayForeground", "row-active": "accentSelect",
  "badge": "badge", "badge-muted": "badgeMuted",
  "bar": "background", "title": "text", "muted": "grayText",
  "line": "border", "accent": "accentIcon",
  "in-bg": "bubbleBackground_incoming", "in-text": "textBubble_incoming", "in-link": "linkBubble_incoming",
  "in-time": "grayTextBubble_incoming", "in-reply": "chatReplyTitleBubble_incoming", "in-file": "textBubble_incoming",
  "out-text": "textBubble_outgoing", "out-link": "linkBubble_outgoing",
  "out-time": "grayTextBubble_outgoing", "out-reply": "chatReplyTitleBubble_outgoing", "out-file": "textBubble_outgoing",
  "checks": "grayIconBubble_outgoing", "service-bg": "chatDateActive", "service-text": "chatDateText",
  "compose-bg": "background", "compose-text": "text",
  "placeholder": "grayText", "attach": "grayIcon", "send": "accentIcon",
  "search-bg": "grayBackground", "nav-bg": "listBackground", "nav-active": "grayForeground",
  "nav-icon": "grayIcon", "nav-active-icon": "accentIcon", "nav-text": "grayText", "nav-active-text": "text",
  "story-start": "accent", "story-end": "accentSelect", "story-played": "fileActivityForeground",
  "story-rest": "grayIcon", "story-icon": "fileActivityForeground",
  "round-progress": "fileActivityForeground", "video-played": "fileActivityForeground",
  "video-rest": "grayIcon", "video-icon": "fileActivityForeground",
  "in-audio-bg": "fileActivityBackgroundBubble_incoming", "out-audio-bg": "fileActivityBackgroundBubble_outgoing",
  "in-audio-icon": "fileActivityForegroundBubble_incoming", "out-audio-icon": "fileActivityForegroundBubble_outgoing",
  "in-audio-played": "waveformForegroundBubble_incoming", "out-audio-played": "waveformForegroundBubble_outgoing",
  "in-audio-rest": "waveformBackgroundBubble_incoming", "out-audio-rest": "waveformBackgroundBubble_outgoing",
  "in-detail": "grayTextBubble_incoming", "out-detail": "grayTextBubble_outgoing",
  "verify-bg": "accent", "verify-fg": "fileActivityForeground",
  "thread-bg": "chatBackground",
};

const macosAvatarNames: Record<number, string> = {
  1: "Red", 2: "Green", 4: "Blue", 5: "Violet", 6: "Pink", 7: "Cyan", 8: "Orange",
};

function resolveMacosRoles(fields: ReadonlyMap<string, string>) {
  const values: Record<string, string> = {};
  for (const [role, key] of Object.entries(macosRoles)) values[role] = fields.get(key)!;
  const outgoing = fields.get("bubbleBackground_outgoing")!;
  values["out-bg"] = outgoing.includes(",") ? `linear-gradient(145deg, ${outgoing})` : outgoing;
  values["active-title"] = values["active-text"] = contrastingText(values["row-active"]);
  values["badge-text"] = contrastingText(values["badge"]);
  values["badge-muted-text"] = contrastingText(values["badge-muted"]);
  return values;
}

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

const paths = {
  chats: "M4 5h16v11H9l-5 4V5Z",
  unread: "M4 5h10v11H9l-5 4V5Z M20 4v3m-1.5-1.5h3",
  archive: "M3 4h18v4H3z M5 8v12h14V8 M9 12h6",
  back: "m14 6-6 6 6 6",
  next: "m10 6 6 6-6 6",
  info: "M12 11v6m0-10v.1 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  close: "m6 6 12 12m0-12L6 18",
  paperclip: "m8 13 5-5a2 2 0 0 1 3 3l-6 6a4 4 0 0 1-6-6l7-7a5 5 0 0 1 7 7l-7 7",
  send: "M3 5l18 7-18 7 4-7-4-7Zm4 7h14",
  play: "m9 5 10 7-10 7V5Z",
  pause: "M9 5v14m6-14v14",
  pin: "m13 4 7 7-4 1-3 5-5-5 5-3V4Zm-3 11-5 5",
  check: "m5 12 4 4L19 6",
  headphones: "M4 13a8 8 0 0 1 16 0m-16 0v5h4v-5zm12 0v5h4v-5z",
  location: "M12 21s6-6 6-12a6 6 0 0 0-12 0c0 6 6 12 6 12Zm0-12v.1",
};

function icon(name: keyof typeof paths) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}

const folders = [
  { title: "Все чаты", glyph: "chats", match: (chat: Chat) => !chat.archived },
  { title: "Новые", glyph: "unread", match: (chat: Chat) => Boolean(chat.unread) && !chat.archived },
  { title: "Архив", glyph: "archive", match: (chat: Chat) => Boolean(chat.archived) },
] as const;

const wave = [4, 8, 12, 7, 16, 21, 11, 17, 24, 13, 9, 18, 22, 17, 7, 10, 19, 25, 15, 12, 18, 23, 12, 8, 16, 21, 14, 9, 6, 12, 8, 4];

function timeLabel(seconds: number) {
  const whole = Math.floor(seconds || 0);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function player(media: HTMLMediaElement, label: string, timeline: HTMLElement, button?: HTMLButtonElement) {
  const toggle = button ?? element("button", "tour-play");
  toggle.type = "button";
  const range = element("input", "tour-seek");
  range.type = "range";
  range.min = "0";
  range.max = "100";
  range.value = "0";
  range.setAttribute("aria-label", `Позиция: ${label}`);
  const time = element("span", "tour-media-time");
  timeline.append(range, time);

  function update() {
    const duration = Number.isFinite(media.duration) ? media.duration : 0;
    const fraction = duration ? media.currentTime / duration : 0;
    range.value = String(fraction * 100);
    range.disabled = !duration;
    timeline.style.setProperty("--tour-progress", `${fraction * 100}%`);
    const bars = timeline.querySelectorAll(".tour-wave-bar");
    bars.forEach((bar, index) => bar.classList.toggle("played", (index + 1) / bars.length <= fraction));
    time.textContent = timeLabel(media.paused && !media.currentTime ? duration : media.currentTime);
    const action = `${media.paused ? "Воспроизвести" : "Пауза"}: ${label}`;
    if (toggle.getAttribute("aria-label") !== action) {
      toggle.replaceChildren(icon(media.paused ? "play" : "pause"));
      toggle.setAttribute("aria-label", action);
    }
  }

  range.addEventListener("input", () => {
    if (Number.isFinite(media.duration)) media.currentTime = Number(range.value) * media.duration / 100;
  });
  toggle.addEventListener("click", () => {
    if (media.paused) {
      const surface = toggle.closest(".tour-conversation");
      for (const other of surface?.querySelectorAll<HTMLMediaElement>("audio, video") ?? []) {
        if (other !== media) other.pause();
      }
      void media.play().catch(() => {
        time.textContent = "Медиа недоступно";
      });
    } else {
      media.pause();
    }
  });
  for (const event of ["loadedmetadata", "timeupdate", "play", "pause", "ended"]) media.addEventListener(event, update);
  update();
  return toggle;
}

function renderMedia(kind: NonNullable<TourMessage["media"]>) {
  if (kind === "photo") {
    const photo = element("img", "tour-photo");
    photo.src = pierImage;
    photo.alt = "Причал над спокойной водой";
    return photo;
  }
  if (kind === "round" || kind === "video") {
    const wrap = element("div", `tour-video tour-video-${kind}`);
    const picture = element("div", "tour-video-picture");
    const media = element("video", "tour-video-media");
    for (const [src, type] of [[pierVideo, "video/webm"], [pierVideoFallback, "video/mp4"]]) {
      const source = element("source", "");
      source.src = src;
      source.type = type;
      media.append(source);
    }
    media.poster = pierImage;
    media.preload = "metadata";
    media.playsInline = true;
    const timeline = element("div", "tour-video-timeline");
    picture.append(media, player(media, kind === "round" ? "кружочек" : "видео", timeline));
    wrap.append(picture, timeline);
    return wrap;
  }
  if (kind === "voice" || kind === "music") {
    const wrap = element("div", `tour-audio tour-audio-${kind}`);
    const media = element("audio", "tour-audio-media");
    media.src = kind === "voice" ? voiceSample : musicSample;
    media.preload = "metadata";
    const timeline = element("div", "tour-audio-timeline");
    const graphic = element("span", "tour-wave");
    graphic.setAttribute("aria-hidden", "true");
    for (const height of wave) {
      const bar = element("i", "tour-wave-bar");
      bar.style.setProperty("--bar-height", `${height}px`);
      graphic.append(bar);
    }
    timeline.append(graphic);
    const button = player(media, kind === "voice" ? "голосовое сообщение" : "аудиозапись", timeline);
    if (kind === "music") timeline.prepend(element("strong", "tour-track-title", "У причала · полевые записи"));
    wrap.append(button, timeline, media);
    return wrap;
  }
  if (kind === "poll") {
    const poll = element("div", "tour-poll");
    poll.append(element("small", "tour-media-details", "Анонимный опрос"));
    for (const [label, fraction] of [["Набережная", 72], ["Старый город", 28]] as const) {
      const row = element("div", "tour-poll-option", `${fraction}% · ${label}`);
      const bar = element("span", "tour-poll-bar");
      bar.style.inlineSize = `${fraction}%`;
      row.append(bar);
      poll.append(row);
    }
    poll.append(element("small", "tour-media-details", "18 голосов"));
    return poll;
  }
  if (kind === "location") {
    const map = element("div", "tour-map", "Причал у маяка");
    map.prepend(icon("location"));
    return map;
  }
  const sticker = element("span", "tour-sticker", "🦭");
  sticker.setAttribute("role", "img");
  sticker.setAttribute("aria-label", "Стикер с тюленем");
  return sticker;
}

function renderMessage(message: TourMessage) {
  const row = element("li", message.outgoing ? "tour-message outgoing" : "tour-message");
  if (message.quote) row.append(element("blockquote", "tour-quote", message.quote));
  if (message.media) {
    row.dataset.media = message.media;
    row.append(renderMedia(message.media));
  }
  if (message.text) row.append(element("p", "tour-message-text", message.text));
  if (message.file) {
    const file = element("div", "tour-file");
    file.append(element("span", "tour-file-type", "PDF"), element("strong", "tour-file-name", message.file));
    row.append(file);
  }
  if (message.link) row.append(element("span", "tour-message-link", message.link));
  if (message.reaction) {
    const reaction = element("button", "tour-reaction", "💙 3");
    reaction.type = "button";
    reaction.setAttribute("aria-label", "Реакция сердцем");
    reaction.setAttribute("aria-pressed", "false");
    reaction.addEventListener("click", () => {
      const chosen = reaction.getAttribute("aria-pressed") !== "true";
      reaction.setAttribute("aria-pressed", String(chosen));
      reaction.textContent = chosen ? "💙 4" : "💙 3";
    });
    row.append(reaction);
  }
  const meta = element("div", "tour-message-meta", message.time);
  if (message.outgoing) meta.append(element("span", "tour-checks", "✓✓"));
  row.append(meta);
  return row;
}

export function setupThemeTour(
  preview: HTMLElement,
  editor: HTMLElement,
  getTheme: () => { palette: Palette; base: Palette; wallpaperUrl?: string; tiled: boolean },
) {
  const find = <T extends HTMLElement>(id: string) => preview.querySelector<T>(`#${id}`)!;
  const platformPicker = find<HTMLSelectElement>("tour-platform");
  const stage = find("tour-window");
  const thread = find("tour-thread");
  const roster = find("tour-chats");
  const messages = find("tour-messages");
  const search = find<HTMLInputElement>("tour-search");
  const compose = find<HTMLInputElement>("tour-compose");
  const title = find("tour-conversation-title");
  const status = find("tour-conversation-status");
  const avatar = find("tour-current-avatar");
  const wallpaperNote = find("tour-wallpaper-note");
  const info = find("tour-info");
  const infoButton = find("tour-chat-info");
  const storyDialog = find<HTMLDialogElement>("tour-story");
  const storyImage = storyDialog.querySelector<HTMLElement>(".tour-story-image")!;
  const storyProgress = storyDialog.querySelector<HTMLElement>(".tour-story-progress")!;
  storyImage.style.backgroundImage = `url("${pierImage}")`;

  const sceneTools = editor.querySelector("#scene-tools")!;
  const paletteCatalog = editor.querySelector("#palette-catalog")!;
  const sceneMode = find("tour-show-scenes");
  const messengerMode = find("tour-show-messenger");
  let activeChat = tourChats[0];
  let folder = 0;
  let storyIndex = 0;
  const messagesByChat = new Map<Chat, TourMessage[]>();
  const storyChats = tourChats.filter((chat) => chat.story);
  const storyButtons = new Map<Chat, HTMLButtonElement>();

  find("tour-chat-back").append(icon("back"));
  infoButton.append(icon("info"));
  find("tour-attach").append(icon("paperclip"));
  find("tour-send").append(icon("send"));
  find("tour-story-close").append(icon("close"));
  find("tour-story-prev").append(icon("back"));
  find("tour-story-next").append(icon("next"));

  const entries = tourChats.map((chat) => {
    const face = element("span", "tour-avatar");
    face.setAttribute("aria-hidden", "true");
    paintAvatar(face, chat);
    const name = element("strong", "tour-row-title", chat.name);
    if (chat === tourChats[3]) {
      const verified = element("span", "tour-verified");
      verified.title = "Подтверждённый канал";
      verified.append(icon("check"));
      name.append(verified);
    }
    const details = element("span", "tour-row-details");
    const summary = element("span", "tour-row-text", chat.summary);
    if (chat.serviceSummary) summary.classList.add("tour-row-service");
    if (chat.saved) face.classList.add("tour-avatar-saved");
    details.append(name, summary);
    const tail = element("span", "tour-row-tail");
    tail.append(element("time", "tour-row-time", chat.date));
    if (chat.unread) tail.append(element("span", chat.muted ? "tour-badge muted" : "tour-badge", String(chat.unread)));
    else if (chat.pinned) {
      const pin = element("span", "tour-pin");
      pin.append(icon("pin"));
      tail.append(pin);
    }
    if (chat.openAction) tail.append(element("span", "tour-row-open", "Открыть"));
    const button = element("button", "tour-chat");
    button.type = "button";
    button.append(face, details, tail);
    const row = element("li", "tour-chat-row");
    row.append(button);
    roster.append(row);
    button.addEventListener("click", () => {
      showChat(chat);
      stage.dataset.thread = "open";
      title.focus({ preventScroll: true });
    });
    return { chat, button, row };
  });

  const folderButtons = folders.map(({ title, glyph }, index) => {
    const button = element("button", "tour-folder");
    button.type = "button";
    button.append(icon(glyph), element("span", "tour-folder-name", title));
    button.addEventListener("click", () => {
      folder = index;
      stage.dataset.thread = "closed";
      filterChats();
      const first = entries.find(({ row }) => !row.hidden);
      if (first && !folders[folder].match(activeChat)) showChat(first.chat);
    });
    find("tour-folders").append(button);
    return button;
  });

  function filterChats() {
    const query = search.value.trim().toLocaleLowerCase();
    for (const entry of entries) {
      entry.row.hidden = !folders[folder].match(entry.chat) ||
        !`${entry.chat.name} ${entry.chat.summary}`.toLocaleLowerCase().includes(query);
    }
    for (const [index, button] of folderButtons.entries()) button.setAttribute("aria-pressed", String(index === folder));
    find("tour-no-chats").hidden = entries.some(({ row }) => !row.hidden);
  }

  function pauseMedia() {
    for (const media of messages.querySelectorAll<HTMLMediaElement>("audio, video")) media.pause();
  }

  function showChat(chat: Chat) {
    pauseMedia();
    activeChat = chat;
    for (const entry of entries) entry.button.setAttribute("aria-pressed", String(entry.chat === chat));
    title.textContent = chat.name;
    status.textContent = chat.status;
    paintAvatar(avatar, chat);
    info.replaceChildren(element("strong", "tour-info-name", chat.name),
      element("span", "tour-info-status", chat.status),
      element("span", "tour-info-count", `${chat.messages.length} сообщений в примере`));
    info.hidden = true;
    infoButton.setAttribute("aria-expanded", "false");
    messages.replaceChildren(...(messagesByChat.get(chat) ?? chat.messages).map(renderMessage));
    thread.scrollTop = 0;
    compose.value = "";
  }

  function showStory(index: number) {
    storyIndex = (index + storyChats.length) % storyChats.length;
    const chat = storyChats[storyIndex];
    storyButtons.get(chat)?.classList.add("viewed");
    find("tour-story-name").textContent = chat.name;
    find("tour-story-caption").textContent = chat.story ?? "";
    storyImage.dataset.frame = String(storyIndex);
    storyProgress.replaceChildren(...storyChats.map((_, i) =>
      element("i", i <= storyIndex ? "tour-story-segment played" : "tour-story-segment")));
    if (!storyDialog.open) {
      pauseMedia();
      storyDialog.showModal();
    }
  }

  for (const [index, chat] of storyChats.entries()) {
    const button = element("button", "tour-story-trigger");
    button.type = "button";
    button.setAttribute("aria-label", `История: ${chat.name}`);
    const ring = element("span", "tour-story-ring");
    const face = element("span", "tour-avatar");
    paintAvatar(face, chat);
    ring.append(face);
    button.append(ring, element("span", "tour-story-label", chat.name.split(" ")[0]));
    button.addEventListener("click", () => showStory(index));
    storyButtons.set(chat, button);
    find("tour-stories").append(button);
  }

  function update() {
    if (preview.hidden) return;
    const { palette, base, wallpaperUrl, tiled } = getTheme();
    const platform = platformPicker.value as ThemePlatform;
    stage.dataset.platform = platform;
    const macos = platform === "macos" ? macosThemeFields(palette, base) : undefined;
    const macosColors = macos ? resolveMacosRoles(macos) : undefined;
    const android = platform === "android" ? androidThemeFields(palette, base) : undefined;
    stage.toggleAttribute("data-macos-dark", macos?.get("isDark") === "1");
    for (const [role, key] of Object.entries(roles)) {
      const source = platform !== "tdesktop" && role === "active-title" ? roles["list-title"]
        : platform !== "tdesktop" && role === "active-text" ? roles["list-text"] : key;
      stage.style.setProperty(`--tour-${role}`, macosColors?.[role] ?? platformColor(platform, source, palette, base, android));
    }
    for (const [role, key] of Object.entries(androidRoles)) {
      if (android) stage.style.setProperty(`--tour-${role}`, android.get(key) ?? "");
      else if (role !== "list-bg") stage.style.removeProperty(`--tour-${role}`);
    }
    stage.style.setProperty("--tour-thread-bg", macosColors?.["thread-bg"] ?? "");
    stage.style.setProperty("--tour-badge-muted-text", macosColors?.["badge-muted-text"] ?? "");
    for (const tone of Object.keys(macosAvatarNames).map(Number)) {
      const avatar = macosAvatarNames[tone];
      stage.style.setProperty(`--tour-avatar-${tone}-top`,
        macos?.get(`peerAvatar${avatar}Top`) ?? platformColor(platform, `historyPeer${tone}UserpicBg`, palette, base, android));
      stage.style.setProperty(`--tour-avatar-${tone}-bottom`,
        macos?.get(`peerAvatar${avatar}Bottom`) ?? platformColor(platform, `historyPeer${tone}UserpicBg2`, palette, base, android));
    }
    thread.style.setProperty("--tour-wallpaper", wallpaperUrl ? `url("${wallpaperUrl}")` : "");
    thread.classList.toggle("has-wallpaper", Boolean(wallpaperUrl));
    thread.classList.toggle("tiled", tiled);
    wallpaperNote.hidden = stage.hidden || !wallpaperUrl || platform === "tdesktop" || platform === "android";
  }

  function showMode(scenes: boolean) {
    stage.hidden = scenes;
    find("tour-scenes").hidden = !scenes;
    sceneMode.setAttribute("aria-pressed", String(scenes));
    messengerMode.setAttribute("aria-pressed", String(!scenes));
    platformPicker.disabled = scenes;
    if (scenes) pauseMedia();
    update();
  }

  function showRoute() {
    const show = location.hash === "#preview";
    if (show === !preview.hidden) return;
    editor.hidden = show;
    preview.hidden = !show;
    if (show) {
      find("tour-scene-slot").append(sceneTools);
      find("tour-catalog-slot").append(paletteCatalog);
      if (!messages.childElementCount) showChat(activeChat);
      update();
      find("theme-tour-title").focus({ preventScroll: true });
      preview.scrollIntoView({ block: "start" });
    } else {
      pauseMedia();
      if (storyDialog.open) storyDialog.close();
      editor.querySelector("#editor-scene-slot")!.append(sceneTools);
      editor.querySelector("#editor-catalog-slot")!.append(paletteCatalog);
      const entry = editor.querySelector<HTMLElement>("#open-theme-preview")!;
      entry.focus({ preventScroll: true });
      entry.scrollIntoView({ block: "nearest" });
    }
  }

  sceneMode.addEventListener("click", () => showMode(true));
  messengerMode.addEventListener("click", () => showMode(false));
  infoButton.addEventListener("click", () => {
    info.hidden = !info.hidden;
    infoButton.setAttribute("aria-expanded", String(!info.hidden));
  });
  find("tour-chat-back").addEventListener("click", () => {
    stage.dataset.thread = "closed";
    pauseMedia();
    const entry = entries.find(({ chat, row }) => chat === activeChat && !row.hidden);
    (entry?.button ?? find("tour-roster-title")).focus({ preventScroll: true });
  });
  find("tour-composer").addEventListener("submit", (event) => {
    event.preventDefault();
    const text = compose.value.trim();
    if (!text) return;
    const trial: TourMessage = { text, time: "Сейчас", outgoing: true };
    messagesByChat.set(activeChat, [...(messagesByChat.get(activeChat) ?? activeChat.messages), trial]);
    messages.append(renderMessage(trial));
    compose.value = "";
    thread.scrollTop = thread.scrollHeight;
  });
  find("tour-story-prev").addEventListener("click", () => showStory(storyIndex - 1));
  find("tour-story-next").addEventListener("click", () => showStory(storyIndex + 1));
  storyDialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      showStory(storyIndex + (event.key === "ArrowLeft" ? -1 : 1));
    }
  });
  search.addEventListener("input", filterChats);
  platformPicker.addEventListener("change", () => {
    stage.dataset.thread = "closed";
    pauseMedia();
    update();
  });
  globalThis.addEventListener("hashchange", showRoute);
  stage.dataset.thread = "closed";
  filterChats();
  showRoute();
  return update;
}
