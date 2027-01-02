# UI State Reference

This document describes the current browser UI behavior implemented by `app/static/index.html`, `app/static/app.js`, and `app/static/styles.css`.

The app has one persistent shell, one control row, one status row, one hidden audio element, one results area, one cold-load splash screen, one assistant subtitle overlay, one opt-in user transcript subtitle lane, and several dynamic controls created by JavaScript. Most visibility is driven by these state variables:

- `sessionRunning`: true while a GPT Live WebRTC conversation is connecting or active, including one started by a typed question.
- `liveSessionReady`: true after the Live data channel and session are ready to accept turns.
- `userMicrophoneOpen`: the ear's input preference; typed questions start with it false.
- `speakerOutputEnabled`: the mouth's output preference; it sets `remoteAudio.muted` independently of the microphone.
- `textChatInFlight`: true while a typed question is being processed by `/text-chat`.
- `textChatAbortController`: aborts the current `/text-chat` request when a newer text turn or New conversation cancels it.
- `questionInput.value`: determines whether the typed-question path is active.
- `lookMenuOpen`: true while the Look source menu is open. The Look button itself has no state; this one belongs to the popup.
- `lookPendingCapture`: a photo that has been decoded and resized but not confirmed. It exists only while the confirmation overlay is up, and holds the resized blob, its dimensions and a local object URL.
- `lookAttachedImage`: the photo the conversation is currently about, once confirmed and deposited. Holds the API's `image_ref`, a local object URL for the thumbnail, the source (`camera` or `library`), the byte size, the dimensions and the purge date. `null` when no photo is attached.
- `lookCaptureGeneration`: invalidates an in-flight decode or deposit when the user cancels, retakes, or starts a new conversation.
- `lookCameraAvailable`: false when `enumerateDevices()` reports no `videoinput`, which removes the camera entry from the source menu. It fails open: a browser that will not answer keeps the entry.
- `pendingRealtimeTextTurns`: typed turns submitted while the Live data channel is opening; they are sent when the session is ready.
- `liveInputTranscript` / `liveOutputTranscript`, their media-time start/end values, fragment counts and quiet timers: group Live transcript deltas into retained user and assistant turns while subtitles update immediately.
- `resultsPanel.hidden`: determines whether result/detail content is visible and whether compact results mode is active.
- `launchSplashHasRun`: true after the cold-load splash sequence starts; prevents the splash from replaying on New conversation or later showcase renders.
- `launchSplashActive`: true while the splash overlay is visible or in its handoff sequence.
- `launchSplashSkipped`: true when the user taps the splash or presses `Escape`, so the sequence cuts directly to the showcase.
- `launchShowcaseDismissed`: true once the launch showcase has been dismissed by the first user interaction; blocks it from reappearing until a new conversation resets it.
- `launchShowcaseRaf`: holds the active `requestAnimationFrame` id for the showcase's horizontal marquee, or `null` when the showcase is not animating.
- `showcaseUserPaused` / `showcaseInteractionTimer` / `SHOWCASE_RESUME_DELAY_MS` (VOICE-AGENT-097): pause the showcase wall while the user swipes a lane, and resume it 5s after the last interaction.
- `launchShowcaseData`: stores the last successful `/tool/samples` response so New conversation can render the launch showcase without waiting on another fetch.
- `launchShowcaseLoading`: true while a launch showcase sample request is in flight.
- `launchShowcaseLoadPromise`: the in-flight `/tool/samples` request shared by splash preloading and showcase rendering.
- `currentSearchState`: stores pagination state for text2sql result pages.
- `activeUiLanguage`: the language of the screen, `fr` or `en`. Only `showInLanguage()` changes it, when results are drawn, and the menus turn with it (`pageLanguage()`, 2.7.0). `conversationLanguage` is the language the user speaks, set by `hearLanguage()` on each question. `languageToShow()` gives the one to ask the API for: the language picked in Settings, else the conversation's. Texts come from `pageText(key)`, which reads `app/lang/<code>.json`; `setStatus()` and `showToast()` take a text key, not a sentence. `refreshPageLanguage()` words the menus again when the language changes; a text written with `setText(element, key)` is found by it, any other must be redone there. While the welcome is open it waits for `closeWelcome()`. See README, *Interface languages*.
- `loadingMore`: true while another page of text2sql rows is loading.
- `autoPagesLoaded`: counts automatic infinite-scroll page loads before the manual Load more button is shown.
- `pageHistory` and `pageHistoryIndex`: drive Back and Forward button enablement.
- `subtitleQueue` and `subtitleTimer`: drive text-mode assistant subtitle overlay visibility and sequencing; Realtime assistant subtitles reuse the overlay and timer through their audio-paced queue.
- `userSubtitleTimer`: drives the opt-in user transcript subtitle lane duration.
- `activeSpokenCardIndex`: stores the currently highlighted result-card number while the assistant is enumerating visible cards.
- `spokenAudioHighlightCues`, `spokenAudioHighlightTimer`, and `spokenAudioHighlightPlaying`: pace Realtime spoken-answer card highlights from audio playback start instead of applying full transcript matches immediately.
- `structuredCardFocusActive`: true when the current Realtime session was created with the browser-handled `focus_result_card` tool enabled.
- `spokenSubtitlesActive`: true when the current Realtime session returned `X-Spoken-Subtitles: 1`, enabling assistant voice-mode subtitles in the bottom overlay.
- `userTranscriptSubtitlesActive`: true when the current Realtime session returned `X-User-Transcript-Subtitles: 1`, enabling user voice-mode transcripts in the top lane.
- `realtimeSpokenSubtitleBuffer`, `realtimeSpokenSubtitleChunks`, `realtimeSpokenSubtitleIndex`, `realtimeSpokenSubtitlePlaying`, `realtimeSpokenSubtitleStartedAt`, `realtimeSpokenSubtitleFinal`, `realtimeSpokenSubtitleAudioStopped`, `realtimeSpokenSubtitleLastText`, and `realtimeSpokenSubtitleSawDelta`: track and audio-pace the assistant transcript text used for the bottom subtitle overlay during Realtime voice output.
- `activeResponseId`, `activeAudioResponseId`, `toolCallsInFlight`, and `awaitingToolResponse`: legacy response and tool-work gates. The old tool-response watchdog is disabled for a ready Live session; its retry could start a duplicate delegated task. Live keeps microphone input available during tool work.

## Static Shell

### `main`

`main` is the page-level layout container.

- Default layout: full viewport minimum height with 12px outer padding.
- Mobile layout at `max-width: 768px`: outer padding becomes 10px.
- Short landscape layout at `orientation: landscape` and `max-height: 520px`: outer padding becomes 0, so the app can fill iOS landscape viewports edge to edge.

### `.panel`

`.panel` is the main app surface.

- Default layout: grid, 18px gap, 20px padding, 1px border, 8px radius, dark background, and shadow.
- Mobile layout at `max-width: 768px`: padding becomes 12px.
- Short landscape layout: minimum height becomes `100dvh`, border is removed, and radius becomes 0.
- Results mode: `.panel.resultsMode` is added whenever `resultsPanel.hidden === false`.
- Results mode reduces the panel gap to 12px and top padding to 12px.
- Short landscape results mode sets top padding to 0.

### App Header

Element: `.appHeader`, containing the `You talkin' to me?` title.

- Visible by default.
- Hidden when `.panel.resultsMode` is active.
- Results mode is active whenever the results panel is visible, including loading states, result pages, and detail pages.
- Clearing the conversation hides the results panel and makes the header visible again.

## Control Row

The control row is `.controls`. It contains, in order:

- App menu button.
- Audio output mouth toggle slot.
- Microphone open/closed toggle slot.
- Look button slot (opens the photo source menu).
- Back button.
- Forward button.
- Text entry.
- Submit question button.
- New conversation button.

The row uses a centered flex layout on wide screens. On phones the six familiar controls share one row in this order: menu, mouth, ear, Look, Back, Forward. The text composer is full width below them, while the title and status align left. New conversation appears on a separate row during a session so it does not move the six controls. Results stay below the dock.

### The three glyph controls: one size, one centring rule (VOICE-AGENT-182)

The mouth, ear and eye share a single sizing block in `styles.css`, because they share a button
(52 × 42px in every viewport) and must look like one family.

- **Glyph size is `1.8rem` for the mouth, ear and eye** (`.speakerStateMouth`,
  `.microphoneStateEar`, `.lookStateEye`). The ceiling is set by the **ear**,
  not by the button: at one font-size the ear's ink is 1.04× tall against the mouth's 0.74 and the
  eye's 0.80, so the ear runs out of vertical room first. At `1.8rem` its ink is 30px in a 42px
  button, leaving 6px clear above and below; `2rem` leaves 4.4px and `2.2rem` only 2.7px, which
  reads as touching.
- **The optical lift is in `em`, and it is not decoration.** CSS centres the *line box*, but an
  emoji's ink is not centred inside its line box, so `place-items: center` alone leaves all three
  sitting low. Measured per 1px of font-size: mouth 0.135, ear and eye 0.065. Hence
  `translateY(-0.135em)` on the mouths and `translateY(-0.065em)` on the ear and eye, which lands
  every glyph within 0.12px of the button centre. Because the unit is `em`, changing the glyph
  size keeps the correction correct.
- **The cross offsets are in `px`**, because they position a badge against a fixed button, not
  against the glyph. `.speakerStateCross` and `.microphoneStateCross` are `1.08rem` at
  `translate(12px, -11px)`, which is the top-right corner; the `-11px` folds in the badge's own
  ink offset. A cross grown in step with the glyph would start to leave the button at this size,
  and it would force the glyph off centre to make room, which is what the old composition did.
- The lift constants were measured against the Windows emoji font. Apple's metrics differ, so the
  direction holds on iPhone but the magnitude is approximate.

## App Menu Button And Drawer

Elements:

- `#appMenuButton`
- `#appMenuBackdrop`
- `#appMenuDrawer`
- `#appMenuBackButton`
- `#appMenuCloseButton`
- `#appMenuIndexScreen`
- `#stopButton` (conditional End session action)
- `#appMenuSettingsButton`
- `#appMenuAboutButton`
- `#appMenuSettingsScreen`
- `#appMenuAboutScreen`
- `#personaSetting` (the subtitle toggles, UI language and voice slots were removed on 2026-11-15)
- `#taskSpeedSetting` / `#taskSpeedPicker`: one `fieldset.taskSpeedGroup` per API task, radios `taskSpeed_<task>` = normal | fast | ultrafast, built by `setupTaskSpeedSettings()`; a change rewrites the `t2s_task_speed` cookie at once (normal removes the task) and logs `task_speed_changed`
- `#taskModelSetting` / `#taskModelPicker` (providers since 2026-12-15): one `label.taskModelRow` per API task plus `embeddings`, built by `setupTaskModelSettings()` from `GET /tool/models` (the API's `GET /models` cut to the providers whose key is present). The `select` `taskModel_<task>` groups the models by provider (`optgroup` OpenAI, Google, Anthropic), the provider default marked "(default)", and shows the model the task runs with now; there is no "API default" entry. A change rewrites the `t2s_task_model` cookie, logs `task_model_changed` and redraws the picker. A stored choice whose key is gone shows a `.taskModelNote` under its row ("X needs a Google key: using Y instead"). An empty embeddings entry (neither OpenAI nor Google key) shows "Embeddings need an OpenAI or a Google key" with both key pages instead of a drop-down. No catalogue (older API): one note, "The model list is unavailable on this API instance". Redrawn on load, on each opening of the Settings screen, and after a key is saved or forgotten. Title, hint, task names and notes in English only since 2.0.9, like the rest of the menu and the key dialogs (`taskModelTexts()`, `openAIKeyTexts()`, `providerKeyTexts()`, `keyRuleText()`); they used to switch to French on a French browser or after a French question
- Settings is full page since 2.0.10, like About: while `#appMenuSettingsScreen` is shown, the drawer spans the viewport (`.appMenuDrawer:has(#appMenuSettingsScreen:not([hidden]))`) and the settings sit in one centred column at most 860 px wide, scrolling inside the screen.
- `#costSetting` / `#costList` (computed since 2.0.11): "What a question costs", drawn by `renderCostSetting()` on each redraw of the model picker, so it follows the models and speeds chosen in Settings. Lines: voice per minute, agent per question, database search with one sub-line per step (model, speed when it changes the price, cost), total for a one-minute spoken question, a photo. The search figures are the API's own (`estimated_usd` of `GET /models`, passed on by `/tool/models` as `costs`); the browser only applies the speed factor (Fast 2, Ultrafast 3 through February 28, 2027 then 6, GPT models only). The voice price and the agent's measured cost are the `VOICE_USD_PER_MINUTE` and `AGENT_USD_PER_QUESTION` tables of `app/main.py`: update them when a price or one of these two models changes. A model without a price is shown without a figure and the total is left out. The model drop-downs show the same cost after each name
- `#cardFocusSetting` / `#cardFocusToggle` (2.0.9): the **Exact card pointing** checkbox, unchecked by default, built by `setupCardFocusSetting()`. Checked keeps `t2s_card_focus=1` in `localStorage`, unchecked removes it, and each change logs `card_focus_setting`. `structuredCardFocusPreference()` reads the page URL first (`?structuredCardFocus=`), then this choice, and the browser always sends it to `/session` as `structured_card_focus=0/1`, so it applies from the next Live session. Off, no `focus_result_card` tool and no `visible_results`: the spoken-card highlight follows the titles in the output transcript

Purpose: opens a compact right-side drawer with a two-level menu. The index screen shows Settings and About entries, plus End session while a Live session runs. Settings and About each open their own screen with a Back control.

Default state:

- `#appMenuButton` is visible in the control row with `aria-expanded="false"`.
- `#appMenuBackdrop` is hidden.
- `#appMenuDrawer` is hidden.
- `#appMenuIndexScreen` is the selected drawer screen.
- `#stopButton` is hidden until a Live session starts.
- `#appMenuSettingsScreen` and `#appMenuAboutScreen` are hidden.
- `body.appMenuOpen` is not present.

Open behavior:

1. Click `#appMenuButton`.
2. Sync the Settings toggles from the current URL preferences (a no-op since the toggles left the menu on 2026-11-15).
3. Reset the drawer to the index screen and title `Menu`.
4. Unhide `#appMenuBackdrop` and `#appMenuDrawer`.
5. Add `body.appMenuOpen` to prevent background scrolling.
6. Set `#appMenuButton[aria-expanded="true"]`.
7. Move focus into the drawer, preferring `#appMenuCloseButton`.

Screen navigation:

- Click `#stopButton` to end the Live session and close the drawer. This keeps the visible results and retained context.
- Click `#appMenuSettingsButton` to hide the index, show `#appMenuSettingsScreen`, update the title to `Settings`, unhide `#appMenuBackButton`, and move focus to the first Settings control.
- Click `#appMenuAboutButton` to hide the index, show `#appMenuAboutScreen`, update the title to `About`, unhide `#appMenuBackButton`, and move focus into the About screen or to Back when there is no focusable About control.
- Click `#appMenuBackButton` to return to the index, hide Back, update the title to `Menu`, and restore focus to the Settings/About entry that opened the screen when it is still connected.

Close behavior:

- Click `#appMenuCloseButton`.
- Click `#appMenuBackdrop`.
- Press `Escape` while the drawer is open.

Closing hides the drawer and backdrop, removes `body.appMenuOpen`, sets `#appMenuButton[aria-expanded="false"]`, resets the drawer to the index screen for the next open, and restores focus to the element that opened the drawer when it is still connected.

Keyboard behavior:

- `?` opens the App Menu directly on the **About** screen via `openAboutScreen()` (VOICE-AGENT-080). It is ignored when Ctrl/Cmd/Alt is held, and `preventDefault()` stops the browser quick-find. `Escape` closes it — symmetric open/close. Since VOICE-AGENT-138 it shares the single `keyboardOwnedElsewhere()` guard with the other shortcuts (ignored while typing, during the launch splash, and behind the video modal), so it no longer diverges from them; a fullscreen image does not block it, and never blocked it.
- `Tab` and `Shift+Tab` stay inside the open drawer.
- `Escape` closes the drawer before it can reach the fullscreen image viewer handler.
- The drawer has `role="dialog"`, `aria-modal="true"`, and `aria-labelledby="appMenuTitle"`.
- Screen changes do not create a new focus trap; they swap the visible drawer screen inside the same dialog.

Settings:

- **Assistant subtitles** toggles the page URL between `spokenSubtitles=1` and `spokenSubtitles=0`, deleting any snake_case duplicate parameter.
- **User transcript lane** toggles the page URL between `userTranscriptSubtitles=1` and `userTranscriptSubtitles=0`, deleting any snake_case duplicate parameter.
- These controls affect the URL override that `realtimeSessionUrl()` forwards on the next `/session` call. They do not edit server environment defaults.
- With no URL override present, both toggles render unchecked because the documented server defaults are disabled.
- **UI language** is a visible disabled French/English select slot only. It is not wired to `activeUiLanguage`, request forwarding, or persistence yet.
- **Realtime voice** is a visible disabled voice select slot showing `Ash`. It is not wired to `AGENT_VOICE`, session creation, or persistence yet.

About:

- Layout: while the About screen is shown the drawer expands to **full-screen at any size** (`.appMenuDrawer:has(#appMenuAboutScreen:not([hidden]))`), and the About content becomes a full-height centered flex column that distributes its blocks to fill the viewport like end-of-film credits (`#appMenuAboutScreen`, `justify-content: space-between`); logo heights scale with viewport height so everything fits, with scroll only as a fallback on very short screens. Settings and the menu index keep the compact right-side drawer.
- Credits include "Design by A Fistful of Reels" (links to the X profile), "Built with AI agents", "Follow on X, YouTube and TikTok", "Voice and chat via OpenAI GPT Live", "Questions turned into database searches via OpenAI models", and "Picture recognition via OpenAI GPT-6.2 Sol". The last credit names the API's configured vision model and should be checked against `strvisionmodeldefault` when that model changes.
- Data-sources logo row (`.logoRow--sources`): the official TMDb logo (`static/icons/tmdb-logo.svg`) plus IMDb, Wikipedia, Wikidata, and YouTube (`static/icons/tech/*.svg`, white monochrome).
- Powered-by logo wall (`.logoRow--tech`): white monochrome brand SVGs under `static/icons/tech/` (including the OpenAI Codex mark from LobeHub). ChromaDB, Uvicorn and SQL use simple original monochrome marks (`chroma.svg` overlapping circles, `uvicorn.svg` bolt, `sql.svg` database cylinder) rather than official brand logos; the PowerShell chip was removed. No `.isTextChip` text fallbacks remain in the wall (the class is still defined for potential future use).
- Every logo in both rows carries `alt` and `title` set to the tech/source name (tooltip on hover) and is wrapped in an anchor (`target="_blank" rel="noopener noreferrer"`) linking to that project's official website; `.logoRow a` is styled to wrap the image tightly (`display: inline-flex; line-height: 0`) so the link does not change the icon's appearance.
- Legal attributions (`.aboutLegal`): the required TMDb non-endorsement notice (its logo appears in the sources row), an IMDb courtesy credit, and the Wikipedia (CC BY-SA) / Wikidata (CC0) notice.
- Copyright line: "© 2026 - A Fistful of Reels".

## Starting And Ending A Live Session

The toolbar has no session power button. A first typed question starts a Live WebRTC conversation with the ear closed; clicking the ear while idle starts one with microphone input open. The mouth independently controls assistant audio playback. The controls remain available while results are visible.

The app menu contains `#stopButton`, labelled **End session**. It is hidden when `sessionRunning` is false and shown only while a Live session is connecting or active. Clicking it closes the menu and calls `stop()`. A healthy session sends `session.close` and waits for `session.closed`; a timeout closes a failed transport. End session keeps the visible results and retained context. **New conversation** clears both.

## Audio Output Toggle

Element: `#speakerToggleButton`

Purpose: switches assistant audio playback on or off without changing the Live session or microphone input. The mouth is visible in both states; a cross appears when output is off.

State and transition:

- `speakerOutputEnabled` starts true and is independent of `userMicrophoneOpen`.
- A click flips `speakerOutputEnabled`, updates `aria-pressed`, `aria-label`, `title` and `.isClosed`, and sets `remoteAudio.muted` to its inverse.
- A newly received remote stream reapplies the preference, including after reconnect.
- Muting output does not prevent text responses or tool results from appearing.

## Microphone Toggle

Element: `#microphoneToggleButton`

Purpose: opens or closes microphone input during a GPT Live conversation. When no session is running, a click starts a Live voice conversation.

Visual:

- Sits beside the mouth in its own 52px slot.
- Uses the same green button background and 52px icon-control style as the microphone session controls.
- Shows `👂🏻` when the microphone is open.
- Shows `👂🏻` with `❌` as a badge in the top-right corner when the microphone is closed, the ear staying centred either way (VOICE-AGENT-182).

State:

- `userMicrophoneOpen` stores the user's input preference during Live sessions.
- When no session is running, the control displays the closed state. A click starts a voice session and requests microphone access.
- A typed question can start a session with the ear closed and no microphone permission request. The ear can then open it in that same conversation.
- Closing the ear replaces the outbound microphone track with silence and releases the captured track. Opening it requests a fresh microphone track and replaces the silence track.
- The microphone stays available during assistant speech so the caller can interrupt. A playing video temporarily mutes input without changing `userMicrophoneOpen`.

Click behavior:

Live session:

1. If no session is running, opens the microphone and starts a Live voice conversation.
2. Otherwise, toggles `userMicrophoneOpen` and switches the outbound track between microphone and silence.
3. Calls `syncMicrophone("manual microphone toggle")`.

## Look Toggle

Elements: `#lookToggleButton`, `#lookMenu`, `#lookCameraInput`, `#lookLibraryInput`, `#lookDropOverlay`, `#lookPreviewOverlay`, `#lookAttachment`

Purpose: attaches a photo to the conversation so a question can be asked about it. A click opens a source menu, the chosen photo is resized in the browser, shown for confirmation, and deposited on the text2SQL API; the question itself is asked by the next submission, by voice during a live session and through `/text-chat` otherwise. The button is an action, not a toggle: it has no on/off state and never shows a cross.

**Attaching is not sending (VOICE-AGENT-183).** Confirming a photo files the image and hands the screen back; nothing is searched and nothing is answered. The photo is then **armed**, and the next turn the user submits is the question about it: the submit arrow, `Enter`, or the next sentence spoken into a live session. The dropped or chosen bytes do go up to the API at the moment of the attach, because that is the image being filed and not the question being asked.

Visual:

- Sits immediately to the right of the microphone toggle in its own 52px slot.
- Uses the same green button background and 52px icon-control style as the microphone controls.
- Shows the eye icon, always the same, in every app state, centred like the other two (VOICE-AGENT-182).

State:

- The button is enabled in all app states and carries no `aria-pressed`.
- `aria-expanded` is `true` only while the source menu is open.
- The title and accessible label are `Look`.

Click behavior:

1. Opens `#lookMenu` if it is closed, closes it if it is open.
2. The menu is built from `LOOK_MENU_ITEMS`, one button per source; a third source is a line in that list, not a change to the markup.
3. The camera entry is omitted when no `videoinput` device is reported.
4. The menu closes on a click outside it, on `Escape`, and on choosing a source.

### Choosing a photo

1. Choosing a source opens the matching hidden file input. The camera entry carries `capture="environment"`, so the system camera handles the permission prompt, the capture and its own retake. A refused permission or a cancelled picker arrives as "no file chosen": nothing happens, no message, and no running audio session is touched.
   - During a voice session, opening the picker also opens the **capture hold** (VOICE-AGENT-180). The system camera backgrounds the page, and a reconnect started from a background page cannot succeed, so no reconnect is attempted while the hold is open; the reason of one that was held is kept. The hold closes on whichever announcement of the return arrives first: the file, the picker's `cancel`, `visibilitychange` back to visible, `window.focus` (the only one a desktop file dialog fires), or a 45-second ceiling. Closing it runs one healing pass: a keepalive ping, a `replaceTrack` if the microphone track ended, and the held reconnect only if the peer or the channel is genuinely down. Every capture writes the session state before and after into `look_session_guard`.
2. The file is decoded and drawn to a canvas at 1024px on its long side, then encoded as JPEG at quality 0.8. This also converts an iPhone HEIC into a format the API accepts.
3. A file the browser cannot decode sets status `Photo error`, shows the reason in the subtitle lane, and logs `look_capture_error`.

### Dropping a picture on the page (VOICE-AGENT-184)

Element: `#lookDropOverlay`

- A picture dragged from the desktop onto **anywhere on the page** enters at the same door as one chosen from the library: same resize, same confirmation overlay, same attachment. The source is recorded as `drop`; the chip therefore reads `Picture`, and `Retake` on a dropped photo falls back to the library picker, since there is no picker to reopen.
- The drop target is the whole window, not the question box. A one-line strip at the bottom of a screen filled with cards is a precision target, so the veil says the whole page will do.
- The veil appears once when a drag carrying files enters the window and comes down once when it leaves, on the drop, or on `dragend`. It is driven by an enter/leave depth counter, because both events fire for every element crossed; without the counter it would strobe for the length of the journey. It is `pointer-events: none`, so the file lands on the window and never on the veil.
- A drop is refused, and the veil never appears, while the confirmation overlay, a full-size viewer, the burger drawer or the launch splash owns the screen.
- Several files at once attach the **first image** and say so in the subtitle lane, naming the file. Anything that is not an image, and a drag from a web page (which carries a link and no file at all), sets status `Photo error` and gives a plain sentence rather than failing silently. Both outcomes are logged under `look_drop`.
- A file with no MIME type at all is let through on its extension, HEIC being the case that will happen on Windows: the failure then comes from the decoder, with the message the picker already produces, rather than from a blanket refusal.
- **The listeners exist even when the app wants nothing from the drag.** With no listener the browser replaces the page with the dropped file, and this app is a single page whose conversation lives in the tab's memory. `dragover` is prevented on every event, not just the first, or `drop` never fires at all.
- No keyboard shortcut is captured, and the picker and the eye menu are untouched.

### Confirmation overlay

Element: `#lookPreviewOverlay`

- Modal, above everything else, with `body.lookPreviewOpen` locking page scroll.
- Shows the **resized** image, not the original, with its dimensions and weight underneath.
- `Attach this photo` deposits the image and hands the screen back: the note reads `Attaching the photo…`, status runs `Attaching the photo` and then returns to `Listening` or `Idle`, the overlay closes, the chip appears, and the cursor goes to the question box. **Nothing is searched and nothing is answered.** `Retake` reopens the same source. `Cancel` and `Escape` discard the capture and return the status to its idle text.
- While it is open, the single-key shortcuts are inert (`keyboardOwnedElsewhere()`), so no key acts on the app behind it, and a drop is refused.

### Attached photo

Element: `#lookAttachment`

- Appears between the control row and the status row once a photo is confirmed, and survives compact results mode, where it only gets smaller.
- The thumbnail opens a full-size view of the photo; `Escape` or a click outside closes it.
- The `✕` removes the photo: the chip disappears, the object URL is revoked, and later turns go back to being text-only. Removing an **armed** photo before submitting leaves no trace at all: no turn went out, no screen was repainted, and the submit arrow goes back to following the text box.
- It stays attached for the rest of the conversation. On the text path every turn sends its `image_ref` again, and the bytes are never re-sent: the API recognizes the photo by its fingerprint, so a second question about it does not read the image again. On the voice path a follow-up with words sends no reference at all and is answered from the entity that was resolved (VOICE-AGENT-180).
- While it is attached, the submit button is visible even with an empty question box, so a second question about the same photo can be sent with no words and without a keyboard (VOICE-AGENT-181). Removing the chip with an empty box hides the button again.
- `New conversation` releases it. A reconnect does not.

### Sending the turn

1. The confirmed bytes are posted to `/tool/vision-upload`, which proxies them to the API's `POST /uploads/vision` and returns an `image_ref`. This is the whole of what the attach does.
2. The photo is now armed. **What spends it**, whichever comes first:
   - the submit arrow or `Enter`, with words or with an empty box (trigger `typed`);
   - the next spoken sentence, during a live session (trigger `spoken`). A voice session has no `Enter` key, so its submission is speech. The turn is taken over by the browser rather than left to the model, which is never told a photo exists and would answer blind; the response the model had already started is cancelled, exactly as a photo has always interrupted a sentence in progress. A sentence said while a photo is armed therefore becomes the question about it, whatever it was about.
3. Which path carries the turn is decided when it is spent, by one test: a live session **with an open data channel** takes the voice path, anything else takes the text path. `sessionRunning` on its own is not enough, because it is also true while connecting, and a turn injected into a channel that is not open yet would be lost without a word.
4. `look_capture` is logged on every outcome (`attached`, `sent`, `cancelled`, `released`). The `attached` entry carries the source, the sizes before and after the resize, the resize and upload times, the reference, and the session state at that moment; the `sent` entry carries `trigger` (`typed` or `spoken`), `mode` (`voice` or `text`) and `session_stopped`. `look_capture_error` covers a capture that never became an attachment, `look_drop` a drop that was refused or accepted.

#### Text path (no session, or a session still connecting)

1. The turn goes to `/text-chat` with the reference and whatever is in the question box, which may be empty: a photo on its own is a question.
2. It stops the audio transport if one was running, and the subtitle lane says so. This now happens when the turn is **submitted**, not when the photo is attached.
3. Status runs `Preparing the photo` → `Confirm the photo` → `Attaching the photo` → `Listening`/`Idle` (the photo is armed and the app is waiting) → `Reading the photo` → `Text response`.
4. Results render through the usual `renderText2SqlResult()` / `renderEntityDetailOutput()` path: a recognised poster opens a catalogue entry, an unrecognised one says so, and a picture with nothing of cinema in it triggers no search.

#### Voice path (VOICE-AGENT-180)

The session stays up and the agent speaks the answer. The order matters and is the order below.

1. **The photo interrupts**, exactly as starting to speak or sending a typed turn does: `response.cancel` plus `output_audio_buffer.clear` if the agent was mid-sentence. It does not queue behind the end of the turn; nothing else in the app queues. On the `spoken` trigger the cancel goes out even when no response has been observed yet, because the server created one at the speech commit and its `response.created` may still be in flight. The response fallback armed by that commit is cleared too, so it cannot create a blind response behind the picture search.
2. The words are the ones **in the question box** on the `typed` trigger, usually empty, and the sentence just spoken on the `spoken` one, which the transcript handler has already announced (subtitle lane, retained context, `lastUserTranscript`) and which is therefore not announced twice. An OLD spoken transcript is never reused in either case: it has already been sent and answered as its own turn.
3. The search runs **in the browser**, not by the model: `/tool/text2sql` with the `image_ref`. `image_ref` is never in a Realtime tool schema, so the model cannot ask for a second reading of a photo that has already been read.
4. Status runs `Reading the photo` → `Responding` (on `response.created`) → `Connected` (on `response.done`). The mic mutes for the duration as for any tool call, the results panel clears off the previous grid before the answer lands (VOICE-AGENT-146), and a holding line covers the wait after ~900ms if nothing else is speaking.
5. The result renders on screen through the same `renderText2SqlResult()` path as every other search.
6. The **structured result** is then injected into the conversation as a bracketed `[Photo turn: …]` user message, and a response is asked for afterwards through the same helper a tool output uses. The old Realtime tool-response watchdog is disabled in Live sessions because it could launch duplicate work. No image ever travels on the data channel; the block is fitted to the channel budget first, and when it does not fit the evidence is shed by degree (candidate reasons, then hint heads, then the candidate list, then the winner alone) so the clues never disappear entirely. Measured: a nominal turn is ~1.5 KB and is sent whole.
7. `look_voice_turn` records the search time, the vision verdict (candidate count, dominance, cache hit), whether the injection reached the channel, and how far the evidence had to be shed (`evidence_steps`, expected to be 0). `look_voice_turn_error` covers a search that failed, a channel that closed while the photo was being read, and a send that threw.

#### A second question about the same photo, during a session

The photo has been spent by then, so these rules apply from the second turn onwards; the first one is governed by the arming rule above.

- **Spoken**, or typed with words: an ordinary Realtime turn, carrying no `image_ref` at all. The photo's clues and result are already in the conversation, so "who directed it?" is answered from the entity that was resolved, with the detail tools. No second reading, and no cost.
- **Typed with no words** (the submit button is visible because a photo is attached, VOICE-AGENT-181): the photo is asked again over the voice path with the reference already held. The bytes are never re-sent and the API serves its vision cache.
- With no session, both cases go to `/text-chat` with the reference, as before.

## Text Entry

Elements:

- `.questionComposer`
- `#questionInput`
- `#submitQuestionButton`

Purpose: submits typed questions through the GPT Live conversation, starting one with the microphone closed when needed. Photo turns continue to use their guarded HTTP vision path. Tool results render in the same area used by voice.

Visual:

- Multiline `textarea`.
- Placeholder: `Type a question`.
- Minimum height: 42px.
- Maximum height: 180px.
- Grows vertically with content until max height, then scrolls internally.
- `.questionComposer` flexes to fill remaining width on wide screens and spans the bottom row of the phone dock.
- The textarea flexes to fill remaining space inside `.questionComposer`.
- The submit button appears immediately to the right of the textarea as a round white control with a black up arrow.

Default state:

- Empty.
- Visible.
- Enabled. The code does not disable the textarea during audio or text requests.
- Submit button hidden while there is nothing to send: the textarea is empty **and** no photo is attached. An attached photo is enough on its own, so the button is visible with an empty box whenever `#lookAttachment` is showing (VOICE-AGENT-181).

Input synchronization:

`syncQuestionInputUi()` runs on `input`, `change`, `keyup`, `paste`, and `cut`, and from `renderLookAttachment()`, so attaching or removing a photo shows or hides the button with the chip (`releaseLookAttachment()` goes through `renderLookAttachment()`, so it is covered too).

It does three things:

- Resizes the textarea using `scrollHeight`, capped by CSS `max-height`.
- Shows `#submitQuestionButton` when there is something to send (`hasQuestionToSend()`: trimmed input non-empty **or** a photo attached) and hides it otherwise, including after paste and cut operations. `hasQuestionText()` stays narrower on purpose, because the mic label and `toggleMicrophone()` ask it a different question, "is there typed text to replace", which an attached photo does not change.
- Calls `updateSessionButtons()` immediately and again on a zero-delay timer.

Conversation start interaction:

- Typing text leaves the ear and mouth controls available. Submitting the first typed question starts a Live session with the ear closed.

Keyboard rules:

- `Enter` submits the typed question.
- Clicking the visible up-arrow submit button submits the typed question using the same path as `Enter`.
- `Shift+Enter` inserts a newline.
- `Enter` is ignored during IME composition.
- Empty or whitespace-only text does not submit, unless a photo is attached: the photo is then the question.

Submit behavior in `sendTextMessage()`:

1. Reads `questionInput.value.trim()`.
2. Returns immediately if the trimmed value is empty **and** no photo is attached.
3. If the photo is armed, takes the existing picture route: a ready Live session receives a guarded Look turn, otherwise the HTTP `/text-chat` vision route handles it without ending the conversation.
4. If a Live session is ready, sends the typed text as a `response.item.create` item with `input_text`, followed by `response.create`.
5. If the session is connecting, queues the text until it is ready.
6. If no session exists, queues the text and starts a text-only Live WebRTC session with the microphone closed and no permission prompt.
7. Clears and resizes the textarea, re-syncs the submit button, and saves the text as `lastUserTranscript`.
8. Sets status to `Connecting for reply` while queued and `Thinking` once sent.

Live typed response behavior:

- Available with the microphone open or closed. The typed turn stays in the same Live session as spoken turns.
- Uses the same tools, rendered results, audio output preference and retained context as spoken turns.
- Does not set `textChatInFlight` or stop the active WebRTC transport.

`/text-chat` response success:

- Each returned `query_text2sql` tool output renders through `renderText2SqlResult()`.
- Each returned entity detail tool output renders through `renderEntityDetailOutput()`.
- Returned tool outputs are added to retained context so follow-up turns can refer to the latest search or entity detail.
- A generic verbose follow-up such as `tell me more` can reuse the latest retained entity detail context and request a longer Wikipedia-grounded answer for that turn.
- Returned assistant text is added to retained context.
- Returned assistant text is also shown through the subtitle overlay.
- Status becomes `Text response` with live dot.
- `textChatInFlight` is set back to false.
- The Live connection stays available after an ordinary typed turn. The HTTP `/text-chat` path remains for photo handling.

`/text-chat` response failure:

- Subtitle overlay shows `Text response failed: ...`.
- Status becomes `Text error` with error dot.
- Error is logged.
- `textChatInFlight` is set back to false.

## Status Panel

Element: `.status`, containing:

- `#statusDot`
- `#statusText`

Purpose: reports coarse connection, listening, thinking, response, and error state.

Default state:

- Visible.
- Text: `Idle`.
- Dot: neutral gray.

Results mode:

- The entire status row is hidden when `.panel.resultsMode` is active.
- This means status is not visible whenever result or detail content is visible.
- The underlying status text and dot classes still update while hidden.

Status API:

```text
setStatus(text, state = "idle")
```

`setStatus()` always updates the text. It sets dot classes as follows:

- `state === "live"` adds `.live` and removes `.error`.
- `state === "error"` adds `.error` and removes `.live`.
- any other state removes both `.live` and `.error`.

Dot colors:

- neutral: gray
- live: green
- error: red

Known status texts and transitions:

- `Idle`: initial page state, after Stop, after New conversation.
- `Requesting microphone`: immediately after starting a new audio session.
- `Connecting`: when a typed question starts a text-only Live session.
- `Creating Live call`: after local SDP offer creation and before `/session` completes.
- `Connecting for reply`: after text is submitted during Live connection setup and before its data channel opens.
- `Connected`: when the data channel opens, after self-healed reconnect, and in a Live session whenever nobody speaks and the backend is idle.
- `Listening`, `Thinking`, `Responding`: in a Live session, `refreshLiveActivity()` derives them from Live's own events, since Live sends none of the Realtime ones (`input_audio_buffer.*`, `response.created`, `response.done`). `Responding` while output transcript deltas arrive (until the 2.8 s quiet that closes the utterance); else `Thinking` while the delegated backend is busy (a nested round runs, a browser tool call is in flight, or `response.create` was sent and its round has not started, for at most 45 s); else `Listening` while input transcript deltas arrive; else `Connected`. A browser tool that asks for no new round (`play_trailer` on success) leaves the backend idle.
- **Live holding line**: while the backend is busy and nothing has been said for 7 s (since the last output delta, or since the work started), `speakLiveHoldingLine()` appends a `session.commentary.append` telling Live to say, in the conversation's language and in at most eight words, that it is still looking; at most two per busy stretch, the second 15 s after the first. Skipped while the caller or the agent speaks (re-armed), with the speaker off (a typed turn with the speaker on gets it like a spoken one), and over an open video. Logged as `holding_line` (`source: "live"`, `count`, `silent_ms`, `busy_ms`).
- `Error`: on Live error events.
- `Reconnecting`: during scheduled reconnect attempts.
- `Disconnected`: when reconnects are abandoned or reconnect fails.
- `Thinking in text`: after `/text-chat` question submit.
- `Text response`: after `/text-chat` response success.
- `Text error`: after `/text-chat` response failure.
- `Live text error`: if a typed Live turn cannot be fully sent because its data channel closes.
- `Finishing conversation`: after Stop sends `session.close` and before the Live session closes.

Status visibility rule summary:

```text
status visible = resultsPanel.hidden
status hidden = !resultsPanel.hidden
```

## Launch Splash

Element: `#launchSplash`, a full-screen `<section>` created by `app.js` and appended to `body`.

Purpose: shows the opening title beat before the first launch showcase on a cold page load.

Default state: `hidden`. `runLaunchSplash()` unhides it once during initial page setup, then sets `launchSplashHasRun = true` so it cannot replay during the same page lifetime.

Content:

- A `.launchSplashHook` line, picked randomly from the `splash.hooks` list of `app/lang/<code>.json` according to `activeUiLanguage` (the page's language on cold load).
- A `.launchSplashName` line containing the current app title text, `You talkin' to me?`.

Sequence:

1. `runLaunchSplash()` renders the hook and app name, focuses the splash section, and adds `body.launchSplashOpen` to prevent background scrolling.
2. It starts `loadLaunchShowcaseData()` immediately so the `/tool/samples` request runs during the splash hold.
3. The splash holds for about 1500 ms.
4. Completion calls `maybeShowLaunchShowcase({ animate: true })`.
5. With normal motion, a temporary `.launchSplashTitleFly` clone animates from the splash title position to the real `.appHeader h1` position while the splash fades out and the showcase fades in.
6. With `prefers-reduced-motion: reduce`, the fly animation is skipped and the UI cuts from the static splash to the showcase.
7. The splash element is hidden, emptied, and `body.launchSplashOpen` is removed.

Releasing the page (VOICE-AGENT-099): `body.launchSplashOpen` puts `overflow: hidden` on `<body>`, and `hideLaunchSplash()` is the only thing that removes it, so a splash that fails to finish locks the page's vertical scrolling for the whole session — while horizontal rails and clicks keep working (`.launchSplash.isLeaving` is `pointer-events: none`, so the splash looks gone but keeps its lock). `completeLaunchSplash()` therefore calls `hideLaunchSplash()` from a `finally`, and races the handoff against `launchSplashHandoffTimeoutMs` (`launchSplashHandoffMs + 1500`, ~3.4× the nominal duration). The two guards cover different failures: `finally` survives a throw, the race survives a **hang** — which is the real risk, since a throw is already absorbed (`finishAnimation` does `.catch(() => {})` and the fly-title has its own `finally`). The `launch_splash_dismissed` log event reports `handoff`: `"animation"` (normal), `"timeout"` (the animation hung — the page would have stayed locked before this fix), `"skipped"`, or `"error"`.

The same lock family applies to `body.imageViewerOpen`, whose only keyboard release paths are `Escape` and, since VOICE-AGENT-138, `Backspace` — both absent on touch devices, where the release is a tap on the image. Wiping the results content destroys a fullscreen portrait viewer and would strand the lock, so every wipe goes through `clearResultsContent()`, which re-derives the class from the DOM (`.personPortraitViewer.isFullscreen`) and cannot let it outlive its viewer. `body.appMenuOpen` is added/removed synchronously and needs no such guard.

Skip behavior:

- Pointer/tap on the splash skips immediately.
- `Escape` skips immediately through the global keydown handler.
- `Enter` or Space skips when focus is on `#launchSplash`.
- A skipped splash cuts directly to `maybeShowLaunchShowcase()` without the fly animation.

Replay rules:

- The splash is cold-load only.
- `startNewConversation()` does not reset `launchSplashHasRun`; it only resets `launchShowcaseDismissed` and repopulates the launch showcase.
- Result/detail renders and history restores never replay the splash.

## OpenAI Key Dialog (VOICE-AGENT-277, demo only)

Present only when the page's `meta[name="byok-required"]` is `1` (the `/voice-demo/` container); on the owner instance the dialog is never opened and the menu has no key entry.

- **Trigger.** `requireOpenAIKey(retry)` with no stored key: Talk (`start()`, not on a reconnect), a typed question (`sendTextMessage()`, while the question is still in the field), a showcase question (`runShowcaseQuestion()`, before the showcase is dismissed, so Cancel leaves the home screen as it was), Look (`handleLookFile()`), and `sendTextChatMessage()`. The fetch wrapper also opens it when a paid route is called with no key, and on a 401 `openai_key_required` / `openai_key_refused` from the server (the stored key is then forgotten and the status says so).
- **States.** Empty field; checking (Save disabled, status "Checking the key with OpenAI"); refused or malformed (error status, dialog stays open, nothing stored); accepted (stored, dialog closes, the pending action runs once); accepted with missing models (warning status for 2.5 s, then closes and runs the action).
- **Storage.** The server keeps the key in an HttpOnly cookie that the page cannot read (since 1.19.0): a session cookie, 30 days with "Remember on this device". The page only tracks whether a key is there (`openAIKeyPresent`, seeded by `meta[name="openai-key-present"]`), and remembers in `localStorage` whether the box was ticked, never the key. A key left in browser storage by 1.18.x is handed to the server once and erased (`migrateStoredOpenAIKey()`). "Forget my key" appears only when a key is there.
- **Menu.** The drawer's index gets an *OpenAI key* entry (built in `setupOpenAIKeyDialog()`), which opens the dialog with no pending action, then *Google key* and *Anthropic key* entries (2026-12-15).
- **Google and Anthropic keys** (2026-12-15). The same dialog, with `keyDialogProvider` set to `google` or `anthropic` (`openProviderKeyDialog()`): texts from `providerKeyText()` (`provider_key` in `app/lang`), placeholder and "Get a key" link swapped to the provider's, submit to `POST google-key` / `anthropic-key` (`submitProviderKey()`), Forget to its `/forget`. Optional keys: no pending action, nothing blocked without them. Accepted: the dialog closes and Settings is redrawn. The fetch wrapper opens it on a 401 `provider_key_required`, on the first missing Google or Anthropic key, with a status sentence naming every missing provider (and "Embeddings need an OpenAI or a Google key" when the API says so). Presence is seeded by `meta[name="google-key-present"]` / `anthropic-key-present`; the "Remember" box state by `voiceAgent.<provider>KeyRemembered` in `localStorage`, never the key.
- **Language.** The page's, that of the browser (`openai_key` in `app/lang`).

## Launch Showcase

Element: `#launchShowcase`, a `<section>` created by `app.js` and inserted into `.panel` immediately after the status row (outside `#resultsPanel`, so it does not trigger compact results mode and the header/status stay visible).

Purpose: at launch, while there is no user query, fills the main content area with an auto-scrolling wall of suggested sample questions and their result previews.

Default state: `hidden`. Populated by `maybeShowLaunchShowcase()`, which runs after the cold-load splash handoff and again at the end of `startNewConversation()`.

Population and visibility:

- `maybeShowLaunchShowcase()` no-ops when `launchShowcaseDismissed` is true, when `resultsPanel.hidden === false`, or when `sessionRunning` or `textChatInFlight` is true.
- `loadLaunchShowcaseData()` owns the fetch for `GET /tool/samples?ui_language=...` (the page's language, since there is no user query to detect one from). It caches the response in `launchShowcaseData` until the page changes language and shares an in-flight `launchShowcaseLoadPromise` with both the splash preloader and the showcase renderer. On any failure it returns `null` and leaves the showcase hidden.
- If `launchShowcaseData` is already cached, `maybeShowLaunchShowcase()` renders and unhides `#launchShowcase` immediately. Otherwise it waits for `loadLaunchShowcaseData()` and renders after the data arrives if the no-op guards still pass.
- Content: a `.showcaseViewport` containing a few stacked `.showcaseLane` rows, each a flex scroll container holding `.showcaseGroup` blocks directly (there was an intermediate `.showcaseLaneTrack`; it only existed to carry the marquee's `transform` and was dropped once the auto-scroll moved to the lane's `scrollLeft` — see Hand gestures). Each group is a `.showcaseQuestion` chip (a button) followed inline by standard `.search-poster-card` cards (or a `.showcaseScalar` value for scalar previews). Each lane's groups are rendered twice so the marquee wraps seamlessly. Eligible samples (those whose `simulated_result` has renderable rows) are taken by `selectShowcaseSamples`, round-robined across top-level categories, then distributed across lanes round-robin.

The pool is sized to what the lanes actually show: `laneCount × SHOWCASE_SAMPLES_PER_LANE` (**12** distinct samples per lane, so 24 to 72 in total), **not** a flat 300 as before (VOICE-AGENT-098). The old wall put 100-300 groups in every lane once doubled — a `scrollWidth` of 140k-420k px and 900-2700 elements per lane — which is what made iOS drop a lane's first swipes for seconds while WebKit tiled that scroll layer, then run fine once built; `.detailVisualRail` (~5k px) always swiped instantly on the same device. The cap costs nothing visible: at ~72px/s a lane needs ~4 minutes to loop back to its first group, and a viewer sees 1-2 groups per lane in a 30s glance — the old wall built roughly 100× more DOM than it could ever show. `SHOWCASE_SAMPLES_PER_LANE` is the tuning knob; the `showcase_rendered` log event reports the resulting `scroll_width_max` so the trade-off can be judged on a measurement.
- The `.showcaseQuestion` chip uses `white-space: pre-line` with an 8-line clamp: short questions stay on one line, long questions wrap to multiple lines, and multi-line questions keep their newline breaks (carriage returns are normalized to `\n` in `buildShowcaseGroup`). The full text is always available via the chip's `title` tooltip.
- Row cap per group: all samples render up to 8 preview cards. **Image-query samples** — where the API sets `simulated_result.image_gallery` (the movie-posters / series-posters / person-portraits evaluation categories) — have rows that are the entity's `*_IMAGE` posters/portraits, so the group shows up to 8 posters/portraits instead of a single entity card (same 8-row cap; the `image_gallery` flag is not currently used by the front to change the cap).
- Showcase cards are **posters-only**: `.showcaseGroup .search-poster-card-text` is hidden so tiles stay uniform (no title truncation / uneven heights). Each card keeps its entity name as a `title` hover tooltip (set in `buildShowcaseGroup`), and imageless entities still show their name via the poster fallback tile inside the media. Titles stay visible on the same `.search-poster-card` outside the showcase (normal results).

Motion:

- `startShowcaseMarquee()` drives a continuous rightward `scrollLeft` on each lane via `requestAnimationFrame` (id stored in `launchShowcaseRaf`), wrapping after one copy's width, so cards enter from the right, cross the screen, and exit on the left. Lanes run at slightly different speeds, each carrying its sub-pixel remainder so rounding never slows it down. Each frame reads `scrollLeft` before writing it, so any scrolling the user did meanwhile is preserved.
- The marquee pauses on pointer hover over the viewport and while `document.hidden` is true.

Hand gestures (VOICE-AGENT-097):

- Every `.showcaseLane` is a **native horizontal scroll container** (`overflow-x: auto`) and is itself the flex container holding the groups — deliberately the same shape as `.detailVisualRail`, the one horizontal rail measured to swipe perfectly on iPad. This is why the motion is driven by `scrollLeft` rather than a `transform`: the lane must be something the browser can scroll. A swipe then scrolls the row with the platform's own momentum, and past/future questions can be browsed in both directions.
- The lane sets **`overscroll-behavior-x: contain`**. Without it a left-to-right swipe falls through to the page and Chrome/Edge navigate **back** in history (circled left arrow) instead of scrolling the row — observed on Windows before the fix. Same recipe as `.detailVisualRail`.
- **Clicks are unchanged by construction**: the browser does not fire a `click` after a scroll gesture, so a swipe never opens a question or a card, while a real tap still runs `runShowcaseQuestion()` / the card's detail request. No drag-vs-click threshold is hand-rolled.
- `bindShowcaseLaneGestures()` pauses the wall on `pointerdown` / `touchstart` / `touchmove` / `wheel` (`showcaseUserPaused`) and resumes `SHOWCASE_RESUME_DELAY_MS` (**5s**) after the *last* interaction — the timer is re-armed each time, so a second swipe is never cut short. Resuming continues from the current position; `document.hidden` still gates it.
- **Backward wrap**: `scrollLeft` cannot go below 0, so a user swiping back to the very start would hit a hard wall. On reaching 0 during a gesture, the lane jumps forward exactly one copy — the two copies are identical, so the seam is invisible and the past keeps unrolling. It is gated on an active gesture because the forward wrap lands at ~0; ungated, the two would ping-pong every frame. The auto-scroll only moves forward, so it never needs that branch.
- Under `prefers-reduced-motion: reduce` the auto-scroll never starts, but the lanes stay hand-scrollable (the `overflow-x: auto` is not conditional any more) and the gesture bindings still apply.
- Lane scrollbars are hidden (`scrollbar-width: none` + `::-webkit-scrollbar`): the wall is a teaser, and a scrollbar under each row would be noise.
- The viewport's soft left/right edge fade is painted by `.showcaseViewport::before` / `::after` gradient overlays (`pointer-events: none`), **not** by a `mask-image` on the viewport. A mask on the lanes' parent makes WebKit scroll badly inside it: on iPad (Safari *and* Chrome, both WebKit) a lane needed several swipes over several seconds before it moved, while every Windows browser was fine and `.detailVisualRail` — which has no masked ancestor — scrolled fine on the same iPad. The overlays sit on the flat `--bg-secondary` panel, so the fade looks the same.
- The splash handoff can pass `animate: true`, which briefly applies `.launchShowcase.isEntering` so the showcase fades in beneath the title handoff.
- Under `prefers-reduced-motion: reduce`, `startShowcaseMarquee()` returns without animating and each lane becomes `overflow-x: auto` (static, manually scrollable).

Interaction and dismissal:

- Clicking a `.showcaseQuestion` calls `runShowcaseQuestion()`, which dismisses the showcase, sets `questionInput.value`, and calls `submitQuestion()` — running it as a normal typed query. Clicking a poster card opens that entity's detail page like any result card.
- `dismissLaunchShowcase()` cancels the animation frame, sets `launchShowcaseDismissed = true`, and hides/empties the section. It is called on the first non-empty `questionInput` input event, on `start()` (voice session), and at the top of `renderText2SqlResult()`, `renderEntityDetailOutput()`, and `showRecordDetail()`.
- Once dismissed, the showcase stays hidden for the rest of the session. `startNewConversation()` resets `launchShowcaseDismissed` to false and calls `maybeShowLaunchShowcase()` again, so the full reset returns to the launch state with the showcase. If samples were already loaded earlier in the page lifetime, this uses the cached sample data and renders immediately.

## Answer And Results Panel

Element: `#resultsPanel`

Children:

- `#resultsContent`
- `#resultsLoader`
- `#loadMoreButton`
- `#resultsEnd`

Purpose: hosts text2sql answers, result cards, entity detail pages, loading placeholders, pagination state, and errors.

Default state:

- `hidden`.
- Empty `#resultsContent`.
- Loader hidden.
- Load more button hidden.
- End marker hidden.

Global results-mode effect:

- A `MutationObserver` watches the `hidden` attribute on `#resultsPanel`.
- When the results panel becomes visible, `.panel.resultsMode` is added.
- When the results panel becomes hidden, `.panel.resultsMode` is removed.
- Results mode hides the app header and status row.

### Loading Search Results

`setLoadingResults(query, uiLanguage, { imageUrl, question })` paints the waiting screen. It is called in three places:

- when the Realtime model calls `query_text2sql` (question shown: the model's `query`);
- when a picture turn starts on the voice path (`sendLookVoiceTurn`), with the photo and the user's words;
- on the typed path (`sendTextChatMessage`, VOICE-AGENT-186), only when the turn is a photo turn (the armed photo) or when `#resultsPanel` is hidden. Any other typed question leaves the answer on screen, because `/text-chat` may answer it from context without searching.

It:

- marks the conversation active
- shows `#resultsPanel`
- clears previous results
- hides loader, Load more, and end marker
- clears current pagination state
- resets loading flags
- renders one `.pendingTurn` block

The waiting screen (VOICE-AGENT-186):

- `.pendingTurnImage`: the attached photo in large (same sizing as the full-size view), on picture turns only.
- `.pendingTurnQuestion`: the question in large type, when there are words.
- `.pendingTurnStatus`: `Reading the photo…` on a picture turn, `Searching…` otherwise.
- A picture turn always repaints, even when its words match the search on screen (a second wordless photo would otherwise keep the first one's answer).
- It lives inside `#resultsContent`, so any render (result, failure, detail) replaces it. The full-size view opened by clicking the thumbnail (`openLookAttachmentViewer`) lives on `document.body` and is not touched by renders: if the user opened it, it stays when the result arrives.
- Typed path exit: when the turn ends and the waiting screen is still the only content (text-only answer, `/text-chat` error), `dismissPendingTurn()` removes it and hides `#resultsPanel`.
- Typed path failure guard: once the waiting screen is painted, `searchFailedWithNothingToShow()` gets `hadContent: false`, so a failed search renders its sentence instead of leaving the waiting screen orphaned.
- Voice path exit (VOICE-AGENT-290): the waiting screen wipes the page before the search has answered, so `setLoadingResults()` keeps that page (`pageBehindPendingTurn`: the DOM nodes, the search and detail state, the scroll offset) and `restorePageBehindPendingTurn()` puts it back when VOICE-AGENT-185 withholds a failed search. Before 2.3.3 `Searching…` stayed up until the model's next tool call, for good when the model answered from its context. A second search started before the first has answered keeps the first one's page.

Repeated render stability:

- Full search, record-detail, and entity-detail renders compute a lightweight page-view signature before clearing `#resultsContent`.
- If a newly requested search/detail view has the same signature as the currently rendered view, the app keeps the existing DOM in place instead of clearing and rebuilding it.
- `setLoadingResults()` and `setLoadingEntityDetail()` also preserve the current view when the pending request targets the same visible search or entity detail.
- Search signatures include the query, language, page/hash, answer/error text, and stable visible row/card identity.
- Detail signatures include the detail tool/entity, stable entity key, language, error/empty state, and render-relevant detail data excluding non-rendered `wikipedia_content`.
- Loading a different search/detail, appending a pagination page, opening a different record, or starting a new conversation resets or updates the signature normally.

Failed search, no repaint (VOICE-AGENT-142, extended to voice by VOICE-AGENT-185):

- When a `query_text2sql` result's `diagnostic.reason` is a failure (`no_sql`, `sql_error`, `entity_unresolved`, `ambiguous`, `transient`, `clarification_needed`, `unanswerable_question`, `sql_timeout`, `unknown`) and it returned no rows, `renderText2SqlResult()` is **not** called: `#resultsContent` keeps whatever it was showing (a season sheet, an entity detail, a previous result page) and the answer arrives through the subtitle caption or the spoken reply only.
- `ok` and `empty_result` render normally. `empty_result` is a real answer to a real query ("no film matches") and must be shown; a failure never represented the question, so it has nothing to show.
- **Both paths, since VOICE-AGENT-185.** VOICE-AGENT-142 had applied this to the typed path only, reasoning that on the typed path the server pre-executes a search per message whereas in voice the model chooses to search, so a voice failure was meaningful. Measured on 2026-09-22, the model chooses wrong in a recognisable way: a follow-up naming no entity ("who are the actors?") goes to the search, fails, and wipes the film the user was looking at for the three seconds it takes the model to re-route to the detail tool. The model still receives the full output and its diagnostic, so nothing changes for grounding or recovery.
- The guard does not apply when there was nothing on screen to preserve: on a cold start the failure renders its answer block as before, otherwise a first failed question would leave a blank panel and no word at all. The typed path reads `#resultsPanel.hidden` at decision time; the voice path cannot, because `setLoadingResults()` has already unhidden the panel at tool-call start (VOICE-AGENT-146), so it captures the answer **before** that wipe and passes it to the guard.
- Each skip emits a `forced_search_render_skipped` log entry (`source` (`voice` or `text`), `restored` on the voice path (the page was put back), `reason`, `result_count`, `error`, and `forced` on the typed path), so a log harvest can tell a deliberately preserved screen from one that failed to update, and can read the upstream error that was withheld.

Failure sentences (VOICE-AGENT-185):

- When a failed search **is** rendered, the engine's own error string is never what the user reads. The answer line shows the API's `answer` when it composed one, which on a subject-less question is the useful sentence ("Could you please specify the movie or series you are referring to?"); otherwise `SEARCH_FAILURE_SENTENCES` maps the `diagnostic.reason` to a plain sentence.
- The `.errorText` paragraph is skipped entirely when it would repeat the answer line, which is the usual case.
- The raw upstream string keeps two homes, neither of them the default view: the collapsed query-details disclosure (`▶`, beside the justification and the SQL) and `logs/client-*.log`. It reached a user's screen verbatim on 2026-09-22, which is what this rule exists to stop.

### Text2SQL Answer Block

Created by `renderText2SqlResult()` for search output.

Element: `.answerBlock`

Content:

- `.answerText`: answer text from `output.answer`, `upstream.answer`, or `Results for: {query}`.
- optional `.errorText`: rendered if `output.error` or `upstream.error` exists.
- optional `.t2sCaption` (VOICE-AGENT-248): the summary line, right under `.answerText`, built by `text2SqlSummaryLine()` from `upstream.summary_facts` in the UI language (count, order, one extremum: "Three films in collection order; the longest is The Return of the King, 3 h 21."). Present only on a result drawn through the view host below; hidden when the line is empty (no `summary_facts`, or the form on screen is an entity page, a number card or a stat strip). The view body points at it with `aria-describedby`.
- optional `.queryDetailsToggle`: rendered only when at least one query-detail string exists.
- global `#queryDetailsDock`: inserted after the answer block when a toggle exists.

Detail calls in the turn of a search (2026-11-14, `detailCallKeepsSearchOnScreen()`): a detail tool call (`get_movie_detail`, `get_series_detail`, `get_person_detail` and every other `get_*_detail`) made in the same user turn as a search keeps that search's result on screen, on the text path and the voice path alike, when the search drew two rows or more and the call was the model's own (not forced by the server), or when the search drew one record and the call asks for that same record. The detail still goes to the model and the retained context; the waiting screen is not painted and `detail_render_skipped` is logged (`reason` `multi_row_result_on_screen` or `same_record_on_screen`). A user turn is a spoken commit, a typed message on either path or a typed photo turn (`userTurnSerial`). A tap on a card, and a turn whose only call is a detail, open the page as before.

Result bar and feedback thumbs (`.t2sResultBar`, built by `buildResultFeedbackRow()`; compact since 2026-11-14, the same on t2s-front):

- Place: the bar is the row of the view chips. It sits under the answer block (after `#queryDetailsDock`); when the result is drawn through a view host, the host takes it as its first child and the chips group `.t2sViewChips` goes into it, before the thumbs. A result with no chips (one representation, a record page, an error or an empty result) gets the same bar with the thumbs alone, right-aligned, where the chips would be.
- Present once per search: built only when the answer block is built for a new search (`append` false). On a one-row result the record page is drawn under the bar, so the pair sits above that page; a detail call of the same turn for that same record (the model or the server looking it up again) leaves the page and its pair as they are (`detailCallKeepsSearchOnScreen()`), while a page opened by a tap on a card or by a detail tool alone carries no pair, there being no search to rate. A Load more page and a view chip switch never rebuild the answer block, so they never add a second pair. Also present on an error or an empty result. Absent when the output carries no upstream body or no question.
- Content: `.resultFeedback`, a `role="group"` whose `aria-label` is the question "Was this result right?" / "Ce résultat est-il juste ?" (not shown), with a 👍 and a 👎 round button the height of a chip (36 px) (`aria-pressed`, `aria-label` "Yes, this result is right" / "No, this result is wrong") and `span.resultFeedbackStatus` (`role="status"`, `aria-live="polite"`, hidden while empty) beside them; then `.resultFeedbackPanel` on its own line under the row, hidden at rest, holding `form.resultFeedbackForm` (one-line `input.resultFeedbackComment`, `Send`, `Skip`) and `p.resultFeedbackError`. Labels are in the result's language, taken when the bar is built.
- Idle: both thumbs `aria-pressed="false"`, panel hidden, status empty. No visible text besides the chips and the two thumbs.
- Choosing: a click on a thumb presses it (the other is released), clears the status and the error and opens the panel under the row. With a fine pointer the caret goes to the comment field; on a touch screen it does not, so the keyboard does not cover the result.
- Sending: `Send` or Enter posts the vote with the trimmed comment, `Skip` or Escape posts it without one, to `POST /feedback` (README, "Result Feedback"). Buttons and field are disabled and the status beside the thumbs reads "Sending…".
- Recorded: panel hidden and form emptied, the chosen thumb stays pressed, the status beside the thumbs reads "Thanks" / "Merci"; after 👎 the note that the answer will be recomputed next time is in the status's hover title and read out (`.srOnly`), not printed. The vote is remembered for the page's lifetime by request id (else question hash and question), so Back to the same search shows it pressed with its thanks.
- Failed: the panel stays open with the comment kept and `.resultFeedbackError` asks to try again; Send retries.
- Changing: a click on the other thumb reopens the form with that choice and posts a new vote. A click on the thumb already recorded does nothing.
- Layout: one row, always, 36 px high. The chips group takes the width the thumbs leave (`flex: 1 1 0`, `contain: inline-size`), never wraps, and scrolls sideways inside itself when its chips do not fit (scrollbar hidden; class `hasMoreRight` draws a fade at its right edge while chips are hidden there; the active chip is brought into view by `revealActiveText2SqlChip()`, which moves the row's own `scrollLeft`, never the page). In the bar the chips drop the global `button` floor (36 px high, no 96 px minimum). The thumbs group is `flex: none` at the right end; the comment panel is the only part that goes to a line of its own, under the row. At 390 px no page-level scroll; `.t2sViewHost` has `min-width: 0`, so a wide table scrolls inside `.t2sTableWrap` instead of widening the page. A chip switch redraws the view body only, so the bar and its pressed thumb stay. The global `button` rule is reset on the thumbs, Send and Skip. The comment field is 16 px so iOS Safari does not zoom on focus.

Query details content is assembled from:

- upstream justification
- SQL query
- total processing time

Query details toggle states:

- Closed: `aria-expanded="false"`, right-pointing triangle text.
- Open: `aria-expanded="true"`, up-pointing triangle text.
- Opening one toggle closes all other query details toggles.
- Closing hides and clears `#queryDetailsDock`.

### Search Result Cards

For multi-row text2sql results:

- Results render inside `.search-poster-results`.
- Cards render inside `.search-poster-card-grid`.
- Supported entity rows become poster/result cards.
- Supported entity IDs include `ID_MOVIE`, `ID_SERIE`, composite season keys (`ID_SERIE` plus `SEASON_NUMBER` on an `ID_SEASON` row), composite episode keys (`ID_SERIE`, `SEASON_NUMBER`, and `EPISODE_NUMBER` on an `ID_EPISODE` row), `ID_PERSON`, `ID_COMPANY`, `ID_NETWORK`, `ID_T2S_COLLECTION`, `ID_TOPIC`, `ID_T2S_LIST`, `ID_MOVEMENT`, `ID_TECHNICAL`, `ID_GROUP`, `ID_DEATH`, `ID_AWARD`, `ID_NOMINATION`, and `ID_LOCATION`.
- **A location row is named by `LOCATION_NAME`, and that is load-bearing.** While locations were read from `T_WC_T2S_ITEM` their label was `ITEM_LABEL`, which is what the card-spec name chain listed. API 1.1.19 gave them their own table and renamed the column, so the chain stopped naming them: with no name and no image (locations carry neither `POSTER_PATH` nor `WIKIPEDIA_IMAGE_PATH` today), `cardSpecFromRecord()` returned `null` and every place fell through to the aggregate renderer, printing its raw columns including `Id Location`. The lesson generalizes past locations: in that chain, a renamed label column does not fail loudly, it silently downgrades the card.
- Aggregate rows become aggregate cards.
- Company and network cards asynchronously upgrade their visual to the padded 2:3 logo master (`applySyntheticLogo()`): the deterministic master URL is probed off-screen and swapped in only on a successful load, so the raw TMDb logo — or the text fallback tile when the row has no `LOGO_PATH` — remains until the master exists. No layout shift occurs; only the `img` src (or fallback replacement) changes.
- If no displayable rows exist, the grid shows `No displayable rows.`
- Every card gets an internal `data-result-index` attribute matching its 1-based position in the current grid.
- Supported poster/detail cards also store normalized title text and normalized year tokens from their visible subtitle for spoken-card matching; those values are not displayed as badges.
- When assistant subtitles or Realtime output-audio transcript deltas reference a visible card by number, simple ordinal word, visible card title, or title plus year/subtitle, `setActiveSpokenCard()` adds `.isSpokenActive` to the matching card and removes that class from the previous card.
- While a card is active, its container (search grid, or a detail rail in page mode) gets `.hasSpokenActive`; inactive sibling cards in that container are dimmed and the active card receives a cyan outline/glow (an inset cyan ring on detail rail cards, which are `overflow: hidden`).
- The same spoken-card highlight also applies on **entity detail pages** (VOICE-AGENT-085): rail cards built by `buildDetailVisualCard()` (recommendations, similar, whole-collection, cast/crew, seasons, episodes…) each receive a page-scoped `data-result-index` plus the same normalized title/year match data, so when the assistant names one — e.g. a recommendation from the Recommend rail — it lights up exactly as a search result card does. Highlight only, no auto-scroll. Detail cards and search cards never coexist in `#resultsContent`, so one shared selector drives the count, matcher, and highlight in both modes. `currentVisibleResultCards()` / the `focus_result_card` structured path stay search-only (no large cast lists are sent to the model).
- The active card is **not** auto-scrolled into view: the highlight (`.isSpokenActive` outline/glow) alone conveys which card is being discussed, so the page does not jump under the user mid-read (VOICE-AGENT-065). Manual scrolling is unaffected.
- Subtitle chunks without a fresh card reference keep the current highlight until another card is referenced or subtitle playback ends.
- Realtime `focus_result_card` tool calls highlight the requested visible card immediately when structured card focus is active. Realtime output-audio transcript deltas and final transcripts still enqueue fallback card-reference cues; the app starts playing those cues when `output_audio_buffer.started` arrives, estimating their timing from the reference position in the transcript so the UI does not jump to the final card before audio playback reaches it.
- The spoken-card highlight is cleared when subtitle playback ends, audio output stops, a new Realtime response starts, results are replaced, or the conversation is cleared.

### Result Views And Override Chips (VOICE-AGENT-246, -247, -249 to -251, phase 2 lot B)

When the API hint (`upstream.representation`, FASTAPI-TEXT2SQL-349/-354, phase 2 lots A to C, phase 3 lots A to C and E) names a form the user may switch, `card-grid`, `value-cards`, `ranked-bars`, `table`, `timeline`, `sequence-strip`, `trend-columns`, `compare-cards`, `fact-card`, `verdict`, `histogram`, `share-bar`, `flag-list`, `scatter`, `map`, `hierarchy`, `chain` or `cover-flow`, and the result has rows (one row in a grid form or a cover flow stays the detail sheet; a `verdict` needs none, its No stands on an empty result), `renderText2SqlResult()` draws it into a view host instead of the bare grid:

- `.t2sViewHost` holds an optional `.t2sViewChips` row (`role="group"`) and the `.t2sViewBody` the form is drawn in (`data-representation` names it).
- **Chips** are the switchable values of `upstream.representation_options`, in the API's order, shown only when at least two remain and the API default is itself switchable: never on an entity page, a number card or a stat strip, and never on an API without the field. Labels follow the UI language (Values / Posters / Ranking / Table / Timeline / In order / Columns / Side by side / Fact / Yes / No / Histogram / Shares / Flags / Scatter / Map / Groups / Lineage / Cover flow, Valeurs / Affiches / Classement / Tableau / Frise / Dans l'ordre / Colonnes / Côte à côte / Fait / Oui / Non / Histogramme / Parts / Drapeaux / Nuage de points / Carte / Groupes / Filiation / Défilement). The active chip carries `aria-pressed="true"`. A fact card or a verdict keeps chips even on one row (`Fact` / `Table`, `Yes / No` / `Table`): the entity page and the number card listed beside them are not chips. An empty result offers no chip.
- **Clicking a chip** re-renders the rows already on hand into `.t2sViewBody` (no API call, no history entry, no scroll reset), clears the spoken-card highlight, updates the caption, and stores the choice in `t2sPreferredRepresentation`.
- **The choice lasts for the conversation**: a later result whose chips include it opens in it. `startNewConversation()` resets it; `clearConversationUi()` (also run on a reconnect) keeps it but drops the view state `t2sView`. A page reload returns to the API default.
- **Value cards** (`value-cards`): the poster grid, order kept, with `.t2sCardValues` under each title: the first `focus` column (every focus column on a comparison, up to three), else the `ordered` metric, else the first metric, formatted short by `formatCardValue()` ("2 h 18", "$150M", a year for a date column). A row with no value, or a zero that means unknown, shows nothing.
- **Ranking** (`ranked-bars`): with 12 rows or fewer, all with a poster, the numbered poster row (`.t2sRankBadge` on each card, then the bar and the value); otherwise horizontal bars with text labels. The metric is `pickBarMetric()`: `ordered`, else `focus`, else the first metric.
- **Timeline** (`timeline`, VOICE-AGENT-249): the rows on a horizontal year axis by the first `focus` date column (`text2SqlTimelineModel()`), a small poster and the title per mark, the rows of one year stacked upwards in date order, the gap between two year slots proportional to the years between them with a floor so posters never overlap. The axis scrolls horizontally inside `.t2sTimeline` (focusable, `role="region"`), never the page. Rows with no date are listed under "No date" / "Sans date". Each mark is a `.search-poster-card` that opens the detail sheet (click, Enter, Space).
- **In order** (`sequence-strip`, VOICE-AGENT-249): the numbered poster row of the rankings (`.t2sRankBadge`) with the year of the first date column (the ordered one first) under each poster; numbering runs over every row on hand. It is one horizontal row (`.t2sSequenceStrip`: 160 px cards, 136 px at 520 px wide and below) that scrolls inside its own frame with a snap point per card, never wraps, and never gives the page a horizontal scroll.
- **Columns** (`trend-columns`, VOICE-AGENT-249): one vertical column per period, in row order, height from `summary_facts.value_column` (else the focus metric), value formatted short by unit; a decade reads "1980s" / "années 1980". Every column has a `title` and an `aria-label` ("1980s: 11"); the values are printed above the columns when there are 12 or fewer, else only the largest; the largest column is drawn in the accent colour. Scrolls inside `.t2sTrend` like the timeline.
- **Table links** (`table`, VOICE-AGENT-251): the label cell (the `label` column, else the first `*_TITLE` / `*_NAME`) is a `.t2sTableLink` button that opens the row's entity sheet; another title or name column whose id sits beside it under the evident name (`PERSON_NAME` with `ID_PERSON`, `COLLECTION_NAME` with `ID_T2S_COLLECTION`, `CONTENT_TITLE` with `ID_CONTENT` and `CONTENT_TYPE`) opens its own entity. Only entities `detailRequestFromRecord()` can open are linked.
- **Side by side** (`compare-cards`, phase 2 lot B, `renderCompareCards()`): two to four entities in a grid of their own (`.t2sCompare`), poster or face, title and year, and under each card the compared quantities, the columns of `summary_facts.winners` (at most two; `text2SqlCompareModel()`), formatted short by unit, a date column as its year or its full date. The winner of each quantity gets an outline on its card and a text pill on its line (`Top`, `Lowest`, `First`, `Last` / `En tête`, `Minimum`, `En premier`, `En dernier`), never colour alone; a tie marks no card and puts `Tie` / `Égalité` on every card. Up to four cards in one row on a wide screen; at 520 px wide and below, four cards go two by two (three stay in one row), so every card and its mark are on screen at once with no horizontal scroll. Each card opens its entity (click, Enter, Space) and carries an `aria-label` with its values and mark.
- **Fact** (`fact-card`, phase 2 lot B, `renderFactCard()`): the entity of `summary_facts.fact` (poster or face, title, year) beside the one value asked for, named (`Runtime`) and large (`3 h 48`), with the full unit form under it when it says more (`228 min · 3 h 48`, `$2,923,706,026`); a full date reads "28 May 1958" / "28 mai 1958". The other rows (homonyms of the title) follow under "11 other titles with this name" / "11 autres titres portent ce nom" in a small scrolling row (the sequence strip's frame), each with its year and opening its own sheet. A missing value reads "Not in the database" / "Absent de la base".
- **Yes / No** (`verdict`, phase 2 lot B, `renderVerdict()`): "Yes" or "No" ("Oui" / "Non") large in `.t2sVerdict`, with a check or a cross glyph, then the evidence drawn by the renderer of the next entry of `representation_options`: the detail sheet (`renderSingleRecordResult()`, which fetches the entity as the single-record path does), the poster grid, or the number card; nothing for an empty result, which reads "Nothing in the database matches this question." under the No. Never "false": an empty result cannot tell "it is not so" from "the database does not have it".
- **Histogram** (`histogram`, phase 2 lot C, `renderHistogram()`): one column per bin of `summary_facts.histogram`, in bin order, the columns touching; an empty bin the API filled in keeps its slot with a dashed baseline. The count is printed over each column up to twelve bins, over the peak always; every column has its range and count as its accessible name ("120 to 149 min: 5"). The axis title names the quantity, its unit and the bin width ("Runtime (min), bins of 30 min"); a long axis scrolls inside its box.
- **Shares** (`share-bar`, phase 2 lot C, `renderShareBar()`): one 100% bar, a segment per part in the API's order, the percentage written on every segment of 12% or more; the legend below lists every part with its swatch, its label, its count and its percentage (the numbers never rest on the colour). `GENDER` codes read women / men / non-binary / not set; one share alone is the part and the rest, the rest striped.
- **Drill-down** (histogram, trend columns, shares): a bucket that holds rows (a non-empty bin, a column, a part other than one share alone or its rest) asks a follow-up question built from the original question and the bucket ("Among the items counted in \"...\", list those whose number of seasons is 3."), through `askText2SqlFollowUp()`: the same Live path as a typed question with words; the conversation shows the question and the agent answers it. The column of a histogram or a trend is a `button.t2sDrill` named by its range, its count and the question; a share part asks it from its segment (mouse) and its legend name, or its numbers when the row opens an entity sheet. Wording and rules are those of t2s-front (contract in fastapi-text2sql's README).
- **Pie** (`share-bar` with `summary_facts.share.shape == "pie"`, `renderSharePie()`): the parts as an SVG ring from the top, clockwise, in the order and hues of the bar, beside the same legend (above it on a phone); an arc asks the part's follow-up. Any other shape draws the bar.
- **Flags** (`flag-list`, phase 2 lot C, `renderFlagList()`): one row per country, the flag, the name in the UI language (the place's own name when it is not the country's: England), and the count with a thin bar when the rows carry one. The flag shows as its ISO code in a small badge unless a canvas test finds that this browser draws flag emoji (not on Windows); a location row opens its sheet.
- **Scatter** (`scatter`, phase 3 lot A, `renderScatter()`): one dot per point of `summary_facts.scatter`, x across and y up, no chart library: the grid is an SVG stretched over the plot (non-scaling strokes), the dots and the tick labels are HTML placed by percentage, so the text keeps its size from 390 px to a desktop (plot 260 px high, 340 px from 700 px wide). Axis titles name the quantity and its unit ("Budget ($)", "IMDb votes (log scale)" / "Votes IMDb (échelle log)"); four to six round ticks in the unit's short form (`$500M`, `1K`, `1940`). Each dot is a 24 px button around a 10 px mark with its title and both values as its name; the first tap (or Enter) shows the title, the poster and both values under the plot, a second tap on the same dot (or the title under the plot) opens the entity sheet. The highest point is ringed and shown first; the selected dot grows and gets an outline, so nothing reads from colour alone. Close points overlap and the later one takes the tap: the visually hidden table (title, x, y) and the Table chip list every point. Load more adds rows to the table and the cards, not points: the plot is the API's first page.
- **Map** (`map`, phase 3 lot B, `renderMap()`): the countries of `summary_facts.countries` shaded on a world outline (`static/world-110m.json`, fetched once on the first map with the page's cache key and kept; while it loads the host says "Loading the map...", and if it fails the flag list is drawn instead). With a count, five tones of the accent hue, dim to bright, from the API's steps (`summary_facts.map.steps`) and a legend of the steps with their numbers under the map; without one, a single tone and no legend. Countries too small to see (Singapore, Hong Kong, Malta...) are HTML dots of 10 px in a 22 px button laid over the map by percentage. Hovering, focusing or tapping a country or a dot outlines it and writes its name and count in the line under the map (`aria-live`); before that the line says what a tap does. Rows the outline has no place for (a dissolved state such as the Soviet Union, a place that is not a country) are listed under the legend ("Not on the map: Soviet Union (3)."). A visually hidden table lists every country with its count, and the Flags chip shows the list. No page-level horizontal scroll at 390 px: the SVG takes the width of the panel (at most 960 px).
- **Map of places** (`map` with `summary_facts.places`, phase 3 lot D, `renderMap()` hands over to `renderPlaceMap()`): the places of the answer on the same outline, cropped to a frame around them (`text2SqlPlaceMapModel()`: their box grown by 30% plus a margin, at least a small region, never wider than the world; a single place shows its surroundings), the sea a shade lighter than the page. A point (a city, a site) is a 22 px numbered accent disc; a country or a region is a 34 px dashed ring with its number in a badge, so it never reads as a point. The numbers follow the row order. Marks of one kind closer than 5.5% of the map's width share one mark, placed at the first and labelled "1+3" (a pill, or a wider ring), so places of one city never hide each other. Hovering, focusing or tapping a mark outlines it, highlights the line of every place it holds in the list and writes "1. London · City" (or "1. Paris, 3. Porte des Lilas, ..." for a group) in the line under the map (`aria-live`); hovering or focusing a line of the list highlights its mark. Before that the line says what a tap does. Under it, the numbered list (number, name, type), each name opening the place as its poster card does; then the places with no position ("Not on the map: Neo-Tokyo (a fictional place), Studio lot (no coordinates).") and a visually hidden table of every place (place, type, on the map or why not). The caption is the map's own sentence ("Five places on the map: London, Spain, Morocco and two more."). Without the outline the poster cards are drawn. Marks keep their size at any width; overlapping numbers are left as they are when places coincide; no page-level horizontal scroll at 390 px (the frame takes the panel width, at most 760 px).
- **Zoom on the map of places** (VOICE-AGENT-269, feedback #13): three buttons in the top right corner, + (one step doubles the zoom), − and ↺ (back to the whole view), disabled when they would do nothing; pinch with two fingers, Ctrl + wheel (a trackpad pinch), drag with one finger or the mouse once zoomed (a vertical swipe still scrolls the page at the whole view). A tap on a shared mark ("1+3") frames its places, so they split into their own discs. + keeps its centre unless no place would stay in view; it then centres on the place with the most others close by (Paris rather than an empty field between Paris and Cologne). The outline has no detail inside a country: a zoom spreads the marks apart on plain land, it never shows streets. The groups are recomputed at every view; the list under the map does not change. The voice tool `zoom_map` does the same on request ("zoom in on Paris" frames Paris with its close neighbours; in, out, fit, whole) and answers with the marks now on screen. A tap on a single mark opens the place page, as its name in the list does; a shared mark zooms instead.
- **Groups** (`hierarchy`, phase 3 lot C, `renderHierarchy()`): the rows under their groups, as `summary_facts.hierarchy` gives them (outer groups in the API's order, a third level nested, the leaves in row order). One section per outer group, an `h3` with the group's name and its count (the name opens the group's sheet when the level has an id, a collection), a third level as `h4` sections inside it, then the leaves as compact rows in a grid of columns (one column at 390 px): a 36 x 54 poster or face when the leaf is the row's own entity (none for a film listed beside its collection), the title, the year of a film or a series; each row opens its sheet like a card. No collapsing and no script; a group with no name reads Other / Autres. Caption and spoken line from the facts: "Six films in two trilogies, three in each." / "37 films en douze collections ; la plus grande, The Avengers Collection, en compte six.", with "(five in more than one)" when a leaf sits under several groups. Load more adds rows to the table and the cards, not leaves to the groups.
- **Lineage** (`chain`, phase 3 lot E, `renderChain()`): the works of a remake and adaptation lineage as `summary_facts.chain` gives them (the API's lineage walk; the rows are not read). An ordered list of generations, oldest first, left to right on a desktop with an arrow between them (the row scrolls inside its box when wider than the panel), top to bottom under 600 px; the works of one generation stacked (a fork: one source, several works). Each work is a card: a 48 x 72 poster (a source work's Wikipedia image), a badge (Film / Series / Book / Comic / Play / Game / Tale / Work, Film / Série / Livre / BD / Pièce / Jeu / Conte / Œuvre), the title, the year, and one line per link into it ("Remake of A Star Is Born (1937)", "Adapted from Red Harvest" / "Remake du Garde du corps", "Adaptation de La Moisson rouge"; a link that closes a loop in the data says so); the work asked about is outlined and badged "Starting point" / "Point de départ"; each card opens its sheet. Caption and spoken line from the facts: "Three works from Red Harvest (1927) to Last Man Standing (1996); Last Man Standing remakes Yojimbo." / "Trois œuvres, de La Moisson rouge (1927) à Dernier recours (1996) ; Dernier recours est un remake du Garde du corps.". "as a lineage" / "en filiation" asks for it (view `lineage`).
- **Cover flow** (`cover-flow`, 2026-11-14, `renderCoverFlow()`): the card grid's own cards (`appendText2SqlRowCard()`, the same records, order, pictures and placeholders) as a poster carousel in a stage that clips its overflow (`perspective: 1000px`, height 1.8 card widths; a card is 150 px wide on a phone, 210 px on a desktop, poster only). The centre card faces front at full size; the card at k places to its side is turned 60 degrees towards it, scaled 0.85, shifted by 0.66 plus 0.3 per further place of a card width, and stacked under its nearer neighbours; beyond four on a side the cards are hidden (`visibility: hidden`, still in the DOM). Under the stage: the centre card's title and subtitle, then Previous / Next (`Précédent` / `Suivant`, disabled at the ends, no wrap-around) around the counter "3 / 41" (`aria-live="polite"`). The stage is a focusable region (`aria-roledescription` "carousel" / "carrousel", labelled with the caption): Left / Right move by one, Home / End go to the ends; a horizontal drag over 40 px moves one card, one more per half card width; a horizontal wheel moves one card per 60 px. A tap on a side card brings it to the centre; a tap on the centre card opens the record as in the grid. It starts on the first record; a page appended by Load more redraws it at the same card. Pictures load for the visible cards and one more on each side (the centre and its neighbours eagerly), never more than the grid. Transitions 350 ms, none under `prefers-reduced-motion`. Caption and spoken line are the card grid's, word for word. Fewer than two rows with a picture: the card grid is drawn. No page-level horizontal scroll at 390 px. "as a carousel" / "en carrousel" asks for it (view `cover-flow`).
- **A remembered choice never hides an answer**: `fact-card` and `verdict` always open as such, even when the conversation's preferred form (say `table`) is offered beside them; a chip on that result still switches it, and becomes the preference as usual.
- **A form named in the question beats the remembered choice**: when the API's `intent.requested_view` is set ("on a map", "plot the budget against the box office", "grouped by actor", "as a lineage"), the result opens in the API's default, even when the preferred form (say `cover-flow`) is offered beside it. The preference itself is kept for the later results that name no form; a chip still switches and becomes the preference.
- **Asking for a view** (VOICE-AGENT-250): "show it as a table", "en tableau", "as a chart", "with the posters", "en frise". Typed, with no voice session, a message that is only a view request (`text2SqlRequestedView()`: a phrase of `representation_request_phrases` plus filler words of `lexicons.json`, two words at least) is answered in the browser before `/text-chat`: the view is switched exactly as a chip click (`applyRequestedRepresentation()`), the choice becomes the preference, and a short sentence goes to the subtitle lane and the retained context ("Here it is as a table." / "Voici le résultat en tableau."). "Side by side" / "côte à côte" / "compare them" asks for `compare-cards`, and "as cards" leaves compare cards or a fact card as they are (both already are cards). When the result does not offer the form, the view stays and the sentence names the available views. Spoken (or typed into a live voice session), the model calls `show_results_as` and confirms or refuses aloud. With no switchable result on screen the typed message takes the ordinary path.
- **Load more** on a view: rows are added to `t2sView.rows`; a grid form appends cards (with their values), every other form (bars, table, timeline, in order, columns, side by side, fact, yes / no) is redrawn with every row so far. The caption of a timeline or a sequence is recounted over every row so far (`text2SqlViewSummaryLine()`) and says "the first N" only while another page may follow (`t2sView.moreNow`); the other forms keep the sentence of the first page. t2s-front does the same on its search page.
- Compact results mode and the spoken-card focus are unchanged: grid and poster-row cards are ordinary `.search-poster-card` elements with `data-result-index`.

Without the hint (older API, cached state) none of this appears and the result is drawn as before.

### Realtime Spoken-Answer Highlight Sync

Purpose: keep search-result card highlighting close to the audible Realtime answer without letting final transcript events jump the UI ahead of speech playback.

Important limitation:

- The Realtime events used here do not provide per-word audio timestamps to the client.
- The sync is therefore paced from transcript text position and audio playback start, not sample-accurate audio timing.
- This is different from subtitles: subtitle-card highlighting is exact to the displayed subtitle chunk because `showNextSubtitle()` applies the highlight when the chunk appears.

Realtime input events:

- `response.created` calls `resetSpokenAudioHighlightState()`, clearing previous cues, timers, transcript buffer, and the current card highlight.
- `response.output_audio_transcript.delta` and `response.audio_transcript.delta` append text to `assistantSpokenHighlightBuffer`.
- `response.output_audio_transcript.done` stores the full assistant transcript in retained context, replaces `assistantSpokenHighlightBuffer` with the final transcript, and enqueues cues from that final text.
- `output_audio_buffer.started` starts cue playback by setting `spokenAudioHighlightPlaying = true` and `spokenAudioHighlightStartedAt = Date.now()`.
- `output_audio_buffer.stopped` calls `resetSpokenAudioHighlightState()`, clearing timers, cues, buffer, and highlight.

Structured focus path:

- New Realtime sessions default to structured card focus unless the server has `ENABLE_STRUCTURED_CARD_FOCUS=false` or the page URL contains `?structuredCardFocus=0`.
- The browser sends the URL override to `/session` as `structured_card_focus=0` or `1`.
- `/session` returns `X-Structured-Card-Focus`; the browser stores this in `structuredCardFocusActive`.
- When active, `query_text2sql` tool output sent back to the model includes `visible_results`, a compact list of visible result-card indexes, titles, and subtitles/years when available. The index is for the silent `focus_result_card` call; user-facing speech uses the title and, for duplicate titles, the year/subtitle instead of reciting the card number.
- If the model calls `focus_result_card`, `handleFunctionCall()` highlights the requested visible card immediately, sends a small `function_call_output`, and creates the next Realtime response so spoken output can continue.
- If structured focus is disabled for the session, the tool is not included in the Realtime session config. Transcript-derived cue matching below remains the fallback behavior.

Cue detection:

1. `spokenCardMatchesFromText(text)` scans the transcript buffer for visible-card references.
2. It recognizes numeric references such as `1.`, `2:`, `card 3`, `result 4`, and `#5`.
3. It recognizes ordinal and spoken-number references such as `first`, `second`, `movie one`, or `option two`.
4. It recognizes visible card titles by comparing normalized transcript text with each card's hidden normalized title metadata.
5. It also stores a title key without a leading article, so `The Matrix` can match either `the matrix` or `matrix`.
6. When multiple cards share a title key, the matcher chooses the card with a nearby year/subtitle token first, then a nearby ordinal or card index; if no disambiguator exists, repeated same-title mentions resolve to the first same-title card not already matched in that text, falling back to the lowest index.
7. Every match becomes a cue shaped like `{ index, position }`, where `index` is the card's internal 1-based `data-result-index` and `position` is the character position of the reference in the normalized transcript.
8. Cues are deduplicated with the key `index:Math.round(position / 8)` so repeated parsing of growing transcript deltas does not enqueue the same reference repeatedly.
9. Cues are sorted by transcript position, then card index.

Cue timing:

```text
dueMs = spokenAudioHighlightInitialDelayMs + cue.position * spokenAudioHighlightMsPerChar
delayMs = max(spokenAudioHighlightMinDelayMs, dueMs - elapsedMs)
```

Current constants:

```text
spokenAudioHighlightInitialDelayMs = 450
spokenAudioHighlightMsPerChar = 52
spokenAudioHighlightMinDelayMs = 80
```

Playback behavior:

1. Cue playback does not start merely because a transcript delta or final transcript arrives.
2. Cue playback starts only after `output_audio_buffer.started`.
3. `scheduleNextSpokenAudioHighlightCue()` looks at the first queued cue and schedules a timer using the formula above.
4. When the timer fires, the cue is removed from the queue and `setActiveSpokenCard(cue.index)` highlights that card.
5. `setActiveSpokenCard()` clears the previous active card before adding `.isSpokenActive` and `aria-current="true"` to the next card.
6. The next cue is scheduled after the current cue fires.

Late result rendering:

- If Realtime transcript text arrives before cards exist, there may be no cue matches yet.
- After `renderText2SqlResult()` renders cards, it checks whether `assistantSpokenHighlightBuffer` already has text.
- If so, it calls `enqueueSpokenAudioHighlightCues(assistantSpokenHighlightBuffer)` so title/number matches can be discovered once the card metadata exists.

Practical accuracy:

- The cue order is deterministic and follows transcript order.
- The timing is an estimate based on average character pace from audio playback start.
- It prevents the most obvious bad behavior: a complete final transcript selecting the last mentioned card before the voice has reached it.
- It can still drift if the spoken response has pauses, unusually fast or slow delivery, or transcript text that differs materially from audible phrasing.

For exactly one row:

- The app renders a single detail-style record result instead of a grid.
- Pagination controls are refreshed afterward.

Card click behavior:

- Cards with supported entity IDs open in-app detail pages.
- Clicked detail fetches carry the active `ui_language` from the current result page; direct detail tool calls use the detected language from the latest user audio transcript or typed message.
- Opening a detail page replaces the results content.
- Detail page entries are pushed into page history unless restoring history.

### Entity Detail Loading

`setLoadingEntityDetail(toolName, args)` is called when a Realtime entity-detail tool call starts.

It:

- marks the conversation active
- shows the results panel
- clears query details
- clears previous content
- hides loader, Load more, and end marker
- clears search pagination state and any previous detail pagination state
- renders a detail placeholder with title `Loading details...`

### Entity Detail Output

`renderEntityDetailOutput(output, args)` handles entity-detail tool responses.

It:

- marks the conversation active
- shows the results panel
- clears query details
- clears previous content
- hides loader, Load more, and end marker
- clears pagination state

If `output.error` exists:

- renders a detail page titled `Unable to load details`
- displays the error

If no detail object exists:

- renders a detail page titled from the entity label or `Details`
- displays `No detail record returned.`

If detail exists:

- renders the entity detail page
- stores the full detail record, detail args, `ui_language`, and upstream `pagination` map as the current detail state
- does not render `wikipedia_content` sections; that collection is reserved for model grounding when answering entity-detail questions
- preserves `ID_WIKIDATA` from args when needed
- series detail pages render returned `seasons` as a clickable `Seasons` rail above the `Cast` rail, injecting the parent `ID_SERIE` needed by the composite season route
- season detail pages render parent-series navigation and metrics, then a clickable `Episodes` rail from returned `episodes` summaries above the `Cast` rail, followed by crew; each episode card inherits the season composite route context and opens its full episode page
- episode detail pages render parent-series and parent-season navigation, metrics, cast, crew, and returned still-image cards. Metric tiles are Episode #, Aired, Duration, Rating, plus **Votes** (`VOTE_COUNT`, thousands-separated) and **Type** (`EPISODE_TYPE` prettified — shown only for notable types like premiere/finale/mid-season; the common `standard` is omitted) (VOICE-AGENT-091). The episode `OVERVIEW` shows as the tagline. Season detail pages already surface every display-worthy season column (Aired, Episodes, Rating, plus `OVERVIEW` as the tagline); the remaining columns are external IDs (hidden by convention) and internal pipeline timestamps, so no season tiles were added.
- Cast and Crew rails on content detail pages (movie / series / season / episode) group credits **by person**: someone credited for several characters shows a single portrait with the character names joined (`dedupePersonCastCredits`), the same way crew with several roles is joined (`dedupePersonCrewCredits`). The rail's `N of N` header still reflects the raw (ungrouped) upstream credit count
- movie detail pages (VOICE-AGENT-089) show metric tiles for **Released, Duration, IMDb, Popularity, Budget, Revenue, Original language**, plus **Original title** only when it differs from the shown title, plus **Criterion** (`Spine #1`) only when the film is in the Criterion Collection (VOICE-AGENT-153). The spine tile guards on `Number(ID_CRITERION_SPINE) > 0`, not on emptiness: the column is **0, never NULL**, for a film outside the collection, so a plain empty check would render a tile reading `Spine #0` on every other film. Budget/Revenue use a compact money format (`formatMoney`, e.g. `$15M`) and are dropped when 0; Original language uses `Intl.DisplayNames` (`formatLanguageCode`, `en` → `English`). The **Director tile was removed** — the director already appears in the Crew rail. Below the tiles, three **chip strips** (`appendChipStrip`) render the image-less label lists — **Genres** (from `genres[].GENRE_NAME`), **Spoken languages** (`spoken_languages` codes → names), and **Production countries**. Chip strips are used instead of poster rails precisely because these have no image and image-less rail cards are hidden (VOICE-AGENT-068); an empty list renders nothing.
- **series detail pages mirror the movie tiles/chips** (VOICE-AGENT-090): they add **Popularity, Original language**, and **Original title** (when it differs) tiles next to First aired/Seasons/Episodes/IMDb, drop the **Director tile** (kept in the Crew rail), and render the same **Genres / Spoken languages / Production countries** chip strips above the Seasons rail. Series have no budget/revenue; their networks still render as logo rails via the mixed-relation sections.
- **Countries are shown as a flag emoji** (VOICE-AGENT-090), not the 2-letter code: `countryFlag(code)` returns the Unicode regional-indicator pair (falling back to the raw code when invalid). Applied to a person's **Country** of birth metric tile and to the **Production countries** chips on movie/series pages; the chips keep the full country name (`countryName`) as a hover `title`. `appendChipStrip` accepts either plain strings or `{ text, title }` chips for that tooltip.
- person detail pages (VOICE-AGENT-092) show **Born** and **Died** as full dates (`BIRTHDAY`/`DEATHDAY`, falling back to the year), **Known for**, **Gender** (`formatGender`: 1→Female, 2→Male, 3→Non-binary), **Popularity**, and **Country** of birth (flag), plus an **Also known as** chip strip from `ALSO_KNOWN_AS`/`ALIASES` (capped at 10 via `splitList`).
- a person's **Occupations** / **Professions** chips are buttons: each opens the page of that occupation (picture, description, number of persons, and a **People** rail, most popular first, that loads more as it scrolls; without a picture the text takes the full width). They keep the size of the plain chips and carry a stronger border; the other chip rows stay plain text.
- the generic detail branch (company, network, collection, topic, list, location, movement, technical, genre, group, death, award, nomination) surfaces whatever scalar fields the entity's own table carries, each tile skip-empty (VOICE-AGENT-092): **Type, Movies, Series, Persons, IMDb, Popularity**, **Country** (`ORIGIN_COUNTRY` flag — company/network), **Headquarters** (company/network), and **Source** (`COLLECTION_SOURCE`/`TOPIC_SOURCE`/`LIST_SOURCE` prettified — the group/death/award/nomination `*_SOURCE` are raw Wikidata property codes and are intentionally omitted). Chip strips: **Applies to** (genre `APPLIES_TO_MOVIE`/`APPLIES_TO_SERIE`) and **Also known as** (`ALIASES`, e.g. locations). The title and `OVERVIEW`/`DESCRIPTION` tagline and poster are already shown by the shared header for every entity.
- **location detail pages split their works by role instead of listing them once.** `LOCATION_ROLE` lives on the association row, not on the place — Paris is the same Paris whether a film was shot there or set there — so one mixed `Movies` rail would drop the only thing that separates "filmed in Paris" from "set in Paris". The page renders four rails instead: **Movies filmed here, Movies set here, TV shows filmed here, TV shows set here**, worded as on the equivalent `tmdb-front` page. `LOCATION_TYPE` (city, country, region, island, structure, nature, fiction) is prettified into the shared **Type** tile. Two consequences to keep in mind when touching the rail code: the four rails are fed by only **two** upstream collections (`movies`, `series`), so a loaded page is partitioned by role on arrival and each half appended to its own rail; and a role rail's header shows **the number of cards it holds**, not `N of M`, because the upstream `total` counts both roles and the API exposes no per-role total. A role rail whose half of the first page came back empty is still drawn when further pages exist, otherwise the rows arriving later would have no rail to land in.
- **source works (VOICE-AGENT-218).** A movie or series page with a non-empty `based_on` draws a **Based on** rail (French page: **D'après**) right after Crew (1.2.20; it sat above Cast in 1.2.19 and pushed every rail down for one or two cards, and the author is often already in Crew); with an empty `based_on` the rail is absent. Each card shows the Wikipedia image or the title placeholder, and kind plus year under the name; a click opens the source-work page. That page shows **Type, Year, Movies, Series, IMDb, Popularity** tiles (skip-empty), a one-card **The original film** / **The original series** rail when `source_entity` is set, then **Movies adapted from it** and **TV shows adapted from it**, both lazy-paged on scroll like any collection rail. **Brief me** is hidden on that page while `wikipedia_content` is empty. When the API has no `/sourceworks` route yet, the click still paints the sheet from the card's own fields, with the line "This source work page is not available yet." in place of the raw error. Labels added by this feature follow the page language (EN/FR).
- **title locations (VOICE-AGENT-227).** A movie or series page draws **Set in** (French page: **Lieux de l'histoire**) then **Filmed in** (**Lieux de tournage**) right after **Based on**, from the `locations` collection: rows with `LOCATION_ROLE = 'narrative'` go to Set in, `'filming'` to Filmed in, so a place both shot and set there appears in both. Each card shows the place image or the title placeholder, with `LOCATION_TYPE` under the name, and a click opens the location page. A rail with no row is absent, unless later pages of `locations` remain unloaded, in which case it stays on screen empty so those pages have somewhere to land (the same `allowEmpty` rule as the four role rails of a location page). Both rails share the collection's pagination: scrolling either one loads the next page, which is split between them on role.
- **group pages (VOICE-AGENT-225).** The group branch (`appendGroupSheet`) draws **Members** (the `persons` collection), then **Movies** and **TV shows** (the `movies` and `series` collections, lazy-paged on scroll like any collection rail), then the other mixed rails. Each work card gets a `.groupMemberBadge` at the top left of the poster ("5 of 6": `MEMBER_COUNT` of `PERSON_COUNT`, else of the members collection total; "5 members" when neither is known; `MEMBER_NAMES` as tooltip) and a `.groupCreditedMark` star at the top right when `IS_GROUP_CREDITED = 1`. Empty `movies` / `series` mean no rail at all, not an empty one. Labels follow the page language (Members / Membres, Movies / Films, TV shows / Séries).
- **Wikipedia mentions (1.2.24).** `appendWikipediaMentionRails` draws two mixed rails from the six API lists `mentions_persons` / `_movies` / `_series` and `mentioned_in_persons` / `_movies` / `_series` (read from `T_WC_WIKIPEDIA_PAGE_LANG_LINK`): **In the Wikipedia article** (**Cités dans l'article Wikipédia**), sorted on `MENTION_ORDER` so the cards follow the article, then **Mentioned in their Wikipedia articles** (**Cité dans leurs articles Wikipédia**), sorted on `POPULARITY`. It runs at the end of `appendMixedVisualSections` (movie, series, person, group and generic pages), of `appendSourceWorkSheet`, and of the episode and season branches. The rails show the API's first page (50 per kind) and carry no `collectionName`, so no lazy paging and no `N of M` count. An empty rail is absent. `WIKIPEDIA_MENTION_KEYS` (app.js, and its twin in main.py) keeps the six lists out of every model payload: `compactDetailForModel`, `compact_detail_for_model`, `deep_answer_material`.
- technical detail pages use localized `DESCRIPTION` as the title, show `TECHNICAL_TYPE` as a type metric, and render associated `movies` plus same-type `siblings` as clickable rails when returned
- company and network detail pages asynchronously swap their main logo visual to the padded 2:3 master (`applySyntheticLogo()`) when the deterministically derived URL loads; embedded `Companies`/`Networks` relation rails on any detail page apply the same upgrade per rail item, keyed on the item's `ID_COMPANY`/`ID_NETWORK`. On 404 the raw TMDb logo or text fallback stays

### Brief Me Button (VOICE-AGENT-195)

Element: `.detailBriefButton` (🧠 **Brief me**, tooltip "What's the big deal?") inside `.detailBriefRow`, created by `appendBriefControls()` in `.singleDetailHead`, the title row, right after the title (it wraps under the title only when the line is full, so it costs no row of its own). "The essentials" block is inserted after the tagline. The title of a film or series sheet carries its years, "Title (1999)" or "Title (2008-2013)", "Title (2020-)" when the end year is unknown (`detailTitleWithYears()`). It is a text button with the emoji at label size, not one of the control-row glyph buttons.

Purpose: tells the user what matters about the record on screen (standing, recognition, influence; for a person, the defining points of a career), not its plot, which the tagline already gives.

Visibility:

- Rendered on every loaded detail page (movie, series, season, episode, person, company, network, collection, location, …) whose `currentDetailState` describes the record being painted.
- Not rendered on loading placeholders, on `Unable to load details`, or on the `No detail record returned.` page.

Click:

1. If the briefing for this record, language and persona is already in `briefCache`, it is delivered again at once, with no request.
2. Otherwise the button is disabled and reads `Thinking…`, and the browser posts the page's detail tool and arguments to `POST /brief`. The server fetches the detail with its verbose Wikipedia content and writes the briefing (`BRIEF_INSTRUCTIONS`, `app/main.py`). Nothing is searched and the page is not repainted.
3. On success the text is cached and a **The essentials** block (`.detailBrief`) appears right under the button, then the text is delivered. The block spans the header's full width and its text flows into columns of about 42 characters (`column-width: 42ch`): two on a laptop, one on a phone, so lines stay short without leaving half the width empty. Delivery:
   - **Live session open** (`sessionRunning` and the data channel open): sent as a typed Live turn prefixed with `BRIEF_VOICE_TURN_PREFIX`, so the model reads it aloud; subtitles follow the usual spoken-subtitle rules.
   - **No voice session**: added to retained context as an assistant turn and shown through the assistant subtitle overlay, with the persona badge, like a `/text-chat` answer.
4. If the user left the page before the answer arrived, the text is cached but neither shown nor delivered; it appears when the page is shown again.
5. On failure the subtitle overlay says `The briefing could not be prepared. Try again in a moment.` and `brief_error` is logged. The button is re-enabled in every case.

History: the essentials block is not stored in the history entry. Back/Forward re-renders the page, and `appendBriefControls()` restores the block from `briefCache` (page lifetime only; a reload forgets it).

Logs: `brief_requested`, `brief_delivered` (`mode` voice/text, `cached`), `brief_error` from the browser; `brief_success` and an `assistant_transcript` with `source: "brief"` from the server.

### Entity Detail Rail Pagination

Entity detail pages can paginate embedded relation rails independently from search results.

State:

- `currentDetailState`: stores the active detail tool, base detail args, current detail record, `ui_language`, per-collection errors, and render container.
- `loadingDetailCollections`: tracks collection names currently loading a targeted next page.

Rail behavior:

- Rails are paginatable only when the current detail record has `pagination[collectionName]`.
- The rail header shows `{loaded} of {total}` when pagination metadata is available.
- There is no rail-level `More` button.
- When the user scrolls or slides close to the right edge of a paginatable rail, the UI automatically calls the same local detail route with `collection`, `page + 1`, `rows_per_page`, and `ui_language`.
- The targeted response is merged into the existing detail record's matching array.
- The matching `pagination[collectionName]` entry is updated from the targeted response.
- The existing rail DOM is updated in place: the count/error state changes in the rail header, and returned cards are appended to the right edge of the current rail.
- Loading additional rail items does not rerender the current detail page or replace existing rail cards, and the rail's current horizontal position is left unchanged.
- If a rail load fails, automatic retry is suppressed until the user scrolls that rail again near the right edge.
- If the user navigates away while a collection page is loading, the response is ignored.
- If the request fails, the rail shows `Load failed`; the tooltip contains the error detail.
- Search pagination controls (`#resultsLoader`, `#loadMoreButton`, `#resultsEnd`) remain hidden on detail pages.

### Pagination Loader, Load More, And End Marker

Elements:

- `#resultsLoader`
- `#loadMoreButton`
- `#resultsEnd`

State is controlled by `refreshPaginationControls()`.

When there are no more results:

- loader hidden
- Load more hidden
- end marker hidden if no cards are loaded
- end marker visible with `No more results ({count} retrieved)` if cards are loaded

When more results exist:

- end marker hidden
- loader visible only while `loadingMore === true`
- loader text: `Loading more ({count} retrieved)`
- Load more hidden while loading
- Load more hidden while `autoPagesLoaded < maxAutoPages`
- Load more visible after automatic loading reaches `maxAutoPages`
- Load more text: `Load more ({count} retrieved)`

Automatic pagination:

- `maybeLoadNextPage()` runs on window scroll and resize.
- It does nothing if there is no current search state, no more results, already loading, or automatic load count reached `maxAutoPages`.
- It preloads when the bottom of `#resultsPanel` is within `max(window.innerHeight, 900)` pixels of the viewport bottom.

Manual pagination:

- Clicking Load more calls `loadNextPage({ isAuto: false })`.
- Manual loads reset `autoPagesLoaded` to 0 after success.

### Results Clearing

`clearConversationUi()` hides and clears the results panel.

It also:

- clears query details
- hides loader, Load more, and end marker
- clears search pagination state
- clears detail pagination state
- clears pending reconnect resume state
- clears last transcript/tool variables
- clears partial input transcripts

`startNewConversation()` calls `clearConversationUi()` and then also clears retained context and page history.

## Assistant Subtitles Panel

Subtitles are plain text (2.0.9): `stripSubtitleMarkdown()` reduces Markdown emphasis, code ticks, headings, bullets and links to their words before `showSubtitleText()` and `showLiveSubtitleText()` queue them, since the typed path shows the delegated backend's written answer ("Try *Whistle* next"). An underscore inside a word is kept.

Element: `#subtitleOverlay`

Purpose: shows assistant text output as temporary readable captions. Live output transcripts appear for typed turns, when the mouth is off, or when assistant subtitles are enabled. HTTP photo responses and errors also use this overlay.

Visual:

- Fixed position.
- Horizontally centered.
- 22px from the bottom.
- Maximum width: `min(860px, calc(100vw - 32px))`.
- Dark translucent background.
- White bold centered text.
- Pointer events disabled.
- High z-index over normal content.
- Preserves intentional subtitle line breaks with `white-space: pre-line`.
- Wraps long words instead of overflowing the overlay.

Default state:

- Hidden.
- Empty text.

Input:

- `showSubtitleText(text)` removes explicit backend/database ID mentions, then normalizes and splits text into chunks.
- `session.output_transcript.delta` appends text to `liveOutputTranscript`. When `liveTypedTurnPending`, audio output is off, or assistant subtitles are enabled, each update shows the latest caption chunk without restarting the completed chunks. A gap of more than 2.5 seconds between consecutive media-time fragments flushes the previous assistant turn; 2.8 seconds without another delta flushes the last one to retained context and `assistant_transcript`.
- A completed backend text response can also call `showSubtitleText(answer)` for a typed turn or when audio output is off.
- The cleanup targets phrases such as IMDb IDs, Wikidata IDs, TMDb IDs, TVDB IDs, `ID_*` fields, and entity/database ID labels. Entity cards and detail links carry those identifiers internally, so subtitles use names and titles, with visible years/subtitles when duplicate titles need disambiguation.
- Inline numbered items such as `4. The Barefoot Contessa (1954)` are promoted to structural subtitle blocks before chunking.
- Numbered list items are kept as separate chunks when practical so spoken-card highlighting can move from card to card.
- Paragraph chunks prefer sentence boundaries.
- Each chunk targets around 150 characters. Long structural blocks may run longer to avoid orphaned list markers; very long blocks are split into readable pieces.

Display sequence:

1. `subtitleQueue` is replaced with the new chunks.
2. `showNextSubtitle()` clears any existing subtitle timer.
3. The next chunk is shifted from the queue.
4. If no chunk exists, the overlay is hidden, text is cleared, and spoken-card highlighting is cleared.
5. If a chunk exists, the overlay becomes visible and its text is set.
6. If the chunk references a visible result-card number, ordinal, title, or title plus year/subtitle, the matching card is highlighted immediately and any previous card highlight is removed.
7. A timer schedules the next chunk.

Duration rule:

```text
duration = max(3500ms, min(12000ms, text.length * 65ms))
```

Visibility rules:

- Visible only while a chunk is actively being displayed.
- Hidden after the queue is exhausted.
- A new call to `showSubtitleText()` replaces any existing queue.
- New conversation clears the current queue, cancels the timer, hides the overlay, and clears any spoken-card highlight.
- Live transcript deltas update the visible caption immediately; the queue timer still controls how long its current chunk stays visible. There is no `output_audio_buffer.started` clock gate on this path.
- New conversation and Live output cancellation clear the current caption and timer.

Known producers:

- typed response success: displays returned assistant text
- typed response failure: displays `Text response failed: ...`
- Live `session.output_transcript.delta` during a typed turn, while mouth output is off, or when assistant subtitles are enabled

Voice-mode enablement:

- `ENABLE_SPOKEN_SUBTITLES` defaults to false.
- A page URL can override it for the next Live session with `?spokenSubtitles=1`, `?spokenSubtitles=0`, `?spoken_subtitles=1`, or `?spoken_subtitles=0`.
- The App Menu **Assistant subtitles** toggle writes the camelCase URL override.
- The browser forwards the override to `/session` as `spoken_subtitles=0` or `1`.
- `/session` returns `X-Spoken-Subtitles`; the browser stores the value in `spokenSubtitlesActive`.
- The Live output transcript path displays captions as text arrives. The optional setting adds captions to spoken turns when audio output is on; typed turns and mouth-off turns show captions regardless of this setting.

## User Transcript Subtitle Lane

Element: `#userSubtitleOverlay`

Purpose: shows the accumulating Live voice input transcript as a temporary top user subtitle lane. It is distinct from the assistant-only `#subtitleOverlay`.

Visual:

- **Fixed overlay pinned to the window top** (`position: fixed; top: 22px`), mirroring the assistant `#subtitleOverlay` at the bottom, so it stays on screen when the page is scrolled instead of scrolling away with the in-panel flow (VOICE-AGENT-079). Horizontally centered via `left: 50%; transform: translateX(-50%)`, above content at `z-index: 1200`.
- Width clamped to `min(860px, calc(100vw - 32px))` so it never touches the viewport edges.
- Amber accent border and dark translucent background.
- Bold centered text.
- Pointer events disabled.
- Preserves intentional line breaks with `white-space: pre-line`.
- Wraps long words instead of overflowing.

Default state:

- Hidden.
- Empty text.

Input:

- Each `session.input_transcript.delta` appends to `liveInputTranscript`, updates `lastUserTranscript`, and calls `showUserSubtitleText(liveInputTranscript)`.
- The lane appears only when `userTranscriptSubtitlesEnabled()` is true. It normalizes whitespace but otherwise shows the accumulated transcript.
- A gap of more than 2.5 seconds between consecutive media-time fragments flushes the previous user turn. A 2.8-second quiet timer flushes the last turn. A new caller fragment also closes a pending assistant utterance. The grouped `user_transcript` log includes `start_ms`, `end_ms` and fragment count; these are also retained as one conversation turn. Closing the connection flushes both input and output buffers.

Duration rule:

```text
duration = max(3500ms, min(9000ms, text.length * 55ms))
```

Voice-mode enablement:

- `ENABLE_USER_TRANSCRIPT_SUBTITLES` defaults to false.
- A page URL can override it for the next Live session with `?userTranscriptSubtitles=1`, `?userTranscriptSubtitles=0`, `?user_transcript_subtitles=1`, or `?user_transcript_subtitles=0`.
- The App Menu **User transcript lane** toggle writes the camelCase URL override.
- The browser forwards the override to `/session` as `user_transcript_subtitles=0` or `1`.
- `/session` returns `X-User-Transcript-Subtitles`; the browser stores the value in `userTranscriptSubtitlesActive`.
- New conversation and subtitle cleanup hide the lane and clear its active timer.

## Persona Response And Recovery

Explicit requests about the assistant (`Who are you?`, `How do you answer?`,
`What are your sources?`, and French equivalents) leave the current sheet and any
attached photo unchanged. They do not paint the waiting screen on an empty page.
They use the normal subtitle lane or the current voice connection; no navigation,
detail lookup or new film search is needed. Mixed film requests are not intercepted.
Text-mode presentations use the current Settings selection. Voice presentations,
including typed requests sent on an open voice connection, use the profile that
connection actually opened with. Per-response presentation instructions
expire after that answer, so the next film question uses the ordinary cinema rules.

The seven persona choices retain the same selection timing: typed requests use the current
Settings choice, while an open voice connection keeps the profile it was created with.
Open explanations differ in stance and length: `video-store` gives and defends a viewing
judgment; `scholar` explains a mechanism; `chatterbox` develops several connected angles;
`french-brise` and `french-sillage` present French-language cinema, in French by default.
`companion-fr` is the default character in French, for all cinema. A browser set to French starts
with it as long as nobody has chosen a persona; this start is not stored as a choice.
Narrow facts and explicit requests for brevity stay short. The default keeps its existing
behavior. A displayed list is still summarized rather than read row by row.

After a dropped connection, the server reports the actual new connection's profile in
`X-Agent-Soul`. The browser uses that session profile for the continuation instruction,
independently of a newer picker selection. Default/unknown profiles retain the existing
concise recovery instruction; the three alternatives resume at their usual level of detail.
This does not change which profile a reconnect selects.

## Persona Badge

Elements: `#personaBadge`, `#personaBadgeImage`

Purpose: shows the **portrait of the persona currently answering**, so the character the agent is playing is visible on screen instead of living only in the prompt (VOICE-AGENT-121). A persona switch is otherwise invisible, including on a screen recording.

Visual:

- **Fixed disc pinned to the window bottom-left**, on the same baseline as the assistant `#subtitleOverlay`, at `z-index: 1200`.
- **Size and inset come from two custom properties**, `--personaBadgeSize: clamp(56px, 7.5vw, 96px)` and `--personaBadgeInset: 22px` (bottom), plus `--personaBadgeLeft: 58px` (left), declared on `:root`. The left offset lines up the disc with the detail portrait's left edge; at or below `768px`, and in phone landscape, it falls back to the corner inset. The disc therefore scales with the window: 56px on a phone, ~88px on an iPad, 96px on a desktop. A flat 56px was sized for a phone and read as an afterthought on a 1180px iPad.
- Circle via `border-radius: 50%` + `overflow: hidden`, portrait scaled with `object-fit: cover`.
- Background `#f2efe6`, the portraits' own paper tone, so the disc never flashes dark while the image decodes.
- Fades in and out over 260ms (`opacity` + `translateY`/`scale`); pointer events disabled.
- It lives **outside `main`**, next to `#subtitleOverlay`: compact results mode hides the app header, and a badge placed inside it would disappear exactly when the conversation happens.
- Decorative: `aria-hidden="true"` and an empty `alt`. It appears and disappears every turn, and the answer is already announced by the `aria-live` overlays.

Default state:

- Hidden, opacity 0, no `isVisible` class.
- `#personaBadgeImage` has no `src` until the active persona resolves.

Which persona is shown:

- On page load, `loadActivePersona()` fetches `GET /souls` **once** and picks `?soul=<slug>` when present, otherwise the response's `default` field, which is the **server-resolved** persona (`AGENT_SOUL`), not the literal `default` slug.
- Only that one portrait is fetched (`static/souls/<slug>.webp`, 33 to 42 KB), never the four.
- A persona with no `avatar`, an unreachable `/souls`, or a failed fetch leaves the badge permanently hidden. It is decorative and must never cost a session.

Visibility rules:

| Trigger | Effect |
|---|---|
| `output_audio_buffer.started` | Badge fades in. |
| `output_audio_buffer.stopped` | Badge fades out after a 1000ms hold, so a two-part answer does not blink it. |
| Typed answer rendered (`showPersonaBadge()` before `showSubtitleText`) | Badge fades in; the typed path has no audio to hang it on. |
| Assistant subtitle queue drains | Badge fades out, **only when no Realtime audio is playing** (`activeAudioResponseId` null); on the voice path the audio events own it. |
| `clearSubtitleOutput()` (Stop, New conversation) | Badge hides immediately, without the courtesy delay. |

It is deliberately **not** tied to the subtitle setting: `ENABLE_SPOKEN_SUBTITLES` defaults to false, so binding the badge to captions would leave it invisible in normal voice use.

Caption collision rule:

- `#subtitleOverlay` is centered and capped at `min(860px, 100vw - 32px)`, so the bottom-left corner is only free on a wide window.
- **The badge never moves. The caption does.** While the badge is visible, `document.body` carries the `personaBadgeVisible` class, and below `1200px` the caption steps up to `calc(var(--personaBadgeInset) + var(--personaBadgeSize) + 12px)`. The step is **derived from the badge variables**, so resizing the disc can never leave the caption sitting on top of it.
- In landscape under 520px tall the media query overrides the two variables (`40px` / `12px`); the disc shrinks and the caption's step follows on its own.
- The caption transitions its `bottom` over 260ms so the step reads as deliberate rather than as a jump.
- On a window wider than `1040px` nothing moves: the caption keeps its baseline and sits to the right of the badge.

Why this way round (regression fixed 2026-07-25): the first implementation did the opposite, lifting the **badge** above the caption using the caption's measured height (a `ResizeObserver` publishing `--subtitleBandHeight`). On an iPhone a ten-line caption is over 200px tall, so the portrait was thrown into the middle of the screen, floating over the poster. The badge's height is a constant the app controls; the caption's is not. Push the variable element over the fixed one, never the reverse.

Verified in a browser at 1440x900, 1180x900, 932x430 and 393x852, with and without a ten-line caption: the disc stays circular in the bottom-left corner at every size (96px desktop, 87px iPad, 56px phone, 40px short landscape), and never intersects the caption.

## App Messages

`#appMessage`, 2.1.0. What the app has to tell the user, with one-click actions. One message at a time, at the bottom of the window, outside `main`. It has no veil, never takes the focus and does not stop the conversation. The persona badge and the caption step up above it (`--appMessageLift`, the measured height of the message).

Any part of the page hands a message to `enqueueAppMessage()`:

| Field | Role |
|---|---|
| `id` | Stable name: key for "already shown", and name in the log. |
| `priority` | `APP_MESSAGE_PRIORITY`: `welcome` 200, `notice` 100, `recommendation` 50, `tip` 10. |
| `lang`, `title`, `text`, `dismissLabel` | The words, in the language of the message (the only part of the interface that is not English by rule). |
| `actions` | `[{ id, label, image, run }]`, one button each. A refusal button is always added. |
| `oncePer` | `conversation` (default) or `device` (`localStorage`, `voiceAgent.appMessagesSeen`). |
| `expiresMs` | How long it may wait before it is out of date (60 s by default). |
| `durationMs` | How long it stays when nobody touches it (15 s by default). |
| `isEligible` | Checked again right before showing; false drops the message. |
| `onClosed(reason)` | Called after an action, a refusal or the clock has closed it. |
| `open` | Draws the message itself instead of the box at the bottom (the welcome); it then calls `closeAppMessage()`. |

Rules:

- Highest priority first; at equal priority, first come, first served; 2 s between two messages. A strictly higher priority takes the place of the message on screen, which returns to the queue.
- Nothing appears over the menu, a video, a fullscreen image, the photo preview, the key dialog, the launch splash or cinema mode: the message waits.
- Closed by an action, a refusal or the clock, a message counts as seen. `withdrawAppMessage()` takes it away without counting it. The clock stops while the pointer or the focus is on it, then leaves 5 s.
- New conversation empties the queue and forgets what was seen in the conversation.
- Log: `app_message_shown`, `app_message_action`, `app_message_closed` (`action`, `dismissed`, `timeout`, `withdrawn`).

### Persona offer (VOICE-AGENT-286)

- Trigger: an utterance of at least four words, spoken or typed, in the other language than the persona's. `utteranceLanguage()` wants two different conversation words, one in the first four words, so "Who directed Les Quatre Cents Coups?" stays English and a title alone says nothing. A title that is itself a sentence ("Comment je me suis disputé") can still be taken for one.
- French: "Continuer en français ?" with the last French persona used on this device, if any, and `companion-fr` ("Tout le cinéma"). English: "Continue in English?" with the last English persona used on this device (`voiceAgent.lastPersona.en`) and the default one.
- Speaking the persona's own language again withdraws the offer.
- On click: same choice as in Settings, without the recorded intro; the answer in progress stops, a search in flight is left to finish, the session reopens (about 2.5 s) and the results stay. The new voice answers the question that was interrupted, or says in one sentence that it is taking over. Log: `persona_switched`.
- With no session running, the choice applies to the next one.

### Tips for a newcomer (VOICE-AGENT-287)

After an answer, about five seconds after the voice has stopped, one thing the app can do and this user has not done yet. One button does it. First match wins:

| Tip | When | Button | Known, so never shown, once the user has |
|---|---|---|---|
| `tip-card` | a list of films or series on screen, drawn as posters | opens the first poster | clicked a card |
| `tip-view` | second result with view chips | switches to the most telling other form | clicked a chip or asked for a form |
| `tip-awards` | three questions, all answered with films, series or persons | asks "Who won the Academy Award for Best Actress in 1982?" | asked about an award |
| `tip-voice` | three typed questions, microphone closed | opens the microphone | spoken a question |

- A question suggested by a tip, or by the welcome, is one of `GET /tool/samples` (`exampleQuestionsAmong()`), which on the demo lists only the questions the search API answers from its cache. When the list does not hold it, the tip is not offered. The tip that built a question from the search on screen ("...: which one is the oldest?") was removed on 2026-12-26: such a question is never in the cache.
- One tip per answer, two per conversation, each once per device. Not while the agent works or speaks, nor while words are in the text field. The next question closes the tip on screen.
- Language of the last question. In the demo, a button that asks a question states its cost on the visitor's key.
- Two "No thanks" in a row switch the tips off; Settings, *Tips*, switches them on again. Closing by itself is not a refusal.
- `localStorage`: `voiceAgent.tips`, `voiceAgent.tipsLearned`, `voiceAgent.tipRefusals`, and `voiceAgent.appMessagesSeen` for the tips already shown. Log: `app_message_*` with the tip's id, `tips_setting`.

### Idle pause

OpenAI bills an open Live session by the second, silence and closed microphone included. After three minutes without an exchange (`IDLE_PAUSE_MS`), `pauseIfIdle()` closes the session like **End session** does, and a `notice` (`idle-pause`) says so: "Conversation paused, so that nothing is billed" / "Conversation mise en pause pour ne rien facturer".

- An exchange: words heard from the user or the agent, a typed question, typing in the question box, a search or an answer under way. Scrolling and clicking on results are not. A trailer does not hold the session open either; the message then appears when it is closed.
- Button: **Resume** reopens the session with the microphone when it was open. With the microphone closed, **Type a question** puts the cursor in the box: the next question opens the session. The retained context is carried over.
- The message stays until it is closed or a session starts, and can come back at each pause. It appears once the session is closed.
- A connection that drops after three idle minutes (phone asleep) is paused, not reconnected.
- The microphone hears the room: a television or people talking nearby count as an exchange, so the session stays open.
- Log: `idle_pause` (`idle_ms`, `microphone`).

### Microphone refused

When the browser refuses the microphone, or finds none, the home screen comes back and a `notice` offers to type instead ("Écrire une question" / "Type a question").

## Welcome Of A First Visit (VOICE-AGENT-288)

`#welcomeDialog`, 2.2.0. A modal dialog in the middle of the page, opened once per device after the launch splash, through the app messages (id `welcome`). Written in the page's language: French, or English for every other language.

| Step | Shown | Actions |
|---|---|---|
| `intro` | Always | "Commencer" / "Get started"; "Regarder d'abord" / "Look around first" closes it on the wall of examples |
| `key` | Demo only (`BYOK_REQUIRED`), without a key | Key field, "Remember", link to OpenAI, price of a spoken question; "Plus tard" / "Later" closes it |
| `ask` | Always | Open the microphone, run the example, or type. Without microphone support, only the last two |

- The three examples come from `GET /tool/samples` in the page's language: the preferred ones it lists, completed with others. The welcome waits for that list; when it cannot be read, no example is shown and the "run the example" button is absent.
- Each example is a button (2.4.0), at `intro` as at `ask`: a click closes the dialog and asks the question, which opens the voice model for the answer, microphone closed. Without a key, the key dialog comes first and the question follows.
- Nothing is required: closed without a key, the app asks for it at the first paid action, with the usual dialog.
- The key goes through the same check as the key dialog (`checkOpenAIKey()`). A key accepted with missing models shows the warning and a "Continuer" / "Continue" button.
- The price is the total of Settings when the page can compute it, else the total measured on 2026-12-23 ($0.09).
- At `ask`, a French browser that has no chosen persona sees who will answer: `companion-fr` ("Tout le cinéma"), already selected, then Brise, Sillage and the default English-speaking persona. A click saves the choice and plays the recorded intro, as in Settings. The persona offer is then not repeated in that conversation.
- Closed at any step, Escape included, it counts as seen. The step reached is kept in `localStorage` (`voiceAgent.welcomeStep`) until then, so a page reloaded while the visitor fetches a key opens at the same step.
- Menu, "Welcome tour": opens it again.
- Log: `welcome_step` (`step`), `welcome_closed` (`step`, `reason`: `look_first`, `key_later`, `microphone`, `example`, `type`, `escape`).

## History Buttons

Elements:

- `#historyBackButton`
- `#historyForwardButton`

Purpose: navigate among rendered search pages and entity/detail pages within the results panel.

Default state:

- Both visible.
- Both disabled.

Enabled rules from `updateHistoryButtons()`:

```text
Back disabled = pageHistoryIndex <= 0
Forward disabled = pageHistoryIndex < 0 || pageHistoryIndex >= pageHistory.length - 1
```

History entries are pushed for:

- text2sql search pages
- single record detail pages opened from results
- entity detail tool outputs

History is not pushed while restoring history.

Click behavior:

- Back calls `goHistory(-1)`.
- Forward calls `goHistory(1)`.
- The selected history entry is re-rendered with `skipHistory: true`.

Scroll position (the document scrolls; there is no inner overflow container):

- Each history entry stores its own vertical scroll offset (`entry.scrollY`).
- `saveCurrentScrollPosition()` records `window.scrollY` on the current entry just before a new render tears the page down (at the top of `showRecordDetail`, `renderEntityDetailOutput`, and the non-append branch of `renderText2SqlResult`) and at the start of `goHistory` for the page being left. It is a no-op while restoring history.
- After a Back/Forward render, `restoreScrollPosition(entry)` scrolls the window back to the saved offset (double `requestAnimationFrame` so restored cards/images are laid out first; the offset is clamped if the page is shorter than before). So returning to a movie page from a clicked recommendation rail lands back at the rail, not the top.

New conversation behavior:

- Clears all page history.
- Disables both buttons.

## New Conversation Button

Element: `#newConversationButton`

Purpose: resets the visible conversation, retained context, page history, active audio connection, and any assistant output currently playing or queued.

Default state:

- Hidden.

Visibility:

- Controlled by `setConversationActive(active)`.
- Hidden when `active` is false.
- Visible when `active` is true.

The app marks the conversation active when:

- Start is clicked and `start()` begins.
- Search results start loading.
- Entity details start loading.
- Results or detail output renders.
- A single record detail page opens.

Click behavior:

1. Sets `manuallyStopped = true`.
2. Clears queued Realtime typed turns.
3. Cancels idle dictation.
4. Clears subtitle output, including the assistant queue, assistant timer, user transcript lane, and user transcript timer.
5. Aborts any in-flight `/text-chat` request so stale text output cannot render after reset.
6. Sends Realtime `response.cancel` and `output_audio_buffer.clear` when a response or output audio is active.
7. Clears the remote audio element and active spoken-card highlight.
8. Clears reconnect timers.
9. Releases wake lock.
10. Cleans up the audio connection.
11. Clears the results UI.
12. Clears retained context.
13. Hides itself.
14. Clears page history.
15. Sets `sessionRunning = false`.
16. Sets status to `Idle`.

## Hidden Audio Element

Element: `#remoteAudio`

Purpose: plays remote model audio output from the WebRTC peer connection.

Attributes:

- `autoplay`

Visibility:

- No visible UI is rendered for this element.

Runtime behavior:

- When a remote track arrives, `remoteAudio.srcObject` is set to the first remote stream and `remoteAudio.muted` is set from `speakerOutputEnabled`.
- Diagnostics are logged for audio element events such as `play`, `playing`, `pause`, `waiting`, `stalled`, `error`, and related states.

## Hidden Log Element

Element: `#log`

Purpose: stores client-side log entries in the DOM.

Default state:

- Hidden.

Runtime behavior:

- `log(label, value)` prepends `.logEntry` nodes.
- The element remains hidden in the current UI.

## Image And Detail Viewer Controls

These controls are created dynamically only for entity/detail pages that contain visual media.

### Portrait, Poster, Logo, Wikipedia Image, And Backdrop Viewers

Generated detail media uses `.personPortraitViewer` and related classes.

Default behavior:

- Normal mode: media is shown inside the detail page.
- Clicking the main portrait, poster, logo, Wikipedia image, or backdrop toggles fullscreen when supported.
- Fullscreen mode adds `.isFullscreen`.
- `body.imageViewerOpen` disables page scrolling.
- Pressing `Escape` closes fullscreen image viewing.
- Pressing `Backspace` also closes it (VOICE-AGENT-138): with an image fullscreen, "back" means leaving the image, not stepping through the result history buried underneath it. `Shift+Backspace` behaves the same way here.
- **The single-key shortcuts stay live while an image is fullscreen** (VOICE-AGENT-138). The viewer is `position: fixed; inset: 0; z-index: 1000` over an opaque backdrop, so it covers the whole `.controls` bar. `M`, `L` and `N` therefore keep working, and the shortcut toast (`z-index: 1300`) renders above the viewer so the feedback is visible. End session remains available in the app menu. `triggerControl()` checks `hidden` and `disabled` before acting.

### Pinch-to-zoom (VOICE-AGENT-055)

A **fullscreen** image (portrait, poster, backdrop, and the single-image viewers) can be zoomed to
look at a detail. Inline, the card keeps `touch-action: pan-y` so the page still scrolls; fullscreen
switches to `touch-action: none` (the page is locked by `body.imageViewerOpen` anyway) so the
gesture reaches the viewer instead of the browser's page zoom. One controller,
`attachImageZoom()`, serves both builders.

- **Two fingers** zoom around their midpoint, from 1x to 5x (`IMAGE_ZOOM_MAX`).
- **One finger** pans while zoomed, bounded to the picture's own rendered size (not the letterboxed box).
- **Double tap** returns to 1x. While zoomed, a **single tap does nothing**: closing on it would throw
  away the detail just reached. At 1x a tap closes fullscreen, as before.
- While zoomed the viewer carries `.isZoomed`: the ‹ › arrows are hidden and a swipe does not
  navigate. At 1x the swipe works as before.
- **A pinch pauses a running slideshow**, through the same switch as ■: the button shows ▶ and the
  per-page state records "stopped". Returning to 1x does **not** restart it; ▶ does, and pressing ▶
  on a zoomed picture first brings it back to 1x. The slideshow therefore never advances under a zoom.
- Any new picture (arrow, slideshow tick, size change on entering fullscreen) arrives at 1x, and
  closing the viewer (tap, `Escape`, `Backspace`) resets the zoom through `resetImageZoom()`.

### Detail Media Navigation

Portraits, posters and backdrops are all built by **one** function, `buildSwipeImageViewer()`, with
three thin wrappers (`buildPersonPortraitViewer`, `buildPosterSwipeViewer`,
`buildBackdropSwipeViewer`) that supply the images, the alt text, the CSS classes and the
auto-start default. Before VOICE-AGENT-169 they were three near-identical copies that had each
drifted to a different subset of the controls; a control added to the shared builder now appears on
all three.

For multi-image viewers (more than one image; a single image shows no control at all):

- Previous and next buttons are rendered as `.portraitNav` controls, **on all three viewers**
  (VOICE-AGENT-169; before that they existed on person portraits only).
- A `.personPortraitCounter` displays current image position.
- Swiping or clicking navigation changes the active image.
- Manual navigation, arrow or swipe, **stops a running slideshow**: a deliberate move by the user is
  not overwritten by the automatic one 2.6 s later.

### Slideshow

`.slideshowToggle` appears in the top-right of **every** multi-image viewer (VOICE-AGENT-169;
backdrops only before that). It is one button, not two: it shows ▶ when stopped and ■ while running,
and carries `aria-pressed` plus a `Start`/`Stop slideshow` label. The control remains visible in
normal and fullscreen modes. The interval (`SLIDESHOW_INTERVAL_MS`, 2600 ms) self-stops when the
viewer leaves the DOM (`viewer.isConnected`) or when the button is toggled.

**Auto-start differs by viewer, on purpose:**

| Viewer | Arrows | Toggle | Auto-start |
|---|---|---|---|
| Person portraits | yes | yes | **yes** |
| Movie/serie backdrops | yes | yes | **yes** |
| Movie/serie posters | yes | yes | **no** |

Posters stay manual because a movie page carries both a poster viewer and a backdrop viewer, and
opening it with two slideshows running side by side is noise, not a feature (decision 2026-08-27).
Under `prefers-reduced-motion: reduce` no viewer auto-starts and the button stays on ▶.

**Frame and running state are remembered per page and per viewer** in the history entry
(`entry.slideshowState`, alongside the scroll offset) and restored on Back/Forward: returning to a
page rebuilds each viewer on the frame that was showing when you left, not frame 1, and a slideshow
that was running **resumes** (VOICE-AGENT-082, widened by VOICE-AGENT-169). The state is keyed by
viewer kind (`portrait` / `poster` / `backdrop`) because a movie page has two viewers;
`captureSlideshowState()` snapshots every on-screen viewer at save-time and
`readPendingSlideshowState()` clamps a restored index to the images still available.

Two rules worth knowing, both learned from bugs:

- The pending state is read **non-destructively** and stays readable for the whole of
  `renderHistoryEntry()`. A detail page renders **twice** (once from the clicked record, once from
  the fetched detail), and the previous read-once handoff was consumed by the partial first render,
  so the real one silently fell back to frame 1.
- A **restored** state wins over the auto-start default in both directions: a slideshow the user had
  stopped stays stopped, one they had running resumes. Reduced motion suppresses the *default* only,
  never a state the user set by hand.

### Video Modal and Voice Trailer (VOICE-AGENT-070, VOICE-AGENT-207)

The **Videos** rail of a movie or series page opens a video in `.videoModalOverlay` /
`.videoModalFrame` (`openVideoModal()`), a YouTube or Vimeo embed with `autoplay=1`.

- **Two sizes.** The small window is 16:9, at most 960 px wide and never taller than the screen.
  The large window (`.videoModalFrame.isLarge`) fills the browser window at 16:9 with a small
  margin. A video opened **by a click** starts small; a trailer asked for **by voice** starts large.
- **`.videoModalSize`** (⤡ in the large window, ⤢ in the small one), next to the ✕, switches
  between the two. True fullscreen stays on YouTube's own button: a voice command cannot request
  it, since every browser demands a click or a key for fullscreen.
- **Closing**: ✕, a click on the dark backdrop, or `Escape`.
- **The microphone is shut while any video modal is open** (`videoModalOpen`, read by
  `canEnableMicrophone()`), so the soundtrack is never transcribed into turns; it reopens on close
  if the user had it open. Only one video modal exists at a time: opening another closes the first.
- **Voice trigger.** "Show me the trailer" on a movie or series page makes the model call
  `play_trailer`. The browser picks a Trailer before a Teaser before any other video, preferring the
  UI language, cuts anything the model was saying, and opens it large. The model is not asked to
  answer, so it stays silent over the video. With no video on the page, or no movie or series page
  on screen, it says so in one sentence. Voice only: the typed path has no trailer action yet.
- **iPhone / iPad**: Safari does not start a video with sound without a tap, and a voice command is
  not one, so there the window may open on a paused player that needs one tap.

Logs: `video_modal_opened` (`source` click/voice, `large`, `type`), `video_modal_resize`,
`video_modal_closed`, and the usual `tool_call_start` / `tool_call_success` for `play_trailer`.

## Voice Selection

There is no rendered voice selector in the current `index.html`.

Voice selection is currently server-side:

- `AGENT_VOICE` controls the configured Live voice.
- The server validates it against supported values before creating the Live session.
- Changing voice requires changing configuration and starting a new session.

If a visible voice selector is added later, this document should be updated with its state, validation, and session-lifecycle rules.

## Keyboard Shortcuts

Single-key shortcuts (VOICE-AGENT-087) drive the main controls from a physical keyboard. Each key is a thin wrapper over the matching button: it calls the button's own click handler, so every visibility/disabled/state rule documented above still applies. A shortcut is a **no-op when its button is hidden or disabled** (for example `N` does nothing until a conversation is active, and `⌫` / `⇧⌫` do nothing at the ends of history).

| Key | Control | Action |
| --- | --- | --- |
| `M` | Microphone toggle | In a session: close / open microphone input. Idle: starts a Live voice conversation. |
| `L` | Look | Opens (or closes) the photo source menu. |
| `N` | New conversation | Clears the UI and retained context (only while the New conversation button is visible). |
| `⌫` Backspace | History back | Steps back through the result history (browser-style). With an image fullscreen it closes the viewer instead (VOICE-AGENT-138). |
| `⇧⌫` Shift+Backspace | History forward | Steps forward through the result history. Also closes a fullscreen image viewer. |
| `Enter` | Submit question | Sends the typed question (existing behavior; badged for discoverability). |
| `?` | About | Opens the About screen (existing behavior). |
| `Esc` | Close | Closes the menu, image viewer, video modal, or splash (existing behavior). |

Guards (a keypress is ignored when any hold). Since VOICE-AGENT-138 the first three live in **one** predicate, `keyboardOwnedElsewhere(event)`, shared by both `keydown` listeners (the `Escape`/`?` one and the single-key one) so they can no longer drift apart:

- The focus is a text field (`INPUT`, `TEXTAREA`, or `contentEditable`), so typing is never intercepted — including Backspace inside the question box. **Note:** `submitQuestion()` does not blur the field, so after sending a typed question the focus stays there and a single-key shortcut still types a letter into the box until the user clicks elsewhere.
- The launch splash is active.
- A `.videoModalOverlay` is open: the YouTube iframe holds the focus and swallows keys anyway, so the app does not act behind it.
- The burger menu is open (single-key shortcuts only): it is a real modal with a focus trap and its own `Tab`/`Escape` handler. `?` is not blocked by it.
- `Ctrl`, `Meta`, or `Alt` is held (those combinations belong to the OS/browser). `Shift` is honored only for `Shift+Backspace`.

**Not a guard: a fullscreen image.** `body.imageViewerOpen` used to sit in the blocked list; it was removed by VOICE-AGENT-138 because the viewer owns the screen, not the keyboard, and it hides the very controls the shortcuts replace. See *Detail Media Fullscreen* above.

Visual affordances:

- Each main button carries a small `<kbd class="keyHint">` badge in its bottom-right corner showing its key. **The badges are hidden by request** (`.keyHint { display: none }` in `styles.css`): the shortcuts are no longer advertised in the UI, but the keydown handlers are untouched so every shortcut still works. The `<kbd>` markup and its styling remain in place; flip `display` back to `inline-flex` to restore the reminders. (Badges are also `pointer-events: none` so they never block a click.)
- Toggling the mic, opening Look, or starting a new conversation shows a floating status toast (`#shortcutToast`, `role="status"`, `aria-live="polite"`) pinned to the top-right corner. It auto-dismisses after ~1.5s, clears its text when hidden, and respects `prefers-reduced-motion`.

`showToast(label, icon)` in `app/static/app.js` is the reusable entry point; the shortcut handler and any future caller can surface a transient status the same way.

## Cinema Mode (VOICE-AGENT-235)

- Trigger: the page URL carries `?cinema=<slug>` (letters, digits, dashes). Nothing else changes the mode: no button opens it, and a page without the parameter never shows the stage.
- DOM: `#cinemaStage` (outside `<main>`, like the overlays) with `#cinemaPlayButton`, `#cinemaClock`, `#cinemaTitle`, the progress bar, `#cinemaBrick`, `#cinemaLine` (`#cinemaSpeaker` + `#cinemaText`) and the `#cinemaAudio` element. `body.cinemaMode` hides `<main>` entirely: no controls, no results panel, no status row, no launch splash or showcase, no Realtime session.
- States: *loading* (title reads "Loading the episode…"), *not built* (title explains that `tools/build-cinema-assets.py` has to run; nothing else is shown), *ready* (first brick and first line on screen, button "▶ Play", clock `00:00 / MM:SS`), *playing* (button "❚❚ Pause", progress bar grows, bricks and lines change on their `start_ms`), *paused* (button "▶ Play", picture frozen), *ended* (button "↻ Replay", last brick stays).
- Bricks: `title_card` (posters or cover with title, year, director, runtime), `quoted_frame` and `frame` (one frame with its caption, slow zoom), `split_frames` (two frames side by side, captions aligned at the bottom), `portraits` (a row of 2:3 portraits, name and caption under each, initials when there is no photo), `poster_wall` (a row of posters, title and year under each; one or two posters are drawn larger), `quote_card` (large quotation and attribution), `hold` (the previous brick stays). A new brick crossfades over the old one; under `prefers-reduced-motion` there is no crossfade and no zoom.
- The line: the speaker label and the text of the current beat; teal left border and label for the candide, purple for the expert.
- Keys (capture phase, so the app shortcuts M / L / N do nothing here): Space or K play/pause, ArrowLeft / ArrowRight seek five seconds, Home restarts. Seeking rebuilds the cue queue from the audio clock and repaints the beat under the playhead.
- Logging: `cinema_loaded`, `cinema_play`, `cinema_pause`, `cinema_ended`, `cinema_load_failed`, `cinema_audio_error`, `cinema_play_blocked`.

## State Summary

| State | Start | Stop | Mic toggle | Look | Text input | Status row | Results panel | Header | New conversation | Subtitles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Fresh page | visible/enabled | hidden | closed/enabled if dictation is supported | enabled | visible/enabled/empty | visible, `Idle` | hidden | visible | hidden | hidden |
| Voice unsupported browser | visible/disabled | hidden | closed/enabled for dictation if supported, otherwise disabled | enabled | visible/enabled | visible, `Idle` or unsupported error after failed start | hidden | visible | hidden | hidden |
| Text typed, no session | visible/enabled | hidden | closed/disabled | enabled | visible/enabled/non-empty | visible | unchanged | depends on results | unchanged | unchanged |
| Idle dictation listening | visible/enabled | hidden | open/enabled | enabled | visible/enabled/empty | visible unless results shown, `Dictation listening` | unchanged | depends on results | visible | unchanged |
| Idle dictation transcribing | visible/enabled until `/text-chat` starts | hidden | closed/disabled | enabled | visible/enabled/empty | visible unless results shown, `Transcribing speech`, then `Thinking in text` | may update | depends on results | visible | may show after response |
| Starting audio | hidden | visible/enabled | closed until track exists | enabled | visible/enabled | visible unless results shown, `Requesting microphone` | unchanged | depends on results | visible | unchanged |
| Audio connected | hidden | visible/enabled | open/enabled unless manually closed | enabled | visible/enabled | visible unless results shown, `Connected` | unchanged | depends on results | visible | unchanged |
| Listening | hidden | visible/enabled | open/enabled unless manually closed | enabled | visible/enabled | visible unless results shown, `Listening` | unchanged | depends on results | visible | unchanged |
| Thinking/responding by audio | hidden | visible/enabled | follows manual open/closed state | enabled | visible/enabled | visible unless results shown, `Thinking` or `Responding` | may become visible if tools run | hidden if results visible | visible | may show top user transcript and bottom assistant transcript when their subtitle flags are active |
| Typed Realtime turn | hidden | visible/enabled | follows manual open/closed state | enabled | visible/enabled/cleared | visible unless results shown, `Thinking`, `Responding`, then `Connected` | may become visible if tools run | hidden if results visible | visible | may show bottom assistant transcript when spoken subtitles are active |
| Photo attached, not yet asked about (VOICE-AGENT-183) | unchanged | unchanged | unchanged | enabled | visible/enabled, focused, submit arrow visible | `Attaching the photo`, then back to `Listening`/`Idle` | unchanged, nothing repainted | unchanged | visible | unchanged |
| Photo turn during a session (VOICE-AGENT-180) | hidden | visible/enabled | closed while the photo is read, then follows manual state | enabled | visible/enabled/cleared | visible unless results shown, `Reading the photo`, `Responding`, then `Connected` | visible and cleared, then the recognised entry | hidden if results visible | visible | may show `📷 Photo` in the user lane, or the spoken question, and the answer in the assistant lane |
| Picture dragged over the page (VOICE-AGENT-184) | unchanged | unchanged | unchanged | enabled | unchanged | unchanged | unchanged behind the veil | unchanged | unchanged | unchanged |
| Tool search loading | depends on session/text | depends on session | depends on session/manual state | enabled | visible/enabled | hidden | visible with searching answer block | hidden | visible | unchanged |
| Search results visible | depends on session/text | depends on session | depends on session/manual state | enabled | visible/enabled | hidden | visible with answer/cards | hidden | visible | unchanged |
| Detail page visible | depends on session/text | depends on session | depends on session/manual state | enabled | visible/enabled | hidden | visible with detail page | hidden | visible | unchanged |
| `/text-chat` request in flight | visible/enabled unless Realtime is unsupported | hidden unless audio stop occurred first | closed/disabled unless audio still running | enabled | visible/enabled/cleared | visible unless results shown, `Thinking in text` | may update | depends on results | active if results render | may show after response |
| `/text-chat` response complete | visible if input empty and no session | hidden | closed/enabled if dictation is supported and no session | enabled | visible/enabled | visible unless results shown, `Text response` | visible if tools returned UI | hidden if results visible | visible if results rendered | visible while chunks play |
| Error | depends on session/text | depends on session | depends on session/manual state | enabled | visible/enabled | visible unless results shown, error text | unchanged | depends on results | unchanged | may show text error |
| Stop clicked | visible if input empty | hidden | closed/enabled if dictation is supported | enabled | visible/enabled | visible unless results shown, `Idle` | unchanged | depends on results | unchanged | unchanged |
| New conversation clicked | visible | hidden | closed/enabled if dictation is supported | enabled | visible/enabled | visible, `Idle` | hidden and cleared | visible | hidden | hidden and timer cleared |

## Implementation Notes For Future Changes

- `updateSessionButtons()` shows the menu's End session action only while connected and refreshes the microphone toggle.
- When `sessionRunning` is false, `#microphoneToggleButton` starts a Live voice conversation. A typed question instead starts a Live conversation with the microphone closed.
- The Look button has no state function: it is an action button, and the only Look state that exists is `lookAttachedImage` (rendered by `renderLookAttachment()`) and `lookMenuOpen`.
- `releaseLookAttachment()` is the only place that revokes the attached photo's object URL; anything that drops the attachment must go through it.
- `confirmLookCapture()` owns the one decision of which path a photo takes; `sendLookVoiceTurn()` owns the voice turn end to end (interrupt, search, render, inject, ask for a response). `lookVoiceTurnBlock()` is the whitelist of what the voice model may read of a picture turn, and `fitLookVoiceTurnBlock()` the only place the clues are allowed to be trimmed.
- `beginLookCaptureHold()` / `endLookCaptureHold()` bracket the window where the page may be in the background with a live session; `healVoiceSessionAfterCapture()` is the single repair path and `replaceLocalAudioTrack()` the only place a live session's microphone track is swapped. A reconnect must never be started from inside the hold.
- Two predicates, two questions (VOICE-AGENT-181). `hasQuestionToSend()` answers "is there anything to send" and drives `#submitQuestionButton`; `hasQuestionText()` answers "is there typed text to replace" and drives the mic label and the cancel-before-dictating branch of `toggleMicrophone()`. Widening `hasQuestionText()` instead of adding the second one would break both mic behaviors as soon as a photo is attached.
- `setStatus()` is the single source of truth for status text and dot color.
- `resultsPanel.hidden` is the trigger for compact results mode.
- `renderText2SqlResult()` owns the answer block, result cards, query details toggle, and search pagination state.
- `renderEntityDetailOutput()` owns entity-detail result states.
- `currentPageViewSignature` prevents identical full search/detail renders from clearing and rebuilding `#resultsContent`.
- `setActiveSpokenCard()` owns spoken-card highlight exclusivity; call `clearActiveSpokenCard()` before replacing result content.
- `showSubtitleText()` owns assistant subtitle queue replacement and display.
- `showUserSubtitleText()` owns the top user transcript lane display.
- `clearConversationUi()` clears results but does not explicitly clear subtitles.
- `startNewConversation()` is the full UI/context reset path; it calls `cancelAssistantOutput()` before clearing the UI so active audio, in-flight text responses, and subtitle playback stop immediately.
- The text input remains enabled in all current states; changing that would require new explicit disabled-state rules.
