# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A single-page film picker: keep a personal list of films and pick one at random for an evening, filtered by mood and maximum length. The product spec is `Film picker one-page spec.md`; it defines scope (in/out), the three views, the data model and the "done when" criteria. Check it before adding features. Accounts, sync between devices, posters and film APIs are explicitly out of scope.

## Hard constraints

- Plain HTML, CSS and JavaScript only: no frameworks, no npm, no build step, no server. The app is deployed as static files on GitHub Pages from the repository root.
- All data lives in `localStorage` under the single key `filmPicker.v1`, shaped `{ "films": [...] }`. Changing the shape needs a new key (e.g. `filmPicker.v2`) plus migration from the old one, or existing users lose their lists.
- User-provided text (titles) must be rendered with `textContent`, never `innerHTML`. Links are rendered only when `isSafeLink()` accepts them (`http:`/`https:`), which blocks `javascript:` URLs.

## Running and testing

There are no build, lint or test commands. Open `index.html` directly in a browser, or serve the folder with any static server.

No test suite is checked in, and Node is not installed on this machine. Headless Chrome works for automated checks:

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu \
  --user-data-dir=<tmp-profile> --dump-dom "file://<path>/index.html"
```

To test logic, copy the files to a scratch folder, add a `<script>` after `app.js` that drives the app's globals (`state`, `pick()`, `addForm.requestSubmit()`, `validateFilms()`, …) and writes results into a `data-*` attribute on `<body>`, then grep the dumped DOM. Stub `window.confirm`/`alert` first. Headless Chrome's minimum viewport is 500px, so to check a phone layout, load the page in a 375px-wide `<iframe>` and take a `--screenshot`.

## Architecture (`app.js`)

- **State:** one module-level `state` object (`{ films }`) loaded once at startup, plus `currentPickId` for the film shown on the Pick view. Every change edits `state`, calls `save()`, then re-renders the affected view. There is no partial DOM patching: renders rebuild their whole container with `replaceChildren`.
- **Validation:** `validateFilms(data)` is the single gatekeeper for both `load()` and JSON import. It returns a cleaned array, or `null` if anything is malformed. Import must stay all-or-nothing: an invalid file leaves the list unchanged, and replacing the list always asks via `confirm()` first. `load()` falls back to an empty list on any parse or validation failure.
- **Views:** the three `<section id="view-*">` elements are toggled with the `hidden` attribute by `showView(name)`. That function also re-renders the view being shown, so the list and backup screens are always fresh when switched to.
- **Picking:** `matchingFilms()` applies the filters (unwatched, mood or `any`, `minutes <= max` where `0` means any). `pick(skipCurrent)` excludes the current film only when more than one film matches. Changing a filter clears the current pick.
- **Add and Edit share validation:** `readFilmForm(fields, errorEl)` checks the title, minutes and link for both forms, so change the rules there only. Editing uses a native `<dialog>` (`openEdit(id)` / `closeEdit()`). Unsaved changes are detected by comparing a snapshot of the form, and Cancel, Esc and clicking the backdrop all go through `closeEdit()`, which asks before discarding. Saving keeps the film's `id` and `addedAt`. `showToast(message)` gives the confirmation after add and edit.
- **List items** are cloned from `<template id="film-item">` in `index.html`; the Pick result card is built in JS.

- **3D effects** (the "3D and immersive" theme from Figma's 2026 web design trends): the "3D effects" section of `app.js` only writes CSS custom properties: `--rx`/`--ry`/`--gx` per element for pointer tilt (`enableTilt`), and `--px`/`--py` on `<html>` for background parallax. It also toggles a `pre-reveal` class for scroll-triggered entry (`observeReveal`). `style.css` turns these into transforms. All of it is skipped under `prefers-reduced-motion`, and tilt only runs on fine pointers. Keep effects in this layer, never in data logic. The fixed `.scene` backdrop sits at `z-index: -1`, so the page background must stay on `<html>`, not `<body>`, or it hides the backdrop.

Mood values are fixed to `light`, `serious` and `family` (`MOODS` in `app.js`); the `<select>` options in `index.html` must match.
