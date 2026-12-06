'use strict';

const STORAGE_KEY = 'filmPicker.v1';
const MOODS = ['light', 'serious', 'family'];
const MOOD_LABELS = { light: 'Light', serious: 'Serious', family: 'Family' };

let state = load();
let currentPickId = null;

// ---------- Storage ----------

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { films: [] };
    const data = JSON.parse(raw);
    const films = validateFilms(data);
    return { films: films || [] };
  } catch (err) {
    console.warn('Could not read saved films, starting empty.', err);
    return { films: [] };
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    alert('Could not save. Your browser storage may be full or disabled.');
  }
}

// ---------- Validation ----------

function newId() {
  if (window.crypto && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isSafeLink(link) {
  if (!link) return false;
  try {
    const url = new URL(link);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Checks the shape of { films: [...] }. Returns a cleaned array of films,
 * or null if the shape is wrong.
 */
function validateFilms(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.films)) return null;
  const seen = new Set();
  const out = [];
  for (const f of data.films) {
    if (!f || typeof f !== 'object') return null;
    const title = typeof f.title === 'string' ? f.title.trim() : '';
    const minutes = Number(f.minutes);
    if (!title) return null;
    if (!MOODS.includes(f.mood)) return null;
    if (!Number.isFinite(minutes) || minutes <= 0) return null;
    if (f.link != null && typeof f.link !== 'string') return null;
    if (f.watched != null && typeof f.watched !== 'boolean') return null;

    let id = typeof f.id === 'string' && f.id ? f.id : newId();
    if (seen.has(id)) id = newId();
    seen.add(id);

    out.push({
      id,
      title,
      mood: f.mood,
      minutes: Math.round(minutes),
      link: isSafeLink(f.link) ? f.link : '',
      watched: f.watched === true,
      addedAt: typeof f.addedAt === 'string' ? f.addedAt : today(),
    });
  }
  return out;
}

// ---------- Views ----------

const tabs = document.querySelectorAll('.tab');
const views = {
  pick: document.getElementById('view-pick'),
  list: document.getElementById('view-list'),
  backup: document.getElementById('view-backup'),
};

function showView(name) {
  for (const [key, el] of Object.entries(views)) el.hidden = key !== name;
  tabs.forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.view === name)));
  if (name === 'list') renderList();
  if (name === 'backup') renderBackup();
  if (name === 'pick') renderPick();
}

tabs.forEach((t) => t.addEventListener('click', () => showView(t.dataset.view)));

// ---------- My list ----------

const addForm = document.getElementById('add-form');
const addTitle = document.getElementById('add-title');
const addMood = document.getElementById('add-mood');
const addMinutes = document.getElementById('add-minutes');
const addLink = document.getElementById('add-link');
const addError = document.getElementById('add-error');
const itemTemplate = document.getElementById('film-item');

/**
 * Reads and validates a film form (shared by Add and Edit).
 * Returns the clean values, or null after showing the error and focusing the field.
 */
function readFilmForm({ title: titleEl, mood: moodEl, minutes: minutesEl, link: linkEl }, errorEl) {
  errorEl.textContent = '';
  const fail = (msg, el) => {
    errorEl.textContent = msg;
    el.focus();
    return null;
  };

  const title = titleEl.value.trim();
  const minutes = Number(minutesEl.value);
  let link = linkEl.value.trim();

  if (!title) return fail('Please enter a title.', titleEl);
  if (minutesEl.value.trim() === '' || !Number.isFinite(minutes) || minutes <= 0) {
    return fail('Minutes must be a positive number.', minutesEl);
  }
  if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
  if (link && !isSafeLink(link)) {
    return fail('That link doesn’t look right. Use a web address or leave it empty.', linkEl);
  }

  return {
    title,
    mood: MOODS.includes(moodEl.value) ? moodEl.value : 'light',
    minutes: Math.round(minutes),
    link,
  };
}

addForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const values = readFilmForm(
    { title: addTitle, mood: addMood, minutes: addMinutes, link: addLink },
    addError
  );
  if (!values) return;

  state.films.push({ id: newId(), ...values, watched: false, addedAt: today() });
  save();

  addTitle.value = '';
  addMinutes.value = '90';
  addLink.value = '';
  addTitle.focus();
  renderList();
  showToast(`Added “${values.title}”.`);
});

function filmMeta(film, container) {
  container.textContent = `${MOOD_LABELS[film.mood]} · ${film.minutes} min`;
  if (isSafeLink(film.link)) {
    container.append(' · ');
    const a = document.createElement('a');
    a.href = film.link;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'link';
    container.append(a);
  }
}

function buildItem(film) {
  const li = itemTemplate.content.firstElementChild.cloneNode(true);
  li.querySelector('.film-title').textContent = film.title;
  filmMeta(film, li.querySelector('.film-meta'));

  const edit = li.querySelector('.edit');
  edit.setAttribute('aria-label', `Edit ${film.title}`);
  edit.addEventListener('click', () => openEdit(film.id));

  const toggle = li.querySelector('.toggle');
  toggle.textContent = film.watched ? 'Unwatch' : 'Watched';
  toggle.addEventListener('click', () => setWatched(film.id, !film.watched));

  const del = li.querySelector('.delete');
  del.setAttribute('aria-label', `Delete ${film.title}`);
  del.addEventListener('click', () => {
    if (confirm(`Delete “${film.title}”?`)) deleteFilm(film.id);
  });
  return li;
}

function renderList() {
  const unwatched = state.films.filter((f) => !f.watched);
  const watched = state.films.filter((f) => f.watched);

  document.getElementById('list-empty').hidden = state.films.length > 0;

  const uList = document.getElementById('unwatched-list');
  const wList = document.getElementById('watched-list');
  uList.replaceChildren(...unwatched.map(buildItem));
  wList.replaceChildren(...watched.map(buildItem));
  revealIndex = 0;
  for (const li of [...uList.children, ...wList.children]) {
    enableTilt(li, 5);
    observeReveal(li);
  }

  document.getElementById('unwatched-block').hidden = unwatched.length === 0;
  document.getElementById('watched-block').hidden = watched.length === 0;
  document.getElementById('unwatched-count').textContent = `(${unwatched.length})`;
  document.getElementById('watched-count').textContent = `(${watched.length})`;
}

function setWatched(id, watched) {
  const film = state.films.find((f) => f.id === id);
  if (!film) return;
  film.watched = watched;
  save();
  renderList();
}

function deleteFilm(id) {
  state.films = state.films.filter((f) => f.id !== id);
  if (currentPickId === id) currentPickId = null;
  save();
  renderList();
}

// ---------- Edit ----------

const editDialog = document.getElementById('edit-dialog');
const editForm = document.getElementById('edit-form');
const editFields = {
  title: document.getElementById('edit-title'),
  mood: document.getElementById('edit-mood'),
  minutes: document.getElementById('edit-minutes'),
  link: document.getElementById('edit-link'),
};
const editWatched = document.getElementById('edit-watched');
const editError = document.getElementById('edit-error');
let editingId = null;

function editSnapshot() {
  return JSON.stringify([
    editFields.title.value, editFields.mood.value, editFields.minutes.value,
    editFields.link.value, editWatched.checked,
  ]);
}
let editInitial = '';

function openEdit(id) {
  const film = state.films.find((f) => f.id === id);
  if (!film) return;
  editingId = id;
  editFields.title.value = film.title;
  editFields.mood.value = film.mood;
  editFields.minutes.value = String(film.minutes);
  editFields.link.value = film.link;
  editWatched.checked = film.watched;
  editError.textContent = '';
  editInitial = editSnapshot();
  editDialog.showModal();
  editFields.title.focus();
}

/** Closes the editor; asks first if there are unsaved changes. */
function closeEdit(force = false) {
  if (!force && editSnapshot() !== editInitial && !confirm('Discard your changes?')) return;
  editingId = null;
  editDialog.close();
}

document.getElementById('edit-cancel').addEventListener('click', () => closeEdit());

// Esc key: route through closeEdit so unsaved changes are protected.
editDialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeEdit();
});

// Click on the dimmed backdrop (outside the form) also closes.
editDialog.addEventListener('click', (e) => {
  if (e.target === editDialog) closeEdit();
});

editForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const film = state.films.find((f) => f.id === editingId);
  if (!film) return closeEdit(true);

  if (editSnapshot() === editInitial) {
    closeEdit(true);
    showToast('No changes to save.');
    return;
  }

  const values = readFilmForm(editFields, editError);
  if (!values) return;

  Object.assign(film, values, { watched: editWatched.checked });
  save();
  closeEdit(true);

  renderList();
  if (!views.pick.hidden) renderPick();
  showToast(`Saved changes to “${film.title}”.`);
});

// ---------- Confirmation toast ----------

const toast = document.getElementById('toast');
let toastTimer = 0;

function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  toast.classList.remove('show');
  void toast.offsetWidth; // restart the entry animation
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    toast.hidden = true;
  }, 3200);
}

// ---------- Pick ----------

const pickForm = document.getElementById('pick-form');
const filterMood = document.getElementById('filter-mood');
const filterMinutes = document.getElementById('filter-minutes');
const pickResult = document.getElementById('pick-result');

function matchingFilms() {
  const mood = filterMood.value;
  const max = Number(filterMinutes.value);
  return state.films.filter(
    (f) => !f.watched && (mood === 'any' || f.mood === mood) && (!max || f.minutes <= max)
  );
}

function pick(skipCurrent) {
  let pool = matchingFilms();
  if (skipCurrent && currentPickId && pool.length > 1) {
    pool = pool.filter((f) => f.id !== currentPickId);
  }
  if (pool.length === 0) {
    currentPickId = null;
    renderPick(true);
    return;
  }
  const film = pool[Math.floor(Math.random() * pool.length)];
  currentPickId = film.id;
  renderPick();
}

function renderPick(showNothing = false) {
  const film = state.films.find((f) => f.id === currentPickId && !f.watched);

  if (!film) {
    currentPickId = null;
    if (showNothing || !state.films.some((f) => !f.watched)) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent =
        state.films.some((f) => !f.watched)
          ? 'Nothing fits. Try a longer time or another mood.'
          : state.films.length
            ? 'You’ve watched everything on your list. Add more films in My list.'
            : 'Your list is empty. Add films in My list first.';
      pickResult.replaceChildren(p);
    } else {
      pickResult.replaceChildren();
    }
    return;
  }

  const card = document.createElement('div');
  card.className = 'card result';

  const kicker = document.createElement('p');
  kicker.className = 'result-kicker';
  kicker.textContent = 'Tonight’s pick';

  const title = document.createElement('p');
  title.className = 'result-title';
  title.textContent = film.title;

  const meta = document.createElement('p');
  meta.className = 'result-meta';
  meta.textContent = `${MOOD_LABELS[film.mood]} · ${film.minutes} min`;

  card.append(kicker, title, meta);
  enableTilt(card, 12);

  if (isSafeLink(film.link)) {
    const a = document.createElement('a');
    a.className = 'result-link';
    a.href = film.link;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'Open link';
    card.append(a);
  }

  const actions = document.createElement('div');
  actions.className = 'result-actions';

  const watchedBtn = document.createElement('button');
  watchedBtn.type = 'button';
  watchedBtn.className = 'primary';
  watchedBtn.textContent = 'Mark watched';
  watchedBtn.addEventListener('click', () => {
    film.watched = true;
    save();
    currentPickId = null;
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = `Enjoy “${film.title}”! Marked as watched.`;
    pickResult.replaceChildren(p);
  });

  const anotherBtn = document.createElement('button');
  anotherBtn.type = 'button';
  anotherBtn.textContent = 'Another';
  anotherBtn.disabled = matchingFilms().length < 2;
  anotherBtn.addEventListener('click', () => pick(true));

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.textContent = 'Edit';
  editBtn.addEventListener('click', () => openEdit(film.id));

  actions.append(watchedBtn, anotherBtn, editBtn);
  card.append(actions);
  pickResult.replaceChildren(card);
}

pickForm.addEventListener('submit', (e) => {
  e.preventDefault();
  pick(false);
});

// Filters changed: the shown pick may no longer fit, so clear it.
[filterMood, filterMinutes].forEach((el) =>
  el.addEventListener('change', () => {
    currentPickId = null;
    renderPick();
  })
);

// ---------- Backup ----------

const exportBtn = document.getElementById('export-btn');
const importFile = document.getElementById('import-file');
const backupMsg = document.getElementById('backup-msg');

function renderBackup() {
  exportBtn.disabled = state.films.length === 0;
  exportBtn.title = exportBtn.disabled ? 'Add a film first' : '';
}

exportBtn.addEventListener('click', () => {
  if (!state.films.length) return;
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `film-picker-${today()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  backupMsg.textContent = `Exported ${state.films.length} film(s).`;
});

importFile.addEventListener('change', async () => {
  const file = importFile.files && importFile.files[0];
  importFile.value = ''; // allow choosing the same file again
  if (!file) return;

  let films;
  try {
    const text = await file.text();
    films = validateFilms(JSON.parse(text));
  } catch {
    films = null;
  }

  if (!films) {
    backupMsg.textContent = 'That file isn’t a valid film list. Nothing was changed.';
    return;
  }

  const msg = state.films.length
    ? `Replace your current list (${state.films.length} film(s)) with ${films.length} film(s) from the file?`
    : `Import ${films.length} film(s)?`;
  if (!confirm(msg)) {
    backupMsg.textContent = 'Import cancelled. Nothing was changed.';
    return;
  }

  state = { films };
  currentPickId = null;
  save();
  renderBackup();
  backupMsg.textContent = `Imported ${films.length} film(s).`;
});

// ---------- 3D effects ----------
// Purely visual. Writes CSS custom properties that style.css turns into
// transforms; all of it is skipped when the user prefers reduced motion.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

/** Tilt an element toward the pointer, up to maxDeg degrees. */
function enableTilt(el, maxDeg) {
  if (reduceMotion.matches || !finePointer.matches) return;
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5; // -0.5 … 0.5
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--ry', `${(x * 2 * maxDeg).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${(-y * 2 * maxDeg).toFixed(2)}deg`);
    el.style.setProperty('--gx', (x * 2).toFixed(3));
  });
  el.addEventListener('pointerleave', () => {
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--gx', '0');
  });
}

/** Scroll-triggered reveal: items swing up into place as they enter view. */
const revealObserver =
  'IntersectionObserver' in window && !reduceMotion.matches
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              entry.target.classList.remove('pre-reveal');
              revealObserver.unobserve(entry.target);
            }
          }
        },
        { threshold: 0.15 }
      )
    : null;

let revealIndex = 0;
function observeReveal(el) {
  if (!revealObserver) return;
  el.classList.add('pre-reveal');
  el.style.transitionDelay = `${(revealIndex++ % 6) * 50}ms`;
  el.addEventListener('transitionend', () => (el.style.transitionDelay = ''), { once: true });
  revealObserver.observe(el);
}

/** Background parallax: orbs and grid drift opposite to the pointer. */
if (!reduceMotion.matches) {
  let frame = 0;
  window.addEventListener('pointermove', (e) => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const root = document.documentElement.style;
      root.setProperty('--px', ((e.clientX / innerWidth) * 2 - 1).toFixed(3));
      root.setProperty('--py', ((e.clientY / innerHeight) * 2 - 1).toFixed(3));
    });
  });
}

// ---------- Start ----------

showView('pick');
