# Realtime 2 WebRTC Voice Text2SQL Agent

Small FastAPI web app that connects a browser microphone to the OpenAI Realtime API with WebRTC, uses `OPENAI_REALTIME_MODEL` for spoken interaction, and forwards cinema/TV database questions to a FastAPI/FastMCP text2sql API.

The app serves a minimal web UI on port `3000`. The browser creates an `RTCPeerConnection`, sends microphone audio to the model, plays model audio output, and opens an `oai-events` data channel for Realtime events and function calls.

## Features

- OpenAI Realtime WebRTC call setup with `OPENAI_REALTIME_MODEL`, defaulting to `gpt-realtime-2.1`.
- Server-side `/session` endpoint using `OPENAI_API_KEY`.
- Multipart call creation against `https://api.openai.com/v1/realtime/calls` with string fields named `sdp` and `session`.
- Browser microphone input and model audio output through `RTCPeerConnection`.
- `oai-events` data channel for Realtime event handling.
- Function tools named `query_text2sql` plus dedicated entity detail tools.
- Text2sql result cards with infinite-scroll pagination and click-through entity detail pages.
- Compact result-display mode that hides the app title and agent status while search results or entity pages are visible, leaving a one-row control header above the results panel.
- Edge-to-edge iOS landscape layout for short viewports, including `viewport-fit=cover`, so the result UI uses the full available screen height without an outer app margin.
- Text question input beside Start/Stop for mixed voice/text turns. `Enter` submits and `Shift+Enter` inserts a new line.
- Picture questions through the Look button: take a photo, choose one from the library, or drag one from the desktop onto the page. The photo is resized in the browser and deposited on the text2SQL API, where a vision model reads it and names what it points at with the clues that support it; the answer comes from the catalogue, never from a guess.
- Attaching a photo does not ask anything. It files the image and hands the screen back, and the question goes out with the next thing submitted: the arrow, `Enter`, or, in a spoken session, the next sentence said out loud.
- A photo attached **during a spoken session** keeps the session alive and is answered out loud, clues included. The agent is never shown the image: it speaks from what was read and what the catalogue returned.
- **Brief me** button (🧠) on every record page: one press asks what matters about the record (standing, recognition, influence), written by `POST /brief` from the record's detail and Wikipedia content. Read aloud during a voice session, shown as subtitles otherwise, and kept on the page as **The essentials**.
- Back and Forward buttons beside the text input for navigating previously displayed result and detail pages.
- PNG app icon configured for browser tabs, web app metadata, and iPhone Add to Home Screen.
- Server-side Realtime voice selection through `AGENT_VOICE`.
- Burger menu with Settings and About screens, subtitle URL override controls, reserved language/voice slots, and full About credits/attribution (publisher, data sources, powered-by row, OpenAI Realtime, the vision model that reads a photo, and TMDb/IMDb/Wikipedia/Wikidata legal notices).
- Cold-load splash screen with a localized hook line, the `You talkin' to me?` title, skip support, and a handoff into the launch showcase.
- Rolling retained context in `localStorage` so reconnects can continue with prior user requests and tool results during the current page lifetime.
- Web Worker keepalive on the `oai-events` data channel to keep ICE/NAT alive during silent periods, including in unfocused windows.
- Disconnect watchdog with self-heal check that avoids tearing down sessions that recover on their own.
- Multi-attempt reconnect (up to 5) that resumes from retained context.
- New conversation button that clears the screen and retained context, and stops any current spoken or text answer.
- Interruptible assistant speech with the microphone kept open while audio is playing.
- Client diagnostics written to `logs/client-YYYYMMDD.log`.
- Docker deployment support behind Nginx at `/voice-agent/`.

## Project Layout

```text
app/
  main.py                 FastAPI app, Realtime session endpoint, text2sql proxy
  __main__.py             `python -m app` launcher with command-line overrides
  lexicons.json           Transcription vocabulary and the word lists used by the guards
  static/
    index.html            Minimal UI
    app.js                WebRTC client, Realtime event loop, tool handling
    styles.css            UI and result-card styling
    icons/                App icon, TMDb logo, technology logos of the About screen
    souls/                Persona portraits (.webp) and spoken intros (.mp3)
SOUL.md                   Default persona
souls/                    Core rules (_core.md), alternate personas, avatar notes
cinema/                   Cinema mode scenarios and built assets (see cinema/README.md)
tools/                    Cinema asset builder, still renderer, persona intro recorder
bench/                    Voice bench (see bench/README.md)
doc/logs-download/        VPS-to-PC log mirror (sync_vps_docker.py)
UI.md                     Stateful UI behavior reference
AGENTS.md                 Agent-facing repository instructions
VERSION                   App version and browser cache key
logs/
  client-YYYYMMDD.log     Browser/client diagnostics, one file per day
Dockerfile
restart.sh                Rebuild and swap in the new container on the VPS, no gap (swap-container.sh)
run.ps1                   Local launcher (Windows)
.dockerignore
.gitignore
.env.example
requirements.txt
```

## Environment

Create `.env` from `.env.example`:

```text
OPENAI_API_KEY=sk-your-key-here
OPENAI_TEXT_MODEL=gpt-6-sol
OPENAI_REALTIME_MODEL=gpt-realtime-2.1
OPENAI_TRANSCRIPTION_MODEL=gpt-transcribe
DEEP_ANSWER_MODEL=gpt-6-sol
DEEP_ANSWER_REASONING_EFFORT=none
ENABLE_STRUCTURED_CARD_FOCUS=true
ENABLE_SPOKEN_SUBTITLES=false
ENABLE_USER_TRANSCRIPT_SUBTITLES=false
AGENT_VOICE=ash
AGENT_SOUL=default
AGENT_TIMEZONE=Europe/Paris
LOG_TIMEZONE=Europe/Paris
REALTIME_TRANSCRIPTION_LANGUAGE=
TRANSCRIPTION_LANGUAGES=en,fr
REALTIME_TURN_DETECTION=semantic_vad
REALTIME_VAD_EAGERNESS=low

TEXT2SQL_BASE_URL=http://your_host:8000
TEXT2SQL_API_KEY_NAME=X-API-Key
TEXT2SQL_API_KEY_VALUE=your_api_key_value
TEXT2SQL_ROWS_PER_PAGE=50
TEXT2SQL_TIMEOUT_SECONDS=90

GEMINI_API_KEY=your-gemini-key-here
```

`.env.example` comments each key. `GEMINI_API_KEY` is used only by the cinema mode asset builder. `TEXT2SQL_COMPLEX_QUESTION` (not in the example, default `1`) lets the API retry a misunderstood question with its strong model; set it to `0` to turn that off, then recreate the container.

Do not bake `.env` into the Docker image or commit it to git. `.dockerignore` and `.gitignore` exclude local secrets and runtime logs. Provide secrets at runtime with `--env-file`.

## Local Setup

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `.env`, then run:

```powershell
uvicorn app.main:app --host 127.0.0.1 --port 3000
```

or, to override `.env` keys for this run only (VOICE-AGENT-176), use the launcher:

```powershell
python -m app                                   # same host and port as above
python -m app --no-subtitles                    # both native subtitle lanes off, whatever .env says
python -m app --spoken-subtitles off --user-subtitles on
python -m app --env AGENT_SOUL=scholar          # any .env key, repeatable
python -m app --no-subtitles --show-config      # print the resolved flags and exit
.\run.ps1 -NoSubtitles                          # same, logging to uvicorn.log
```

Precedence, highest first: command line, process environment, `.env`, code default. The
launcher sets the variables before `app.main` is imported, and `load_dotenv()` never
overwrites a variable that already exists. The third startup line
(`[voice-agent] subtitles default: ...`) prints what was resolved and where it came from.

Open:

```text
http://127.0.0.1:3000/
```

For microphone testing, Chrome or Edge on localhost is usually the most reliable local browser path.

Apple Watch browsers do not expose the same browser microphone/WebRTC capture path required by the voice Start button. On watchOS, use typed questions in the text box, or use voice from iPhone Safari.

## Realtime Session Flow

1. The browser asks for microphone access with `navigator.mediaDevices.getUserMedia`.
2. The browser creates an `RTCPeerConnection`.
3. The microphone track is added to the peer connection.
4. The browser creates an SDP offer.
5. The browser posts the SDP offer to local `/session`.
6. FastAPI posts multipart form data to OpenAI:

```text
POST https://api.openai.com/v1/realtime/calls
Authorization: Bearer $OPENAI_API_KEY
Content-Type: multipart/form-data; boundary=...

field: sdp      browser SDP offer as text
field: session  JSON Realtime session config as text
```

7. OpenAI returns an SDP answer.
8. The browser sets the SDP answer as the remote description.
9. Realtime events and tool calls are exchanged over the `oai-events` data channel.

### Holding line: the app says it is working before a long wait

A background question used to leave **16 to 24 seconds of total silence**. Two causes stacked: the verbose payload has to arrive before the model can say anything, and the forced verbose re-fetch cancels the server's auto-response (so the model answers from fresh grounding rather than stale context), which removed the one thing that was covering its own loading time. A silence that long does not read as waiting, it reads as a crash, and the answer that eventually arrives lands as a surprise rather than a relief.

The browser now arms a short spoken line when a wait starts, and cancels it if the wait ends first:

- **900 ms** after the forced verbose re-fetch, since the auto-response has just been cancelled and nothing else will speak.
- **2500 ms** into any ordinary tool call, since the model often speaks its own filler in the first second. The line checks for an active response before speaking and stays quiet if one exists, so the two never overlap.

It is an **out-of-band response** (`conversation: "none"` on `response.create`): spoken but never written into the conversation, so the model cannot later read it back as an answer it already gave. Its instructions cap it at one short sentence in the user's language, with no data in it. Logged as `holding_line` (or `holding_line_skipped`) in `logs/client.log`, which is how you measure whether a turn was covered.

Because a holding line may still be speaking when the grounding is ready, the follow-up `response.create` goes through the deferring helper (fire now if the slot is free, otherwise on `response.done`) instead of being sent blind and rejected.

## Agent Harness

This app is an agent harness: it keeps a conversational model session alive, lets the model choose tools, executes those tools outside the model, feeds tool outputs back into the same conversation, and preserves compact context across WebRTC reconnects.

The harness is split across the FastAPI backend and the browser client.

Server-side harness:

- `app/main.py::realtime_session_config()` creates the Realtime session definition: model, instructions, audio input/output settings, turn detection, tools, and `tool_choice`.
- **Agent persona lives in soul files, and is swappable.** Both prompt builders (the Realtime `realtime_session_config()` and the `/text-chat` builder) are prefixed with `soul_instructions(soul)` = **the selected persona, then the non-negotiable core**. Only the *operational* instructions (which tool to call, id-hiding, recovery, disambiguation) stay in code.
  - `souls/_core.md` — the **core**, injected with **every** persona: factual grounding, staying on the subject on screen, how another film may be cited (comparison only, never as a closing suggestion), and the grounded-recommendation rule (recommend only from the active title's `similar` / `recommendations` / `like` lists). Persona files must never restate, soften, or override these.
  - `SOUL.md` (repo root) — the **`default` persona**: character only.
  - `souls/<slug>.md` — the alternates. Shipped: `video-store` (a candid viewing judgment with concrete reasons), `scholar` (an interpretation, supporting detail and its effect), `chatterbox` (an expansive enthusiast who develops several connected angles; originally introduced for barge-in tests). The `default` persona keeps its historical instructions unchanged.
  - **Selection**, in order: `?soul=<slug>` on the page URL (the browser forwards it to `/session` for voice and in the `/text-chat` payload for text) → the `AGENT_SOUL` env default → `default`. An unknown or malformed slug falls back to the default instead of failing the turn; slugs only ever look up an already-loaded persona, so a path is never built from user input. `GET /souls` lists what this build can serve. The persona chosen in Settings (VOICE-AGENT-215, `localStorage` key `voiceAgent.soul`) sits above `?soul=` itself, because the installed Edge app ignores the URL of its shortcuts.
  - Persona intros (`app/static/souls/<slug>.mp3`) are recorded from each persona's `intro:` front-matter line by `uv run tools/generate-soul-intros.py` (`--force` to re-record); re-run it after changing an `intro:` or `voice:` line.
  - A soul file may carry optional front matter with `name` (label shown by `GET /souls` and in logs), `brevity` (`concise` by default, or `expansive` — the one dial a persona may turn: it overrides the per-surface length delta, "Keep spoken answers concise" / "You reply as concise text") and `voice` (the Realtime voice this character speaks with).
  - **Alternative response lengths (VOICE-AGENT-258):** open questions normally develop 3-5 sentences for `video-store`, 4-7 for `scholar`, 12-18 for `chatterbox`, when there is enough material. A narrow fact, confirmation or explicit request for brevity stays direct. `Brief me` targets 3-5 / 4-7 / 8-12 sentences respectively; deep answers 6-9 / 8-12 / 16-24. These are guidance, not quotas: sparse material and narrower questions shorten them. A simple displayed list stays an orientation, without row recitation or filler. Operational rules no longer reset these three profiles to concision after a deep dive. Other/custom profiles keep the historical `brevity` behavior.
  - **Default regression:** `tools/persona-default-baseline.json` pins the pre-change default/core file bytes and the fully assembled default instructions for ten voice/text/brief/deep variants, with the date fixed. Run `uv run --no-project --with-requirements requirements.txt python -B tools/check-personas.py`. Do not regenerate the fixture merely to make a check pass. The checker also defines ten paired EN/FR evaluation scenarios. Optional `--live <output.json>` runs eight paid composer requests on a fictional fixed record (no database queries); this compares generated prose, not audio delivery or interruption behavior. Add `--live-cases fact,short` for factual/explicit-brevity checks (16 requests), or `--live-cases all` to run all ten EN/FR pairs across the four personas (80 requests).
  - **Explicit questions about the assistant (VOICE-AGENT-259):** all four profiles can introduce themselves, explain their response style or describe their general information basis. Examples: `Who are you?`, `How do you answer my questions?`, `What do you rely on to answer?`; French equivalents and combined requests are supported. The displayed profile name is supplied explicitly. A narrow per-turn presentation prompt may name the application's reference sources (TMDb, IMDb, Wikidata and Wikipedia where available), without claiming that each answer used them all or that a website was just visited. Ordinary cinema prompts and `souls/_core.md` remain unchanged.
  - **Assistant-about routing:** a complete-message EN/FR matcher in `lexicons.json` skips the forced search on `/text-chat`. It leaves a displayed film and an attached photo intact, including on an empty screen. Mixed requests containing a new film search, and questions about a particular film's provenance or source work, stay on the cinema path. Voice exposes the browser-handled `describe_agent` tool; `/agent-about` supplies public presentation instructions with no database or additional model call, then a per-response override delivers the presentation in the existing session's voice. It uses the actual session profile rather than a newer Settings selection. Semantic voice tool selection remains model-driven; the client also reroutes a recognized about request if the model mistakenly selects the search tool. Source mentions in tagged presentations are excluded from unsolicited meta-talk measurements.
  - **Assistant-about verification:** `uv run --no-project --with-requirements requirements.txt python -B tools/check-agent-about.py` checks EN/FR routing, no cinema calls, profile identity, response-scoped permissions and deferred voice delivery. Optional `--live <output.json>` compares eight generated answers using the existing key. `uv run --no-project --with-requirements requirements.txt python -B tools/check-agent-about-realtime.py` runs eight paid Realtime sessions in EN/FR, verifies `describe_agent`, delivers the presentation and checks that the next film request uses `query_text2sql` again (no database call is executed). An optional first positional argument saves that comparison; a second selects `identity`, `style`, `sources` or `combined` (the default). These smoke checks use text input/output; they do not test ASR, audio delivery or the browser.
  - **One character = one file.** The persona file carries the prose, the `voice`, and — inside its HTML comment, so it is stripped before injection — the *avatar subject description* used to generate `app/static/souls/<slug>.webp`. Prose, voice and face therefore cannot drift apart. The shared image style lock and the generation notes live in `souls/_avatars.md`. Files under `souls/` whose name starts with `_` are never selectable as personas.
  - Files are loaded **once at import** (like `VERSION`), so any edit takes effect on restart; bump `VERSION` (PATCH) with it. The `Dockerfile` must keep copying `SOUL.md` **and** `souls/` into the image: without them the loaders fall back to an empty string and the agent silently runs on the operational prompt alone.
  - Which character answered is recorded in the log: `session_persona` once per Realtime session (`soul`, `brevity`, `voice`), and a `soul` field on each `/text-chat` `user_transcript` entry.
  - **On screen**, the active persona's portrait appears as a circular badge in the bottom-left corner **while the agent speaks** (VOICE-AGENT-121). The browser resolves it once per page load from `GET /souls` and preloads only that portrait. See `UI.md` › *Persona Badge* for the visibility and caption-collision rules.
- **The agent is told today's date, in two places.** Without it the model has no clock and dates every record from its own training: it called an episode broadcast three days earlier "an upcoming air date".
  - `current_date_instructions()` is appended to both prompt builders (Realtime and `/text-chat`): the date, the zone, and the rule — a date on or before today has happened, speak of it in the past; a later date has not.
  - `current_date_line()` is also prepended to the `/text-chat` **input**, one line above the conversation context and the tool result. This second placement is not redundant: with the date only in the instructions (last of several thousand words of operational prose) the model was measured still answering "episode 5" and filing an episode broadcast three days earlier under "still to come". It never compared the dates because the clock was nowhere near the facts. Put at the head of the input, it is read at the moment the dates are.
  - Both are recomputed per request (per session on the voice path), so the date never goes stale. The zone comes from `AGENT_TIMEZONE` (default `Europe/Paris`), stated explicitly in the prompt because "did it air last night" is asked in a local day, not in UTC; an unknown zone falls back to UTC rather than failing the turn.
  - Both also carry a **precedence rule** (`DATE_PRECEDENCE_RULE`): when a date and a row label disagree, the date wins. A row returned as the *latest* or *last* one but dated after today has not happened, so the agent names the most recent record dated strictly before today, or says it has none. A record dated **today** is described as coming out or airing today, never as the last one that already aired: HBO airs on Sunday evening US time, which is Monday morning in Paris, so an episode dated today has usually not been seen when the question is asked. The rule also forbids saying the contradiction out loud ("its air date is August 9, which is in the future compared with today"), which the agent was measured doing while presenting that same episode as aired: narrating the conflict tells the user the app knows it is wrong and is answering anyway.
  - On the **voice** path the same dated line travels **with the tool result**, as a `today` field added by the `/tool/text2sql` and `/tool/detail/...` endpoints and forwarded by `app/static/app.js` into the `function_call_output`. Those client-side objects are whitelists, not copies, so a field the server adds and the whitelist omits never reaches the model. There are four of them to keep in sync: the search shape, the detail shape, `compactDetailForModel()`, and `minimalToolOutput()`.
  - **The comparison is done in code, not by the model.** Telling it to compare dates was measured insufficient: it read a `DAT_RELEASE` of 2024-10-14, had today's date in the same payload, and still answered that the film's release date was later than today, dropping a correct row from its answer. What a model believes about a title beats arithmetic it is asked to perform. So every search row carries `_date_status` (on the row **wrapper**, beside `data`, never inside it, since those dicts are what the browser renders cards from) and every detail response carries `date_status`, each a map of date column to `past` / `today` / `future` computed against the agent's clock. The prompt declares that field authoritative and forbids the model from working the comparison out itself. Columns covered: `DAT_RELEASE`, `DAT_FIRST_AIR`, `DAT_LAST_AIR`, `DAT_AIR`, `DEATHDAY`. An unparseable or absent date yields no verdict, and the prompt tells the model to say nothing about timing when the field is missing.
  - **Both paths carry the verdicts, only one carries the line.** `_with_date_guardrail()` (line + verdicts) runs on the voice tool endpoints; `_with_date_status()` (verdicts only) runs inside `execute_text_tool()`, since the text path already prepends the line to its input. The split exists because the precedence rule *states* that every record carries `_date_status`: shipping that sentence on a path where the field is absent would make the prompt lie about its own payload, and the model would fall through to the "say nothing about timing" clause for no reason.
  - Note the asymmetry with the SQL side: the upstream API needs no notion of today (MySQL has `CURDATE()`, and "recently" is generated as an `ORDER BY`, not a date filter). This is the agent's clock, not the query's.
- `app/main.py::detail_tool_definitions()` creates the dedicated entity detail tool schemas from `DETAIL_ENTITY_CONFIG`.
- `POST /session` receives the browser SDP offer, combines it with the Realtime session config, calls `https://api.openai.com/v1/realtime/calls`, and returns the OpenAI SDP answer.
- `POST /tool/text2sql` adapts `query_text2sql` tool calls to the upstream text2sql API.
- `GET /tool/detail/{entity}/{id}?ui_language=...` adapts dedicated detail tool calls to the upstream entity detail API.
- `POST /deep-answer` answers a deep-dive voice question from the full record (VOICE-AGENT-197). Voice mode sends every tool result through the WebRTC data channel, which the app caps at 16 KB (VOICE-AGENT-109), and a deep dive needs exactly the material that does not fit: 31 KB on a movement page, up to 259 KB on a series. So when `shouldUseVerboseDetail()` classifies the question as a deep dive, the browser asks this endpoint instead of trimming. The server re-fetches the detail, drops media lists, caps long lists at 25 rows, keeps the Wikipedia sections that can carry an answer (link and citation sections left out, the rest ranked by the question, 60 000 characters at most), and has the composer model write the answer in the persona's voice: `DEEP_ANSWER_MODEL` (default `gpt-6-sol`) at `DEEP_ANSWER_REASONING_EFFORT` (default `none`; `default` sends no reasoning setting), deliberately separate from the text chat's `OPENAI_TEXT_MODEL` because this latency adds to a voice turn. Only that text, inside a small detail payload as `deep_answer`, reaches the Realtime model, which `DEEP_ANSWER_VOICE_INSTRUCTIONS` tells to speak it without adding facts. Both voice entry points use it: a detail tool call and the forced verbose re-fetch. Any failure (error, empty text, 20 s timeout) falls back to the trimmed payload. Add `?deepAnswer=off` to the page URL to compare with the old path. Bench of 2026-10-03 (four questions, movement, series in French, person, film; two rounds; same material): `gpt-6-sol` at its default effort 5.4 s mean; with reasoning off, `gpt-6-sol` at `none` 3.75 s and `gpt-6-luna` at `low` 3.84 s over 12 calls each. The gain is in the effort, not the model, and at equal speed Sol gives the cleaner answer: Luna described its own source in 2 answers of 12 and used markdown in 4, Sol in none. Logs: `deep_answer_requested`, `deep_answer_success` (server side, with latency, input size and the composed text, to compare with the spoken `assistant_transcript`), `deep_answer_delivered`, `deep_answer_error`, `deep_answer_fallback`. Text mode does not use it: `/text-chat` already reads on the server.
- `ask_about_record` is the voice model's own door to `/deep-answer` (VOICE-AGENT-198). The word-list trigger above misses questions it has no words for: asked three times about Melisandre's role in Game of Thrones, the app answered that her role was not described, while the record said it plainly in a section the compact payload had cut. So the Realtime session carries one more tool, `ask_about_record(question, detail_tool?, detail_args?)`, and `ASK_ABOUT_RECORD_INSTRUCTIONS` tells the model to call it whenever a question asks for something inside a record that the compact detail does not state, and never to say something is missing before calling it. The browser picks the record (the one the model names, else the page on screen, else the last detail it fetched), calls `/deep-answer` and returns `deep_answer`, without repainting. The word-list path stays, so obvious deep dives still take one step. Logs: `tool_call_start` (with `target_source`), `tool_call_success`, `deep_answer_delivered` / `deep_answer_fallback` with `source: "ask_tool"`. Voice only.
- **The agent speaks as someone who knows, never about its material** (VOICE-AGENT-122). The core rule used to end with "if the data does not say it, say that you do not have it", and the model applied it literally: "the record", "the data I have here", "the compact Wikipedia background", in 22 % of the spoken answers logged since September. `souls/_core.md` now keeps the ban on inventing in *Grounding* and adds *Speaking as someone who knows*: first person, a forbidden vocabulary, a gap said in one human clause and followed by what is known, with three bad/good pairs. The same vocabulary, `meta_talk_terms` in `app/lexicons.json`, measures what still slips through: every answer is matched against it (voice in `app.js`, text chat, Brief me and deep answers in `main.py`) and a hit logs `meta_talk_detected` with its `source` and `terms`.
- **A photo is recognised, not processed** (VOICE-AGENT-208). `VISION_TURN_INSTRUCTIONS` used to ask the model to "say what was read", and on 2026-10-09 it opened a Kubrick shelf with "The image was read as a DVD shelf... the catalogue matched...". The instruction now asks for the title first, a clue only as a natural observation, and one short question when two candidates remain; the pipeline words ("was read as", "vision model", "possible match") joined `meta_talk_terms`.
- **Several tool calls in one model turn get one answer** (VOICE-AGENT-209). `response.done` hands the calls to `handleFunctionCall` as a batch: each output only marks the response as pending, and one `response.create` follows the last output. A batch logs `tool_output_batch` (`function_calls`, `response_requests`, `responses_sent`, expected 1).
- **An episode question on a series page reaches the episodes** (VOICE-AGENT-216). A series record lists its seasons, not its episodes, so on 2026-10-10 "which episode has the best rating?" on the *Breaking Bad* page was answered with a season average. When `/deep-answer` is asked about a series and the question names episodes (`episode_question_words` in `app/lexicons.json`), the server calls every season (specials left out, 40 at most, in parallel) and adds `episode_ratings` to the composer's material: the 10 highest-rated and 5 lowest-rated episodes of the whole series, and each season's best. Equal ratings are ordered by votes, so *Felina* (9.8, 297,986 votes) comes before *Face Off* (9.8, 161,485). When the question asks for the best or the worst (`episode_best_words`, `episode_worst_words`), the response carries `episode_pick` and the browser opens that episode's page while the answer is spoken, unless the user has left the series meanwhile. Logs: `episode_question`, `episodes_rated` and `episode_pick` on `deep_answer_success`, then `deep_answer_episode_shown` or `deep_answer_episode_skipped`.
- **A voice search never carries "he" or "his"** (VOICE-AGENT-217). The VOICE-AGENT-185 rule stops a follow-up that names nobody, not one that names something and refers to a person with a pronoun: on 2026-10-10 "Which movies did he direct with Leonardo DiCaprio?" painted 50 unfiltered DiCaprio films and "only his 10 best-rated ones" the 10 best films of all time. `FOLLOW_UP_ROUTING_INSTRUCTIONS` now tells the model to replace the pronoun with the full name before searching, and the browser checks: a `query_text2sql` call whose query holds a third-person pronoun (`follow_up_pronouns_en` / `_fr` in `app/lexicons.json`; French impersonal *il y a*, *il faut*, *s'il* excluded) is returned to the model unsearched, with the person on screen and the previous search as hints, and logged as `pronoun_query_returned`. Once per user turn only, so a title that is a pronoun (*Her*) goes through on the second call.
- **A voice search never carries "they" for a group either** (VOICE-AGENT-225). On 2026-10-11 "And which movie did they make together?" after "Who are the members of the Beatles?" reached the API as is and came back with "Which people do you mean?". When a group is in focus, a `query_text2sql` call holding a plural pronoun (`follow_up_group_pronouns_en` / `_fr` in `app/lexicons.json`) is returned the same way, with `group_in_focus` as the hint. A group is in focus when its page is on screen, when the last search on screen returned a group row (`GROUP_NAME`), or when the previous search holds a group word (`group_subject_words`: members, band, troupe, groupe...). Without a group in focus "they" is left alone, since it is too common. A query that already names the group goes through. `GROUP_WORKS_INSTRUCTIONS` (both modes) tells the model to answer "which movies did they make together?" from the group detail's `movies` and `series`, with no search, "all of them" meaning `MEMBER_SHARE = 1`.
- **A one-record search hands the model the page it opened** (VOICE-AGENT-210). When `query_text2sql` resolves to a single title or person, the screen opens its full page; the voice output now carries it as `record_detail` (for a person, `credits` with title, year and roles, 30 per list, plus `credit_totals`), fitted to the room left in the channel budget. `single_record_detail` logs whether it was attached and its size.
- `GET /tool/health` reports which voice-agent this is and which text2sql it reaches: `app_version`, `api_configured`, `api_url_source` (`file`, `env` or `default`, VOICE-AGENT-280), `api_reachable`, `api_version`, `api_ready`. It asks the upstream's own `GET /` probe, so it spends no LLM token and touches no cache (VOICE-AGENT-166 / FASTAPI-TEXT2SQL-203).
  - **Why it exists.** The Blue/Green choice lives in `TEXT2SQL_BASE_URL` in the host env file, which is not in git, so nothing in the repository says which colour a running container reaches. The version was already discoverable in the `upstream` block of a `/tool/text2sql` answer, but reading it that way runs the whole pipeline and, on a cache miss, spends tokens. Worse, `--env-file` is read by Docker at `docker run`: a `docker restart` relaunches with the old value baked into the container config, so a flip used to need a **recreate** of the container. Since VOICE-AGENT-280 a flip is an edit of `runtime/text2sql-url` (section "Switching the API instance without a restart"), and this endpoint is how you check that it took.
  - `api_version` comes back `null` against an upstream older than FASTAPI-TEXT2SQL-203, which does not expose it on `GET /`. Null means "this upstream cannot tell me", never "no version".
  - The upstream URL and port are deliberately absent: the colour follows the parity of the patch number, so `api_version` already answers the question, and a port only describes an internal topology.

Browser-side harness:

- `app/static/app.js::start()` creates the `RTCPeerConnection`, captures microphone audio, creates the `oai-events` data channel, attaches remote model audio, sends the SDP offer to `/session`, and installs reconnect handlers.
- `app/static/app.js::handleServerEvent()` is the Realtime event loop. It tracks speech commits, transcripts, active responses, audio playback, response completion, errors, and function-call outputs.
- `app/static/app.js::handleFunctionCall()` is the tool-dispatch loop. It deduplicates `call_id`, parses model arguments, calls the local tool adapter, renders the result in the UI, stores compact tool context, sends `function_call_output` back to Realtime, and asks the model to continue with `response.create`. Because the Realtime API allows only one active response at a time, if a response is already active when the tool output is ready (e.g. a "still loading" filler the model is speaking), the `response.create` is **deferred** (`pendingToolResponseRequest`) and fired when that response ends (`response.done`), instead of being dropped — the dropped-request case previously left `awaitingToolResponse` stuck true, muting the mic and wedging the session (VOICE-AGENT-094). A `scheduleToolResponseWatchdog()` timer is the final backstop: if the model never picks up a sent tool output within a few seconds, it clears the stuck state, un-mutes the mic, and re-triggers the response.
- `app/static/app.js::sendEvent()` is the shared primitive for sending Realtime client events over the data channel.
- `app/static/app.js::addRetainedContext()`, `retainedContextText()`, and `seedRetainedContext()` maintain the compact context replay used after reconnects.

In other words, the model does the planning and tool selection, while the browser owns the Realtime control loop and the FastAPI server owns privileged network calls and API keys.

## Realtime Session Config

The server creates a session with:

- model: `OPENAI_REALTIME_MODEL`, default `gpt-realtime-2.1`
- voice: the active persona's `voice:`, else `AGENT_VOICE`, else `ash` (see the precedence below)
- input transcription: `gpt-transcribe` (`gpt-4o-transcribe` until 1.2.1; OpenAI shuts it off on 2027-02-26), **language auto-detected** between the `TRANSCRIPTION_LANGUAGES` hint (`en,fr` by default) and biased with a domain lexicon
  - The session no longer pins the spoken language. Set `REALTIME_TRANSCRIPTION_LANGUAGE=en` (or any language code) to pin it again; leave it empty, the default, for auto-detection. Pinning is not neutral when the wrong language is spoken: a transcriber locked on English does not degrade, it returns a fluent and wrong English-shaped sentence, so a bilingual demo needs the empty value.
  - The cinema vocabulary lives in [app/lexicons.json](app/lexicons.json) (`asr_prompt_intro`, `asr_domain_terms`, `asr_proper_nouns`). On `gpt-transcribe` the `prompt` carries only the framing sentences and the terms go in the dedicated `keywords` field; pointing `OPENAI_TRANSCRIPTION_MODEL` back at a `gpt-4o-*` or `whisper` model restores the old shape, every term inside the `prompt`, since those models refuse `keywords` and `languages`. The 2026-10-02 bench behind the change (111 clips cut from the recorded videos, four arms) is in LLM-TASKS-009 of the Nestor backlog. Without it the transcriber hears "back surface" for "box office" and "the titan song list" for "Sight and Sound". Edit `asr_proper_nouns` before a demo or a shoot to add the names that will actually be spoken; keep the list short, since an over-long prompt makes the transcriber hallucinate the terms it was primed with. The same lexicon is sent with the `/transcribe` dictation upload.
- input noise reduction: `near_field` (server-side, applied before turn detection/transcription; suppresses room noise and the assistant's own echo that the browser `echoCancellation` was letting through as phantom user turns)
- turn detection: **`semantic_vad`, eagerness `low`** since 1.2.9 (VOICE-AGENT-194): the turn ends when the sentence sounds finished, not after 700 ms of silence, so a riddle said with pauses is no longer cut in pieces (6 voice turns out of 11 on 2026-10-05). `low` waits up to 8 s for the speaker to go on. Set by `REALTIME_TURN_DETECTION` (`semantic_vad` | `server_vad`) and `REALTIME_VAD_EAGERNESS` (`low` | `medium` | `high` | `auto`); the fourth startup banner line prints the effective mode and its source, and `REALTIME_TURN_DETECTION=server_vad` reverts on restart to the previous setting: server VAD (threshold 0.5, `prefix_padding_ms` 800, `silence_duration_ms` 700). The padding was raised from 300 in 1.1.8 (VOICE-AGENT-192): a quiet first phrase after silence was detected late and its words lost; `semantic_vad` takes no padding, so that onset fix is to be re-measured. Each detection is logged as `speech_started` (`audio_start_ms`, padding included) and `speech_stopped` (`audio_end_ms`) in `logs/client.log`, with the same `item_id` as the `user_transcript` of that turn.
- transcription echo guard (VOICE-AGENT-167, -200): a `user_transcript` that is the bias vocabulary coming back rather than speech is dropped and logged as `user_transcript_discarded` (`reason: asr_prompt_echo`). Three rules, twinned in `app.js` (`isAsrPromptEcho`) and `app/main.py` (`is_asr_prompt_echo`): the prompt itself (5 terms or more), the comma-separated list shape (5 parts or more), and since 1.2.10 a short run of two or more consecutive vocabulary terms with no other word ("Box office gross.").
- transcription confidence (VOICE-AGENT-205, 1.2.10): the session asks for `item.input_audio_transcription.logprobs`; every voice `user_transcript` (and `user_transcript_discarded`) carries `asr_logprob_mean`, `asr_logprob_min` and `asr_tokens` in `logs/client.log`, absent when the event has no logprobs.
- tools: `query_text2sql` plus dedicated detail tools for movies, series, seasons, episodes, persons, companies, networks, collections, topics, lists, movements, technicals, genres, groups, deaths, awards, nominations, locations, and source works (`get_source_work_detail`, VOICE-AGENT-218)
- `read_based_on` (VOICE-AGENT-218, voice only): reads the "Based on" rail of the movie or series on screen, so "What is it based on?" or "Is it from a book?" is answered from the page with no search and no fetch, the way `play_trailer` reads `videos`. With no movie or series page open it returns `ok: false` and the model falls back to the detail tool of the title under discussion, never to `query_text2sql`.
- `show_results_as` (VOICE-AGENT-250, voice only): redraws the search result on screen in another form (`view`: `table`, `chart`, `cards`, `posters`, `values`, `bars`, `timeline`, `sequence`, `columns`, `compare`, `histogram`, `share`, `flags`, `scatter`, `map`, `groups`, `lineage`, `cover-flow`) from the rows already there, the same local re-render as an override chip and remembered like one, with no new search. When the result does not offer that form it returns `ok: false` with `available_views` and the model says so. The typed path reaches the same code without a tool: a message that is only a view request ("en tableau", "show it as a chart") is answered in the browser before `/text-chat` (UI.md, "Result Views And Override Chips").
- optional spoken-card focus tool: `focus_result_card`, enabled by default with `ENABLE_STRUCTURED_CARD_FOCUS=true`

Supported voice values in this app:

```text
alloy
ash
ballad
coral
echo
sage
shimmer
verse
marin
cedar
```

The voice default is configured server-side with the `.env` `AGENT_VOICE` value. The server validates it before inserting it into `audio.output.voice`.

Precedence for one session: **`?voice=<name>` on the URL** (the browser forwards it to `/session` alongside `?soul=`) → **the active persona's own `voice:`** (see the soul files above: a character owns its timbre) → `AGENT_VOICE` → the built-in default. So `/?soul=video-store` already speaks with that character's voice, and `/?soul=video-store&voice=cedar` swaps the timbre without touching the character. An unknown or malformed name silently falls back rather than failing the session; an unsupported value in `.env` still raises, because that is a misconfiguration and not a typo in a link.

Important: Realtime voice selection must happen before the session produces audio. Change `AGENT_VOICE` or the `?voice=` parameter, then start a **new** session.

## Text2SQL Tool Flow

The model can call:

```json
{
  "name": "query_text2sql",
  "arguments": {
    "query": "List movies directed by Francois Truffaut",
    "ui_language": "en"
  }
}
```

The browser receives the function call on `oai-events`, then posts to:

```text
POST /tool/text2sql
```

If `ui_language` is missing or stale, the browser and server derive it from the latest user input: French speech transcripts and French typed text send `fr`; English and every other language send `en`. The same detected value is reused for follow-up detail calls unless a new user turn changes the conversation language.

The FastAPI adapter posts to `{TEXT2SQL_BASE_URL}/search/text2sql` with:

```json
{
  "question": "List movies directed by Francois Truffaut",
  "ui_language": "en",
  "page": 1,
  "rows_per_page": 50,
  "retrieve_from_cache": true,
  "store_to_cache": true,
  "complex_question_processing": true
}
```

`complex_question_processing` follows `TEXT2SQL_COMPLEX_QUESTION` (default on).

If the next page is requested, the adapter can send:

```json
{
  "question": "List movies directed by Francois Truffaut",
  "question_hashed": "<hash from previous response>",
  "ui_language": "en",
  "page": 2,
  "rows_per_page": 50,
  "retrieve_from_cache": true,
  "store_to_cache": true,
  "complex_question_processing": true
}
```

The hash is an optimistic cache pointer for pagination. The adapter still sends the
original `question` with it so an upstream cache miss can fall back to normal
text-to-SQL processing instead of surfacing as an error.

Authentication is configured by:

```text
TEXT2SQL_BASE_URL=http://www.vaugouin.com:8187
TEXT2SQL_API_KEY_NAME=X-API-Key
TEXT2SQL_API_KEY_VALUE=...
```

### Result Feedback (VOICE-AGENT-261)

Each search answer carries a thumbs up and a thumbs down at the right end of the row of view chips (or alone in that row when the result has no chips), with an optional one-line comment that opens under the row; the question "Was this result right?" is their accessible name, not visible text (UI.md, "Text2SQL Answer Block"). The browser never calls the API: it posts to this server.

```text
POST /feedback
{"rating": -1, "comment": "wrong director", "question": "...", "question_hashed": "...",
 "request_id": "...", "api_version": "...", "sql_query": "...", "result_entity": "movie",
 "ui_language": "fr"}
```

The context fields come from the search response the screen was painted from (`output.upstream`, the API's own body; `question_hashed` is read there because the top-level copy is nulled when there is no next page). The server validates the body (`rating` 1 or -1, `question` 1 to 4000 characters, `comment` at most 2000; anything else is a 422), fixes `client` to `"voice-agent"` and forwards it **once**, with no retry, to `{TEXT2SQL_BASE_URL}/feedback` (FASTAPI-TEXT2SQL-061) with the usual API key header: a retry after a 5xx or a read timeout could record the same vote twice. On success it returns the API's body (`id_feedback`, `status: "recorded"`, `cache_bypassed`, `api_version`); an API 4xx keeps its status and detail, an API 5xx (503 when the feedback store is down) or a transport error becomes a 502. The timeout is `TEXT2SQL_FEEDBACK_TIMEOUT_SECONDS` (not in the example, default 15). A thumbs down tells the API to bypass its cache for that question, so the user is told the answer will be recomputed next time. Each vote writes `result_feedback_sent` or `result_feedback_error` to the client log, with the comment cut to its first 200 characters and its full length.

### Picture Search

A typed turn that carries a photo adds one string to the same request:

```json
{
  "question": "who directed this?",
  "image_ref": "20260920-161652_vision_1.1.19_50d22f896b5cea8d12332946e6a50f85.jpg",
  "ui_language": "en",
  "page": 1
}
```

The bytes went up separately, on `POST /uploads/vision`, proxied by this app as `POST /tool/vision-upload`. Because the picture has its own deposit route, the search request stays JSON and one endpoint serves both modes; pagination of a result born from a photo is an ordinary paginated request.

The response is the usual shape plus three fields, surfaced at the top level of the tool output so both the browser and the model read them:

- `image_ref`, the photo this answer was built from, echoed back.
- `vision_evidence`, what the model read in the picture and why it proposes what it proposes: the hints (kind of picture, title text, credits block, faces, era and genre cues), the ranked candidates each with its `evidence` strings and `confidence`, the selected one, `dominant`, `about_image`, `authoritative_empty`, and `composed_question`, the question the pipeline actually answered.
- `error_code`, one of `image_ref_invalid`, `image_gone`, `image_missing`, `vision_failed`, all of which arrive with HTTP 200. This app turns each into a plain sentence (`image_error`) and hands the model that sentence instead of the code, so a purged photo reads as "send it again with the eye button" rather than as a defect report.

`image_ref` is not exposed in the tool schema: only the server sets it, on the forced first search of a picture turn. A recovery re-query therefore works from the composed question rather than paying for a second reading of the same image.

### Same-Name Disambiguation (VOICE-AGENT-093)

When the user names **one** entity but several in the database share that exact
name or title (the actor **and** the director *Steve McQueen*; the four films
titled *Le Bonheur*; twenty *Dracula* films), the API returns a neutral
`name_ambiguity` object alongside the result (from `FASTAPI-TEXT2SQL-157`):

```json
{
  "name_ambiguity": {
    "entity": "person",
    "anchor": "Steve McQueen",
    "count": 2,
    "candidates": [
      { "id": 13565, "display": "Steve McQueen", "discriminator": { "birth_year": 1930, "death_year": 1980, "role": "Acting" } },
      { "id": 72757, "display": "Steve McQueen", "discriminator": { "birth_year": 1969, "death_year": null, "role": "Directing" } }
    ]
  }
}
```

It appears **only** when the generated SQL is a pure exact-equality match on the
entity's name/title column(s) and returns ≥2 distinct rows; a query narrowed by a
year, director, genre, or collection does not carry it. The API only *detects* the
cluster — it does not decide what to do, because intent (ask vs list) lives in the
user's phrasing, not in the SQL. The agent applies:

- **Named a single entity** ("tell me about X", "who is X") → **ask which one**
  before opening a detail page. Persons are distinguished by **role** ("the actor"
  vs "the director") then birth year; movies and series by **year**. The on-screen
  title can differ from the spoken word (an English or alternate title), so
  candidates are identified by year/role, not by repeating the title. If two
  candidates share the same year (e.g. the two 1989 *Black Rain* films, or *The
  Odyssey*'s two 2026 films), the discriminator's full **`release_date`**
  (`FASTAPI-TEXT2SQL-160`) tells them apart, so *"the most recent one"* resolves to
  a single candidate without an extra query. The selection can be **direct** (year,
  role, ordinal), **indirect** (director, tagline, "the latest/oldest one"), or a
  **confirmation** of a candidate the agent just named ("yes, that one"); in every
  case the agent fetches that candidate's detail immediately rather than saying it
  lacks the details (`VOICE-AGENT-095`).
- **Asked for a list** ("list all movies called X", "how many people are named X")
  → **enumerate** the candidates, no question.
- **No `name_ambiguity`** → unchanged behavior.

The adapter surfaces `name_ambiguity` at the top level of the `/tool/text2sql`
response, so both paths see it: the Realtime tool output forwards it to the voice
model, and the browser retains the candidate list (id + discriminator) in the
[retained context](#retained-context). On the **typed** path the server normally
re-runs `query_text2sql` on every message, but on a **selection turn** — when the
incoming context still carries a `name_ambiguity` candidate list
(`carried_candidate_count > 0`) — it **skips** that forced query
(`VOICE-AGENT-095`). Forcing a search of a selection phrase (*"the most recent
one"*, *"yes, that one"*) returned junk or zero rows whose grid **blanked the
screen** (the forced query drives the render); skipping it lets the model resolve
the pick from the carried candidates and call the detail tool by id, so the screen
is driven by the **resolved card** (`renderEntityDetailOutput` replaces the grid),
not by a forced-query artifact. If the message is instead a new unrelated question,
the model still calls `query_text2sql` itself. The skip is recorded in the log as
`forced_query_skipped` on the `user_transcript` entry.

## Detail Tool Flow

When the model needs detail fields for a specific entity, it can call a dedicated detail tool. The browser receives the Realtime function call and proxies it through:

```text
GET /tool/detail/{entity}/{id}?ui_language=en
```

For browser-managed embedded-relation pagination, the same local detail routes also accept `collection`, `page`, and `rows_per_page`, for example `GET /tool/detail/person/31?ui_language=en&collection=movie_cast&page=2`. These query parameters are forwarded to the upstream entity endpoint and are used by the UI rail controls; the model-facing detail tools remain limited to entity identifiers plus `ui_language`.

The local adapter forwards to the text2sql API detail endpoints documented in `C:\Users\vaugo\Code\fastapi-text2sql\README.md`:

| Realtime tool | Upstream endpoint | ID |
|---|---|---|
| `get_movie_detail` | `GET /movies/{id}?ui_language=...` | `ID_MOVIE` |
| `get_series_detail` | `GET /series/{id}?ui_language=...` | `ID_SERIE` |
| `get_season_detail` | `GET /seasons/{id_serie}/{season_number}?ui_language=...` | `ID_SERIE`, `SEASON_NUMBER` |
| `get_episode_detail` | `GET /episodes/{id_serie}/{season_number}/{episode_number}?ui_language=...` | `ID_SERIE`, `SEASON_NUMBER`, `EPISODE_NUMBER` |
| `get_person_detail` | `GET /persons/{id}?ui_language=...` | `ID_PERSON` |
| `get_company_detail` | `GET /companies/{id}?ui_language=...` | `ID_COMPANY` |
| `get_network_detail` | `GET /networks/{id}?ui_language=...` | `ID_NETWORK` |
| `get_collection_detail` | `GET /collections/{id}?ui_language=...` | `ID_T2S_COLLECTION` |
| `get_topic_detail` | `GET /topics/{id}?ui_language=...` | `ID_TOPIC` |
| `get_list_detail` | `GET /lists/{id}?ui_language=...` | `ID_T2S_LIST` |
| `get_movement_detail` | `GET /movements/{id}?ui_language=...` | `ID_MOVEMENT` |
| `get_technical_detail` | `GET /technicals/{id}?ui_language=...` | `ID_TECHNICAL` |
| `get_genre_detail` | `GET /genres/{id}?ui_language=...` | `ID_GENRE` |
| `get_group_detail` | `GET /groups/{id}?ui_language=...` | `ID_GROUP` |
| `get_death_detail` | `GET /deaths/{id}?ui_language=...` | `ID_DEATH` |
| `get_award_detail` | `GET /awards/{id}?ui_language=...` | `ID_AWARD` |
| `get_nomination_detail` | `GET /nominations/{id}?ui_language=...` | `ID_NOMINATION` |
| `get_location_detail` | `GET /locations/{id}?ui_language=...` | `ID_LOCATION`, for example `1` |
| `get_source_work_detail` | `GET /sourceworks/{id}?ui_language=...` | `ID_SOURCE_WORK` (API FASTAPI-TEXT2SQL-323; answers 404 on an API that predates the route, and the sheet then says the page is not available yet) |

The adapter normalizes `ui_language` to `en` or `fr` and forwards it to detail endpoints. For Realtime audio, typed Realtime turns, `/text-chat`, and idle dictation, the app detects French from the user's latest transcript or typed message and sends `fr`; unsupported languages and English send `en`. Localized detail responses are collapsed under canonical field names such as `MOVIE_TITLE`, `LIST_NAME`, `DESCRIPTION`, and `ITEM_LABEL`; separate `*_FR` fields are not expected from detail calls. For example, if the user asks for a movie plot, the model should first identify the movie with `query_text2sql` if needed, then call `get_movie_detail` with the returned `ID_MOVIE`, and answer from the returned `PLOT` field. Series pages expose season summaries that open `get_season_detail` with `ID_SERIE` and `SEASON_NUMBER`; season pages render the returned `episodes` summaries, and selecting one opens `get_episode_detail` with its three-part key. If the user asks about a technical format such as `Technicolor`, the model should identify it with `query_text2sql` if needed, then call `get_technical_detail` with the returned `ID_TECHNICAL`. Movie detail responses can also include a `technicals` collection with technical entries such as sound systems and film formats. Technical detail responses can include associated `movies` and same-type `siblings`. Movie and series detail responses can include `posters` and `backdrops` image collections.

The local adapter returns compact fields used by the browser and the model:

```json
{
  "answer": "...",
  "error": "",
  "result_count": 50,
  "visible_results": [],
  "rows": [],
  "page": 1,
  "rows_per_page": 50,
  "question_hashed": "...",
  "has_more": true,
  "sql_query": "...",
  "diagnostic": {
    "reason": "entity_unresolved",
    "retryable": false,
    "unresolved_entities": ["Rohmer"]
  }
}
```

The `diagnostic` object is a compact, actionable reason why a query produced nothing, recovered from upstream signals that the trimmed tool output otherwise drops (on an empty result the model would only see `answer="" error="" result_count=0` and could not tell an unresolved entity from a genuinely empty database). `reason` is one of:

| `reason` | Meaning | Suggested recovery |
|---|---|---|
| `ok` | The query returned rows. | None. |
| `transient` | Retryable upstream error (e.g. provider quota `429`). `retryable` is true and `retry_after_seconds`/`error_code` may be present. | Retry the same query after `retry_after_seconds`. |
| `no_sql` | The model failed to generate SQL. | Decompose into sub-questions and re-query each. |
| `sql_error` | SQL was generated but the request still carried an error. | Reformulate the question. |
| `entity_unresolved` | One or more spoken entities did not resolve; their names are in `unresolved_entities`. | Re-query with a spelling/name variant, or ask the user to clarify. |
| `ambiguous` | The question was too vague for the API to build a query. | Ask the user to narrow it, or decompose. |
| `empty_result` | SQL ran but matched no rows. | Relax a filter (year, genre) and re-query. |
| `clarification_needed` | The API's `error_code`: nothing in the question says which film, series or person it is about. `answer` is the question the API asks back. | Re-query once with the title or name if the conversation already gives it; otherwise ask the user the API's question. Never split or re-send the same words. |
| `unanswerable_question` | The API's `error_code`: the question is clear, but the database holds nothing that answers it as asked. `answer` says so. | Relay `answer`, offer a nearby question; no re-query of the same words. |
| `sql_timeout` | The API's `error_code`: the query was stopped at the time cap. `answer` suggests a narrower question. | Re-query once only with a narrowing the user gave (year, genre, country); otherwise ask the user how to narrow. |

The last three are taken from the API's `error_code` as they are (fastapi-text2sql 1.1.21, FASTAPI-TEXT2SQL-295), ahead of any other rule: before them, the same responses fell into `no_sql` or `sql_error`, and the decompose-and-re-query rule spent up to two more searches reaching the same refusal.

**`reason` also decides whether a turn is allowed to repaint the screen.** When a `query_text2sql` result comes back as a *failure* (`no_sql`, `sql_error`, `entity_unresolved`, `ambiguous`, `transient`, `clarification_needed`, `unanswerable_question`, `sql_timeout`, `unknown`) with no rows, the browser **keeps the current screen** instead of clearing it, and logs `forced_search_render_skipped` (`source`, `reason`, `result_count`, `error`). The model still receives the full output and its diagnostic, so grounding and recovery are unchanged: what is withheld is a render, not a fact. `ok` and `empty_result` repaint as before, and the distinction matters, since `empty_result` means the query ran and genuinely matched nothing, which is a true answer to show ("no film matches"), whereas a failure never managed to represent the question at all. The guard is skipped when there was nothing on screen to preserve (cold start), so a first question that fails still produces visible feedback.

This covers **both modes** since VOICE-AGENT-185. It started as a typed-path rule, on the reasoning that `/text-chat` pre-executes a search for every message whereas in voice the model decides to search. What that missed is the follow-up naming no entity: asked out loud "and who are the actors?" with a film on screen, the model sends the words to the search, which is stateless and cannot tell which film is meant, and the film is wiped for the seconds it takes the model to re-route itself to the detail tool. Measured twice in one session on 2026-09-22, on the cast and on the director.

**What the user reads on a failure is never the engine's own words.** The API's `answer` is preferred when it composed one, since it was written for a reader ("Could you please specify the movie or series you are referring to?"); otherwise the `reason` maps to a plain sentence. The raw upstream string stays in the collapsed query-details disclosure and in `logs/client-*.log`.

The Realtime and `/text-chat` prompts act on `diagnostic` (shared `RECOVERY_INSTRUCTIONS` in `app/main.py`): on an empty or failed result the agent reads `diagnostic.reason` and makes a bounded, grounded recovery attempt — re-query with an alternate name on `entity_unresolved`, relax a filter on `empty_result`, decompose on `ambiguous`/`no_sql` — at most two attempts, then it states plainly that nothing was found. Recovery always re-queries the database; it never answers from pretraining, and it never fabricates a result. The browser forwards `diagnostic` to the Realtime model in the `query_text2sql` tool output, and `/text-chat` includes it in the server-side tool result. It is also recorded in the `tool_call_success` client log event (`diagnostic` field), so offline log harvests can auto-classify real failures by `reason`: the browser logs it on the Realtime/voice path, and `/text-chat` logs it server-side for typed queries (`"source": "text-chat"`). `client.log` is filtered server-side (`HARNESS_LOG_EVENTS` in `app/main.py`) to keep only harness-relevant events — tool calls, queries, and their diagnostics; UI/transport telemetry (focus, visibility, WebRTC/ICE, keepalive, mic, wake-lock, …) is dropped at write time.

## Structured Card Focus

When `ENABLE_STRUCTURED_CARD_FOCUS` is true, the Realtime session includes a browser-handled `focus_result_card` tool. After a `query_text2sql` result page is rendered, the browser adds a compact `visible_results` list to the tool output sent back to the model. Each entry contains the visible 1-based card index, title, and subtitle/year when available. Before the voice model speaks about a specific visible card, it can silently call `focus_result_card` with that index, and the browser highlights the card immediately. User-facing phrasing uses titles and subtitle/year disambiguators instead of reciting card numbers unless the user explicitly asks for numbered output.

Set `ENABLE_STRUCTURED_CARD_FOCUS=false` to remove the tool and the related instruction from new Realtime sessions. For local testing, add `?structuredCardFocus=0` to the app URL before starting a voice session; the browser forwards that override to `/session`.

## Native Subtitles

`ENABLE_SPOKEN_SUBTITLES` controls whether Realtime voice-mode assistant answers also appear in the native bottom subtitle overlay. It defaults to `false`, so normal voice sessions keep speaking without captions unless this demo/recording feature is explicitly enabled.

The browser forwards `spoken_subtitles=0` or `1` to `/session` when the page URL contains `?spokenSubtitles=0`, `?spokenSubtitles=1`, `?spoken_subtitles=0`, or `?spoken_subtitles=1`. The server returns the resolved value as `X-Spoken-Subtitles`, and the browser only feeds Realtime assistant transcripts to `#subtitleOverlay` when that header is `1`.

When active, `response.output_audio_transcript.delta` and `response.audio_transcript.delta` feed a pending subtitle queue instead of rendering immediately. The browser starts releasing readable chunks only after `output_audio_buffer.started`, paces them from the audio-start timestamp, keeps the last chunk visible while audio is still playing, and clears pending voice subtitles on barge-in, typed Realtime interruption, New conversation, or output cancellation. `response.output_audio_transcript.done` supplies the final transcript so the last chunk can be flushed without racing ahead of speech. Text-mode `/text-chat` subtitles continue to use the same overlay and are unaffected by this flag.

`ENABLE_USER_TRANSCRIPT_SUBTITLES` controls whether completed Realtime voice input transcripts appear in the native top user subtitle lane. It defaults to `false`. The browser forwards `user_transcript_subtitles=0` or `1` to `/session` when the page URL contains `?userTranscriptSubtitles=0`, `?userTranscriptSubtitles=1`, `?user_transcript_subtitles=0`, or `?user_transcript_subtitles=1`. The server returns the resolved value as `X-User-Transcript-Subtitles`, and the browser only feeds `conversation.item.input_audio_transcription.completed` text to `#userSubtitleOverlay` when that header is `1`.

Three ways to turn the native lanes off when the video will carry its own burned-in subtitles (VOICE-AGENT-176), from the narrowest to the widest:

1. **One session, any server**: open `/?spokenSubtitles=0&userTranscriptSubtitles=0` (or flip the two App Menu toggles, which write the same parameters). This is the only lever that works against the production server without a redeploy, and the one to use when filming an iPad or iPhone, since the microphone requires the HTTPS origin.
2. **One local run**: `python -m app --no-subtitles` (or `.\run.ps1 -NoSubtitles`), which beats `.env` for every session of that run. See *Local Setup*.
3. **One container**: `docker run -e ENABLE_SPOKEN_SUBTITLES=false -e ENABLE_USER_TRANSCRIPT_SUBTITLES=false --env-file ... voice-agent:latest`; a `-e` value takes precedence over the same key in `--env-file`, so the file stays untouched. See *Docker Build and Run*.

The startup banner prints the resolved default and its source: `[voice-agent] subtitles default: assistant off (from command line), user transcript off (from command line); ...`.

## App Menu

The burger button in the control row opens a right-side drawer. It is keyboard accessible, traps focus while open, closes from the close button, backdrop, or `Escape`, and restores focus to the burger button or the element that opened it.

Settings holds the **Persona** picker and, since 2026-11-15, the **Speed per task**: for each of the five API tasks (entity extraction, text-to-SQL, entity identification, answer-entity classifier, picture recognition) a Normal / Fast / Ultrafast radio group. The choice is kept in the `t2s_task_speed` cookie (`entity_extraction:fast,complex:ultrafast`, scoped to the app's path); the server reads it on every request and adds the API's `llm_fast_*` / `llm_ultrafast_*` fields (FASTAPI-TEXT2SQL-347, -410). Normal sends nothing. Ultrafast exists only for GPT-6.2 Astra and GPT-6.2 Sol; the API uses Fast on the other models. In the bring-your-own-key demo the visitor's key pays for it. The subtitle toggles, the UI language and the voice slots were removed because they did not work properly. Subtitles still follow `ENABLE_SPOKEN_SUBTITLES` and `ENABLE_USER_TRANSCRIPT_SUBTITLES`, and the URL overrides `spokenSubtitles=0/1` and `userTranscriptSubtitles=0/1` still reach `/session`.

About credits the publisher (A Fistful of Reels, linking to its X profile), the AI agents, links to X, YouTube and TikTok, the AI agents, the OpenAI Realtime API voice, the OpenAI models that turn a question into a database search (named by provider only, since those tasks run on several models that keep moving), and the model that reads a photo (`Picture recognition via OpenAI GPT-6.2 Sol`, which names a model rather than an API and therefore has to be re-checked against the upstream `llm_model_vision` default whenever that moves); shows a data-sources logo row (the official TMDb logo plus IMDb, Wikipedia, Wikidata, YouTube) and a "Powered by" technology logo wall (white monochrome brand SVGs bundled under `static/icons/tech/`, with text chips for components lacking an official icon); and carries the required legal attributions (the TMDb non-endorsement notice, an IMDb credit, and the Wikipedia CC BY-SA / Wikidata CC0 notice) plus a copyright line.

## Launch Splash And Showcase

On the first cold page load, the app shows a full-screen splash before the sample showcase. The splash displays one hardcoded localized hook line and the `You talkin' to me?` title for about 1.5 seconds. The browser starts loading `GET /tool/samples` during that hold, then hands off to the normal launch showcase: the title flies toward the real top-of-screen header while the showcase fades in beneath it.

- The splash is cold-load only. It is not replayed by **New conversation**, history navigation, or result/detail re-renders.
- Tapping the splash or pressing `Escape` skips it immediately.
- `prefers-reduced-motion` is honored: the splash uses a brief static hold and cuts to the showcase without the title fly animation.
- The browser fetches the questions from the local `GET /tool/samples?ui_language=...` proxy, which forwards to the upstream text2sql `GET /samples` endpoint (the API key is injected server-side). The launch showcase has no user query to detect a language from, so it requests English (`ui_language=en`) by default. After a successful load, the browser keeps the samples in memory so **New conversation** can repopulate the launch view immediately.
- The `/samples` response is a category tree where each sample carries a `simulated_result` preview (entity rows hydrated with title/poster, or a single scalar value). The app flattens the tree, keeps only samples with a renderable preview, and round-robins across top-level categories so the showcase mixes topics rather than clustering one category.
- Layout is a horizontal marquee: the groups (each a question chip followed inline by its result poster cards) are spread across a few stacked lanes, and every lane scrolls right-to-left so cards enter from the right edge, cross the screen, and exit on the left, looping seamlessly. Lanes run at slightly different speeds for a natural wall effect, and the marquee pauses on hover and while the tab is hidden. The result cards reuse the standard search-result card renderer.
- Question chips stay on one line when short, but wrap to multiple lines for long questions and preserve embedded newlines for multi-line questions (clamped so an unusually long question cannot blow out the lane height).
- Clicking a sample question runs it as a real query through the normal text input flow; clicking a poster opens that entity's detail page.
- The showcase is dismissed on the first real interaction — typing a question, starting a voice session, or any rendered result/detail — and does not reappear for the rest of the session. **New conversation** returns to the launch state and brings the showcase back.
- `prefers-reduced-motion` is honored: the animations stop and the showcase becomes a static, manually scrollable list. If the samples request fails, the app silently skips the showcase and the rest of the UI is unaffected.

## Cinema Mode

A scripted two-voice episode about the database, played by the app instead of a live conversation (VOICE-AGENT-235, the first step of APP-IDEAS-010). The scenario is a JSON file in `cinema/scenarios/` where every factual line names its source in the API sheets or in a film's subtitles; `uv run tools/build-cinema-assets.py cinema/scenarios/<slug>.json` builds the frames (from the film copies on the NAS, the sharpest frame near each cited timecode), the posters, portraits and poster walls (TMDb), the voices (OpenAI text-to-speech with a delivery hint per line, or Gemini 3.8 Flash TTS by exchange with both voices in one take, laughs and backchannels, when the scenario asks for it) and the timeline into `cinema/assets/<slug>/`. Open `/?cinema=<slug>` to play it: the stage shows a brick per line (a frame at a timecode, two frames side by side, a title card, a row of portraits, a wall of posters, a quotation) under the spoken line, in step with the audio. See `cinema/README.md` for the format.

## Frontend Result Display

When a text2sql result arrives, the app renders result cards in the UI in addition to the spoken answer.

When the results panel contains a search result page or an entity detail page, the app switches to a compact display mode: the `You talkin' to me?` title and the status row are hidden, leaving only the Start/Stop, Back, Forward, text input with its conditional submit button, and New Conversation controls above the result content. Clearing the conversation restores the full header.

On short landscape viewports, including iOS Safari on iPhone 15 Pro Max, the app shell removes the outer page padding and square-corners the main panel so result/detail pages fill the available browser viewport from the top edge.

Search result answer panels include an icon-only query-details toggle on the right side of the answer panel. The toggle uses a down-oriented triangle when closed, switches to an up triangle when open, and opens or closes the SQL/justification details in a compact dock directly below the answer panel.

Click-through behavior:

- Cards for records with a supported entity ID open the matching in-app detail page instead of navigating away.
- Supported click-through records include movies, series, seasons, episodes, people, companies, networks, collections, topics, lists, movements, technicals, genres, groups, deaths, awards, nominations, locations (keyed on `ID_LOCATION` since API 1.1.19), and source works (`ID_SOURCE_WORK`, from a `source_work` search row or a `based_on` item). A source work that is itself a film or series carries that title's `ID_MOVIE` / `ID_SERIE` too, so `ID_SOURCE_WORK` is tested first.
- The detail view uses the same local `GET /tool/detail/{entity}/{id}?ui_language=...` adapter as Realtime detail tool calls, then renders the returned record content in the results panel.
- Entity detail tool outputs keep compact `wikipedia_content` available to the model for grounding background, history, biography, plot-context, and explanatory answers, but the UI does not render Wikipedia content sections on detail pages.
- Normal detail answers stay concise. When the user explicitly asks "tell me more", "in detail", "the full story", or a similar verbose follow-up, the app treats that single turn as a verbose detail request: it relaxes the model-facing `wikipedia_content` caps for the relevant detail tool output and instructs the model to give a longer paraphrased answer grounded in the returned Wikipedia sections. The raw Wikipedia sections are still not rendered as UI content and should not be read verbatim.
- Entity detail pages use the same click-through behavior for their embedded relation cards. For example, a movie page's cast, topics, collections, awards, companies, and similar page elements can be clicked to replace the current page with that related entity detail page.
- Embedded relation sections on movie, series, person, and other entity detail pages render as single-row horizontal rails. Upstream detail endpoints return the first page of each related collection plus per-collection totals. Rails show the loaded count when pagination metadata is present. When the user scrolls or slides close to the right edge of a paginatable rail, the next targeted collection page is fetched automatically. The returned cards are appended to the right side of the existing rail without rebuilding the detail page or moving the current horizontal position. The rail can still be moved with the left/right controls or native horizontal scrolling, and every returned card remains clickable.
- The Back and Forward controls maintain a client-side page history across text2sql result pages, loaded result pages, direct detail tool pages, and clicked entity detail pages.

Image behavior:

- TMDb `POSTER_PATH`, `PROFILE_PATH`, and `LOGO_PATH` values render through `https://image.tmdb.org/t/p/...`.
- Company and network visuals prefer the **padded 2:3 logo masters** generated by the sibling `synthetic-images` repo (real logo letterboxed onto an off-white canvas with a readability halo) and served by `tmdb-front`'s Apache at `https://www.vaugouin.com/synthetic-images/...`. Having no database access, the browser derives each master URL deterministically — `sha256("<class>:<id>|logo-pad|<style version>")` truncated to 32 hex chars — probes it, and swaps it in only when the file exists; on 404 the raw TMDb logo (or text fallback) stays. This applies to search result cards, company/network detail-page main images, and embedded `Companies`/`Networks` relation rails. The `SYNTHETIC_STYLE_VERSION` constant in `app.js` must be kept in sync with `STYLE_VERSION` in the synthetic-images `.env`; a mismatch degrades gracefully to raw logos.
- `WIKIPEDIA_IMAGE_PATH` values render as Wikipedia/Wikimedia images when provided by the upstream API.
- Wikipedia images are used on primary entity detail pages for topics, collections, lists, movements, technicals, groups, deaths, awards, nominations, and locations when no TMDb poster/profile/logo is present.
- Embedded relation rails also use `WIKIPEDIA_IMAGE_PATH`, including topics, lists, collections, movements, technicals, awards, and nominations on movie/series detail pages, plus technical siblings on technical detail pages and groups, deaths, awards, and nominations on person detail pages.
- Search result cards, embedded relation cards, and primary detail-page poster/portrait images set both `alt` and `title` attributes from the displayed entity title, so hovering over a picture shows its text label.
- Static frontend assets carry the app version as a query string, filled in by the server from `VERSION`; bump `VERSION` when changing `app.js` or `styles.css` so browsers fetch the current UI code (see *App version & cache busting*).

Pagination behavior:

- First page is shown immediately.
- Infinite scroll loads additional pages while `has_more` is true.
- `TEXT2SQL_ROWS_PER_PAGE` controls the page size.
- `TEXT2SQL_TIMEOUT_SECONDS` (default 90) is how long one `/search/text2sql` call may take. A timeout after the request was sent is not retried, since the API keeps working on it; only connection failures, connect timeouts and 5xx are retried, up to three attempts.
- A `Load more` button remains available if automatic loading stops.
- Entity-detail rail pagination is independent from text2sql search pagination. Detail rails use the upstream detail response's top-level `pagination` map and load targeted collection pages through `collection`, `page`, and `rows_per_page` query parameters.

Detail page header behavior:

- Movie, series, person, and other entity detail pages show their key metrics directly under the title/tagline before cast, relation rails, or other content sections.
- Movie and series detail pages label the people section as `Cast`, render every cast member returned by the API in one horizontal rail, and render the full returned crew in a separate `Crew` rail with the same sliding behavior.
- Series detail pages render the `/series/{id}` `seasons` collection as a clickable `Seasons` rail above the `Cast` rail; selecting a season opens `/seasons/{id_serie}/{season_number}`.
- Season detail pages show air date, episode count, rating, parent-series navigation, a clickable `Episodes` rail above `Cast`, cast, and crew returned by `/seasons/{id_serie}/{season_number}`. Each episode card opens its `/episodes/{id_serie}/{season_number}/{episode_number}` page.
- Episode detail pages show air date, runtime, rating, parent-series and parent-season navigation, cast, crew, and still images returned by `/episodes/{id_serie}/{season_number}/{episode_number}`.
- Movie detail pages render the `/movies/{id}` `technicals` collection as a `Technicals` rail directly below the `Crew` rail when technical entries are returned by the API. Each technical card is clickable and opens `/technicals/{id}` through the local detail adapter.
- Movie and series director metrics are clickable when the API returns a matching person record, and open that person's detail page in the same results panel.
- Movie and series `Crew` rails collapse repeated records for the same person into one clickable card and concatenate their crew departments, for example `Writing, Production, Directing`.
- Series detail pages show `First aired`, `Seasons`, `Episodes`, and `IMDb` in this top metric area.
- Movie detail pages show release date, runtime, IMDb rating, and director when those fields are available.
- Person detail pages show `Born`, `Died`, `Known for`, and `Country` in the same top metric area. When `Country` is a 2-letter country code, the UI displays the corresponding Unicode flag emoji next to the code, for example `🇺🇸 US`.
- Person detail pages use the `/persons/{id}` `portraits` array to show a swipe-only portrait viewer in the main picture area, with `PROFILE_PATH` as a fallback.
- Movie and series detail pages use the `/movies/{id}` and `/series/{id}` `posters` arrays to show a swipe-only poster viewer in the main picture area, with `POSTER_PATH` as a fallback.
- Movie and series detail pages use the `/movies/{id}` and `/series/{id}` `backdrops` arrays to show a wide swipeable backdrop viewer below the poster, with `BACKDROP_PATH` as a fallback. Clicking a backdrop toggles fullscreen zoom. Sliding horizontally moves to the previous or next backdrop. A top-right play button starts a slideshow across all available backdrops and changes to a stop button while the slideshow is running; the control remains visible in normal and fullscreen modes. In fullscreen, a two-finger pinch zooms into the picture (up to 5x) to look at a detail, one finger pans, a double tap returns to normal size; the pinch pauses a running slideshow, which stays paused until ▶ is pressed.
- Movie and series pages show the API's `videos` as a Videos rail; a click plays one in a video window. Saying "show me the trailer" plays the page's trailer in a large window (VOICE-AGENT-207); a button next to ✕ switches between the large and the small window, and YouTube's own button gives true fullscreen. The microphone stays shut while a video plays. On iPhone and iPad, Safari may need one tap to start the sound.
- Clicking the main portrait, poster, logo, or Wikipedia image on any entity detail page expands the current image to a full-screen viewer. Clicking the full-screen image or pressing `Escape` returns it to the normal detail-page position.
- Collection, topic, list, movement, technical, group, death, award, nomination, company, network, and location detail pages show available type/count/rating metrics in the top metric area. Technical detail pages use the localized `DESCRIPTION` value as their display title, show `TECHNICAL_TYPE` as the type metric, and render associated movies plus same-type sibling technicals as clickable rails.
- Location detail pages show `LOCATION_TYPE` (city, country, region, island, structure, nature, fiction) as their type metric and split their works into four rails by `LOCATION_ROLE` — **Movies filmed here**, **Movies set here**, **TV shows filmed here**, **TV shows set here**, in French *Films tournés ici*, *Films qui s'y déroulent*, *Séries TV tournées ici*, *Séries TV qui s'y déroulent* (VOICE-AGENT-231, the wording of tmdb-front's `location.php`) — because a place being shot in and a place a story is set in are two different facts about the same place. A role rail's header counts the cards it shows rather than the collection total, which mixes both roles. Two more rails follow, **Episodes filmed here** and **Episodes set here** (VOICE-AGENT-232, API FASTAPI-TEXT2SQL-334), bilingual, from the `episodes` collection: each card shows the series poster, the episode title and "series / SxxEyy / year", and opens the episode. An **Episodes** metric joins Movies and Series. 440 places are linked to episodes only, so these rails are their whole sheet.
- Group detail pages (VOICE-AGENT-225, API FASTAPI-TEXT2SQL-325) show the members first (**Members** rail), then **Movies** and **TV shows**: the films and series the group made, paged like the person credits. Each card carries a badge with how many members took part (`MEMBER_COUNT` of the member count, "5 of 6"; "5 members" when the member count is unknown, with `MEMBER_NAMES` as its tooltip) and a star when the group itself is credited (`IS_GROUP_CREDITED = 1`). Both rails are absent while the API returns them empty. The Movies and Series tiles fall back to `MOVIE_WORK_COUNT` / `SERIE_WORK_COUNT`.
- Movie and series pages show a **Based on** rail (VOICE-AGENT-218), placed right after Crew, when the API's `based_on` is non-empty: one card per source work, with its Wikipedia image or the neutral title placeholder, and its kind (form when set, such as Manga or Play, otherwise type, such as Book or Comic) and year under the name. A card opens the source-work page: kind, year, movie and series counts, a card for the original film or series when `source_entity` is set (Scarface 1932 on the Scarface source), then **Movies adapted from it** and **TV shows adapted from it**, paged like the person credits. Brief me appears there only once `wikipedia_content` is non-empty, which needs the Wikipedia crawl of source works.
- Movie and series pages show **Set in** and **Filmed in** rails (VOICE-AGENT-227, API FASTAPI-TEXT2SQL-329), right after **Based on**, from the API's `locations` collection split on `LOCATION_ROLE` (`narrative` for Set in, `filming` for Filmed in): one card per place, with its image or the neutral title placeholder and its `LOCATION_TYPE` under the name; a card opens the location page. Each rail is absent when it has no row, and both are lazy-paged on scroll from the one collection. In both modes, "where was it filmed?" and "where does the story take place?" about the title on screen are answered from these `locations`, never from `query_text2sql`. Episode pages carry the same two rails from the episode's own `locations` (VOICE-AGENT-232), absent on most episodes.
- Every detail page whose API response carries the Wikipedia mention lists (1.2.24, fastapi-text2sql `mentions_*` / `mentioned_in_*`) ends with two rails: **In the Wikipedia article** (French page: **Cités dans l'article Wikipédia**), the persons, movies and series the entity's article links to, in the article's order, and **Mentioned in their Wikipedia articles** (**Cité dans leurs articles Wikipédia**), those whose own article links to the entity, most popular first. A card opens that person, movie or series. Each rail is absent while empty, which it is until the Wikipedia crawler's backfill reaches the article. The lists never go to the model, on the voice path, the typed path, Brief me or deep answers.
- Genre detail pages (`get_genre_detail` → `GET /genres/{id}`) use the localized `GENRE_NAME` as their title and render the genre's best-rated member `movies` and `series` as clickable rails. Genres currently have no own image or Wikidata/Wikipedia block (the `T_WC_TMDB_GENRE` table has no `ID_WIKIDATA` yet), so the detail poster falls back to the genre name.

## Retained Context

Realtime sessions do not survive a WebRTC reconnect. To reduce context loss, the browser stores a compact rolling context in `localStorage`:

```text
voice-agent-context-v1
```

The retained context includes:

- user speech transcripts
- text2sql tool queries and compact results
- entity detail tool context, including the current entity, endpoint, and ID
- assistant output transcripts

When a new data channel opens, the app seeds the new session with retained context. If a reconnect happens mid-answer, the resume prompt also includes that retained context.

This is not the same as preserving the original OpenAI session. It is a pragmatic client-side continuity layer for dropped WebRTC sessions.

Current implementation note: `loadRetainedContext()` exists, and context is saved under `voice-agent-context-v1`, but page load currently calls `clearRetainedContext()`. That means retained context is used for continuity within the current browser page lifetime and reconnect flow, but it is not restored after a full page refresh unless startup is changed to initialize `retainedContext = loadRetainedContext()` instead of clearing it.

## Text Input

The UI includes a multiline question box beside the microphone controls. The microphone start control shows `👄` with `❌` badged in the corner, the audio stop control is shown as `👄`, and the adjacent green microphone toggle shows `👂🏻` when input is open or `👂🏻` with a badged `❌` when input is closed. The next green control is Look, shown as `👁️`; it is an action button, not a toggle, and a click opens the photo source menu described below. The three glyphs are drawn at one size and centred on their own ink rather than on their text box, so they sit visibly inside the button rather than low in it; `UI.md` carries the measurements behind that. A round white submit button with a black up arrow appears immediately to the right of the question box whenever there is something to send, which means non-whitespace text in the box or an attached photo; clicking it submits the same way as pressing `Enter`. An attached photo is a question on its own, so the button stays available with an empty box, and a photo can be asked about, or asked about again, without typing a word. Attaching a photo never submits anything by itself: it is the arrow, `Enter`, or a sentence spoken into a live session that sends the turn.

When the Start or Stop control is shown, its session button uses the green active-control background.

For the complete stateful reference of Start/Stop, text entry, answer/results panel, status panel, subtitles, history, New conversation, hidden audio/log elements, and dynamic detail viewer controls, see `UI.md`.

The Start control remains visible and available while the user types text. Pressing Start switches into the Realtime voice path; pressing `Enter` or the submit arrow sends the typed text through the current text/voice routing rules.

When no Realtime session is running and the text box is empty, the microphone toggle becomes a dictation control. Clicking it records browser microphone audio with `MediaRecorder`, auto-stops after speech followed by silence or after a 30-second cap, posts the raw audio to `/transcribe`, and sends the returned transcript through `/text-chat` for a text answer and the usual result rendering.

The Start button remains visible while idle dictation is recording, so the user can still switch into the Realtime voice path from the same control row.

Pressing `Enter` after Start has begun a Realtime session sends the typed message through that Realtime path, regardless of whether the microphone toggle is open or closed. If the data channel is still opening, typed turns are queued until it is ready and then submitted before a spoken response is requested. If an earlier spoken answer is active, it is interrupted before the new turn is sent. The turn uses `OPENAI_REALTIME_MODEL`, may use the same tools as spoken turns, and plays the new answer through Realtime audio output. When no Realtime session is running, pressing `Enter` sends text to the server-side `/text-chat` endpoint. Press `Shift+Enter` to add a new line without submitting.

## Picture Questions

The green eye control, `Look`, attaches a photo so a question can be asked about it. It is an action button: a click opens a small menu with two entries, `Take a photo` and `Choose from library`. On a phone, the first hands the job to the system camera, so the permission prompt, the flash and the retake are the ones the user already knows; refusing the permission does nothing to the app and never interrupts a running session. On a computer with no camera, the first entry is not shown.

On a computer there is a third way in, and it needs no button: **drag a picture from the desktop and drop it anywhere on the page**. It enters at the same door as one chosen from the library, with the same resize, the same confirmation and the same attachment. A veil appears while the picture is over the window, saying the whole page will do, because aiming at the one-line question box would be a precision gesture no chat application asks for. Dropping several files at once attaches the first image and says which one; dropping something that is not an image, or dragging a picture out of a web page (which carries a link and not the file), gives a plain sentence instead of a silence.

The photo is then prepared in the browser before it goes anywhere: decoded, drawn to a canvas at 1024px on its long side, and encoded as JPEG at quality 0.8. That resize is what decides the latency of a picture question, and it is also what turns an iPhone HEIC into a format the API accepts. A confirmation overlay shows the resized image with its dimensions and weight, and offers `Attach this photo`, `Retake` and `Cancel`. Nothing leaves the browser until the photo is confirmed.

On confirmation the bytes are posted to `/tool/vision-upload`, which adds the API key and forwards them to the text2SQL API's `POST /uploads/vision`. That endpoint files the image under a name of its own and returns an `image_ref`, a bare filename. **That is all the attach does.** The overlay closes, the thumbnail appears under the control row, the cursor goes back to the question box, and nothing has been searched or answered: the image has been filed, the question has not been asked.

The question goes out with the next thing submitted, and the photo waits for it. On a computer or a phone with the keyboard, that is the submit arrow or `Enter`, with words or with an empty box. In a spoken session it is the next sentence said out loud: a voice session has no `Enter` key, so its submission is speech, and the browser takes that turn over rather than leaving it to the agent, which is never told a photo exists and would otherwise answer blind. One consequence worth knowing: anything said while a photo is waiting becomes the question about it. Removing the chip before submitting leaves no trace at all.

When the turn does go out, the reference travels beside the words, and the API's vision pre-stage reads the image, turns it into a question in words, and answers it with the ordinary pipeline. The picture never travels on the WebRTC data channel, whatever the mode.

Three shapes of question, all handled upstream:

- **A photo on its own** is a question: the catalogue entry for what it shows opens. The question box may be left empty.
- **A photo with a question about what it shows** (`who directed this?`) is answered as that question, not flattened into an entry card.
- **A photo with a question about the picture itself** (`what is written on this poster?`) is answered from the pixels, with no catalogue search. A picture with nothing of cinema in it says so and searches nothing.

The confirmed photo stays attached to the conversation as a thumbnail chip under the control row. Clicking it shows the photo full size; the `✕` removes it; `New conversation` releases it. Every later turn sends the same reference, and the bytes are never sent twice: the API recognises the photo by the fingerprint of its bytes, so a second question about it costs no vision call at all. The API keeps the image for thirty days so a question can be replayed from its log; past that, the reference stops designating anything and the app says so rather than breaking.

The browser holds no bytes after the deposit, and none are ever written to `logs/`. What the log records is the reference, the source (`camera`, `library` or `drop`), the sizes before and after the resize, and the resize and upload times, under the `look_capture` event: once as `attached` when the photo is filed, once as `sent` when a turn spends it, carrying what triggered that turn (`typed` or `spoken`). A drop that was refused or accepted is reported by the browser as `look_drop`, which the server does not keep (it is not in `HARNESS_LOG_EVENTS`).

### A photo during a spoken session

A photo attached while the agent is listening keeps the session: the answer is spoken, the microphone still works on the way back, and there is no page to reload and no button to press again. The question is the next sentence said out loud, or the box and the arrow if the keyboard is nearer; either one interrupts the agent mid-sentence, the same way speaking over it does.

What the agent says is what the catalogue returned and what the vision model read in the picture, never its own impression of it: it is not shown the image at any point, by design. It gets the clues and the result, so it can say why a title came back ("the credits block names Ridley Scott") without having seen a single pixel.

A question asked afterwards about the same photo, spoken or typed, is answered from the entry that was recognised, with no second reading of the image and nothing more to pay: the photo is spent by the turn that asked about it, and only that one. Submitting with an empty box and the photo still attached asks about the photo again, and the API serves that from its recognition cache.

Two limits worth knowing. A photo can only ride the voice path once the session is actually connected; taken during the few seconds of connecting, it falls back to the text path and stops the transport, as it did before. And on the way back from the system camera the app checks the session over and repairs it if the platform broke it, which it records under `look_session_guard`: that entry says, per device, whether opening the camera cost anything at all.

## App Icon

The app uses `app/static/icons/voice-agent-1254x1254.png` as its browser favicon, Apple touch icon, and web manifest icon. The manifest is served from `/static/site.webmanifest`, with `start_url` and `scope` pointing back to the app root so iPhone home-screen shortcuts launch `/` instead of `/static/`. Modern browsers and iOS Safari can use the PNG directly; an `.ico` file is optional legacy fallback and is not required for browser tabs or iPhone Add to Home Screen.

The `/transcribe` endpoint forwards browser-recorded dictation audio to the OpenAI audio transcription API with `OPENAI_TRANSCRIPTION_MODEL`, defaulting to `gpt-transcribe`, with the same `prompt`, `keywords` and `languages` hint as the Realtime session, and returns the transcript text to the browser. The Realtime session's input transcription reads the same variable, through the same `transcription_model()` helper, so one setting moves both speech-to-text paths.

The `/text-chat` endpoint calls the OpenAI Responses API with `OPENAI_TEXT_MODEL`, defaulting to `gpt-6-sol` (`gpt-5.1` until 1.1.11; OpenAI shuts `gpt-5.1` off on 2027-04-01). The client sends compact retained conversation context with the text message so follow-up typed or dictated turns can stay coherent. To guarantee the same visible behavior as the audio agent, the endpoint always executes `query_text2sql` once for the submitted message before asking the text model to answer. It returns that forced tool output to the browser for card rendering, provides it to the model as grounded context, and still exposes every detail lookup tool so the text model can request entity pages when needed.

When text-mode tool calls return data, the browser renders those results in the same results panel used by voice-mode tool calls. For example, a typed movie search populates text2sql result cards, and a typed detail request can still render the matching entity detail page.

Text model output is displayed as subtitle-style labels fixed near the bottom of the app. Long responses are split into readable chunks that preserve reply structure, including numbered and bulleted list boundaries, and appear and disappear after a duration based on the amount of text. Realtime voice output can use the same bottom overlay when `ENABLE_SPOKEN_SUBTITLES=true` or a `?spokenSubtitles=1` URL override is active for the session. Realtime voice input can show the completed user question in the top subtitle lane when `ENABLE_USER_TRANSCRIPT_SUBTITLES=true` or a `?userTranscriptSubtitles=1` URL override is active for the session.

User-facing assistant feedback does not mention backend identifiers such as IMDb IDs, Wikidata IDs, TMDb IDs, TVDB IDs, `ID_*` fields, or other database IDs. Entities are represented by cards and detail links in the UI, so subtitles and spoken answers use names and titles, adding the visible year or subtitle when duplicate titles need disambiguation.

When assistant speech transcripts or subtitle chunks reference a search result by number, ordinal, visible card title, or title plus year/subtitle, the matching card receives a temporary spoken-focus highlight and the previous spoken-focus card is cleared. Result numbers are tracked internally and are not shown as badges on the cards. Duplicate bare-title matches resolve with nearby year, ordinal, or card-index context first; if no disambiguator is present, repeated same-title mentions are assigned to the lowest-index duplicate not already matched in that text, rather than defaulting to the later duplicate. Subtitle highlights happen as each subtitle chunk appears. Realtime spoken-answer highlights can also be driven by `focus_result_card` tool calls when structured card focus is enabled; transcript-derived cues remain as the fallback and are paced from the `output_audio_buffer.started` event so final transcript events do not jump the UI ahead of audible playback.

The question box grows vertically as lines are added, up to a capped height where it scrolls internally.

## Switching Audio To Text

Typed text has two paths. Once a Realtime session has started, the browser queues typed input until its data channel is ready when necessary, cancels a generating response and clears playing output audio as needed, then sends the input into that same WebRTC Realtime conversation; the new answer is spoken using `OPENAI_REALTIME_MODEL`, independent of the microphone toggle state. Otherwise, typed text posts to `/text-chat`, which calls a standard OpenAI text model through the Responses API, runs the application tool loop server-side, renders returned tool results, and displays the final text response as subtitle output.

Idle dictation uses the text path too: it records audio locally, transcribes it through `/transcribe`, then submits the transcript to `/text-chat`. It does not create a Realtime WebRTC session and it does not produce model audio.

## Connection Resilience

Three layers protect the WebRTC session from idle-time drops and transient network blips.

### Keepalive heartbeat

Every 2 seconds the client sends a no-op `session.update` (with `session.type=realtime`, an idempotent merge) on the `oai-events` data channel. This keeps the SCTP/DTLS/UDP path actively exchanging packets, which:

- prevents NAT mappings (especially aggressive carrier-grade NAT) from aging out during silent periods such as post-response audio playout or in-flight tool calls,
- keeps Firefox's ICE consent freshness check (RFC 7675, ~15s timeout) satisfied.

The interval timer runs inside a dedicated Web Worker rather than on the main thread. Browser `setInterval` is throttled aggressively in background tabs and unfocused windows, sometimes enough to miss multiple 2-second fires; Worker timers are not subject to that throttling, so the cadence holds while the user is doing something else. The main thread translates each worker `tick` message into a data-channel send. If Worker creation fails (CSP, very old browsers), the code falls back to main-thread `setInterval` and reports `keepalive_started` with `mode=interval` (an event the server does not keep, see *Diagnostics*).

A keepalive is also sent immediately on `visibilitychange` to visible and on window `focus`, to pump a packet the moment the user returns rather than waiting for the next scheduled tick.

### Disconnect watchdog

`peer_connection_state === "disconnected"` is officially transient per the WebRTC spec — the connection can recover on its own. Instead of immediately scheduling a reconnect (which would tear down a working session), the client starts an 8-second watchdog. When the watchdog fires it re-checks the current state and only schedules a reconnect if the connection is still bad. `failed` triggers a reconnect immediately at 500 ms.

The reconnect timer itself also re-checks `pc.connectionState` and `dc.readyState` before tearing down — if the connection self-healed during the wait, the rebuild is aborted (`reconnect_aborted_self_healed`) and the existing session continues.

### Multi-attempt reconnect

`maxReconnectAttempts` is 5. The retry counter resets to 0 every time the peer reaches `connected`, so transient drops over a long session never lock the user out. When all attempts are exhausted, the UI shows `Disconnected` and the user is prompted to start a new session manually.

Retained context (see above) is replayed into the new session on reconnect, and a "the connection dropped while you were answering" resume prompt is sent if there was an in-flight response or tool call.

## Diagnostics

Client diagnostics are written to:

```text
logs/client.log
```

The file is in fact one per day, `logs/client-YYYYMMDD.log`. Each entry's `ts` is written in `LOG_TIMEZONE` (default `Europe/Paris`) with its offset, for example `2026-10-19T14:59:02+02:00`, and the day is cut at midnight in that zone (VOICE-AGENT-226). Files written before the 1.2.30 restart carry UTC stamps (`+00:00`) and are cut at UTC midnight, and the switch day's file mixes both: read the offset of each line rather than assume one zone.

At startup, `docker logs -f voice-agent` prints a `[voice-agent] version <x>` banner followed by a `[voice-agent] persona '<slug>', voice '<name>' (from <source>), N loaded, core ok|MISSING` line (VOICE-AGENT-118); an unknown `AGENT_SOUL` prints a `WARNING` line above it. Read that persona line first when persona or voice behaviour looks wrong: it settles which character is active, where its voice came from, and whether `souls/_core.md` shipped.

Only the events listed in `HARNESS_LOG_EVENTS` (`app/main.py`) are written; the browser posts many more to `/client-log`, and the server drops them at write time. Kept today: tool calls and their outputs (`tool_call_start`, `tool_call_success`, `tool_call_error`, `tool_output_truncated`, `tool_output_send_error`), turns (`user_transcript`, `user_transcript_discarded`, `speech_started`, `speech_stopped`, `assistant_transcript`, `realtime_text_sent`, `text_chat_*`), Brief me and deep answers (`brief_*`, `deep_answer_*`), the guards (`pronoun_query_returned`, `meta_talk_detected`, `forced_search_render_skipped`, `detail_render_skipped`, `forced_verbose_refetch`), the holding line, card focus and disambiguation events, `session_persona`, the splash and showcase, the Look events (`look_capture`, `look_capture_error`, `look_session_guard`, `look_voice_turn`), the result feedback (`result_feedback_sent`, `result_feedback_error`) and `microphone_track_replaced`.

Not kept: WebRTC, ICE and data-channel state (`peer_connection_state`, `peer_connection_stats`, `data_channel_close`), page lifecycle and visibility, `realtime_support`, keepalive, watchdog and reconnect events, retained-context seeding, dictation and `look_drop`. To read one of them, it has to be added to `HARNESS_LOG_EVENTS`.

## iPhone and Safari Notes

The public deployment must be opened as HTTPS:

```text
https://www.vaugouin.com/voice-agent/
```

The internal Nginx-to-container hop can still use:

```nginx
proxy_pass http://voice-agent:3000/;
```

That is normal Docker reverse-proxy architecture. Browser secure-context checks apply to the public page origin, not to the private proxy hop.

If iOS logs show:

```json
{
  "isSecureContext": true,
  "hasRTCPeerConnection": false,
  "hasWebkitRTCPeerConnection": false,
  "hasMediaDevices": false,
  "hasGetUserMedia": false
}
```

then HTTPS is not the problem. Safari is hiding WebRTC and microphone APIs in that browser context. Check:

- whether the page is opened directly in Safari, not an embedded in-app browser
- Lockdown Mode
- Safari Advanced Feature Flags
- enterprise/MDM/profile restrictions
- Screen Time or content restrictions

## Bring-Your-Own-Key Demo (VOICE-AGENT-277)

A second container of the same image, `voice-agent-demo`, serves the public demo on `/voice-demo/`. With `BYOK_REQUIRED=1` in its env file and no `OPENAI_API_KEY`:

- The page shows the launch showcase (free: `/tool/samples` calls no model). Talk, a typed or showcase question, Look and dictation open the **key dialog** first; the action runs once a key is accepted.
- The dialog sends the key once to `POST /openai-key` (JSON `{"key", "remember"}`). The server checks it with one free `GET https://api.openai.com/v1/models`, reports a refused key or the models of this app the account cannot use (`OPENAI_REALTIME_MODEL`, `OPENAI_TEXT_MODEL`), and only then stores it in an **HttpOnly** cookie `t2sopenaikey` (`Secure` except on `localhost`, `SameSite=Lax`): a session cookie, or 30 days with "Remember on this device". "Forget my key" (dialog, or the menu entry *OpenAI key*) calls `POST /openai-key/forget`. Both refuse a request from another site (`Sec-Fetch-Site`, `Origin`) with 403.
- **The page never holds the key** (since 1.19.0). No script can read an HttpOnly cookie, so a script-injection flaw on the host could at most make requests that spend the key, never read it. The page only knows whether a key is there: `meta[name="openai-key-present"]`, filled by `/`, and `GET /openai-key` (`{"present": true|false}`). The browser never needs the key itself: the voice goes browser to OpenAI over WebRTC, but this server opens the session (`/session`) and makes every other OpenAI call. Up to 1.18.x the key sat in `sessionStorage` or `localStorage` and travelled in an `X-OpenAI-Key` header; the page now hands such a stored key to `POST /openai-key` once and erases it, and the server no longer reads that header from the browser.
- **Cookie path.** `OPENAI_KEY_COOKIE_PATH` when set, else the public prefix from `X-Forwarded-Prefix` (`/voice-demo/` behind the shared host's proxy), else `/`. On a host given over to the demo, with t2s-front's demo pages under `/en/` and `/fr/` and `T2S_BYOK_COOKIE_PATH=/` on its side, the two apps read and write the same cookie: the visitor types the key once for both and forgets it once.
- `app.js` wraps `fetch` in this mode: a paid route called with no key opens the dialog instead, and a 401 `openai_key_required` or `openai_key_refused` from the server reopens it.
- The server reads the key from the cookie only (`_OpenAIKeyContext`, a pure ASGI middleware putting it in a ContextVar for the request), pays every OpenAI call of the request with it, and forwards it to the text2SQL API in the `X-OpenAI-Key` header (FASTAPI-TEXT2SQL-409). Without a key, `/session`, `/text-chat`, `/transcribe`, `/brief`, `/deep-answer`, `/tool/text2sql` and `/tool/vision-upload` answer 401 `openai_key_required`. The key is never logged; `logs-demo/` records only `openai_key_check` outcomes, the migrations of a stored key, the dialog openings and the forgets.

The owner instance (`/voice-agent/`, behind the proxy's basic auth) is unchanged: `BYOK_REQUIRED` unset, its key from `.env`, also forwarded to the API in `X-OpenAI-Key`, since the API holds no key of its own.

### Google and Anthropic keys, and the model per task (2026-12-15)

The text2SQL API can run its tasks on OpenAI, Google (Gemini) or Anthropic (Claude) models, and pays every call with the keys of the request (headers `X-OpenAI-Key`, `X-Google-Key`, `X-Anthropic-Key`); it never uses a Google or Anthropic key of its own. Only the API's tasks change: the voice conversation stays on OpenAI Realtime, so an OpenAI key stays required for the voice.

- **Keys in the demo.** Two optional keys beside the OpenAI one, entered in the same dialog (menu entries *Google key* and *Anthropic key*): `POST /google-key` and `POST /anthropic-key` (JSON `{"key", "remember"}`), `POST /google-key/forget` and `POST /anthropic-key/forget`, `GET /google-key` and `GET /anthropic-key` (`{"present": true|false}`). Same shape check (`^[A-Za-z0-9_-]{20,512}$`), same same-site protection, same cookie flags and path rule (`OPENAI_KEY_COOKIE_PATH` applies to all three) as the OpenAI key. Cookies `t2sgooglekey` and `t2santhropickey`, raw key, HttpOnly, names shared with t2s-front. Before storing, the server checks the key with one free listing call: Google `GET https://generativelanguage.googleapis.com/v1beta/models` (`x-goog-api-key`; 400, 401 or 403 means refused), Anthropic `GET https://api.anthropic.com/v1/models` (`x-api-key`, `anthropic-version: 2023-06-01`; 401 or 403 means refused). The keys are never logged and never echoed; the page only knows whether each is there (`meta[name="google-key-present"]`, `meta[name="anthropic-key-present"]`).
- **Keys on the owner instance.** `GOOGLE_API_KEY` and `ANTHROPIC_API_KEY` in `.env`, both optional, read like `OPENAI_API_KEY`. The demo never reads any key from the environment.
- **The model lists come from the API.** This app keeps no copy: `GET /models` of the API in service (with `X-API-Key`) gives, per task (`entity_extraction`, `text2sql`, `complex`, `result_entity`, `vision`, `embeddings`), the models of each provider and each provider's default. It is cached in memory about 5 minutes per base URL (1 minute after an error). `GET /tool/models` hands Settings that catalogue cut to the providers whose key is present, with the model each task runs with now.
- **Choice and fallback.** Settings offers, per task, only the models of providers with a key, grouped by provider, the provider default marked. The choice is kept in the `t2s_task_model` cookie. Nothing chosen: the default of the first available provider in the order openai, google, anthropic (the API's own rule). A stored choice whose key is gone falls back the same way, and Settings says so under the drop-down. Anthropic has no embeddings model: with neither an OpenAI nor a Google key, Settings shows "Embeddings need an OpenAI or a Google key" with both key pages.
- **What a search sends.** With a catalogue: an explicit name for every task (`llm_model_*` and `embedding_model`), so the API never resolves "default" itself, and the key header of each provider those models need, and only those (vision's provider only when the search carries a picture). Without a catalogue (an API older than `GET /models` answers 404): no model field, no `embedding_model`, the OpenAI key alone, and Settings says the model list is unavailable. Other API calls (details, samples, feedback, health, picture upload) run no model and send the OpenAI key as before.
- **Missing key.** A 401 `openai_key_required` or `provider_key_required` from the API (`missing_providers`, and `embeddings_need_one_of` when only an Anthropic key came) becomes, in the demo, a 401 with the same code, the providers named and their key pages; the page opens the dialog of the missing key with a sentence naming every missing provider. On the owner instance it is a deployment error, a 502 with the same detail. Key pages: OpenAI https://platform.openai.com/api-keys, Google https://aistudio.google.com/apikey, Anthropic https://console.anthropic.com/settings/keys.
- **Expired key.** A 401 `openai_key_expired` or `provider_key_expired` from the API (`expired_providers`; the API stops at the first call the provider refuses for an expired key, FASTAPI-TEXT2SQL-451) keeps its code, becomes a 401 in the demo (502 on the owner instance), and the page reopens that provider's key dialog with "Your OpenAI key has expired: replace it." / « Votre clé OpenAI a expiré, remplacez-la. ».
- **Check.** `uv run --no-project --with-requirements requirements.txt python -B tools/check-provider-keys.py` (offline, the API replaced by fakes).

First start on the VPS (the env file and the logs folder are git-ignored):

```bash
cd /home/debian/docker/voice-agent
git pull
grep -v '^OPENAI_API_KEY=' .env > .env.demo && echo 'BYOK_REQUIRED=1' >> .env.demo
bash restart-demo.sh        # refuses an env file with a key or without BYOK_REQUIRED=1
```

`restart-demo.sh` builds the same `voice-agent:latest` image and runs `voice-agent-demo` on the `reverseproxy` network with `logs-demo/` mounted as `/app/logs`. Rerun it after each deploy, like `restart.sh` for the owner instance. The proxy location is in `reverseproxy` (`/voice-demo/`, no basic auth, a per-address request limit).

## Docker Build and Run

On the VPS:

```bash
cd /home/debian/docker/voice-agent
docker build -t voice-agent:latest .
docker rm -f voice-agent
docker run -d \
  --name voice-agent \
  --restart unless-stopped \
  --network reverseproxy \
  --env-file /home/debian/docker/voice-agent/.env \
  -v /home/debian/docker/voice-agent/logs:/app/logs \
  -v /home/debian/docker/voice-agent/runtime:/app/runtime:ro \
  -e TEXT2SQL_BASE_URL_FILE=/app/runtime/text2sql-url \
  voice-agent:latest
```

These are the manual steps; they cut the app off between `docker rm` and the new container's start. Since 1.18.5, `restart.sh` and `restart-demo.sh` avoid that gap through `swap-container.sh`: the image is built while the current container serves, the new one starts as `<name>-next`, takes the name once it answers `GET /`, and the old one drains 35 s (past NGINX's 30 s address cache) before a graceful stop. If the new container does not answer within 90 s, the old one keeps serving. A voice conversation in progress is not cut: the audio runs between the browser and OpenAI over WebRTC, and the server keeps no per-conversation state. Both scripts return with the last 20 log lines (`docker logs -f voice-agent` to follow them). No host port is published: the `reverseproxy` container reaches the app by its name on the `reverseproxy` network.

To override a `.env` key for one container without editing the file, add `-e KEY=VALUE` before the image name; Docker gives `-e` precedence over `--env-file`. For a recording session with no native subtitles (VOICE-AGENT-176):

```bash
docker run -d \
  --name voice-agent \
  --restart unless-stopped \
  --network reverseproxy \
  --env-file /home/debian/docker/voice-agent/.env \
  -e ENABLE_SPOKEN_SUBTITLES=false \
  -e ENABLE_USER_TRANSCRIPT_SUBTITLES=false \
  -v /home/debian/docker/voice-agent/logs:/app/logs \
  voice-agent:latest
```

### Switching the API instance without a restart (VOICE-AGENT-280)

`--env-file` is read by Docker at `docker run`, so `TEXT2SQL_BASE_URL` alone is frozen until the container is recreated. `restart.sh` and `restart-demo.sh` therefore mount `runtime/` read-only on `/app/runtime` and point `TEXT2SQL_BASE_URL_FILE` at one file per instance: `runtime/text2sql-url` (owner) and `runtime/text2sql-url-demo` (demo). Each is seeded once, on the first run, from the `TEXT2SQL_BASE_URL` of its env file; from then on **the file wins** and the env value is only the fallback. `runtime/` is in `.gitignore` and `.dockerignore`.

The server reads the file's first line that is neither blank nor a `#` comment, checking it on every call to the API (one `stat()`, a read only when the file changed). To move the owner instance to violet, once violet answers `bktrees_ready: true`:

```bash
cd /home/debian/docker/voice-agent
echo 'http://www.vaugouin.com:8188' > runtime/text2sql-url
docker exec voice-agent python -c "import urllib.request,json;print(json.load(urllib.request.urlopen('http://127.0.0.1:3000/tool/health')))"
```

`/tool/health` must then report `api_url_source: "file"` and the version of the new instance. The next tool call goes to it; a conversation in progress is not cut (each tool call is a fresh HTTP request). A missing or empty file, or a line that is not an `http(s)://` URL, falls back to `TEXT2SQL_BASE_URL`, then to the code default: `/tool/health` then reports `api_url_source: "env"` (or `"default"`). Every change of URL or source prints `[text2sql] base URL ... from ...` in `docker logs` and writes `text2sql_url_changed` to the client log. Mount the directory, never the file itself: editors and `sed -i` write a new file, which a single-file bind mount never sees.

Check the third line of `docker logs voice-agent`: `[voice-agent] subtitles default: assistant off (from env), ...` (inside the container the `-e` value is plain environment, so the source reads `env`). Recreate the container without the `-e` flags to return to the `.env` defaults.

The host-mounted logs folder keeps browser diagnostics outside the container:

```text
/home/debian/docker/voice-agent/logs/client-YYYYMMDD.log
```

## Nginx

The location lives in the `reverseproxy` repository (`sites-enabled/vaugouin-site.conf`), inside the HTTPS server block:

```nginx
location = /voice-agent {
  return 301 /voice-agent/;
}

location /voice-agent/ {
  # Resolved per request (Docker DNS): restart.sh recreates the container with a new address.
  resolver 127.0.0.11 valid=30s ipv6=off;
  set $voice_agent_upstream voice-agent;
  rewrite ^/voice-agent/(.*)$ /$1 break;
  proxy_pass http://$voice_agent_upstream:3000;
  proxy_http_version 1.1;

  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Host $host;
  proxy_set_header X-Forwarded-Proto https;
  proxy_set_header X-Forwarded-Prefix /voice-agent;

  proxy_connect_timeout 600s;
  proxy_send_timeout 600s;
  proxy_read_timeout 600s;
  send_timeout 600s;
}
```

After changes:

```bash
docker exec reverseproxy nginx -t
docker exec reverseproxy nginx -s reload
```

Adjust the container name if your Nginx container is not named `reverseproxy`.

## App version & cache busting

The app has a single version string, kept in the **`VERSION`** file at the repo root
(semantic `MAJOR.MINOR.PATCH`). **Bump it on every update** — it is the one place to change.

That version is shown on the **About** screen, written into every `logs/client.log` entry
(a `version` field), and printed at startup so `docker logs -f voice-agent` shows the running
version. It also drives cache busting: the server (`GET /`) injects the version into the
`styles.css?v=…` and `app.js?v=…` query strings, so bumping `VERSION` forces Safari and other
browsers to fetch the current JS/CSS after a deploy — including for server-only changes. There
is no per-asset version string to edit; the HTML carries a `__APP_VERSION__` placeholder that the
server fills in.

The value is read once at import, so a bump takes effect on restart (every deploy restarts the
container). The `Dockerfile` copies `VERSION` into the image.

## Common Troubleshooting

### `WebRTC is unavailable`

Check `realtime_support` (a browser event that `HARNESS_LOG_EVENTS` does not keep at present, see *Diagnostics*). Confirm:

```json
"isSecureContext": true
"hasRTCPeerConnection": true
"hasMediaDevices": true
"hasGetUserMedia": true
```

If `isSecureContext` is false, use HTTPS. If secure context is true but WebRTC APIs are missing, the issue is browser/runtime policy.

On Apple Watch, this is expected: the watch browser can load the page and use typed text, but the Realtime voice path depends on `RTCPeerConnection` and `navigator.mediaDevices.getUserMedia`, which are not available there.

### `microphone permission denied`

Allow microphone access for the site. On iPhone, this must be done in Safari for the HTTPS origin.

### Answers stop mid-sentence

These signals are posted by the browser but not kept in `logs/` at present (see *Diagnostics*). Check the resilience signals first:

```text
keepalive_started              confirms the heartbeat is running, with mode=worker or mode=interval
disconnect_watchdog_check      fires 8s after a disconnected event; stillBad=false means self-heal worked
reconnect_aborted_self_healed  reconnect was scheduled but the peer recovered before tear-down
reconnect_scheduled            a real reconnect is in flight, with reason and attempt number
```

Then the underlying signals:

```text
peer_connection_state
peer_connection_stats
remote_audio_element
page_lifecycle
media_track_state
```

If `keepalive_started` reports `mode=interval` instead of `mode=worker`, the Web Worker fallback engaged and the heartbeat may be subject to background-tab throttling. If keepalives stop firing for several seconds before a disconnect, the timer was throttled — typically because the window/tab lost focus on a browser that doesn't isolate the Worker properly.

### Second question does not respond

Check:

```text
activeResponseId
activeAudioResponseId
toolCallsInFlight
awaitingToolResponse
data_channel_close
```

The client mutes the microphone while the assistant is speaking or while tool output is pending, then re-enables it when the response is complete. If the microphone toggle is manually closed, the track stays disabled until the user opens it again.

## Verification

Syntax checks:

```powershell
python -m py_compile .\app\main.py .\app\__main__.py
node --check .\app\static\app.js
```

Result representations (VOICE-AGENT-246 to -251, phase 2 lots B and C, phase 3 lots A to E): the value-card, chip and summary-line helpers of `app.js`, the timeline, sequence and trend-column models, the compare-card, fact-card and verdict models and sentences, the histogram, share-bar and flag-list models and sentences, the scatter model, ticks and sentences, the map model and its legend and notes, the map of places (its frame, numbered marks, the grouping of close marks and its sentence), the hierarchy model and its sentence, the chain model and its sentence, the cover flow (its chip after the card grid, the card grid's caption, its slots, steps and swipes, the fallback under two pictures), the detail calls that leave a search on screen (`detailCallKeepsSearchOnScreen()`), the "as a table" matcher and the table links, run offline against real API responses kept in `tools/fixtures/result-representations/` (`lota-*` for phase 2 lot A, `lotb-*` for lot B, `lotc-*` for lot C, `p3a-*` for phase 3 lot A, `p3b-*` for lot B, `p3c-*` for lot C, `p3d-places-*` for lot D with `p3d-places-models.json`, the models of the Python reference both fronts follow, `p3e-*` for lot E, `cf-*` for the cover flow). The cover flow draws the card grid's own cards from the same rows, so their number and order are checked in a browser, not here:

```powershell
node .\tools\check-result-representations.mjs
```

The world outline of the `map` representation, `app/static/world-110m.json` (about 47 KB, 17 KB gzipped), is built once, offline, and served as a static file: Natural Earth 1:110m countries (public domain) from the npm package `world-atlas` 2.0.2 (ISC licence, Mike Bostock), projected in Equal Earth into one SVG path per ISO 3166-1 numeric code, Antarctica left out, with its `projection` (the scale and offsets that place a latitude and a longitude on the outline, for the pins of the map of places), with a dot for each country too small at that scale (from the package's 1:50m file, or entered by hand for territories Natural Earth draws inside another country), and the numeric to alpha-2 table from the iso-codes data of `pycountry`. No library, tile server or third-party request reaches the page. The same file, byte for byte, ships in t2s-front (`html/data/world-110m.json`), built by the same script. To rebuild it, from the files of the `world-atlas-2.0.2.tgz` tarball:

```powershell
uv run --no-project --with pycountry==26.2.16 python tools/build-world-map.py <package>\countries-110m.json <package>\countries-50m.json app\static\world-110m.json
```

Launcher check (no server started):

```powershell
python -m app --no-subtitles --show-config
# ENABLE_SPOKEN_SUBTITLES=false  (command line)
# ENABLE_USER_TRANSCRIPT_SUBTITLES=false  (command line)
```

Local smoke test:

1. Start the app on port `3000`.
2. Open `http://127.0.0.1:3000/`.
3. Click `Start`.
4. Ask by voice: `List movies directed by Francois Truffaut`.
5. Type a second question in the question box and press `Enter`.
6. Confirm spoken answers and result cards.
7. Type a multiline question with `Shift+Enter`, then press `Enter` to submit.
8. With no Realtime session running and an empty text box, click the microphone toggle, ask a short question, and confirm the transcript is answered through text mode.
9. Click the eye button, choose a source, pick a poster, and press `Attach this photo`. The thumbnail should appear as a chip under the control row, the cursor should land in the question box, and **nothing should be searched**: no result grid, no answer. Then press `Enter` on the empty box, and the entry for that title should open.
10. Type a follow-up about the same photo (`who wrote the music for this?`) and confirm it is answered without a second reading of the image.
11. Attach another poster and remove it with the `✕` before submitting. Nothing should go out, and the screen should not move.
12. Drag a `.jpg` from Windows Explorer onto the page. A veil should appear once while the picture is over the window, without flickering as it crosses the cards, and dropping it should open the same confirmation overlay as the library picker. Drop several files at once, and drop a `.txt`: the first should attach one picture and name it, the second should give a sentence in the subtitle lane. Neither should navigate away from the page.
13. Picture during a spoken session (do this one on a phone, it is the case that matters): click `Start`, wait for `Connected`, then attach a photo with the eye button and **say your question out loud**. The answer should be **spoken**, the session should stay up, and the microphone should still answer a spoken question straight afterwards, with no reload and no second click. Then ask that follow-up out loud rather than typing it.
14. Same again, refusing the camera permission or cancelling the picker: nothing should happen to the session.
15. Waiting screen (VOICE-AGENT-186): after `New conversation`, type a question and press `Enter`. Until the answer arrives the panel shows the question in large type with `Searching…` under it, then the result replaces it. Attach a photo and press `Enter`: the photo itself fills the panel with `Reading the photo…`. Click the chip's thumbnail while it is being read: the full-size view opened that way must still be on screen when the result arrives underneath.

After steps 13 and 14, read `look_session_guard` in `logs/client-YYYYMMDD.log`. It is there to answer, per device, whether opening the system camera costs a voice session anything: `actions: []` means it cost nothing, `mic_replaced` means the microphone track died and was replaced without a reload, `reconnect` means the session itself went. `look_voice_turn` beside it carries the search time and `evidence_steps`, which should be `0`.

Picture path without a browser (the API must be reachable):

```powershell
# deposit, then ask; the reference is a bare filename
curl.exe -s -X POST -H "Content-Type: image/jpeg" --data-binary "@poster.jpg" http://127.0.0.1:3000/tool/vision-upload
curl.exe -s -X POST -H "Content-Type: application/json" -d "{\"message\":\"\",\"image_ref\":\"<the image_ref>\"}" http://127.0.0.1:3000/text-chat
```

Then read the turn in `logs/client-YYYYMMDD.log`: `look_capture` carries the resize and upload times, and the `tool_call_success` entry beside it carries `vision_model_used` and `vision_identification_processing_time`. Both drop to `false` and `0.0` on a second question about the same photo, which is what proves the recognition cache was hit.
