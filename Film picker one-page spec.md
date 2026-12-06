# Film picker: one-page spec

Dec 5, 2026

## Goal and scope

The app does one thing: it picks a film for a free evening from your own saved list. It is a static page in HTML, CSS and plain JavaScript, with data in local storage.

- **In:** add, delete, filter, pick at random, mark as watched, export and import.
- **Out for now:** accounts, sync between devices, posters, film APIs.

## Screens

One page with three views, switched by buttons.

| View | What's on it | Empty state |
| --- | --- | --- |
| Pick (home) | Mood and maximum length filters, "Pick one" button, result card with "Mark watched" and "Another" | "Nothing fits. Try a longer time or another mood." |
| My list | Add form (title, mood, minutes, optional link), unwatched films, watched films, delete | "Add your first film." |
| Backup | "Export JSON" and "Import JSON" | Export is disabled while the list is empty |

## Data model

Everything sits under one local storage key, `filmPicker.v1`, as a JSON string.

```json
{
  "films": [
    {
      "id": "b1f4…",
      "title": "Example film",
      "mood": "light",
      "minutes": 95,
      "link": "",
      "watched": false,
      "addedAt": "2026-12-05"
    }
  ]
}
```

- `id` comes from `crypto.randomUUID()`.
- `mood` is one of `light`, `serious`, `family`&#32;
- `title` is required and `minutes` is a positive number.
- Wrap reading in `try/catch` and fall back to an empty list.
- Show titles with `textContent`, not `innerHTML`.
- Import checks the shape first and asks before replacing the current list.

## Build steps

Files: `index.html`, `style.css`, `app.js`.

- [ ] Lay out the three views in HTML and switch between them.
- [ ] Write `load()` and `save()` for local storage.
- [ ] Add films and render the list; the list survives a reload.
- [ ] Delete and mark as watched.
- [ ] Pick a random unwatched film that matches both filters.
- [ ] Make "Another" skip the current film when more than one matches.
- [ ] Add the empty states.
- [ ] Export and import JSON; an invalid file leaves the list unchanged.
- [ ] Check it on a phone screen

**Done when:** you can add films on your phone, reload, and get a pick that fits your time and mood.
