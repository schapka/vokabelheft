# Vokabelheft

Vocabulary trainer for school children in a family (one device per child;
different grades, English first, other languages possible). Vue 3 + Vite +
TypeScript + Tailwind, deployed to GitHub Pages. UI language is German; code,
comments, commit messages and docs are English.

## Content sessions: adding a lesson from a photo

This is what sessions started from the Claude app do. Scope: **only `data/lessons/`**.
No `src/`, no configs, no workflows, no other files — a pull request that touches
anything else is rejected by CI.

The user sends one or more photos of a vocabulary page from the school book —
usually nothing else. Everything the file needs (id, file name, school year,
grade) is produced by `pnpm new-lesson` from the title, grade and language;
the user does not have to know any convention.
The work has three phases. **Nothing is written to the repository before the
user has approved the transcription in phase 2.**

### Phase 1 — Transcribe

1. Read every entry on the page in the order of the book. Produce one
   `["deutsch", "fremdsprache"]` pair per entry following the data contract below.
2. Fix obvious transcription slips silently: a dropped letter, a wrong umlaut,
   spacing, a comma the book clearly has. Never "improve" wording and never
   invent a word you cannot see.
3. Note everything you are not sure about: entries you could not read, entries
   that are readable but look wrong (translation does not fit). If a whole
   region is unreadable (glare, blur, cut off), you will ask for a better photo
   of that part rather than guess.
4. Derive the metadata:
   - **title** — what the book calls the list, e.g. `Vokabelliste 1.3` or
     `Unit 2, Station 1`. If the page shows no name, propose one from the unit
     heading and say so.
   - **language** — the language being learned, as BCP-47 with region:
     `en-GB` for an English book (British school English), `fr-FR`, `es-ES`.
     Only ask if the page does not make it obvious.
   - **grade** — the school grade (Klasse, 1–13) the book is for. Take it
     from the user's message or the book (cover, "Klasse 6", "Band 2" of a
     series that starts in grade 5 = grade 6). If neither tells, ask in
     phase 2 — do not guess.
5. Propose portion sizes following the rule below.

### Portion sizes (`groups`)

A portion is what the child practises in one sitting. Default rule — the user
may override it in the review, and their choice wins:

1. **Count the words** `n`. Number of portions `k = ceil(n / 16)`, at least 1 —
   as few portions as possible without exceeding 16.
2. **Split as evenly as possible**: sizes differ by at most one, larger portions
   first. `n = 48 → [16, 16, 16]`; `n = 43 → [15, 14, 14]`; `n = 20 → [10, 10]`;
   `n = 14 → [14]`.
3. **Prefer the book's own boundaries** when the page has visible sub-sections
   (headings, rules, a gap), as long as every resulting portion has 8–16 words.
   A sub-section longer than 16 is split evenly (rule 2); shorter than 8 is
   joined with its neighbour.
4. Words stay in book order — portions are consecutive ranges, never a
   reshuffle.

Present the result as ranges in phase 2. If the user asks for a different
split (more, fewer, or uneven portions), use theirs without arguing.
`pnpm validate` warns when a portion is outside 8–16; a warning on a split the
user chose is fine.

### Phase 2 — Review with the user (mandatory stop)

Present, in one message:

- the **complete** transcription as a numbered table `# | Deutsch | <Sprache>`,
  every entry, no "…"; mark uncertain entries with `?` and say what you think
  they are
- the questions from phase 1 — or "Keine offenen Fragen."
- the proposed portions as ranges, e.g. `1–14, 15–27`
- the title, language and grade you will use

Then **wait**. Apply the user's corrections, show the changed rows again, and
repeat until the user explicitly approves (e.g. "ok", "passt", "go"). Do not
treat silence, a question, or a partial answer as approval. Do not write files,
branches or commits before that approval.

That approval is the user's request to publish — file, commit **and pull
request**. Do not ask again whether to open the PR; the user has been asked to
authorise exactly that, once, here.

### Phase 3 — Publish

Enter this phase only when both hold: the user has approved the transcription
(phase 2) **and** validation passes (step 3 below). No pull request before
that — and no extra confirmation after it: once validation passes, open the
pull request straight away.

1. Create the file: `pnpm new-lesson --title "<title>" --grade <n> --language <tag>`
   (or `node scripts/new-lesson.ts …` if pnpm is unavailable). It prints the
   path of the new file, e.g. `data/lessons/2026-g06-02-en-vokabelliste-1-3.json`,
   with `id`, `title`, `language`, `schoolYear` and `grade` filled in and
   empty `groups` and `words`. Do not create the file by hand and do not edit
   those fields.
   Optional `--reference 1-3` sets the last part of the file name (default: a
   slug of the title).
2. Fill in `groups` and `words` exactly as approved.
3. Run `pnpm validate` (run `pnpm install` first if `node_modules` is missing;
   `npm install` if pnpm is unavailable). It must print `OK`. Fix what it
   reports and run it again. If validation cannot be run at all, stop, say why,
   and ask the user before going on — do not open a pull request unvalidated.
4. Commit on the session's branch (cloud sessions create one, e.g.
   `claude/…`; any name is fine, **never `main`**): one commit with only the
   new file, message `Add lesson <id>: <title>` with the `id` from the file.
5. `gh pr create --base main --title "Add lesson <id>: <title>" --body "<word count, portions, transcription notes>"`.
   If `gh` is unavailable, push the branch and ask the user to open the PR from
   the session.
6. **Watch it through to the deployment.** CI validates the PR, merges it
   automatically because it changes only lesson files, and dispatches the
   Pages deployment on `main`. Follow all three steps rather than stopping at
   the PR — the user is on a phone and should get one final message:

   ```sh
   gh pr checks <number> --watch --fail-fast          # CI on the PR (a few minutes)
   gh pr view <number> --json state -q .state         # expect MERGED
   gh run list --workflow pages.yml --branch main --limit 1 --json databaseId,status -q '.[0].databaseId'
   gh run watch <run-id> --exit-status                # the deployment
   ```

   The Pages run appears a few seconds after the merge; if `gh run list`
   shows an older, completed run, wait ten seconds and query again. Give the
   whole chain up to fifteen minutes.

   - If CI fails on the PR: read `gh run view <run-id> --log-failed`. A data
     problem (validation) you fix on the same branch and push; anything else
     you report with the log excerpt and stop.
   - If the PR is not merged although CI passed: report it — the user merges
     by hand and the Pages workflow then runs on push.
   - If the deployment fails: report the failing step and log excerpt; do not
     retry it yourself.
7. Report in one short message: what was deployed (title, word count,
   portions), the PR link, and the site URL
   (`https://<owner>.github.io/<repo>/` — from `gh repo view --json owner,name`).
   The lesson is visible after a reload of the app.

## Data contract

### Files

```
data/lessons/<school-year>-g<grade>-<nn>-<language>-<reference>.json   one lesson, e.g. 2026-g06-01-en-1-2.json
data/lessons/lesson.schema.json                                       JSON Schema (generated, do not edit)
```

Every other `*.json` in the directory is a lesson. **File names are produced by
`pnpm new-lesson`**; the convention is documented so that you can read it, not
so that you type it:

- `<school-year>` — calendar year the school year starts in (`2026` = 2026/27;
  a school year starts in August)
- `g<grade>` — the school grade, two digits: `g02`, `g06`, `g13`
- `<nn>` — running number within that school year and grade, `01`, `02`, …;
  the overview lists lessons in this order (numerically aware)
- `<language>` — primary subtag of the lesson's language (`en`, `fr`)
- `<reference>` — free text in `[a-z0-9-]`, whatever helps a human find the
  lesson (the book's list number, a slug of the title)

The file name is for humans and ordering only. Renaming a file changes its
position and nothing else; the validator checks that school year, grade and
language in the name match the fields inside.

### Lesson file

```json
{
  "id": "f1e88eb8",
  "title": "Vokabelliste 1.2",
  "language": "en-GB",
  "schoolYear": 2026,
  "grade": 6,
  "groups": [15, 14, 14],
  "words": [
    ["tausend", "thousand"],
    ["haben", "to have, had"]
  ]
}
```

| Field | Type | Meaning and rules |
|---|---|---|
| `id` | string, required | Opaque identity: 8 hex characters, generated (`pnpm new-lesson`, `pnpm new-id`). Unique across all files. **Never changed** after publishing — every word's progress is keyed by it. Carries no meaning on purpose. |
| `title` | string, required | Shown in the app, e.g. `Vokabelliste 1.2`. Display only — free to change any time. |
| `language` | string, required | BCP-47 tag of the language being learned, with region: `en-GB`, `fr-FR`. Drives the read-aloud voice, the input's language and the display name (Englisch, Französisch). Free to change. |
| `schoolYear` | integer, required | Calendar year the school year starts in: `2026` means 2026/27. Set automatically from the date the lesson is added. Used for grouping; free to change (keep the file name in sync). |
| `grade` | integer 1–13, required | School grade (Klasse) the book is for. Used to segment lessons when more than one child uses the app. Free to change. |
| `groups` | integer[] ≥ 1, required | Portion sizes in book order. Must add up to `words.length`. Free to change. |
| `words` | `[string, string][]`, required, ≥ 1 | `["deutsch", "fremdsprache"]` in book order. Both sides non-empty. |

No other fields (`additionalProperties: false`). Formatting: 2-space indent,
one word pair per line, UTF-8, trailing newline.

Only two things have side effects on stored progress: changing `id` (whole
lesson resets) and changing a German entry (that one word resets). Everything
else — title, language, school year, grade, groups, foreign side, file name — is free.

Extension path, for later: a word may become an object
`{ "de": "…", "en": "…", "note": "…" }` next to the tuples when per-word data is
needed. Until the schema says so, use tuples only.

### Word pairs

**German side** (what the child sees, and the progress key):

- Copy the book: `(der) Strand`, `(die/der) Römer*in, römisch`, `(viel) Spaß haben`.
- Must be unique within the lesson after lower-casing and removing everything
  but letters — `haben` and `Haben,` would collide. If the book really has two
  entries with the same German word, make them distinguishable
  (`laufen (zu Fuß)` / `laufen (rennen)`).
- Must contain at least one letter.

**Foreign side** (what the child types, and what the checker accepts). The
checker understands this notation — use it, and nothing else:

| Notation | Meaning | Example | Accepted answers |
|---|---|---|---|
| `a, b` | alternatives, any one is right | `big, large` | `big`, `large` |
| `to a, b` | irregular verb: both forms required | `to have, had` | `to have, had`, `have had`, `had, to have` |
| `a / b` | same as comma | `big / large` | `big`, `large` |
| `(…)` | optional part | `to have (a lot of) fun` | `to have fun`, `have a lot of fun` |
| `(= b)` | spelling variant | `to organize (= organise)` | `to organize`, `organise` |
| `to …` | infinitive marker, optional when typing | `to compare` | `compare`, `to compare` |
| `the …`, `a …` | article, optional when typing | `the airport` | `airport` |

Rules:

- Irregular verbs as the book lists them: `to swim, swam`. The checker reads
  `to …, …` (infinitive with `to`, then parts without `to`) as a verb with its
  past form(s) and requires both: `swim swam` is right, `swim` alone is not.
  Alternative verbs repeat the `to` or use a slash: `to look, to watch`.
- Keep the book's spelling (British: `colour`, `organise`).
- No explanations, grammar notes, example sentences or pronunciation in the
  foreign side. If the book has a note, drop it. `beach` — not `beach (noun)`.
- No trailing punctuation, no quotes, no numbering.
- Letters, spaces and the characters `, / ( ) = ' -` only. Everything else is
  stripped by the checker and would silently loosen the comparison.

### Mistakes to avoid

- Creating the lesson file by hand instead of with `pnpm new-lesson`, or
  editing the generated `id`, `schoolYear`, `grade`, `language` or file name
  (rerun the script if one of them was wrong).
- Changing an existing `id`, or reusing one for a different lesson.
- Editing a word in an existing lesson without being asked — a changed German
  side resets that word's progress.
- Adding fields the schema does not know (`subject`, `titel`, `note`, `page`).
- Portions that do not add up; a `groups` value of 0.
- Putting two book entries into one pair, or one entry into two pairs.
- Guessing an unreadable word instead of asking.

## Development

- `pnpm dev` · `pnpm test` · `pnpm lint` · `pnpm typecheck` · `pnpm build` · `pnpm validate` · `pnpm new-lesson` · `pnpm new-id` · `pnpm schema` (regenerate `lesson.schema.json` after changing `src/domain/lesson.ts`)
- `src/domain/lessonFileName.ts` and `schoolYear.ts` must stay dependency-free: `scripts/new-lesson.ts` runs without `pnpm install`.
- Node 24 (`.nvmrc`), pnpm via corepack.
- `src/domain/` is framework-free and tested; `src/app/` is Vue. Logic belongs in `domain`, not in components.
- No abbreviations in identifiers (`lesson`, not `l`; `index`, not `idx`). Tailwind: default scale only, no arbitrary values.
- Device state lives in localStorage, all via VueUse `useLocalStorage` (a `null` default needs an explicit `StorageSerializers.object`): `vokabelheft-progress` (the learning progress — format in `progress.ts`, keyed by `wordKey` in `lesson.ts`; change only with a migration), `vokabelheft-sound`, `vokabelheft-seen-lessons` ("Neu" badges), `vokabelheft-round` (the interrupted round, restored on return), `vokabelheft-grade` (the grade this device practises). The answer checker in `judge.ts` is pinned by `tests/judge.test.ts`.
- Updates: `vite.config.ts` bakes a build id into the bundle and writes `version.json`; `useUpdateCheck` compares them on start, on foreground and every five minutes and offers a reload. Link-preview metadata needs `VITE_SITE_URL` (set by the Pages workflow; `.env` has the dev default).
