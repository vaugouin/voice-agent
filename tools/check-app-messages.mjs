// Offline check of the app messages and of the persona offer in app/static/app.js: priority,
// once per conversation, expiry, withdrawal, screen busy, and which utterances reveal the
// language of the speaker. app.js has no module system, so the two blocks are cut out of it by
// their markers and run in a sandbox with a fake clock; drawing the message is stubbed.
//
// Run from the repo root:  node tools/check-app-messages.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "app", "static", "app.js"), "utf8").replace(/\r\n/g, "\n");
const lexicons = readFileSync(join(root, "app", "lexicons.json"), "utf8");
const uiTexts = ["en", "fr"].map((code) => `${code}: ${readFileSync(join(root, "app", "lang", `${code}.json`), "utf8")}`).join(", ");
function region(from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  if (start < 0 || end < 0) throw new Error(`region ${from} not found`);
  return source.slice(start, end);
}

const code = `
const LEXICONS = ${lexicons};
let now = 1000, timers = [], timerId = 0, busy = false, drawn = null, logs = [], stored = {};
const Date = { now: () => now };
const setTimeout = (run, delay) => { timers.push({ id: ++timerId, at: now + delay, run }); return timerId; };
const clearTimeout = (id) => { timers = timers.filter((timer) => timer.id !== id); };
const window = { __UI_TEXTS__: { ${uiTexts} }, setTimeout, localStorage: { getItem: (key) => stored[key] ?? null, setItem: (key, value) => { stored[key] = value; } } };
function advance(ms) {
  const end = now + ms;
  for (;;) {
    const due = timers.filter((timer) => timer.at <= end).sort((a, b) => a.at - b.at)[0];
    if (!due) break;
    timers = timers.filter((timer) => timer !== due);
    now = due.at;
    due.run();
  }
  now = end;
}
const appMessageSurfaceBusy = () => busy;
const renderAppMessage = (message) => { drawn = message; };
const hideAppMessage = () => { drawn = null; };
const clientLog = (name, data) => logs.push([name, data]);
const appUrl = (path) => path;
let sessionRunning = true, liveSessionReady = true, realtimeSessionSoul = "default", activePersona = null;
const persona = (slug, language, label = slug) => ({ slug, language, label, avatar: slug });
let personaCatalog = [persona("default", "en"), persona("chatterbox", "en"), persona("scholar", "en"), persona("video-store", "en"),
  persona("companion-fr", "fr", "Cinema companion, in French"), persona("french-brise", "fr", "French cinema, Brise"), persona("french-sillage", "fr", "French cinema, Sillage")];
${region("const UI_TEXTS =", "// End of the interface text lookup.")}
${region("function foldLanguageText(", "\nfunction normalizedIntentText(")}
const PERSONA_STORAGE_KEY = "soul", SOUL_SLUG_PATTERN = /^[a-z0-9-]+$/;
let sessionSoulOverride = "", browser = "en";
const startLanguage = () => browser, pageLanguage = () => browser, pageText = (key, values) => textIn(browser, key, values);
const normalizeUiLanguage = (language) => language === "fr" ? "fr" : "en", storedSoulPreference = () => stored[PERSONA_STORAGE_KEY] ?? null;
window.location = { search: "" };
${region("const FRENCH_DEFAULT_SOUL", "// VOICE-AGENT-118: Realtime voice for this page load")}
${region("function personaDisplayName(", "\nfunction renderPersonaPicker(")}
${region("// App messages (2026-12-24)", "// End of the message queue")}
${region("// Persona offer (VOICE-AGENT-286)", "function switchConversationPersona(")}
const document = { querySelector: () => null };
const BYOK_REQUIRED = false, WELCOME_SPOKEN_QUESTION_USD = 0.09, T2S_GRID_REPRESENTATIONS = ["card-grid", "value-cards"];
let spokenQuestionUsd = null, activeUiLanguage = "en", textChatInFlight = false, userMicrophoneOpen = false;
let backendBusy = false, liveInputTranscript = "", t2sView = null, asked = [], currentSearchState = null;
const resultsPanel = { hidden: false }, questionInput = { value: "", focus: () => asked.push("focus") };
const liveBackendBusy = () => backendBusy, liveAgentSpeaking = () => false, realtimeUnavailableReason = () => "";
const text2SqlChipOptions = (upstream) => upstream.chips || [], text2SqlRepresentationLabel = (rep) => rep;
const detailRequestFromRecord = (record) => record?.ID_MOVIE ? { id: record.ID_MOVIE } : null;
const runShowcaseQuestion = (question) => asked.push(question);
const showRecordDetail = async (record) => { learnTip("card"); asked.push(record.ID_MOVIE); };
const switchText2SqlRepresentation = (rep) => { t2sView.rep = rep; };
const toggleMicrophone = () => { userMicrophoneOpen = true; };
const log = () => {};
const flattenSampleTree = (categories) => categories.map((question) => ({ question }));
let fetch = () => new Promise(() => {});  // the server's list never arrives, unless a check gives one
class URL { constructor(text) { this.text = text; this.searchParams = { set() {} }; } toString() { return this.text; } }
${region("const exampleQuestions = new Map()", "// Welcome of a first visit")}
// One question and its answer, up to the moment a tip may appear.
function turn({ entity = "movie", chips = ["card-grid", "cover-flow", "table"], extraction = {}, spoken = false, rows = 3, query = "Best thrillers of the seventies?" } = {}) {
  noteTipQuestion({ spoken });
  const upstream = { result_entity: entity, chips, entity_extraction: extraction };
  noteTipSearch(upstream);
  t2sView = { upstream, chips, rep: "card-grid", body: { isConnected: true },
    rows: Array.from({ length: rows }, (_, index) => ({ data: { ID_MOVIE: index + 1 } })) };
  currentSearchState = { query };
  noteTipAnswer();
  advance(2500);
}
const tips = { turn, learnTip, setTipsEnabled, tipsEnabled, asked: () => asked, view: () => t2sView.rep,
  set: (values) => { if ("busy" in values) backendBusy = values.busy; if ("draft" in values) questionInput.value = values.draft;
    if ("language" in values) activeUiLanguage = values.language; },
  examples: (language, questions) => exampleQuestions.set(language, questions), among: exampleQuestionsAmong,
  load: loadExampleQuestions, setFetch: (value) => { fetch = value; },
  newConversation: () => { resetAppMessages(); resetTips(); t2sView = null; },
  fresh: () => { reset(); tipsLearned.clear(); resetTips(); t2sView = null; asked = []; userMicrophoneOpen = false; activeUiLanguage = "en"; } };
// The idle pause, with a session whose closing is confirmed by closed().
let manuallyStopped = false, lookCaptureHoldActive = false, stops = 0;
const stop = () => { manuallyStopped = true; stops += 1; };
${region("const IDLE_PAUSE_MS", "// End of the idle pause.")}
const idle = { exchange: noteExchange, pause: pauseIfIdle, stops: () => stops, asked: () => asked,
  open: ({ microphone = true } = {}) => { sessionRunning = true; manuallyStopped = false; userMicrophoneOpen = microphone; stops = 0; asked = []; noteExchange(); },
  closed: () => { sessionRunning = false; announceIdlePause(); },
  set: (values) => { if ("busy" in values) backendBusy = values.busy; if ("hold" in values) lookCaptureHoldActive = values.hold;
    if ("running" in values) sessionRunning = values.running; if ("microphone" in values) userMicrophoneOpen = values.microphone; },
  microphone: () => userMicrophoneOpen };
const shown = () => drawn?.id ?? null;
const reset = () => { resetAppMessages(); busy = false; stored = {}; realtimeSessionSoul = "default"; };
const startSoul = (language, { chosen = null, search = "", allowed = true } = {}) => {
  browser = language; stored = chosen ? { [PERSONA_STORAGE_KEY]: chosen } : {}; window.location.search = search; languageDefaultSoulAllowed = allowed;
  return soulPreference();
};
globalThis.api = { tips, idle, startSoul, utteranceLanguage, enqueueAppMessage, withdrawAppMessage, closeAppMessage, resetAppMessages, considerPersonaOffer,
  personasToOffer, advance, shown, reset, drawn: () => drawn, logs, stored: () => stored,
  setBusy: (value) => { busy = value; }, setSoul: (slug) => { realtimeSessionSoul = slug; }, P: APP_MESSAGE_PRIORITY };`;
const sandbox = { console, URLSearchParams };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const api = sandbox.api;

let failures = 0;
let passes = 0;
function check(label, actual, expected) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passes += 1;
  else {
    failures += 1;
    console.log(`FAIL ${label}\n  expected ${JSON.stringify(expected)}\n  actual   ${JSON.stringify(actual)}`);
  }
}

const utterances = {
  fr: ["Quels films a réalisés Agnès Varda ?", "Qui a réalisé Les Quatre Cents Coups ?", "Et lequel est le plus ancien ?",
    "Parle-moi de Show Me a Hero", "Est-ce que tu connais Billy Wilder ?", "Je voudrais voir des westerns italiens",
    "Qui a réalisé The Good, the Bad and the Ugly ?", "Bonjour, quels sont les meilleurs films de Kurosawa ?",
    "Montre-moi les films de Jean Gabin", "Combien de films a tournés Belmondo ?"],
  en: ["Show me the best thrillers of the seventies", "Who directed Les Quatre Cents Coups?", "Which one is the oldest?",
    "Tell me about Le Fabuleux Destin d'Amélie Poulain", "What films did Agnès Varda direct?", "I want to watch a western",
    "How many movies did Truffaut make?", "Who played in Qui a tué Bambi?"],
  none: ["Les Quatre Cents Coups", "Le Fabuleux Destin d'Amélie Poulain", "À bout de souffle", "Agnès Varda", "Oui, merci",
    "The Good, the Bad and the Ugly", "Once Upon a Time in the West", "Les Parapluies de Cherbourg", "Catch Me If You Can",
    "Show Me a Hero", "Qui a peur de Virginia Woolf ?", "Un film de Claude Sautet", "Jean-Paul Belmondo et Alain Delon", "", "OK thanks"],
};
for (const [language, texts] of Object.entries(utterances)) {
  for (const text of texts) check(`language of "${text}"`, api.utteranceLanguage(text), language === "none" ? null : language);
}

const message = (id, priority, more = {}) => ({ id, priority, title: id, ...more });
api.reset();
api.setBusy(true);
api.enqueueAppMessage(message("tip", api.P.tip));
api.enqueueAppMessage(message("offer", api.P.recommendation));
api.enqueueAppMessage(message("offer-2", api.P.recommendation));
check("nothing while another surface owns the screen", api.shown(), null);
api.setBusy(false);
api.advance(1000);
check("highest priority first", api.shown(), "offer");
api.closeAppMessage("dismissed");
check("a pause between two messages", api.shown(), null);
api.advance(3000);
check("same priority: first come, first served", api.shown(), "offer-2");
api.enqueueAppMessage(message("notice", api.P.notice));
check("a higher priority takes the place", api.shown(), "notice");
api.closeAppMessage("action");
api.advance(3000);
check("the one it replaced comes back", api.shown(), "offer-2");
api.advance(16000 + 3000);
check("closes by itself, then the last one", api.shown(), "tip");
check("closed is seen: refused", api.enqueueAppMessage(message("offer", api.P.recommendation)), false);
api.resetAppMessages();
check("a new conversation forgets", api.enqueueAppMessage(message("offer", api.P.recommendation)), true);

api.reset();
api.setBusy(true);
api.enqueueAppMessage(message("late", api.P.tip, { expiresMs: 5000 }));
api.advance(6000);
api.setBusy(false);
api.advance(5000);
check("out of date: dropped", api.shown(), null);
check("not eligible: dropped", (api.enqueueAppMessage(message("no", api.P.tip, { isEligible: () => false })), api.shown()), null);
api.enqueueAppMessage(message("once", api.P.tip, { oncePer: "device" }));
api.closeAppMessage("dismissed");
api.resetAppMessages();
check("once per device survives a new conversation", api.enqueueAppMessage(message("once", api.P.tip, { oncePer: "device" })), false);

api.reset();
api.enqueueAppMessage(message("tip", api.P.tip));
api.enqueueAppMessage(message("welcome", api.P.welcome, { oncePer: "device", expiresMs: Infinity, durationMs: Infinity }));
api.advance(3600000);
check("the welcome comes first and never closes by itself", api.shown(), "welcome");
api.closeAppMessage("look_first");
api.resetAppMessages();
check("the welcome is shown once per device", api.enqueueAppMessage(message("welcome", api.P.welcome, { oncePer: "device" })), false);

api.reset();
api.considerPersonaOffer("Who directed Les Quatre Cents Coups?");
check("English persona, English question: nothing", api.shown(), null);
api.considerPersonaOffer("Quels films a réalisés Agnès Varda ?");
check("English persona, French question", [api.shown(), api.drawn()?.actions.map((action) => action.label)], ["persona-offer-fr", ["Tout le cinéma"]]);
api.considerPersonaOffer("Which one is the oldest?");
check("back to English: withdrawn", api.shown(), null);
api.considerPersonaOffer("Et lequel est le plus ancien ?");
check("withdrawn is not seen", api.shown(), "persona-offer-fr");
api.closeAppMessage("dismissed");
api.advance(5000);
api.considerPersonaOffer("Quels films a réalisés Agnès Varda ?");
api.advance(5000);
check("refused: no more in this conversation", api.shown(), null);
api.setSoul("french-brise");
api.considerPersonaOffer("Show me the best thrillers of the seventies");
check("French persona, English question", [api.shown(), api.drawn()?.actions.map((action) => action.id)], ["persona-offer-en", ["default"]]);
api.reset();
api.setSoul("french-brise");
api.stored()["voiceAgent.lastPersona.en"] = "scholar";
api.considerPersonaOffer("Show me the best thrillers of the seventies");
check("last English persona first", api.drawn()?.actions.map((action) => action.id), ["scholar", "default"]);

const { tips } = api;
const click = () => { const action = api.drawn().actions[0]; api.closeAppMessage("action"); action.run(); };
tips.fresh();
tips.turn();
check("first list: the poster tip", [api.shown(), api.drawn()?.actions[0].label], ["tip-card", "Open the first one"]);
click();
tips.turn();
check("second result with chips: the other form", [api.shown(), api.drawn()?.actions[0].label], ["tip-view", "cover-flow"]);
click();
check("its button switches the form", tips.view(), "cover-flow");
tips.turn();
check("two per conversation", api.shown(), null);
tips.newConversation();
tips.turn();
check("new conversation: each tip once per device", api.shown(), null);
tips.fresh();
["card", "view", "voice"].forEach(tips.learnTip);
tips.turn(); tips.turn(); tips.turn();
check("no question to suggest while the server's list is unknown", api.shown(), null);
tips.examples("en", ["Another question"]);
tips.turn();
check("nor when the server does not list it", api.shown(), null);
const awardQuestion = "Who won the Academy Award for Best Actress in 1982?";
tips.examples("en", ["Another question", awardQuestion]);
tips.fresh();
["card", "view"].forEach(tips.learnTip);
tips.turn(); tips.turn(); tips.turn();
check("three questions on films: the awards", [api.shown(), api.drawn()?.actions[0].label], ["tip-awards", awardQuestion]);
click();
check("its button asks the listed question, to the letter", tips.asked(), [awardQuestion]);
tips.newConversation();
tips.turn(); tips.turn(); tips.turn();
check("three typed questions: the microphone", api.shown(), "tip-voice");

tips.fresh();
["card", "view"].forEach(tips.learnTip);
tips.turn(); tips.turn({ extraction: { Award_name1: "Oscar" } }); tips.turn({ spoken: true });
check("award asked and voice used: nothing left to teach", api.shown(), null);

tips.fresh();
tips.set({ busy: true });
tips.turn();
check("not while the agent works", api.shown(), null);
tips.set({ busy: false, draft: "And" });
api.advance(3000);
check("not while the user types", api.shown(), null);
tips.set({ draft: "" });
api.advance(1500);
check("then once it is quiet", api.shown(), "tip-card");

tips.fresh();
tips.set({ language: "fr" });
tips.turn();
check("in French", api.drawn()?.actions[0].label, "Ouvrir la première");
api.closeAppMessage("dismissed");
tips.turn();
api.closeAppMessage("dismissed");
check("two refusals in a row: off", tips.tipsEnabled(), false);
tips.newConversation();
tips.turn(); tips.turn();
check("off: nothing", api.shown(), null);
tips.setTipsEnabled(true);
tips.turn();
check("switched on again", api.shown() !== null, true);

check("examples: the preferred ones the server lists, then others",
  tips.among("en", ["Not listed", awardQuestion], 2), [awardQuestion, "Another question"]);
check("no list, no example", tips.among("fr", ["Quels acteurs ont joué le Joker ?"], 3), []);
tips.setFetch(async () => ({ ok: false, status: 502 }));
await tips.load("de");
check("a failed list gives no example", tips.among("de", ["x"], 3), []);
tips.setFetch(async () => ({ ok: true, json: async () => ({ categories: ["Frage"] }) }));
await tips.load("de");
check("and is asked again", tips.among("de", ["Frage"], 1), ["Frage"]);

api.reset();
check("English browser: the server's default", api.startSoul("en"), null);
check("French browser, nothing chosen: the French companion", api.startSoul("fr"), "companion-fr");
check("a choice wins", api.startSoul("fr", { chosen: "scholar" }), "scholar");
check("so does the URL", api.startSoul("fr", { search: "?soul=default" }), "default");
check("and a deployment with its own persona", api.startSoul("fr", { allowed: false }), null);

const { idle } = api;
api.reset();
idle.open();
api.advance(179000);
check("idle: not before three minutes", [idle.pause(), idle.stops()], [false, 0]);
idle.exchange();
api.advance(179000);
check("idle: an exchange starts the clock again", idle.pause(), false);
api.advance(1000);
check("idle: closed after three minutes", [idle.pause(), idle.stops(), idle.pause()], [true, 1, false]);
check("idle: no message before the session is closed", api.shown(), null);
idle.closed();
check("idle: then it says why", [api.shown(), api.drawn()?.actions[0].id], ["idle-pause", "resume"]);
api.advance(3600000);
check("idle: still there an hour later", api.shown(), "idle-pause");
idle.set({ microphone: false });
click();
check("idle: resume opens the microphone", [idle.microphone(), api.shown()], [true, null]);
idle.open({ microphone: false });
api.advance(200000);
api.setBusy(true);
idle.pause(); idle.closed();
api.advance(600000);
check("idle: a video on screen, the message waits", api.shown(), null);
api.setBusy(false);
api.advance(2000);
check("idle: second pause, typed conversation", [api.shown(), api.drawn()?.actions[0].id], ["idle-pause", "type"]);
click();
check("idle: the cursor goes to the question box", idle.asked(), ["focus"]);
idle.open();
api.advance(200000);
idle.set({ busy: true });
check("idle: not during a search", idle.pause(), false);
idle.set({ busy: false });
check("idle: and the answer gets its full three minutes", idle.pause(), false);
api.advance(200000);
idle.set({ hold: true });
check("idle: not while the camera is open", idle.pause(), false);
idle.set({ hold: false });
idle.closed();
check("idle: a session closed by the user says nothing", api.shown(), null);

console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
