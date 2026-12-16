# Survey Skipper roadmap

Status: both rounds are fully built. The first round is in sections 1 to 5; the second round (proposed and built on
2026-11-21) is in section 6. Later requests are in section 7, and the plan for choose-your-own-adventure stories is in
section 8.

Goal of the project: **create, manage, track, share and extend customizable surveys whose path branches on rules and
context.** This plan maps that goal onto the library as it stands at v2.0.0 (strict TypeScript, PR #1).

## 1. Where the library is today

About 250 lines across `Answer`, `Question` and `Survey`.

What works well:

- Linear surveys with value-based jumps (`answerMap[from][value] = to`), plus a wildcard key for custom answers.
- Pre-answers: answering a later question now, so it is skipped but still routes.
- Batches of consecutive questions, loop protection, JSON round-trip through the constructor.
- A clean, framework-agnostic core with no runtime dependencies.

What limits it against the goal:

| Gap | Why it matters |
| --- | --- |
| Definition and response are one mutable object (`Survey` holds questions, rules, answers and the cursor `index`). | You can't run many respondents against one survey, version a survey, or store responses separately. Almost every other feature wants this split. |
| Branching is exact string equality on one answer. `1` and `"1"` collide; booleans become `1`/`0`. | No ranges, no "any of", no conditions on earlier answers, no external context (user role, locale, A/B bucket). This is the core promise of the project. |
| No history. `getNextQuestion` moves forward only and overwrites `index`. | No "Back" button, no record of the path a respondent took, nothing to track. |
| Questions have no type or validation; answers are single-valued. | No multi-select, numeric, rating, date or required questions. |
| No `toJSON`, no schema, no format version. Persistence relies on the constructor accepting its own fields. | Hard to share, store, or migrate surveys safely. |
| `getNextQuestions(n)` returns the next `n` by array order, ignoring branches inside the batch; only the last answer in `setAnswers` routes. | Batches (pages) can show questions a respondent should have skipped. |
| No way to check a survey: dangling targets fall back silently, unreachable questions go unnoticed. | Authoring mistakes reach respondents. |
| No events or hooks. | Nothing to plug analytics, storage or UI into. |

## 2. Proposed features

Grouped by the goal's verbs. Scope: **S** is about a day, **M** a few days, **L** a week or more.

### Core model (enables everything else)

| ID | Feature | Scope |
| --- | --- | --- |
| C1 | ✅ Built (3.0). **Split definition from session.** `SurveyDefinition` (questions, rules, answer map, settings, `version`) and `SurveySession` (answers, context, position, history, ending). `Survey` remains as a deprecated wrapper until 4.0. | L |
| C2 | **Navigation history.** ✅ Built. `history`, `back()`, `canGoBack()`, `getPath()`. Changing an earlier answer moves answers on the abandoned route to `abandonedAnswers` (default) or discards them (`keepAbandonedAnswers: false`). `goTo(id)` and `canGoTo(id)` jump along the respondent's route (3.6). | M |
| C3 | ✅ Built (3.0). **Serialization.** `toJSON()` on both classes with `schemaVersion` (1); constructors restore from it and reject newer schemas. Sessions record `definitionId` / `definitionVersion`. Not yet: migrations between schema versions. | S |
| C4 | ✅ Built (3.1). **Typed answer values.** Answers keep `string | number | boolean` or a list of them; booleans are no longer turned into 1/0. | S |

### Branching rules and context

| ID | Feature | Scope |
| --- | --- | --- |
| R1 | ✅ Built (2.2). **Rule engine.** Ordered `rules` on each question: `{ if?, goTo }` or `{ if?, end }`, first match wins; the `answerMap` still applies after rules, then the next question. Rules live on the current `Survey`; they move to `SurveyDefinition` with C1. | M |
| R2 | ✅ Built (2.2). **Condition language: JsonLogic** via `json-logic-js` (core's first runtime dependency). Data: `answer`, `answers.<id>`, `context.<key>`. Extra operators: `answered`, `matches`. YAML authoring in the `survey-skipper-yaml` package. The `skipped` operator arrived in round 2 (R9). | M |
| R3 | ✅ Built (2.2). **Context.** `context` on the survey, readable as `context.*`, replaceable mid-survey with `setContext()`. | S |
| R4 | ✅ Built (3.0). **Display conditions.** `showIf` and `skipIf`; routed-past questions keep their rules. The first question is checked lazily when the session is first read. | S |
| R5 | ✅ Built (3.4). **Computed variables.** `variables` on the definition, readable as `vars.*` in conditions and piped text; `getVariables()`. | M |
| R6 | ✅ Built (2.2). **End states.** `{ end: 'qualified' }` rules finish the survey and set `survey.ending`. | S |

### Create (authoring)

| ID | Feature | Scope |
| --- | --- | --- |
| A1 | ✅ Built (3.1). **Question types.** `single`, `multi`, `text`, `number`, `rating`, `date`, `boolean`. | M |
| A2 | ✅ Built (3.1). **Validation.** `required`, `min`/`max`, `minLength`/`maxLength`, `pattern`, `minSelected`/`maxSelected`. `session.answer()` returns errors and doesn't store invalid answers; `validate()` and `validateAnswer()` check without storing. Custom validators arrive with E1. | M |
| A3 | ✅ Built (3.2). **Sections / pages.** Questions take a `section`; `getPage()` follows the route the current answers lead to inside the section, and `nextPage()` moves past it. | M |
| A4 | ✅ Built (3.2). **Piping.** `{{answers.x}}`, `{{context.x}}`, `{{answer}}` in question text via `getQuestionText()` / `renderText()`. | S |
| A5 | ✅ Built (3.3). **Fluent builder.** `survey(id).question(id, options, q => q.goTo(...).end(...))` plus JsonLogic condition helpers (`eq`, `lt`, `oneOf`, `includes`, `and`...). Question ids are not type-inferred. | M |

### Manage

| ID | Feature | Scope |
| --- | --- | --- |
| M1 | ✅ Built (3.3). **Static analysis / lint.** `lintDefinition()`: duplicate ids, rule shape, unknown targets, unreachable rules and questions, unknown references, invalid regexes, choice questions without options. | M |
| M2 | ✅ Built (3.4). **Versioning.** Definitions carry `version`, sessions record it, and `migrateSession()` moves saved sessions to a new definition with a report. | M |
| M3 | ✅ Built (3.3). **Path simulation.** `simulatePaths()` lists structural routes; `runScript()` runs scripted answers through a real session. | M |

### Track

| ID | Feature | Scope |
| --- | --- | --- |
| T1 | ✅ Built (3.2). **Events.** `session.on()` for `answer`, `invalid`, `navigate`, `back`, `complete`; returns an unsubscribe function. | S |
| T2 | ✅ Built (3.4). **Response timeline.** `session.timeline` with `shown`, `answered`, `changed`, `skipped`, `back`, `complete` and ISO timestamps, saved with the session; injectable clock; `timeOnQuestions()`. | S |
| T3 | ✅ Built (3.4). **Aggregation helpers.** `aggregate()` over sessions or saved JSON: completion, endings, per-question shown/answered/drop-off and distributions, route frequency. | M |

### Share

| ID | Feature | Scope |
| --- | --- | --- |
| S1 | ✅ Built (3.3). **Published JSON Schema** at `survey-skipper/schema.json`. | S |
| S2 | ✅ Built (3.3). **Graph export.** `toMermaid()` and `toDot()`, on top of `getEdges()`. | S |
| S3 | ✅ Built (3.3). **Dual ESM + CJS build** for core and yaml. A pre-bundled browser file is not provided; bundlers consume the ESM build. | S |

### Extend

| ID | Feature | Scope |
| --- | --- | --- |
| E1 | ✅ Built (3.5). **Plugin registry.** `registerOperator`, `registerQuestionType`, `registerValidator` (used via `validation.custom`), `resetPlugins`. | M |
| E2 | ✅ Built (3.5). **Storage adapter interface.** Async `SurveyStore`, `MemoryStore`, `WebStorageStore` (localStorage), `resumeSession()`. | S |
| E3 | ✅ Built (3.5). **i18n.** Question and definition `translations`, `defaultLocale`, locale from `context.locale` with `fr-CA` to `fr` fallback; `getQuestionText`, `getAnswerText`, `getTitle`, `getDescription`. | M |
| E4 | ✅ Built (react 0.1). **UI bindings** as separate packages, starting with the React `useSurvey()` hook in `survey-skipper-react`. | L |

### Service and UI (decided: build all three, in one repo)

| ID | Feature | Scope |
| --- | --- | --- |
| P1 | ✅ Built. **pnpm workspace monorepo.** `packages/core` (published as `survey-skipper`), `packages/yaml`, `packages/react`, `apps/server`, `apps/web`. Shared tsconfig, eslint and CI. | M |
| SV1 | ✅ Built (server 0.1, `apps/server`). **Survey service.** HTTP API for definitions (CRUD, versions), sessions (start, answer, back) and responses, on top of E2 storage adapters. | L |
| UI1 | ✅ Built (`apps/web` 0.1). **Respondent UI.** Renders a session: question types, validation, Back, progress, with abandoned answers prefilled when a question comes round again. | L |
| UI2 | ✅ Built (`apps/web` 0.2, `#/builder`). **Builder UI.** Edit questions and JsonLogic/YAML rules, see the branching graph (S2) and lint results (M1) live. | L |

## 3. Phased build plan

Each phase ends in a release. Phases 1 and 2 are the heart of the project; later phases can be reordered to taste.

### Phase 1: Foundations (release 2.1, non-breaking)
**C4, C3, C2, M1 (basic), T1**

- Typed values, `toJSON`/`fromJSON` with `schemaVersion`, back navigation and history, a first `validateDefinition()`
  (dangling targets, unreachable questions), and events.
- All built on the current `Survey` so nothing breaks yet.
- Dependencies: none. Scope: about 1 to 1.5 weeks.
- Why first: cheap, immediately useful, and every later phase leans on history, events and serialization.

### Phase 2: Monorepo, rules and context (release 3.0, breaking)
**P1, C1, R1, R2, R3, R4, R6**

- Start with P1: move the library into `packages/core` under a pnpm workspace before the big rework, so later
  packages land in place.

- Introduce `SurveyDefinition` + `SurveySession`, the JSON condition language, context, display conditions and named
  endings. `answerMap` compiles to rules; `Survey` stays as a deprecated wrapper for one release.
- Dependencies: Phase 1 (history makes pruning on answer-change possible; serialization defines the new shapes).
- Scope: about 2 to 3 weeks. Highest value, highest risk: the condition format becomes a public contract, so it should
  be reviewed before code is written (a short design doc / ADR).

### Phase 3: Richer questions (3.1)
**A1, A2, A3, A4**

- Question types, validation, pages with correct in-page branching, piping.
- Dependencies: C1 and R2 (types feed operator checks; pages need the rule evaluator).
- Scope: about 2 weeks.

### Phase 4: Authoring and sharing (3.2)
**A5, S1, S2, S3, M1 (full), M3**

- Fluent builder, JSON Schema, graph export, ESM build, full linter and path simulation.
- Dependencies: the definition format must be stable (end of Phase 3). S3 can be pulled forward any time.
- Scope: about 1.5 to 2 weeks.

### Phase 5: Tracking and analytics (3.3)
**T2, T3, R5, M2**

- Timeline, aggregation helpers, computed variables and scoring, versioning.
- Dependencies: T1 (events), C1 (sessions as data). R5 needs R2.
- Scope: about 1.5 weeks.

### Phase 6: Ecosystem (3.x)
**E1, E2, E3, E4**

- Plugin registry (custom operators register into JsonLogic), storage adapters, i18n, React bindings.
- Dependencies: E1 needs R2 and A1/A2 to be extension points; E4 needs the session API settled.
- Scope: 2 weeks plus, mostly separable.

### Phase 7: Service and apps
**SV1, UI1, UI2**

- The service on storage adapters, then the respondent UI on the React bindings, then the builder.
- Dependencies: P1, E2, E4; UI2 also needs S2 and M1.
- Scope: several weeks; each app is its own track.

### Dependency sketch

```mermaid
graph LR
  C4[C4 typed values] --> R2
  C3[C3 serialization] --> C1
  C2[C2 history] --> C1
  T1[T1 events] --> T2
  C1[C1 definition/session split] --> R1
  R1[R1 rule engine] --> R2[R2 conditions]
  R2 --> R3[R3 context]
  R2 --> R4[R4 showIf]
  R2 --> R5[R5 computed vars]
  R2 --> A3[A3 pages]
  C1 --> A1[A1 question types]
  A1 --> A2[A2 validation]
  A2 --> E1[E1 plugins]
  R2 --> E1
  C1 --> S1[S1 JSON Schema]
  R2 --> M1[M1 full lint]
  M1 --> M3[M3 path simulation]
  T2[T2 timeline] --> T3[T3 aggregation]
  C1 --> E4[E4 React bindings]
```

## 4. Recommended first picks

If you only build three things, build these, in order:

1. **C2 history + back navigation** (built): the most visible gap for anyone using the library in a real form.
2. **R1 + R2 rule engine with JsonLogic conditions**: this is what "branching paths given a set of rules" means, and today
   it is limited to exact matches on one answer.
3. **R3 context**: unlocks "and context" from the goal with very little code once R2 exists.

C1 (the split) is the biggest structural change; doing it together with R1/R2 in one breaking release avoids two rounds
of churn for users.

## 5. Decisions (answered 2026-11-20)

1. **Breaking 3.0 release:** yes. The definition/session split (C1) ships in 3.0.
2. **Library, service or UI:** all three, in a pnpm monorepo (P1, SV1, UI1, UI2).
3. **Condition format:** JsonLogic, with YAML authoring support (R2).
4. **Answer changes:** keep answers on the abandoned route, marked as abandoned, with an option for survey creators to
   discard them instead (built in C2: `abandonedAnswers`, `keepAbandonedAnswers`).

## 6. Second round (proposed 2026-11-21)

The first round made the library, service and apps work end to end. The second round is about running real surveys
with them: getting results out, controlling when a survey takes responses, the question formats people expect from
survey tools, and connecting the service to other systems.

Items are listed in the order they will be built. IDs continue the first round's letters.

| # | ID | Feature | Where | Scope |
| --- | --- | --- | --- | --- |
| 1 | T4 | ✅ Built (core 3.7, server 0.3). **Response export.** `toRows()` / `toCSV()` in core turn sessions into one row per respondent (answers, ending, timings, abandoned answers optional). Server: `GET /definitions/:id/responses.csv` and `.json`. | core, server | S |
| 2 | M4 | ✅ Built (core 3.8, server 0.4). **Survey lifecycle.** Definitions get `status` (`draft`, `open`, `closed`), `opensAt` / `closesAt` and `maxResponses`. The server refuses new sessions outside that window and reports why; `isAcceptingResponses()` in core. | core, server | S |
| 3 | UI3 | ✅ Built (`apps/web` 0.3). **Results dashboard** at `#/results/<id>` in the web app: completion, endings, drop-off per question and answer distributions from the stats route, with a CSV download (T4). | web | M |
| 4 | A6 | ✅ Built (core 3.9). **Randomized order.** `randomize` on a question shuffles its options; `randomize` on a section shuffles its questions. Seeded per session so the order survives back, resume and reload; the seed is saved with the session. | core, web | M |
| 5 | R7 | ✅ Built (core 3.10). **Scoring.** `score` on answer options; `getScore()` on the session, `score` readable in conditions and piped text, and score totals in `aggregate()`. Quizzes and lead scoring without hand-written variables. | core | S |
| 6 | A7 | ✅ Built (core 3.11). **Carry-forward options.** `answersFrom: { question, include: 'selected' \| 'unselected' }` builds a question's options from an earlier multi-select answer. | core, web | S |
| 7 | A8 | ✅ Built (core 3.12). **Ranking and matrix questions.** `ranking` (order all options) and `matrix` (rows rated on shared columns, answer is an object by row). Validation, lint, aggregation and UI support. | core, web | M |
| 8 | R8 | ✅ Built (core 3.13, server 0.7). **Quotas.** `quotas: [{ id, if, limit, end }]` on the definition. The server counts completed sessions per quota and passes the counts to sessions as `quotaCounts` (not context, so respondents cannot change them); a session that would land in a full quota ends with the quota's ending. | core, server | M |
| 9 | SV2 | ✅ Built (server 0.8). **Webhooks.** Server option to POST session events (`complete`, optionally `answer`) to configured URLs, signed with an HMAC header, with retries. | server | S |
| 10 | S4 | ✅ Built (`apps/web` 0.5). **Embedding and share links.** `#/embed/<id>` renders a survey without the app chrome and posts `survey-skipper:complete` to the parent window; the builder shows a share link and an iframe snippet. | web | S |
| 11 | R9 | ✅ Built (core 3.14). **`skipped` operator** (left over from R2): true when a question was routed past, so later rules can react to it. | core | S |
| 12 | M5 | ✅ Built (core 3.15, `apps/web` 0.6). **Definition diff.** `diffDefinitions(a, b)` lists added, removed and changed questions, options and rules; the builder shows the diff against the saved version before saving. | core, web | M |

### Phases

- **Phase 8, results and lifecycle:** T4, M4, UI3. Makes the hosted service usable for a real survey.
- **Phase 9, question formats:** A6, R7, A7, A8, R9 (core 3.7 and on).
- **Phase 10, integration:** R8, SV2, S4, M5.

None of these needs a breaking change. Each item ships as its own PR and is merged once CI is green.

## 7. Requests since the second round

| ID | Feature | Where | Scope |
| --- | --- | --- | --- |
| UI4 | ✅ Built (`apps/web` 0.8). **Form editor in the builder.** A Form / YAML toggle: the form edits settings, questions, options, `showIf` / `skipIf` and branching rules on the same survey as the YAML view, and switching is blocked while either side has an error. | web | M |
| ST1 | ✅ Built (core 3.16, yaml 0.9, react 0.4, server 0.10, `apps/web` 0.10). **Choose-your-own-adventure stories with media.** Choice routes (`goTo` / `end` on answer options), `media` on questions, options and endings, `endings` content, `mode: story`, and a story layout in the web app. See section 8. | core, yaml, react, server, web | M |
| CV1 | ✅ Built (core 3.17, yaml 0.10, server 0.11, `apps/web` 0.11). **Fun cover pictures.** `cover` on the definition (`{ illustration }` or `{ src, alt }`), thirteen built-in illustrations, suggestions from the survey's topic, covers on the home page cards and the first page, and a cover picker in the builder form. Steve asked 2026-12-16. | core, yaml, server, web | S |
| MX0 | ✅ Built (MX1 to MX8: core 3.19, yaml 0.12, react 0.5, server 0.13, `apps/web` 0.13). **Matrix and table questions.** Cell types beyond one radio per row, opt-out columns, scale presets and labels, side-by-side scales, row logic and follow-ups, phone layouts, and a table editor in the builder. See section 9. | core, yaml, react, server, web | L |

## 8. Choose-your-own-adventure stories (planned and built 2026-12-16)

Steve asked for "choose-your-adventure stories with optional images and videos". A survey already is a branching
graph of questions, so a story reuses it rather than adding a second model: each **question is a scene**, its **answer
options are the choices**, and **named endings** are the story's endings.

### What was missing, and the design

| Need | Gap before | Design |
| --- | --- | --- |
| A choice leads to a scene | Only rules (`if answer == x, goTo y`) or the `answerMap`, both written away from the choice. | `goTo` / `end` on an answer option. Order: rules, then the picked option, then the answer map, then the next question. Works in surveys too. Graph edges of kind `option`, so the graph, path simulation, lint and diff all see them. |
| Pictures and video | None. | `media` on questions (one item or a list), options (one item) and endings: `{ src, type?, alt?, caption?, poster?, autoplay?, loop? }`; `type` inferred from the extension. Audio comes for free. |
| Safe media | n/a | Only `http(s)`, relative paths and image/video/audio `data:` URLs. `isSafeMediaSource()`; lint error `unsafe-media`; the web app does not render anything else. |
| Endings worth reading | An ending was only a name. | `endings: { name: { title, text, media } }` on the definition, `session.getEnding()` with piped text, `endingContent` in the server's session view and the React hook. Lint warns on ending names missing from `endings`. |
| A story feel | Progress bar, radio buttons, Next. | `mode: story`. The web app hides progress, shows choices as picture cards that advance on click, passages (no type, no options) with Continue, and an ending screen with Play again. Routing is unchanged, so Back, resume, analytics, export and webhooks all work on stories. |
| Authoring | n/a | YAML and JSON Schema carry every new field. The builder form gets a Mode setting, media rows per question, "Leads to" and image per option, and an Endings card. |
| Something to try | n/a | "The lighthouse keeper", an illustrated sample story in the demo (6 scenes and endings, SVGs in `apps/web/public/stories/lighthouse/`). Samples added later now reach existing demo visitors. |

State such as an inventory or health is already possible with `variables`, `score` and `answered` / `skipped`.

### Possible next steps (not built; need a go-ahead)

| ID | Feature | Notes |
| --- | --- | --- |
| ST2 | **Media uploads.** `POST /media` on the server stores files next to the `FileStore` and serves them; the builder gets an upload button. | Today media must be hosted elsewhere (or in `apps/web/public`). Needs size and type limits, and a demo-mode fallback (data URLs). |
| ST3 | **Video embeds** (YouTube, Vimeo) as `type: embed`, rendered in a sandboxed iframe with an allow-list of hosts. | Plain video files work today. |
| ST4 | **Translated media text.** `alt` and `caption` in question and ending `translations`. | Scene text is already translatable. |
| ST5 | **Story map in results.** A view of which choices readers take and which endings they reach, drawn on the graph. | `aggregate()` already counts endings and routes. |

## 9. Matrix and table questions (planned 2026-12-16)

Steve asked for "table selection options and UX friendly ways to configure them", with a flight-rating grid as the
example: rows Booking, Seat comfort, Personnel, Food, Arrival; columns 1 to 5 plus **No answer**; the caption
`1 = "Very bad", 5 = "Very good"`.

### What works today

A3 / A8 built a `matrix` type: `rows` plus `answers` as columns, one radio per row, answer `{ row: column }`,
`required` means every row, rules read rows (`{ "var": "answers.grid.food" }`), CSV gets a `<id>:<row>` column per
row, `aggregate()` counts `row: column` pairs. The builder form edits Columns and Rows as two plain lists.

So the example can be built today, except that **No answer** is just another column (it would count in a mean or a
score), the end labels have to live in the question text, and the table scrolls sideways on a phone.

### Table questions people actually use

| Pattern | Example | Cell | Answer shape |
| --- | --- | --- | --- |
| Rating / Likert grid | The flight example; agree-disagree statements | one radio per row | `{ row: col }` (today) |
| Opt-out column | "No answer", "N/A", "Didn't use" | radio, but not part of the scale | `{ row: col }`, column flagged |
| Semantic differential | Cheap ... Expensive, Slow ... Fast | radio, a label at each end of the row | `{ row: col }` |
| Checkbox grid | Which features do you use on phone / laptop / tablet? | several per row | `{ row: [col, ...] }` |
| Dropdown grid | Pick a frequency for each of 12 activities (too wide for radios) | one select per row | `{ row: col }` |
| Side-by-side scales | Importance *and* satisfaction for each attribute | one radio per row per scale | `{ row: { scale: col } }` |
| Text / number grid | Hours per day on each device, weekday vs weekend | an input per cell | `{ row: { col: value } }` |
| Constant sum | Split 100 points across these priorities | a number per row, total fixed | `{ row: number }` |
| Assignment grid | Put each option into 1st / 2nd / 3rd place | radio, each column used once | `{ row: col }` |
| Follow-up per row | "Why did you rate Food 2?" only for rows rated low | a question built from rows | text per carried row |

### Design

**One `matrix` type with a `cell` setting**, rather than a type per pattern, so the builder can switch between them
without losing rows and columns. Everything below is additive: old definitions mean exactly what they mean today.

```yaml
- id: flight
  type: matrix
  text: Please rate the following aspects of your flight.
  cell: radio            # radio (default) | checkbox | select | text | number
  scale:
    preset: quality-5    # fills the columns; or write answers by hand as today
    from: 1
    to: 5
    startLabel: Very bad
    endLabel: Very good
  optOut: No answer      # an extra column, set apart, left out of scores and means
  rows: [Booking, Seat comfort, Personnel, Food, Arrival]
  randomizeRows: true
  layout: auto           # auto (table on wide screens, cards on phones) | table | cards | one-at-a-time
  required: true         # or validation.minRows: 3
```

| Need | Design |
| --- | --- |
| End labels | `scale.startLabel` / `endLabel` (and an optional `midLabel`), shown under the first and last columns and on each card on phones. Also works on `rating` questions. Translatable. |
| No answer / N/A | Column option `optOut: true` (or the `optOut: <label>` shorthand above). Drawn after a divider, excluded from `score`, means and top-box, counted separately in analytics. Also allowed on `single` questions. |
| Numeric columns | A `scale` with `from` / `to` / `step` generates numeric column values, so means, scoring and rules like `{ "<=": [{ "var": "answers.flight.food" }, 2] }` work. |
| Presets | Built-in `scale.preset` names: `agree-5`, `agree-7`, `satisfaction-5`, `quality-5`, `importance-5`, `frequency-5`, `likelihood-5`, `yes-no-unsure`, `numeric` (with `from` / `to`). A preset expands to plain `answers` when the builder saves, so the YAML stays readable and editable. |
| Reusable scales | Definition-level `scales: { name: { answers, startLabel, endLabel, optOut } }`, used as `scale: name` by any matrix, single or rating question. One edit updates every question that shares it. |
| Bipolar rows | A row may have `endText` (the label at the right end): `{ value: price, text: Cheap, endText: Expensive }`. |
| Several per row | `cell: checkbox`: answer `{ row: [col, ...] }`. `validation.minSelected` / `maxSelected` apply per row. A column with `exclusive: true` clears the others in its row (e.g. "None"). |
| Wide scales | `cell: select` renders a dropdown per row; same answer shape as radio. |
| Side-by-side | `groups: [{ id: importance, text, scale }, { id: satisfaction, text, scale }]`; answer `{ row: { group: col } }`. Rules read `answers.q.row.group`. |
| Input grids | `cell: text` / `number` with `answers` as columns; answer `{ row: { col: value } }`. `validation` (min, max, pattern) applies per cell. |
| Constant sum | `cell: number` with no columns and `validation.sum: 100` (optionally `min` / `max` per row); the UI shows a running total. |
| Each column once | `validation.uniqueColumns: true` (assignment grids, "pick a different rank per row"). |
| Partial answers | `validation.minRows: n`. `required: true` stays "every row". |
| Row logic | Rows get `showIf` (e.g. only rate Food if they ate), and `rowsFrom: { question, include }` mirrors `answersFrom` to carry rows forward from an earlier multi choice ("rate the airlines you flew"). |
| Follow-ups per row | `answersFrom` / `rowsFrom` gain `where: <condition on value>`: `rowsFrom: { question: flight, where: { "<=": [{ "var": "value" }, 2] } }` builds a "Tell us why" text grid with only the low-rated rows, and is routed past when none match. |
| Rules | A `rows` operator returns the rows whose value matches a condition, so "any row rated 1 or 2" is `{ ">": [{ "count": [{ "rows": ["flight", { "<=": [{ "var": "value" }, 2] }] }] }, 0] }`; the builder offers it as "any / all / none of the rows ...". |
| Scoring | Column `score` as today; per-row `weight`; `optOut` columns score nothing. |
| Analytics | `aggregate()` adds per-row mean, median, top-2 / bottom-2 box and opt-out count for numeric scales. Results draw a diverging stacked bar per row (Likert chart) and a heat-map table for other grids. CSV: `<id>:<row>` per row, `<id>:<row>:<col>` for checkbox and input grids, `<id>:<row>:<group>` for side-by-side. |
| Phones | `layout: auto` (the default) shows the table when it fits and otherwise one card per row with the scale as large tap targets; `one-at-a-time` shows a row, advances on tap, and has a row counter. Both keep the same answer. |
| Accessibility | Each row is a `radiogroup` labelled by the row and the question; arrow keys move along a row; end labels are part of each option's accessible name ("1, Very bad"); opt-out columns are announced as such. |

Every new field goes into the core types and `toJSON`, the JSON Schema, and `stringifySurvey`, per CLAUDE.md. The
answer-shape additions (`[cols]`, `{ col: value }`, `{ group: col }`) are new cases of `MatrixValue`, so
`valueKey()` / `formatAnswerValue()`, validation, CSV, diff and `migrateSession` all need them, but no
`SCHEMA_VERSION` bump: old answers stay valid.

### Builder UX

The aim is that the flight example takes under a minute in the form, with no YAML.

1. **Pick the kind of table.** Choosing *Matrix / table* opens a small gallery of the patterns above (rating grid,
   checkbox grid, dropdown grid, side-by-side, input grid, constant sum) with a thumbnail each. The choice sets `cell`
   (and `groups`); it can be changed later without losing rows or columns.
2. **Pick a scale, not columns.** A *Scale* menu lists the presets with their labels written out ("Very bad ... Very
   good, 5 points"), a *Numbers* option with From / To / end labels, the survey's saved scales, and *Custom*. A
   *No answer column* switch with an editable label sits beside it. Custom columns are still a list with values,
   labels and scores.
3. **Edit in the table itself.** The question card shows the live table: click a column header or row label to
   rename it, Tab to the next one, Enter adds a row, `+` at the end of the header or the last row adds one, drag
   handles reorder, a hover `x` removes. Values are generated from labels (slugs) and shown only under *Advanced*.
4. **Paste a list.** Pasting several lines into a row label adds a row per line; pasting a copied spreadsheet range
   (tab-separated) fills columns from the first line and rows from the rest. *Swap rows and columns* is one button.
5. **Options, in plain words.** Toggles for *Shuffle rows*, *Each column only once*, *Answer at least [n] rows* /
   *every row*, and *Layout on phones* (cards / one at a time / scroll). Per-row overflow menu: *Only show this row
   if ...*, *Right-hand label* (semantic differential), *Weight*.
6. **Follow-up in one click.** *Ask a follow-up for rows rated ...* (with a range picker on the scale) adds the next
   question as a text grid with `rowsFrom ... where`, already wired.
7. **Branching that speaks rows.** The rule builder offers *any / all / none of the rows is [condition]* and
   *row [x] is [condition]*, which write the `rows` operator or `answers.q.row`.
8. **Save a scale.** *Save this scale* stores it under `scales` for reuse by other questions; editing it later asks
   whether to update every question that uses it.
9. **Preview at phone width.** A desktop / phone toggle on the question preview shows the card layout.

### Build order (each one PR, after a go-ahead)

| ID | Feature | Packages | Size |
| --- | --- | --- | --- |
| MX1 | ✅ Built. Scale labels (`startLabel` / `endLabel` / `midLabel`), `optOut` columns, numeric `scale` with `from` / `to`, presets, `randomizeRows`, `validation.minRows`; the flight example as a demo sample. | core, yaml, web | M |
| MX2 | ✅ Built (the kind gallery came with MX4 and MX8). Builder table editor: kind gallery, scale menu, in-place editing, paste, swap, plain-word toggles. | web | M |
| MX3 | ✅ Built. Phone layouts (`layout: auto / cards / one-at-a-time`) and keyboard / screen-reader pass on every grid. | web, react | S |
| MX4 | ✅ Built. `cell: checkbox` and `cell: select`, `exclusive` columns. | core, yaml, web | M |
| MX5 | ✅ Built. Row logic and follow-ups: row `showIf`, `rowsFrom`, `where` on `rowsFrom` / `answersFrom`, row rules in the builder. Instead of a custom `rows` operator, conditions get `rows.<id>` as a list of `{ row, value }`, which the standard `some` / `all` / `none` test. | core, yaml, web | M |
| MX6 | ✅ Built. Analytics: per-row mean / top-box / opt-out, Likert chart and heat map in Results, CSV columns for the new shapes. | core, web | M |
| MX7 | ✅ Built. Reusable `scales` at definition level, shared by matrix, single and rating questions. | core, yaml, web | S |
| MX8 | ✅ Built. Side-by-side `groups`, `cell: text / number` input grids, constant sum (`validation.sum`), `uniqueColumns`, bipolar `endText`. | core, yaml, web | L |

MX1 to MX3 cover the example end to end; MX4 to MX6 cover most other surveys; MX7 and MX8 are for heavier research
surveys.

**Out of scope here:** MaxDiff and conjoint (they need experimental designs, not a table), and per-row piping of
answers into other text beyond what `{{answers.q.row}}` already does.
