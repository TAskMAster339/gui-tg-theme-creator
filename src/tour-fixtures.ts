export interface TourMessage {
  text?: string;
  time: string;
  outgoing?: boolean;
  quote?: string;
  file?: string;
  link?: string;
  media?: "voice" | "music" | "round" | "photo" | "video" | "poll" | "location" | "sticker";
  reaction?: boolean;
}

interface TourChat {
  name: string;
  avatar: string;
  tone: number;
  summary: string;
  serviceSummary?: boolean;
  openAction?: boolean;
  saved?: boolean;
  status: string;
  date: string;
  unread?: number;
  muted?: boolean;
  pinned?: boolean;
  archived?: boolean;
  story?: string;
  messages: TourMessage[];
}

export const tourChats: TourChat[] = [
  {
    name: "Лена Морозова", avatar: "ЛМ", tone: 4, summary: "Видеосообщение", status: "в сети", date: "16:46",
    pinned: true, serviceSummary: true, story: "Вечером у воды.",
    messages: [
      { text: "У причала сейчас совсем тихо. Встретимся здесь?", time: "16:42", reaction: true },
      { text: "Буду в шесть. Захвачу термос.", time: "16:43", outgoing: true, quote: "Встретимся здесь?" },
      { time: "16:44", media: "round" },
      { time: "16:45", media: "voice", outgoing: true },
      { text: "Вот точка встречи.", time: "16:46", media: "location" },
    ],
  },
  {
    name: "Редакция", avatar: "Р", tone: 5, summary: "Анна отправила расписание", status: "6 участников", date: "16:28",
    unread: 3, pinned: true, story: "Место для следующего выпуска.",
    messages: [
      { text: "Хорошая новость: выпуск выйдет в пятницу.", time: "16:19" },
      { text: "Сохранила маршрут и расписание", time: "16:22", file: "Расписание.pdf" },
      { text: "Что поставить на обложку?", time: "16:24", media: "poll" },
      { time: "16:26", media: "photo", reaction: true },
      { text: "Фото с набережной подходит.", time: "16:28", outgoing: true, link: "Посмотреть подборку" },
    ],
  },
  {
    name: "Книжный клуб", avatar: "КК", tone: 2, summary: "Следующая встреча в субботу", status: "24 участника", date: "15:48",
    unread: 8, muted: true,
    messages: [
      { text: "Следующая встреча в субботу. Начнём с третьей главы.", time: "15:26" },
      { time: "15:28", media: "sticker", outgoing: true },
      { text: "Я собрала вопросы к обсуждению.", time: "15:48", file: "Вопросы.pdf" },
    ],
  },
  {
    name: "Набережная", avatar: "Н", tone: 8, summary: "Видео · Тихая вода", status: "Канал · 139 подписчиков", date: "14:12",
    unread: 4, story: "Последние лучи перед закатом.",
    messages: [
      { text: "Тихая вода перед закатом.", time: "14:12", media: "video", reaction: true },
      { text: "Короткая звуковая зарисовка", time: "14:13", media: "music" },
      { text: "Сохранили кадр для тех, кто не успел к воде.", time: "14:17", media: "photo" },
    ],
  },
  {
    name: "Анна Орлова", avatar: "АО", tone: 6, summary: "Голосовое сообщение", status: "была недавно", date: "13:50",
    messages: [{ time: "13:50", media: "voice" }, { text: "Услышались!", time: "13:51", outgoing: true }],
  },
  {
    name: "Мастерская", avatar: "М", tone: 1, summary: "Новая версия макета", status: "3 участника", date: "12:07", openAction: true,
    messages: [{ text: "Макет готов к просмотру.", time: "12:07", file: "Макет.pdf" }],
  },
  {
    name: "Избранное", avatar: "И", saved: true, tone: 7, summary: "Идеи для следующей поездки", status: "Личная папка", date: "Ср",
    messages: [{ text: "Идеи для следующей поездки", time: "09:04", outgoing: true }],
  },
  {
    name: "Весенняя поездка", avatar: "ВП", tone: 4, summary: "Маршрут закрыт", status: "Архив · 12 участников", date: "Пн",
    archived: true, muted: true,
    messages: [{ text: "Я сохранила поездку в архиве.", time: "11:08", outgoing: true }],
  },
];
