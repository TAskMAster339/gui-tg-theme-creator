const find = (id) => document.getElementById(id);
const samples = [
  { id: "paper", title: "Бумага", note: "Светлая тема", colors: ["#f5ebdf", "#292320", "#ffd5c8", "#32201c"] },
  { id: "ink", title: "Чернила", note: "Тёмная тема", colors: ["#24232b", "#f8edf0", "#663d61", "#fff1fa"] },
  { id: "sea", title: "Прилив", note: "Светлая тема", colors: ["#def1ed", "#18342f", "#acdcd2", "#18342f"] },
];
const base = { title: "Новая тема", colors: samples[0].colors };
let active = base;
let importedName;
const drafts = new Map();

function palette(element, colors) {
  ["--chat", "--chat-ink", "--bubble", "--bubble-ink"].forEach((name, index) => {
    element.style.setProperty(name, colors[index]);
  });
}

function renderLibrary() {
  const state = find("state").value;
  const query = find("search").value.trim().toLowerCase();
  const visible = state === "ready" ? samples.filter((item) => item.title.toLowerCase().includes(query)) : [];
  find("cards").replaceChildren(...visible.map((item) => {
    const card = document.createElement("article");
    card.innerHTML = '<div class="sample" aria-hidden="true"><strong>Дизайн-студия</strong><span>Пример сообщения</span></div><h2><a></a></h2><p></p>';
    palette(card, item.colors);
    const link = card.querySelector("a");
    link.href = "#" + item.id;
    link.textContent = item.title;
    card.querySelector("p").textContent = item.note;
    return card;
  }));
  find("feedback").textContent = {
    ready: visible.length ? "" : "По этому запросу ничего не найдено.",
    guest: "Подключите Telegram, чтобы увидеть облачные темы.",
    loading: "Загружаем темы…",
    empty: "Здесь появятся ваши темы. Создайте первую или импортируйте файл.",
    error: "Не удалось загрузить темы. Проверьте подключение и попробуйте ещё раз.",
  }[state];
  find("login").hidden = state !== "guest";
  find("retry").hidden = state !== "error";
}

function renderColor() {
  const color = drafts.get(active.id) ?? active.colors[2];
  find("color").value = color;
  find("hex").textContent = color.toUpperCase();
  palette(document.querySelector(".scene"), [active.colors[0], active.colors[1], color, active.colors[3]]);
}

function navigate(moveFocus = true) {
  const id = location.hash.slice(1);
  const item = samples.find((sample) => sample.id === id);
  const editing = Boolean(item || id === "new" || (id === "imported" && importedName));
  find("library").hidden = editing;
  find("editor").hidden = !editing;
  if (editing) {
    active = item ?? { ...base, id, title: id === "imported" ? importedName : base.title };
    find("editor-title").textContent = active.title;
    renderColor();
  } else {
    renderLibrary();
  }
  if (moveFocus) find(editing ? "editor-title" : "library-title").focus();
}

find("search").addEventListener("input", renderLibrary);
find("state").addEventListener("change", () => { location.hash = "library"; renderLibrary(); });
find("retry").addEventListener("click", () => { find("state").value = "ready"; renderLibrary(); find("search").focus(); });
find("file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;
  importedName = file.name;
  drafts.delete("imported");
  location.hash = "imported";
  event.target.value = "";
});
find("bubble").addEventListener("click", () => find("color").focus());
find("color").addEventListener("input", (event) => { drafts.set(active.id, event.target.value); renderColor(); });
find("reset").addEventListener("click", () => { drafts.delete(active.id); renderColor(); });
find("appearance").addEventListener("click", (event) => {
  const dark = document.documentElement.toggleAttribute("data-dark");
  event.currentTarget.setAttribute("aria-pressed", String(dark));
});
window.addEventListener("hashchange", () => navigate());
navigate(false);
