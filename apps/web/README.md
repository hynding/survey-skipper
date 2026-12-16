# survey-skipper-web

The web app for [survey-skipper-server](../server): a survey list, the builder (roadmap UI2), the respondent app
(UI1), a results dashboard (UI3), and share links and embeds (S4). It is a private workspace package (Vite 8 +
React 19), not published to npm.

| Route | Screen |
| --- | --- |
| `#/` | Every survey on the server as a card with its cover picture, with a badge when it is not taking responses (draft, closed, full and so on), and links to answer, edit and see results. |
| `#/builder`, `#/builder/<id>` | Write a new survey, or edit a saved one. |
| `#/s/<id>?<context>` | Answer a survey. |
| `#/embed/<id>?<context>` | The same, without the app header, for iframes. |
| `#/results/<id>` | A survey's results. |

## Builder (`#/builder`, or `#/builder/<id>` to edit a saved survey)

- Write the survey in YAML: questions, types, validation, translations and JsonLogic `rules`, `showIf` and `skipIf`.
- Or switch to the **Form** view: survey settings (id, title, description, cover picture, mode, status, opening window, response cap, abandoned
  answers), then a card per question with its id, type, text, media (source and alt text), section, required flag,
  answer options (value, label, score, where the option leads, image, shuffle), a table editor for matrix questions, `showIf` / `skipIf` and
  branching rules, and an **Endings** card for each named ending's title, text and media. Simple answer comparisons (`answer < 18`)
  get an operator menu and a value box; any other condition is edited as JsonLogic JSON, applied once it parses.
  Questions can be added, moved and removed (the trash button asks first, and says what will be deleted and how
  many rules on other questions go to the question). In the form view, clicking a question in the **Graph** (or
  Enter on it) scrolls to its card.
- Matrix questions are edited as the table itself: pick a **Scale** (agreement, satisfaction, quality, importance,
  frequency, likelihood, yes / no / not sure, numbers from … to, one of the survey's saved scales, or custom columns),
  type start and end labels, switch on a **No answer** column, and edit row and column labels in place. Enter adds a
  row, pasting a list adds a row per line, and pasting a spreadsheet range fills the columns from its first line and
  rows from its first column. **Swap rows and columns**, move and remove rows, **Respondents answer** (any rows, at
  least some, every row), **On phones** (table or cards, always cards, one row at a time), **Shuffle rows**, **Save
  this scale for other questions**, and a **Preview** at full or phone width. Values are made from the labels; **Show
  values and scores** edits them.
- A gallery at the top of a matrix card picks the **kind of table**: rating grid, checkbox grid (a column can be marked
  **only on its own**, like "None"), dropdown grid, side-by-side scales (a title, scale and N/A column each), text
  boxes, number grid, or constant sum (rows must add up to a total). **Each column only once** turns a grid into a
  ranking grid. A row's **⋯** button opens its condition, right-hand label (for bipolar rows such as Slow … Fast) and,
  under Show values and scores, its weight. **Also take rows from** carries rows from an earlier question.
- **Follow up on ratings** reads like a sentence: "When any row is at most 2": **Ask why for those rows** adds a text
  grid after the question that shows only those rows, and **Add branching rule** jumps to a question. No JsonLogic is
  typed by hand.
- Both views edit the same survey. The form reads the YAML when you switch to it and writes YAML back on every
  change, so the lint results, graph and preview follow either view. Switching to the form is blocked, with the
  parse error shown, while the YAML doesn't parse. Fields the form has no controls for (translations, validation,
  variables, quotas, the answer map, `answersFrom`) are kept. The YAML the form writes is normalized, so comments
  and formatting in hand-written YAML are not kept once you edit in the form.
- Lint results update as you type. Save stays disabled while there are errors.
- **Graph** tab: questions in order, fall-through arrows, and rule and answer-map arcs (dashed when conditional, with
  the condition in a tooltip). It also shows the endings, and outlines questions with lint problems.
- **Preview** tab: runs the survey in the browser with `survey-skipper-react`, with nothing saved.
- Save sends the YAML to the server. If the server has an `API_KEY`, enter it once per tab (it is kept in
  `sessionStorage` and shared with Results).

When you edit a saved survey, the builder lists the changes since the last save (`diffDefinitions()`) above the Save
button.

- **Cover picture** (in the form's survey settings): pick one of the built-in illustrations, three of which are
  suggested from the survey's title, description and question text, or paste an image URL with alt text.
  **Automatic** leaves `cover` out, and the app then shows the best suggestion wherever the survey is listed, so it
  follows the survey's topic as it changes.

## Covers

Every survey gets a cover on the home page and on its first page (stories open on their first scene's picture
instead). `src/covers.ts` holds the built-in illustrations (hand-drawn SVG scenes at 320 × 160, rendered as `data:`
URLs) with keywords for each, and `suggestCovers()` ranks them for a survey: words in the title count most, then the
description, then question text, and story mode leans towards the lighthouse. Surveys that match nothing get a varied
but stable pick based on their id. To add an illustration, add an entry to `ILLUSTRATIONS` with a unique `name`, a
`label`, `alt` text and `keywords`.

| Name | Picture | Picked for |
| --- | --- | --- |
| `sea` | Sailing boats on a sunny sea | general surveys, travel by sea |
| `stars` | Smiling stars under a rainbow | feedback, reviews, ratings, NPS |
| `coffee` | A coffee mug and a donut | coffee, tea, breaks, breakfast |
| `rocket` | A rocket passing a ringed planet | space, science, products, apps |
| `lighthouse` | A lighthouse at dusk | stories and adventures |
| `party` | Balloons and confetti | parties, events, birthdays, RSVPs |
| `pizza` | A slice of pizza | food, menus, lunch, recipes |
| `balloon` | A hot-air balloon over hills | travel, trips, holidays |
| `books` | Books, an apple and a pencil | quizzes, school, courses, training |
| `plant` | A potted plant in the sun | health, wellbeing, habits, nature |
| `chat` | Speech bubbles | teams, work, meetings, retros |
| `cat` | A ginger cat with yarn | pets and animals |
| `music` | A record wearing headphones | music, concerts, podcasts |

## Respondent app (`#/s/<id>`)

- Every built-in question type: single and multi choice, text, number, rating, date, yes/no, ranking (move options up and down) and matrix (a radio grid with the scale's end labels and an opt-out column set apart, shown as one card per row
  when the screen is narrow, or one row at a time). Matrix questions can also be checkbox, dropdown, text or number
  grids, side-by-side scales, a constant sum with a running total, or a grid where each column is picked once.
- Validation errors from the server, shown next to each question.
- Back, a progress bar, and resume after a reload. The session id is kept in `localStorage`.
- If the respondent changes an earlier answer and later comes back to a question they had answered on the old path,
  that answer is prefilled and flagged as kept.
- Question, option and ending media: images, video (with poster, optional autoplay muted and loop) and audio. Media
  whose source is not an `http(s)` URL, a relative path or an image, video or audio data URL is not shown.
- If the survey ended on a named ending with content in `endings`, its title, text and media replace the default
  thank-you message.
- **Stories** (`mode: story`): no progress bar; each scene's media sits above its text; a single choice question's
  options are cards (with their image, if any) and picking one moves on at once; a passage (no type and no options)
  has a Continue button; the end shows the ending's title, text and media, or "The end", with Play again. Back works
  as usual. The builder's preview plays stories the same way.
- Context comes from the link: `#/s/commute?employed=true&name=Ana` starts a session with
  `{ employed: true, name: "Ana" }`. JSON values are parsed, and anything else stays a string.

## Results (`#/results/<id>`)

A survey's results from the server's stats route: responses, completions and completion rate, completed responses by
ending, and for each question how many people saw it, answered it and stopped there, with a bar for each answer.
Matrix questions on a numeric scale show a diverging bar per row (low ratings to the left of the middle, high to the
right, opt-outs counted apart) with the mean and top-2 share, and a **Table view** with counts per row and column.
**Download CSV** saves every response (one row per respondent). Results need the server's API key when it has one;
the key is shared with the builder for the tab. The survey list links to each survey's results.

## Sharing and embedding

The builder's **Share** panel (shown once a survey is saved) has the survey's link and an iframe snippet. Query values
on the link become the respondent's context. `#/embed/<id>` renders the survey without the app header, and posts
messages to the parent page:

- `{ type: 'survey-skipper:resize', height }` whenever its height changes, so the iframe can fit its content.
- `{ type: 'survey-skipper:complete', definitionId, sessionId, ending }` when the respondent finishes.

`<Respondent onFinish={(view) => ...} />` gives the same completion hook to React code.

## Run it

```sh
pnpm install
pnpm --filter survey-skipper-server build
PORT=3000 pnpm --filter survey-skipper-server start   # in one terminal
pnpm --filter survey-skipper-web dev                  # in another; opens http://localhost:5173
```

In development, `/api` is proxied to the server, at `http://localhost:3000` by default (override with `API_TARGET`).
For a production build, set `VITE_API_URL` to the server's URL. Then start the server with `CORS_ORIGIN` set to the
app's origin, and serve `dist/`.

```sh
VITE_API_URL=https://surveys-api.example.com pnpm --filter survey-skipper-web build
```

## Demo mode (GitHub Pages)

Built with `VITE_DEMO=true`, the app needs no server: `src/demo.ts` runs the server's routes inside the page
(`createFetchHandler` from `survey-skipper-server/fetch`) and keeps surveys and responses in `localStorage`, under
`survey-skipper-demo:` keys. The first visit adds the samples (`src/samples.ts`): three surveys that show
answer-based branching, score-based branching with piped text, and carry-forward options, and an illustrated
choose-your-own-adventure story, "The lighthouse keeper". Samples added in a later release are added on the next visit
(the ids already added are kept under `survey-skipper-demo:samples`), and a sample is never added twice. A banner says it is a demo and has a
**Reset demo** button that clears the demo's data and brings the samples back. The demo code is loaded only in this
build, so the regular app does not ship it.

```sh
pnpm --filter survey-skipper-web build:demo   # then serve dist/ from any static host
```

`.github/workflows/pages.yml` builds this on every push to `master` and deploys it to GitHub Pages. Vite's `base` is
`./`, so the app works from a repository subpath. To turn it on, set **Settings → Pages → Source** to **GitHub
Actions** in the repository.

## Code layout

`src/App.tsx` parses the hash route, picks a screen and holds the `Embed` wrapper. One file per screen: `Home`, `Builder` (with `FormEditor`, `Graph` and
`Preview`), `Respondent`, `Results` and `Share`. `Cover` renders a survey's cover and the builder's cover picker, from the illustrations in `covers.ts`. `QuestionField` renders an input
for each question type (and story choices) and is shared by the respondent app and the preview; `Media` renders
images, video and audio. `api.ts` is the typed client for the
server. `demo.ts` and `samples.ts` are the demo mode. `icons.tsx` holds the header's logo mark and navigation icons
as inline SVG; `public/logo.svg` is the full logo and `public/favicon.svg` the browser tab icon.
`public/stories/lighthouse/` holds the illustrations for the sample story.

## Development

From this folder, `pnpm run check` runs typecheck, lint, tests and the Vite build. Tests use `node:test`, jsdom and
Testing Library, and talk to a real `survey-skipper-server` handler started in-process, so build the other packages
first (`pnpm run build` at the root).
