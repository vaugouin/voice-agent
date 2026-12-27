const stopButton = document.querySelector("#stopButton");
const microphoneToggleButton = document.querySelector("#microphoneToggleButton");
const speakerToggleButton = document.querySelector("#speakerToggleButton");
const lookToggleButton = document.querySelector("#lookToggleButton");
const lookMenu = document.querySelector("#lookMenu");
const lookCameraInput = document.querySelector("#lookCameraInput");
const lookLibraryInput = document.querySelector("#lookLibraryInput");
const lookPreviewOverlay = document.querySelector("#lookPreviewOverlay");
const lookPreviewImage = document.querySelector("#lookPreviewImage");
const lookPreviewNote = document.querySelector("#lookPreviewNote");
const lookPreviewUseButton = document.querySelector("#lookPreviewUseButton");
const lookPreviewRetakeButton = document.querySelector("#lookPreviewRetakeButton");
const lookPreviewCancelButton = document.querySelector("#lookPreviewCancelButton");
const lookAttachment = document.querySelector("#lookAttachment");
const lookAttachmentThumb = document.querySelector("#lookAttachmentThumb");
const lookAttachmentThumbButton = document.querySelector("#lookAttachmentThumbButton");
const lookAttachmentLabel = document.querySelector("#lookAttachmentLabel");
const lookAttachmentRemoveButton = document.querySelector("#lookAttachmentRemoveButton");
const lookDropOverlay = document.querySelector("#lookDropOverlay");
const panel = document.querySelector(".panel");
const appTitle = document.querySelector(".appHeader h1");
const historyBackButton = document.querySelector("#historyBackButton");
const historyForwardButton = document.querySelector("#historyForwardButton");
const questionInput = document.querySelector("#questionInput");
const submitQuestionButton = document.querySelector("#submitQuestionButton");
const newConversationButton = document.querySelector("#newConversationButton");
const shortcutToast = document.querySelector("#shortcutToast");
const shortcutToastIcon = document.querySelector("#shortcutToastIcon");
const shortcutToastLabel = document.querySelector("#shortcutToastLabel");
const appMenuButton = document.querySelector("#appMenuButton");
const appMenuBackdrop = document.querySelector("#appMenuBackdrop");
const appMenuDrawer = document.querySelector("#appMenuDrawer");
const appMessageElement = document.querySelector("#appMessage");
const welcomeDialog = document.querySelector("#welcomeDialog");
const appMenuTitle = document.querySelector("#appMenuTitle");
const appMenuBackButton = document.querySelector("#appMenuBackButton");
const appMenuCloseButton = document.querySelector("#appMenuCloseButton");
const appMenuIndexScreen = document.querySelector("#appMenuIndexScreen");
const appMenuSettingsScreen = document.querySelector("#appMenuSettingsScreen");
const appMenuAboutScreen = document.querySelector("#appMenuAboutScreen");
const appMenuSettingsButton = document.querySelector("#appMenuSettingsButton");
const appMenuAboutButton = document.querySelector("#appMenuAboutButton");
const spokenSubtitlesMenuToggle = document.querySelector("#spokenSubtitlesMenuToggle");
const userTranscriptSubtitlesMenuToggle = document.querySelector("#userTranscriptSubtitlesMenuToggle");
const statusText = document.querySelector("#statusText");
const statusDot = document.querySelector("#statusDot");
const logEl = document.querySelector("#log");
const remoteAudio = document.querySelector("#remoteAudio");
let liveAudioSender = null;
let liveSilenceContext = null;
let liveSilenceSource = null;
let liveSilenceTrack = null;
let liveSessionReady = false;
let speakerOutputEnabled = true;
let liveInputTranscript = "";
let liveOutputTranscript = "";
let liveInputTranscriptTimer = null;
let liveOutputTranscriptTimer = null;
let liveInputTranscriptStartMs = null;
let liveInputTranscriptEndMs = null;
let liveOutputTranscriptStartMs = null;
let liveOutputTranscriptEndMs = null;
let liveInputTranscriptFragments = 0;
let liveOutputTranscriptFragments = 0;
const liveBackendResponses = new Map();
let liveClientEventSerial = 0;
let liveTypedTurnPending = false;
const resultsPanel = document.querySelector("#resultsPanel");
const resultsContent = document.querySelector("#resultsContent");
const resultsLoader = document.querySelector("#resultsLoader");
const loadMoreButton = document.querySelector("#loadMoreButton");
const resultsEnd = document.querySelector("#resultsEnd");
const subtitleOverlay = document.querySelector("#subtitleOverlay");
const userSubtitleOverlay = document.querySelector("#userSubtitleOverlay");
const personaBadge = document.querySelector("#personaBadge");
const personaBadgeImage = document.querySelector("#personaBadgeImage");
const queryDetailsDock = document.createElement("div");
queryDetailsDock.id = "queryDetailsDock";
queryDetailsDock.className = "queryDetailsDock";
queryDetailsDock.hidden = true;

// Launch showcase: an auto-scrolling wall of sample questions and their result
// previews, shown only at launch while there is no user query. Lives in its own
// container (outside #resultsPanel) so it does not trigger compact results mode and
// keeps the header/controls visible.
const launchShowcase = document.createElement("section");
launchShowcase.id = "launchShowcase";
launchShowcase.className = "launchShowcase";
launchShowcase.hidden = true;
{
  const statusRow = document.querySelector(".status");
  if (statusRow && statusRow.parentNode) {
    statusRow.parentNode.insertBefore(launchShowcase, statusRow.nextSibling);
  } else {
    panel.append(launchShowcase);
  }
}
let launchShowcaseRaf = null;
let launchShowcaseDismissed = false;
let launchShowcaseData = null;
let launchShowcaseLoading = false;
let showcaseResizeReflowBound = false; // VOICE-AGENT-074: window-resize re-flow bound once
let launchShowcaseLoadPromise = null;
// VOICE-AGENT-097: a hand gesture pauses the showcase wall, which resumes this long after
// the LAST interaction. Philippe's call: the wall stays alive, but you get time to read a
// row you just pulled back.
const SHOWCASE_RESUME_DELAY_MS = 5000;
let showcaseInteractionTimer = null;
let showcaseUserPaused = false;
// VOICE-AGENT-098: how many DISTINCT samples one lane holds before it loops. Each lane
// renders its samples twice (the seamless wrap), so a lane carries 2x this many groups.
//
// Why it is capped at all: the wall used to take 300 samples spread over 2-6 lanes, i.e.
// 100-300 groups per lane once doubled — a scrollWidth of 140k-420k px and 900-2700 elements
// per lane. On iOS that made WebKit drop the first swipes for seconds while it tiled such a
// huge scroll layer, then run fine once built (iPad + iPhone, Safari and Chrome alike);
// .detailVisualRail, ~5k px, always swiped instantly on the same device.
//
// Why 12 costs nothing: at ~72px/s a lane crosses roughly one group per second-and-a-half, so
// 12 groups is ~4 minutes before the loop repeats — far longer than anyone watches a launch
// wall — and a viewer only ever sees 1-2 groups per lane in a 30s glance. The old wall built
// ~100x more DOM than it could possibly show.
const SHOWCASE_SAMPLES_PER_LANE = 12;

const launchSplash = document.createElement("section");
launchSplash.id = "launchSplash";
launchSplash.className = "launchSplash";
launchSplash.setAttribute("aria-label", "Launch screen");
launchSplash.setAttribute("role", "status");
launchSplash.tabIndex = -1;
launchSplash.hidden = true;
document.body.append(launchSplash);
let launchSplashHasRun = false;
let launchSplashActive = false;
let launchSplashDone = false;
let launchSplashSkipped = false;
let launchSplashHoldTimer = null;
let launchSplashHoldResolver = null;

let pc;
let dc;
let localStream;
let localAudioTrack;
let sessionRunning = false;
let textChatInFlight = false;
let dictationActive = false;
let dictationTranscribing = false;
let dictationStream;
let dictationRecorder;
let dictationChunks = [];
let dictationMimeType = "";
let dictationStopReason = "";
let dictationDiscard = false;
let dictationRecordStartedAt = 0;
let dictationMaxTimer = null;
let dictationAudioContext = null;
let dictationAnalyser = null;
let dictationAnimationFrame = null;
let dictationSilenceStartedAt = null;
let dictationSpeechDetected = false;
let dictationGeneration = 0;
let dictationAbortController = null;
let textChatAbortController = null;
let textChatGeneration = 0;
let subtitleTimer = null;
let userSubtitleTimer = null;
let subtitleQueue = [];
let activeSpokenCardIndex = null;
// VOICE-AGENT-085: page-scoped counter that assigns a unique `data-result-index` to
// highlightable detail-page rail cards (recommendations, similar, collection, cast…),
// so the spoken-card highlight works on an entity detail page the same way it does on a
// search result grid. Reset at the start of each detail render.
let detailSpokenCardIndexCounter = 0;
let assistantSpokenHighlightBuffer = "";
let spokenAudioHighlightTimer = null;
let spokenAudioHighlightCues = [];
let spokenAudioHighlightCueKeys = new Set();
let spokenAudioHighlightPlaying = false;
let spokenAudioHighlightStartedAt = 0;
// VOICE-AGENT-124: the Realtime model front-loads its focus_result_card calls (all cards in a
// ~20 ms burst at the start of a response) instead of pacing them to its speech, so applying
// each immediately made the highlight flash through every card up front. We defer a lone focus
// briefly and, if a second call arrives within the burst window, treat the response as a
// front-loaded enumeration and stop applying focus calls directly — the audio-timed cue path
// (title + discriminator) then drives the highlight in sync with the voice. Reset each turn.
let lastStructuredFocusAt = 0;
let structuredFocusBurstActive = false;
let pendingStructuredFocusIndex = null;
let pendingStructuredFocusTimer = null;
const STRUCTURED_FOCUS_BURST_WINDOW_MS = 800;
const STRUCTURED_FOCUS_APPLY_DELAY_MS = 250;
let structuredCardFocusActive = false;
let spokenSubtitlesActive = false;
let userTranscriptSubtitlesActive = false;
let realtimeSpokenSubtitleBuffer = "";
let realtimeSpokenSubtitleChunks = [];
let realtimeSpokenSubtitleIndex = 0;
let realtimeSpokenSubtitlePlaying = false;
let realtimeSpokenSubtitleStartedAt = 0;
let realtimeSpokenSubtitleFinal = false;
let realtimeSpokenSubtitleAudioStopped = false;
let realtimeSpokenSubtitleLastText = "";
let realtimeSpokenSubtitleSawDelta = false;
let pendingRealtimeTextTurns = [];
let appMenuPreviouslyFocused = null;
let appMenuScreenReturnFocus = null;
const handledCallIds = new Set();
let currentSearchState = null;
// VOICE-AGENT-108: the active name_ambiguity cluster (from the last search), so a click on
// a candidate card can be treated as the user's disambiguation choice. Null when the last
// result was not ambiguous. { entity, ids:Set<string>, candidates:[{id, display, discriminator}] }.
let pendingDisambiguation = null;
let currentDetailState = null;
// VOICE-AGENT-207: true while a video modal is on screen. Read by canEnableMicrophone(): the
// microphone stays shut for the whole playback and syncMicrophone() reopens it on close, so the
// trailer's soundtrack is never transcribed into turns. One modal at a time; a second open
// (a voice request over a clicked video) closes the first through closeActiveVideoModal.
let videoModalOpen = false;
let closeActiveVideoModal = null;

let loadingDetailCollections = new Set();

// Two languages live side by side. The page itself (control row, status line, menu, Settings, About,
// key dialogs, welcome) follows the BROWSER, once, at load: pageText() and pageFr() below. The
// results follow the CONVERSATION: activeUiLanguage, re-read from each question, starting from the
// browser's language. Never word the page with activeUiLanguage: until 2.0.9 the menu did, and one
// question in the other language left it half English, half French.
//
// French of the page's fixed texts, keyed by the English of index.html and of the setStatus() calls.
// A text missing here stays in English, so an English wording changed there must be changed here too.
const PAGE_TEXTS_FR = {
  "Open menu": "Ouvrir le menu",
  "Audio output on": "Son activé",
  "Audio output off": "Son coupé",
  "Mic On": "Micro ouvert",
  "Look": "Montrer une image",
  "Look closed": "Menu image fermé",
  "Back": "Retour",
  "Forward": "Suivant",
  "Question": "Question",
  "Type a question": "Écrivez une question",
  "Submit question": "Envoyer la question",
  "New conversation": "Nouvelle conversation",
  "View the attached photo": "Voir la photo jointe",
  "Attached photo": "Photo jointe",
  "Remove the attached photo": "Retirer la photo jointe",
  "Turn microphone off": "Couper le micro",
  "Turn microphone on": "Ouvrir le micro",
  "Start voice conversation": "Commencer à parler",
  "Voice requires HTTPS": "La voix demande une connexion HTTPS",
  "Voice not supported here": "La voix n'est pas prise en charge ici",
  "Microphone not supported here": "Le micro n'est pas pris en charge ici",
  "Dictation requires HTTPS": "La dictée demande une connexion HTTPS",
  "Recording not supported here": "L'enregistrement n'est pas pris en charge ici",
  "Mic on": "Micro ouvert",
  "Mic off": "Micro coupé",
  "Starting voice": "Démarrage de la voix",
  "Load more": "Afficher la suite",
  "Launch screen": "Écran de lancement",
  "Idle": "En attente",
  "Text response": "Réponse écrite",
  "Connecting for voice reply": "Connexion pour la réponse vocale",
  "Switching voice": "Changement de voix",
  "Disconnected": "Déconnecté",
  "Thinking": "Réflexion",
  "Thinking in text": "Réflexion",
  "Live text error": "Erreur de texte",
  "Text error": "Erreur de texte",
  "Text start failed": "Le démarrage a échoué",
  "Connecting for reply": "Connexion pour la réponse",
  "Reconnecting": "Reconnexion",
  "Connected": "Connecté",
  "Connecting": "Connexion",
  "Transcribing speech": "Transcription en cours",
  "No speech detected": "Aucune parole détectée",
  "Dictation error": "Erreur de dictée",
  "Requesting microphone": "Demande d'accès au micro",
  "Dictation listening": "Dictée en cours",
  "Microphone permission denied": "Accès au micro refusé",
  "Voice start failed": "La voix n'a pas démarré",
  "Microphone unavailable": "Micro indisponible",
  "Preparing the photo": "Préparation de la photo",
  "Photo error": "Erreur de photo",
  "Confirm the photo": "Confirmez la photo",
  "Listening": "À l'écoute",
  "Reading the photo": "Lecture de la photo",
  "Photo answer on screen": "Réponse sur la photo à l'écran",
  "Attaching the photo": "Ajout de la photo",
  "Attaching the photo…": "Ajout de la photo…",
  "Responding": "Réponse en cours",
  "Task failed": "La recherche a échoué",
  "Error": "Erreur",
  "Start failed": "Le démarrage a échoué",
  "Creating Live call": "Ouverture de la conversation",
  "Voice unavailable": "Voix indisponible",
  "Finishing conversation": "Fin de la conversation",
  "Voice session paused to look at the photo.": "Conversation vocale en pause, le temps de regarder la photo.",
  "I could not hear a question.": "Je n'ai pas entendu de question.",
  "The briefing could not be prepared. Try again in a moment.":
    "Le résumé n'a pas pu être préparé. Réessayez dans un instant.",
  "Take a photo": "Prendre une photo",
  "Choose from library": "Choisir une image",
  "Photo": "Photo",
  "Picture": "Image",
  "Drop a picture to attach it": "Déposez une image pour la joindre",
  "Photo about to be sent": "Photo sur le point d'être envoyée",
  "Attach this photo": "Joindre cette photo",
  "Retake": "Reprendre",
  "Cancel": "Annuler",
  "Close the photo": "Fermer la photo",
  "Menu": "Menu",
  "Back to menu": "Retour au menu",
  "Close menu": "Fermer le menu",
  "Menu sections": "Rubriques du menu",
  "End session": "Terminer la conversation",
  "Disconnect Live and keep the results.": "Couper la voix et garder les résultats.",
  "Settings": "Réglages",
  "Persona and speed.": "Personnage, vitesse et modèles.",
  "About": "À propos",
  "Credits and data attribution.": "Crédits et sources des données.",
  "Welcome tour": "Visite d'accueil",
  "What the app does, and a first question.": "Ce que fait l'application, et une première question.",
  "API keys": "Clés API",
  "OpenAI, Google, Anthropic: enter, change or forget your keys.":
    "OpenAI, Google, Anthropic : saisir, changer ou oublier vos clés.",
  "Persona": "Personnage",
  "Who answers you. Saved on this device.": "Qui vous répond. Enregistré sur cet appareil.",
  "What a question costs": "Ce que coûte une question",
  "Estimates for the models and speeds chosen below, at the providers' list prices, once their prompt caches are warm: the first question of a session costs more. Each step is billed to the key of its provider (in the demo, yours) and averaged over all questions, since some steps do not always run.":
    "Estimations pour les modèles et les vitesses choisis plus bas, aux tarifs publics des fournisseurs, une fois leurs caches remplis : la première question d'une conversation coûte plus cher. Chaque étape est facturée sur la clé de son fournisseur (la vôtre, dans la démo) et calculée en moyenne sur toutes les questions, car certaines étapes n'ont pas toujours lieu.",
  "Speed per task": "Vitesse par tâche",
  "OpenAI service tier of each search step. Fast costs twice the price; Ultrafast three times until February 28, 2027, then six times (GPT-6.2 Astra and GPT-6.2 Sol only, Fast elsewhere). Saved on this device.":
    "Niveau de service OpenAI de chaque étape de la recherche. Rapide coûte deux fois le prix ; Ultrarapide trois fois jusqu'au 28 février 2027, puis six fois (GPT-6.2 Astra et GPT-6.2 Sol seulement, Rapide pour les autres). Enregistré sur cet appareil.",
  "Model per task": "Modèle par tâche",
  "Model of each search step, among the providers whose key is present. Saved on this device.":
    "Modèle de chaque étape de la recherche, parmi les fournisseurs dont la clé est présente. Enregistré sur cet appareil.",
  "Exact card pointing": "Désignation exacte des fiches",
  "On: the agent marks each card it talks about, one by one. Each mark is an extra step of the agent's model (about 14,000 tokens, mostly cached: about half a cent) and adds a second or two before the answer. Off: the card lights up when its title is heard in the answer, at no cost. Takes effect on the next conversation. Saved on this device.":
    "Activé : l'agent désigne une par une les fiches dont il parle. Chaque désignation est une étape de plus pour son modèle (environ 14 000 jetons, presque tous en cache : environ un demi-cent) et ajoute une seconde ou deux avant la réponse. Désactivé : la fiche s'allume quand son titre est prononcé dans la réponse, sans frais. Prend effet à la prochaine conversation. Enregistré sur cet appareil.",
  "Point at each card": "Désigner chaque fiche",
  "Tips": "Conseils",
  "After an answer, now and then, one thing the app can do that you have not tried yet: two per conversation at most, each one once. They stop by themselves after two refusals in a row. Saved on this device.":
    "De temps en temps, après une réponse, une possibilité de l'application que vous n'avez pas encore essayée : deux par conversation au plus, chacune une seule fois. Ils s'arrêtent d'eux-mêmes après deux refus de suite. Enregistré sur cet appareil.",
  "Show tips": "Afficher les conseils",
  "Entity extraction": "Extraction des entités",
  "Text-to-SQL": "Traduction en SQL",
  "Entity identification": "Identification des entités",
  "Answer-entity classifier": "Type de réponse attendu",
  "Picture recognition": "Reconnaissance d'image",
  "Embeddings (semantic search)": "Embeddings (recherche sémantique)",
  "Normal": "Normal",
  "⚡ Fast": "⚡ Rapide",
  "🚀 Ultrafast": "🚀 Ultrarapide",
  "Design by": "Conception :",
  "Follow on": "À suivre sur",
  "and": "et",
  "Built with AI agents": "Construit avec des agents IA",
  "Voice and chat via": "Voix et conversation :",
  "Questions turned into database searches via": "Questions traduites en recherches dans la base :",
  "OpenAI models": "modèles OpenAI",
  "Picture recognition via": "Reconnaissance d'image :",
  "Data and pictures from": "Données et images",
  "Data sources": "Sources des données",
  "Powered by": "Technologies",
  "Technologies used": "Technologies utilisées",
  "This product uses the TMDb API but is not endorsed or certified by TMDb.":
    "Ce produit utilise l'API TMDb mais n'est ni approuvé ni certifié par TMDb.",
  "Some text is from Wikipedia, available under the Creative Commons Attribution-ShareAlike License; data from Wikidata is released under CC0.":
    "Certains textes viennent de Wikipédia, sous licence Creative Commons Attribution - Partage dans les mêmes conditions ; les données de Wikidata sont publiées sous CC0.",
};

function pageFr(text) {
  return browserLanguage() === "fr" && Object.hasOwn(PAGE_TEXTS_FR, text) ? PAGE_TEXTS_FR[text] : text;
}

function pageText(en, fr) {
  return browserLanguage() === "fr" ? fr : en;
}

// Translates the markup of index.html in place, before any script text is added to it.
function applyPageLanguage() {
  if (browserLanguage() !== "fr") return;
  document.documentElement.lang = "fr";
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.data.trim();
    const french = text && pageFr(text);
    if (french && french !== text) node.data = node.data.replace(text, () => french);
  }
  for (const name of ["aria-label", "title", "alt", "placeholder"]) {
    for (const element of document.body.querySelectorAll(`[${name}]`)) {
      element.setAttribute(name, pageFr(element.getAttribute(name)));
    }
  }
}

let activeUiLanguage = browserLanguage();
let loadingMore = false;
let autoPagesLoaded = 0;
let pageHistory = [];
let pageHistoryIndex = -1;
let restoringHistory = false;
// VOICE-AGENT-082, widened by VOICE-AGENT-169: remember the slideshow frame AND whether the
// slideshow was running, per page (like the scroll offset) and per kind of viewer, because a
// movie page carries two of them (poster + backdrop). activeSlideshowViewers holds the
// on-screen viewers' live state for save-time, keyed by kind; pendingSlideshowState is set from
// a history entry just before its page is re-rendered and read by the viewers being rebuilt.
let activeSlideshowViewers = new Map();
let pendingSlideshowState = null;
let currentPageViewSignature = "";
const maxAutoPages = 4;
const TMDB_FRONT_BASE_URL = "https://www.vaugouin.com/tmdb";
const SYNTHETIC_IMAGES_BASE_URL = "https://www.vaugouin.com/synthetic-images";
const DETAIL_RAIL_AUTO_LOAD_THRESHOLD_PX = 360;
// MUST match STYLE_VERSION in the synthetic-images repo's .env on the VPS: padded-logo master
// URLs are sha256("<class>:<id>|logo-pad|<style version>")[:32], so a style bump changes every
// URL. A stale value here degrades gracefully to the raw TMDb logo (the probe just 404s).
const SYNTHETIC_STYLE_VERSION = "v1";
const CONTEXT_STORAGE_KEY = "voice-agent-context-v1";
const STRUCTURED_CARD_FOCUS_TOOL = "focus_result_card";
// VOICE-AGENT-198: the model's own way to POST /deep-answer (tool defined in app/main.py).
const ASK_ABOUT_RECORD_TOOL = "ask_about_record";
// VOICE-AGENT-207: browser-side action, the trailer of the record on screen.
const PLAY_TRAILER_TOOL = "play_trailer";
// VOICE-AGENT-218: browser-side read of the "Based on" rail of the record on screen.
const READ_BASED_ON_TOOL = "read_based_on";
// VOICE-AGENT-250: browser-side redraw of the result on screen in another form ("as a table").
const SHOW_RESULTS_AS_TOOL = "show_results_as";
// VOICE-AGENT-269: browser-side zoom on the map of places on screen.
const ZOOM_MAP_TOOL = "zoom_map";
// VOICE-AGENT-085: the spoken-card highlight targets two card families that never
// coexist in `#resultsContent` — search grid cards (`.search-poster-card`) and entity
// detail rail cards (`.detailVisualCard`). One selector covers both so the matcher,
// count, and highlight apply/clear helpers work identically in search and page mode.
const SPOKEN_CARD_SELECTOR = ".search-poster-card[data-result-index], .detailVisualCard[data-result-index]";
const SPOKEN_CARD_ACTIVE_SELECTOR = ".search-poster-card.isSpokenActive, .detailVisualCard.isSpokenActive";
const SPOKEN_CARD_GROUP_SELECTOR = ".search-poster-card-grid, .detailVisualRail";
const spokenCardSelectorForIndex = (index) =>
  `.search-poster-card[data-result-index="${index}"], .detailVisualCard[data-result-index="${index}"]`;
const SPOKEN_CARD_NUMBER_INDEX = Object.freeze({
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
});
const maxContextItems = 10;
const defaultWikipediaMaxSections = 4;
const defaultWikipediaMaxChars = 1200;
const verboseWikipediaMaxSections = 10;
const verboseWikipediaMaxChars = 3000;
const verboseDetailTriggerPhrases = [
  "tell me more",
  "more detail",
  "more details",
  "in detail",
  "full story",
  "whole story",
  "go deeper",
  "longer answer",
  "more complete",
  "more verbose",
  "elaborate",
  "dis m en plus",
  "raconte m en plus",
  "plus de detail",
  "plus de details",
  "en detail",
  "histoire complete",
  "reponse plus longue",
];
const DETAIL_TOOL_ENTITIES = {
  get_movie_detail: "movie",
  get_series_detail: "serie",
  get_season_detail: "season",
  get_episode_detail: "episode",
  get_person_detail: "person",
  get_company_detail: "company",
  get_network_detail: "network",
  get_collection_detail: "collection",
  get_topic_detail: "topic",
  get_list_detail: "list",
  get_movement_detail: "movement",
  get_technical_detail: "technical",
  get_genre_detail: "genre",
  get_group_detail: "group",
  get_death_detail: "death",
  get_award_detail: "award",
  get_nomination_detail: "nomination",
  get_occupation_detail: "occupation",
  get_location_detail: "location",
  get_source_work_detail: "source_work", // VOICE-AGENT-218
};
const DETAIL_ENTITY_TO_TOOL = Object.fromEntries(
  Object.entries(DETAIL_TOOL_ENTITIES).map(([toolName, entity]) => [entity, toolName])
);
let activeResponseId = null;
let activeAudioResponseId = null;
let toolCallsInFlight = 0;
let awaitingToolResponse = false;
// VOICE-AGENT-094: a tool output is ready but the Realtime API had an active response
// (e.g. a "still loading" filler the model was speaking), so the response.create that
// makes the model answer from the tool result is deferred until that response ends.
let pendingToolResponseRequest = false;
let pendingToolResponseEvent = null;
let lastToolResponseEvent = null;
const DESCRIBE_AGENT_TOOL = "describe_agent";
let agentAboutGeneration = 0;
const agentAboutResponseIds = new Set();
const agentAboutItemResponseIds = new Map();
// VOICE-AGENT-209: true while response.done is handing several function calls of ONE model
// turn to handleFunctionCall. Each call used to send its own response.create the moment its
// output was in, so two calls (get_movie_detail then query_text2sql, 2026-10-09) made the model
// answer twice, nine seconds apart, the second answer a paraphrase of the first. While the batch
// runs, a request only marks pendingToolResponseRequest, and response.done fires ONE create
// after the last output is in, so the single answer reads every result.
let toolOutputBatchActive = false;
let toolOutputBatchRequests = 0;
// VOICE-AGENT-094: backstop timer — if the model never picks up a sent tool output, break
// the stuck `awaitingToolResponse` so the mic can't stay muted and wedge the session.
let toolResponseWatchdogTimer = null;
let lastUserTranscript = "";
let lastToolArgs = null;
let lastToolOutput = null;
// VOICE-AGENT-198: the last detail record the model fetched, so ask_about_record can still find
// a record after the page on screen changed or when no detail page is painted.
let lastDetailCall = null;
// 2026-11-14: a detail look-up the model makes in the turn of a search must not replace that
// search's result (detailCallKeepsSearchOnScreen()). The serial counts the user's turns (a spoken
// commit, a typed message on either path, a typed photo turn); searchOnScreen is the last search
// drawn, {turn, rows, recordKey}, recordKey naming its one record (detailRecordKey()).
let userTurnSerial = 0;
let searchOnScreen = null;
let pendingReconnectResume = null;
const inputTranscripts = new Map();
let pendingResponseFallbackTimer = null;
let microphoneEnableTimer = null;
let reconnectTimer = null;
let manuallyStopped = false;
let userMicrophoneOpen = true;
// VOICE-AGENT-158. The Look button has no state of its own any more (it used to carry
// `userLookOpen`, which nothing else in the app ever read). What has state is the photo:
// `lookAttachedImage` holds the one image the conversation is currently about, as
// { imageRef, objectUrl, source, bytes, width, height, purgeAfter } — a reference and a local
// preview, never the bytes we sent. `lookPendingCapture` holds a capture that is still on the
// preview overlay and has not been deposited.
let lookAttachedImage = null;
let lookPendingCapture = null;
let lookMenuOpen = false;
let lookCaptureGeneration = 0;
let lookCameraAvailable = true;
// VOICE-AGENT-180. The window between "the system camera was opened" and "the page has it back",
// during a live voice session. While it is open no reconnect is started (see scheduleReconnect):
// a rebuild needs getUserMedia, and getUserMedia cannot succeed while the camera app owns the
// device and the page is in the background, so it would fail and burn one of five attempts. The
// reason of the reconnect that was held is kept so the healing pass can honour it.
let lookCaptureHoldActive = false;
let lookCaptureHoldSource = "";
let lookCaptureHoldStartedAt = 0;
let lookCaptureHoldTimer = null;
let lookDeferredReconnectReason = "";
let connectionGeneration = 0;
let reconnectAttempts = 0;
let reconnectInProgress = false;
let wakeLock = null;
const maxReconnectAttempts = 5;
const disconnectGracePeriodMs = 8000;
let disconnectWatchdogTimer = null;
let keepAliveInterval = null;
let keepAliveWorker = null;
const keepAliveIntervalMs = 2000;
const dictationSilenceThreshold = 0.02;
const dictationSilenceMs = 1200;
const dictationNoSpeechMs = 10000;
const dictationMaxMs = 30000;
const launchSplashHoldMs = 1500;
const launchSplashHandoffMs = 620;
// VOICE-AGENT-099: hard ceiling on the splash handoff. The animation is meant to take
// launchSplashHandoffMs; if its `finished` promise never settles, this releases the page
// anyway. ~3.4x the nominal duration, so it can never cut a healthy handoff short.
const launchSplashHandoffTimeoutMs = launchSplashHandoffMs + 1500;
const launchSplashHooks = {
  en: [
    "Talk to the movies.",
    "Ask cinema anything.",
    "Every film. One conversation.",
    "Say it. See it.",
    "Ask. And watch it answer.",
    "Your film questions, out loud.",
    "Skip the search box.",
    "A film buff you can talk to.",
    "Posters, not paragraphs.",
    "Cinema, on speaking terms.",
    "What should I watch? Just ask.",
    "Recommendations, out loud.",
    "Tell it what you love.",
    "Your cinema connoisseur, on call.",
  ],
  fr: [
    "Parlez aux films.",
    "Demandez tout au cinéma.",
    "Tous les films. Une seule conversation.",
    "Dites-le. Voyez-le.",
    "Demandez. Et regardez-le répondre.",
    "Vos questions cinéma, à voix haute.",
    "Oubliez la barre de recherche.",
    "Un cinéphile à qui parler.",
    "Des affiches, pas des paragraphes.",
    "Le cinéma, à portée de voix.",
    "Que regarder ? Demandez, tout simplement.",
    "Des recommandations, à voix haute.",
    "Dites-lui ce que vous aimez.",
    "Votre connaisseur cinéma, à la demande.",
  ],
};

let retainedContext = [];

function appUrl(path) {
  return new URL(path, new URL(".", window.location.href)).toString();
}

// --- Bring your own OpenAI key (VOICE-AGENT-277) ---------------------------------------------
// The public demo (server flag BYOK_REQUIRED=1, injected in the page's meta tag) pays OpenAI
// with the visitor's key. The showcase is free (cached answers); every action that calls a model
// (Talk, a typed or showcase question, Look, dictation) asks for the key first.
// Since 1.19.0 this script never holds the key. POST openai-key sends it once to THIS app's
// server, which checks it with OpenAI and keeps it in an HttpOnly cookie: the browser then adds
// it to every request to the app, and no script, this one or an injected one, can read it back.
// The cookie lasts the browser session, or 30 days with "Remember on this device". The page only
// knows whether a key is there (meta tag openai-key-present, then the answers of the server).
// Until 1.18.x the key sat in sessionStorage or localStorage, readable by every script of the
// host: migrateStoredOpenAIKey() hands such a key to the server once and erases it.
// The owner instance (BYOK off) never shows any of this.
const BYOK_REQUIRED = document.querySelector('meta[name="byok-required"]')?.content === "1";
const OPENAI_KEY_LEGACY_STORAGE = "voiceAgent.openaiKey";
// Not the key: only whether the visitor ticked "Remember", to show the box ticked next time.
const OPENAI_KEY_REMEMBERED_FLAG = "voiceAgent.openaiKeyRemembered";
const OPENAI_KEY_PAID_PATHS = new Set([
  "session", "text-chat", "transcribe", "brief", "deep-answer", "tool/text2sql", "tool/vision-upload",
]);
let openAIKeyPendingAction = null;
let openAIKeyPresent = document.querySelector('meta[name="openai-key-present"]')?.content === "1";

// Google (Gemini) and Anthropic (Claude) keys, 2026-12-15, demo only. Same path as the OpenAI
// key: POST google-key / anthropic-key sends the key once, the server checks it with the
// provider and keeps it in an HttpOnly cookie (t2sgooglekey, t2santhropickey). Both are
// optional: they only open more models in Settings for the search steps; the voice stays on
// OpenAI Realtime, so the OpenAI key stays required. They share the OpenAI key's dialog.
const EXTRA_KEY_PROVIDERS = {
  google: { endpoint: "google-key", page: "https://aistudio.google.com/apikey", placeholder: "AIza...", label: "Google" },
  anthropic: { endpoint: "anthropic-key", page: "https://console.anthropic.com/settings/keys", placeholder: "sk-ant-...", label: "Anthropic" },
};
const OPENAI_KEY_PAGE = "https://platform.openai.com/api-keys";
const extraKeyPresent = {
  google: document.querySelector('meta[name="google-key-present"]')?.content === "1",
  anthropic: document.querySelector('meta[name="anthropic-key-present"]')?.content === "1",
};
// Which provider the shared key dialog is showing: "openai", "google" or "anthropic".
let keyDialogProvider = "openai";

function hasOpenAIKey() {
  return openAIKeyPresent;
}

function openAIKeyRemembered() {
  try {
    return window.localStorage.getItem(OPENAI_KEY_REMEMBERED_FLAG) === "1";
  } catch (_error) {
    return false;
  }
}

function setOpenAIKeyRememberedFlag(remember) {
  try {
    if (remember) {
      window.localStorage.setItem(OPENAI_KEY_REMEMBERED_FLAG, "1");
    } else {
      window.localStorage.removeItem(OPENAI_KEY_REMEMBERED_FLAG);
    }
  } catch (_error) {
    // Storage blocked: the box is simply shown unticked next time.
  }
}

// Sends the candidate key to the server, which checks it with OpenAI and sets the cookie.
// Returns the fetch Response (JSON body: {ok, missing_models} or {detail: {error_code, error}}).
async function saveOpenAIKey(key, remember) {
  const response = await window.fetch(appUrl("openai-key"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, remember: Boolean(remember) }),
  });
  if (response.ok) {
    openAIKeyPresent = true;
    setOpenAIKeyRememberedFlag(remember);
  }
  return response;
}

function forgetOpenAIKey() {
  openAIKeyPresent = false;
  setOpenAIKeyRememberedFlag(false);
  window.fetch(appUrl("openai-key/forget"), { method: "POST" }).catch(() => {
    // Offline: the cookie stays until it expires or the next forget.
  });
}

// A key left in browser storage by 1.18.x and earlier: moved into the cookie, then erased, so it
// no longer sits where any script of the host can read it. Erased even when the server refuses
// it (revoked key, OpenAI unreachable): the visitor types it again, in the new way.
async function migrateStoredOpenAIKey() {
  if (!BYOK_REQUIRED) {
    return;
  }
  let legacyKey = "";
  let remember = false;
  for (const [storage, persistent] of [[() => window.sessionStorage, false], [() => window.localStorage, true]]) {
    try {
      const value = storage().getItem(OPENAI_KEY_LEGACY_STORAGE);
      if (value) {
        legacyKey = legacyKey || value;
        remember = remember || persistent;
        storage().removeItem(OPENAI_KEY_LEGACY_STORAGE);
      }
    } catch (_error) {
      // Storage blocked: nothing was stored there either.
    }
  }
  if (!legacyKey || openAIKeyPresent) {
    return;
  }
  try {
    const response = await saveOpenAIKey(legacyKey, remember);
    clientLog("openai_key_migrated", { ok: response.ok });
  } catch (_error) {
    clientLog("openai_key_migrated", { ok: false });
  }
}

// The app's own path ("/voice-demo/", or "/" on a host of its own): requests below it, on this
// origin, are the ones the cookie goes with.
function appRelativePath(url) {
  const base = new URL(".", window.location.href);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
    return null;
  }
  return url.pathname.slice(base.pathname.length).replace(/\/+$/, "");
}

if (BYOK_REQUIRED && typeof window.fetch === "function") {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    let url;
    try {
      url = new URL(typeof input === "string" || input instanceof URL ? input : input.url, window.location.href);
    } catch (_error) {
      return nativeFetch(input, init);
    }
    const path = appRelativePath(url);
    if (path === null) {
      return nativeFetch(input, init);
    }
    if (!openAIKeyPresent && OPENAI_KEY_PAID_PATHS.has(path)) {
      openOpenAIKeyDialog();
      throw new Error("An OpenAI API key is needed for this demo");
    }
    const response = await nativeFetch(input, init);
    if (response.status === 401) {
      try {
        const body = await response.clone().json();
        const code = body?.detail?.error_code || "";
        if ((code === "openai_key_required" || code === "openai_key_refused") && path !== "openai-key") {
          openOpenAIKeyDialog({ reason: code });
        } else if (code === "provider_key_required") {
          openMissingProviderKeyDialog(body.detail);
        } else if (code === "openai_key_expired" || code === "provider_key_expired") {
          openExpiredKeyDialog(body.detail);
        }
      } catch (_error) {
        // Not our JSON 401 (the htpasswd of the owner instance, say): leave it to the caller.
      }
    }
    return response;
  };
}

// True when the action can go ahead; otherwise opens the key dialog, which runs `retry` once a
// key has been accepted.
// --- Speed per task (2026-11-15) -----------------------------------------------------------
// One radio group per API task: normal, fast or ultrafast (OpenAI service tiers). The choice
// lives in the t2s_task_speed cookie, scoped to the app's path, so every call to this server
// carries it and the server adds the API's llm_fast_* / llm_ultrafast_* fields. Normal is
// stored as nothing at all.
const TASK_SPEED_COOKIE = "t2s_task_speed";
const TASK_SPEED_TASKS = [
  ["entity_extraction", "Entity extraction"],
  ["text2sql", "Text-to-SQL"],
  ["complex", "Entity identification"],
  ["result_entity", "Answer-entity classifier"],
  ["vision", "Picture recognition"],
];
const TASK_SPEED_LEVELS = [
  ["normal", "Normal"],
  ["fast", "⚡ Fast"],
  ["ultrafast", "🚀 Ultrafast"],
];

function readTaskSpeeds() {
  const speeds = {};
  const raw = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(TASK_SPEED_COOKIE + "="));
  if (!raw) {
    return speeds;
  }
  decodeURIComponent(raw.slice(TASK_SPEED_COOKIE.length + 1)).split(",").forEach((item) => {
    const [task, speed] = item.split(":");
    if (TASK_SPEED_TASKS.some(([key]) => key === task) && (speed === "fast" || speed === "ultrafast")) {
      speeds[task] = speed;
    }
  });
  return speeds;
}

function writeTaskSpeeds(speeds) {
  const value = Object.entries(speeds).filter(([, speed]) => speed === "fast" || speed === "ultrafast").map(([task, speed]) => `${task}:${speed}`).join(",");
  const path = new URL(".", window.location.href).pathname;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = value
    ? `${TASK_SPEED_COOKIE}=${encodeURIComponent(value)}; Path=${path}; Max-Age=31536000; SameSite=Lax${secure}`
    : `${TASK_SPEED_COOKIE}=; Path=${path}; Max-Age=0; SameSite=Lax${secure}`;
}

function setupTaskSpeedSettings() {
  const picker = document.querySelector("#taskSpeedPicker");
  if (!picker) {
    return;
  }
  const speeds = readTaskSpeeds();
  picker.replaceChildren();
  TASK_SPEED_TASKS.forEach(([task, label]) => {
    const group = document.createElement("fieldset");
    group.className = "taskSpeedGroup";
    const legend = document.createElement("legend");
    legend.textContent = pageFr(label);
    group.append(legend);
    TASK_SPEED_LEVELS.forEach(([speed, speedLabel]) => {
      const option = document.createElement("label");
      option.className = "taskSpeedOption";
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `taskSpeed_${task}`;
      input.value = speed;
      input.checked = (speeds[task] || "normal") === speed;
      input.addEventListener("change", () => {
        const next = readTaskSpeeds();
        if (speed === "normal") {
          delete next[task];
        } else {
          next[task] = speed;
        }
        writeTaskSpeeds(next);
        clientLog("task_speed_changed", { task, speed });
        setupTaskModelSettings();  // the costs shown depend on the speed
      });
      const text = document.createElement("span");
      text.textContent = pageFr(speedLabel);
      option.append(input, text);
      group.append(option);
    });
    picker.append(group);
  });
}

// --- Model per task (2026-11-17, providers 2026-12-15) --------------------------------------
// One drop-down per API task, plus the embeddings. The choice lives in the t2s_task_model
// cookie, scoped like the speed cookie. This script keeps no list of models: the server's
// /tool/models hands over the API's GET /models cut to the providers whose key is present
// (the visitor's cookies in the demo, the environment on the owner instance), grouped by
// provider, with the model each task runs with now. A stored choice whose key is gone is set
// aside by the server, which falls back to the default of an available provider; the note under
// the drop-down says so. When the API has no catalogue (an older instance), Settings says the
// list is unavailable and the search sends no model field at all.
const TASK_MODEL_COOKIE = "t2s_task_model";
const TASK_MODEL_TASKS = ["entity_extraction", "text2sql", "complex", "result_entity", "vision", "embeddings"];
const MODEL_PROVIDER_ORDER = ["openai", "google", "anthropic"];
const MODEL_PROVIDER_LABELS = { openai: "OpenAI", google: "Google", anthropic: "Anthropic" };
const MODEL_NAME_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

function taskModelTexts() {
  const tasks = Object.fromEntries(Object.entries({
    entity_extraction: "Entity extraction",
    text2sql: "Text-to-SQL",
    complex: "Entity identification",
    result_entity: "Answer-entity classifier",
    vision: "Picture recognition",
    embeddings: "Embeddings (semantic search)",
  }).map(([task, name]) => [task, pageFr(name)]));
  if (browserLanguage() === "fr") {
    return {
      title: "Modèle par tâche",
      hint: "Modèle de chaque étape de la recherche, parmi les fournisseurs dont la clé est présente, avec son coût estimé par question (par photo pour la reconnaissance d'image) à la vitesse choisie plus haut. La voix reste chez OpenAI. Enregistré sur cet appareil.",
      tasks,
      defaultMark: "par défaut",
      unavailable: "La liste des modèles n'est pas disponible sur cette instance de l'API : la recherche emploie ses modèles par défaut.",
      fallback: (stored, provider, model) => `${stored} demande une clé ${provider} : ${model} est employé à la place.`,
      fallbackUnknown: (stored, model) => `${stored} n'est plus proposé : ${model} est employé à la place.`,
      embeddingsBlocked: "Les embeddings demandent une clé OpenAI ou Google.",
      getKey: (provider) => `Créer une clé ${provider}`,
    };
  }
  return {
    title: "Model per task",
    hint: "Model of each search step, among the providers whose key is present, with its estimated cost per question (per photo for picture recognition) at the speed chosen above. The voice stays on OpenAI. Saved on this device.",
    tasks,
    defaultMark: "default",
    unavailable: "The model list is unavailable on this API instance: the search uses its default models.",
    fallback: (stored, provider, model) => `${stored} needs a ${provider} key: using ${model} instead.`,
    fallbackUnknown: (stored, model) => `${stored} is no longer offered: using ${model} instead.`,
    embeddingsBlocked: "Embeddings need an OpenAI or a Google key.",
    getKey: (provider) => `Get a ${provider} key`,
  };
}

function readTaskModels() {
  const models = {};
  const raw = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(TASK_MODEL_COOKIE + "="));
  if (!raw) {
    return models;
  }
  decodeURIComponent(raw.slice(TASK_MODEL_COOKIE.length + 1)).split(",").forEach((item) => {
    const [task, model] = item.split(":");
    if (TASK_MODEL_TASKS.includes(task) && MODEL_NAME_PATTERN.test(model || "")) {
      models[task] = model;
    }
  });
  return models;
}

function writeTaskModels(models) {
  const value = Object.entries(models).filter(([task, model]) => TASK_MODEL_TASKS.includes(task) && MODEL_NAME_PATTERN.test(model || "")).map(([task, model]) => `${task}:${model}`).join(",");
  const path = new URL(".", window.location.href).pathname;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = value
    ? `${TASK_MODEL_COOKIE}=${encodeURIComponent(value)}; Path=${path}; Max-Age=31536000; SameSite=Lax${secure}`
    : `${TASK_MODEL_COOKIE}=; Path=${path}; Max-Age=0; SameSite=Lax${secure}`;
}

// A short line under a drop-down. Inline style rather than a new rule, to keep the look of the
// Settings rows without touching the shared stylesheet.
function taskModelNote(text, link = null) {
  const note = document.createElement("span");
  note.className = "taskModelNote";
  note.style.cssText = "flex-basis: 100%; color: var(--text-secondary); font-size: 0.82rem;";
  note.textContent = text;
  if (link) {
    note.append(" ", link);
  }
  return note;
}

function keyPageLink(provider, href) {
  const link = document.createElement("a");
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = taskModelTexts().getKey(MODEL_PROVIDER_LABELS[provider] || provider);
  return link;
}

// --- What a question costs (2026-12-23) -----------------------------------------------------
// Computed from the models in use, never typed in: /tool/models carries the API's estimate for
// each model of each search step, plus the price of the voice and the measured cost of the
// agent. Only the speed factor is applied here, with the rules the API follows: Ultrafast exists
// on the models below and falls back to Fast on the other GPT models; a Google or Anthropic
// model ignores the speed, and so do the embeddings.
const ULTRAFAST_MODELS = new Set(["gpt-6-astra", "gpt-6.1-sol", "gpt-6.2-astra", "gpt-6.2-sol"]);
const FAST_COST_FACTOR = 2;
// OpenAI's launch price for Ultrafast is 3 times the normal rate through February 28, 2027,
// then 6 times.
const ULTRAFAST_COST_FACTOR = Date.now() < Date.UTC(2027, 2, 1) ? 3 : 6;

function taskSpeedCostFactor(task, model, speeds) {
  const speed = speeds[task];
  if (!speed || !TASK_SPEED_TASKS.some(([key]) => key === task) || !/^gpt-[56]/.test(model || "")) {
    return 1;
  }
  return speed === "ultrafast" && ULTRAFAST_MODELS.has(model) ? ULTRAFAST_COST_FACTOR : FAST_COST_FACTOR;
}

// Dollars per question of one task on one model at the chosen speed; null when unknown.
function taskCostUsd(task, entry, model, speeds) {
  const cost = entry?.costs?.[model];
  return typeof cost === "number" ? cost * taskSpeedCostFactor(task, model, speeds) : null;
}

// Two significant digits, without a useless last zero: $0.05, $0.023, $0.0049 (0,05 $ in French).
function formatUsd(usd) {
  if (usd < 0.0001) {
    return pageText("under $0.0001", "moins de 0,0001 $");
  }
  const rounded = Number(usd.toPrecision(2));
  const decimals = (String(rounded).split(".")[1] || "").length;
  const amount = rounded.toFixed(Math.max(2, decimals));
  return pageText(`$${amount}`, `${amount.replace(".", ",")} $`);
}

function renderCostSetting(catalogue) {
  const list = document.querySelector("#costList");
  if (!list) {
    return;
  }
  list.replaceChildren();
  const addLine = (parent, label, text) => {
    const item = document.createElement("li");
    const strong = document.createElement("b");
    strong.textContent = label;
    item.append(strong, text);
    parent.append(item);
    return item;
  };
  if (!catalogue) {
    addLine(list, pageText("Costs", "Les coûts"), pageText(" are unavailable right now.", " ne sont pas disponibles pour le moment."));
    return;
  }
  const names = taskModelTexts().tasks;
  const speeds = readTaskSpeeds();
  const voice = catalogue.voice?.usd_per_minute;
  const agent = catalogue.agent?.usd_per_question;
  const unknownModel = pageText("unknown model", "modèle inconnu");
  addLine(list, pageText("Voice", "La voix"), voice
    ? pageText(
      `, ${catalogue.voice.model}: ${formatUsd(voice.active)} per minute of conversation, ${formatUsd(voice.standby)} per minute on standby. A spoken question and its answer take about a minute.`,
      `, ${catalogue.voice.model} : ${formatUsd(voice.active)} par minute de conversation, ${formatUsd(voice.standby)} par minute en veille. Une question parlée et sa réponse prennent environ une minute.`)
    : pageText(`, ${catalogue.voice?.model || unknownModel}: no price known.`, `, ${catalogue.voice?.model || unknownModel} : prix inconnu.`));
  addLine(list, pageText("The agent behind the voice", "L'agent derrière la voix"), agent
    ? pageText(
      `, ${catalogue.agent.model}: about ${formatUsd(agent.typical)} per question, usually ${formatUsd(agent.low)} to ${formatUsd(agent.high)}.`,
      `, ${catalogue.agent.model} : environ ${formatUsd(agent.typical)} par question, le plus souvent de ${formatUsd(agent.low)} à ${formatUsd(agent.high)}.`)
    : pageText(`, ${catalogue.agent?.model || unknownModel}: not measured.`, `, ${catalogue.agent?.model || unknownModel} : non mesuré.`));

  let searchTotal = 0;
  let known = 0;
  const unknown = [];
  const steps = document.createElement("ul");
  steps.className = "settingsCostList";
  TASK_MODEL_TASKS.filter((task) => task !== "vision" && catalogue.tasks?.[task]?.choice).forEach((task) => {
    const entry = catalogue.tasks[task];
    const cost = taskCostUsd(task, entry, entry.choice, speeds);
    if (cost === null) {
      unknown.push(names[task]);
    } else {
      searchTotal += cost;
      known += 1;
    }
    // Speed is named only where it changes the price, with the tier really served.
    const factor = taskSpeedCostFactor(task, entry.choice, speeds);
    const speed = factor === 1 ? "" : factor === FAST_COST_FACTOR ? pageText(" (Fast)", " (Rapide)") : pageText(" (Ultrafast)", " (Ultrarapide)");
    addLine(steps, names[task], `, ${entry.choice}${speed}${pageText(":", " :")} ${cost === null ? pageText("no price known", "prix inconnu") : formatUsd(cost)}`);
  });
  const searchLabel = pageText("The database search", "La recherche dans la base");
  if (known) {
    const missing = unknown.length ? pageText(` (without ${unknown.join(", ")})`, ` (sans ${unknown.join(", ")})`) : "";
    addLine(list, searchLabel, pageText(
      `: about ${formatUsd(searchTotal)} for a new question${missing}, nothing when the same question was already answered (shared cache).`,
      ` : environ ${formatUsd(searchTotal)} pour une question nouvelle${missing}, rien quand la même question a déjà reçu une réponse (cache partagé).`)).append(steps);
  } else {
    addLine(list, searchLabel, pageText(": no estimate on this API instance.", " : pas d'estimation sur cette instance de l'API."));
  }

  if (voice && agent && known && !unknown.length) {
    spokenQuestionUsd = voice.active + agent.typical + searchTotal;  // also quoted by the welcome
    addLine(list, "Total", pageText(
      `: about ${formatUsd(spokenQuestionUsd)} for a new spoken question of one minute with one search, ${formatUsd(agent.typical + searchTotal)} without the voice minute.`,
      ` : environ ${formatUsd(spokenQuestionUsd)} pour une question parlée nouvelle, d'une minute et avec une recherche, ${formatUsd(agent.typical + searchTotal)} sans la minute de voix.`));
  }
  const vision = catalogue.tasks?.vision;
  const photo = vision?.choice ? taskCostUsd("vision", vision, vision.choice, speeds) : null;
  if (photo !== null) {
    addLine(list, pageText("A photo", "Une photo"), pageText(
      `, ${vision.choice}: ${formatUsd(photo)} more, to recognize it.`,
      `, ${vision.choice} : ${formatUsd(photo)} de plus, pour la reconnaître.`));
  }
}

let taskModelSettingsSerial = 0;

async function setupTaskModelSettings() {
  const picker = document.querySelector("#taskModelPicker");
  if (!picker) {
    return;
  }
  const serial = ++taskModelSettingsSerial;
  const t = taskModelTexts();
  const title = document.querySelector("#taskModelTitle");
  const hint = document.querySelector("#taskModelHint");
  if (title) {
    title.textContent = t.title;
  }
  if (hint) {
    hint.textContent = t.hint;
  }
  let catalogue = null;
  try {
    const response = await fetch(appUrl("tool/models"));
    if (response.ok) {
      catalogue = await response.json();
    }
  } catch (_error) {
    catalogue = null;
  }
  if (serial !== taskModelSettingsSerial) {
    return;  // a later refresh (key saved, choice changed) has already drawn the picker
  }
  renderCostSetting(catalogue);
  picker.replaceChildren();
  if (!catalogue || !catalogue.available) {
    picker.append(taskModelNote(t.unavailable));
    return;
  }
  const tasks = catalogue.tasks || {};
  const keyPages = catalogue.key_pages || {};
  const speeds = readTaskSpeeds();
  TASK_MODEL_TASKS.forEach((task) => {
    const entry = tasks[task];
    if (!entry) {
      return;
    }
    const row = document.createElement("label");
    row.className = "taskModelRow";
    const text = document.createElement("span");
    text.textContent = t.tasks[task] || task;
    const groups = MODEL_PROVIDER_ORDER.filter((provider) => Array.isArray(entry.models?.[provider]) && entry.models[provider].length);
    if (!groups.length) {
      // Only the embeddings can end here: Anthropic has no embeddings model, so with neither an
      // OpenAI nor a Google key the search cannot run, and Settings says which keys would do.
      const note = taskModelNote(t.embeddingsBlocked);
      ["openai", "google"].forEach((provider) => {
        if (keyPages[provider]) {
          note.append(" ", keyPageLink(provider, keyPages[provider]));
        }
      });
      note.style.color = "var(--error)";
      row.append(text, note);
      picker.append(row);
      return;
    }
    const select = document.createElement("select");
    select.name = `taskModel_${task}`;
    groups.forEach((provider) => {
      const group = document.createElement("optgroup");
      group.label = MODEL_PROVIDER_LABELS[provider] || provider;
      entry.models[provider].forEach((model) => {
        const option = document.createElement("option");
        option.value = model;
        const cost = taskCostUsd(task, entry, model, speeds);
        option.textContent = (entry.defaults?.[provider] === model ? `${model} (${t.defaultMark})` : model)
          + (cost === null ? "" : `, ${formatUsd(cost)}`);
        option.selected = entry.choice === model;
        group.append(option);
      });
      select.append(group);
    });
    select.addEventListener("change", () => {
      const next = readTaskModels();
      next[task] = select.value;
      writeTaskModels(next);
      clientLog("task_model_changed", { task, model: select.value });
      setupTaskModelSettings();
    });
    row.append(text, select);
    if (entry.fallback && entry.stored) {
      const provider = MODEL_PROVIDER_LABELS[entry.stored_provider] || "";
      row.append(taskModelNote(provider ? t.fallback(entry.stored, provider, entry.choice) : t.fallbackUnknown(entry.stored, entry.choice)));
    }
    picker.append(row);
  });
}

function requireOpenAIKey(retry) {
  if (!BYOK_REQUIRED || hasOpenAIKey()) {
    return true;
  }
  openOpenAIKeyDialog({ retry });
  return false;
}

function openAIKeyTexts() {
  if (browserLanguage() === "fr") {
    return {
      title: "Votre clé API OpenAI",
      intro: "Cette démo utilise votre propre compte OpenAI : chaque question est facturée sur votre clé (voix, recherche, images). Les exemples de l'écran d'accueil sont gratuits.",
      privacy: "Votre navigateur garde la clé dans un cookie qu'aucun script de la page ne peut lire. Elle n'est envoyée qu'au serveur de ce site, qui la transmet à OpenAI et à l'API de la base de films pour vos seules demandes ; elle n'y est ni journalisée ni enregistrée. Les réponses vont dans un cache partagé.",
      label: "Clé API OpenAI",
      remember: "S'en souvenir sur cet appareil",
      save: "Utiliser cette clé",
      cancel: "Annuler",
      forget: "Oublier ma clé",
      getKey: "Créer une clé",
      checking: "Vérification de la clé auprès d'OpenAI…",
      empty: "Collez une clé qui commence par sk-.",
      malformed: "Cela ne ressemble pas à une clé OpenAI.",
      refused: "OpenAI a refusé cette clé.",
      required: "Votre clé n'est plus acceptée : saisissez-la à nouveau.",
      expired: "Votre clé OpenAI a expiré : remplacez-la.",
      missing: (models) => `Clé acceptée, mais ce compte n'a pas accès à : ${models}. La voix ou les réponses peuvent échouer.`,
      forgotten: "Clé oubliée sur cet appareil.",
    };
  }
  return {
    title: "Your OpenAI API key",
    intro: "This demo runs on your own OpenAI account: each question is billed to your key (voice, search, pictures). The examples on the home screen are free.",
    privacy: "Your browser keeps the key in a cookie that no script of the page can read. It is sent only to this site's server, which passes it to OpenAI and to the movie database API for your own requests; it is never logged or stored there. Answers go into a shared cache.",
    label: "OpenAI API key",
    remember: "Remember on this device",
    save: "Use this key",
    cancel: "Cancel",
    forget: "Forget my key",
    getKey: "Get a key",
    checking: "Checking the key with OpenAI…",
    empty: "Paste a key that starts with sk-.",
    malformed: "That is not the shape of an OpenAI key.",
    refused: "OpenAI refused this key.",
    required: "Your key is no longer accepted: enter it again.",
    expired: "Your OpenAI key has expired: replace it.",
    missing: (models) => `Key accepted, but this account cannot use: ${models}. Voice or answers may fail.`,
    forgotten: "Key forgotten on this device.",
    menuTitle: "OpenAI key",
    menuText: "Enter, change or forget your key.",
  };
}

const openAIKeyDialog = document.querySelector("#openaiKeyDialog");

function setOpenAIKeyStatus(text, kind = "") {
  const status = openAIKeyDialog?.querySelector(".openaiKeyStatus");
  if (status) {
    status.textContent = text || "";
    status.dataset.kind = kind;
  }
}

// The rule above the tabs: the voice needs OpenAI; Google and Anthropic only open more search models.
function keyRuleText() {
  return pageText(
    "An OpenAI key is needed: the voice runs on OpenAI. Google and Anthropic keys are optional, for the Gemini and Claude search models.",
    "Une clé OpenAI est nécessaire : la voix fonctionne chez OpenAI. Les clés Google et Anthropic sont facultatives, pour les modèles de recherche Gemini et Claude.");
}

// The tabs of the key dialog follow the provider it shows, and tick the keys already stored.
function updateKeyTabs() {
  if (!openAIKeyDialog) {
    return;
  }
  const rule = openAIKeyDialog.querySelector(".keyRule");
  if (rule) {
    rule.textContent = keyRuleText();
  }
  openAIKeyDialog.querySelectorAll(".keyTab").forEach((tab) => {
    const provider = tab.dataset.provider;
    tab.setAttribute("aria-selected", provider === keyDialogProvider ? "true" : "false");
    const check = tab.querySelector(".keyTabCheck");
    if (check) {
      check.hidden = !(provider === "openai" ? hasOpenAIKey() : extraKeyPresent[provider]);
    }
  });
}

function openOpenAIKeyDialog({ retry = null, reason = "" } = {}) {
  if (!openAIKeyDialog) {
    return;
  }
  if (typeof retry === "function") {
    openAIKeyPendingAction = retry;
  }
  keyDialogProvider = "openai";
  const t = openAIKeyTexts();
  openAIKeyDialog.querySelector("#openaiKeyInput").placeholder = "sk-...";
  openAIKeyDialog.querySelector(".openaiKeyGet").href = OPENAI_KEY_PAGE;
  openAIKeyDialog.querySelector(".openaiKeyTitle").textContent = t.title;
  openAIKeyDialog.querySelector(".openaiKeyIntro").textContent = t.intro;
  openAIKeyDialog.querySelector(".openaiKeyPrivacy").textContent = t.privacy;
  openAIKeyDialog.querySelector(".openaiKeyLabelText").textContent = t.label;
  openAIKeyDialog.querySelector(".openaiKeyRememberText").textContent = t.remember;
  openAIKeyDialog.querySelector(".openaiKeySave").textContent = t.save;
  openAIKeyDialog.querySelector(".openaiKeyCancel").textContent = t.cancel;
  const forgetButton = openAIKeyDialog.querySelector(".openaiKeyForget");
  forgetButton.textContent = t.forget;
  forgetButton.hidden = !hasOpenAIKey();
  openAIKeyDialog.querySelector(".openaiKeyGet").textContent = t.getKey;
  openAIKeyDialog.querySelector("#openaiKeyRemember").checked = openAIKeyRemembered();
  const input = openAIKeyDialog.querySelector("#openaiKeyInput");
  input.value = "";
  if (reason === "openai_key_refused" || reason === "openai_key_required" || reason === "openai_key_expired") {
    // Locally only: the server cookie is replaced by the next key saved. Deleting it here would
    // also delete a key saved while this refused request was still in flight.
    openAIKeyPresent = false;
    forgetButton.hidden = true;
    setOpenAIKeyStatus(reason === "openai_key_expired" ? t.expired : t.required, "error");
  } else {
    setOpenAIKeyStatus("");
  }
  if (!openAIKeyDialog.open) {
    openAIKeyDialog.showModal();
  }
  updateKeyTabs();
  clientLog("openai_key_dialog", { reason: reason || "needed" });
  input.focus();
}

function closeOpenAIKeyDialog() {
  openAIKeyPendingAction = null;
  if (openAIKeyDialog?.open) {
    openAIKeyDialog.close();
  }
}

// Checks a typed key and has it kept: shared by the key dialog and the welcome. `t` holds the
// sentences, `show(text, kind)` displays one. Returns { ok, missing }: missing lists the models
// this account cannot use, the warning being then already on display.
async function checkOpenAIKey(typed, remember, t, show) {
  const key = typed.trim();
  if (!key) {
    show(t.empty, "error");
    return { ok: false, missing: [] };
  }
  if (!/^[A-Za-z0-9_-]{20,512}$/.test(key)) {
    show(t.malformed, "error");
    return { ok: false, missing: [] };
  }
  show(t.checking, "busy");
  try {
    const response = await saveOpenAIKey(key, remember);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const code = body?.detail?.error_code || "";
      show(code === "openai_key_refused" ? t.refused : (t.failed || body?.detail?.error || t.refused), "error");
      clientLog("openai_key_check", { ok: false, code });
      return { ok: false, missing: [] };
    }
    const missing = Array.isArray(body.missing_models) ? body.missing_models : [];
    clientLog("openai_key_check", { ok: true, missing_models: missing });
    setupTaskModelSettings();  // the OpenAI models come back into Settings
    show(missing.length ? t.missing(missing.join(", ")) : "", missing.length ? "warning" : "");
    return { ok: true, missing };
  } catch (error) {
    show(t.failed || String(error?.message || error), "error");
    return { ok: false, missing: [] };
  }
}

async function submitOpenAIKey() {
  const input = openAIKeyDialog.querySelector("#openaiKeyInput");
  const saveButton = openAIKeyDialog.querySelector(".openaiKeySave");
  saveButton.disabled = true;
  const result = await checkOpenAIKey(input.value, openAIKeyDialog.querySelector("#openaiKeyRemember").checked,
    openAIKeyTexts(), setOpenAIKeyStatus);
  saveButton.disabled = false;
  if (!result.ok) {
    return;
  }
  input.value = "";
  const action = openAIKeyPendingAction;
  if (result.missing.length) {
    // Accepted, with a warning the visitor reads before going on.
    openAIKeyPendingAction = null;
    openAIKeyDialog.querySelector(".openaiKeyForget").hidden = false;
    if (action) {
      window.setTimeout(() => { closeOpenAIKeyDialog(); action(); }, 2500);
    }
    return;
  }
  closeOpenAIKeyDialog();
  if (action) {
    action();
  }
}

function providerKeyTexts(provider) {
  const name = EXTRA_KEY_PROVIDERS[provider]?.label || provider;
  const family = provider === "google" ? "Gemini" : "Claude";
  if (browserLanguage() === "fr") {
    return {
      title: `Votre clé API ${name}`,
      intro: `Facultative. Avec une clé ${name}, les réglages proposent aussi les modèles ${family} pour les étapes de la recherche ; la voix reste chez OpenAI. Chaque recherche qui les emploie est facturée sur cette clé.`,
      privacy: "Votre navigateur garde la clé dans un cookie qu'aucun script de la page ne peut lire. Elle n'est envoyée qu'au serveur de ce site, qui la transmet à l'API de la base de films pour vos seules recherches ; elle n'y est ni journalisée ni enregistrée.",
      label: `Clé API ${name}`,
      remember: "S'en souvenir sur cet appareil",
      save: "Utiliser cette clé",
      cancel: "Annuler",
      forget: "Oublier ma clé",
      getKey: "Créer une clé",
      checking: `Vérification de la clé auprès de ${name}…`,
      empty: `Collez votre clé ${name}.`,
      malformed: `Cela ne ressemble pas à une clé ${name}.`,
      refused: `${name} a refusé cette clé.`,
      expired: `Votre clé ${name} a expiré : remplacez-la.`,
      forgotten: "Clé oubliée sur cet appareil.",
      missing: (names) => `Cette recherche demande une clé ${names}. Saisissez-la, ou choisissez un autre modèle dans les réglages.`,
      embeddings: "Les embeddings demandent une clé OpenAI ou Google.",
      and: " et ",
    };
  }
  return {
    title: `Your ${name} API key`,
    intro: `Optional. With a ${name} key, Settings also offers the ${family} models for the search steps; the voice stays on OpenAI. Each search that uses them is billed to this key.`,
    privacy: `Your browser keeps the key in a cookie that no script of the page can read. It is sent only to this site's server, which passes it to the movie database API for your own searches; it is never logged or stored there.`,
    label: `${name} API key`,
    remember: "Remember on this device",
    save: "Use this key",
    cancel: "Cancel",
    forget: "Forget my key",
    getKey: "Get a key",
    checking: `Checking the key with ${name}…`,
    empty: `Paste your ${name} key.`,
    malformed: `That is not the shape of a ${name} key.`,
    refused: `${name} refused this key.`,
    expired: `Your ${name} key has expired: replace it.`,
    forgotten: "Key forgotten on this device.",
    menuTitle: `${name} key`,
    menuText: `Optional: the ${family} models for the search.`,
    missing: (names) => `This search needs a ${names} key. Enter it, or pick another model in Settings.`,
    embeddings: "Embeddings need an OpenAI or a Google key.",
    and: " and ",
  };
}

function providerKeyRememberFlag(provider) {
  return `voiceAgent.${provider}KeyRemembered`;
}

function providerKeyRemembered(provider) {
  try {
    return window.localStorage.getItem(providerKeyRememberFlag(provider)) === "1";
  } catch (_error) {
    return false;
  }
}

function setProviderKeyRememberedFlag(provider, remember) {
  try {
    if (remember) {
      window.localStorage.setItem(providerKeyRememberFlag(provider), "1");
    } else {
      window.localStorage.removeItem(providerKeyRememberFlag(provider));
    }
  } catch (_error) {
    // Storage blocked: the box is simply shown unticked next time.
  }
}

// The shared key dialog, showing the Google or the Anthropic key. `message` replaces the empty
// status line (the API's refusal of a search that needed this key).
function openProviderKeyDialog(provider, { message = "" } = {}) {
  const info = EXTRA_KEY_PROVIDERS[provider];
  if (!openAIKeyDialog || !info) {
    return;
  }
  keyDialogProvider = provider;
  openAIKeyPendingAction = null;
  const t = providerKeyTexts(provider);
  openAIKeyDialog.querySelector(".openaiKeyTitle").textContent = t.title;
  openAIKeyDialog.querySelector(".openaiKeyIntro").textContent = t.intro;
  openAIKeyDialog.querySelector(".openaiKeyPrivacy").textContent = t.privacy;
  openAIKeyDialog.querySelector(".openaiKeyLabelText").textContent = t.label;
  openAIKeyDialog.querySelector(".openaiKeyRememberText").textContent = t.remember;
  openAIKeyDialog.querySelector(".openaiKeySave").textContent = t.save;
  openAIKeyDialog.querySelector(".openaiKeyCancel").textContent = t.cancel;
  const forgetButton = openAIKeyDialog.querySelector(".openaiKeyForget");
  forgetButton.textContent = t.forget;
  forgetButton.hidden = !extraKeyPresent[provider];
  const getLink = openAIKeyDialog.querySelector(".openaiKeyGet");
  getLink.textContent = t.getKey;
  getLink.href = info.page;
  openAIKeyDialog.querySelector("#openaiKeyRemember").checked = providerKeyRemembered(provider);
  const input = openAIKeyDialog.querySelector("#openaiKeyInput");
  input.value = "";
  input.placeholder = info.placeholder;
  setOpenAIKeyStatus(message, message ? "error" : "");
  if (!openAIKeyDialog.open) {
    openAIKeyDialog.showModal();
  }
  updateKeyTabs();
  clientLog("provider_key_dialog", { provider, reason: message ? "missing" : "menu" });
  input.focus();
}

// The API refused a search for want of a provider key (provider_key_required). Opens the dialog
// of the first missing Google or Anthropic key and names every missing provider; a missing
// OpenAI key alone goes to the OpenAI dialog, as before.
function openMissingProviderKeyDialog(detail) {
  const missing = Array.isArray(detail?.missing_providers) ? detail.missing_providers : [];
  const oneOf = Array.isArray(detail?.embeddings_need_one_of) ? detail.embeddings_need_one_of : [];
  const target = missing.find((provider) => EXTRA_KEY_PROVIDERS[provider])
    || (oneOf.length ? "google" : "");
  if (!target) {
    if (missing.includes("openai")) {
      openOpenAIKeyDialog({ reason: "openai_key_required" });
    }
    return;
  }
  const t = providerKeyTexts(target);
  const names = missing.map((provider) => MODEL_PROVIDER_LABELS[provider] || provider).join(t.and);
  const parts = [];
  if (oneOf.length) {
    parts.push(t.embeddings);
  }
  if (names) {
    parts.push(t.missing(names));
  }
  clientLog("provider_key_missing", { missing_providers: missing, embeddings_need_one_of: oneOf });
  openProviderKeyDialog(target, { message: parts.join(" ") });
}

// The provider refused the key of a search because it has expired (openai_key_expired or
// provider_key_expired): the API stopped at that first refusal. Reopens that provider's dialog
// with one sentence asking to replace the key.
function openExpiredKeyDialog(detail) {
  const expired = Array.isArray(detail?.expired_providers) && detail.expired_providers.length
    ? detail.expired_providers
    : (detail?.error_code === "openai_key_expired" ? ["openai"] : []);
  clientLog("provider_key_expired", { expired_providers: expired });
  const target = expired.find((provider) => EXTRA_KEY_PROVIDERS[provider]);
  if (target) {
    openProviderKeyDialog(target, { message: providerKeyTexts(target).expired });
  } else if (expired.includes("openai")) {
    openOpenAIKeyDialog({ reason: "openai_key_expired" });
  }
}

async function submitProviderKey(provider) {
  const info = EXTRA_KEY_PROVIDERS[provider];
  const t = providerKeyTexts(provider);
  const input = openAIKeyDialog.querySelector("#openaiKeyInput");
  const key = input.value.trim();
  if (!key) {
    setOpenAIKeyStatus(t.empty, "error");
    return;
  }
  if (!/^[A-Za-z0-9_-]{20,512}$/.test(key)) {
    setOpenAIKeyStatus(t.malformed, "error");
    return;
  }
  const saveButton = openAIKeyDialog.querySelector(".openaiKeySave");
  const remember = openAIKeyDialog.querySelector("#openaiKeyRemember").checked;
  saveButton.disabled = true;
  setOpenAIKeyStatus(t.checking, "busy");
  try {
    const response = await window.fetch(appUrl(info.endpoint), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, remember: Boolean(remember) }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const code = body?.detail?.error_code || "";
      setOpenAIKeyStatus(code === "provider_key_refused" ? t.refused : (body?.detail?.error || t.refused), "error");
      clientLog("provider_key_check", { provider, ok: false, code });
      return;
    }
    input.value = "";
    extraKeyPresent[provider] = true;
    setProviderKeyRememberedFlag(provider, remember);
    clientLog("provider_key_check", { provider, ok: true });
    updateKeyTabs();
    closeOpenAIKeyDialog();
    setupTaskModelSettings();  // this provider's models now appear in Settings
  } catch (error) {
    setOpenAIKeyStatus(String(error?.message || error), "error");
  } finally {
    saveButton.disabled = false;
  }
}

function forgetProviderKey(provider) {
  extraKeyPresent[provider] = false;
  setProviderKeyRememberedFlag(provider, false);
  window.fetch(appUrl(`${EXTRA_KEY_PROVIDERS[provider].endpoint}/forget`), { method: "POST" })
    .catch(() => {
      // Offline: the cookie stays until it expires or the next forget.
    })
    .finally(() => setupTaskModelSettings());
}

function appendKeyMenuItem(menuIndex, id, title, text, onClick) {
  const item = document.createElement("button");
  item.id = id;
  item.className = "appMenuNavItem";
  item.type = "button";
  const label = document.createElement("span");
  const strong = document.createElement("strong");
  strong.textContent = title;
  const span = document.createElement("span");
  span.textContent = text;
  label.append(strong, span);
  item.append(label);
  item.addEventListener("click", onClick);
  menuIndex.append(item);
}

function setupOpenAIKeyDialog() {
  if (!BYOK_REQUIRED || !openAIKeyDialog) {
    return;
  }
  openAIKeyDialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    if (EXTRA_KEY_PROVIDERS[keyDialogProvider]) {
      submitProviderKey(keyDialogProvider);
    } else {
      submitOpenAIKey();
    }
  });
  openAIKeyDialog.querySelector(".openaiKeyCancel").addEventListener("click", () => closeOpenAIKeyDialog());
  // A tab shows the form of its provider; the pending action of an OpenAI request survives a
  // look at another tab only until another key is saved.
  openAIKeyDialog.querySelectorAll(".keyTab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const provider = tab.dataset.provider;
      if (provider === keyDialogProvider) {
        return;
      }
      if (EXTRA_KEY_PROVIDERS[provider]) {
        const pending = openAIKeyPendingAction;
        openProviderKeyDialog(provider);
        openAIKeyPendingAction = pending;
      } else {
        openOpenAIKeyDialog();
      }
    });
  });
  openAIKeyDialog.addEventListener("cancel", () => { openAIKeyPendingAction = null; });
  openAIKeyDialog.querySelector(".openaiKeyForget").addEventListener("click", () => {
    openAIKeyDialog.querySelector(".openaiKeyForget").hidden = true;
    if (EXTRA_KEY_PROVIDERS[keyDialogProvider]) {
      const provider = keyDialogProvider;
      forgetProviderKey(provider);
      setOpenAIKeyStatus(providerKeyTexts(provider).forgotten, "ok");
      updateKeyTabs();
      clientLog("provider_key_forgotten", { provider });
      return;
    }
    forgetOpenAIKey();
    setupTaskModelSettings();  // the OpenAI models leave Settings
    setOpenAIKeyStatus(openAIKeyTexts().forgotten, "ok");
    updateKeyTabs();
    clientLog("openai_key_forgotten", {});
  });
  // A menu entry to enter, change or forget the key, added only in BYOK mode (the owner
  // instance's menu is unchanged).
  // One entry for the three keys (2026-12-15): the dialog opens on the OpenAI tab.
  const menuIndex = document.querySelector("#appMenuIndexScreen");
  if (menuIndex) {
    appendKeyMenuItem(menuIndex, "appMenuOpenAIKeyButton", pageFr("API keys"),
      pageFr("OpenAI, Google, Anthropic: enter, change or forget your keys."),
      () => openOpenAIKeyDialog());
  }
}

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

// VOICE-AGENT-126: shared vocabulary (language markers, section families, stopwords) comes from
// lexicons.json, injected as window.__LEXICONS__ by the / route, so this file (voice) and
// app/main.py (text) read ONE source. Empty fallback keeps the app running if the injection is
// missing (degraded: en-only detection, no families) rather than throwing at load.
const LEXICONS = (typeof window !== "undefined" && window.__LEXICONS__ && typeof window.__LEXICONS__ === "object") ? window.__LEXICONS__ : {};
if (!Array.isArray(LEXICONS.french_markers)) { console.error("VOICE-AGENT-126: window.__LEXICONS__ missing/invalid; language & family detection degraded."); }
const FRENCH_MARKERS = new Set(LEXICONS.french_markers);
const FRENCH_PHRASES = LEXICONS.french_phrases;

function normalizeUiLanguage(value) {
  const clean = String(value || "en").trim().toLowerCase().replace("_", "-").split("-", 1)[0];
  return clean === "fr" ? "fr" : "en";
}

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function foldLanguageText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0153/g, "oe")
    .replace(/\u00e6/g, "ae");
}

function normalizedIntentText(value) {
  return foldLanguageText(value).replace(/[^a-z0-9]+/g, " ").trim();
}


// VOICE-AGENT-259: same complete-message parser as agent_about_intent() in Python.
function agentAboutIntent(value) {
  const config = LEXICONS.agent_about || {};
  let remaining = normalizedIntentText(value);
  const prefixes = (config.prefixes || []).map(normalizedIntentText).sort((a, b) => b.length - a.length);
  const suffixes = (config.suffixes || []).map(normalizedIntentText).sort((a, b) => b.length - a.length);
  let changed = true;
  while (remaining && changed) {
    changed = false;
    for (const prefix of prefixes) {
      if (remaining.startsWith(prefix + " ")) {
        remaining = remaining.slice(prefix.length).trim();
        changed = true;
        break;
      }
    }
    for (const suffix of suffixes) {
      if (remaining.endsWith(" " + suffix)) {
        remaining = remaining.slice(0, -suffix.length).trim();
        changed = true;
        break;
      }
    }
  }
  const phrases = Object.entries(config.topics || {}).flatMap(([topic, languages]) =>
    Object.entries(languages).flatMap(([language, values]) => values.map((phrase) => [normalizedIntentText(phrase), topic, language]))
  ).sort((a, b) => b[0].length - a[0].length);
  const topics = new Set();
  let language = "";
  while (remaining) {
    const match = phrases.find(([phrase]) => remaining === phrase || remaining.startsWith(phrase + " "));
    if (!match) return null;
    topics.add(match[1]);
    language ||= match[2];
    remaining = remaining.slice(match[0].length).trim();
    for (const joiner of config.joiners || []) {
      if (remaining.startsWith(joiner + " ")) {
        remaining = remaining.slice(joiner.length).trim();
        break;
      }
    }
  }
  return topics.size ? { topics: ["identity", "style", "sources"].filter((topic) => topics.has(topic)), language } : null;
}

// VOICE-AGENT-167: the transcriber, handed silence, returns its OWN bias prompt as the
// transcription. Measured on client-20260826.log (video #5 rehearsal): two user turns whose
// text is byte-identical to transcription_prompt(), one of which cut the assistant off
// mid-word and, because the list contains "screenplay" and "screenwriter" (both
// background_detail_topic_words), fired a forced_verbose_refetch that sent the answer off on
// a tangent. This is the shadow of VOICE-AGENT-128: the bias text works, and on silence the
// decoder finds it more probable than nothing at all.
//
// Detected from the SAME lists that build the prompt (lexicons.json, VOICE-AGENT-126), never
// from a copy, so a shoot's vocabulary change cannot leave the guard behind. Two narrow rules,
// both requiring five vocabulary terms so no real sentence can trip them: an echo of the
// prompt string (whole or truncated), and the comma-separated list shape a person does not
// speak.
const ASR_VOCABULARY = [...(LEXICONS.asr_domain_terms || []), ...(LEXICONS.asr_proper_nouns || [])];
const ASR_VOCABULARY_KEYS = new Set(ASR_VOCABULARY.map((term) => normalizedIntentText(term)).filter(Boolean));
const ASR_PROMPT_ECHO_TEXT = normalizedIntentText(
  [...(LEXICONS.asr_prompt_intro || []), ...ASR_VOCABULARY].join(" "),
);
const ASR_ECHO_MIN_TERMS = 5;

function isAsrPromptEcho(value) {
  const normalized = normalizedIntentText(value);
  if (!normalized || ASR_VOCABULARY_KEYS.size === 0) return false;

  const segments = String(value)
    .split(",")
    .map((part) => normalizedIntentText(part))
    .filter(Boolean);
  const known = segments.filter((part) => ASR_VOCABULARY_KEYS.has(part)).length;

  // Rule 1: the prompt itself, whole or cut short by the decoder.
  if (known >= ASR_ECHO_MIN_TERMS && ASR_PROMPT_ECHO_TEXT.includes(normalized)) return true;
  // Rule 2: the list shape. Five or more comma-separated parts, nearly all of them vocabulary.
  if (segments.length >= ASR_ECHO_MIN_TERMS && known >= Math.ceil(segments.length * 0.8)) return true;
  // Rule 3 (VOICE-AGENT-200): a short run of the vocabulary, in list order, with no comma and
  // no other word. "Box office gross." and "box office gross budget filmography." came back on
  // near-silent fragments on 2026-10-05; rules 1 and 2 count comma-separated parts, so a run
  // with no comma was one unknown part and passed. Two whole terms at least, so "box office"
  // alone, a plausible real follow-up, still goes through.
  if (isAsrVocabularyRun(normalized)) return true;

  return false;
}

// VOICE-AGENT-205: mean and minimum token logprob of a transcription, from the logprobs the
// session asks for (`include` in realtime_session_config). Empty object when the event has
// none (older transcription model, or the field renamed), so the log line never breaks.
function asrLogprobSummary(logprobs) {
  if (!Array.isArray(logprobs) || logprobs.length === 0) return {};
  const values = logprobs.map((item) => Number(item?.logprob)).filter((v) => Number.isFinite(v));
  if (values.length === 0) return {};
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return {
    asr_logprob_mean: Math.round(mean * 1000) / 1000,
    asr_logprob_min: Math.round(Math.min(...values) * 1000) / 1000,
    asr_tokens: values.length,
  };
}

const ASR_VOCABULARY_RUN_KEYS =ASR_VOCABULARY.map((term) => normalizedIntentText(term)).filter(Boolean);
const ASR_ECHO_RUN_MIN_TERMS = 2;

function isAsrVocabularyRun(normalized) {
  for (let start = 0; start < ASR_VOCABULARY_RUN_KEYS.length; start += 1) {
    let run = ASR_VOCABULARY_RUN_KEYS[start];
    let end = start;
    while (run.length < normalized.length && end + 1 < ASR_VOCABULARY_RUN_KEYS.length) {
      end += 1;
      run = `${run} ${ASR_VOCABULARY_RUN_KEYS[end]}`;
    }
    if (run === normalized && end - start + 1 >= ASR_ECHO_RUN_MIN_TERMS) return true;
  }
  return false;
}

function isVerboseDetailRequest(value) {
  const clean = normalizedIntentText(value);
  return verboseDetailTriggerPhrases.some((phrase) => clean.includes(phrase));
}

// Option 2 (voice parity with /text-chat VOICE-AGENT-104): background-detail topic
// words/phrases that mean a rich question about the entity already on screen
// (production / release / reception / writing). Mirrors the server
// BACKGROUND_DETAIL_TOPIC_WORDS / _PHRASES so the voice path treats "what did critics
// think", "how was the production", "box office" as verbose-detail requests too.
const backgroundDetailTopicWords = new Set(LEXICONS.background_detail_topic_words);
const backgroundDetailTopicPhrases = LEXICONS.background_detail_topic_phrases;

function isBackgroundDetailRequest(value) {
  const clean = normalizedIntentText(value);
  if (!clean) return false;
  if (backgroundDetailTopicPhrases.some((phrase) => clean.includes(phrase))) return true;
  const tokens = new Set(clean.split(" "));
  for (const word of backgroundDetailTopicWords) {
    if (tokens.has(word)) return true;
  }
  // VOICE-AGENT-114: also open the -107 gate whenever the -106 families would produce sections
  // to reorder. Before this, the gate (token-exact word set) and the families (substring set)
  // were two lists that had drifted apart, so "how were the visual effects done?" reordered
  // nothing AND triggered no refetch. Deriving the gate from the families makes them one
  // source: if -106 knows what to surface, -107 goes and fetches it. Additive, so every word
  // the token set already caught still works.
  return relevantSectionKeywords(clean).length > 0;
}

function shouldUseVerboseDetail(value) {
  return isVerboseDetailRequest(value) || isBackgroundDetailRequest(value);
}

// VOICE-AGENT-106: keep the Wikipedia sections whose composite title matches the user's
// background topic (production / release / reception+critics / writing), so e.g. "Reception
// - Critical response" survives the max-sections cap even when it sits late in the page
// (fine sections from WIKIPEDIA-CRAWLER-016). Substring-matched (normalized) against both
// the question and the section titles.
const BACKGROUND_FAMILY_KEYWORDS = LEXICONS.background_family_keywords;

// VOICE-AGENT-113: words too generic to say anything about which SECTION is wanted. They are
// either conversational filler or the entity type itself, and would otherwise score against
// unrelated titles.
const INTENT_STOPWORDS = new Set(LEXICONS.intent_stopwords);

// VOICE-AGENT-122: phrases by which a spoken answer describes its own material ("the record",
// "the data I have here"). Measured, not filtered: souls/_core.md forbids them, this counts
// what slips through. Same list and same matching as main.py, from lexicons.json.
const META_TALK_TERMS = (LEXICONS.meta_talk_terms || [])
  .map((term) => normalizedIntentText(term))
  .filter(Boolean);

function metaTalkHits(text) {
  const padded = ` ${normalizedIntentText(text)} `;
  return META_TALK_TERMS.filter((term) => padded.includes(` ${term} `));
}

function intentTokens(value) {
  const seen = new Set();
  for (const token of normalizedIntentText(value).split(" ")) {
    if (token.length >= 4 && !INTENT_STOPWORDS.has(token)) {
      seen.add(token);
    }
  }
  return [...seen];
}

// How specifically does this section title answer THIS question? The family match
// (VOICE-AGENT-106) says "reception" or "production"; this says "the Music one, not the Casting
// one". Prefix comparison both ways so "languages" (question) reaches "Language" (title).
function titleIntentScore(title, questionTokens) {
  if (!questionTokens.length) return 0;
  const titleTokens = intentTokens(title);
  if (!titleTokens.length) return 0;
  let score = 0;
  for (const q of questionTokens) {
    if (titleTokens.some((t) => t.startsWith(q) || q.startsWith(t))) {
      score += 1;
    }
  }
  return score;
}

function relevantSectionKeywords(value) {
  const clean = normalizedIntentText(value);
  if (!clean) return [];
  const keywords = [];
  for (const family of Object.values(BACKGROUND_FAMILY_KEYWORDS)) {
    if (family.some((kw) => clean.includes(kw))) {
      keywords.push(...family);
    }
  }
  return keywords;
}

function detectUiLanguageFromText(text) {
  const raw = String(text || "").trim().toLowerCase();
  if (!raw) {
    return "en";
  }

  const folded = foldLanguageText(raw);
  const spaced = folded.replace(/[^a-z']+/g, " ");
  let score = folded !== raw ? 1 : 0;
  if (/\b[ldjmntsqc]'[a-z]/.test(folded)) {
    score += 1;
  }
  if (FRENCH_PHRASES.some((phrase) => spaced.includes(phrase))) {
    score += 2;
  }
  const markers = new Set((folded.match(/[a-z']+/g) || []).filter((token) => FRENCH_MARKERS.has(token)));
  score += Math.min(3, markers.size);
  return score >= 2 ? "fr" : "en";
}

function currentUiLanguage(args = {}) {
  if (args.ui_language || args.uiLanguage) {
    return normalizeUiLanguage(args.ui_language || args.uiLanguage);
  }
  return normalizeUiLanguage(activeUiLanguage || currentSearchState?.ui_language || "en");
}

function parseUrlBooleanFlag(value) {
  if (value === null || value === undefined) {
    return null;
  }
  const clean = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(clean)) {
    return true;
  }
  if (["0", "false", "no", "off"].includes(clean)) {
    return false;
  }
  return null;
}

// Card pointing (focus_result_card) is off unless the visitor turns it on in Settings (or the URL
// asks for it). On GPT Live each call is a full round of the delegated backend: in the replay
// of 2026-12-23, 26 card marks cost one round of 13,000 to 15,000 input tokens each and added
// seconds before the answer. Off, the highlight follows the titles heard in the answer
// (syncSpokenCardHighlightFromTranscriptDelta), which costs nothing.
const CARD_FOCUS_STORAGE_KEY = "t2s_card_focus";

function storedCardFocusChoice() {
  try {
    return window.localStorage.getItem(CARD_FOCUS_STORAGE_KEY) === "1";
  } catch (_error) {
    return false;
  }
}

function structuredCardFocusPreference() {
  const params = new URLSearchParams(window.location.search);
  const value = params.get("structuredCardFocus") ?? params.get("structured_card_focus");
  const fromUrl = parseUrlBooleanFlag(value);
  return fromUrl === null ? storedCardFocusChoice() : fromUrl;
}

function setupCardFocusSetting() {
  const toggle = document.querySelector("#cardFocusToggle");
  if (!toggle) {
    return;
  }
  toggle.checked = structuredCardFocusPreference();
  toggle.addEventListener("change", () => {
    try {
      if (toggle.checked) {
        window.localStorage.setItem(CARD_FOCUS_STORAGE_KEY, "1");
      } else {
        window.localStorage.removeItem(CARD_FOCUS_STORAGE_KEY);
      }
    } catch (_error) {
      // Private mode without storage: the choice lasts for this page only.
    }
    clientLog("card_focus_setting", { enabled: toggle.checked });
  });
}

function structuredCardFocusRequested() {
  return structuredCardFocusPreference() !== false;
}

function structuredCardFocusEnabled() {
  return structuredCardFocusActive && structuredCardFocusRequested();
}

function spokenSubtitlesPreference() {
  const params = new URLSearchParams(window.location.search);
  const value = params.get("spokenSubtitles") ?? params.get("spoken_subtitles");
  return parseUrlBooleanFlag(value);
}

function spokenSubtitlesRequested() {
  return spokenSubtitlesPreference() !== false;
}

function spokenSubtitlesEnabled() {
  return spokenSubtitlesActive && spokenSubtitlesRequested();
}

function userTranscriptSubtitlesPreference() {
  const params = new URLSearchParams(window.location.search);
  const value = params.get("userTranscriptSubtitles") ?? params.get("user_transcript_subtitles");
  return parseUrlBooleanFlag(value);
}

function userTranscriptSubtitlesRequested() {
  return userTranscriptSubtitlesPreference() !== false;
}

function userTranscriptSubtitlesEnabled() {
  return userTranscriptSubtitlesActive && userTranscriptSubtitlesRequested();
}

// VOICE-AGENT-118: persona selection for this page load, e.g. ?soul=video-store. Validated
// client-side to the same slug shape the server accepts, so a typo travels as "no preference"
// (server default) instead of as a junk query string. The server re-validates regardless.
// VOICE-AGENT-215: a persona chosen in Settings is saved on this device and wins over ?soul=
// (and therefore over AGENT_SOUL): an installed Edge app ignores the URL of its shortcut, so
// the picker is the only selection that survives every way of launching the app.
const PERSONA_STORAGE_KEY = "voiceAgent.soul";
const SOUL_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
let sessionSoulOverride = null;
// Actual server-resolved profile of the running connection, independent of Settings.
let realtimeSessionSoul = "default";

function storedSoulPreference() {
  try {
    const value = (window.localStorage.getItem(PERSONA_STORAGE_KEY) ?? "").trim().toLowerCase();
    return SOUL_SLUG_PATTERN.test(value) ? value : null;
  } catch (error) {
    return null;
  }
}

function storeSoulPreference(slug) {
  try {
    window.localStorage.setItem(PERSONA_STORAGE_KEY, slug);
  } catch (error) {
    // Private window or blocked storage: the choice still holds for this page load.
  }
  sessionSoulOverride = slug;
}

// The persona of a browser set to French, as long as nobody has chosen one: the default companion
// with a French voice. Not stored: it follows the browser, and any choice wins over it.
const FRENCH_DEFAULT_SOUL = "companion-fr";
// False once /souls says that this deployment answers with a persona of its own (AGENT_SOUL).
let languageDefaultSoulAllowed = true;

function soulPreference() {
  return chosenSoul() || (languageDefaultSoulAllowed && browserLanguage() === "fr" ? FRENCH_DEFAULT_SOUL : null);
}

// What the user, or the URL, has asked for.
function chosenSoul() {
  const chosen = sessionSoulOverride || storedSoulPreference();
  if (chosen) {
    return chosen;
  }
  const params = new URLSearchParams(window.location.search);
  const value = (params.get("soul") ?? params.get("soulSlug") ?? "").trim().toLowerCase();
  return SOUL_SLUG_PATTERN.test(value) ? value : null;
}

// VOICE-AGENT-118: Realtime voice for this page load, e.g. ?voice=cedar. Same contract as the
// persona slug: shape-checked here, validated against REALTIME_VOICES server-side, and an
// unknown name falls back to the AGENT_VOICE default rather than failing the session. Voice
// selection only takes effect on a NEW session, so change it before pressing Start.
function voicePreference() {
  const params = new URLSearchParams(window.location.search);
  const value = (params.get("voice") ?? "").trim().toLowerCase();
  return /^[a-z]+$/.test(value) ? value : null;
}

function realtimeSessionUrl() {
  const url = new URL(appUrl("session"));
  const soul = soulPreference();
  if (soul) {
    url.searchParams.set("soul", soul);
  }
  const voice = voicePreference();
  if (voice) {
    url.searchParams.set("voice", voice);
  }
  const structuredPreference = structuredCardFocusPreference();
  if (structuredPreference !== null) {
    url.searchParams.set("structured_card_focus", structuredPreference ? "1" : "0");
  }
  const spokenSubtitlePreference = spokenSubtitlesPreference();
  if (spokenSubtitlePreference !== null) {
    url.searchParams.set("spoken_subtitles", spokenSubtitlePreference ? "1" : "0");
  }
  const userTranscriptSubtitlePreference = userTranscriptSubtitlesPreference();
  if (userTranscriptSubtitlePreference !== null) {
    url.searchParams.set("user_transcript_subtitles", userTranscriptSubtitlePreference ? "1" : "0");
  }
  return url.toString();
}

function setUrlBooleanPreference(camelName, snakeName, enabled) {
  const url = new URL(window.location.href);
  url.searchParams.set(camelName, enabled ? "1" : "0");
  url.searchParams.delete(snakeName);
  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
}

function updateAppMenuToggles() {
  if (spokenSubtitlesMenuToggle) {
    spokenSubtitlesMenuToggle.checked = spokenSubtitlesPreference() === true;
  }
  if (userTranscriptSubtitlesMenuToggle) {
    userTranscriptSubtitlesMenuToggle.checked = userTranscriptSubtitlesPreference() === true;
  }
}

const APP_MENU_SCREEN_TITLES = {
  index: "Menu",
  settings: "Settings",
  about: "About",
};

function appMenuScreenElement(screenName) {
  if (screenName === "settings") {
    return appMenuSettingsScreen;
  }
  if (screenName === "about") {
    return appMenuAboutScreen;
  }
  return appMenuIndexScreen;
}

function appMenuFocusableElements() {
  if (!appMenuDrawer || appMenuDrawer.hidden) {
    return [];
  }
  const selector = [
    "a[href]",
    "button:not([disabled])",
    "input:not([disabled])",
    "select:not([disabled])",
    "textarea:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
  ].join(",");
  return Array.from(appMenuDrawer.querySelectorAll(selector)).filter((element) => {
    return element.getClientRects().length > 0;
  });
}

function focusAppMenuScreen(screenName, fallbackElement = null) {
  if (!appMenuDrawer || appMenuDrawer.hidden) {
    return;
  }
  const screen = appMenuScreenElement(screenName);
  const focusable = appMenuFocusableElements();
  const screenTarget = screen ? focusable.find((element) => screen.contains(element)) : null;
  const focusTarget =
    fallbackElement || screenTarget || (screenName === "index" ? appMenuCloseButton : appMenuBackButton) || appMenuDrawer;
  if (focusTarget && typeof focusTarget.focus === "function") {
    focusTarget.focus({ preventScroll: true });
  }
}

function focusAppMenuStart() {
  if (!appMenuDrawer || appMenuDrawer.hidden) {
    return;
  }
  const currentScreen = appMenuDrawer.dataset.menuScreen || "index";
  if (currentScreen === "index") {
    const focusTarget = appMenuCloseButton || appMenuFocusableElements()[0] || appMenuDrawer;
    if (focusTarget && typeof focusTarget.focus === "function") {
      focusTarget.focus({ preventScroll: true });
    }
    return;
  }
  focusAppMenuScreen(currentScreen);
}

function setAppMenuScreen(screenName, { focus = true, returnFocus = null } = {}) {
  if (!appMenuDrawer) {
    return;
  }
  const nextScreen = APP_MENU_SCREEN_TITLES[screenName] ? screenName : "index";
  const screens = {
    index: appMenuIndexScreen,
    settings: appMenuSettingsScreen,
    about: appMenuAboutScreen,
  };
  Object.entries(screens).forEach(([name, screen]) => {
    if (screen) {
      screen.hidden = name !== nextScreen;
    }
  });
  appMenuDrawer.dataset.menuScreen = nextScreen;
  if (appMenuTitle) {
    appMenuTitle.textContent = pageFr(APP_MENU_SCREEN_TITLES[nextScreen]);
  }
  if (appMenuBackButton) {
    appMenuBackButton.hidden = nextScreen === "index";
  }
  if (nextScreen === "settings") {
    updateAppMenuToggles();
  }
  if (returnFocus) {
    appMenuScreenReturnFocus = returnFocus;
  } else if (nextScreen === "index") {
    appMenuScreenReturnFocus = null;
  }
  if (focus) {
    window.requestAnimationFrame(() => focusAppMenuScreen(nextScreen));
  }
}

// The API instance (colour) and version that answer this app, read-only in the About and
// Settings screens: a visitor cannot pick an instance, the server decides
// (runtime/text2sql-url). Read from /tool/health, which asks the API's own health probe and
// costs no tokens. The lines stay hidden when the API cannot tell (unreachable, or an instance
// too old to report its name and version).
const API_INSTANCE_DOTS = { blue: "🔵", green: "🟢", violet: "🟣", brown: "🟤" };

async function refreshApiVersionLines() {
  try {
    const response = await fetch(appUrl("tool/health"));
    if (!response.ok) {
      return;
    }
    const health = await response.json();
    const version = typeof health.api_version === "string" ? health.api_version : "";
    const instance = typeof health.api_instance === "string" ? health.api_instance : "";
    if (!version && !instance) {
      return;
    }
    const parts = [];
    if (instance) {
      parts.push(`${API_INSTANCE_DOTS[instance] || "⚪"} ${instance}`);
    }
    if (version) {
      parts.push(`version ${version}`);
    }
    const text = parts.join(" · ");
    const aboutLine = document.getElementById("aboutApiVersion");
    if (aboutLine) {
      aboutLine.textContent = `API ${text}`;
      aboutLine.hidden = false;
    }
    const settingsValue = document.getElementById("settingsApiVersion");
    const settingsBlock = document.getElementById("apiVersionSetting");
    if (settingsValue && settingsBlock) {
      settingsValue.textContent = text;
      settingsBlock.hidden = false;
    }
  } catch {
    // Leave the lines as they were: the menu must open even when the API is down.
  }
}

function openAppMenuScreen(screenName, triggerElement) {
  if (screenName === "about" || screenName === "settings") {
    refreshApiVersionLines();
  }
  if (screenName === "settings") {
    // Redrawn on each visit: the page language, a key added or forgotten, or an API instance
    // switched to another version can each change what the drop-downs offer.
    setupTaskModelSettings();
  }
  setAppMenuScreen(screenName, {
    focus: true,
    returnFocus: triggerElement instanceof HTMLElement ? triggerElement : null,
  });
  clientLog("app_menu_screen_opened", { screen: screenName });
}

// VOICE-AGENT-080: open the App Menu straight to the About screen (credits/attribution).
// Used by the "?" keyboard shortcut and reusable elsewhere.
function openAboutScreen() {
  if (!appMenuAboutScreen) {
    return;
  }
  if (appMenuDrawer && appMenuDrawer.hidden) {
    openAppMenu();
  }
  openAppMenuScreen("about", appMenuButton);
}

function backToAppMenuIndex() {
  const focusTarget =
    appMenuScreenReturnFocus &&
    document.contains(appMenuScreenReturnFocus) &&
    typeof appMenuScreenReturnFocus.focus === "function"
      ? appMenuScreenReturnFocus
      : null;
  setAppMenuScreen("index", { focus: false });
  window.requestAnimationFrame(() => {
    focusAppMenuScreen("index", focusTarget || appMenuSettingsButton || appMenuCloseButton || appMenuDrawer);
  });
  clientLog("app_menu_back");
}

function openAppMenu() {
  if (!appMenuDrawer || !appMenuBackdrop || !appMenuButton) {
    return;
  }
  if (!appMenuDrawer.hidden) {
    focusAppMenuStart();
    return;
  }
  updateAppMenuToggles();
  setAppMenuScreen("index", { focus: false });
  appMenuPreviouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  appMenuBackdrop.hidden = false;
  appMenuDrawer.hidden = false;
  document.body.classList.add("appMenuOpen");
  appMenuButton.setAttribute("aria-expanded", "true");
  window.requestAnimationFrame(focusAppMenuStart);
  clientLog("app_menu_opened");
}

function closeAppMenu({ restoreFocus = true } = {}) {
  if (!appMenuDrawer || appMenuDrawer.hidden) {
    return;
  }
  appMenuDrawer.hidden = true;
  if (appMenuBackdrop) {
    appMenuBackdrop.hidden = true;
  }
  document.body.classList.remove("appMenuOpen");
  if (appMenuButton) {
    appMenuButton.setAttribute("aria-expanded", "false");
  }
  setAppMenuScreen("index", { focus: false });
  if (
    restoreFocus &&
    appMenuPreviouslyFocused &&
    document.contains(appMenuPreviouslyFocused) &&
    typeof appMenuPreviouslyFocused.focus === "function"
  ) {
    appMenuPreviouslyFocused.focus({ preventScroll: true });
  }
  appMenuPreviouslyFocused = null;
  clientLog("app_menu_closed");
}

function handleAppMenuKeydown(event) {
  if (!appMenuDrawer || appMenuDrawer.hidden) {
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeAppMenu();
    return;
  }
  if (event.key !== "Tab") {
    return;
  }

  const focusable = appMenuFocusableElements();
  if (!focusable.length) {
    event.preventDefault();
    appMenuDrawer.focus({ preventScroll: true });
    return;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (!appMenuDrawer.contains(document.activeElement)) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return;
  }
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus({ preventScroll: true });
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus({ preventScroll: true });
  }
}

function setAppMenuBooleanSetting(toggle, camelName, snakeName, settingName) {
  if (!toggle) {
    return;
  }
  const enabled = toggle.checked;
  setUrlBooleanPreference(camelName, snakeName, enabled);
  updateAppMenuToggles();
  clientLog("app_menu_setting_changed", { setting: settingName, enabled });
}

function setConversationActive(active) {
  newConversationButton.hidden = !active;
}

function syncResultsMode() {
  panel.classList.toggle("resultsMode", !resultsPanel.hidden);
}

const resultsPanelObserver = new MutationObserver(syncResultsMode);
resultsPanelObserver.observe(resultsPanel, { attributes: true, attributeFilter: ["hidden"] });
syncResultsMode();

function clearQueryDetailsDock() {
  queryDetailsDock.hidden = true;
  queryDetailsDock.replaceChildren();
  document.querySelectorAll(".queryDetailsToggle").forEach((button) => {
    button.setAttribute("aria-expanded", "false");
    button.textContent = "▶";
  });
}

function buildQueryDetailsToggle(detailsText) {
  if (!detailsText) {
    return null;
  }

  const button = document.createElement("button");
  button.className = "queryDetailsToggle";
  button.type = "button";
  button.setAttribute("aria-label", "Toggle query details");
  button.setAttribute("aria-expanded", "false");
  button.textContent = "▶";
  button.addEventListener("click", () => {
    const shouldOpen = queryDetailsDock.hidden;
    document.querySelectorAll(".queryDetailsToggle").forEach((item) => {
      item.setAttribute("aria-expanded", "false");
      item.textContent = "▶";
    });
    queryDetailsDock.replaceChildren();
    if (shouldOpen) {
      const pre = document.createElement("pre");
      pre.textContent = detailsText;
      queryDetailsDock.append(pre);
      queryDetailsDock.hidden = false;
      button.setAttribute("aria-expanded", "true");
      button.textContent = "▲";
    } else {
      queryDetailsDock.hidden = true;
      button.textContent = "▶";
    }
  });
  return button;
}

// VOICE-AGENT-261: a thumbs up or down, with an optional one-line comment, on ONE text2sql
// search result. The row is built once per search, in the answer block of
// renderText2SqlResult(), never on a Load more page (append) and never by a view chip (the chips
// redraw the view host, not the answer block), so a search never carries two pairs. The context
// is the search response the screen was painted from (`output.upstream`): its own `question`,
// `question_hashed` (the top-level copy is nulled when there is no next page), `request_id`,
// `api_version`, `sql_query` and `result_entity`, which is what lets the API tie the vote to its
// cache row and request (FASTAPI-TEXT2SQL-061). The browser posts to this server's /feedback,
// never to the API, and that route sends it once (no retry, a vote must not count twice).
// A recorded vote is remembered for the page's lifetime (resultFeedbackVotes), so going Back to
// the same search shows the choice already made instead of inviting a second vote.
// Compact form (2026-11-14, the same on t2s-front): the function returns the result bar
// (`.t2sResultBar`), the row the view chips sit in, with the two thumbs at its right end and the
// comment form under it. The question is no visible text, only the accessible name of the thumbs
// group. renderText2SqlResult() puts the chips into this bar when there are some, else the bar
// carries the thumbs alone, at the place the chips would be.
const resultFeedbackVotes = new Map();

function resultFeedbackContext(output, args, upstream, uiLanguage) {
  if (!upstream || typeof upstream !== "object" || !Object.keys(upstream).length) {
    return null;
  }
  const question = String(upstream.question || args?.query || output?.query || "").trim();
  if (!question) {
    return null;
  }
  const field = (value, max) => {
    const clean = value === null || value === undefined ? "" : String(value);
    return clean ? clean.slice(0, max) : null;
  };
  return {
    question: question.slice(0, 4000),
    question_hashed: field(upstream.question_hashed, 200),
    request_id: field(upstream.request_id, 200),
    api_version: field(upstream.api_version, 100),
    sql_query: field(upstream.sql_query || output?.sql_query, 50000),
    result_entity: field(upstream.result_entity, 200),
    ui_language: uiLanguage,
  };
}

function resultFeedbackKey(context) {
  return context.request_id || `${context.question_hashed || ""}|${context.question}`;
}

function buildResultFeedbackRow(context) {
  if (!context) {
    return null;
  }
  // Every string is taken now, in the language of this result: the status line is written after
  // an await, when activeUiLanguage may already belong to a later turn.
  const text = {
    prompt: uiText("Was this result right?", "Ce résultat est-il juste ?"),
    up: uiText("Yes, this result is right", "Oui, ce résultat est juste"),
    down: uiText("No, this result is wrong", "Non, ce résultat est faux"),
    comment: uiText("Optional comment", "Commentaire facultatif"),
    placeholder: uiText("Add a comment (optional)", "Un commentaire ? (facultatif)"),
    send: uiText("Send", "Envoyer"),
    skip: uiText("Skip", "Passer"),
    sending: uiText("Sending…", "Envoi…"),
    thanks: uiText("Thanks", "Merci"),
    thanksDown: uiText(
      "This answer will be recomputed next time.",
      "Cette réponse sera recalculée la prochaine fois."
    ),
    failed: uiText(
      "Your feedback could not be sent. Try again.",
      "Votre avis n'a pas pu être envoyé. Réessayez."
    ),
  };
  const key = resultFeedbackKey(context);

  const bar = document.createElement("div");
  bar.className = "t2sResultBar";
  const row = document.createElement("div");
  row.className = "resultFeedback";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", text.prompt);

  const makeButton = (rating, glyph, label) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "resultFeedbackButton";
    button.dataset.rating = String(rating);
    button.setAttribute("aria-pressed", "false");
    button.setAttribute("aria-label", label);
    button.title = label;
    button.textContent = glyph;
    return button;
  };
  const upButton = makeButton(1, "👍", text.up);
  const downButton = makeButton(-1, "👎", text.down);

  const form = document.createElement("form");
  form.className = "resultFeedbackForm";
  form.hidden = true;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "resultFeedbackComment";
  input.maxLength = 2000;
  input.autocomplete = "off";
  input.enterKeyHint = "send";
  input.placeholder = text.placeholder;
  input.setAttribute("aria-label", text.comment);
  const sendButton = document.createElement("button");
  sendButton.type = "submit";
  sendButton.className = "resultFeedbackSend";
  sendButton.textContent = text.send;
  const skipButton = document.createElement("button");
  skipButton.type = "button";
  skipButton.className = "resultFeedbackSkip";
  skipButton.textContent = text.skip;
  form.append(input, sendButton, skipButton);

  // The short status ("Sending…", "Thanks") sits beside the thumbs; after a thumbs down the
  // note that the answer will be recomputed is read out and shown on hover, not printed. A
  // failure is a sentence, so it goes under the bar with the form it asks to send again.
  const status = document.createElement("span");
  status.className = "resultFeedbackStatus";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const failure = document.createElement("p");
  failure.className = "resultFeedbackError";
  failure.setAttribute("role", "status");
  failure.setAttribute("aria-live", "polite");
  const panel = document.createElement("div");
  panel.className = "resultFeedbackPanel";
  panel.hidden = true;
  panel.append(form, failure);

  row.append(upButton, downButton, status);
  bar.append(row, panel);
  const showStatus = (value, note = "") => {
    status.textContent = value;
    status.title = note;
    if (note) {
      const extra = document.createElement("span");
      extra.className = "srOnly";
      extra.textContent = ` ${note}`;
      status.append(extra);
    }
  };
  const setFailure = (value) => {
    failure.textContent = value;
  };
  const openPanel = (open) => {
    form.hidden = !open;
    panel.hidden = !open && !failure.textContent;
  };

  let pendingRating = 0;
  let busy = false;
  const setPressed = (rating) => {
    upButton.setAttribute("aria-pressed", String(rating === 1));
    downButton.setAttribute("aria-pressed", String(rating === -1));
  };
  const recordedRating = () => resultFeedbackVotes.get(key)?.rating || 0;
  const thanks = (rating) => showStatus(text.thanks, rating < 0 ? text.thanksDown : "");
  if (recordedRating()) {
    setPressed(recordedRating());
    thanks(recordedRating());
  }

  const choose = (rating) => {
    if (busy) {
      return;
    }
    // The same choice twice, once recorded, is not a second vote.
    if (rating === recordedRating() && form.hidden) {
      return;
    }
    pendingRating = rating;
    setPressed(rating);
    showStatus("");
    setFailure("");
    openPanel(true);
    // No automatic focus on a touch screen: the keyboard would cover the result for a comment
    // that is optional. With a mouse, the caret waits in the field (Enter sends, Escape skips).
    if (window.matchMedia?.("(pointer: fine)").matches) {
      input.focus({ preventScroll: true });
    }
  };

  const submit = async (withComment) => {
    if (busy || !pendingRating) {
      return;
    }
    busy = true;
    const rating = pendingRating;
    const comment = withComment ? input.value.trim() : "";
    [upButton, downButton, sendButton, skipButton].forEach((button) => { button.disabled = true; });
    input.disabled = true;
    setFailure("");
    showStatus(text.sending);
    try {
      const response = await fetch(appUrl("feedback"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...context, rating, ...(comment ? { comment } : {}) }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof body.detail === "string" ? body.detail : `HTTP ${response.status}`);
      }
      resultFeedbackVotes.set(key, { rating, id_feedback: body.id_feedback ?? null });
      pendingRating = 0;
      input.value = "";
      openPanel(false);
      thanks(rating);
    } catch (error) {
      // The form stays open with the comment typed, so a second Send is the retry.
      setPressed(rating);
      showStatus("");
      setFailure(text.failed);
      openPanel(true);
    } finally {
      busy = false;
      [upButton, downButton, sendButton, skipButton].forEach((button) => { button.disabled = false; });
      input.disabled = false;
    }
  };

  upButton.addEventListener("click", () => choose(1));
  downButton.addEventListener("click", () => choose(-1));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submit(true);
  });
  skipButton.addEventListener("click", () => submit(false));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      submit(false);
    }
  });
  return bar;
}

function cloneHistoryValue(value) {
  if (value === null || value === undefined) {
    return value;
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

function stablePageViewStringify(value) {
  if (value === null || value === undefined) {
    return "";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stablePageViewStringify(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stablePageViewStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(String(value));
}

function pageViewSignature(kind, payload) {
  return `${kind}:${stablePageViewStringify(payload)}`;
}

function firstDetailArgValue(args = {}, keys = []) {
  for (const key of keys) {
    const value = args[key];
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      return value;
    }
  }
  return "";
}

function detailArgsSignature(args = {}) {
  return {
    id: firstDetailArgValue(args, [
      "id",
      "wikidata_id",
      "ID_MOVIE",
      "ID_SERIE",
      "ID_PERSON",
      "ID_COMPANY",
      "ID_NETWORK",
      "ID_T2S_COLLECTION",
      "ID_TOPIC",
      "ID_T2S_LIST",
      "ID_MOVEMENT",
      "ID_TECHNICAL",
      "ID_GENRE",
      "ID_GROUP",
      "ID_DEATH",
      "ID_AWARD",
      "ID_NOMINATION",
      "ID_OCCUPATION",
      "ID_LOCATION",
      "ID_SOURCE_WORK",
      // Legacy tolerance only: locations keyed on ID_WIKIDATA before API 1.1.19. Kept last so
      // it can never outrank a real entity id in the signature.
      "ID_WIKIDATA",
    ]),
    id_serie: firstDetailArgValue(args, ["id_serie", "ID_SERIE"]),
    season_number: firstDetailArgValue(args, ["season_number", "SEASON_NUMBER"]),
    episode_number: firstDetailArgValue(args, ["episode_number", "EPISODE_NUMBER"]),
    ui_language: normalizeUiLanguage(args.ui_language || activeUiLanguage),
  };
}

function recordIdentitySignature(record = {}) {
  const request = detailRequestFromRecord(record);
  if (request) {
    return {
      toolName: request.toolName,
      ...detailArgsSignature({ ...request, ui_language: activeUiLanguage }),
    };
  }
  const idKeys = [
    "ID_MOVIE",
    "ID_SERIE",
    "ID_SEASON",
    "ID_EPISODE",
    "ID_PERSON",
    "ID_COMPANY",
    "ID_NETWORK",
    "ID_T2S_COLLECTION",
    "ID_TOPIC",
    "ID_T2S_LIST",
    "ID_MOVEMENT",
    "ID_TECHNICAL",
    "ID_GENRE",
    "ID_GROUP",
    "ID_DEATH",
    "ID_AWARD",
    "ID_NOMINATION",
    "ID_OCCUPATION",
    "ID_SOURCE_WORK",
    "ID_WIKIDATA",
  ];
  const ids = {};
  idKeys.forEach((key) => {
    if (record[key] !== null && record[key] !== undefined && String(record[key]).trim() !== "") {
      ids[key] = record[key];
    }
  });
  return {
    content_type: record.CONTENT_TYPE || "",
    title: titleForRecord(record),
    ids,
  };
}

function searchRecordSignature(record = {}) {
  const cardSpec = cardSpecFromRecord(record);
  if (cardSpec) {
    return {
      identity: recordIdentitySignature(record),
      title: cardSpec.title || "",
      subtitle: cardSpec.subtitle || "",
      imageUrl: cardSpec.imageUrl || "",
      meta: cardSpec.meta || [],
      rating: cardSpec.rating ?? "",
      overview: cardSpec.overview || "",
    };
  }
  return {
    identity: recordIdentitySignature(record),
    values: Object.fromEntries(
      Object.entries(record)
        .filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== "")
        .map(([key, value]) => [key, formatScalarValue(key, value)])
        .filter(([, value]) => value)
    ),
  };
}

function searchPageSignature(output = {}, args = {}, upstream = null, rows = null) {
  const cleanUpstream = upstream && typeof upstream === "object" ? upstream : output.upstream || {};
  const cleanRows = Array.isArray(rows)
    ? rows
    : Array.isArray(cleanUpstream.result)
      ? cleanUpstream.result
      : Array.isArray(output.rows)
        ? output.rows
        : [];
  const uiLanguage = normalizeUiLanguage(
    args.ui_language ||
    cleanUpstream.ui_language ||
    detectUiLanguageFromText(args.query || cleanUpstream.question || lastUserTranscript)
  );
  return pageViewSignature("search", {
    query: args.query || cleanUpstream.question || "",
    ui_language: uiLanguage,
    page: Number(output.page || cleanUpstream.page || args.page || 1),
    question_hashed: output.question_hashed || cleanUpstream.question_hashed || args.question_hashed || "",
    answer: output.answer || cleanUpstream.answer || "",
    error: output.error || cleanUpstream.error || "",
    rows: cleanRows.map((item) => searchRecordSignature(item?.data || item || {})),
  });
}

function currentSearchDomSignature() {
  const cards = Array.from(resultsContent.querySelectorAll(".search-poster-card")).map((card) => ({
    title: card.dataset.resultTitle || "",
    titleKey: card.dataset.resultTitleKey || "",
    subtitle: card.dataset.resultSubtitle || "",
    detailTool: card.dataset.resultDetailTool || "",
    detailId: card.dataset.resultDetailId || "",
  }));
  return pageViewSignature("search-dom", {
    query: currentSearchState?.query || "",
    ui_language: currentSearchState?.ui_language || activeUiLanguage,
    page: currentSearchState?.page || 1,
    question_hashed: currentSearchState?.question_hashed || "",
    cards,
  });
}

function detailRecordSignature(record = {}) {
  const ignoredKeys = new Set(["wikipedia_content"]);
  const compact = {};
  Object.keys(record || {})
    .sort()
    .forEach((key) => {
      if (!ignoredKeys.has(key)) {
        compact[key] = record[key];
      }
    });
  return {
    identity: recordIdentitySignature(record),
    title: titleForRecord(record),
    detail: compact,
  };
}

function entityDetailPageSignature(output = {}, args = {}) {
  const entity = output.entity || DETAIL_TOOL_ENTITIES[args.toolName] || "";
  const toolName = args.toolName || DETAIL_ENTITY_TO_TOOL[entity] || "";
  const uiLanguage = normalizeUiLanguage(output.ui_language || args.ui_language || activeUiLanguage);
  const detail = output.detail && typeof output.detail === "object" ? output.detail : null;
  const detailForSignature = detail
    ? {
        ...detail,
        ID_WIKIDATA: detail.ID_WIKIDATA || args.ID_WIKIDATA || args.wikidata_id,
      }
    : null;
  return pageViewSignature("entity-detail", {
    toolName,
    entity,
    args: detailArgsSignature({ ...args, ui_language: uiLanguage }),
    error: output.error || "",
    empty: detail ? "" : "1",
    detail: detailForSignature ? detailRecordSignature(detailForSignature) : null,
  });
}

function currentEntityDetailPageSignature() {
  if (!currentDetailState) {
    return "";
  }
  return entityDetailPageSignature(currentDetailState.output, currentDetailState.args);
}

function isSameRenderedEntityDetail(output = {}, args = {}) {
  const signature = entityDetailPageSignature(output, args);
  return Boolean(
    isSameRenderedPageView(signature) ||
    (currentDetailState && !resultsPanel.hidden && currentEntityDetailPageSignature() === signature)
  );
}

function recordDetailPageSignature(record = {}, uiLanguage = activeUiLanguage) {
  return pageViewSignature("record-detail", {
    ui_language: normalizeUiLanguage(uiLanguage),
    record: detailRecordSignature(record),
  });
}

function isSameRenderedPageView(signature) {
  return Boolean(
    signature &&
    currentPageViewSignature === signature &&
    !resultsPanel.hidden &&
    resultsContent.childElementCount
  );
}

function markRenderedPageView(signature) {
  currentPageViewSignature = signature || "";
}

function clearRenderedPageViewSignature() {
  currentPageViewSignature = "";
}

function matchesCurrentSearchRequest(query, uiLanguage = "") {
  return Boolean(
    currentPageViewSignature &&
    !resultsPanel.hidden &&
    currentSearchState &&
    String(currentSearchState.query || "") === String(query || "") &&
    normalizeUiLanguage(currentSearchState.ui_language || activeUiLanguage) === normalizeUiLanguage(uiLanguage || activeUiLanguage)
  );
}

function matchesCurrentDetailRequest(toolName, args = {}) {
  if (!currentPageViewSignature || resultsPanel.hidden || !currentDetailState) {
    return false;
  }
  const currentArgs = detailArgsSignature(currentDetailState.args || {});
  const nextArgs = detailArgsSignature(args || {});
  return (
    currentDetailState.toolName === toolName &&
    stablePageViewStringify(currentArgs) === stablePageViewStringify(nextArgs)
  );
}

function updateHistoryButtons() {
  historyBackButton.disabled = pageHistoryIndex <= 0;
  historyForwardButton.disabled = pageHistoryIndex < 0 || pageHistoryIndex >= pageHistory.length - 1;
}

function pushPageHistory(entry) {
  if (restoringHistory) {
    return;
  }
  pageHistory = pageHistory.slice(0, pageHistoryIndex + 1);
  pageHistory.push(cloneHistoryValue(entry));
  pageHistoryIndex = pageHistory.length - 1;
  updateHistoryButtons();
}

async function renderHistoryEntry(entry) {
  if (!entry) {
    return;
  }
  restoringHistory = true;
  try {
    if (entry.type === "search") {
      await renderText2SqlResult(entry.output, entry.args, { skipHistory: true });
    } else if (entry.type === "recordDetail") {
      await showRecordDetail(entry.record, { skipHistory: true, ui_language: entry.ui_language });
    } else if (entry.type === "entityDetail") {
      renderEntityDetailOutput(entry.output, entry.args, { skipHistory: true });
    }
  } finally {
    restoringHistory = false;
    updateHistoryButtons();
  }
}

async function goHistory(direction) {
  const nextIndex = pageHistoryIndex + direction;
  if (nextIndex < 0 || nextIndex >= pageHistory.length) {
    return;
  }
  // Remember where we are on the page we are leaving, so the reverse move restores it too.
  saveCurrentScrollPosition();
  pageHistoryIndex = nextIndex;
  updateHistoryButtons();
  const entry = pageHistory[pageHistoryIndex];
  // VOICE-AGENT-169: hand the saved frame + running state to the viewers about to be rebuilt.
  // It stays readable for the whole of renderHistoryEntry because a detail page renders TWICE
  // (once from the clicked record, once from the fetched detail): a read-once handoff was
  // consumed by the partial first render and the real one fell back to frame 1.
  pendingSlideshowState = entry.slideshowState && typeof entry.slideshowState === "object"
    ? entry.slideshowState
    : null;
  await renderHistoryEntry(entry);
  pendingSlideshowState = null; // clear if the restored page had no viewer to read it
  restoreScrollPosition(entry);
}

function clearPageHistory() {
  pageHistory = [];
  pageHistoryIndex = -1;
  updateHistoryButtons();
}

// VOICE-AGENT-077: the whole document scrolls (no inner overflow container), so a
// detail/search page keeps its scroll offset in its own history entry. Save it just
// before the current page is torn down (a new render replaces #resultsContent) so the
// Back/Forward buttons can put the user back where the rail they clicked from was.
function saveCurrentScrollPosition() {
  if (restoringHistory || pageHistoryIndex < 0) {
    return;
  }
  const entry = pageHistory[pageHistoryIndex];
  if (entry) {
    entry.scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    // VOICE-AGENT-169: also remember every on-screen viewer's frame and running state.
    entry.slideshowState = captureSlideshowState();
  }
}

// VOICE-AGENT-169: snapshot every on-screen viewer, keyed by kind ("portrait", "poster",
// "backdrop"). Returns undefined when the page has no viewer, so an entry stays clean.
function captureSlideshowState() {
  const state = {};
  activeSlideshowViewers.forEach((viewer, kind) => {
    const viewerState = viewer && typeof viewer.getState === "function" ? viewer.getState() : null;
    if (viewerState) {
      state[kind] = viewerState;
    }
  });
  return Object.keys(state).length ? state : undefined;
}

// VOICE-AGENT-169: read the pending frame + running state for one kind of viewer, clamped to the
// images actually available on the re-rendered page. Read-only on purpose (see goHistory).
// `running: null` means "nothing was saved", which is what lets the caller apply its own
// auto-start default instead of forcing the slideshow off.
function readPendingSlideshowState(kind, count) {
  const pending = pendingSlideshowState ? pendingSlideshowState[kind] : null;
  if (!pending || count <= 0) {
    return { index: 0, running: null };
  }
  const raw = Number(pending.index);
  const index = Number.isFinite(raw) ? Math.min(Math.max(0, Math.floor(raw)), count - 1) : 0;
  return { index, running: pending.running === true };
}

function restoreScrollPosition(entry) {
  const target = entry && typeof entry.scrollY === "number" ? entry.scrollY : 0;
  // Restore after layout settles. Double rAF covers the reflow once the restored
  // cards/images are in the DOM; the offset is clamped by the browser if the page is
  // shorter than expected, which is the best we can do without measuring every image.
  window.requestAnimationFrame(() => {
    window.scrollTo(0, target);
    window.requestAnimationFrame(() => window.scrollTo(0, target));
  });
}

function appendCurrentSearchHistory(output, args) {
  const current = pageHistory[pageHistoryIndex];
  if (!current || current.type !== "search") {
    return;
  }
  const currentOutput = cloneHistoryValue(current.output) || {};
  const nextOutput = cloneHistoryValue(output) || {};
  const currentUpstream = currentOutput.upstream && typeof currentOutput.upstream === "object"
    ? currentOutput.upstream
    : null;
  const nextUpstream = nextOutput.upstream && typeof nextOutput.upstream === "object"
    ? nextOutput.upstream
    : null;
  const currentRows = currentUpstream && Array.isArray(currentUpstream.result)
    ? currentUpstream.result
    : Array.isArray(currentOutput.rows)
      ? currentOutput.rows
      : [];
  const nextRows = nextUpstream && Array.isArray(nextUpstream.result)
    ? nextUpstream.result
    : Array.isArray(nextOutput.rows)
      ? nextOutput.rows
      : [];

  if (currentUpstream) {
    currentUpstream.result = [...currentRows, ...nextRows];
  } else {
    currentOutput.rows = [...currentRows, ...nextRows];
  }

  currentOutput.page = nextOutput.page || args.page || currentOutput.page;
  currentOutput.has_more = Boolean(nextOutput.has_more);
  currentOutput.question_hashed = currentOutput.has_more
    ? nextOutput.question_hashed || args.question_hashed || currentOutput.question_hashed || null
    : null;
  pageHistory[pageHistoryIndex] = {
    type: "search",
    output: currentOutput,
    args: {
      ...current.args,
      page: currentOutput.page,
      question_hashed: currentOutput.question_hashed,
    },
  };
}

function reusableText2SqlQuestionHash(output, upstream, args, rows, rowsPerPage) {
  const questionHashed = output.question_hashed || upstream.question_hashed || args.question_hashed || null;
  const hasSql = Boolean(output.sql_query || upstream.sql_query);
  const inferredHasMore = rowsPerPage && rows.length === rowsPerPage;
  const hasMore = Boolean(
    questionHashed &&
    hasSql &&
    (output.has_more ?? upstream.has_more ?? inferredHasMore)
  );
  return {
    question_hashed: hasMore ? questionHashed : null,
    has_more: hasMore,
  };
}

function resetDetailState() {
  currentDetailState = null;
  loadingDetailCollections = new Set();
  // VOICE-AGENT-169: the on-screen viewers are about to be torn down; a page without any
  // leaves this empty so save-time reads no stale frame.
  activeSlideshowViewers = new Map();
}

function baseDetailArgs(args = {}) {
  const { collection: _collection, page: _page, rows_per_page: _rowsPerPage, ...base } = args || {};
  return base;
}

function setCurrentDetailState(output, args, container, detail) {
  const entity = output?.entity || DETAIL_TOOL_ENTITIES[args?.toolName] || "";
  const toolName = args?.toolName || DETAIL_ENTITY_TO_TOOL[entity] || "";
  const uiLanguage = normalizeUiLanguage(output?.ui_language || args?.ui_language || activeUiLanguage);
  const cleanArgs = {
    ...baseDetailArgs(args),
    ui_language: uiLanguage,
  };

  currentDetailState = {
    toolName,
    entity,
    output: {
      ...(output || {}),
      ui_language: uiLanguage,
      detail,
    },
    args: cleanArgs,
    container,
    detail,
    ui_language: uiLanguage,
    collectionErrors: {},
  };
}

function updateCurrentDetailHistory() {
  if (!currentDetailState || restoringHistory || pageHistoryIndex < 0) {
    return;
  }

  const current = pageHistory[pageHistoryIndex];
  if (!current || (current.type !== "entityDetail" && current.type !== "recordDetail")) {
    return;
  }

  pageHistory[pageHistoryIndex] = {
    type: "entityDetail",
    output: cloneHistoryValue(currentDetailState.output),
    args: cloneHistoryValue(currentDetailState.args),
  };
}

function detailCollectionLoadedCount(collectionName) {
  const rows = currentDetailState?.detail?.[collectionName];
  return Array.isArray(rows) ? rows.length : 0;
}

function detailCollectionPagination(collectionName) {
  const pagination = currentDetailState?.detail?.pagination;
  const meta = pagination && typeof pagination === "object" ? pagination[collectionName] : null;
  if (!meta || typeof meta !== "object") {
    return null;
  }

  const total = Math.max(0, Number(meta.total || 0));
  const page = Math.max(1, Number(meta.page || 1));
  const rowsPerPage = Math.max(0, Number(meta.rows_per_page || 0));
  const returned = Math.max(0, Number(meta.returned || 0));
  const loaded = Math.min(total || detailCollectionLoadedCount(collectionName), detailCollectionLoadedCount(collectionName) || returned);
  return { total, page, rowsPerPage, returned, loaded };
}

async function loadDetailCollectionPage(collectionName) {
  const state = currentDetailState;
  const meta = detailCollectionPagination(collectionName);
  if (!state?.toolName || !collectionName || !meta || meta.total <= meta.loaded || loadingDetailCollections.has(collectionName)) {
    return;
  }

  loadingDetailCollections.add(collectionName);
  delete state.collectionErrors[collectionName];
  updateDetailRailHeader(collectionName);

  try {
    const output = await callEntityDetail(state.toolName, {
      ...state.args,
      collection: collectionName,
      page: meta.page + 1,
      rows_per_page: meta.rowsPerPage || undefined,
    });
    if (currentDetailState !== state) {
      return;
    }

    const pageDetail = output.detail && typeof output.detail === "object" ? output.detail : {};
    const pageRows = Array.isArray(pageDetail[collectionName]) ? pageDetail[collectionName] : [];
    const existingRows = Array.isArray(state.detail[collectionName]) ? state.detail[collectionName] : [];
    state.detail[collectionName] = [...existingRows, ...pageRows];
    const pagePagination = pageDetail.pagination && typeof pageDetail.pagination === "object"
      ? pageDetail.pagination[collectionName]
      : null;
    state.detail.pagination = {
      ...(state.detail.pagination && typeof state.detail.pagination === "object" ? state.detail.pagination : {}),
      [collectionName]: pagePagination || {
        total: meta.total,
        page: meta.page + 1,
        rows_per_page: meta.rowsPerPage,
        returned: pageRows.length,
      },
    };
    state.output.detail = state.detail;
    appendDetailRailItems(collectionName, pageRows);
    updateCurrentDetailHistory();
  } catch (error) {
    if (currentDetailState === state) {
      state.collectionErrors[collectionName] = error.message;
      log("detail collection load error", { collection: collectionName, error: error.message });
    }
  } finally {
    if (currentDetailState === state) {
      loadingDetailCollections.delete(collectionName);
      updateDetailRailHeader(collectionName);
    }
  }
}

function hasQuestionText() {
  return Boolean(questionInput.value.trim());
}

// VOICE-AGENT-181: what the submit affordance asks is "is there anything to send", and an
// attached photo answers it on its own, since /text-chat takes a turn with an image_ref and no
// message at all. Deliberately NOT folded into hasQuestionText(): that one answers a different
// question, "is there typed text to replace", which the mic label (updateMicrophoneToggle) and
// toggleMicrophone() both ask, and whose answer does not change because a picture is attached.
function hasQuestionToSend() {
  return hasQuestionText() || Boolean(activeLookImageRef());
}

function realtimeUnavailableReason() {
  const PeerConnection = getPeerConnectionConstructor();
  if (!window.isSecureContext) {
    return "Voice requires HTTPS";
  }
  if (!PeerConnection) {
    return "Voice not supported here";
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return "Microphone not supported here";
  }
  return "";
}

function chooseDictationMimeType() {
  if (typeof MediaRecorder !== "function") {
    return "";
  }
  if (typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function dictationUnavailableReason() {
  if (!window.isSecureContext) {
    return "Dictation requires HTTPS";
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return "Microphone not supported here";
  }
  if (typeof MediaRecorder !== "function") {
    return "Recording not supported here";
  }
  return "";
}

function updateSessionButtons() {
  stopButton.hidden = !sessionRunning;
  stopButton.disabled = !sessionRunning || manuallyStopped;
  updateMicrophoneToggle();
}

function setSessionRunning(running) {
  sessionRunning = running;
  updateSessionButtons();
}

function updateMicrophoneToggle() {
  const microphoneOpen = sessionRunning && userMicrophoneOpen;
  const unavailableReason = sessionRunning ? "" : realtimeUnavailableReason();
  const disabled = sessionRunning ? !liveAudioSender || manuallyStopped : Boolean(unavailableReason);
  const label = pageFr(unavailableReason || (sessionRunning
    ? microphoneOpen ? "Turn microphone off" : "Turn microphone on"
    : "Start voice conversation"));
  microphoneToggleButton.classList.toggle("isClosed", !microphoneOpen);
  microphoneToggleButton.disabled = disabled;
  microphoneToggleButton.setAttribute("aria-pressed", String(microphoneOpen));
  microphoneToggleButton.setAttribute("aria-label", label);
  microphoneToggleButton.title = label;
}

function getPeerConnectionConstructor() {
  return window.RTCPeerConnection || window.webkitRTCPeerConnection;
}

function realtimeSupportSnapshot(reason) {
  return {
    ...browserContext(reason),
    href: window.location.href,
    protocol: window.location.protocol,
    host: window.location.host,
    isSecureContext: window.isSecureContext,
    hasRTCPeerConnection: typeof window.RTCPeerConnection === "function",
    hasWebkitRTCPeerConnection: typeof window.webkitRTCPeerConnection === "function",
    hasMediaDevices: Boolean(navigator.mediaDevices),
    hasGetUserMedia: Boolean(navigator.mediaDevices?.getUserMedia),
    hasWakeLock: Boolean(navigator.wakeLock?.request),
  };
}

function explainWebRtcUnavailable() {
  const snapshot = realtimeSupportSnapshot("webrtc unavailable");
  if (/Apple Watch|Watch/i.test(navigator.userAgent) || /Watch/i.test(navigator.platform)) {
    return "Voice is not supported on Apple Watch. Use typed questions on the watch, or use voice on iPhone Safari.";
  }
  if (!snapshot.isSecureContext) {
    return "WebRTC is unavailable because this page is not running in a secure browser context. On iPhone, open the HTTPS deployment URL directly in Safari, for example https://www.vaugouin.com/voice-agent/.";
  }
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
    return "WebRTC is unavailable in this iOS Safari context. Open the HTTPS deployment URL directly in Safari, make sure WebRTC is enabled in Safari settings, and keep the tab in the foreground.";
  }
  return "WebRTC is not available in this browser. Use a browser that exposes RTCPeerConnection over HTTPS.";
}

function setStatus(text, state = "idle") {
  statusText.textContent = pageFr(text);
  statusDot.classList.toggle("live", state === "live");
  statusDot.classList.toggle("error", state === "error");
}

function log(label, value = "") {
  const entry = document.createElement("div");
  entry.className = "logEntry";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  entry.textContent = value ? `${label}: ${text}` : label;
  logEl.prepend(entry);
}

function summarizeLiveEvent(event) {
  return {
    type: event.type,
    event_id: event.event_id || null,
    delegation_id: event.delegation_id || event.delegation?.id || null,
    nested_type: event.event?.type || null,
    response_id: event.event?.response?.id || null,
    item_type: event.event?.item?.type || null,
    tool: event.event?.item?.name || null,
    call_id: event.event?.item?.call_id || null,
    error: event.error?.message || null,
  };
}

function clientLog(event, data = {}, level = "info") {
  fetch(appUrl("client-log"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ level, event, data }),
    keepalive: true,
  }).catch(() => {});
}

function browserContext(reason) {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  return {
    reason,
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    online: navigator.onLine,
    visibilityState: document.visibilityState,
    hidden: document.hidden,
    connection: connection
      ? {
          effectiveType: connection.effectiveType || null,
          type: connection.type || null,
          downlink: connection.downlink || null,
          rtt: connection.rtt || null,
          saveData: connection.saveData || false,
        }
      : null,
  };
}

function setupPageDiagnostics() {
  document.addEventListener("visibilitychange", () => {
    clientLog("page_visibility", browserContext("visibilitychange"));
    if (document.visibilityState === "visible" && !manuallyStopped && pc) {
      requestWakeLock("visibility restored");
      // Immediate keepalive on becoming visible — main-thread timers may
      // have been throttled while hidden, so pump bytes now to refresh
      // the data-channel/UDP path before consent freshness fails.
      sendKeepAlivePing();
    }
    // VOICE-AGENT-180: on a phone this is the event that says the system camera has handed the
    // screen back, and it is the moment the session can be checked over and repaired. Kept
    // separate from the wake-lock branch above because it must run even with no `pc` left.
    if (document.visibilityState === "visible") {
      endLookCaptureHold("page_visible");
    }
  });
  window.addEventListener("pagehide", () => {
    clientLog("page_lifecycle", browserContext("pagehide"), "error");
  });
  window.addEventListener("pageshow", (event) => {
    clientLog("page_lifecycle", { ...browserContext("pageshow"), persisted: event.persisted });
  });
  window.addEventListener("blur", () => {
    clientLog("window_focus", browserContext("blur"));
  });
  window.addEventListener("focus", () => {
    clientLog("window_focus", browserContext("focus"));
    // Same idea as visibilitychange: on regaining focus, wake the
    // connection immediately rather than waiting for the next worker tick.
    if (!manuallyStopped && pc) {
      sendKeepAlivePing();
    }
    // VOICE-AGENT-180: a desktop file dialog fires no visibilitychange, because the page never
    // stops being visible. This is the only announcement of the return there.
    endLookCaptureHold("window_focus");
  });
  window.addEventListener("online", () => {
    clientLog("network_status", browserContext("online"));
  });
  window.addEventListener("offline", () => {
    clientLog("network_status", browserContext("offline"), "error");
  });
}

async function requestWakeLock(reason) {
  if (!navigator.wakeLock?.request || document.visibilityState !== "visible") {
    clientLog("wake_lock_unavailable", {
      reason,
      hasWakeLock: Boolean(navigator.wakeLock?.request),
      visibilityState: document.visibilityState,
    });
    return;
  }

  try {
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener("release", () => {
      clientLog("wake_lock_released", { reason });
      wakeLock = null;
    });
    clientLog("wake_lock_acquired", { reason });
  } catch (error) {
    clientLog("wake_lock_error", { reason, name: error.name, message: error.message }, "error");
  }
}

async function releaseWakeLock(reason) {
  if (!wakeLock) {
    return;
  }
  try {
    await wakeLock.release();
    clientLog("wake_lock_release_requested", { reason });
  } catch (error) {
    clientLog("wake_lock_release_error", { reason, name: error.name, message: error.message }, "error");
  } finally {
    wakeLock = null;
  }
}

function setupRemoteAudioDiagnostics() {
  const events = ["play", "playing", "pause", "ended", "waiting", "stalled", "suspend", "error", "emptied"];
  for (const eventName of events) {
    remoteAudio.addEventListener(eventName, () => {
      clientLog(eventName === "error" ? "remote_audio_error" : "remote_audio_element", {
        event: eventName,
        paused: remoteAudio.paused,
        readyState: remoteAudio.readyState,
        networkState: remoteAudio.networkState,
        currentTime: remoteAudio.currentTime,
        muted: remoteAudio.muted,
        error: remoteAudio.error
          ? {
              code: remoteAudio.error.code,
              message: remoteAudio.error.message,
            }
          : null,
      }, eventName === "error" || eventName === "stalled" ? "error" : "info");
    });
  }
}

function attachTrackDiagnostics(track, label) {
  if (!track) {
    return;
  }

  const trackState = (eventName) => ({
    event: eventName,
    label,
    id: track.id,
    kind: track.kind,
    enabled: track.enabled,
    muted: track.muted,
    readyState: track.readyState,
    settings: typeof track.getSettings === "function" ? track.getSettings() : null,
  });

  clientLog("media_track_state", trackState("attached"));
  for (const eventName of ["ended", "mute", "unmute"]) {
    track.addEventListener(eventName, () => {
      clientLog("media_track_state", trackState(eventName), eventName === "ended" ? "error" : "info");
    });
  }
}

async function logPeerStats(reason, peer) {
  if (!peer || typeof peer.getStats !== "function") {
    return;
  }

  try {
    const report = await peer.getStats();
    const byId = new Map();
    report.forEach((stat) => byId.set(stat.id, stat));

    const summary = {
      reason,
      connectionState: peer.connectionState,
      iceConnectionState: peer.iceConnectionState,
      iceGatheringState: peer.iceGatheringState,
      signalingState: peer.signalingState,
      selectedCandidatePair: null,
      localCandidate: null,
      remoteCandidate: null,
      inboundAudio: [],
      outboundAudio: [],
    };

    report.forEach((stat) => {
      if (stat.type === "candidate-pair" && (stat.selected || (!summary.selectedCandidatePair && stat.state === "succeeded"))) {
        summary.selectedCandidatePair = {
          id: stat.id,
          state: stat.state,
          nominated: stat.nominated,
          currentRoundTripTime: stat.currentRoundTripTime,
          availableOutgoingBitrate: stat.availableOutgoingBitrate,
          bytesSent: stat.bytesSent,
          bytesReceived: stat.bytesReceived,
        };
        const local = byId.get(stat.localCandidateId);
        const remote = byId.get(stat.remoteCandidateId);
        if (local) {
          summary.localCandidate = {
            candidateType: local.candidateType,
            protocol: local.protocol,
            address: local.address || local.ip || null,
            port: local.port,
          };
        }
        if (remote) {
          summary.remoteCandidate = {
            candidateType: remote.candidateType,
            protocol: remote.protocol,
            address: remote.address || remote.ip || null,
            port: remote.port,
          };
        }
      }

      if (stat.type === "inbound-rtp" && stat.kind === "audio") {
        summary.inboundAudio.push({
          packetsReceived: stat.packetsReceived,
          packetsLost: stat.packetsLost,
          jitter: stat.jitter,
          bytesReceived: stat.bytesReceived,
          concealedSamples: stat.concealedSamples,
        });
      }

      if (stat.type === "outbound-rtp" && stat.kind === "audio") {
        summary.outboundAudio.push({
          packetsSent: stat.packetsSent,
          bytesSent: stat.bytesSent,
          retransmittedPacketsSent: stat.retransmittedPacketsSent,
          totalPacketSendDelay: stat.totalPacketSendDelay,
        });
      }
    });

    clientLog("peer_connection_stats", summary, reason.includes("failed") || reason.includes("disconnected") ? "error" : "info");
  } catch (error) {
    clientLog("peer_connection_stats_error", { reason, name: error.name, message: error.message }, "error");
  }
}

// VOICE-AGENT-186: the waiting screen shows what was asked, the photo in large when the turn is a
// picture turn and the question in large type, instead of one small line lost in a black panel.
// It lives INSIDE #resultsContent on purpose. Every render clears that container, success or
// failure, so what the app put up here disappears with the answer without any state to track;
// and the full-size view the user opens from the thumbnail (openLookAttachmentViewer) lives on
// document.body, which no render touches, so what the user opened stays. Do not turn this into
// an auto-opened modal: that would need a close hook on every render and error path, and would
// take the focus away from the text box.
function setLoadingResults(query, uiLanguage = "", { imageUrl = "", question = "" } = {}) {
  // The showcase sits above #resultsPanel, so a waiting screen painted while it is up would land
  // under it. The voice path closes it in start(); the typed path only reaches it here.
  dismissLaunchShowcase();
  setConversationActive(true);
  activeUiLanguage = uiLanguage
    ? normalizeUiLanguage(uiLanguage)
    : detectUiLanguageFromText(query || lastUserTranscript);
  // A photo is always a new question, even with the same (often empty) words as the search on
  // screen: without the imageUrl test, a second wordless photo would keep the first one's answer.
  if (!imageUrl && matchesCurrentSearchRequest(query, activeUiLanguage)) {
    resultsPanel.hidden = false;
    resultsLoader.hidden = true;
    loadMoreButton.hidden = true;
    resultsEnd.hidden = true;
    loadingMore = false;
    autoPagesLoaded = 0;
    return;
  }
  // A second search started before the first has answered finds the waiting screen, not a page:
  // the page to give back is still the one the first search replaced.
  if (!pendingTurnOnScreen()) {
    pageBehindPendingTurn = resultsPanel.hidden ? null : captureResultsPage();
  }
  resultsPanel.hidden = false;
  clearActiveSpokenCard();
  assistantSpokenHighlightBuffer = "";
  clearRenderedPageViewSignature();
  clearResultsContent();
  resultsLoader.hidden = true;
  loadMoreButton.hidden = true;
  resultsEnd.hidden = true;
  currentSearchState = null;
  resetDetailState();
  loadingMore = false;
  autoPagesLoaded = 0;

  resultsContent.append(buildPendingTurnBlock({ imageUrl, question: question || query }));
}

function buildPendingTurnBlock({ imageUrl = "", question = "" } = {}) {
  const block = document.createElement("div");
  block.className = "pendingTurn";
  block.setAttribute("role", "status");
  if (imageUrl) {
    const image = document.createElement("img");
    image.className = "pendingTurnImage";
    image.src = imageUrl;
    image.alt = "The photo being searched";
    image.decoding = "async";
    block.append(image);
  }
  const words = String(question || "").trim();
  if (words) {
    const text = document.createElement("p");
    text.className = "pendingTurnQuestion";
    text.textContent = words;
    block.append(text);
  }
  const status = document.createElement("p");
  status.className = "pendingTurnStatus";
  status.textContent = imageUrl ? "Reading the photo…" : "Searching…";
  block.append(status);
  return block;
}

// True while the waiting screen is still the only thing on screen, i.e. no render replaced it.
function pendingTurnOnScreen() {
  return resultsContent.childElementCount === 1
    && resultsContent.firstElementChild?.classList.contains("pendingTurn");
}

// The page the waiting screen replaced. A voice search that fails is not drawn, so that the page on
// screen stays (searchFailedWithNothingToShow), but the waiting screen has already wiped that page:
// without this copy "Searching…" stayed up for good (measured on the demo on 2026-12-25: a
// follow-up refused by the API in 8 s, the screen still waiting nine minutes later). The nodes
// themselves are kept, not a description to redraw, so the cards, the chosen form, the open
// sections and the pages already loaded come back as they were.
let pageBehindPendingTurn = null;

function captureResultsPage() {
  return {
    nodes: [...resultsContent.childNodes],
    signature: currentPageViewSignature,
    searchState: currentSearchState,
    detailState: currentDetailState,
    slideshowViewers: activeSlideshowViewers,
    slideshowState: captureSlideshowState(),
    loadMoreHidden: loadMoreButton.hidden,
    endHidden: resultsEnd.hidden,
    autoPagesLoaded,
    scrollY: window.scrollY || document.documentElement.scrollTop || 0,
  };
}

// Was there a page to go back to, before the search that is about to start?
function resultsPageOnScreen() {
  return !resultsPanel.hidden && (!pendingTurnOnScreen() || Boolean(pageBehindPendingTurn));
}

// Gives back the page the waiting screen replaced. Does nothing once a render has replaced the
// waiting screen: that render is newer.
function restorePageBehindPendingTurn() {
  const page = pageBehindPendingTurn;
  if (!page || !pendingTurnOnScreen()) {
    return false;
  }
  pageBehindPendingTurn = null;
  clearResultsContent();
  resultsContent.append(...page.nodes);
  currentPageViewSignature = page.signature;
  currentSearchState = page.searchState;
  currentDetailState = page.detailState;
  activeSlideshowViewers = page.slideshowViewers;
  loadMoreButton.hidden = page.loadMoreHidden;
  resultsEnd.hidden = page.endHidden;
  autoPagesLoaded = page.autoPagesLoaded;
  // A slideshow stops by itself when its viewer leaves the document.
  Object.entries(page.slideshowState || {}).forEach(([kind, state]) => {
    if (state.running) activeSlideshowViewers.get(kind)?.resume?.();
  });
  restoreScrollPosition(page);
  return true;
}

// The typed path's exit (VOICE-AGENT-186). /text-chat may answer from its context with no tool at
// all, in which case nothing renders and the waiting screen would stay up forever. It is removed
// and the panel hidden: whatever it showed before the question was already wiped by the waiting
// screen, so an empty panel would only be a blank one.
function dismissPendingTurn() {
  if (!pendingTurnOnScreen()) {
    return;
  }
  clearResultsContent();
  resultsPanel.hidden = true;
}

function yearFromDate(value) {
  return String(value || "").slice(0, 4);
}

// VOICE-AGENT-067: air-year range for a serie card — "2000-2003", "2020-" (ongoing, no end),
// "2026-2026" (single year). Begin from DAT_FIRST_AIR, or DAT_RELEASE when the item is a
// collection serie member (first-air is aliased to DAT_RELEASE there). "" for non-series.
function serieAirYears(item) {
  const first = item.DAT_FIRST_AIR || (item.ENTITY_TYPE === "serie" ? item.DAT_RELEASE : "");
  const begin = yearFromDate(first);
  if (!begin) return "";
  const end = yearFromDate(item.DAT_LAST_AIR);
  return end ? `${begin}-${end}` : `${begin}-`;
}

function formatRating(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number.toFixed(1) : "";
}

function firstValue(...values) {
  return values.find((value) => value !== null && value !== undefined && String(value).trim() !== "") || "";
}

function formatRuntime(value) {
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return "";
  }
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours ? `${hours}h ${remaining}m` : `${remaining}m`;
}

function formatDate(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "";
  }
  if (/^\d{4}$/.test(text)) {
    return text;
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return text;
  }
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function countryFlagEmoji(countryCode) {
  const code = String(countryCode || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) {
    return "";
  }
  return Array.from(code)
    .map((char) => String.fromCodePoint(0x1f1e6 + char.charCodeAt(0) - 65))
    .join("");
}

function formatCountryCode(countryCode) {
  const code = String(countryCode || "").trim().toUpperCase();
  if (!code) {
    return "";
  }
  const flag = countryFlagEmoji(code);
  return flag ? `${flag} ${code}` : code;
}

// Compact money label: 15000000 -> "$15M", 47010480 -> "$47M", 1500000 -> "$1.5M".
// Empty string for missing / non-positive amounts (so the tile is dropped).
function formatMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    return "";
  }
  if (amount >= 1e9) {
    return `$${(amount / 1e9).toFixed(amount >= 1e10 ? 0 : 1)}B`;
  }
  if (amount >= 1e6) {
    return `$${(amount / 1e6).toFixed(amount >= 1e7 ? 0 : 1)}M`;
  }
  if (amount >= 1e3) {
    return `$${Math.round(amount / 1e3)}K`;
  }
  return `$${Math.round(amount)}`;
}

// ISO language/region codes -> readable names via Intl.DisplayNames, cached, with the
// raw code as a graceful fallback. "en" -> "English", "GB" -> "🇬🇧 United Kingdom".
let _languageDisplayNames = null;
let _regionDisplayNames = null;
function formatLanguageCode(languageCode) {
  const code = String(languageCode || "").trim().toLowerCase();
  if (!code) {
    return "";
  }
  try {
    if (!_languageDisplayNames) {
      _languageDisplayNames = new Intl.DisplayNames(["en"], { type: "language" });
    }
    return _languageDisplayNames.of(code) || code.toUpperCase();
  } catch (error) {
    return code.toUpperCase();
  }
}
function countryName(countryCode) {
  const code = String(countryCode || "").trim().toUpperCase();
  if (!code) {
    return "";
  }
  try {
    if (!_regionDisplayNames) {
      _regionDisplayNames = new Intl.DisplayNames(["en"], { type: "region" });
    }
    return _regionDisplayNames.of(code) || code;
  } catch (error) {
    return code;
  }
}

// A country shown as its flag emoji (a Unicode regional-indicator pair) instead of the
// raw 2-letter code. Falls back to the code when it isn't a valid region. The full name
// is kept as a tooltip by the callers (chip title / metric). VOICE-AGENT-090.
function countryFlag(countryCode) {
  const code = String(countryCode || "").trim().toUpperCase();
  if (!code) {
    return "";
  }
  return countryFlagEmoji(code) || code;
}

// Integer count with thousands separators (1234 -> "1,234"); "" when non-positive.
function formatCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    return "";
  }
  return new Intl.NumberFormat("en-US").format(Math.round(number));
}

// VOICE-AGENT-139. Compact vote count for tight labels: 43360 -> "43k", 1450 -> "1.4k",
// 850 -> "850". Empty for missing / non-positive, so the caller drops the whole mention.
function formatVotesCompact(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    return "";
  }
  if (number < 1000) {
    return String(Math.round(number));
  }
  const thousands = number / 1000;
  return thousands < 10 ? `${thousands.toFixed(1)}k` : `${Math.round(thousands)}k`;
}

// VOICE-AGENT-139. IMDb rating of an episode, with its vote count when known: "7.9 (14k)".
// Returns "" when there is no rating, which is the correct answer for an episode that has
// not aired yet: the caller then shows nothing at all, never a "0" or a dash.
// Deliberately reads IMDB_RATING only, never falling back to IMDB_RATING_WEIGHTED: the
// bayesian pull toward the global mean would turn a 9.3 backed by 43000 voters into a 7.x
// and flatten exactly the signal worth showing. Deliberately ignores the TMDb VOTE_AVERAGE
// too: the two sources are not comparable (dozens of TMDb voters against tens of thousands
// on IMDb) and must never be blended into one figure.
function formatImdbRating(record) {
  const rating = formatRating(record && record.IMDB_RATING);
  if (!rating) {
    return "";
  }
  const votes = formatVotesCompact(record && record.IMDB_VOTES);
  if (votes) {
    return `${rating} (${votes})`;
  }
  // A season carries no vote count of its own: its rating is the mean of its episodes, so
  // the honest denominator is how many episodes back it, not a sum of votes that would
  // count the same viewers once per episode. The parenthetical also quietly says the figure
  // is derived, which matters because IMDb never rates seasons.
  const ratedEpisodes = Number(record && record.IMDB_RATED_EPISODES);
  if (Number.isFinite(ratedEpisodes) && ratedEpisodes > 0) {
    return `${rating} (${ratedEpisodes} ep.)`;
  }
  return rating;
}

// TMDb EPISODE_TYPE prettified ("mid_season" -> "Mid Season"), but blank for the
// unremarkable "standard" so the tile only appears for notable episodes (premiere,
// finale, mid-season). VOICE-AGENT-091.
function prettyEpisodeType(type) {
  const value = String(type || "").trim().toLowerCase();
  if (!value || value === "standard") {
    return "";
  }
  return prettyLabel(value);
}

// TMDb GENDER code -> label; "" (tile dropped) for 0/unknown/missing. VOICE-AGENT-092.
function formatGender(gender) {
  const code = Number(gender);
  if (code === 1) return "Female";
  if (code === 2) return "Male";
  if (code === 3) return "Non-binary";
  return "";
}

// A delimited string (newline / pipe / comma) or an array -> trimmed non-empty items,
// capped. Feeds chip strips from fields like ALSO_KNOWN_AS / ALIASES.
function splitList(value, cap = 12) {
  let items;
  if (Array.isArray(value)) {
    items = value;
  } else {
    const text = String(value ?? "").trim();
    if (!text) {
      return [];
    }
    const delimiter = text.includes("\n") ? "\n" : text.includes("|") ? "|" : ",";
    items = text.split(delimiter);
  }
  return items.map((item) => String(item ?? "").trim()).filter(Boolean).slice(0, cap);
}

function prettyLabel(key) {
  const label = String(key || "Value")
    .replace(/[()*]/g, " ")
    .replace(/[_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  return label.replace(/\b\w/g, (char) => char.toUpperCase()) || "Value";
}

function formatScalarValue(key, value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return "";
  }

  const keyUpper = String(key).toUpperCase();
  const number = Number(value);
  if (Number.isFinite(number) && String(value).trim() !== "") {
    if (
      keyUpper === "BUDGET" ||
      keyUpper === "REVENUE" ||
      keyUpper.includes("AMOUNT") ||
      keyUpper.startsWith("TOTAL_") ||
      keyUpper.endsWith("_SUM")
    ) {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }).format(number);
    }
    if (
      keyUpper.includes("AVERAGE") ||
      keyUpper.includes("AVG") ||
      keyUpper.includes("MEAN") ||
      keyUpper === "VOTE_AVERAGE" ||
      keyUpper === "IMDB_RATING"
    ) {
      return number.toFixed(1);
    }
    if (Number.isInteger(number)) {
      return new Intl.NumberFormat("en-US").format(number);
    }
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(number);
  }

  return String(value);
}

function tmdbImage(path, size = "w342") {
  const value = String(path || "").trim();
  if (!value) {
    return "";
  }
  if (value.startsWith("//")) {
    return `https:${value}`;
  }
  if (value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }
  return `https://image.tmdb.org/t/p/${size}${value}`;
}

async function syntheticImageUrl(itemClass, id) {
  // Padded 2:3 card master produced by the synthetic-images repo (decision #7) and served
  // by tmdb-front's Apache. The URL is deterministic: the IMAGE_KEY is
  // sha256("<class>:<id>|logo-pad|<style version>") truncated to 32 hex chars.
  if (!id || !window.crypto || !crypto.subtle) {
    return "";
  }
  try {
    const key = `${itemClass}:${id}|logo-pad|${SYNTHETIC_STYLE_VERSION}`;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    const hex = Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 32);
    return `${SYNTHETIC_IMAGES_BASE_URL}/${encodeURIComponent(itemClass)}/${hex}.webp`;
  } catch (error) {
    return "";
  }
}

function applySyntheticLogo(media, img, title, synthetic) {
  // Upgrade a company/network visual to its padded master once the probe confirms the file
  // exists; on 404 (master not generated yet) the raw TMDb logo simply stays in place.
  if (!media || !synthetic || !synthetic.itemClass || !synthetic.id) {
    return;
  }
  syntheticImageUrl(synthetic.itemClass, synthetic.id).then((url) => {
    if (!url) {
      return;
    }
    const probe = new Image();
    probe.onload = () => {
      if (img) {
        img.removeAttribute("srcset");
        img.src = url;
        return;
      }
      const upgraded = document.createElement("img");
      upgraded.src = url;
      setImageText(upgraded, title);
      const fallback = media.querySelector(".posterFallback");
      if (fallback) {
        fallback.replaceWith(upgraded);
      } else {
        media.prepend(upgraded);
      }
    };
    probe.src = url;
  });
}

function wikipediaImage(path) {
  const value = String(path || "").trim();
  if (!value) {
    return "";
  }
  if (value.startsWith("//")) {
    return `https:${value}`;
  }
  if (value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }
  if (value.startsWith("/wikipedia/") || value.startsWith("/commons/")) {
    return `https://upload.wikimedia.org${value}`;
  }
  if (value.startsWith("/")) {
    return `https://en.wikipedia.org${value}`;
  }
  if (value.startsWith("wikipedia/") || value.startsWith("commons/")) {
    return `https://upload.wikimedia.org/${value}`;
  }
  const fileName = value.replace(/^File:/i, "");
  return `https://en.wikipedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName)}`;
}

function imageUrl(path, size = "w342") {
  const value = String(path || "").trim();
  if (!value) {
    return "";
  }
  if (
    value.startsWith("//") ||
    value.includes("wikimedia.org") ||
    value.includes("wikipedia.org") ||
    value.startsWith("/wiki/") ||
    value.startsWith("/w/") ||
    value.startsWith("/wikipedia/") ||
    value.startsWith("wikipedia/") ||
    value.startsWith("/commons/") ||
    value.startsWith("commons/") ||
    value.startsWith("File:")
  ) {
    return wikipediaImage(value);
  }
  return tmdbImage(value, size);
}

// VOICE-AGENT-234 (2026-10-18): a Wikipedia lead image has any shape (a landscape skyline, a
// square globe) and object-fit: cover cropped it to fill the 2:3 frame; Los Angeles lost half
// the Hollywood sign. Once loaded, an image from wikimedia.org / wikipedia.org more than 5%
// away from 2:3 puts .t2s-media-fit on its frame: shown whole, on the frame's dark background,
// like the padded logos. A true 2:3 image keeps the full-bleed cover; TMDb images, the
// synthetic masters and the fallbacks are never touched. Same rule as tmdb-front
// (TMDB-FRONT-105), same class name.
const WIKI_IMAGE_URL_RE = /^https?:\/\/[^/]*(wikimedia|wikipedia)\.org\//i;

function fitWikipediaImage(frame, img) {
  if (!frame || !img) {
    return;
  }
  const check = () => {
    const isWiki = WIKI_IMAGE_URL_RE.test(img.currentSrc || img.src || "");
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    frame.classList.toggle("t2s-media-fit", Boolean(isWiki && w && h && Math.abs(w / h - 2 / 3) > (2 / 3) * 0.05));
  };
  img.addEventListener("load", check);
  if (img.complete && img.naturalWidth) {
    check();
  }
}

function appendText(parent, className, text) {
  if (!text) {
    return;
  }
  const el = document.createElement("div");
  el.className = className;
  el.textContent = text;
  parent.append(el);
}

function setImageText(img, text) {
  const label = String(text || "").trim();
  img.alt = label;
  if (label) {
    img.title = label;
  } else {
    img.removeAttribute("title");
  }
}

function appendMetric(parent, label, value, { record = null } = {}) {
  const formatted = value === null || value === undefined ? "" : String(value).trim();
  if (!formatted) {
    return;
  }
  const item = document.createElement("div");
  item.className = "detailMetric";
  appendText(item, "detailMetricLabel", label);
  const request = record ? detailRequestFromRecord(record) : null;
  if (request) {
    const button = document.createElement("button");
    button.className = "detailMetricValue detailMetricLink";
    button.type = "button";
    button.textContent = formatted;
    button.setAttribute("aria-label", `Open ${formatted}`);
    button.addEventListener("click", () => {
      showRecordDetail(record).catch((error) => {
        log("detail metric click error", error.message);
      });
    });
    item.append(button);
  } else {
    appendText(item, "detailMetricValue", formatted);
  }
  parent.append(item);
}

// VOICE-AGENT-089: a labelled strip of text chips for short label lists that have no
// image (genres, spoken languages, production countries) — these can't go in a poster
// rail (image-less cards are hidden), so they get a compact pill row instead. No-op
// when the list is empty.
function appendChipStrip(parent, label, chips) {
  // Each chip is a plain string, or { text, title } when a hover tooltip is wanted
  // (e.g. a country flag chip with the full country name as its title). With { text, record },
  // where the record names an entity that has a page, the chip is a button that opens it.
  const items = (Array.isArray(chips) ? chips : [])
    .map((chip) => (chip && typeof chip === "object")
      ? { text: String(chip.text ?? "").trim(), title: String(chip.title ?? "").trim(), record: chip.record }
      : { text: String(chip ?? "").trim(), title: "" })
    .filter((item) => item.text);
  if (!items.length) {
    return;
  }
  const strip = document.createElement("div");
  strip.className = "detailChipStrip";
  appendText(strip, "detailChipStripLabel", label);
  const list = document.createElement("div");
  list.className = "detailChips";
  for (const item of items) {
    const opens = Boolean(item.record && detailRequestFromRecord(item.record));
    const chip = document.createElement(opens ? "button" : "span");
    chip.className = opens ? "detailChip detailChipLink" : "detailChip";
    chip.textContent = item.text;
    if (opens) {
      chip.type = "button";
      chip.addEventListener("click", () => {
        showRecordDetail(item.record).catch((error) => {
          log("detail chip click error", error.message);
        });
      });
    }
    if (item.title) {
      chip.title = item.title;
    }
    list.append(chip);
  }
  strip.append(list);
  parent.append(strip);
}

function buildReveal(meta, rating, overview) {
  const reveal = document.createElement("div");
  reveal.className = "search-poster-card-reveal";
  const cleanMeta = meta.filter((item) => item !== null && item !== undefined && String(item).trim());
  if (cleanMeta.length) {
    appendText(reveal, "search-poster-card-reveal-meta", cleanMeta.join(" · "));
  }
  const cleanRating = formatRating(rating);
  if (cleanRating) {
    appendText(reveal, "search-poster-card-reveal-rating", `★ ${cleanRating}`);
  }
  appendText(reveal, "search-poster-card-reveal-overview", overview);
  return reveal;
}

// Result cards (2026-11-15): TMDb serves a poster only at fixed widths, and a card used to load
// w342 (faces w185) whatever its size on screen, so the desktop cover flow (cards up to 360 CSS
// px, more device pixels) showed them stretched and soft. A TMDb card picture now carries a
// srcset of the larger rungs and the browser picks the smallest that covers the card in device
// pixels: w342 / w500 / w780 for posters, w185 / h632 for faces (h632 is 421 px wide at 2:3).
// Only .jpg paths: logos (.png, .svg) keep their single file. Mirror of t2s-front's
// f_t2s_card_srcset().
const TMDB_CARD_RUNGS = {
  w342: [["w342", 342], ["w500", 500], ["w780", 780]],
  w185: [["w185", 185], ["h632", 421]],
};
// The card grid's card width: two columns on a phone, about 240 px on a wider screen. The cover
// flow overrides it with its measured card width (renderCoverFlow).
const T2S_CARD_IMAGE_SIZES = "(max-width: 600px) 45vw, 240px";

function tmdbCardSrcset(url) {
  const match = /^https:\/\/(?:image\.tmdb\.org|media\.themoviedb\.org)\/t\/p\/(w342|w185)(\/[^/?#]+\.jpe?g)$/i.exec(String(url || ""));
  if (!match) {
    return "";
  }
  return TMDB_CARD_RUNGS[match[1].toLowerCase()]
    .map(([size, width]) => `https://image.tmdb.org/t/p/${size}${match[2]} ${width}w`)
    .join(", ");
}

function buildCardMedia(title, imageUrl, synthetic = null) {
  const media = document.createElement("div");
  media.className = "search-poster-card-media";

  if (imageUrl) {
    const img = document.createElement("img");
    // Lazy-load (set before src) + async decode so the launch showcase — up to ~237
    // sample groups, each with poster cards, duplicated for the marquee — does not fetch
    // every poster on cold start; posters load as they scroll into view.
    img.loading = "lazy";
    img.decoding = "async";
    const srcset = tmdbCardSrcset(imageUrl);
    if (srcset) {
      img.sizes = T2S_CARD_IMAGE_SIZES;
      img.srcset = srcset;
    }
    img.src = imageUrl;
    setImageText(img, title);
    media.append(img);
    fitWikipediaImage(media, img);
    applySyntheticLogo(media, img, title, synthetic);
  } else {
    const fallback = document.createElement("div");
    fallback.className = "posterFallback";
    fallback.textContent = title || "No image";
    media.append(fallback);
    applySyntheticLogo(media, null, title, synthetic);
  }

  return media;
}

function buildCardText(title, subtitle = "") {
  const text = document.createElement("div");
  text.className = "search-poster-card-text";
  appendText(text, "search-poster-card-title", title);
  appendText(text, "search-poster-card-year", subtitle);
  return text;
}

function normalizeSpokenCardText(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function yearTokensFromText(value) {
  return Array.from(new Set(String(value || "").match(/\b(?:18|19|20)\d{2}\b/g) || []));
}

function titleWithoutLeadingArticle(title) {
  return normalizeSpokenCardText(title).replace(/^(?:the|a|an)\s+/, "");
}

// Store the normalized title / title-key / subtitle / year tokens a card exposes for
// spoken-card matching (VOICE-AGENT-028/048). Shared by search grid cards and detail
// rail cards; the caller owns `data-result-index` assignment.
function setSpokenCardMatchData(card, { title = "", subtitle = "" } = {}) {
  const normalizedTitle = normalizeSpokenCardText(title);
  const normalizedTitleKey = titleWithoutLeadingArticle(title);
  const normalizedSubtitle = normalizeSpokenCardText(subtitle);
  if (normalizedTitle) {
    card.dataset.resultTitle = normalizedTitle;
  }
  if (normalizedTitleKey && normalizedTitleKey !== normalizedTitle) {
    card.dataset.resultTitleKey = normalizedTitleKey;
  }
  if (normalizedSubtitle) {
    card.dataset.resultSubtitle = normalizedSubtitle;
  }
  const yearKeys = yearTokensFromText(subtitle);
  if (yearKeys.length) {
    card.dataset.resultYearKeys = yearKeys.join(" ");
  }
}

function assignResultCardIndex(grid, card, { title = "", subtitle = "" } = {}) {
  const index = grid.querySelectorAll(".search-poster-card").length + 1;
  card.dataset.resultIndex = String(index);
  setSpokenCardMatchData(card, { title, subtitle });
}

function appendCard(grid, cardSpec) {
  const card = document.createElement("div");
  card.className = "search-poster-card";
  assignResultCardIndex(grid, card, {
    title: cardSpec.title,
    subtitle: cardSpec.subtitle,
  });
  if (cardSpec.detailRequest?.toolName) {
    card.dataset.resultDetailTool = cardSpec.detailRequest.toolName;
  }
  const detailId = cardSpec.detailRequest?.id ?? cardSpec.detailRequest?.id_serie ?? "";
  if (detailId !== "") {
    card.dataset.resultDetailId = String(detailId);
  }
  const link = document.createElement(cardSpec.detailRequest ? "button" : cardSpec.href ? "a" : "div");
  link.className = "search-poster-card-link";
  if (cardSpec.detailRequest) {
    link.type = "button";
    link.addEventListener("click", () => {
      showRecordDetail(cardSpec.record).catch((error) => {
        log("detail card click error", error.message);
      });
    });
  }
  if (cardSpec.href) {
    link.href = cardSpec.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  const media = buildCardMedia(cardSpec.title, cardSpec.imageUrl, cardSpec.synthetic || null);
  media.append(buildReveal(cardSpec.meta || [], cardSpec.rating, cardSpec.overview));
  link.append(media, buildCardText(cardSpec.title, cardSpec.subtitle));
  card.append(link);
  grid.append(card);
}

function cardSpecFromRecord(record) {
  const type = String(record.CONTENT_TYPE || "").toLowerCase();
  const detailRequest = detailRequestFromRecord(record);
  const withRecordDetail = (spec) => ({
    ...spec,
    record,
    detailRequest,
  });

  // Image-wall rows (person_image / movie_image / serie_image result_entity): each row is one
  // image from T_WC_T2S_*_IMAGE (ID_ROW PK, TYPE_IMAGE, image path in POSTER_PATH aliased from
  // IMAGE_PATH). Render the image itself, not a "Person 505710" entity card with a blank portrait.
  if (record.ID_ROW && record.TYPE_IMAGE && (record.POSTER_PATH || record.IMAGE_PATH)) {
    const rawPath = record.POSTER_PATH || record.IMAGE_PATH;
    const typeImage = String(record.TYPE_IMAGE || "").toLowerCase();
    const size = typeImage === "backdrop" || typeImage === "still" ? "w780" : "w500";
    const title = record.PERSON_NAME || record.MOVIE_TITLE || record.SERIE_TITLE || record.CONTENT_TITLE || "";
    return withRecordDetail({
      title,
      imageUrl: tmdbImage(rawPath, size),
    });
  }

  // VOICE-AGENT-218: before the movie branch, because a source work that is itself a film
  // carries that film's ID_MOVIE (see isSourceWorkRecord).
  if (isSourceWorkRecord(record)) {
    const kind = sourceWorkKindLabel(record);
    const year = sourceWorkYear(record);
    return withRecordDetail({
      title: record.SOURCE_WORK_NAME || record.CONTENT_TITLE || uiText("Source work", "Œuvre source"),
      subtitle: sourceWorkSubtitle(record),
      imageUrl: imageUrl(record.WIKIPEDIA_IMAGE_PATH || record.POSTER_PATH, "w342"),
      meta: [kind, year, sourceWorkAdaptationCount(record)],
      rating: record.IMDB_RATING,
      overview: record.OVERVIEW || "",
    });
  }

  if (record.ID_MOVIE || type === "movie") {
    const title = record.MOVIE_TITLE || record.CONTENT_TITLE || record.TITLE || `Movie ${record.ID_MOVIE || ""}`;
    // VOICE-AGENT-125: in a mixed movie+serie UNION the movie release date comes back as
    // DAT_FIRST_AIR (the union aliases m.DAT_RELEASE AS DAT_FIRST_AIR to share the serie
    // column), so a movie row from a mixed result has no DAT_RELEASE — fall back to it so the
    // year subtitle isn't blank. Homogeneous movie rows keep DAT_RELEASE and are unchanged.
    const year = yearFromDate(record.DAT_RELEASE || record.DAT_FIRST_AIR);
    const meta = [year, record.RUNTIME ? `${record.RUNTIME} min` : ""];
    return withRecordDetail({
      title,
      subtitle: year,
      href: !detailRequest && record.ID_MOVIE
        ? `${TMDB_FRONT_BASE_URL}/movie.php?movieid=${encodeURIComponent(record.ID_MOVIE)}`
        : "",
      imageUrl: tmdbImage(record.POSTER_PATH, "w342"),
      meta,
      rating: record.IMDB_RATING,
      overview: record.TAGLINE || record.OVERVIEW || "",
    });
  }

  if (record.ID_EPISODE || type === "episode") {
    // VOICE-AGENT-199: the API names the title EPISODE_TITLE (T2S column); TITLE is its
    // deprecated duplicate, kept as a fallback until FASTAPI-TEXT2SQL-179 drops it.
    const title = record.EPISODE_TITLE || record.TITLE || record.CONTENT_TITLE || `Episode ${record.EPISODE_NUMBER || ""}`;
    const episodeLabel = record.SEASON_NUMBER !== undefined && record.EPISODE_NUMBER !== undefined
      ? `S${String(record.SEASON_NUMBER).padStart(2, "0")}E${String(record.EPISODE_NUMBER).padStart(2, "0")}`
      : "";
    return withRecordDetail({
      title,
      subtitle: episodeLabel,
      imageUrl: tmdbImage(record.STILL_PATH, "w342"),
      meta: [episodeLabel, formatDate(record.DAT_AIR), formatRuntime(record.RUNTIME)],
      // VOICE-AGENT-139 finished here. The detail panel moved to IMDb back then, the CARD
      // did not, so an episode rail was the last place in the interface still showing a TMDb
      // score. FASTAPI-TEXT2SQL-194 removes the field from the API entirely, which would have
      // left these cards with no rating at all.
      rating: record.IMDB_RATING,
      overview: record.OVERVIEW || "",
    });
  }

  if (record.ID_SEASON || type === "season") {
    const seasonNumber = Number(record.SEASON_NUMBER);
    // VOICE-AGENT-199: SEASON_TITLE first, TITLE as the deprecated fallback.
    const title = record.SEASON_TITLE || record.TITLE || (seasonNumber === 0 ? "Specials" : `Season ${record.SEASON_NUMBER || ""}`);
    return withRecordDetail({
      title,
      subtitle: firstValue(formatDate(record.DAT_AIR), record.AIR_YEAR),
      imageUrl: tmdbImage(record.POSTER_PATH, "w342"),
      meta: [record.EPISODE_COUNT ? `${record.EPISODE_COUNT} episodes` : "", formatDate(record.DAT_AIR)],
      // Same leftover as the episode card above. A season now carries its own IMDb figure,
      // rolled up from its episodes (season 3 of House of the Dragon: 8.29 on 7 rated
      // episodes), so the tile that -139 had to leave empty can finally be filled.
      rating: record.IMDB_RATING,
      overview: record.OVERVIEW || "",
    });
  }

  if (record.ID_SERIE || type === "serie") {
    const title = record.SERIE_TITLE || record.CONTENT_TITLE || `Series ${record.ID_SERIE || ""}`;
    const firstYear = yearFromDate(record.DAT_FIRST_AIR);
    const lastYear = yearFromDate(record.DAT_LAST_AIR);
    const years = firstYear || lastYear ? `${firstYear}-${lastYear}` : "";
    const meta = [
      years,
      record.NUMBER_OF_SEASONS ? `${record.NUMBER_OF_SEASONS} seasons` : "",
      record.NUMBER_OF_EPISODES ? `${record.NUMBER_OF_EPISODES} episodes` : "",
    ];
    return withRecordDetail({
      title,
      subtitle: years,
      href: !detailRequest && record.ID_SERIE
        ? `${TMDB_FRONT_BASE_URL}/serie.php?serieid=${encodeURIComponent(record.ID_SERIE)}`
        : "",
      imageUrl: tmdbImage(record.POSTER_PATH, "w342"),
      meta,
      rating: record.IMDB_RATING,
      overview: record.TAGLINE || record.OVERVIEW || "",
    });
  }

  if (record.ID_PERSON) {
    const title = record.PERSON_NAME || `Person ${record.ID_PERSON}`;
    const life =
      record.BIRTH_YEAR && record.DEATH_YEAR
        ? `${record.BIRTH_YEAR} - ${record.DEATH_YEAR}`
        : record.BIRTH_YEAR
        ? `b. ${record.BIRTH_YEAR}`
        : "";
    return withRecordDetail({
      title,
      subtitle: life,
      href: detailRequest ? "" : `${TMDB_FRONT_BASE_URL}/person.php?personid=${encodeURIComponent(record.ID_PERSON)}`,
      imageUrl: tmdbImage(record.PROFILE_PATH, "w185"),
      meta: [departmentLabel(record.KNOWN_FOR_DEPARTMENT), life],
      overview: record.BIOGRAPHY || "",
    });
  }

  if (record.ID_COMPANY || record.ID_NETWORK) {
    const isNetwork = Boolean(record.ID_NETWORK);
    const id = isNetwork ? record.ID_NETWORK : record.ID_COMPANY;
    const title = record.NETWORK_NAME || record.COMPANY_NAME || `${isNetwork ? "Network" : "Company"} ${id}`;
    return withRecordDetail({
      title,
      href: detailRequest
        ? ""
        : `${TMDB_FRONT_BASE_URL}/${isNetwork ? "network" : "company"}.php?${isNetwork ? "networkid" : "companyid"}=${encodeURIComponent(id)}`,
      imageUrl: tmdbImage(record.LOGO_PATH, "w342"),
      synthetic: { itemClass: isNetwork ? "network" : "company", id },
      meta: [record.ORIGIN_COUNTRY, record.HEADQUARTERS],
      overview: record.DESCRIPTION || "",
    });
  }

  const name =
    record.TOPIC_NAME ||
    record.LIST_NAME ||
    record.COLLECTION_NAME ||
    record.MOVEMENT_NAME ||
    record.GENRE_NAME ||
    record.DESCRIPTION ||
    record.DESCRIPTION_FR ||
    record.GROUP_NAME ||
    record.DEATH_NAME ||
    record.AWARD_NAME ||
    record.NOMINATION_NAME ||
    record.OCCUPATION_NAME ||
    // Locations carried ITEM_LABEL while they were read from T_WC_T2S_ITEM. API 1.1.19
    // (FASTAPI-TEXT2SQL-247) gave them their own table and the column became LOCATION_NAME,
    // so this chain stopped naming them: the card spec fell through to null and every place
    // rendered as a raw field dump ("Id Location 4, Location Name Los Angeles, ...").
    record.LOCATION_NAME ||
    record.ITEM_LABEL ||
    "";

  if (name || record.POSTER_PATH || record.WIKIPEDIA_IMAGE_PATH) {
    // An occupation has one picture, the lead image of its Wikipedia article, under its own name.
    const occupationImage = record.ID_OCCUPATION ? record.WIKIPEDIA_MAIN_IMAGE_URL : "";
    return withRecordDetail({
      title: name || "Result",
      imageUrl: imageUrl(record.POSTER_PATH || record.WIKIPEDIA_IMAGE_PATH || occupationImage, "w342"),
      meta: [
        record.TOPIC_TYPE,
        record.LIST_TYPE,
        record.COLLECTION_TYPE,
        record.MOVEMENT_TYPE,
        record.TECHNICAL_TYPE ? prettyLabel(record.TECHNICAL_TYPE) : "",
        record.GROUP_TYPE,
        record.DEATH_TYPE,
        record.AWARD_TYPE,
        record.NOMINATION_TYPE,
        record.LOCATION_TYPE ? prettyLabel(record.LOCATION_TYPE) : "",
      ],
      rating: record.IMDB_RATING,
      overview: record.OVERVIEW || record.DESCRIPTION || "",
    });
  }

  return null;
}

function appendAggregateCard(grid, record) {
  const card = document.createElement("div");
  card.className = "search-poster-card";
  assignResultCardIndex(grid, card);
  const content = document.createElement("div");
  content.className = "search-poster-card-link scalarGrid";

  Object.entries(record).forEach(([key, value]) => {
    const formatted = formatScalarValue(key, value);
    if (!formatted) {
      return;
    }
    const item = document.createElement("div");
    item.className = "search-poster-card-text";
    appendText(item, "search-poster-card-title", prettyLabel(key));
    appendText(item, "search-poster-card-year", formatted);
    content.append(item);
  });

  if (content.children.length) {
    card.append(content);
    grid.append(card);
  }
}

// VOICE-AGENT-243 / -244: render a result from the API representation hint
// (FASTAPI-TEXT2SQL-349). The unit comes from the typed column metadata, never guessed from
// the column name, which is why formatScalarValue (its TOTAL_* -> USD rule prints a runtime as
// "$1,178") is not used here. A shape no renderer recognises degrades to a table, never to the
// empty "Result" page.
function formatMinutes(value) {
  const total = Math.round(value);
  const minutes = new Intl.NumberFormat("en-US").format(total);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const hm = h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
  return `${minutes} min · ${hm}`;
}

function formatMetric(value, unit, lang = "") {
  if (value === null || value === undefined || String(value).trim() === "") {
    return "";
  }
  const number = Number(value);
  if (!Number.isFinite(number) || String(value).trim() === "") {
    return String(value);
  }
  switch (unit) {
    case "usd":
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }).format(number);
    case "minutes":
      return formatMinutes(number);
    case "years":
      return `${new Intl.NumberFormat("en-US").format(number)} ${number === 1 ? uiText("year", "an") : uiText("years", "ans")}`;
    case "count":
      return new Intl.NumberFormat("en-US").format(Math.round(number));
    case "ratio":
      return `×${number.toFixed(number % 1 === 0 ? 0 : 1)}`;
    case "percent":
      // The value is already a percentage (49.3 is 49.3%): one decimal at most, the French space
      // before the sign as in text2SqlPercentText(). Mirrors f_t2srep_format_metric().
      return text2SqlPercentValueText(number, lang);
    default:
      // No/unknown unit: a neutral number, NEVER currency (that was the bug).
      return Number.isInteger(number)
        ? new Intl.NumberFormat("en-US").format(number)
        : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(number);
  }
}

function text2SqlResultColumns(upstream) {
  return Array.isArray(upstream?.result_columns) ? upstream.result_columns : [];
}

// Choose a representation to draw. A hint, when present, is trusted, except the entity shapes
// (entity-page, card-grid) which keep their existing renderers below. With no hint (an API
// without -349, or Blue before redeploy), a one-row result with no entity column and at least
// one number is still shown as a number card rather than the empty page.
function chooseText2SqlRepresentation(upstream, rows) {
  const rep = String(upstream?.representation || "").trim();
  if (rep) {
    // ranked-bars on entity rows is trusted again since FASTAPI-TEXT2SQL-350 (the API no
    // longer emits it for plain lists ordered by POPULARITY or for image walls; 1.3.11 had
    // ignored it on entity rows in the meantime).
    return rep === "number-card" || rep === "stat-strip" || rep === "ranked-bars" || rep === "table"
      ? rep
      : "";
  }
  if (rows.length === 1) {
    const record = rows[0]?.data || rows[0];
    if (
      record &&
      typeof record === "object" &&
      !cardSpecFromRecord(record) &&
      !detailRequestFromRecord(record) &&
      Object.values(record).some((v) => Number.isFinite(Number(v)) && String(v).trim() !== "")
    ) {
      return "number-card";
    }
  }
  return "";
}

function renderText2SqlRepresentation(rep, container, rows, upstream) {
  const columns = text2SqlResultColumns(upstream);
  if (rep === "ranked-bars") {
    return renderRankedBars(container, rows, columns);
  }
  if (rep === "table") {
    return renderRawTable(container, rows, columns);
  }
  // VOICE-AGENT-249: the three forms of phase 2 lot A.
  if (rep === "timeline") {
    return renderTimeline(container, rows, columns, upstream);
  }
  if (rep === "sequence-strip") {
    return renderSequenceStrip(container, rows, columns);
  }
  if (rep === "trend-columns") {
    return renderTrendColumns(container, rows, columns, upstream);
  }
  // Phase 2 lot B (FASTAPI-TEXT2SQL, 2026-11-11): compare cards, the fact card, the verdict.
  if (rep === "compare-cards") {
    return renderCompareCards(container, rows, columns, upstream);
  }
  if (rep === "fact-card") {
    return renderFactCard(container, rows, columns, upstream);
  }
  if (rep === "verdict") {
    return renderVerdict(container, rows, columns, upstream);
  }
  // Phase 2 lot C (FASTAPI-TEXT2SQL, 2026-11-11): the histogram, the share bar, the flag list.
  if (rep === "histogram") {
    return renderHistogram(container, rows, columns, upstream);
  }
  if (rep === "share-bar") {
    return renderShareBar(container, rows, columns, upstream);
  }
  if (rep === "flag-list") {
    return renderFlagList(container, rows, columns, upstream);
  }
  // Phase 3 lot A (FASTAPI-TEXT2SQL, 2026-11-12): the scatter plot.
  if (rep === "scatter") {
    return renderScatter(container, rows, columns, upstream);
  }
  // Phase 3 lot B (FASTAPI-TEXT2SQL, 2026-11-12): the map of countries.
  if (rep === "map") {
    return renderMap(container, rows, columns, upstream);
  }
  // Phase 3 lot C (FASTAPI-TEXT2SQL, 2026-11-12): the rows under their groups.
  if (rep === "hierarchy") {
    return renderHierarchy(container, rows, columns, upstream);
  }
  // Phase 3 lot E (FASTAPI-TEXT2SQL, 2026-11-12): the lineage of adaptations and remakes.
  if (rep === "chain") {
    return renderChain(container, rows, columns, upstream);
  }
  // number-card | stat-strip: the scalar family, one card per metric column.
  return renderScalarCards(container, rows, columns);
}

function scalarMetricsFromRows(rows, columns) {
  const record = rows[0]?.data || rows[0] || {};
  const metrics = columns.filter((c) => c.role === "metric");
  if (metrics.length) {
    return metrics
      .map((c) => ({ name: c.name, unit: c.unit, value: record[c.name] }))
      .filter((m) => formatMetric(m.value, m.unit) !== "");
  }
  // Degraded (no column metadata): every numeric column, bare numbers.
  return Object.entries(record)
    .filter(([, v]) => Number.isFinite(Number(v)) && String(v).trim() !== "")
    .map(([name, value]) => ({ name, unit: null, value }));
}

function renderScalarCards(container, rows, columns) {
  const metrics = scalarMetricsFromRows(rows, columns);
  if (!metrics.length) {
    return renderRawTable(container, rows, columns);
  }
  const section = document.createElement("div");
  section.className = metrics.length > 1 ? "t2sStatStrip" : "t2sNumberCardWrap";
  metrics.forEach((m) => {
    const card = document.createElement("div");
    card.className = "t2sNumberCard";
    const value = document.createElement("div");
    value.className = "t2sNumberValue";
    value.textContent = formatMetric(m.value, m.unit);
    const label = document.createElement("div");
    label.className = "t2sNumberLabel";
    label.textContent = prettyLabel(m.name);
    card.append(value, label);
    section.append(card);
  });
  container.append(section);
}

function text2SqlLabelForRow(record, columns, lang = "") {
  const labelCol = columns.find((c) => c.role === "label");
  if (labelCol && record[labelCol.name] != null && String(record[labelCol.name]).trim() !== "") {
    // A GENDER code is named, as on the share bar: "Men", not "2".
    return capitalizeFirst(text2SqlGenderWord(labelCol.name, record[labelCol.name], lang)) || String(record[labelCol.name]);
  }
  // A result grouped by gender whose GENDER column is typed "other" names its rows the same way.
  const genderColumn = text2SqlGenderColumn(columns);
  const genderWord = genderColumn ? text2SqlGenderWord(genderColumn, record[genderColumn], lang) : null;
  if (genderWord) {
    return capitalizeFirst(genderWord);
  }
  const title = titleForRecord(record);
  if (title && title !== "Result") {
    return title;
  }
  for (const [, v] of Object.entries(record)) {
    if (typeof v === "string" && v.trim()) {
      return v;
    }
  }
  return "";
}

function pickBarMetric(rows, columns) {
  const metrics = columns.filter((c) => c.role === "metric");
  if (metrics.length) {
    // The ranked quantity is the column the API marks `ordered` (FASTAPI-TEXT2SQL-351, 1.1.20):
    // the standard movie projection carries four metrics and the first one is a rating, not
    // the revenue the question ranked by. First metric when no column is marked (older API).
    // VOICE-AGENT-246: with no ordered metric, the `focus` one (FASTAPI-TEXT2SQL-354), so bars
    // chosen by a chip on value cards draw the value the cards showed.
    return metrics.find((c) => c.ordered) || metrics.find((c) => c.focus) || metrics[0];
  }
  const record0 = rows[0]?.data || rows[0] || {};
  for (const key of Object.keys(record0)) {
    const allNumericOrNull = rows.every((item) => {
      const r = item?.data || item;
      const v = r?.[key];
      return v == null || Number.isFinite(Number(v));
    });
    const someNumeric = rows.some((item) => {
      const r = item?.data || item;
      return Number.isFinite(Number(r?.[key]));
    });
    if (allNumericOrNull && someNumeric) {
      return { name: key, role: "metric", unit: null };
    }
  }
  return null;
}

function buildMetricBar(value, max, unit) {
  const body = document.createElement("div");
  body.className = "t2sBarBody";
  const track = document.createElement("div");
  track.className = "t2sBarTrack";
  const fill = document.createElement("div");
  fill.className = "t2sBarFill";
  const pct = Number.isFinite(value) && max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  fill.style.width = `${pct}%`;
  track.append(fill);
  const val = document.createElement("div");
  val.className = "t2sBarValue";
  val.textContent = formatMetric(value, unit);
  body.append(track, val);
  return body;
}

// A ranked row (poster or bar) opens the record's detail sheet like a grid card does, when the
// row names an entity the detail tools know (2026-11-08: the names in the bars could not be
// clicked). Keyboard reachable: a role=button with Enter and Space.
function makeText2SqlRowOpenable(element, record) {
  if (!detailRequestFromRecord(record)) {
    return;
  }
  element.classList.add("t2sRowOpenable");
  element.setAttribute("role", "button");
  element.tabIndex = 0;
  const open = () => {
    showRecordDetail(record).catch((error) => {
      log("ranked row click error", error.message);
    });
  };
  element.addEventListener("click", open);
  element.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  });
}

function renderRankedBars(container, rows, columns) {
  const metric = pickBarMetric(rows, columns);
  const records = rows.map((item) => item?.data || item).filter((r) => r && typeof r === "object");
  if (!metric || !records.length) {
    return renderRawTable(container, rows, columns);
  }
  const values = records.map((r) => Number(r[metric.name])).filter((v) => Number.isFinite(v));
  const max = values.length ? Math.max(...values) : 0;
  const section = document.createElement("div");
  section.className = "search-poster-results";
  // C7 poster ranking when every row has a poster and the set is small; C6 bars otherwise.
  const posterSpecs = records.map((r) => cardSpecFromRecord(r));
  const allPosters = records.length <= 12 && posterSpecs.every((s) => s && s.imageUrl);
  if (allPosters) {
    const grid = document.createElement("div");
    grid.className = "search-poster-card-grid t2sPosterRanking";
    records.forEach((r, i) => {
      const spec = posterSpecs[i];
      const card = document.createElement("div");
      card.className = "search-poster-card t2sRankCard";
      assignResultCardIndex(grid, card, { title: spec.title || "" });
      // VOICE-AGENT-246: the numbered poster row (rank badge, poster, title, value).
      const badge = document.createElement("span");
      badge.className = "t2sRankBadge";
      badge.textContent = String(i + 1);
      badge.setAttribute("aria-hidden", "true");
      card.append(badge);
      const rankMedia = buildCardMedia(spec.title, spec.imageUrl, spec.synthetic || null);
      // Twelve posters at most: load them now. Lazy loading left most of them blank on the iPad
      // (Safari, 2026-11-08: only the posters already in cache showed).
      rankMedia.querySelectorAll("img").forEach((img) => { img.loading = "eager"; });
      card.append(rankMedia);
      card.append(buildCardText(spec.title, spec.subtitle || ""));
      card.append(buildMetricBar(Number(r[metric.name]), max, metric.unit));
      makeText2SqlRowOpenable(card, r);
      grid.append(card);
    });
    section.append(grid);
  } else {
    const list = document.createElement("div");
    list.className = "t2sBars";
    records.forEach((r) => {
      const row = document.createElement("div");
      row.className = "search-poster-card t2sBar";
      const label = text2SqlLabelForRow(r, columns);
      assignResultCardIndex(list, row, { title: label });
      const lab = document.createElement("div");
      lab.className = "t2sBarLabel";
      lab.title = label;
      lab.textContent = label;
      row.append(lab, buildMetricBar(Number(r[metric.name]), max, metric.unit));
      makeText2SqlRowOpenable(row, r);
      list.append(row);
    });
    section.append(list);
  }
  container.append(section);
}

// VOICE-AGENT-249: the small poster mark of the timeline and of its undated list. An ordinary
// `.search-poster-card` with `data-result-index`, so the spoken-card focus and the card count of
// the pagination line see it; it opens the detail sheet like a grid card.
function buildTimelineMark(root, record, columns, dateColumn) {
  const spec = cardSpecFromRecord(record);
  const title = text2SqlLabelForRow(record, columns) || spec?.title || "";
  const mark = document.createElement("div");
  mark.className = "search-poster-card t2sTimelineMark";
  const dateText = dateColumn ? formatDate(record[dateColumn.name]) : "";
  assignResultCardIndex(root, mark, { title, subtitle: String(text2SqlYearOf(record[dateColumn?.name]) ?? "") });
  mark.title = dateText ? `${title} (${dateText})` : title;
  if (spec?.imageUrl) {
    const img = document.createElement("img");
    img.className = "t2sTimelineImage";
    img.loading = "lazy";
    img.decoding = "async";
    img.src = spec.imageUrl;
    img.alt = "";
    mark.append(img);
  } else {
    const fallback = document.createElement("div");
    fallback.className = "t2sTimelineImage posterFallback";
    fallback.textContent = title;
    mark.append(fallback);
  }
  const caption = document.createElement("div");
  caption.className = "t2sTimelineTitle";
  caption.textContent = title;
  mark.append(caption);
  makeText2SqlRowOpenable(mark, record);
  if (mark.getAttribute("role") === "button") {
    mark.setAttribute("aria-label", mark.title);
  }
  return mark;
}

// VOICE-AGENT-249, `timeline`: the rows placed on a horizontal time axis by the first `focus`
// date column (year granularity), rows of one year stacked, rows with no date listed apart. The
// axis scrolls inside its own box, so a phone never gets a page-wide horizontal scroll.
function renderTimeline(container, rows, columns, upstream) {
  const model = text2SqlTimelineModel(rows, columns, { preferred: upstream?.summary_facts?.value_column || "" });
  if (!model.dateColumn || !model.groups.length) {
    return renderRawTable(container, rows, columns);
  }
  const root = document.createElement("div");
  root.className = "t2sTimelineWrap";
  const scroller = document.createElement("div");
  scroller.className = "t2sTimeline";
  scroller.tabIndex = 0;
  scroller.setAttribute("role", "region");
  scroller.setAttribute("aria-label", uiText(
    `Timeline from ${model.minYear} to ${model.maxYear}`,
    `Frise de ${model.minYear} à ${model.maxYear}`,
  ));
  const track = document.createElement("div");
  track.className = "t2sTimelineTrack";
  const axis = document.createElement("div");
  axis.className = "t2sTimelineAxis";
  axis.setAttribute("aria-hidden", "true");
  track.append(axis);
  root.append(scroller);
  scroller.append(track);
  model.groups.forEach((group) => {
    const slot = document.createElement("div");
    slot.className = "t2sTimelineSlot";
    slot.style.width = `${T2S_TIMELINE_SLOT_PX}px`;
    if (group.offset) {
      slot.style.marginLeft = `${group.offset}px`;
    }
    const stack = document.createElement("div");
    stack.className = "t2sTimelineStack";
    group.items.forEach((record) => {
      stack.append(buildTimelineMark(root, record, columns, model.dateColumn));
    });
    const year = document.createElement("div");
    year.className = "t2sTimelineYear";
    year.textContent = String(group.year);
    slot.append(stack, year);
    track.append(slot);
  });
  if (model.undated.length) {
    const apart = document.createElement("div");
    apart.className = "t2sTimelineUndated";
    const heading = document.createElement("p");
    heading.className = "t2sTimelineUndatedTitle";
    heading.textContent = uiText("No date", "Sans date");
    const list = document.createElement("div");
    list.className = "t2sTimelineUndatedList";
    model.undated.forEach((record) => {
      list.append(buildTimelineMark(root, record, columns, model.dateColumn));
    });
    apart.append(heading, list);
    root.append(apart);
  }
  container.append(root);
}

// VOICE-AGENT-249, `sequence-strip`: the numbered poster row of the rankings (rank badge,
// poster, title) with the year under each poster instead of a bar. It is redrawn with every row
// on Load more, so the numbering continues across pages.
function renderSequenceStrip(container, rows, columns) {
  const records = rows.map((item) => item?.data || item).filter((r) => r && typeof r === "object");
  if (!records.length) {
    return renderRawTable(container, rows, columns);
  }
  const dateColumn = text2SqlDateColumn(columns, { orderedFirst: true });
  const section = document.createElement("div");
  section.className = "search-poster-results";
  const grid = document.createElement("div");
  grid.className = "search-poster-card-grid t2sPosterRanking t2sSequenceStrip";
  records.forEach((r, i) => {
    const spec = cardSpecFromRecord(r);
    if (!spec) {
      appendAggregateCard(grid, r);
      return;
    }
    const year = dateColumn ? text2SqlYearOf(r[dateColumn.name]) : null;
    const yearText = year === null ? spec.subtitle || "" : String(year);
    const title = text2SqlLabelForRow(r, columns) || spec.title || "";
    const card = document.createElement("div");
    card.className = "search-poster-card t2sRankCard";
    assignResultCardIndex(grid, card, { title, subtitle: yearText });
    const badge = document.createElement("span");
    badge.className = "t2sRankBadge";
    badge.textContent = String(i + 1);
    badge.setAttribute("aria-hidden", "true");
    card.append(badge);
    const media = buildCardMedia(title, spec.imageUrl, spec.synthetic || null);
    if (i < 12) {
      media.querySelectorAll("img").forEach((img) => { img.loading = "eager"; });
    }
    card.append(media, buildCardText(title, yearText));
    makeText2SqlRowOpenable(card, r);
    if (card.getAttribute("role") === "button") {
      card.setAttribute("aria-label", `${i + 1}. ${title}${yearText ? `, ${yearText}` : ""}`);
    }
    grid.append(card);
  });
  section.append(grid);
  container.append(section);
}

// VOICE-AGENT-249, `trend-columns`: one vertical column per period (year or decade), in row
// order, the height the metric (summary_facts.value_column, else the focus metric). Each column
// carries its period and formatted value as a title and an aria label; the values are printed
// over the columns only when there are few enough to read, the largest one always.
function renderTrendColumns(container, rows, columns, upstream) {
  const model = text2SqlTrendModel(rows, columns, upstream?.summary_facts, activeUiLanguage);
  if (!model) {
    return renderRawTable(container, rows, columns);
  }
  const showAllValues = model.bars.length <= 12;
  const maxValue = Math.max(...model.bars.map((b) => (b.value === null ? -Infinity : b.value)));
  const root = document.createElement("div");
  root.className = "t2sTrend";
  const plot = document.createElement("div");
  plot.className = "t2sTrendPlot";
  plot.setAttribute("role", "list");
  plot.setAttribute("aria-label", capitalizeFirst(text2SqlMetricLabel(model.metric.name)));
  plot.style.minWidth = `${model.bars.length * (showAllValues ? 44 : 30)}px`;
  model.bars.forEach((bar, i) => {
    const col = document.createElement("div");
    col.className = "t2sTrendCol";
    col.setAttribute("role", "listitem");
    const description = bar.valueText ? `${bar.label}${t2sLang() === "fr" ? " : " : ": "}${bar.valueText}` : bar.label;
    col.title = description;
    col.setAttribute("aria-label", description);
    const followUp = text2SqlDrillTrendQuestion(upstream, model, rows, i, activeUiLanguage);
    const area = document.createElement("div");
    area.className = "t2sTrendArea";
    area.setAttribute("aria-hidden", "true");
    const value = document.createElement("div");
    value.className = "t2sTrendValue";
    if (showAllValues || bar.value === maxValue) {
      value.textContent = bar.valueText;
    }
    const fill = document.createElement("div");
    fill.className = "t2sTrendFill";
    if (bar.value === maxValue && bar.value !== null) {
      fill.classList.add("isPeak");
    }
    fill.style.height = `${bar.pct}%`;
    area.append(value, fill);
    const label = document.createElement("div");
    label.className = "t2sTrendLabel";
    label.setAttribute("aria-hidden", "true");
    label.textContent = bar.label;
    appendText2SqlDrillContent(col, [area, label], followUp, description);
    plot.append(col);
  });
  root.append(plot);
  container.append(root);
}

// Phase 2 lot B, `compare-cards`: two to four entities side by side, poster or face, the compared
// quantities under each card (the columns of summary_facts.winners, text2SqlCompareModel()), the
// winner of each quantity marked by an outline AND a text pill ("Top", "First"), never by colour
// alone; a tie marks no card and says "Tie" on every one. The cards sit in a grid of their own:
// up to four in a row on a wide screen, two by two at phone width for four, so every card and its
// mark are on screen at once (a scrolling row would hide the winner behind a swipe).
function renderCompareCards(container, rows, columns, upstream) {
  const model = text2SqlCompareModel(rows, columns, upstream?.summary_facts);
  if (!model.cards.length) {
    return renderRawTable(container, rows, columns);
  }
  const root = document.createElement("div");
  root.className = "t2sCompare";
  root.dataset.count = String(model.cards.length);
  root.setAttribute("role", "group");
  const titles = [];
  model.cards.forEach(({ record, marks }) => {
    const spec = cardSpecFromRecord(record);
    const title = text2SqlLabelForRow(record, columns) || spec?.title || "";
    titles.push(title);
    const subtitle = spec?.subtitle || "";
    const card = document.createElement("div");
    card.className = "search-poster-card t2sCompareCard";
    assignResultCardIndex(root, card, { title, subtitle });
    const media = buildCardMedia(title, spec?.imageUrl || "", spec?.synthetic || null);
    media.querySelectorAll("img").forEach((img) => { img.loading = "eager"; });
    const text = buildCardText(title, subtitle);
    const box = document.createElement("div");
    box.className = "t2sCardValues t2sCompareValues";
    const spokenParts = [];
    model.quantities.forEach(({ column }, k) => {
      const mark = marks[k];
      const word = capitalizeFirst(text2SqlMetricLabel(column.name));
      const valueText = text2SqlQuantityText(record[column.name], column, activeUiLanguage) || uiText("unknown", "inconnu");
      const line = document.createElement("div");
      line.className = "t2sCardValue t2sCompareValue";
      const label = document.createElement("span");
      label.className = "t2sCardValueLabel";
      label.textContent = word;
      const number = document.createElement("span");
      number.className = "t2sCardValueNumber";
      number.textContent = valueText;
      line.append(label, number);
      let pillText = "";
      if (mark.wins) {
        pillText = text2SqlCompareMarkText(mark.extreme, activeUiLanguage);
        line.classList.add("isWinner");
      } else if (mark.tie) {
        pillText = uiText("Tie", "Égalité");
      }
      if (pillText) {
        const pill = document.createElement("span");
        pill.className = mark.wins ? "t2sComparePill" : "t2sComparePill isTie";
        pill.textContent = pillText;
        line.append(pill);
      }
      box.append(line);
      spokenParts.push(`${word} ${valueText}${pillText ? ` (${pillText})` : ""}`);
    });
    text.append(box);
    if (marks.some((mark) => mark.wins)) {
      card.classList.add("isWinner");
    }
    card.append(media, text);
    makeText2SqlRowOpenable(card, record);
    if (card.getAttribute("role") === "button") {
      card.setAttribute("aria-label", spokenParts.length ? `${title}: ${spokenParts.join(", ")}` : title);
    }
    root.append(card);
  });
  root.setAttribute("aria-label", `${uiText("Side by side", "Côte à côte")}: ${titles.filter(Boolean).join(", ")}`);
  container.append(root);
}

// Phase 2 lot B, `fact-card`: the entity of row 0 (poster or face, title) and the one value the
// question asked for, named and large ("Runtime" / "3 h 48"), with the unit's full form under it
// when it says more ("228 min · 3 h 48", "$2,923,706,026"). Homonyms (the other rows, all with the
// same title) follow in a small scrolling row under "11 other titles with this name", each opening
// its own sheet. The card itself opens the entity like a grid card.
function renderFactCard(container, rows, columns, upstream) {
  const model = text2SqlFactModel(rows, columns, upstream?.summary_facts, upstream?.intent);
  if (!model) {
    return renderRawTable(container, rows, columns);
  }
  const lang = activeUiLanguage;
  const root = document.createElement("div");
  root.className = "t2sFact";
  const spec = cardSpecFromRecord(model.record);
  const title = model.label || text2SqlLabelForRow(model.record, columns) || spec?.title || "";
  const subtitle = spec?.subtitle || "";
  const word = capitalizeFirst(text2SqlMetricLabel(model.column.name, lang));
  const valueText = text2SqlQuantityText(model.value, model.column, lang);
  const card = document.createElement("div");
  card.className = "search-poster-card t2sFactCard";
  assignResultCardIndex(root, card, { title, subtitle });
  const media = buildCardMedia(title, spec?.imageUrl || "", spec?.synthetic || null);
  media.querySelectorAll("img").forEach((img) => { img.loading = "eager"; });
  const body = document.createElement("div");
  body.className = "t2sFactBody";
  const head = document.createElement("div");
  head.className = "t2sFactTitle";
  head.textContent = title;
  body.append(head);
  if (subtitle) {
    const sub = document.createElement("div");
    sub.className = "t2sFactSubtitle";
    sub.textContent = subtitle;
    body.append(sub);
  }
  const quantity = document.createElement("div");
  quantity.className = "t2sFactQuantity";
  quantity.textContent = word;
  const value = document.createElement("div");
  value.className = "t2sFactValue";
  value.textContent = valueText || uiText("Not in the database", "Absent de la base");
  body.append(quantity, value);
  const full = model.column.role === "metric" && model.column.unit ? formatMetric(model.value, model.column.unit) : "";
  if (valueText && full && full !== valueText) {
    const detail = document.createElement("div");
    detail.className = "t2sFactDetail";
    detail.textContent = full;
    body.append(detail);
  }
  card.append(media, body);
  makeText2SqlRowOpenable(card, model.record);
  if (card.getAttribute("role") === "button") {
    card.setAttribute("aria-label", `${title}: ${word}, ${valueText || value.textContent}`);
  }
  root.append(card);
  if (model.others.length) {
    const section = document.createElement("div");
    section.className = "t2sFactOthers";
    const heading = document.createElement("p");
    heading.className = "t2sFactOthersTitle";
    heading.textContent = capitalizeFirst(text2SqlFactOthersText(model.others.length, text2SqlRowNounKey(columns, rows), lang));
    const strip = document.createElement("div");
    strip.className = "search-poster-card-grid t2sSequenceStrip t2sFactOthersStrip";
    strip.setAttribute("role", "list");
    strip.setAttribute("aria-label", heading.textContent);
    model.others.forEach((record) => {
      const otherSpec = cardSpecFromRecord(record);
      const otherTitle = text2SqlLabelForRow(record, columns) || otherSpec?.title || "";
      const otherValue = model.column.role === "date"
        ? String(text2SqlYearOf(record[model.column.name]) ?? "")
        : text2SqlQuantityText(record[model.column.name], model.column, lang);
      const other = document.createElement("div");
      other.className = "search-poster-card t2sFactOther";
      other.setAttribute("role", "listitem");
      assignResultCardIndex(root, other, { title: otherTitle, subtitle: otherValue || otherSpec?.subtitle || "" });
      other.append(
        buildCardMedia(otherTitle, otherSpec?.imageUrl || "", otherSpec?.synthetic || null),
        buildCardText(otherTitle, otherValue || otherSpec?.subtitle || ""),
      );
      makeText2SqlRowOpenable(other, record);
      if (other.getAttribute("role") === "button") {
        other.setAttribute("aria-label", otherValue ? `${otherTitle}, ${otherValue}` : otherTitle);
      }
      strip.append(other);
    });
    section.append(heading, strip);
    root.append(section);
  }
  container.append(root);
}

// Phase 2 lot B, `verdict`: Yes or No, large (the word itself, plus a check or a cross glyph, so
// the answer never rests on colour), then the evidence drawn by the renderer of the next entry of
// representation_options: the detail sheet for one entity, the poster grid for several, the
// number card for a count, nothing for an empty result. An empty result reads "nothing in the
// database matches", never "false": the database may simply not hold it (contract, Limits).
function renderVerdict(container, rows, columns, upstream) {
  const facts = upstream?.summary_facts || {};
  const verdict = String(facts.verdict || "").toLowerCase();
  const records = rows.map((item) => item?.data || item).filter((r) => r && typeof r === "object");
  const root = document.createElement("div");
  root.className = "t2sVerdictWrap";
  if (verdict === "yes" || verdict === "no") {
    const yes = verdict === "yes";
    const block = document.createElement("div");
    block.className = `t2sVerdict ${yes ? "isYes" : "isNo"}`;
    const glyph = document.createElement("span");
    glyph.className = "t2sVerdictGlyph";
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = yes ? "✓" : "✕";
    const word = document.createElement("div");
    word.className = "t2sVerdictWord";
    word.textContent = text2SqlVerdictWord(verdict, activeUiLanguage);
    block.append(glyph, word);
    const note = text2SqlVerdictNote(upstream, activeUiLanguage);
    if (note) {
      const p = document.createElement("p");
      p.className = "t2sVerdictNote";
      p.textContent = note;
      block.append(p);
    }
    root.append(block);
  }
  const evidence = text2SqlVerdictEvidence(upstream, rows);
  if (evidence && records.length) {
    const box = document.createElement("div");
    box.className = "t2sVerdictEvidence";
    box.dataset.representation = evidence;
    root.append(box);
    if (evidence === "entity-page") {
      renderSingleRecordResult(box, records[0]).catch((error) => {
        log("verdict evidence error", error.message);
      });
    } else if (evidence === "number-card" || evidence === "stat-strip") {
      renderScalarCards(box, rows, columns);
    } else if (evidence === "table") {
      renderRawTable(box, rows, columns);
    } else {
      const section = document.createElement("div");
      section.className = "search-poster-results";
      const grid = document.createElement("div");
      grid.className = "search-poster-card-grid";
      section.append(grid);
      box.append(section);
      records.forEach((record) => appendText2SqlRowCard(grid, record));
    }
  }
  if (!root.children.length) {
    return renderRawTable(container, rows, columns);
  }
  container.append(root);
}

// Phase 2 lot C, `histogram`: one column per bin of summary_facts.histogram, in bin order (never
// sorted by count), the bins touching each other as a histogram's do; an empty bin the API
// filled in is drawn as a gap on the axis, labelled like the others. Each column carries its
// range and its count as an aria label and a title; the counts are printed over the columns when
// there are twelve bins or fewer, the peak's always. A long axis scrolls inside its box.
// Drill-down: a bucket's follow-up goes the way a typed question goes (sendTextMessage()): a typed
// Realtime turn while the voice session runs, else /text-chat; never a silent API call, so the
// conversation shows the question and the agent answers it. Same branch as a typed question with
// words; an armed photo is not spent (the follow-up is about the result on screen).
function askText2SqlFollowUp(text) {
  const question = String(text || "").trim();
  if (!question) {
    return;
  }
  clientLog("drill_down_follow_up", { length: question.length });
  if (canSendTypedRealtimeTurn()) {
    lastUserTranscript = question;
    activeUiLanguage = detectUiLanguageFromText(question);
    if (dc?.readyState === "open") {
      addRetainedContext({ type: "user", text: question });
      sendTypedRealtimeTurn(question);
    } else {
      pendingRealtimeTextTurns.push(question);
      setStatus("Connecting for voice reply", "live");
    }
    return;
  }
  sendTextChatMessage(question, { source: "drill-down" }).catch((error) =>
    clientLog("drill_down_error", { error: error.message }, "error"));
}

// A button that asks a follow-up, named for a screen reader by what the bucket shows and the
// question it asks (the same label as the links of t2s-front). The global button rule is reset on
// .t2sDrill in styles.css.
function text2SqlDrillButton(followUp, description) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "t2sDrill";
  const label = `${description}. ${followUp}`;
  button.setAttribute("aria-label", label);
  button.title = label;
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    askText2SqlFollowUp(followUp);
  });
  button.addEventListener("keydown", (event) => event.stopPropagation());
  return button;
}

// The column of a histogram or a trend: its parts in a button that asks the follow-up when the
// bucket has one (the button then carries the name), else as they were.
function appendText2SqlDrillContent(col, parts, followUp, description) {
  if (!followUp) {
    col.append(...parts);
    return;
  }
  const button = text2SqlDrillButton(followUp, description);
  button.append(...parts);
  col.removeAttribute("aria-label");
  col.append(button);
}

function renderHistogram(container, rows, columns, upstream) {
  const model = text2SqlHistogramModel(upstream?.summary_facts, activeUiLanguage);
  if (!model) {
    return renderRawTable(container, rows, columns);
  }
  const fr = t2sLang() === "fr";
  const few = model.bars.length <= 12;
  const labelEvery = few ? 1 : Math.ceil(model.bars.length / 12);
  const root = document.createElement("div");
  root.className = "t2sHisto";
  const axisName = document.createElement("div");
  axisName.className = "t2sHistoAxisName";
  axisName.textContent = text2SqlHistogramAxisName(model, activeUiLanguage);
  const plot = document.createElement("div");
  plot.className = "t2sHistoPlot";
  plot.setAttribute("role", "list");
  plot.setAttribute("aria-label", axisName.textContent);
  plot.style.minWidth = `${model.bars.length * (few ? 40 : 14)}px`;
  model.bars.forEach((bar, i) => {
    const followUp = text2SqlDrillHistogramQuestion(upstream, model, i, activeUiLanguage);
    const col = document.createElement("div");
    col.className = "t2sHistoCol";
    col.setAttribute("role", "listitem");
    const description = `${bar.range}${fr ? " : " : ": "}${bar.valueText}`;
    col.title = description;
    col.setAttribute("aria-label", description);
    const area = document.createElement("div");
    area.className = "t2sHistoArea";
    area.setAttribute("aria-hidden", "true");
    const value = document.createElement("div");
    value.className = "t2sHistoValue";
    if ((few && !bar.empty) || bar.peak) {
      value.textContent = bar.valueText;
    }
    const fill = document.createElement("div");
    fill.className = "t2sHistoFill";
    if (bar.peak) {
      fill.classList.add("isPeak");
    }
    if (bar.empty) {
      fill.classList.add("isEmpty");
    }
    fill.style.height = `${bar.pct}%`;
    area.append(value, fill);
    const label = document.createElement("div");
    label.className = "t2sHistoLabel";
    label.setAttribute("aria-hidden", "true");
    label.textContent = i % labelEvery === 0 || bar.peak ? bar.axis : "";
    appendText2SqlDrillContent(col, [area, label], followUp, description);
    plot.append(col);
  });
  const scroller = document.createElement("div");
  scroller.className = "t2sHistoScroll";
  scroller.append(plot);
  root.append(scroller, axisName);
  if (model.unbinned > 0) {
    const note = document.createElement("p");
    note.className = "t2sHistoNote";
    note.textContent = text2SqlHistogramUnbinnedText(model, activeUiLanguage);
    root.append(note);
  }
  container.append(root);
}

// Phase 2 lot C, `share-bar`: one 100% bar, a segment per part of summary_facts.share in the
// API's order, the percentage written on every segment wide enough to hold it; below, the legend
// lists every part with its swatch, its label, its number and its percentage, so nothing is read
// from the colour alone. One share alone is the part and the rest, the rest striped. A part asks
// its follow-up (drill-down): a click on its segment, or the button of its legend name (of its
// numbers when the row opens an entity sheet); never one share alone nor its rest.
// summary_facts.share.shape "pie" draws the parts as a ring (renderSharePie()) beside the same
// legend; any other shape, or none, the bar. Mirrors f_t2srep_render_share_bar() of t2s-front.
function renderShareBar(container, rows, columns, upstream) {
  const model = text2SqlShareModel(upstream, activeUiLanguage);
  if (!model) {
    return renderRawTable(container, rows, columns);
  }
  const fr = t2sLang() === "fr";
  const pie = upstream?.summary_facts?.share?.shape === "pie";
  const root = document.createElement("div");
  root.className = pie ? "t2sShare t2sSharePie" : "t2sShare";
  const bar = document.createElement("div");
  bar.className = "t2sShareBar";
  bar.setAttribute("aria-hidden", "true");
  const legend = document.createElement("ul");
  legend.className = "t2sShareLegend";
  const followUps = [];
  model.segments.forEach((segment, i) => {
    const hue = segment.rest ? "rest" : String(i % 8);
    const followUp = text2SqlDrillShareQuestion(upstream, segment, activeUiLanguage);
    followUps.push(followUp);
    const part = document.createElement("div");
    part.className = "t2sShareSeg";
    part.dataset.hue = hue;
    part.style.flexGrow = String(Math.max(segment.share, 0.0001));
    part.title = `${capitalizeFirst(segment.label)} ${segment.pctText}`;
    if (segment.share >= 0.12) {
      part.textContent = segment.pctText;
    }
    if (followUp) {
      part.classList.add("t2sDrill");
      part.addEventListener("click", () => askText2SqlFollowUp(followUp));
    }
    bar.append(part);
    const item = document.createElement("li");
    item.className = "t2sShareItem";
    const swatch = document.createElement("span");
    swatch.className = "t2sShareSwatch";
    swatch.dataset.hue = hue;
    swatch.setAttribute("aria-hidden", "true");
    const name = document.createElement("span");
    name.className = "t2sShareName";
    const numbers = document.createElement("span");
    numbers.className = "t2sShareNumbers";
    const nameText = capitalizeFirst(segment.label);
    const numbersText = segment.valueText ? `${segment.valueText} · ${segment.pctText}` : segment.pctText;
    const description = `${nameText}${fr ? " : " : ": "}${numbersText}`;
    const record = Number.isInteger(segment.index) ? (rows[segment.index]?.data || rows[segment.index]) : null;
    const opensEntity = Boolean(record && typeof record === "object" && detailRequestFromRecord(record));
    if (followUp && !opensEntity) {
      const button = text2SqlDrillButton(followUp, description);
      button.textContent = nameText;
      name.append(button);
    } else {
      name.textContent = nameText;
    }
    if (followUp && opensEntity) {
      const button = text2SqlDrillButton(followUp, description);
      button.textContent = numbersText;
      numbers.append(button);
    } else {
      numbers.textContent = numbersText;
    }
    item.append(swatch, name, numbers);
    if (record && typeof record === "object") {
      makeText2SqlRowOpenable(item, record);
    }
    legend.append(item);
  });
  root.append(pie ? renderSharePie(model, followUps) : bar, legend);
  container.append(root);
}

// The pie of a share bar asked as a pie: an SVG ring, one arc per part in the order and hues of
// the bar, from the top, clockwise. The ring is a circle of circumference 100, so an arc of share
// s is a dash of s*100. Hidden from screen readers: the legend says it all, and holds the
// focusable button of each follow-up; a click on an arc asks it too. Mirrors f_t2srep_pie_svg().
function renderSharePie(model, followUps) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "t2sPie");
  svg.setAttribute("viewBox", "0 0 42 42");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const ring = (cls) => {
    const circle = document.createElementNS(ns, "circle");
    circle.setAttribute("class", cls);
    circle.setAttribute("cx", "21");
    circle.setAttribute("cy", "21");
    circle.setAttribute("r", "15.91549");
    return circle;
  };
  svg.append(ring("t2sPieHole"));
  const count = model.segments.length;
  const round3 = (n) => Math.round(n * 1000) / 1000;
  let start = 0;
  model.segments.forEach((segment, i) => {
    const length = Math.max(0, Number(segment.share) || 0) * 100;
    const dash = count > 1 ? Math.max(length - 0.6, Math.min(length, 0.4)) : length;
    const arc = ring("t2sPieSeg");
    arc.dataset.hue = segment.rest ? "rest" : String(i % 8);
    arc.setAttribute("stroke-dasharray", `${round3(dash)} ${round3(100 - dash)}`);
    arc.setAttribute("stroke-dashoffset", String(round3(25 - start)));
    const title = document.createElementNS(ns, "title");
    title.textContent = `${capitalizeFirst(segment.label)} ${segment.pctText}`;
    arc.append(title);
    const followUp = followUps[i];
    if (followUp) {
      arc.classList.add("t2sPieLink");
      arc.addEventListener("click", () => askText2SqlFollowUp(followUp));
    }
    svg.append(arc);
    start += length;
  });
  return svg;
}

// Phase 2 lot C, `flag-list`: one row per country of summary_facts.countries, in row order: the
// flag, the name, and the count with a thin bar when the rows carry one. The flag is the emoji of
// the two regional-indicator letters of the ISO code, which Windows draws as two letters, so the
// code shows in a small badge and the emoji replaces it only where text2SqlFlagEmojiSupported()
// saw a flag drawn (class t2sFlagEmojiOk on the root element). The name is always written. A
// location row opens its sheet like a grid card.
let t2sFlagEmojiChecked = false;
function text2SqlFlagEmojiSupported() {
  if (t2sFlagEmojiChecked) {
    return document.documentElement.classList.contains("t2sFlagEmojiOk");
  }
  t2sFlagEmojiChecked = true;
  let ok = false;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 24;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.textBaseline = "top";
      ctx.font = "20px sans-serif";
      ctx.fillText("\u{1F1EB}\u{1F1F7}", 0, 0);
      const data = ctx.getImageData(0, 0, 24, 24).data;
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
        if (a > 0 && (Math.abs(r - g) > 40 || Math.abs(g - b) > 40 || Math.abs(r - b) > 40)) {
          ok = true;
          break;
        }
      }
    }
  } catch (_error) {
    ok = false;
  }
  if (ok) {
    document.documentElement.classList.add("t2sFlagEmojiOk");
  }
  return ok;
}

function buildText2SqlFlag(item) {
  const flag = document.createElement("span");
  flag.className = "t2sFlag";
  flag.setAttribute("aria-hidden", "true");
  if (item.flag) {
    const emoji = document.createElement("span");
    emoji.className = "t2sFlagEmoji";
    emoji.textContent = item.flag;
    flag.append(emoji);
  }
  const code = document.createElement("span");
  code.className = item.flag ? "t2sFlagCode" : "t2sFlagCode isAlways";
  code.textContent = item.code || "?";
  flag.append(code);
  return flag;
}

function renderFlagList(container, rows, columns, upstream) {
  const model = text2SqlFlagModel(upstream, activeUiLanguage);
  if (!model) {
    return renderRawTable(container, rows, columns);
  }
  text2SqlFlagEmojiSupported();
  const list = document.createElement("ul");
  list.className = "t2sFlags";
  model.items.forEach((item) => {
    const li = document.createElement("li");
    li.className = "t2sFlagRow";
    const name = document.createElement("span");
    name.className = "t2sFlagName";
    name.textContent = item.name;
    li.append(buildText2SqlFlag(item), name);
    if (item.valueText) {
      const body = document.createElement("span");
      body.className = "t2sFlagBody";
      const track = document.createElement("span");
      track.className = "t2sBarTrack";
      track.setAttribute("aria-hidden", "true");
      const fill = document.createElement("span");
      fill.className = "t2sBarFill";
      fill.style.width = `${item.pct}%`;
      track.append(fill);
      const value = document.createElement("span");
      value.className = "t2sFlagValue";
      value.textContent = item.valueText;
      body.append(track, value);
      li.append(body);
    }
    const record = Number.isInteger(item.index) ? (rows[item.index]?.data || rows[item.index]) : null;
    if (model.source === "locations" && record && typeof record === "object") {
      makeText2SqlRowOpenable(li, record);
    }
    list.append(li);
  });
  container.append(list);
}

// Phase 3 lot B, `map`: the countries of summary_facts.countries shaded on a world outline, no
// map library, no tile and no third-party request. The outline is static/world-110m.json
// (Natural Earth 1:110m from world-atlas 2.0.2, projected once in Equal Earth by
// tools/build-world-map.py; the same file as t2s-front), loaded on the first map and kept. The
// model (text2SqlMapModel(), pure, pinned by the check) says which country takes which shade;
// the drawing here is one SVG for the land and the shaded countries, the small countries as HTML
// dots laid over it by percentage (so a dot keeps its size at any width), a line under the map
// for the country under the finger or the pointer, the legend, the countries the map has no
// place for, and a visually hidden table. Without the outline (a failed load) the flag list.
let t2sWorldMap = null;
let t2sWorldMapPromise = null;
function loadText2SqlWorldMap() {
  if (t2sWorldMap) {
    return Promise.resolve(t2sWorldMap);
  }
  if (!t2sWorldMapPromise) {
    // The URL of app.js carries the cache key (?v=VERSION): the outline takes the same one.
    const script = document.querySelector('script[src*="app.js"]');
    const base = script ? script.src : window.location.href;
    const url = new URL("world-110m.json", base);
    url.search = new URL(base).search;
    t2sWorldMapPromise = fetch(url.toString())
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then((world) => {
        t2sWorldMap = world;
        return world;
      })
      .catch((error) => {
        t2sWorldMapPromise = null;
        throw error;
      });
  }
  return t2sWorldMapPromise;
}

const T2S_SVG_NS = "http://www.w3.org/2000/svg";

function renderMap(container, rows, columns, upstream) {
  // Phase 3 lot D: places (summary_facts.places) are pinned, not countries shaded.
  if (upstream?.summary_facts?.places) {
    return renderPlaceMap(container, rows, columns, upstream);
  }
  const root = document.createElement("div");
  root.className = "t2sMap";
  container.append(root);
  const fr = t2sLang(activeUiLanguage) === "fr";
  const draw = (world) => {
    root.replaceChildren();
    const model = world ? text2SqlMapModel(upstream, activeUiLanguage, world) : null;
    if (!model) {
      renderFlagList(root, rows, columns, upstream);
      return;
    }
    const frame = document.createElement("div");
    frame.className = "t2sMapFrame";
    // Desktop: the frame fills the width, bounded by the window height (styles.css).
    frame.style.setProperty("--t2s-map-ratio", String(model.width / model.height));
    const svg = document.createElementNS(T2S_SVG_NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${model.width} ${model.height}`);
    svg.setAttribute("class", "t2sMapSvg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", fr ? "Carte du monde" : "World map");
    const land = document.createElementNS(T2S_SVG_NS, "path");
    land.setAttribute("class", "t2sMapLand");
    land.setAttribute("d", model.land);
    svg.append(land);
    const tip = document.createElement("p");
    tip.className = "t2sMapTip";
    tip.setAttribute("aria-live", "polite");
    tip.textContent = model.hint;
    let selected = null;
    const show = (country, marks) => {
      tip.textContent = country.label;
      if (selected) {
        selected.forEach((mark) => mark.classList.remove("isSelected"));
      }
      selected = marks;
      marks.forEach((mark) => mark.classList.add("isSelected"));
    };
    const dots = [];
    model.countries.forEach((country) => {
      const marks = [];
      const tone = country.tone === null ? "t2sMapOn" : `t2sMapTone${country.tone}`;
      if (country.shape) {
        const path = document.createElementNS(T2S_SVG_NS, "path");
        path.setAttribute("class", `t2sMapCountry ${tone}`);
        path.setAttribute("d", country.shape);
        path.setAttribute("tabindex", "0");
        path.setAttribute("aria-label", country.label);
        const title = document.createElementNS(T2S_SVG_NS, "title");
        title.textContent = country.label;
        path.append(title);
        svg.append(path);
        marks.push(path);
      }
      if (country.dot) {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = `t2sMapDot ${tone}`;
        dot.style.left = `${country.dot.left}%`;
        dot.style.top = `${country.dot.top}%`;
        dot.title = country.label;
        dot.setAttribute("aria-label", country.label);
        dots.push(dot);
        marks.push(dot);
      }
      marks.forEach((mark) => {
        mark.addEventListener("pointerenter", () => show(country, marks));
        mark.addEventListener("focus", () => show(country, marks));
        mark.addEventListener("click", () => show(country, marks));
      });
    });
    frame.append(svg, ...dots);
    root.append(frame, tip);
    if (model.legend.length) {
      const legend = document.createElement("div");
      legend.className = "t2sMapLegend";
      const name = document.createElement("span");
      name.className = "t2sMapLegendTitle";
      name.textContent = model.legendTitle;
      legend.append(name);
      model.legend.forEach((step) => {
        const item = document.createElement("span");
        item.className = "t2sMapLegendItem";
        const swatch = document.createElement("span");
        swatch.className = `t2sMapSwatch t2sMapTone${step.tone}`;
        swatch.setAttribute("aria-hidden", "true");
        const text = document.createElement("span");
        text.textContent = step.text;
        item.append(swatch, text);
        legend.append(item);
      });
      root.append(legend);
    }
    if (model.offText) {
      const off = document.createElement("p");
      off.className = "t2sMapOff";
      off.textContent = model.offText;
      root.append(off);
    }
    // A table ignores the 1 px box of .srOnly, so it is wrapped in one.
    const hidden = document.createElement("div");
    hidden.className = "srOnly";
    const table = document.createElement("table");
    const head = document.createElement("tr");
    [fr ? "Pays" : "Country", model.legendTitle || (fr ? "Sur la carte" : "On the map")].forEach((text) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = text;
      head.append(th);
    });
    const thead = document.createElement("thead");
    thead.append(head);
    const tbody = document.createElement("tbody");
    model.rows.forEach((row) => {
      const tr = document.createElement("tr");
      [row.name, row.valueText || (row.onMap ? (fr ? "oui" : "yes") : (fr ? "hors carte" : "not on the map"))].forEach((text) => {
        const td = document.createElement("td");
        td.textContent = text;
        tr.append(td);
      });
      tbody.append(tr);
    });
    table.append(thead, tbody);
    hidden.append(table);
    root.append(hidden);
  };
  if (t2sWorldMap) {
    draw(t2sWorldMap);
  } else {
    const wait = document.createElement("p");
    wait.className = "t2sMapTip";
    wait.textContent = fr ? "Chargement de la carte..." : "Loading the map...";
    root.append(wait);
    loadText2SqlWorldMap().then(draw, (error) => {
      log("map outline load error", error?.message || String(error));
      draw(null);
    });
  }
}

// Phase 3 lot D, `map` with summary_facts.places: the places of the answer on the same world
// outline as lot B, cropped to a frame around them (text2SqlPlaceMapModel(), pure, pinned by the
// check; t2s-front draws the same frame and numbers). The land is one neutral SVG path; each place
// is an HTML mark laid over it by percentage (a constant size at any width): a numbered disc for a
// point, a dashed ring with a numbered badge for a country or a region, which is not a point. A
// line under the map names the mark under the finger, the pointer or the focus; then the numbered
// list, each name opening the place as its card does; the places the map has no position for; a
// visually hidden table. Without the outline (a failed load) the poster cards.
let t2sWorldLand = null;
let t2sPlaceMapZoomControl = null; // VOICE-AGENT-269, the last map of places drawn
function text2SqlWorldLand(world) {
  if (!t2sWorldLand || t2sWorldLand.world !== world) {
    const shapes = world.shapes || {};
    const d = Object.keys(shapes).sort().map((key) => shapes[key]).join("") + (world.other || "");
    t2sWorldLand = { world, d };
  }
  return t2sWorldLand.d;
}

function renderPlaceMap(container, rows, columns, upstream) {
  const root = document.createElement("div");
  root.className = "t2sMap t2sPlaceMap";
  container.append(root);
  const lang = activeUiLanguage;
  const fr = t2sLang(lang) === "fr";
  const recordAt = (index) => {
    const item = (Array.isArray(upstream?.result) ? upstream.result : rows)[index] ?? rows[index];
    const record = item?.data || item;
    return record && typeof record === "object" ? record : null;
  };
  const draw = (world) => {
    root.replaceChildren();
    const model = world ? text2SqlPlaceMapModel(upstream, lang, world) : null;
    if (!model) {
      const section = document.createElement("div");
      section.className = "search-poster-results";
      const grid = document.createElement("div");
      grid.className = "search-poster-card-grid";
      section.append(grid);
      root.append(section);
      rows.forEach((item) => {
        const record = item?.data || item;
        if (record && typeof record === "object") {
          appendText2SqlRowCard(grid, record);
        }
      });
      return;
    }
    const frame = document.createElement("div");
    frame.className = "t2sPlaceMapFrame";
    frame.style.aspectRatio = `${model.frame.width} / ${model.frame.height}`;
    frame.style.setProperty("--t2s-map-ratio", String(model.frame.width / model.frame.height));
    const svg = document.createElementNS(T2S_SVG_NS, "svg");
    svg.setAttribute("viewBox", model.viewBox);
    svg.setAttribute("class", "t2sPlaceMapSvg");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", fr ? "Carte des lieux" : "Map of the places");
    const land = document.createElementNS(T2S_SVG_NS, "path");
    land.setAttribute("class", "t2sMapLand");
    land.setAttribute("d", text2SqlWorldLand(world));
    svg.append(land);
    frame.append(svg);
    const tip = document.createElement("p");
    tip.className = "t2sMapTip";
    tip.setAttribute("aria-live", "polite");
    tip.textContent = fr ? "Touchez un numéro pour ouvrir le lieu, survolez-le pour voir son nom." : "Tap a number to open the place, hover over it to see its name.";
    const list = document.createElement("ol");
    list.className = "t2sPlaceList";
    let selected = [];
    // One button per group (several close places share one); the list keeps one line per mark.
    // VOICE-AGENT-269: the groups are redrawn at every zoom (paintMarks()), the list is not.
    const items = new Map();
    let groupButtons = [];
    const base = model.base;
    let view = null;
    let current = model;
    let dragged = false;
    const show = (group, button) => {
      tip.textContent = group.tip;
      selected.forEach((el) => el.classList.remove("isSelected"));
      selected = [button, ...group.members.map((n) => items.get(n)).filter(Boolean)];
      selected.forEach((el) => el.classList.add("isSelected"));
    };
    const zoomBar = document.createElement("div");
    zoomBar.className = "t2sMapZoom";
    const zoomButton = (text, label, action) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "t2sMapZoomButton";
      button.textContent = text;
      button.title = label;
      button.setAttribute("aria-label", label);
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        action();
      });
      zoomBar.append(button);
      return button;
    };
    let zoomTo = () => {};
    const zoomInButton = zoomButton("+", fr ? "Zoomer" : "Zoom in", () => zoomTo(text2SqlPlaceZoomStep(base, view, 1, current.points)));
    const zoomOutButton = zoomButton("−", fr ? "Dézoomer" : "Zoom out", () => zoomTo(text2SqlPlaceZoomStep(base, view, -1)));
    const resetButton = zoomButton("↺", fr ? "Revenir à la vue d'ensemble" : "Back to the whole view", () => zoomTo(null));
    frame.append(zoomBar);
    const paintMarks = () => {
      current = text2SqlPlaceMapModel(upstream, lang, world, view);
      svg.setAttribute("viewBox", current.viewBox);
      groupButtons.forEach(([, button]) => button.remove());
      groupButtons = [];
      selected.forEach((el) => el.classList.remove("isSelected"));
      selected = [];
      current.groups.forEach((group) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `t2sPlaceMark ${group.kind === "area" ? "t2sPlaceArea" : "t2sPlacePin"}${group.members.length > 1 ? " isGroup" : ""}`;
        button.style.left = `${group.left}%`;
        button.style.top = `${group.top}%`;
        button.title = group.tip;
        button.setAttribute("aria-label", group.tip);
        const number = document.createElement("span");
        number.className = "t2sPlaceNum";
        number.textContent = group.text;
        button.append(number);
        frame.insertBefore(button, zoomBar);
        groupButtons.push([group, button]);
        button.addEventListener("pointerenter", () => show(group, button));
        button.addEventListener("focus", () => show(group, button));
        button.addEventListener("click", () => {
          if (dragged) {
            return;
          }
          show(group, button);
          // A shared disc ("1+3") frames its places, so they split apart.
          if (group.members.length > 1) {
            zoomTo(text2SqlPlaceFitView(group.members.map((n) => current.points[n - 1]), base));
            return;
          }
          // A single place opens its page, as its name in the list does.
          const mark = model.marks.find((m) => m.n === group.members[0]);
          const record = mark ? recordAt(mark.index) : null;
          if (record && detailRequestFromRecord(record)) {
            showRecordDetail(record).catch((error) => {
              log("place map mark error", error.message);
            });
          }
        });
      });
      const zoomed = Boolean(view);
      zoomOutButton.disabled = !zoomed;
      resetButton.disabled = !zoomed;
      zoomInButton.disabled = zoomed && view.zoom >= text2SqlPlaceMaxZoom(base);
      frame.classList.toggle("isZoomed", zoomed);
    };
    zoomTo = (next) => {
      if (!next && !view) {
        return;
      }
      view = next;
      paintMarks();
    };
    // Drag to pan once zoomed, pinch with two fingers, Ctrl + wheel (a trackpad pinch). The
    // pointer is captured only once it moves, so a tap still reaches its mark.
    const pointers = new Map();
    let gesture = null;
    const centre = () => ({
      cx: current.frame.x + current.frame.width / 2,
      cy: current.frame.y + current.frame.height / 2,
    });
    frame.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".t2sMapZoom")) {
        return;
      }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      dragged = false;
      const points = [...pointers.values()];
      gesture = points.length === 2
        ? { kind: "pinch", distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) || 1, zoom: view?.zoom || 1, ...centre() }
        : { kind: "pan", x: event.clientX, y: event.clientY, upp: current.frame.width / Math.max(frame.clientWidth, 1), ...centre() };
    });
    frame.addEventListener("pointermove", (event) => {
      if (!pointers.has(event.pointerId) || !gesture) {
        return;
      }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (gesture.kind === "pinch" && pointers.size === 2) {
        const points = [...pointers.values()];
        const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        const zoom = Math.min(Math.max(gesture.zoom * (distance / gesture.distance), 1), text2SqlPlaceMaxZoom(base));
        dragged = true;
        zoomTo(zoom > 1 ? { zoom, cx: gesture.cx, cy: gesture.cy } : null);
      } else if (gesture.kind === "pan" && view) {
        const dx = event.clientX - gesture.x;
        const dy = event.clientY - gesture.y;
        if (!dragged && Math.hypot(dx, dy) < 4) {
          return;
        }
        if (!dragged) {
          dragged = true;
          frame.setPointerCapture?.(event.pointerId);
        }
        zoomTo({ zoom: view.zoom, cx: gesture.cx - dx * gesture.upp, cy: gesture.cy - dy * gesture.upp });
      }
    });
    const release = (event) => {
      pointers.delete(event.pointerId);
      if (!pointers.size) {
        gesture = null;
        // The click that ends a drag comes after pointerup: let it see `dragged`, then clear it.
        setTimeout(() => {
          dragged = false;
        }, 0);
      }
    };
    frame.addEventListener("pointerup", release);
    frame.addEventListener("pointercancel", release);
    frame.addEventListener("wheel", (event) => {
      if (!event.ctrlKey) {
        return;
      }
      event.preventDefault();
      const zoom = Math.min(Math.max((view?.zoom || 1) * Math.exp(-event.deltaY / 200), 1), text2SqlPlaceMaxZoom(base));
      zoomTo(zoom > 1 ? { zoom, ...centre() } : null);
    }, { passive: false });
    // The voice tool zoom_map reaches the map last drawn through this (handleZoomMapCall()).
    t2sPlaceMapZoomControl = {
      root,
      zoom(action, place) {
        if (place) {
          const found = text2SqlPlaceFindMarks(current.marks, place);
          if (!found.length) {
            return { ok: false, error: "place_not_found", places: current.marks.map((m) => m.label) };
          }
          // The place with the marks that share its disc at the whole view, so "Paris" frames
          // Paris and its neighbours rather than one point.
          const whole = text2SqlPlaceMapModel(upstream, lang, world, null);
          const wanted = new Set(found.map((m) => m.n));
          const members = new Set();
          whole.groups.filter((g) => g.members.some((n) => wanted.has(n))).forEach((g) => g.members.forEach((n) => members.add(n)));
          const first = current.points[found[0].n - 1];
          zoomTo(text2SqlPlaceFitView([...members].map((n) => current.points[n - 1]), base)
            || { zoom: Math.min(base.width / T2S_PLACE_FIT_MIN_WIDTH, text2SqlPlaceMaxZoom(base)), cx: first[0], cy: first[1] });
        } else if (action === "in") {
          zoomTo(text2SqlPlaceZoomStep(base, view, 1, current.points));
        } else if (action === "out") {
          zoomTo(text2SqlPlaceZoomStep(base, view, -1));
        } else if (action === "fit") {
          zoomTo(text2SqlPlaceFitView(current.points, base));
        } else {
          zoomTo(null);
        }
        return {
          ok: true,
          zoom: Math.round((view?.zoom || 1) * 10) / 10,
          marks_on_screen: current.groups.map((g) => g.tip),
        };
      },
    };
    paintMarks();
    const groupOf = (n) => groupButtons.find(([group]) => group.members.includes(n));
    model.marks.forEach((mark) => {
      const item = document.createElement("li");
      item.className = "t2sPlaceItem";
      const badge = document.createElement("span");
      badge.className = mark.kind === "area" ? "t2sPlaceBadge t2sPlaceArea" : "t2sPlaceBadge t2sPlacePin";
      badge.setAttribute("aria-hidden", "true");
      badge.textContent = String(mark.n);
      const record = recordAt(mark.index);
      let label;
      if (record && detailRequestFromRecord(record)) {
        label = document.createElement("button");
        label.type = "button";
        label.className = "t2sPlaceLink";
        label.addEventListener("click", () => {
          showRecordDetail(record).catch((error) => {
            log("place map link error", error.message);
          });
        });
      } else {
        label = document.createElement("span");
        label.className = "t2sPlaceName";
      }
      label.textContent = mark.label;
      const type = document.createElement("span");
      type.className = "t2sPlaceType";
      type.textContent = mark.typeText;
      const text = document.createElement("span");
      text.className = "t2sPlaceText";
      text.append(label, " ", type);
      item.append(badge, text);
      list.append(item);
      items.set(mark.n, item);
      // A list line highlights its group's mark; the line under the map names this place.
      const own = () => {
        const found = groupOf(mark.n);
        selected.forEach((el) => el.classList.remove("isSelected"));
        selected = found ? [found[1], item] : [item];
        selected.forEach((el) => el.classList.add("isSelected"));
        tip.textContent = `${mark.n}. ${mark.label} · ${mark.typeText}`;
      };
      label.addEventListener("focus", own);
      item.addEventListener("pointerenter", own);
    });
    root.append(frame, tip, list);
    if (model.offText) {
      const off = document.createElement("p");
      off.className = "t2sMapOff";
      off.textContent = model.offText;
      root.append(off);
    }
    // A table ignores the 1 px box of .srOnly, so it is wrapped in one. Every place, in row order.
    const facts = upstream.summary_facts.places;
    const lines = model.marks.map((mark) => ({ index: mark.index, cells: [mark.label, mark.typeText, fr ? "oui" : "yes"] }))
      .concat((Array.isArray(facts.unlocated) ? facts.unlocated : []).map((u) => ({
        index: u.index,
        cells: [text2SqlPlaceLabel(u.label, lang), text2SqlPlaceTypeWord(u.type, lang), text2SqlPlaceReasonText(u.reason, lang)],
      })))
      .sort((a, b) => Number(a.index) - Number(b.index));
    const hidden = document.createElement("div");
    hidden.className = "srOnly";
    const table = document.createElement("table");
    const head = document.createElement("tr");
    [fr ? "Lieu" : "Place", "Type", fr ? "Sur la carte" : "On the map"].forEach((text) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = text;
      head.append(th);
    });
    const thead = document.createElement("thead");
    thead.append(head);
    const tbody = document.createElement("tbody");
    lines.forEach((line) => {
      const tr = document.createElement("tr");
      line.cells.forEach((text) => {
        const td = document.createElement("td");
        td.textContent = text;
        tr.append(td);
      });
      tbody.append(tr);
    });
    table.append(thead, tbody);
    hidden.append(table);
    root.append(hidden);
  };
  if (t2sWorldMap) {
    draw(t2sWorldMap);
  } else {
    const wait = document.createElement("p");
    wait.className = "t2sMapTip";
    wait.textContent = fr ? "Chargement de la carte..." : "Loading the map...";
    root.append(wait);
    loadText2SqlWorldMap().then(draw, (error) => {
      log("map outline load error", error?.message || String(error));
      draw(null);
    });
  }
}

// Phase 3 lot A, `scatter`: one dot per point of summary_facts.scatter, x across and y up, no
// chart library. The grid is a small SVG stretched over the plot (its lines keep one pixel at any
// size); the dots and the tick labels are HTML laid over it by percentage, so the text keeps its
// size from a 390 px phone to a desktop. Each dot is a 24 px button around a 10 px mark, titled;
// the first tap (or focus and Enter) shows the title and both values under the plot, a second tap
// on the same dot opens the entity, as the title under the plot does. The highest point is ringed
// and shown first. A visually hidden table lists every point for a screen reader.
function renderScatter(container, rows, columns, upstream) {
  const model = text2SqlScatterModel(upstream, activeUiLanguage);
  if (!model) {
    return renderRawTable(container, rows, columns);
  }
  const fr = t2sLang() === "fr";
  const recordAt = (index) => (Number.isInteger(index) ? (rows[index]?.data || rows[index]) : null);
  const root = document.createElement("div");
  root.className = "t2sScatter";
  const yTitle = document.createElement("div");
  yTitle.className = "t2sScatterAxisTitle t2sScatterYTitle";
  yTitle.textContent = model.y.title;
  const frame = document.createElement("div");
  frame.className = "t2sScatterFrame";
  const yTicks = document.createElement("div");
  yTicks.className = "t2sScatterYTicks";
  yTicks.setAttribute("aria-hidden", "true");
  model.y.ticks.forEach((tick) => {
    const label = document.createElement("span");
    label.style.top = `${100 - tick.pos}%`;
    label.textContent = tick.text;
    yTicks.append(label);
  });
  const plot = document.createElement("div");
  plot.className = "t2sScatterPlot";
  plot.setAttribute("role", "group");
  plot.setAttribute("aria-label", `${model.x.title} / ${model.y.title}`);
  const svgNs = "http://www.w3.org/2000/svg";
  const grid = document.createElementNS(svgNs, "svg");
  grid.setAttribute("class", "t2sScatterGrid");
  grid.setAttribute("viewBox", "0 0 100 100");
  grid.setAttribute("preserveAspectRatio", "none");
  grid.setAttribute("aria-hidden", "true");
  const line = (x1, y1, x2, y2, cls) => {
    const l = document.createElementNS(svgNs, "line");
    l.setAttribute("x1", x1);
    l.setAttribute("y1", y1);
    l.setAttribute("x2", x2);
    l.setAttribute("y2", y2);
    l.setAttribute("class", cls);
    l.setAttribute("vector-effect", "non-scaling-stroke");
    grid.append(l);
  };
  model.x.ticks.forEach((tick) => line(tick.pos, 0, tick.pos, 100, "t2sScatterGridLine"));
  model.y.ticks.forEach((tick) => line(0, 100 - tick.pos, 100, 100 - tick.pos, "t2sScatterGridLine"));
  line(0, 100, 100, 100, "t2sScatterAxisLine");
  line(0, 0, 0, 100, "t2sScatterAxisLine");
  plot.append(grid);
  const detail = document.createElement("div");
  detail.className = "t2sScatterDetail";
  detail.setAttribute("aria-live", "polite");
  const dots = [];
  let selected = -1;
  const showDetail = (i) => {
    const point = model.points[i];
    const record = recordAt(point.index);
    detail.replaceChildren();
    const spec = record && typeof record === "object" ? cardSpecFromRecord(record) : null;
    if (spec?.imageUrl) {
      const img = document.createElement("img");
      img.className = "t2sScatterPoster";
      img.src = spec.imageUrl;
      img.alt = "";
      img.loading = "lazy";
      detail.append(img);
    }
    const text = document.createElement("div");
    text.className = "t2sScatterDetailText";
    const title = document.createElement("div");
    title.className = "t2sScatterDetailTitle";
    title.textContent = point.label;
    if (record && typeof record === "object") {
      makeText2SqlRowOpenable(title, record);
    }
    const values = document.createElement("div");
    values.className = "t2sScatterDetailValues";
    values.textContent = point.values;
    text.append(title, values);
    detail.append(text);
  };
  const select = (i) => {
    if (selected >= 0 && dots[selected]) {
      dots[selected].classList.remove("isSelected");
      dots[selected].setAttribute("aria-pressed", "false");
    }
    selected = i;
    dots[i].classList.add("isSelected");
    dots[i].setAttribute("aria-pressed", "true");
    showDetail(i);
  };
  model.points.forEach((point, i) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = point.highest ? "t2sScatterDot isHighest" : "t2sScatterDot";
    dot.style.left = `${point.left}%`;
    dot.style.top = `${point.top}%`;
    dot.title = point.aria;
    dot.setAttribute("aria-label", point.aria);
    dot.setAttribute("aria-pressed", "false");
    dot.addEventListener("click", () => {
      const record = recordAt(point.index);
      if (selected === i && record && typeof record === "object" && detailRequestFromRecord(record)) {
        showRecordDetail(record).catch((error) => {
          log("scatter point open error", error.message);
        });
        return;
      }
      select(i);
    });
    dots.push(dot);
    plot.append(dot);
  });
  const corner = document.createElement("div");
  corner.className = "t2sScatterCorner";
  const xTicks = document.createElement("div");
  xTicks.className = "t2sScatterXTicks";
  xTicks.setAttribute("aria-hidden", "true");
  model.x.ticks.forEach((tick) => {
    const label = document.createElement("span");
    label.style.left = `${tick.pos}%`;
    label.textContent = tick.text;
    xTicks.append(label);
  });
  frame.append(yTicks, plot, corner, xTicks);
  const xTitle = document.createElement("div");
  xTitle.className = "t2sScatterAxisTitle t2sScatterXTitle";
  xTitle.textContent = model.x.title;
  // A table ignores the 1 px box of .srOnly, so it is wrapped in one.
  const hidden = document.createElement("div");
  hidden.className = "srOnly";
  const table = document.createElement("table");
  const caption = document.createElement("caption");
  caption.textContent = `${model.x.title} / ${model.y.title}`;
  const head = document.createElement("tr");
  [fr ? "Titre" : "Title", model.x.title, model.y.title].forEach((text) => {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = text;
    head.append(th);
  });
  const thead = document.createElement("thead");
  thead.append(head);
  const tbody = document.createElement("tbody");
  model.points.forEach((point) => {
    const tr = document.createElement("tr");
    [point.label, point.xText, point.yText].forEach((text) => {
      const td = document.createElement("td");
      td.textContent = text;
      tr.append(td);
    });
    tbody.append(tr);
  });
  table.append(caption, thead, tbody);
  hidden.append(table);
  root.append(yTitle, frame, xTitle, detail, hidden);
  container.append(root);
  select(model.highlight);
}

// Phase 3 lot C, `hierarchy`: the rows under their groups, read from summary_facts.hierarchy (the
// API finds the groups; the front never regroups the rows). Real headings and lists, no script
// and no collapsing: one section per outer group with its name and count, a third level as
// nested sections, the leaves as compact rows (a small poster or face only when the leaf is the
// row's own entity, never the poster of its collection), each opening its sheet like a card; a
// group with an id the detail tools know opens its own sheet from its name. The model
// (text2SqlHierarchyModel(), pure, pinned by the check) and the markup are t2s-front's.
function renderHierarchy(container, rows, columns, upstream) {
  const model = text2SqlHierarchyModel(upstream, activeUiLanguage);
  if (!model) {
    return renderRawTable(container, rows, columns);
  }
  const root = document.createElement("div");
  root.className = "t2sHier";
  const heading = (group, level) => {
    const head = document.createElement(level === 0 ? "h3" : "h4");
    head.className = "t2sHierHead";
    const name = document.createElement("span");
    name.className = group.unnamed ? "t2sHierName isUnnamed" : "t2sHierName";
    name.textContent = group.name;
    if (group.record) {
      makeText2SqlRowOpenable(name, group.record);
    }
    const count = document.createElement("span");
    count.className = "t2sHierCount";
    count.textContent = String(group.count);
    head.append(name, " ", count);
    return head;
  };
  const leafList = (leaves) => {
    const list = document.createElement("ul");
    list.className = "t2sHierLeaves";
    leaves.forEach((leaf) => {
      const item = document.createElement("li");
      item.className = "t2sHierLeaf";
      const spec = cardSpecFromRecord(leaf.record);
      const title = leaf.title || spec?.title || "";
      if (model.image) {
        if (spec?.imageUrl) {
          const img = document.createElement("img");
          img.className = "t2sHierThumb";
          img.src = spec.imageUrl;
          img.alt = "";
          img.loading = "lazy";
          item.append(img);
        } else {
          const empty = document.createElement("span");
          empty.className = "t2sHierThumb isEmpty";
          empty.setAttribute("aria-hidden", "true");
          item.append(empty);
        }
      }
      const text = document.createElement("span");
      text.className = "t2sHierText";
      const name = document.createElement("span");
      name.className = "t2sHierTitle";
      name.textContent = title;
      text.append(name);
      if (leaf.year) {
        const sub = document.createElement("span");
        sub.className = "t2sHierSub";
        sub.textContent = leaf.year;
        text.append(sub);
      }
      item.append(text);
      makeText2SqlRowOpenable(item, leaf.record);
      if (item.getAttribute("role") === "button") {
        item.setAttribute("aria-label", leaf.year ? `${title}, ${leaf.year}` : title);
      }
      list.append(item);
    });
    return list;
  };
  const section = (group, level) => {
    const box = document.createElement("section");
    box.className = level === 0 ? "t2sHierGroup" : "t2sHierGroup t2sHierInner";
    box.append(heading(group, level));
    if (group.groups.length) {
      group.groups.forEach((sub) => box.append(section(sub, level + 1)));
    } else {
      box.append(leafList(group.leaves));
    }
    return box;
  };
  model.groups.forEach((group) => root.append(section(group, 0)));
  container.append(root);
}

// Phase 3 lot E, `chain`: works joined by remake and adaptation links, read from
// summary_facts.chain (the API's lineage walk; the front never rebuilds the graph from the rows).
// An ordered list of generations, oldest first, each a list of cards stacked as siblings (a fork:
// one source, several works); left to right on a desktop, top to bottom on a phone, an arrow
// between generations. Each card names its links ("Remake of ...", "Adapted from ...") and opens
// its sheet like a card; the work asked about is outlined and badged. The model
// (text2SqlChainModel(), pure, pinned by the check) and the markup are t2s-front's.
function renderChain(container, rows, columns, upstream) {
  const model = text2SqlChainModel(upstream, activeUiLanguage);
  if (!model) {
    return renderRawTable(container, rows, columns);
  }
  const fr = t2sLang(activeUiLanguage) === "fr";
  const root = document.createElement("ol");
  root.className = "t2sChain";
  model.generations.forEach((generation, depth) => {
    const gen = document.createElement("li");
    gen.className = "t2sChainGen";
    if (depth > 0) {
      const arrow = document.createElement("span");
      arrow.className = "t2sChainArrow";
      arrow.setAttribute("aria-hidden", "true");
      gen.append(arrow);
    }
    const works = document.createElement("ul");
    works.className = "t2sChainWorks";
    generation.forEach((card) => {
      const item = document.createElement("li");
      item.className = card.anchor ? "t2sChainWork isAnchor" : "t2sChainWork";
      const spec = cardSpecFromRecord(card.record);
      if (spec?.imageUrl) {
        const img = document.createElement("img");
        img.className = "t2sChainThumb";
        img.src = spec.imageUrl;
        img.alt = "";
        img.loading = "lazy";
        item.append(img);
      } else {
        const empty = document.createElement("span");
        empty.className = "t2sChainThumb isEmpty";
        empty.setAttribute("aria-hidden", "true");
        item.append(empty);
      }
      const text = document.createElement("span");
      text.className = "t2sChainText";
      const badges = document.createElement("span");
      badges.className = "t2sChainBadges";
      const badge = document.createElement("span");
      badge.className = "t2sChainBadge";
      badge.textContent = card.badge;
      badges.append(badge);
      if (card.anchor) {
        const start = document.createElement("span");
        start.className = "t2sChainBadge isAnchor";
        start.textContent = fr ? "Point de départ" : "Starting point";
        badges.append(start);
      }
      const title = document.createElement("span");
      title.className = "t2sChainTitle";
      title.textContent = card.title;
      text.append(badges, title);
      if (card.year) {
        const year = document.createElement("span");
        year.className = "t2sChainYear";
        year.textContent = card.year;
        text.append(year);
      }
      if (card.links.length) {
        const links = document.createElement("ul");
        links.className = "t2sChainLinks";
        card.links.forEach((link) => {
          const line = document.createElement("li");
          line.className = link.cycle ? "t2sChainLink isCycle" : "t2sChainLink";
          line.textContent = link.text;
          links.append(line);
        });
        text.append(links);
      }
      item.append(text);
      makeText2SqlRowOpenable(item, card.record);
      if (item.getAttribute("role") === "button") {
        item.setAttribute("aria-label", card.year ? `${card.title}, ${card.year}` : card.title);
      }
      works.append(item);
    });
    gen.append(works);
    root.append(gen);
  });
  container.append(root);
}

function renderRawTable(container, rows, columns) {
  const records = rows.map((item) => item?.data || item).filter((r) => r && typeof r === "object");
  if (!records.length) {
    return;
  }
  const keys = columns.length
    ? columns.map((c) => c.name)
    : Array.from(records.reduce((set, r) => {
        Object.keys(r).forEach((k) => set.add(k));
        return set;
      }, new Set()));
  // VOICE-AGENT-251: the title cells open the entity's detail sheet, like a card.
  const links = text2SqlTableLinks(columns, keys);
  const linkByLabel = new Map(links.map((link) => [link.label, link]));
  const metricNames = new Set(columns.filter((c) => c.role === "metric").map((c) => c.name));
  // The gender column of a split by gender shows the word of each code, as the bars do.
  const genderColumn = text2SqlGenderColumn(columns);
  const unitByName = {};
  columns.forEach((c) => {
    // A date column (BIRTH_YEAR, DEATH_YEAR) is shown as is: the API typed a calendar year
    // "years" and the table printed "1,899 years" (2026-11-08).
    unitByName[c.name] = c.role === "date" ? null : c.unit;
  });
  const wrap = document.createElement("div");
  wrap.className = "t2sTableWrap";
  const table = document.createElement("table");
  table.className = "t2sTable";
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  keys.forEach((k) => {
    const th = document.createElement("th");
    th.textContent = prettyLabel(k);
    headRow.append(th);
  });
  thead.append(headRow);
  const tbody = document.createElement("tbody");
  records.forEach((r) => {
    const tr = document.createElement("tr");
    keys.forEach((k) => {
      const td = document.createElement("td");
      const unit = unitByName[k];
      // A metric without a unit (IMDB_VOTES) gets the neutral number format (1,234,567), as the
      // contract says; ids, years and codes stay as they are (2026-11-08).
      const text = unit || metricNames.has(k)
        ? formatMetric(r[k], unit)
        : r[k] == null ? "" : (k === genderColumn && capitalizeFirst(text2SqlGenderWord(k, r[k]))) || String(r[k]);
      const target = linkByLabel.has(k) ? text2SqlTableLinkRecord(r, linkByLabel.get(k)) : null;
      if (target) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "t2sTableLink";
        button.textContent = text;
        button.addEventListener("click", () => {
          showRecordDetail(target).catch((error) => {
            log("table link click error", error.message);
          });
        });
        td.append(button);
      } else {
        td.textContent = text;
      }
      tr.append(td);
    });
    tbody.append(tr);
  });
  table.append(thead, tbody);
  wrap.append(table);
  container.append(wrap);
}

// VOICE-AGENT-246 / -247 / -248 (FASTAPI-TEXT2SQL-354): value cards, the numbered poster row,
// the override chips drawn from `representation_options`, and the summary line built from
// `summary_facts`. Every one of these fields is optional: an API without -354, or a front state
// cached before it, carries none of them, and the result is then drawn exactly as before (no
// chips, no caption, the renderer chooseText2SqlRepresentation() picks). The pure functions
// below (no DOM) are pinned by tools/check-result-representations.mjs.
// VOICE-AGENT-249: `timeline`, `sequence-strip` and `trend-columns` (FASTAPI-TEXT2SQL phase 2
// lot A) joined the list; before that an API sending them fell back to the front's own chooser.
// Phase 2 lot B: `compare-cards`, `fact-card` and `verdict` joined them on 2026-11-11, and phase 2
// lot C `histogram`, `share-bar` and `flag-list` the same day; phase 3 lot A `scatter` on 2026-11-12,
// lot B `map` and lot C `hierarchy` the same day, lot E `chain` too. `cover-flow` (the card
// grid's cards as a poster carousel) on 2026-11-14.
const T2S_KNOWN_REPRESENTATIONS = [
  "entity-page", "card-grid", "value-cards", "number-card", "stat-strip", "ranked-bars", "table",
  "timeline", "sequence-strip", "trend-columns", "compare-cards", "fact-card", "verdict",
  "histogram", "share-bar", "flag-list", "scatter", "map", "hierarchy", "chain", "cover-flow",
];
// Chips only where switching means something: several entity rows, or a table of them. An
// entity page and a one-row number keep their single form (VOICE-AGENT-247), even though the
// API lists `table` beside them.
// A fact card and a verdict stand on a one-row shape, yet they get chips: the API lists them
// first over that shape's own options, and their `table` (or poster grid) is a real alternative.
// The entity page and the number card beside them stay out of the chips, as before.
// One share alone (phase 2 lot C) stands on a one-row shape too: its chips are the bar and the table.
const T2S_SWITCHABLE_REPRESENTATIONS = [
  "card-grid", "value-cards", "ranked-bars", "table", "timeline", "sequence-strip", "trend-columns",
  "compare-cards", "fact-card", "verdict", "histogram", "share-bar", "flag-list", "scatter", "map", "hierarchy",
  "chain", "cover-flow",
];
// The two forms that ARE the answer to the question (a yes or no, the one value asked for): a
// remembered chip choice from an earlier list never replaces them; a chip on this result still does.
const T2S_ANSWER_REPRESENTATIONS = ["fact-card", "verdict"];
const T2S_GRID_REPRESENTATIONS = ["card-grid", "value-cards"];
const T2S_REPRESENTATION_LABELS = {
  "card-grid": ["Posters", "Affiches"],
  "value-cards": ["Values", "Valeurs"],
  "ranked-bars": ["Ranking", "Classement"],
  table: ["Table", "Tableau"],
  timeline: ["Timeline", "Frise"],
  "sequence-strip": ["In order", "Dans l'ordre"],
  "trend-columns": ["Columns", "Colonnes"],
  "compare-cards": ["Side by side", "Côte à côte"],
  "fact-card": ["Fact", "Fait"],
  verdict: ["Yes / No", "Oui / Non"],
  histogram: ["Histogram", "Histogramme"],
  "share-bar": ["Shares", "Parts"],
  "flag-list": ["Flags", "Drapeaux"],
  scatter: ["Scatter", "Nuage de points"],
  map: ["Map", "Carte"],
  hierarchy: ["Groups", "Groupes"],
  chain: ["Lineage", "Filiation"],
  "cover-flow": ["Cover flow", "Défilement"],
};
// Column names the summary line and the value cards name in words. Anything else falls back to
// prettyLabel() of the column name, in lower case.
const T2S_METRIC_LABELS = {
  RUNTIME: ["runtime", "durée"],
  TOTAL_RUNTIME: ["total runtime", "durée totale"],
  BUDGET: ["budget", "budget"],
  REVENUE: ["revenue", "recettes"],
  PROFIT: ["profit", "bénéfice"],
  IMDB_RATING: ["IMDb rating", "note IMDb"],
  IMDB_RATING_WEIGHTED: ["weighted IMDb rating", "note IMDb pondérée"],
  IMDB_VOTES: ["IMDb votes", "votes IMDb"],
  VOTE_AVERAGE: ["TMDb rating", "note TMDb"],
  VOTE_COUNT: ["TMDb votes", "votes TMDb"],
  POPULARITY: ["popularity", "popularité"],
  BIRTH_YEAR: ["birth year", "année de naissance"],
  DEATH_YEAR: ["death year", "année de décès"],
  AGE: ["age", "âge"],
  FILM_COUNT: ["number of films", "nombre de films"],
  MOVIE_COUNT: ["number of films", "nombre de films"],
  SERIE_COUNT: ["number of series", "nombre de séries"],
  NUMBER_OF_SEASONS: ["seasons", "saisons"],
  NUMBER_OF_EPISODES: ["episodes", "épisodes"],
  DAT_RELEASE: ["release date", "date de sortie"],
  DAT_FIRST_AIR: ["first aired", "première diffusion"],
  DAT_LAST_AIR: ["last aired", "dernière diffusion"],
};
const T2S_COUNT_WORDS = {
  en: ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"],
  fr: ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze"],
};
// [EN plural, EN singular, FR plural, FR singular, FR gender]
const T2S_ROW_NOUNS = {
  films: ["films", "film", "films", "film", "m"],
  series: ["series", "series", "séries", "série", "f"],
  people: ["people", "person", "personnes", "personne", "f"],
  titles: ["titles", "title", "titres", "titre", "m"],
  results: ["results", "result", "résultats", "résultat", "m"],
};

// The user's chip choice, kept for the conversation (reset by startNewConversation) and applied
// to every later result whose chips offer it.
let t2sPreferredRepresentation = "";
// The result on screen when it was drawn from the hint: {upstream, rows, rep, chips, body,
// chipsBar, caption, lang, hasMore}. Lets a chip re-render the rows locally, with no API call.
let t2sView = null;
// The value columns of the value cards being drawn, read by appendText2SqlRowCard() so a page
// appended by Load more gets its values too.
let activeValueColumns = [];

function t2sLang(lang) {
  return normalizeUiLanguage(lang || activeUiLanguage) === "fr" ? "fr" : "en";
}

function text2SqlRepresentationOptions(upstream) {
  const raw = Array.isArray(upstream?.representation_options) ? upstream.representation_options : [];
  const seen = new Set();
  return raw
    .map((value) => String(value || "").trim())
    .filter((value) => {
      if (!T2S_KNOWN_REPRESENTATIONS.includes(value) || seen.has(value)) {
        return false;
      }
      seen.add(value);
      return true;
    });
}

// The chips to offer: the switchable options, in the API's order, when the default is itself
// switchable and at least two remain. Empty on an older API (no options) and on one-form shapes.
function text2SqlChipOptions(upstream) {
  const fallback = String(upstream?.representation || "").trim();
  if (!T2S_SWITCHABLE_REPRESENTATIONS.includes(fallback)) {
    return [];
  }
  // An empty result (the No of a verdict) has nothing another form could show.
  if (Array.isArray(upstream?.result) && !upstream.result.length) {
    return [];
  }
  const chips =text2SqlRepresentationOptions(upstream).filter((rep) => T2S_SWITCHABLE_REPRESENTATIONS.includes(rep));
  return chips.length >= 2 && chips.includes(fallback) ? chips : [];
}

// The representation to draw: the user's earlier chip choice when this result offers it, else
// the API's default. "Shape decides, intent disambiguates, the user has the last word."
// A form named in the new question ("on a map", "plot X against Y", "grouped by", "as a
// lineage": the API's `intent.requested_view`) is the user's latest word and beats the
// remembered chip. Without this, a "switch to cover flow" early in a conversation kept drawing
// every later map, scatter and group as a carousel, since the API offers `cover-flow` beside
// any result with pictures (James Bond replay of 2026-12-23, five asks in a row).
function resolveText2SqlRepresentation(upstream, preferred = t2sPreferredRepresentation) {
  const fallback = String(upstream?.representation || "").trim();
  if (T2S_ANSWER_REPRESENTATIONS.includes(fallback)) {
    return fallback;
  }
  if (String(upstream?.intent?.requested_view || "").trim()) {
    return fallback;
  }
  if (preferred && text2SqlChipOptions(upstream).includes(preferred)) {
    return preferred;
  }
  return fallback;
}

function text2SqlRepresentationLabel(rep, lang) {
  const entry = T2S_REPRESENTATION_LABELS[rep];
  if (!entry) {
    return prettyLabel(rep);
  }
  return t2sLang(lang) === "fr" ? entry[1] : entry[0];
}

function text2SqlMetricLabel(name, lang) {
  const entry = T2S_METRIC_LABELS[String(name || "").toUpperCase()];
  if (entry) {
    return t2sLang(lang) === "fr" ? entry[1] : entry[0];
  }
  return prettyLabel(name).toLowerCase();
}

function capitalizeFirst(text) {
  const value = String(text || "");
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

// The quantity each value card shows (FASTAPI-TEXT2SQL-354): the first `focus` column, else the
// ordered metric, else the first metric. A comparison may name two quantities (budget and
// revenue), so on `intent.task == compare` every focus column is kept, up to three, except a
// variant of another one (IMDB_RATING_WEIGHTED beside IMDB_RATING says the same thing twice).
function text2SqlValueColumns(columns, intent) {
  const list = Array.isArray(columns) ? columns.filter((c) => c && c.name) : [];
  const focus = list.filter((c) => c.focus && (c.role === "metric" || c.role === "date"));
  if (focus.length) {
    if (String(intent?.task || "") !== "compare") {
      return [focus[0]];
    }
    // A union of films and series aliases the release date as DAT_FIRST_AIR and repeats it as
    // DAT_LAST_AIR: the first date of the span is kept, the last one dropped.
    const union = focus.some((c) => c.name === "DAT_FIRST_AIR");
    return focus
      .filter((c) => !focus.some((other) => other !== c && String(c.name).startsWith(`${other.name}_`)))
      .filter((c) => !(union && c.name === "DAT_LAST_AIR"))
      .slice(0, 3);
  }
  const metrics = list.filter((c) => c.role === "metric");
  const pick = metrics.find((c) => c.ordered) || metrics[0];
  return pick ? [pick] : [];
}

function formatHoursMinutes(value) {
  const total = Math.round(Number(value));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}

// A value under a poster: short, so "2 h 18" rather than the number card's "138 min · 2 h 18",
// and "$150M" rather than "$150,000,000". A missing value shows nothing, and so does a zero that
// can only mean "unknown" (a runtime, a budget, a rating); a count, a ratio or a percentage of zero
// is real. A date column carries a year (BIRTH_YEAR) or a date, never a duration, whatever its unit
// says.
function formatCardValue(value, column, lang = "") {
  if (value === null || value === undefined || String(value).trim() === "") {
    return "";
  }
  const unit = column?.unit || null;
  const number = Number(value);
  if (column?.role === "date") {
    if (Number.isFinite(number)) {
      return number ? String(Math.trunc(number)) : "";
    }
    return formatDate(value);
  }
  if (!Number.isFinite(number)) {
    return String(value);
  }
  if (number === 0 && unit !== "count" && unit !== "ratio" && unit !== "percent" && unit !== "years") {
    return "";
  }
  if (unit === "minutes") {
    return formatHoursMinutes(number);
  }
  if (unit === "usd" && number > 0) {
    return formatMoney(number);
  }
  return formatMetric(number, unit, lang);
}

// The same value, said aloud: units spelled out, never "min", "h" or "$150M" (VOICE-AGENT-248).
function spokenMetricValue(value, unit, lang) {
  const fr = t2sLang(lang) === "fr";
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return String(value ?? "");
  }
  const decimal = (n, digits) =>
    new Intl.NumberFormat(fr ? "fr-FR" : "en-US", { maximumFractionDigits: digits }).format(n);
  if (unit === "minutes") {
    const total = Math.round(number);
    const h = Math.floor(total / 60);
    const m = total % 60;
    const parts = [];
    if (h) {
      parts.push(fr ? `${h} heure${h > 1 ? "s" : ""}` : `${h} hour${h > 1 ? "s" : ""}`);
    }
    if (m || !h) {
      parts.push(`${m} minute${m > 1 ? "s" : ""}`);
    }
    return parts.join(" ");
  }
  if (unit === "usd") {
    const amount = Math.abs(number);
    let text;
    if (amount >= 1e9) {
      const n = amount / 1e9;
      text = fr ? `${decimal(n, 1)} milliard${n >= 2 ? "s" : ""} de dollars` : `${decimal(n, 1)} billion dollars`;
    } else if (amount >= 1e6) {
      const n = amount / 1e6;
      text = fr ? `${decimal(n, 1)} million${n >= 2 ? "s" : ""} de dollars` : `${decimal(n, 1)} million dollars`;
    } else {
      text = `${decimal(Math.round(amount), 0)} dollars`;
    }
    return number < 0 ? `${fr ? "moins" : "minus"} ${text}` : text;
  }
  if (unit === "years") {
    const n = decimal(number, 1);
    return fr ? `${n} ${Math.abs(number) < 2 ? "an" : "ans"}` : `${n} ${number === 1 ? "year" : "years"}`;
  }
  if (unit === "percent") {
    return text2SqlPercentValueText(number, lang, true);
  }
  return decimal(number, Number.isInteger(number) ? 0 : 2);
}

// What the rows are, for the sentence: the entity column says it. ID_CONTENT mixes films and
// series, so its rows' CONTENT_TYPE decides.
function text2SqlRowNounKey(columns, rows) {
  const entity = (Array.isArray(columns) ? columns : []).find((c) => c && c.role === "entity_id");
  const name = String(entity?.name || "").toUpperCase();
  if (name === "ID_MOVIE") {
    return "films";
  }
  if (name === "ID_SERIE") {
    return "series";
  }
  if (name === "ID_PERSON") {
    return "people";
  }
  if (name === "ID_CONTENT") {
    const types = new Set(
      (Array.isArray(rows) ? rows : [])
        .map((item) => String((item?.data || item)?.CONTENT_TYPE || "").toLowerCase())
        .filter(Boolean)
    );
    if (types.size === 1 && types.has("movie")) {
      return "films";
    }
    if (types.size === 1 && types.has("serie")) {
      return "series";
    }
    return "titles";
  }
  return "results";
}

function text2SqlCountWord(count, gender, lang) {
  const fr = t2sLang(lang) === "fr";
  if (count === 1 && fr) {
    return gender === "f" ? "une" : "un";
  }
  const words = T2S_COUNT_WORDS[fr ? "fr" : "en"];
  return count >= 0 && count < words.length ? words[count] : String(count);
}

// A superlative that reads naturally for the value column, or "" for the neutral form
// ("X leads with V"). French agrees with the noun of the rows.
function text2SqlSuperlative(column, unit, isMax, gender, lang) {
  const fr = t2sLang(lang) === "fr";
  const f = gender === "f";
  const name = String(column || "").toUpperCase();
  if (unit === "minutes") {
    if (fr) {
      return isMax ? (f ? "la plus longue" : "le plus long") : (f ? "la plus courte" : "le plus court");
    }
    return isMax ? "the longest" : "the shortest";
  }
  if (name === "BUDGET") {
    if (fr) {
      return isMax ? (f ? "la plus chère" : "le plus cher") : (f ? "la moins chère" : "le moins cher");
    }
    return isMax ? "the most expensive" : "the least expensive";
  }
  if (name === "REVENUE" && isMax) {
    return fr ? "le plus gros succès en salles" : "the highest-grossing";
  }
  if (["IMDB_RATING", "IMDB_RATING_WEIGHTED", "VOTE_AVERAGE"].includes(name)) {
    if (fr) {
      return isMax ? (f ? "la mieux notée" : "le mieux noté") : (f ? "la moins bien notée" : "le moins bien noté");
    }
    return isMax ? "the best rated" : "the lowest rated";
  }
  return "";
}

// VOICE-AGENT-248: one sentence from `summary_facts`, in the UI language: the count, the order,
// one extremum. "Eight films in collection order; the longest is Order of the Phoenix, 2 h 18."
// `spoken` spells the units out for the voice model; the caption keeps the short display form.
// `total` is always null in phase 1, so a ranking or a page with more behind it says "the
// first N", never a total (decision of 2026-10-31). Empty when there is nothing to say: no
// facts (an older API), no rows, or a one-item form (entity page, number card, stat strip) whose
// screen already says it all.
function text2SqlSummaryLine(upstream, { rep = "", lang = "", spoken = false, hasMore = false } = {}) {
  const facts = upstream?.summary_facts;
  if (!facts || typeof facts !== "object") {
    return "";
  }
  // Cover flow: the card grid's cards in a carousel, so the card grid's sentence word for word.
  const asked = rep || String(upstream?.representation || "");
  const shown = asked === "cover-flow" ? "card-grid" : asked;
  // Phase 2 lot B: a verdict speaks even with no row (its No), so it is answered before the count
  // test; compare cards and the fact card say their own sentence too.
  if (shown === "verdict") {
    return text2SqlVerdictSummary(upstream, { lang, spoken, hasMore });
  }
  const count = Number(facts.count);
  if (!Number.isInteger(count) || count < 1) {
    return "";
  }
  if (shown === "compare-cards") {
    return text2SqlCompareSummary(upstream, { lang, spoken });
  }
  if (shown === "fact-card") {
    return text2SqlFactSummary(upstream, { lang, spoken });
  }
  // Phase 2 lot C: one share stands on one row, so these come before the one-item forms.
  if (shown === "histogram") {
    return text2SqlHistogramSummary(upstream, { lang, spoken });
  }
  if (shown === "share-bar") {
    return text2SqlShareSummary(upstream, { lang, spoken });
  }
  if (shown === "flag-list") {
    return text2SqlFlagSummary(upstream, { lang, spoken, hasMore });
  }
  // Phase 3 lot A.
  if (shown === "scatter") {
    return text2SqlScatterSummary(upstream, { lang, spoken, hasMore });
  }
  // Phase 3 lot B: the flag-list sentence, placed on the map. Phase 3 lot D: the map of places
  // (summary_facts.places) says its own; with no place located, the generic sentence below.
  if (shown === "map") {
    if (!facts.places) {
      return text2SqlFlagSummary(upstream, { lang, spoken, hasMore, onMap: true });
    }
    const placesLine = text2SqlPlaceMapSummary(upstream, { lang });
    if (placesLine) {
      return placesLine;
    }
  }
  // Phase 3 lot C.
  if (shown === "hierarchy") {
    return text2SqlHierarchySummary(upstream, { lang, spoken, hasMore });
  }
  // Phase 3 lot E.
  if (shown === "chain") {
    return text2SqlChainSummary(upstream, { lang });
  }
  if (["entity-page", "number-card", "stat-strip"].includes(shown)) {
    return "";
  }
  const language = t2sLang(lang);
  const fr = language === "fr";
  const columns = text2SqlResultColumns(upstream);
  const nounEntry = T2S_ROW_NOUNS[text2SqlRowNounKey(columns, upstream?.result)];
  const gender = nounEntry[4];
  const noun = fr ? nounEntry[count === 1 ? 3 : 2] : nounEntry[count === 1 ? 1 : 0];
  const order = String(facts.order || "");
  const direction = String(facts.order_direction || "").toLowerCase();
  const task = String(upstream?.intent?.task || "");
  const metricOrder = Boolean(order) && order !== "collection" && order !== "date";
  const ranking = metricOrder && (shown === "ranked-bars" || task === "rank");

  let lead;
  if (ranking || hasMore) {
    const n = count <= 12 && count > 1 ? text2SqlCountWord(count, gender, language) : String(count);
    if (fr) {
      const first = count === 1 ? (gender === "f" ? "la première" : "le premier") : gender === "f" ? "premières" : "premiers";
      lead = count === 1 ? `${first} ${noun}` : `les ${n} ${first} ${noun}`;
    } else {
      lead = count === 1 ? `the first ${noun}` : `the first ${n} ${noun}`;
    }
  } else {
    lead = `${text2SqlCountWord(count, gender, language)} ${noun}`;
  }

  let orderPhrase = "";
  if (ranking) {
    orderPhrase = `${fr ? "par" : "by"} ${text2SqlMetricLabel(order, language)}`;
  } else if (order === "collection") {
    orderPhrase = fr ? "dans l'ordre de la collection" : "in collection order";
  } else if (order === "date") {
    orderPhrase = direction === "desc"
      ? (fr ? "du plus récent au plus ancien" : "most recent first")
      : (fr ? "dans l'ordre chronologique" : "in chronological order");
  }

  let tail = "";
  const top = facts.top;
  if (top && typeof top === "object" && String(top.label || "").trim() && top.value !== null && top.value !== undefined && String(top.value).trim() !== "") {
    const unit = facts.unit || null;
    const label = String(top.label).trim();
    // top.label is the raw cell: on a split by gender it is the code (2), named here as on the
    // bars, and the sentence takes the plural ("men lead", "les hommes arrivent en tête").
    const labelColumn = facts.share?.label_column || columns.find((c) => c && c.role === "label")?.name || text2SqlGenderColumn(columns);
    const genderWord = text2SqlGenderWord(labelColumn, top.label, language);
    const genderPlural = genderWord && fr && !/s$/.test(genderWord) ? `${genderWord}s` : genderWord;
    const valueText = spoken
      ? spokenMetricValue(top.value, unit, language)
      : formatCardValue(top.value, { unit, role: "metric" }, language);
    if (valueText) {
      const isMax = String(top.extreme || "max") !== "min";
      const adjective = text2SqlSuperlative(facts.value_column, unit, isMax, gender, language);
      if (genderWord) {
        if (isMax) {
          tail = fr ? `les ${genderPlural} arrivent en tête avec ${valueText}` : `${genderWord} lead with ${valueText}`;
        } else {
          tail = fr ? `la valeur la plus basse est celle des ${genderPlural}, ${valueText}` : `the lowest is ${genderWord}, ${valueText}`;
        }
      } else if (adjective) {
        tail = fr ? `${adjective} est ${label}, ${valueText}` : `${adjective} is ${label}, ${valueText}`;
      } else if (isMax) {
        tail = fr ? `${label} arrive en tête avec ${valueText}` : `${label} leads with ${valueText}`;
      } else {
        tail = fr ? `la valeur la plus basse est celle de ${label}, ${valueText}` : `the lowest is ${label}, ${valueText}`;
      }
    }
  }

  // VOICE-AGENT-249: the three phase 2 forms say their own sentence (the "Spoken" rows of the
  // contract). A timeline says the count and the span; a sequence the count, the order and the
  // span; trend columns the span and the extremum, with no count (the rows are periods).
  if (shown === "timeline" || shown === "sequence-strip") {
    const dateColumn = shown === "timeline"
      ? text2SqlDateColumn(columns, { focusFirst: true, preferred: facts.value_column })
      : text2SqlDateColumn(columns, { orderedFirst: true });
    const years = (Array.isArray(upstream?.result) ? upstream.result : [])
      .map((item) => text2SqlYearOf((item?.data || item)?.[dateColumn?.name]))
      .filter((year) => year !== null);
    const span = text2SqlYearSpan(years, language);
    let sequenceOrder = "";
    if (shown === "sequence-strip") {
      const works = ["films", "series", "titles"].includes(text2SqlRowNounKey(columns, upstream?.result));
      if (order === "collection") {
        sequenceOrder = fr ? "dans l'ordre de la collection" : "in collection order";
      } else if (direction === "desc") {
        sequenceOrder = fr ? "du plus récent au plus ancien" : "most recent first";
      } else if (works) {
        sequenceOrder = fr ? "dans l'ordre de sortie" : "in release order";
      } else {
        sequenceOrder = fr ? "dans l'ordre chronologique" : "in chronological order";
      }
    }
    const parts = [lead, sequenceOrder].filter(Boolean).join(" ");
    return `${capitalizeFirst(span ? `${parts}, ${span}` : parts)}.`;
  }
  if (shown === "trend-columns") {
    return text2SqlTrendSummary(upstream, { lang: language, spoken });
  }

  const head = orderPhrase ? `${lead} ${orderPhrase}` : lead;
  return `${capitalizeFirst(head)}${tail ? `${fr ? " ; " : "; "}${tail}` : ""}.`;
}

// VOICE-AGENT-249. The year of a date cell: a number is a year (RELEASE_YEAR, a decade), a
// string is an ISO date ("1979-05-25") or a bare year. null when there is none, so a row with
// no date stays off the timeline axis instead of landing on year 0.
function text2SqlYearOf(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) && value !== 0 ? Math.trunc(value) : null;
  }
  const match = String(value).trim().match(/^(-?\d{1,4})(?:$|[-/T ])/);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  return Number.isFinite(year) && year !== 0 ? year : null;
}

// The date column a form positions by. A timeline takes the first `focus` date column (the
// date the question asked for); a sequence the date column the SQL ordered on, else the first
// date column. Mixed movie+series results alias the date (DAT_FIRST_AIR for a film), which is
// why the column comes from `result_columns` and never from a fixed name.
function text2SqlDateColumn(columns, { focusFirst = false, orderedFirst = false, preferred = "" } = {}) {
  const dates = (Array.isArray(columns) ? columns : []).filter((c) => c && c.name && c.role === "date");
  if (!dates.length) {
    return null;
  }
  if (preferred) {
    const named = dates.find((c) => c.name === preferred);
    if (named && (!focusFirst || named.focus)) {
      return named;
    }
  }
  if (focusFirst) {
    const focus = dates.find((c) => c.focus);
    if (focus) {
      return focus;
    }
  }
  if (orderedFirst) {
    const ordered = dates.find((c) => c.ordered);
    if (ordered) {
      return ordered;
    }
  }
  return dates[0];
}

// "from 1979 to 2017" / "de 1979 à 2017"; "in 1979" / "en 1979" when every year is the same.
function text2SqlYearSpan(years, lang) {
  const list = (Array.isArray(years) ? years : []).filter((y) => Number.isFinite(y));
  if (!list.length) {
    return "";
  }
  const fr = t2sLang(lang) === "fr";
  const min = Math.min(...list);
  const max = Math.max(...list);
  if (min === max) {
    return fr ? `en ${min}` : `in ${min}`;
  }
  return fr ? `de ${min} à ${max}` : `from ${min} to ${max}`;
}

// A period column counts decades when its name says so (DECADE, DECENNIE) or, with no such
// name, when every value is a multiple of ten and no two periods are closer than ten years.
function text2SqlIsDecadeColumn(name, values) {
  if (/DECADE|DECENN/i.test(String(name || ""))) {
    return true;
  }
  const years = (Array.isArray(values) ? values : []).map(text2SqlYearOf).filter((y) => y !== null);
  if (years.length < 2 || years.some((y) => y % 10 !== 0)) {
    return false;
  }
  const sorted = years.slice().sort((a, b) => a - b);
  return sorted.every((y, i) => i === 0 || y - sorted[i - 1] >= 10);
}

// "1980s" / "années 1980" for a decade, the bare year otherwise.
function text2SqlPeriodLabel(year, decade, lang) {
  if (year === null || year === undefined) {
    return "";
  }
  if (!decade) {
    return String(year);
  }
  return t2sLang(lang) === "fr" ? `années ${year}` : `${year}s`;
}

// The model of the trend columns, no DOM: the period column, the metric (summary_facts'
// value column, else the focus metric, else pickBarMetric()), and one bar per row in row order
// with its label, its value and its height in percent of the largest value.
function text2SqlTrendModel(rows, columns, facts, lang) {
  const list = Array.isArray(columns) ? columns : [];
  const period = list.find((c) => c && c.role === "date") || null;
  const metrics = list.filter((c) => c && c.role === "metric");
  const metric = metrics.find((c) => facts?.value_column && c.name === facts.value_column)
    || metrics.find((c) => c.focus)
    || pickBarMetric(rows, list);
  const records = (Array.isArray(rows) ? rows : []).map((item) => item?.data || item).filter((r) => r && typeof r === "object");
  if (!period || !metric || !records.length) {
    return null;
  }
  const unit = metric.unit || facts?.unit || null;
  const decade = text2SqlIsDecadeColumn(period.name, records.map((r) => r[period.name]));
  const values = records.map((r) => Number(r[metric.name]));
  const max = Math.max(0, ...values.filter((v) => Number.isFinite(v)));
  const bars = records.map((r, index) => {
    const value = values[index];
    const year = text2SqlYearOf(r[period.name]);
    const label = year === null ? String(r[period.name] ?? "") : text2SqlPeriodLabel(year, decade, lang);
    const valueText = Number.isFinite(value) ? formatCardValue(value, { unit, role: "metric" }, lang) || formatMetric(value, unit, lang) : "";
    const pct = Number.isFinite(value) && max > 0 ? Math.max(value > 0 ? 1 : 0, Math.round((value / max) * 1000) / 10) : 0;
    return { index, year, label, value: Number.isFinite(value) ? value : null, valueText, pct };
  });
  return { period, metric, unit, decade, bars };
}

// The value of a trend extremum with the noun of what was counted: "11 films", "21,776 films";
// any other unit as the value card or the voice would say it.
function text2SqlTrendValueText(value, metric, unit, lang, spoken) {
  const fr = t2sLang(lang) === "fr";
  const text = spoken ? spokenMetricValue(value, unit, lang) : formatCardValue(value, { unit, role: "metric" }, lang);
  if (!text) {
    return "";
  }
  if (unit === "count") {
    const name = String(metric || "").toUpperCase();
    const one = Number(value) === 1;
    if (/MOVIE|FILM/.test(name)) {
      return `${text} film${one ? "" : "s"}`;
    }
    if (/SERIE/.test(name)) {
      return fr ? `${text} série${one ? "" : "s"}` : `${text} series`;
    }
  }
  return text;
}

// "From the 1960s to the 2020s; the peak is the 1980s, 11 films." (contract, trend-columns,
// Spoken; same wording as tmdb-front f_t2srep_caption_trend).
function text2SqlTrendSummary(upstream, { lang = "", spoken = false } = {}) {
  const language = t2sLang(lang);
  const fr = language === "fr";
  const facts = upstream?.summary_facts || {};
  const columns = text2SqlResultColumns(upstream);
  const model = text2SqlTrendModel(upstream?.result, columns, facts, language);
  if (!model) {
    return "";
  }
  const years = model.bars.map((b) => b.year).filter((y) => y !== null);
  let span = text2SqlYearSpan(years, language);
  if (model.decade && years.length > 1 && Math.min(...years) !== Math.max(...years)) {
    const lo = Math.min(...years);
    const hi = Math.max(...years);
    span = fr ? `des années ${lo} aux années ${hi}` : `from the ${lo}s to the ${hi}s`;
  }
  let tail = "";
  const top = facts.top;
  const bar = top && Number.isInteger(Number(top.index)) ? model.bars[Number(top.index)] : null;
  if (bar && bar.year !== null && top.value !== null && top.value !== undefined && String(top.value).trim() !== "") {
    const valueText = text2SqlTrendValueText(top.value, model.metric.name, model.unit, language, spoken);
    const isMax = String(top.extreme || "max") !== "min";
    if (valueText) {
      if (fr) {
        const when = model.decade ? `dans les années ${bar.year}` : `en ${bar.year}`;
        tail = `${isMax ? "le pic est" : "le creux est"} ${when}, avec ${valueText}`;
      } else {
        const when = model.decade ? `the ${bar.year}s` : String(bar.year);
        tail = `${isMax ? "the peak is" : "the low point is"} ${when}, ${valueText}`;
      }
    }
  }
  const head = capitalizeFirst(span);
  if (!head) {
    return tail ? `${capitalizeFirst(tail)}.` : "";
  }
  return `${head}${tail ? `${fr ? " ; " : "; "}${tail}` : ""}.`;
}

// VOICE-AGENT-249. The timeline model, no DOM: the rows grouped by year along the axis, in
// year order (by full date inside a year, so the stack reads bottom-up in release order), and
// the rows with no date set apart. `offset` is the gap in pixels before each year slot: the
// distance is proportional to the years between two slots, with a floor so two posters never
// overlap. The axis then keeps the shape of time without a 40-year span becoming a 4000 px page.
const T2S_TIMELINE_SLOT_PX = 88;
const T2S_TIMELINE_MIN_GAP_PX = 8;
const T2S_TIMELINE_PX_PER_YEAR = 16;

function text2SqlTimelineModel(rows, columns, { preferred = "" } = {}) {
  const dateColumn = text2SqlDateColumn(columns, { focusFirst: true, preferred });
  const records = (Array.isArray(rows) ? rows : []).map((item) => item?.data || item).filter((r) => r && typeof r === "object");
  if (!dateColumn) {
    return { dateColumn: null, groups: [], undated: records, minYear: null, maxYear: null };
  }
  const byYear = new Map();
  const undated = [];
  records.forEach((record, index) => {
    const year = text2SqlYearOf(record[dateColumn.name]);
    if (year === null) {
      undated.push(record);
      return;
    }
    if (!byYear.has(year)) {
      byYear.set(year, []);
    }
    byYear.get(year).push({ record, index, sortKey: String(record[dateColumn.name] ?? "") });
  });
  const years = Array.from(byYear.keys()).sort((a, b) => a - b);
  const groups = [];
  let previousEnd = null;
  years.forEach((year) => {
    const x = (year - years[0]) * T2S_TIMELINE_PX_PER_YEAR;
    const start = previousEnd === null ? 0 : Math.max(previousEnd + T2S_TIMELINE_MIN_GAP_PX, x);
    const offset = previousEnd === null ? 0 : start - previousEnd;
    previousEnd = start + T2S_TIMELINE_SLOT_PX;
    const items = byYear.get(year)
      .sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : a.index - b.index))
      .map((entry) => entry.record);
    groups.push({ year, offset, items });
  });
  return {
    dateColumn,
    groups,
    undated,
    minYear: years.length ? years[0] : null,
    maxYear: years.length ? years[years.length - 1] : null,
  };
}

// Phase 2 lot B (contract tables `compare-cards`, `fact-card`, `verdict`). Pure functions, no DOM,
// pinned by tools/check-result-representations.mjs with the lotb-* fixtures.

// A date part of a birth or death (BIRTH_MONTH, BIRTH_DAY) is not a quantity to compare or state.
const T2S_DATE_PART_RE = /_(MONTH|DAY)$/i;

function text2SqlRecords(rows) {
  return (Array.isArray(rows) ? rows : []).map((item) => item?.data || item).filter((r) => r && typeof r === "object");
}

// "28 May 1958" / "28 mai 1958" for a full ISO date; any other date text as formatDate() has it.
function text2SqlLongDate(value, lang) {
  const text = String(value ?? "").trim();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    return formatDate(text);
  }
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) {
    return text;
  }
  return new Intl.DateTimeFormat(t2sLang(lang) === "fr" ? "fr-FR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

// A compared or stated quantity as text: a date column as its year (BIRTH_YEAR) or its full date,
// a metric in the short card form ("3 h 14", "$237M", "5"), or spelled out for the voice. "" for a
// missing value and for a zero that means unknown (formatCardValue's rule).
function text2SqlQuantityText(value, column, lang, spoken = false) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return "";
  }
  if (column?.role === "date") {
    const number = Number(value);
    if (Number.isFinite(number)) {
      return number ? String(Math.trunc(number)) : "";
    }
    return text2SqlLongDate(value, lang);
  }
  const unit = column?.unit || null;
  const display = formatCardValue(value, { unit, role: "metric" }, lang);
  if (!display || !spoken) {
    return display;
  }
  return spokenMetricValue(value, unit, lang);
}

// The compare cards model: the compared quantities and, per card, whether it wins each one. The
// quantities are the columns of summary_facts.winners (the API's choice: the focus columns, two
// at most, no date part, no weighted rating beside the rating); with no winners (an older API)
// the same rule is applied here to the value columns, and no card is marked.
function text2SqlCompareModel(rows, columns, facts) {
  const list = (Array.isArray(columns) ? columns : []).filter((c) => c && c.name);
  const byName = new Map(list.map((c) => [c.name, c]));
  const records = text2SqlRecords(rows);
  const winners = (Array.isArray(facts?.winners) ? facts.winners : []).filter((w) => w && byName.has(w.column));
  let quantities;
  if (winners.length) {
    quantities = winners.map((winner) => ({ column: byName.get(winner.column), winner }));
  } else {
    let picked = text2SqlValueColumns(list, { task: "compare" }).filter((c) => !T2S_DATE_PART_RE.test(c.name));
    if (picked.some((c) => String(c.name).toUpperCase() === "IMDB_RATING")) {
      picked = picked.filter((c) => String(c.name).toUpperCase() !== "IMDB_RATING_WEIGHTED");
    }
    quantities = picked.slice(0, 2).map((column) => ({ column, winner: null }));
  }
  const cards = records.map((record, index) => ({
    record,
    index,
    marks: quantities.map(({ column, winner }) => {
      const tie = Boolean(winner?.tie);
      const wins = !tie && Boolean(winner) && Number.isInteger(winner.index) && winner.index === index;
      return { column: column.name, tie, wins, extreme: wins ? String(winner.extreme || "max") : "" };
    }),
  }));
  return { quantities, cards };
}

// The pill on a winning card: what it won by, gender-neutral in French.
function text2SqlCompareMarkText(extreme, lang) {
  const fr = t2sLang(lang) === "fr";
  switch (String(extreme || "")) {
    case "min":
      return fr ? "Minimum" : "Lowest";
    case "earliest":
      return fr ? "En premier" : "First";
    case "latest":
      return fr ? "En dernier" : "Last";
    default:
      return fr ? "En tête" : "Top";
  }
}

// "Two films side by side; Titanic leads on runtime, 3 h 14." A date won by its order: "Charlie
// Chaplin comes first (1889)". A tie: "tied on seasons, 5". Two quantities won by one card are
// said once: "Avatar leads on budget, $237M, and on revenue, $2.9B".
function text2SqlCompareSummary(upstream, { lang = "", spoken = false } = {}) {
  const language = t2sLang(lang);
  const fr = language === "fr";
  const columns = text2SqlResultColumns(upstream);
  const model = text2SqlCompareModel(upstream?.result, columns, upstream?.summary_facts);
  const count = model.cards.length || Number(upstream?.summary_facts?.count) || 0;
  const nounEntry = T2S_ROW_NOUNS[text2SqlRowNounKey(columns, upstream?.result)];
  const noun = fr ? nounEntry[count === 1 ? 3 : 2] : nounEntry[count === 1 ? 1 : 0];
  const lead = `${text2SqlCountWord(count, nounEntry[4], language)} ${noun} ${fr ? "côte à côte" : "side by side"}`;
  const records = model.cards.map((card) => card.record);
  const said = model.quantities.map(({ column, winner }) => {
    const word = text2SqlMetricLabel(column.name, language);
    if (winner?.tie) {
      const valueText = text2SqlQuantityText(records[0]?.[column.name], column, language, spoken);
      const tail = valueText ? `, ${valueText}` : "";
      return { text: fr ? `à égalité en ${word}${tail}` : `tied on ${word}${tail}` };
    }
    const label = String(winner?.label ?? "").trim();
    if (!winner || !Number.isInteger(winner.index) || !label) {
      return null;
    }
    const raw = records[winner.index]?.[column.name] ?? winner.value;
    const valueText = text2SqlQuantityText(raw, column, language, spoken);
    const extreme = String(winner.extreme || "max");
    if (extreme === "earliest" || extreme === "latest") {
      const verb = extreme === "earliest"
        ? (fr ? "vient en premier" : "comes first")
        : (fr ? "vient en dernier" : "comes last");
      return { text: `${label} ${verb}${valueText ? ` (${valueText})` : ""}` };
    }
    const tail = valueText ? `, ${valueText}` : "";
    if (extreme === "min") {
      return { text: fr ? `${label} a la valeur la plus basse en ${word}${tail}` : `${label} has the lowest ${word}${tail}` };
    }
    return { text: fr ? `${label} l'emporte en ${word}${tail}` : `${label} leads on ${word}${tail}`, label, word, tail };
  }).filter(Boolean);
  if (said.length === 2 && said[0].label && said[0].label === said[1].label) {
    const [a, b] = said;
    said.splice(0, 2, { text: fr ? `${a.text}, et en ${b.word}${b.tail}` : `${a.text}, and on ${b.word}${b.tail}` });
  }
  const sep = fr ? " ; " : "; ";
  return `${capitalizeFirst(lead)}${said.length ? sep + said.map((s) => s.text).join(sep) : ""}.`;
}

// The fact card model: the row (summary_facts.fact.index, 0), its label, the fact column and its
// value, and the other rows (homonyms of the one title asked for, listed under the card). With
// no `fact` (an older API) the first value column of the row is the fact.
function text2SqlFactModel(rows, columns, facts, intent) {
  const records = text2SqlRecords(rows);
  if (!records.length) {
    return null;
  }
  const list = (Array.isArray(columns) ? columns : []).filter((c) => c && c.name);
  const fact = facts?.fact && typeof facts.fact === "object" ? facts.fact : null;
  const column = (fact && list.find((c) => c.name === fact.column))
    || text2SqlValueColumns(list, intent).find((c) => !T2S_DATE_PART_RE.test(c.name));
  if (!column) {
    return null;
  }
  const index = fact && Number.isInteger(fact.index) && records[fact.index] ? fact.index : 0;
  const record = records[index];
  const labelColumn = list.find((c) => c.role === "label");
  const label = String(fact?.label ?? (labelColumn ? record[labelColumn.name] ?? "" : "")).trim();
  const cell = record[column.name];
  const value = cell === undefined ? fact?.value ?? null : cell;
  const others = records.filter((_, i) => i !== index);
  return { record, index, label, column, value, others, othersCount: Math.max(others.length, Number(fact?.others) || 0) };
}

// "11 other titles with this name" / "11 autres titres portent ce nom" (people for persons).
function text2SqlFactOthersText(count, nounKey, lang) {
  const fr = t2sLang(lang) === "fr";
  const one = count === 1;
  if (nounKey === "people") {
    return fr
      ? `${count} ${one ? "autre personne porte" : "autres personnes portent"} ce nom`
      : `${count} other ${one ? "person" : "people"} with this name`;
  }
  return fr
    ? `${count} ${one ? "autre titre porte" : "autres titres portent"} ce nom`
    : `${count} other ${one ? "title" : "titles"} with this name`;
}

// "Lawrence of Arabia: runtime, 3 h 48." / "Lawrence d'Arabie : durée, 3 h 48.", with the
// homonyms in parentheses: "Vertigo: release date, 28 May 1958 (11 other titles with this name)."
function text2SqlFactSummary(upstream, { lang = "", spoken = false } = {}) {
  const language = t2sLang(lang);
  const fr = language === "fr";
  const columns = text2SqlResultColumns(upstream);
  const model = text2SqlFactModel(upstream?.result, columns, upstream?.summary_facts, upstream?.intent);
  if (!model) {
    return "";
  }
  const word = text2SqlMetricLabel(model.column.name, language);
  const valueText = text2SqlQuantityText(model.value, model.column, language, spoken);
  const body = valueText
    ? `${word}, ${valueText}`
    : (fr ? `pas de ${word} dans la base` : `no ${word} in the database`);
  const head = model.label ? `${model.label}${fr ? " : " : ": "}${body}` : capitalizeFirst(body);
  const others = model.othersCount > 0
    ? ` (${text2SqlFactOthersText(model.othersCount, text2SqlRowNounKey(columns, upstream?.result), language)})`
    : "";
  return `${head}${others}.`;
}

function text2SqlVerdictWord(verdict, lang) {
  const fr = t2sLang(lang) === "fr";
  return String(verdict || "").toLowerCase() === "yes" ? (fr ? "Oui" : "Yes") : (fr ? "Non" : "No");
}

// The value a count verdict stands on: the value column of the one row, else its first metric.
function text2SqlVerdictCount(upstream) {
  const facts = upstream?.summary_facts || {};
  const record = text2SqlRecords(upstream?.result)[0];
  if (!record) {
    return { value: null, unit: null };
  }
  const columns = text2SqlResultColumns(upstream);
  const column = columns.find((c) => c && c.name === facts.value_column)
    || columns.find((c) => c && c.role === "metric")
    || { name: Object.keys(record)[0], unit: null };
  return { value: record[column.name], unit: column.unit || facts.unit || null };
}

// The sentence of a verdict (contract, Spoken). Rows: "Yes: 2 matching results." Empty: "No:
// nothing in the database matches." (never "it is false": the database may not hold it). Count:
// "Yes: 3." / "No: 0.". A page with more behind it says "at least N".
function text2SqlVerdictSummary(upstream, { lang = "", spoken = false, hasMore = false } = {}) {
  const facts = upstream?.summary_facts || {};
  const verdict = String(facts.verdict || "").toLowerCase();
  if (verdict !== "yes" && verdict !== "no") {
    return "";
  }
  const language = t2sLang(lang);
  const fr = language === "fr";
  const word = text2SqlVerdictWord(verdict, language);
  const sep = fr ? " : " : ": ";
  const basis = String(facts.verdict_basis || "");
  const count = Number(facts.count) || 0;
  if (basis === "empty" || (basis !== "count" && count < 1)) {
    return fr ? `${word} : rien dans la base ne correspond.` : `${word}: nothing in the database matches.`;
  }
  if (basis === "count") {
    const { value, unit } = text2SqlVerdictCount(upstream);
    const text = value === null || value === undefined || String(value).trim() === ""
      ? ""
      : spoken ? spokenMetricValue(value, unit, language) : formatMetric(value, unit, language);
    return text ? `${word}${sep}${text}.` : `${word}.`;
  }
  const n = hasMore ? (fr ? `au moins ${count}` : `at least ${count}`) : String(count);
  const plural = count !== 1;
  return fr
    ? `${word} : ${n} résultat${plural ? "s" : ""} correspondant${plural ? "s" : ""}.`
    : `${word}: ${n} matching result${plural ? "s" : ""}.`;
}

// The line under the big Yes or No, on screen only (the caption carries the sentence).
function text2SqlVerdictNote(upstream, lang) {
  const facts = upstream?.summary_facts || {};
  const fr = t2sLang(lang) === "fr";
  const basis = String(facts.verdict_basis || "");
  const count = Number(facts.count) || 0;
  if (basis === "empty" || (basis !== "count" && count < 1)) {
    return fr ? "Rien dans la base ne correspond à cette question." : "Nothing in the database matches this question.";
  }
  return "";
}

// The form the evidence under a verdict is drawn in: the next known entry of
// representation_options after `verdict` (entity-page, card-grid, number-card); "" with no row.
// With no options (an older API), one entity row is its sheet, several the poster grid.
function text2SqlVerdictEvidence(upstream, rows = upstream?.result) {
  const records = text2SqlRecords(rows);
  if (!records.length) {
    return "";
  }
  const options = text2SqlRepresentationOptions(upstream);
  const next = options.find((rep) => rep !== "verdict");
  if (next) {
    return next;
  }
  if (String(upstream?.result_kind || "") === "count") {
    return "number-card";
  }
  return records.length === 1 ? "entity-page" : "card-grid";
}

// VOICE-AGENT-250. "Show it as a table", "en tableau", "with the posters", "en frise": a
// follow-up that asks for the result on screen in another form. It is a third route beside the
// search and the detail tools, answered locally (the chip mechanism) with no new search. The
// matcher is deliberately narrow: the WHOLE message must be a view phrase plus filler words
// (lexicons.json, representation_request_*), so "Nolan's films as a table" or "a chart of the
// budgets" still go to the search, which reads requested_view itself. A one-word message is
// never a view request: "Timeline" (2003) and "Table 19" are films. Returns the view key, or "".
const T2S_REQUESTED_VIEW_PHRASES = (LEXICONS.representation_request_phrases && typeof LEXICONS.representation_request_phrases === "object")
  ? LEXICONS.representation_request_phrases
  : {};
const T2S_REQUESTED_VIEW_FILLERS = new Set(LEXICONS.representation_request_fillers || []);
// The representations each view asks for, in preference order (contract, `requested_view`:
// table to table, chart to ranked-bars, trend-columns or timeline, cards to value-cards or
// card-grid); the first one the result offers wins.
const T2S_REQUESTED_VIEW_TARGETS = {
  table: ["table"],
  chart: ["ranked-bars", "trend-columns", "timeline", "histogram"],
  cards: ["value-cards", "card-grid"],
  posters: ["card-grid", "value-cards"],
  values: ["value-cards"],
  bars: ["ranked-bars"],
  timeline: ["timeline"],
  sequence: ["sequence-strip"],
  columns: ["trend-columns", "histogram"],
  compare: ["compare-cards"],
  histogram: ["histogram"],
  share: ["share-bar"],
  flags: ["flag-list"],
  scatter: ["scatter"],
  map: ["map"],
  groups: ["hierarchy"],
  lineage: ["chain"],
  "cover-flow": ["cover-flow"],
};
const T2S_REQUESTED_VIEW_NOUNS = {
  table: ["a table", "en tableau"],
  chart: ["a chart", "en graphique"],
  cards: ["cards", "en cartes"],
  posters: ["posters", "en affiches"],
  values: ["values", "avec les valeurs"],
  bars: ["a ranking", "en classement"],
  timeline: ["a timeline", "en frise"],
  sequence: ["a numbered sequence", "dans l'ordre"],
  columns: ["columns", "en colonnes"],
  compare: ["cards side by side", "côte à côte"],
  histogram: ["a histogram", "en histogramme"],
  share: ["shares of a whole", "en parts"],
  flags: ["flags", "avec les drapeaux"],
  scatter: ["a scatter plot", "en nuage de points"],
  map: ["a map", "sur une carte"],
  groups: ["groups", "par groupe"],
  lineage: ["a lineage", "en filiation"],
  "cover-flow": ["a cover flow", "en défilement"],
};
const T2S_REQUESTED_VIEW_DONE = {
  table: ["Here it is as a table.", "Voici le résultat en tableau."],
  "card-grid": ["Here are the posters.", "Voici les affiches."],
  "value-cards": ["Here are the values under each poster.", "Voici les valeurs sous chaque affiche."],
  "ranked-bars": ["Here it is as a ranking.", "Voici le classement."],
  timeline: ["Here it is on a timeline.", "Voici la frise chronologique."],
  "sequence-strip": ["Here they are in order.", "Les voici dans l'ordre."],
  "trend-columns": ["Here it is as columns.", "Voici les colonnes."],
  "compare-cards": ["Here they are side by side.", "Les voici côte à côte."],
  "fact-card": ["Here is the fact.", "Voici le fait."],
  verdict: ["Here is the answer, yes or no.", "Voici la réponse, oui ou non."],
  histogram: ["Here it is as a histogram.", "Voici l'histogramme."],
  "share-bar": ["Here are the shares.", "Voici les parts."],
  "flag-list": ["Here are the countries with their flags.", "Voici les pays et leurs drapeaux."],
  scatter: ["Here it is as a scatter plot.", "Voici le nuage de points."],
  map: ["Here it is on a map.", "Voici la carte."],
  hierarchy: ["Here it is, grouped.", "Voici le résultat par groupe."],
  chain: ["Here is the lineage.", "Voici la filiation."],
  "cover-flow": ["Here they are as a cover flow.", "Les voici en défilement."],
};

function text2SqlRequestedView(text) {
  const words = foldedWords(text);
  if (words.length < 2) {
    return "";
  }
  let best = null;
  Object.entries(T2S_REQUESTED_VIEW_PHRASES).forEach(([view, phrases]) => {
    (Array.isArray(phrases) ? phrases : []).forEach((phrase) => {
      const target = foldedWords(phrase);
      if (!target.length) {
        return;
      }
      for (let i = 0; i + target.length <= words.length; i += 1) {
        if (target.every((word, k) => words[i + k] === word) && (!best || target.length > best.length)) {
          best = { view, start: i, length: target.length };
        }
      }
    });
  });
  if (!best) {
    return "";
  }
  const rest = words.filter((_, i) => i < best.start || i >= best.start + best.length);
  return rest.every((word) => T2S_REQUESTED_VIEW_FILLERS.has(word)) ? best.view : "";
}

// The representation a view asks for among the ones this result offers, or "". "As cards" keeps
// compare cards or a fact card on screen as they are, since both already are cards (contract,
// `requested_view`).
function text2SqlRepresentationForView(view, options, current = "") {
  const offered = Array.isArray(options) ? options : [];
  if (view === "cards" && ["compare-cards", "fact-card"].includes(current) && offered.includes(current)) {
    return current;
  }
  return (T2S_REQUESTED_VIEW_TARGETS[view] || []).find((rep) => offered.includes(rep)) || "";
}

// The short sentence of the typed route, and the note of the voice tool: done, or not offered.
function text2SqlRequestedViewReply({ ok, representation = "", view = "", available = [] }, lang) {
  const fr = t2sLang(lang) === "fr";
  if (ok) {
    const done = T2S_REQUESTED_VIEW_DONE[representation];
    return done ? done[fr ? 1 : 0] : fr ? "Voici." : "Here it is.";
  }
  const noun = (T2S_REQUESTED_VIEW_NOUNS[view] || ["that way", "de cette façon"])[fr ? 1 : 0];
  const labels = (Array.isArray(available) ? available : []).map((rep) => text2SqlRepresentationLabel(rep, lang));
  if (!labels.length) {
    return fr
      ? `Ce résultat ne peut pas s'afficher ${noun} : il n'a qu'une seule vue.`
      : `This result cannot be shown as ${noun}: it has only one view.`;
  }
  return fr
    ? `Ce résultat ne peut pas s'afficher ${noun}. Vues possibles : ${labels.join(", ")}.`
    : `This result cannot be shown as ${noun}. Available views: ${labels.join(", ")}.`;
}

// VOICE-AGENT-251. The table cells that open a detail sheet. The label cell (the `label` role
// column, else the first *_TITLE or *_NAME column) opens the row's main entity; any other
// label column whose id sits beside it under the evident name (MOVIE_TITLE with ID_MOVIE,
// PERSON_NAME with ID_PERSON, COLLECTION_NAME with ID_T2S_COLLECTION, CONTENT_TITLE with
// ID_CONTENT and CONTENT_TYPE) opens its own entity. Returns [{label, idColumn, typeColumn}],
// idColumn "" for the main entity with no evident pair (the whole row is then the record).
const T2S_TABLE_LINK_ID_COLUMNS = [
  "ID_MOVIE", "ID_SERIE", "ID_PERSON", "ID_T2S_COLLECTION", "ID_T2S_LIST", "ID_TOPIC", "ID_MOVEMENT",
  "ID_TECHNICAL", "ID_GROUP", "ID_DEATH", "ID_AWARD", "ID_NOMINATION", "ID_OCCUPATION", "ID_COMPANY", "ID_NETWORK",
  "ID_LOCATION", "ID_SOURCE_WORK", "ID_GENRE", "ID_CONTENT",
];

function text2SqlTableLinks(columns, keys) {
  const names = Array.isArray(keys) && keys.length
    ? keys.map(String)
    : (Array.isArray(columns) ? columns : []).map((c) => String(c?.name || "")).filter(Boolean);
  const present = new Set(names);
  const pairs = [];
  T2S_TABLE_LINK_ID_COLUMNS.forEach((idColumn) => {
    if (!present.has(idColumn)) {
      return;
    }
    const base = idColumn.replace(/^ID_/, "").replace(/^T2S_/, "");
    const label = [`${base}_TITLE`, `${base}_NAME`].find((name) => present.has(name));
    if (label) {
      pairs.push({ label, idColumn, typeColumn: idColumn === "ID_CONTENT" && present.has("CONTENT_TYPE") ? "CONTENT_TYPE" : "" });
    }
  });
  const labelRole = (Array.isArray(columns) ? columns : []).find((c) => c && c.role === "label" && present.has(c.name));
  const main = labelRole?.name || names.find((name) => /_(TITLE|NAME)$/.test(name)) || "";
  const links = pairs.slice();
  if (main && !pairs.some((p) => p.label === main)) {
    links.unshift({ label: main, idColumn: "", typeColumn: "" });
  }
  return links;
}

// The record a linked cell opens: the label and its own id (and CONTENT_TYPE for ID_CONTENT),
// or the whole row for the main entity. null when the cell is empty or nothing can be opened.
function text2SqlTableLinkRecord(record, link) {
  if (!record || !link) {
    return null;
  }
  const text = record[link.label];
  if (text === null || text === undefined || String(text).trim() === "") {
    return null;
  }
  let target = record;
  if (link.idColumn) {
    const id = record[link.idColumn];
    if (id === null || id === undefined || String(id).trim() === "") {
      return null;
    }
    target = { [link.idColumn]: id, [link.label]: text };
    if (link.typeColumn) {
      target[link.typeColumn] = record[link.typeColumn];
    }
  }
  return detailRequestFromRecord(target) ? target : null;
}

// The caption of a view host. A timeline or a sequence says the count and the span of the rows
// on screen, so after a Load more it counts every page so far, and "the first N" holds only
// while another page may follow (`view.moreNow`). The other forms keep the sentence of the first
// page: their extremum was computed on it, and "the first N" stays true of it.
function text2SqlViewSummaryLine(view) {
  const upstream = view?.upstream || {};
  const rows = Array.isArray(view?.rows) ? view.rows : [];
  const facts = upstream.summary_facts;
  const live = (view?.rep === "timeline" || view?.rep === "sequence-strip")
    && facts && typeof facts === "object"
    && rows.length > (Array.isArray(upstream.result) ? upstream.result.length : 0);
  if (!live) {
    return text2SqlSummaryLine(upstream, { rep: view?.rep, lang: view?.lang, hasMore: Boolean(view?.hasMore) });
  }
  return text2SqlSummaryLine(
    { ...upstream, result: rows, summary_facts: { ...facts, count: rows.length } },
    { rep: view.rep, lang: view.lang, hasMore: Boolean(view.moreNow) },
  );
}

// The spoken line handed to the Realtime model beside the tool output (VOICE-AGENT-248).
function text2SqlSpokenSummary(output) {
  const upstream = output?.upstream && typeof output.upstream === "object" ? output.upstream : {};
  return text2SqlSummaryLine(upstream, {
    rep: resolveText2SqlRepresentation(upstream),
    lang: upstream.ui_language || activeUiLanguage,
    spoken: true,
    hasMore: Boolean(output?.has_more),
  });
}

// Phase 2 lot C (contract tables `histogram`, `share-bar`, `flag-list`). Pure functions, no DOM,
// pinned by tools/check-result-representations.mjs with the lotc-* fixtures; the same sentences
// as t2s-front (f_t2srep_caption_histogram, _share, _flags). Digits are shared by both languages,
// as everywhere in the contract.
// TMDb's gender code, the label of a share part on GENDER: 0 not set, 1 women, 2 men, 3 non-binary.
const T2S_GENDER_LABELS = {
  0: ["not set", "non renseigné"],
  1: ["women", "femmes"],
  2: ["men", "hommes"],
  3: ["non-binary", "non binaire"],
};

// The word of a TMDb GENDER code read from a column named GENDER (or SEXE), else null: the share
// bar, the ranked-bar labels, the table cells and the summary sentence all name the code through
// this one table (a cast split by gender read "1" and "2", 2026-11-12). A label the SQL already
// spelled out ("Femmes") is no code and stays as it is. Mirrors f_t2srep_gender_label().
function text2SqlGenderWord(column, value, lang) {
  if (!/GENDER|SEXE/i.test(String(column || "")) || value === null || value === undefined || typeof value === "boolean") {
    return null;
  }
  const entry = T2S_GENDER_LABELS[String(value).trim()];
  return entry ? entry[t2sLang(lang) === "fr" ? 1 : 0] : null;
}

// The column that holds the gender codes of a result grouped by gender, or "": a label or an
// "other" column named GENDER (or SEXE; the API types GENDER "other", a category), never a metric
// (GENDER_COUNT), and never on entity rows, where a person's own GENDER is no group of people.
// Mirrors f_t2srep_gender_column().
function text2SqlGenderColumn(columns) {
  const list = Array.isArray(columns) ? columns : [];
  if (list.some((c) => c && c.role === "entity_id")) {
    return "";
  }
  const column = list.find((c) => c && (c.role === "label" || c.role === "other") && /GENDER|SEXE/i.test(String(c.name || "")));
  return column ? String(column.name) : "";
}

function text2SqlPlainNumber(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return String(value ?? "");
  }
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
}

// What a count column counts, as the noun of the sentence: FILM_COUNT counts films.
function text2SqlCountedNounKey(valueColumn) {
  const name = String(valueColumn || "").toUpperCase();
  if (/MOVIE|FILM/.test(name)) {
    return "films";
  }
  if (/SERIE|SHOW/.test(name)) {
    return "series";
  }
  if (/PERSON|PEOPLE|CAST|ACTOR|ACTRESS|DIRECTOR|WINNER|CREW|MEMBER/.test(name)) {
    return "people";
  }
  return "results";
}

function text2SqlCountedNoun(valueColumn, count, lang) {
  const entry = T2S_ROW_NOUNS[text2SqlCountedNounKey(valueColumn)];
  const one = Number(count) === 1;
  return t2sLang(lang) === "fr" ? entry[one ? 3 : 2] : entry[one ? 1 : 0];
}

// A bin boundary: minutes and plain numbers as numbers, money in the short form ($50M).
function text2SqlBinValueText(value, unit) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return String(value ?? "");
  }
  if (unit === "usd") {
    return n === 0 ? "$0" : formatMoney(n);
  }
  return text2SqlPlainNumber(n);
}

// "120 to 149 min": the bin's own end, else start + width - 1 for whole numbers; the start alone
// for a step of 1 or a fractional step. A text bin is its label.
function text2SqlBinRangeText(bin, histogram, lang, spoken = false) {
  if (bin?.label !== null && bin?.label !== undefined && String(bin.label).trim() !== "") {
    return String(bin.label);
  }
  const fr = t2sLang(lang) === "fr";
  const unit = histogram?.unit || null;
  const low = Number(bin?.low);
  let high = bin?.high === null || bin?.high === undefined ? null : Number(bin.high);
  const width = Number(histogram?.width);
  if (high === null && Number.isInteger(low) && Number.isInteger(width) && width > 1) {
    high = low + width - 1;
  }
  const suffix = unit === "minutes" ? (spoken ? " minutes" : " min") : "";
  const lowText = text2SqlBinValueText(low, unit);
  if (high === null || !Number.isFinite(high) || high === low) {
    return `${lowText}${suffix}`;
  }
  return `${lowText} ${fr ? "à" : "to"} ${text2SqlBinValueText(high, unit)}${suffix}`;
}

function text2SqlHistogramModel(facts, lang) {
  const histogram = facts?.histogram;
  const bins = Array.isArray(histogram?.bins) ? histogram.bins : [];
  if (bins.length < 2) {
    return null;
  }
  const values = bins.map((b) => (Number.isFinite(Number(b?.value)) ? Number(b.value) : 0));
  const max = Math.max(...values);
  const peak = Number.isInteger(Number(histogram.peak)) ? Number(histogram.peak) : values.indexOf(max);
  const bars = bins.map((bin, i) => {
    const value = values[i];
    return {
      axis: bin?.label !== null && bin?.label !== undefined && String(bin.label).trim() !== ""
        ? String(bin.label)
        : text2SqlBinValueText(bin?.low, histogram.unit),
      range: text2SqlBinRangeText(bin, histogram, lang),
      value,
      valueText: text2SqlPlainNumber(value),
      pct: max > 0 ? (value > 0 ? Math.max(1, Math.round((value / max) * 100)) : 0) : 0,
      empty: Boolean(bin?.empty) || value === 0,
      peak: i === peak,
      index: Number.isInteger(bin?.index) ? bin.index : null,
    };
  });
  return {
    bars,
    unit: histogram.unit || null,
    width: Number.isFinite(Number(histogram.width)) && histogram.width !== null ? Number(histogram.width) : null,
    column: histogram.column || "",
    valueColumn: histogram.value_column || facts?.value_column || "",
    total: Number(histogram.total) || values.reduce((a, b) => a + b, 0),
    unbinned: Number(histogram.unbinned) || 0,
  };
}

// The axis title under the columns: the quantity cut into bins, and the bin width when known.
function text2SqlHistogramAxisName(model, lang) {
  const fr = t2sLang(lang) === "fr";
  const name = String(model?.column || "").replace(/_(?:BUCKET|BAND|BIN|RANGE|START|MIN|LOW|FROM|DEBUT)(?:_MINUTES)?$/i, "").replace(/_(?:BUCKET|BAND|BIN|RANGE)$/i, "");
  let quantity = text2SqlMetricLabel(name || model?.column, lang);
  if (/^(duree|duration|runtime)/i.test(name)) {
    quantity = text2SqlMetricLabel("RUNTIME", lang);
  }
  const unit = model?.unit === "minutes" ? " (min)" : model?.unit === "usd" ? " ($)" : "";
  const step = model?.width && (model.unit === "minutes" || model.unit === "usd")
    ? `, ${fr ? "tranches de" : "bins of"} ${model.unit === "usd" ? text2SqlBinValueText(model.width, "usd") : `${text2SqlPlainNumber(model.width)} min`}`
    : "";
  return `${capitalizeFirst(quantity)}${unit}${step}`;
}

function text2SqlHistogramUnbinnedText(model, lang) {
  const fr = t2sLang(lang) === "fr";
  const n = model?.unbinned || 0;
  const noun = text2SqlCountedNoun(model?.valueColumn, n, lang);
  return fr ? `${text2SqlPlainNumber(n)} ${noun} sans valeur, hors tranches.` : `${text2SqlPlainNumber(n)} ${noun} with no value, outside the bins.`;
}

// "18 films in bins of 30 min; the most common bin is 120 to 149 min, 5 films."
function text2SqlHistogramSummary(upstream, { lang = "", spoken = false } = {}) {
  const language = t2sLang(lang);
  const fr = language === "fr";
  const model = text2SqlHistogramModel(upstream?.summary_facts, language);
  if (!model) {
    return "";
  }
  const histogram = upstream.summary_facts.histogram;
  const noun = text2SqlCountedNoun(model.valueColumn, model.total, language);
  let step;
  if (model.width && model.unit === "minutes") {
    const w = spoken ? spokenMetricValue(model.width, "minutes", language) : `${text2SqlPlainNumber(model.width)} min`;
    step = fr ? `par tranches de ${w}` : `in bins of ${w}`;
  } else if (model.width && model.unit === "usd") {
    const w = spoken ? spokenMetricValue(model.width, "usd", language) : text2SqlBinValueText(model.width, "usd");
    step = fr ? `par tranches de ${w}` : `in bins of ${w}`;
  } else {
    step = fr ? `en ${model.bars.length} tranches` : `in ${model.bars.length} bins`;
  }
  const lead = fr ? `${text2SqlPlainNumber(model.total)} ${noun}, ${step}` : `${text2SqlPlainNumber(model.total)} ${noun} ${step}`;
  const bar = model.bars.find((b) => b.peak);
  if (!bar || !bar.value) {
    return `${capitalizeFirst(lead)}.`;
  }
  const range = text2SqlBinRangeText(histogram.bins[model.bars.indexOf(bar)], histogram, language, spoken);
  const count = `${bar.valueText} ${text2SqlCountedNoun(model.valueColumn, bar.value, language)}`;
  const tail = fr ? `la tranche la plus fréquente : ${range}, ${count}` : `the most common bin is ${range}, ${count}`;
  return `${capitalizeFirst(lead)}${fr ? " ; " : "; "}${tail}.`;
}

function text2SqlPercentText(share, lang, spoken = false) {
  const fr = t2sLang(lang) === "fr";
  const pct = Number(share) * 100;
  if (!Number.isFinite(pct)) {
    return "";
  }
  if (pct > 0 && pct < 1) {
    if (spoken) {
      return fr ? "moins de 1 pour cent" : "less than 1 percent";
    }
    return fr ? "<1 %" : "<1%";
  }
  const n = String(Math.round(pct));
  if (spoken) {
    return fr ? `${n} pour cent` : `${n} percent`;
  }
  return fr ? `${n} %` : `${n}%`;
}

// A value that is already a percentage (unit "percent": PERCENTAGE 49.25 is 49.25%), at most one
// decimal and no trailing ".0": "49.3%" / "49.3 %", spoken "49.3 percent" / "49,3 pour cent". The
// sign and its French space are text2SqlPercentText()'s. Mirrors f_t2srep_percent_value().
function text2SqlPercentValueText(value, lang, spoken = false) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return String(value ?? "");
  }
  const fr = t2sLang(lang) === "fr";
  if (spoken) {
    const said = new Intl.NumberFormat(fr ? "fr-FR" : "en-US", { maximumFractionDigits: 1 }).format(n);
    return fr ? `${said} pour cent` : `${said} percent`;
  }
  const text = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(n);
  return fr ? `${text} %` : `${text}%`;
}

// The parts of summary_facts.share, labelled: a GENDER code by its word, the rest of one share as
// "the rest", one share alone by its column's name.
function text2SqlShareModel(upstream, lang) {
  const share = upstream?.summary_facts?.share;
  const parts = Array.isArray(share?.parts) ? share.parts : [];
  if (!parts.length) {
    return null;
  }
  const fr = t2sLang(lang) === "fr";
  // One share and its rest always add up to 100 once rounded: 38% and 62%, never 38% and 63%.
  const restOf = (part) => {
    const shown = parts.find((p) => !p?.rest);
    return share.kind === "single" && part?.rest && shown ? (100 - Math.round((Number(shown.share) || 0) * 100)) / 100 : Number(part?.share);
  };
  const segments = parts.map((part, i) => {
    let label;
    if (part?.rest) {
      label = fr ? "le reste" : "the rest";
    } else if (share.kind === "single") {
      label = text2SqlMetricLabel(share.value_column, lang);
    } else if (text2SqlGenderWord(share.label_column, part?.label, lang)) {
      label = text2SqlGenderWord(share.label_column, part.label, lang);
    } else {
      label = String(part?.label ?? "").trim() || (fr ? "sans valeur" : "no value");
    }
    const value = part?.value === null || part?.value === undefined ? null : Number(part.value);
    return {
      label,
      share: Number(part?.share) || 0,
      pctShare: restOf(part),
      pctText: text2SqlPercentText(restOf(part), lang),
      value,
      valueText: share.kind === "single" || value === null || !Number.isFinite(value) ? "" : text2SqlPlainNumber(value),
      rest: Boolean(part?.rest),
      index: Number.isInteger(part?.index) ? part.index : null,
      order: i,
    };
  });
  return { kind: share.kind === "single" ? "single" : "parts", segments, total: share.total, valueColumn: share.value_column || "" };
}

// "368 series counted in six parts: Scripted 49%, Miniseries 38%, Documentary 8% and 3 more."
// One share: "74% of the whole; the rest, 26%."
function text2SqlShareSummary(upstream, { lang = "", spoken = false } = {}) {
  const language = t2sLang(lang);
  const fr = language === "fr";
  const model = text2SqlShareModel(upstream, language);
  if (!model) {
    return "";
  }
  const pct = (segment) => text2SqlPercentText(segment.pctShare, language, spoken);
  if (model.kind === "single") {
    const [part, rest] = model.segments;
    const head = fr ? `${pct(part)} de l'ensemble` : `${pct(part)} of the whole`;
    return rest ? `${head}${fr ? " ; le reste, " : "; the rest, "}${pct(rest)}.` : `${head}.`;
  }
  const key = text2SqlCountedNounKey(model.valueColumn);
  const noun = text2SqlCountedNoun(model.valueColumn, model.total, language);
  const k = model.segments.length;
  const counted = fr ? (T2S_ROW_NOUNS[key][4] === "f" ? "comptées" : "comptés") : "counted";
  const kWord = text2SqlCountWord(k, "f", language);
  const lead = fr
    ? `${text2SqlPlainNumber(model.total)} ${noun} ${counted} en ${kWord} parts`
    : `${text2SqlPlainNumber(model.total)} ${noun} counted in ${kWord} parts`;
  const named = model.segments.slice(0, 3).map((s) => `${s.label} ${pct(s)}`);
  let list = named.join(", ");
  if (k > 3) {
    list += fr ? ` et ${k - 3} ${k - 3 === 1 ? "autre" : "autres"}` : ` and ${k - 3} more`;
  }
  return `${capitalizeFirst(lead)}${fr ? " : " : ": "}${list}.`;
}

// Drill-down on the bucketed views: a histogram bin, a trend column or a share part asks a
// follow-up question built from the original question and the bucket, in the UI language, with no
// model call: 'Among the items counted in "<question>", list those whose number of seasons is 3.'
// The click sends it as a typed question (askText2SqlFollowUp()). Mirrors t2s-front
// (f_t2srep_drill_word(), f_t2srep_drill_question(), f_t2srep_drill_bin_value(),
// f_t2srep_drill_period_value(), f_t2srep_drill_share_question()): the same words and the same
// rules, change both. The wording was chosen on the live API among three: "counted in" keeps the
// conditions of the original question (the films announced, not every film of the year), and
// "list" asks for the rows, not another distribution.
const T2S_DRILL_WORDS = {
  RUNTIME: ["runtime", "durée", "f"],
  BUDGET: ["budget", "budget", "m"],
  REVENUE: ["revenue", "box-office", "m"],
  IMDB_RATING: ["IMDb rating", "note IMDb", "f"],
  IMDB_RATING_WEIGHTED: ["IMDb rating", "note IMDb", "f"],
  IMDB_RATING_ADJUSTED: ["IMDb rating", "note IMDb", "f"],
  RATING: ["rating", "note", "f"],
  IMDB_VOTES: ["number of IMDb votes", "nombre de votes IMDb", "m"],
  VOTE_AVERAGE: ["TMDb rating", "note TMDb", "f"],
  VOTE_COUNT: ["number of TMDb votes", "nombre de votes TMDb", "m"],
  POPULARITY: ["popularity", "popularité", "f"],
  NUMBER_OF_SEASONS: ["number of seasons", "nombre de saisons", "m"],
  NUMBER_OF_EPISODES: ["number of episodes", "nombre d'épisodes", "m"],
  SEASON_COUNT: ["number of seasons", "nombre de saisons", "m"],
  NB_SEASONS: ["number of seasons", "nombre de saisons", "m"],
  EPISODE_COUNT: ["number of episodes", "nombre d'épisodes", "m"],
  NB_EPISODES: ["number of episodes", "nombre d'épisodes", "m"],
  AGE: ["age", "âge", "m"],
  BIRTH_YEAR: ["birth year", "année de naissance", "f"],
  DEATH_YEAR: ["death year", "année de décès", "f"],
  RELEASE_YEAR: ["release year", "année de sortie", "f"],
  FIRST_AIR_YEAR: ["first air year", "année de première diffusion", "f"],
  YEAR: ["year", "année", "f"],
  ANNEE: ["year", "année", "f"],
  DECADE: ["decade", "décennie", "f"],
  DECENNIE: ["decade", "décennie", "f"],
  DAT_RELEASE: ["release date", "date de sortie", "f"],
  DAT_FIRST_AIR: ["first air date", "date de première diffusion", "f"],
  STATUS: ["status", "statut", "m"],
  SERIE_TYPE: ["type", "type", "m"],
  TYPE: ["type", "type", "m"],
  GENDER: ["gender", "genre", "m"],
  GENRE_NAME: ["genre", "genre", "m"],
  ORIGINAL_LANGUAGE: ["original language", "langue originale", "f"],
};

// What a count alias counts, for the columns the table above does not list: a column named
// <NOUN>_COUNT, NB_<NOUN>S or NUMBER_OF_<NOUN>S (SERIES_COUNT, NB_FILMS, PERSON_COUNT) is "the
// number of <plural>" / "le nombre de <pluriel>". Only these nouns, whose French plural is known;
// any other count keeps the plain words. Mirrors f_t2srep_drill_count_word().
const T2S_DRILL_COUNTED = {
  SEASON: ["seasons", "saisons"],
  EPISODE: ["episodes", "épisodes"],
  FILM: ["films", "films"],
  MOVIE: ["films", "films"],
  SERIE: ["series", "séries"],
  PERSON: ["people", "personnes"],
  PEOPLE: ["people", "personnes"],
  VOTE: ["votes", "votes"],
};

function text2SqlDrillCountWord(name, lang) {
  const match = String(name || "").toUpperCase().match(/^(NB_|NUMBER_OF_)?([A-Z]+?)S?(_COUNT)?$/);
  if (!match || (!match[1] && !match[3]) || !T2S_DRILL_COUNTED[match[2]]) {
    return null;
  }
  const [en, fr] = T2S_DRILL_COUNTED[match[2]];
  if (t2sLang(lang) === "fr") {
    return { label: /^[aeiouyhâàéèêîïôû]/i.test(fr) ? `nombre d'${fr}` : `nombre de ${fr}`, gender: "m" };
  }
  return { label: `number of ${en}`, gender: "m" };
}

// How a follow-up names the quantity or the category of a bucket: the column without its bin
// suffix (RUNTIME_BUCKET is RUNTIME), from a table of its own so both fronts word it the same
// (their axis titles differ: "seasons" here, "number of seasons" there), else a count alias
// (text2SqlDrillCountWord()), else the column name in plain words. The gender picks the French
// article.
function text2SqlDrillWord(column, lang) {
  let name = String(column || "").replace(/_(?:BUCKET|BAND|BIN|RANGE|START|MIN|LOW|FROM|DEBUT)(?:_MINUTES)?$/i, "").replace(/_(?:BUCKET|BAND|BIN|RANGE)$/i, "");
  if (!name) {
    name = String(column || "");
  }
  if (/^(duree|duration|runtime)/i.test(name)) {
    name = "RUNTIME";
  }
  const entry = T2S_DRILL_WORDS[name.toUpperCase()];
  if (entry) {
    return { label: t2sLang(lang) === "fr" ? entry[1] : entry[0], gender: entry[2] };
  }
  return text2SqlDrillCountWord(name, lang) || { label: prettyLabel(name).toLowerCase(), gender: "m" };
}

// 'Among the items counted in "<question>", list those whose <word> is <value>.' /
// 'Parmi les éléments comptés dans « <question> », liste ceux dont <le|la|l'><word> est <value>.';
// "" with no question or no value.
function text2SqlDrillQuestion(question, word, value, lang) {
  const q = String(question || "").replace(/\s+/g, " ").trim();
  const v = String(value ?? "").trim();
  if (!q || !v || !word?.label) {
    return "";
  }
  if (t2sLang(lang) === "fr") {
    const article = /^[aeiouyhâàéèêîïôû]/i.test(word.label) ? "l'" : word.gender === "f" ? "la " : "le ";
    return `Parmi les éléments comptés dans « ${q} », liste ceux dont ${article}${word.label} est ${v}.`;
  }
  return `Among the items counted in "${q}", list those whose ${word.label} is ${v}.`;
}

// The bucket of a histogram bin in a follow-up: its exact value for a step of 1 (or a bin whose
// end is its start), "between <low> and <high>" / "entre <low> et <high>" otherwise (the end: the
// bin's own, else start + width - 1 for whole numbers, else start + width), a text bin its label;
// "<n> minutes" on a runtime. "" for an empty bin.
function text2SqlDrillBinValue(bin, histogram, lang) {
  const count = Number(bin?.value);
  if (!bin || bin.empty || !Number.isFinite(count) || count <= 0) {
    return "";
  }
  if (bin.label !== null && bin.label !== undefined && String(bin.label).trim() !== "") {
    return String(bin.label).trim();
  }
  if (bin.low === null || bin.low === undefined || !Number.isFinite(Number(bin.low))) {
    return "";
  }
  const low = Number(bin.low);
  const unit = histogram?.unit || null;
  let high = bin.high === null || bin.high === undefined || !Number.isFinite(Number(bin.high)) ? null : Number(bin.high);
  const width = histogram?.width === null || histogram?.width === undefined ? null : Number(histogram.width);
  if (high === null && Number.isFinite(width) && width > 0 && width !== 1) {
    high = Number.isInteger(low) && Number.isInteger(width) ? low + width - 1 : low + width;
  }
  const suffix = unit === "minutes" ? " minutes" : "";
  const lowText = text2SqlBinValueText(low, unit);
  if (high === null || high === low) {
    return `${lowText}${suffix}`;
  }
  const highText = text2SqlBinValueText(high, unit);
  return t2sLang(lang) === "fr" ? `entre ${lowText} et ${highText}${suffix}` : `between ${lowText} and ${highText}${suffix}`;
}

// The bucket of a trend column in a follow-up: the year, "the 1980s" / "les années 1980" for a
// decade, the cell as is when it holds no year.
function text2SqlDrillPeriodValue(year, decade, raw, lang) {
  if (year === null || year === undefined) {
    return String(raw ?? "").trim();
  }
  if (decade) {
    return t2sLang(lang) === "fr" ? `les années ${year}` : `the ${year}s`;
  }
  return String(year);
}

// The follow-up of a share part, "" when the part asks none: one share alone, the rest of a share,
// no question or no label column.
function text2SqlDrillShareQuestion(upstream, segment, lang) {
  const share = upstream?.summary_facts?.share;
  if (!share || share.kind === "single" || segment?.rest || !share.label_column) {
    return "";
  }
  return text2SqlDrillQuestion(upstream?.question, text2SqlDrillWord(share.label_column, lang), segment?.label, lang);
}

// The follow-up of a histogram bin (by its position in model.bars), "" for an empty bin.
function text2SqlDrillHistogramQuestion(upstream, model, i, lang) {
  const bar = model?.bars?.[i];
  if (!bar || bar.empty) {
    return "";
  }
  const histogram = upstream?.summary_facts?.histogram;
  const bin = Array.isArray(histogram?.bins) ? histogram.bins[i] : null;
  return text2SqlDrillQuestion(upstream?.question, text2SqlDrillWord(model.column, lang), text2SqlDrillBinValue(bin, histogram, lang), lang);
}

// The follow-up of a trend column (by its position in model.bars).
function text2SqlDrillTrendQuestion(upstream, model, rows, i, lang) {
  const bar = model?.bars?.[i];
  if (!bar) {
    return "";
  }
  const records = (Array.isArray(rows) ? rows : []).map((item) => item?.data || item).filter((r) => r && typeof r === "object");
  const raw = records[bar.index]?.[model.period.name];
  return text2SqlDrillQuestion(upstream?.question, text2SqlDrillWord(model.period.name, lang),
    text2SqlDrillPeriodValue(bar.year, model.decade, raw, lang), lang);
}

function text2SqlFlagEmoji(code) {
  const text = String(code || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(text)) {
    return "";
  }
  return String.fromCodePoint(0x1f1e6 + text.charCodeAt(0) - 65, 0x1f1e6 + text.charCodeAt(1) - 65);
}

function text2SqlFoldName(text) {
  return String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

// The name a row shows: the place's own name when it is not the country's (England stays England
// under the United Kingdom flag), else the country's name in the UI language.
function text2SqlCountryName(entry, lang) {
  const fr = t2sLang(lang) === "fr";
  const names = entry?.name && typeof entry.name === "object" ? entry.name : null;
  const label = String(entry?.label || "").trim();
  if (label && (!names || text2SqlFoldName(label) !== text2SqlFoldName(names.en))) {
    return label;
  }
  return (names && (fr ? names.fr : names.en)) || label || String(entry?.code || "");
}

function text2SqlFlagModel(upstream, lang) {
  const countries = upstream?.summary_facts?.countries;
  const list = Array.isArray(countries?.countries) ? countries.countries : [];
  if (!list.length) {
    return null;
  }
  const values = list.map((c) => Number(c?.value)).filter((v) => Number.isFinite(v));
  const max = values.length ? Math.max(...values) : 0;
  const items = list.map((c) => {
    const value = c?.value === null || c?.value === undefined || !Number.isFinite(Number(c.value)) ? null : Number(c.value);
    const code = String(c?.code || "").toUpperCase();
    return {
      code,
      flag: c?.flag && code ? text2SqlFlagEmoji(code) : "",
      name: text2SqlCountryName(c, lang),
      value,
      valueText: value === null ? "" : text2SqlPlainNumber(value),
      pct: value !== null && max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0,
      index: Number.isInteger(c?.index) ? c.index : null,
    };
  });
  return { items, valueColumn: countries.value_column || "", source: countries.source || "" };
}

// With a count: "The first 13 countries by number of films; Japan leads with 93 films."
// Without: "Four countries: Angola, Australia, Namibia and South Africa."
// On the map (phase 3 lot B, onMap): the same sentence with "on the map" / "sur la carte" after
// its lead: "The first 50 countries by number of films on the map; United States leads with
// 3,957 films."
function text2SqlFlagSummary(upstream, { lang = "", spoken = false, hasMore = false, onMap = false } = {}) {
  const language = t2sLang(lang);
  const fr = language === "fr";
  const model = text2SqlFlagModel(upstream, language);
  if (!model) {
    return "";
  }
  const n = model.items.length;
  const facts = upstream?.summary_facts || {};
  const order = String(facts.order || "");
  const nText = n <= 12 && n > 1 ? text2SqlCountWord(n, "m", language) : String(n);
  const countries = fr ? "pays" : n === 1 ? "country" : "countries";
  const withValues = model.items.some((item) => item.value !== null);
  const where = onMap ? (fr ? " sur la carte" : " on the map") : "";
  if (withValues) {
    const ranking = Boolean(order) && order !== "collection" && order !== "date";
    let lead;
    if (ranking || hasMore) {
      lead = fr ? `les ${nText} premiers pays` : `the first ${nText} countries`;
      if (ranking) {
        lead += ` ${fr ? "par" : "by"} ${text2SqlMetricLabel(order, language)}`;
      }
    } else {
      lead = `${text2SqlCountWord(n, "m", language)} ${countries}`;
    }
    const top = model.items.reduce((best, item) => (item.value !== null && (best === null || item.value > best.value) ? item : best), null);
    const count = `${top.valueText} ${text2SqlCountedNoun(model.valueColumn, top.value, language)}`;
    const tail = fr ? `${top.name} arrive en tête avec ${count}` : `${top.name} leads with ${count}`;
    return `${capitalizeFirst(lead)}${where}${fr ? " ; " : "; "}${tail}.`;
  }
  const names = model.items.map((item) => item.name).filter(Boolean);
  const shown = names.slice(0, 5);
  let list;
  if (names.length > 5) {
    list = `${shown.join(", ")} ${fr ? `et ${names.length - 5} autres` : `and ${names.length - 5} more`}`;
  } else if (shown.length > 1) {
    list = `${shown.slice(0, -1).join(", ")} ${fr ? "et" : "and"} ${shown[shown.length - 1]}`;
  } else {
    list = shown.join("");
  }
  const lead = hasMore ? (fr ? `les ${nText} premiers pays` : `the first ${nText} countries`) : `${text2SqlCountWord(n, "m", language)} ${countries}`;
  return `${capitalizeFirst(lead)}${where}${fr ? " : " : ": "}${list}.`;
}

// Phase 3 lot B (contract table `map`). Pure functions, no DOM, pinned by
// tools/check-result-representations.mjs with the p3b-* fixtures and the outline itself; the
// same shades, legend and notes as t2s-front (f_t2srep_map_model). The shading steps are the
// API's (summary_facts.map.steps), never recomputed, so both fronts shade a country alike.
// Five tones, dim to bright on the dark theme (the light-to-dark ramp of a choropleth, its anchor
// flipped for a dark surface): k steps use tones spread over the five, one step the brightest.
function text2SqlMapTone(step, steps) {
  if (steps <= 1) {
    return 4;
  }
  return Math.round((step * 4) / (steps - 1));
}

function text2SqlMapStepText(step) {
  const lo = text2SqlPlainNumber(step.min);
  return Number(step.min) === Number(step.max) ? lo : `${lo}-${text2SqlPlainNumber(step.max)}`;
}

// {width, height, land, countries, rows, legend, legendTitle, hint, offText}, or null without the
// facts or the outline. A country is drawn when the outline has its ISO numeric code as a shape or
// a dot (several rows of one country, England and Scotland, are one country with both names and
// the sum of their counts); the others are listed in offText, under the map.
function text2SqlMapModel(upstream, lang, world) {
  const flags = text2SqlFlagModel(upstream, lang);
  const facts = upstream?.summary_facts?.map;
  const list = upstream?.summary_facts?.countries?.countries;
  if (!flags || !facts || !Array.isArray(list) || !world || typeof world.shapes !== "object") {
    return null;
  }
  const fr = t2sLang(lang) === "fr";
  const shapes = world.shapes || {};
  const dotsAt = world.dots || {};
  const width = Number(world.width) || 1;
  const height = Number(world.height) || 1;
  const steps = (Array.isArray(facts.steps) ? facts.steps : [])
    .filter((st) => Number.isFinite(Number(st?.min)) && Number.isFinite(Number(st?.max)));
  const groups = new Map();
  const off = [];
  const rowsOut = [];
  flags.items.forEach((item, i) => {
    const numeric = String(list[i]?.numeric || "");
    const placed = numeric && (shapes[numeric] || dotsAt[numeric]) ? numeric : "";
    rowsOut.push({ name: item.name, valueText: item.valueText, onMap: Boolean(placed) });
    if (!placed) {
      off.push(item);
      return;
    }
    let group = groups.get(placed);
    if (!group) {
      group = { numeric: placed, names: [], value: null };
      groups.set(placed, group);
    }
    if (item.name && !group.names.includes(item.name)) {
      group.names.push(item.name);
    }
    if (item.value !== null) {
      group.value = (group.value ?? 0) + item.value;
    }
  });
  const valueColumn = flags.valueColumn;
  const countries = [...groups.values()].map((group) => {
    let tone = null;
    if (steps.length && group.value !== null) {
      let step = steps.findIndex((st) => group.value <= Number(st.max));
      if (step < 0) {
        step = steps.length - 1;
      }
      tone = text2SqlMapTone(step, steps.length);
    }
    const name = group.names.join(", ");
    const valueText = group.value === null ? "" : text2SqlPlainNumber(group.value);
    const label = valueText ? `${name}${fr ? " : " : ": "}${valueText} ${text2SqlCountedNoun(valueColumn, group.value, lang)}` : name;
    const at = dotsAt[group.numeric];
    return {
      numeric: group.numeric,
      name,
      value: group.value,
      valueText,
      label,
      tone,
      shape: shapes[group.numeric] || "",
      dot: Array.isArray(at) ? { left: Math.round((at[0] / width) * 10000) / 100, top: Math.round((at[1] / height) * 10000) / 100 } : null,
    };
  });
  const land = Object.keys(shapes).filter((key) => !groups.has(key)).sort().map((key) => shapes[key]).join("") + (world.other || "");
  const withValues = countries.some((c) => c.valueText);
  const offText = off.length
    ? `${fr ? "Hors carte : " : "Not on the map: "}${off.map((item) => (item.valueText ? `${item.name} (${item.valueText})` : item.name)).join(", ")}.`
    : "";
  return {
    width,
    height,
    land,
    countries,
    rows: rowsOut,
    legend: steps.map((st, i) => ({ text: text2SqlMapStepText(st), tone: text2SqlMapTone(i, steps.length) })),
    legendTitle: steps.length ? capitalizeFirst(text2SqlMetricLabel(valueColumn, lang)) : "",
    hint: withValues
      ? (fr ? "Touchez ou survolez un pays pour voir son nombre." : "Tap or hover over a country to see its count.")
      : (fr ? "Touchez ou survolez un pays pour voir son nom." : "Tap or hover over a country to see its name."),
    offText,
  };
}

// Phase 3 lot D (contract table `map`, summary_facts.places). Pure functions, no DOM, pinned by
// tools/check-result-representations.mjs with the p3d-* fixtures and the outline itself; the
// same model and sentence as t2s-front (f_t2srep_place_map_model, f_t2srep_caption_places), both
// written from one Python reference. The places, their position and their kind (a pin for a point,
// an area for a country or a region) are the API's: never re-read from the rows. The outline's
// own `projection` (Equal Earth, as tools/build-world-map.py) places a latitude and a longitude on
// it; the frame is cut around the marks.
const T2S_PLACE_TYPE_WORDS = {
  city: ["City", "Ville"],
  region: ["Region", "Région"],
  country: ["Country", "Pays"],
  structure: ["Site", "Site"],
  nature: ["Natural site", "Site naturel"],
  island: ["Island", "Île"],
  fiction: ["Fictional place", "Lieu fictif"],
};
const T2S_PLACE_REASONS = {
  fiction: ["a fictional place", "lieu fictif"],
  "no-coordinates": ["no coordinates", "sans coordonnées"],
};

function text2SqlPlaceTypeWord(type, lang) {
  const words = T2S_PLACE_TYPE_WORDS[String(type || "")] || ["Place", "Lieu"];
  return t2sLang(lang) === "fr" ? words[1] : words[0];
}

function text2SqlPlaceReasonText(reason, lang) {
  const words = T2S_PLACE_REASONS[String(reason || "")] || T2S_PLACE_REASONS["no-coordinates"];
  return t2sLang(lang) === "fr" ? words[1] : words[0];
}

function text2SqlPlaceLabel(label, lang) {
  return label ? String(label) : t2sLang(lang) === "fr" ? "Lieu" : "Place";
}

// Up to twelve in words, else digits with a thousands comma, in both languages.
function text2SqlPlaceCount(n, lang) {
  const words = T2S_COUNT_WORDS[t2sLang(lang) === "fr" ? "fr" : "en"];
  return n >= 0 && n <= 12 ? words[n] : new Intl.NumberFormat("en-US").format(n);
}

// Pins and areas in row order (by index): the numbering of the map and of the list.
function text2SqlPlaceMarks(places) {
  const pins = (Array.isArray(places?.pins) ? places.pins : []).map((p) => ({ ...p, kind: "pin" }));
  const areas = (Array.isArray(places?.areas) ? places.areas : []).map((p) => ({ ...p, kind: "area" }));
  return pins.concat(areas).sort((a, b) => Number(a.index) - Number(b.index));
}

// "Five places on the map: London, Spain, Morocco and two more." / "Tokyo sur la carte." The
// names: all of them up to four, else the first three and "and N more"; one place off the map is
// named with its reason, several are counted. "" without a located place.
function text2SqlPlaceMapSummary(upstream, { lang = "" } = {}) {
  const places = upstream?.summary_facts?.places;
  const fr = t2sLang(lang) === "fr";
  const marks = text2SqlPlaceMarks(places);
  const n = marks.length;
  if (!n) {
    return "";
  }
  const names = marks.map((m) => text2SqlPlaceLabel(m.label, lang));
  const join = (list) => (list.length === 1 ? list[0] : `${list.slice(0, -1).join(", ")}${fr ? " et " : " and "}${list[list.length - 1]}`);
  let s;
  if (n === 1) {
    s = fr ? `${names[0]} sur la carte` : `${names[0]} on the map`;
  } else {
    const head = capitalizeFirst(text2SqlPlaceCount(n, lang)) + (fr ? " lieux sur la carte" : " places on the map");
    let listed;
    if (n <= 4) {
      listed = join(names);
    } else {
      const more = text2SqlPlaceCount(n - 3, lang);
      listed = `${names.slice(0, 3).join(", ")}${fr ? ` et ${more} autres` : ` and ${more} more`}`;
    }
    s = fr ? `${head} : ${listed}` : `${head}: ${listed}`;
  }
  const off = Array.isArray(places?.unlocated) ? places.unlocated : [];
  if (off.length === 1) {
    const label = text2SqlPlaceLabel(off[0].label, lang);
    const reason = text2SqlPlaceReasonText(off[0].reason, lang);
    s += fr ? ` ; ${label} n'y figure pas (${reason})` : `; ${label} is not on it (${reason})`;
  } else if (off.length > 1) {
    const count = text2SqlPlaceCount(off.length, lang);
    s += fr ? ` ; ${count} autres n'y figurent pas` : `; ${count} more are not on it`;
  }
  return `${s}.`;
}

// Equal Earth, the constants of tools/build-world-map.py, then the outline's own frame:
// [x, y] in the outline's units.
function text2SqlEqualEarth(lat, lon, world) {
  const pr = world.projection;
  const A1 = 1.340264;
  const A2 = -0.081106;
  const A3 = 0.000893;
  const A4 = 0.003796;
  const M = Math.sqrt(3) / 2;
  const lam = (Number(lon) * Math.PI) / 180;
  const phi = (Number(lat) * Math.PI) / 180;
  const theta = Math.asin(M * Math.sin(phi));
  const t2 = theta * theta;
  const t6 = t2 * t2 * t2;
  const ex = (lam * Math.cos(theta)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)));
  const ey = theta * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [(ex + Number(pr.x_max)) * Number(pr.scale), -ey * Number(pr.scale) - Number(pr.y0)];
}

// The viewBox around the points: their box grown by 30% plus 40 units, at least 160 x 100, the
// ratio kept between 1.25 and 2.2, inside the outline (the whole outline when larger).
function text2SqlPlaceMapFrame(points, world) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [xMin, xMax, yMin, yMax] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let w = Math.max((xMax - xMin) * 1.3 + 40, 160);
  let h = Math.max((yMax - yMin) * 1.3 + 40, 100);
  if (w / h > 2.2) {
    h = w / 2.2;
  }
  if (w / h < 1.25) {
    w = h * 1.25;
  }
  const cx = (xMax + xMin) / 2;
  const cy = (yMax + yMin) / 2;
  const W = Number(world.width);
  const H = Number(world.height);
  let x0;
  let y0;
  if (w >= W) {
    x0 = 0;
    w = W;
  } else {
    x0 = Math.min(Math.max(cx - w / 2, 0), W - w);
  }
  if (h >= H) {
    y0 = 0;
    h = H;
  } else {
    y0 = Math.min(Math.max(cy - h / 2, 0), H - h);
  }
  x0 = Math.floor(x0);
  y0 = Math.floor(y0);
  return { x: x0, y: y0, width: Math.min(Math.ceil(w), W - x0), height: Math.min(Math.ceil(h), H - y0) };
}

// The marks drawn on the map: marks of one kind (pin or area) closer than 5.5 percent of the
// frame's width share one disc or ring, greedy in number order, placed at the first member (top is
// rescaled by height / width, so the distance is the one the eye sees). A group: {kind, n,
// members, left, top, text ("5", or "1+3" for four marks), tip}. The list keeps every mark.
const T2S_PLACE_GROUP_DISTANCE = 5.5;
function text2SqlPlaceMapGroups(marks, frame) {
  const ratio = frame.height / frame.width;
  const out = [];
  marks.forEach((m) => {
    const group = out.find((g) => g.kind === m.kind
      && Math.hypot(m.left - g.left, (m.top - g.top) * ratio) < T2S_PLACE_GROUP_DISTANCE);
    if (group) {
      group.members.push(m.n);
      group.labels.push(`${m.n}. ${m.label}`);
    } else {
      out.push({ kind: m.kind, n: m.n, members: [m.n], left: m.left, top: m.top, labels: [`${m.n}. ${m.label}`], typeText: m.typeText, label: m.label });
    }
  });
  return out.map((g) => {
    const extra = g.members.length - 1;
    return {
      kind: g.kind,
      n: g.n,
      members: g.members,
      left: g.left,
      top: g.top,
      text: extra ? `${g.n}+${extra}` : String(g.n),
      tip: extra ? g.labels.join(", ") : `${g.n}. ${g.label} · ${g.typeText}`,
    };
  });
}

// VOICE-AGENT-269. Zoom on the map of places: the + and - buttons (one step doubles or halves),
// pinch, Ctrl + wheel (a trackpad pinch), drag once zoomed, a tap on a shared disc ("1+3") that
// frames its places, and the voice tool zoom_map. The 110m outline has no detail inside a
// country, so zooming spreads the marks apart rather than revealing streets: the groups are
// recomputed for every view, and "1+3" splits once its places are far enough apart on screen.
// A view is {zoom, cx, cy}: the default frame divided by zoom, centred on (cx, cy) in outline
// units, kept inside the outline. No view is the default frame, unchanged (the frame both fronts
// pin). Same constants and rules as t2s-front (f_t2srep_place_map_js()).
const T2S_PLACE_ZOOM_STEP = 2;
const T2S_PLACE_ZOOM_MIN_WIDTH = 0.5; // outline units, about a tenth of a degree of longitude
const T2S_PLACE_FIT_MIN_WIDTH = 2; // the tightest frame a fit asks for, about 30 km wide

function text2SqlPlaceMaxZoom(base) {
  return Math.max(1, base.width / T2S_PLACE_ZOOM_MIN_WIDTH);
}

function text2SqlPlaceZoomFrame(base, world, view) {
  if (!view) {
    return base;
  }
  const zoom = Math.min(Math.max(Number(view.zoom) || 1, 1), text2SqlPlaceMaxZoom(base));
  if (zoom === 1) {
    return base;
  }
  const W = Number(world.width);
  const H = Number(world.height);
  const w = base.width / zoom;
  const h = base.height / zoom;
  const cx = Number.isFinite(Number(view.cx)) ? Number(view.cx) : base.x + base.width / 2;
  const cy = Number.isFinite(Number(view.cy)) ? Number(view.cy) : base.y + base.height / 2;
  const r = (v) => Math.round(v * 10000) / 10000;
  return {
    x: r(Math.min(Math.max(cx - w / 2, 0), W - w)),
    y: r(Math.min(Math.max(cy - h / 2, 0), H - h)),
    width: r(w),
    height: r(h),
  };
}

// The view one step in (direction 1) or out (-1) from `view`, around its centre; zoom 1 is no view.
// Given the points, a step in that would leave no place in the frame centres instead on the place
// with the most others within the new frame's reach, the nearest on a tie (three steps in on
// Amélie's map left an empty frame between Paris and Cologne; this goes to Paris's four places).
function text2SqlPlaceZoomStep(base, view, direction, points = null) {
  const zoom = Math.min(Math.max((Number(view?.zoom) || 1) * (direction > 0 ? T2S_PLACE_ZOOM_STEP : 1 / T2S_PLACE_ZOOM_STEP), 1),
    text2SqlPlaceMaxZoom(base));
  if (zoom <= 1) {
    return null;
  }
  const next = {
    zoom,
    cx: Number.isFinite(Number(view?.cx)) ? Number(view.cx) : base.x + base.width / 2,
    cy: Number.isFinite(Number(view?.cy)) ? Number(view.cy) : base.y + base.height / 2,
  };
  if (direction > 0 && Array.isArray(points) && points.length) {
    const w = base.width / zoom;
    const h = base.height / zoom;
    const inside = points.some((p) => Math.abs(p[0] - next.cx) <= w / 2 && Math.abs(p[1] - next.cy) <= h / 2);
    if (!inside) {
      const score = (p) => points.filter((q) => Math.abs(q[0] - p[0]) <= w / 2 && Math.abs(q[1] - p[1]) <= h / 2).length;
      const dist = (p) => Math.hypot(p[0] - next.cx, p[1] - next.cy);
      const near = points.reduce((a, p) => (score(p) > score(a) || (score(p) === score(a) && dist(p) < dist(a)) ? p : a));
      next.cx = near[0];
      next.cy = near[1];
    }
  }
  return next;
}

// The view that frames these points (outline units) as tightly as the floor allows, the default
// frame's ratio kept: their box grown by half, at least T2S_PLACE_FIT_MIN_WIDTH wide. Null when
// that is no closer than the default frame.
function text2SqlPlaceFitView(points, base) {
  if (!Array.isArray(points) || !points.length) {
    return null;
  }
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const ratio = base.width / base.height;
  let w = Math.max((Math.max(...xs) - Math.min(...xs)) * 1.5, T2S_PLACE_FIT_MIN_WIDTH);
  const h = Math.max((Math.max(...ys) - Math.min(...ys)) * 1.5, T2S_PLACE_FIT_MIN_WIDTH / ratio);
  w = Math.max(w, h * ratio);
  const zoom = Math.min(base.width / w, text2SqlPlaceMaxZoom(base));
  if (zoom <= 1) {
    return null;
  }
  return { zoom, cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 };
}

// The marks a spoken or typed place name designates: its number ("2"), else the marks whose
// folded label equals it, else those whose label contains it or is contained in it ("Paris" finds
// "Paris"; "Montmartre district" finds "Montmartre").
function text2SqlPlaceFindMarks(marks, place) {
  const fold = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const wanted = fold(place);
  if (!wanted) {
    return [];
  }
  if (/^\d+$/.test(wanted)) {
    return marks.filter((m) => m.n === Number(wanted));
  }
  const exact = marks.filter((m) => fold(m.label) === wanted);
  if (exact.length) {
    return exact;
  }
  return marks.filter((m) => {
    const label = fold(m.label);
    return label && (label.includes(wanted) || wanted.includes(label));
  });
}

// {viewBox, frame, base, points, marks, groups, offText, caption}, or null without
// summary_facts.places, without a located place, or without the outline and its projection (the
// renderer then draws the cards). A mark: {n, kind, index, id, label, typeText, left, top}, left
// and top in percent of the frame. `view` (VOICE-AGENT-269) zooms the frame; marks outside it stay
// in `marks` (the list) and leave `groups` (the map).
function text2SqlPlaceMapModel(upstream, lang, world, view = null) {
  const facts = upstream?.summary_facts?.places;
  if (!facts || !Number(facts.located) || !world || !world.projection) {
    return null;
  }
  const fr = t2sLang(lang) === "fr";
  const located = text2SqlPlaceMarks(facts).filter((m) => Number.isFinite(Number(m.lat)) && Number.isFinite(Number(m.lon)));
  if (!located.length) {
    return null;
  }
  const points = located.map((m) => text2SqlEqualEarth(m.lat, m.lon, world));
  const base = text2SqlPlaceMapFrame(points, world);
  const frame = text2SqlPlaceZoomFrame(base, world, view);
  const marks = located.map((m, i) => ({
    n: i + 1,
    kind: m.kind,
    index: m.index,
    id: m.id,
    label: text2SqlPlaceLabel(m.label, lang),
    typeText: text2SqlPlaceTypeWord(m.type, lang),
    left: Math.round(((points[i][0] - frame.x) / frame.width) * 100 * 100) / 100,
    top: Math.round(((points[i][1] - frame.y) / frame.height) * 100 * 100) / 100,
  }));
  const off = (Array.isArray(facts.unlocated) ? facts.unlocated : [])
    .map((u) => `${text2SqlPlaceLabel(u.label, lang)} (${text2SqlPlaceReasonText(u.reason, lang)})`);
  const offText = off.length ? `${fr ? "Absents de la carte : " : "Not on the map: "}${off.join(", ")}.` : "";
  const inFrame = frame === base ? marks
    : marks.filter((m) => m.left >= 0 && m.left <= 100 && m.top >= 0 && m.top <= 100);
  return {
    viewBox: `${frame.x} ${frame.y} ${frame.width} ${frame.height}`,
    frame,
    base,
    points,
    marks,
    groups: text2SqlPlaceMapGroups(inFrame, frame),
    offText,
    caption: text2SqlPlaceMapSummary(upstream, { lang }),
  };
}

// Phase 3 lot A (contract table `scatter`). Pure functions, no DOM, pinned by
// tools/check-result-representations.mjs with the p3a-* fixtures; the same ticks, words and
// sentences as t2s-front (f_t2srep_scatter_model, f_t2srep_caption_scatter). The points are the
// API's (summary_facts.scatter): never re-read from the rows, so the two fronts plot the same.
// [EN name, EN "without ..." object, FR name, FR "sans ..." object, FR "de ..." form]
const T2S_SCATTER_WORDS = {
  budget: ["budget", "a budget", "budget", "budget", "du budget"],
  revenue: ["box-office revenue", "box-office revenue", "recettes", "recettes", "des recettes"],
  profit: ["profit", "a profit", "bénéfice", "bénéfice", "du bénéfice"],
  runtime: ["runtime", "a runtime", "durée", "durée", "de la durée"],
  seasons: ["number of seasons", "a season count", "nombre de saisons", "nombre de saisons", "du nombre de saisons"],
  episodes: ["number of episodes", "an episode count", "nombre d'épisodes", "nombre d'épisodes", "du nombre d'épisodes"],
  popularity: ["popularity", "a popularity", "popularité", "popularité", "de la popularité"],
  age: ["age", "an age", "âge", "âge", "de l'âge"],
  rating_imdb: ["IMDb rating", "an IMDb rating", "note IMDb", "note IMDb", "de la note IMDb"],
  rating_tmdb: ["TMDb rating", "a TMDb rating", "note TMDb", "note TMDb", "de la note TMDb"],
  rating: ["rating", "a rating", "note", "note", "de la note"],
  votes_imdb: ["IMDb votes", "IMDb votes", "votes IMDb", "votes IMDb", "des votes IMDb"],
  votes: ["votes", "votes", "votes", "votes", "des votes"],
  year_birth: ["birth year", "a birth year", "année de naissance", "année de naissance", "de l'année de naissance"],
  year_death: ["death year", "a death year", "année de décès", "année de décès", "de l'année de décès"],
  year_air: ["first air year", "a first air date", "année de première diffusion", "date de diffusion", "de l'année de première diffusion"],
  year_release: ["release year", "a release year", "année de sortie", "année de sortie", "de l'année de sortie"],
  year: ["year", "a year", "année", "année", "de l'année"],
};

// The words of one axis: {name, without, of} ("budget", "a budget" / "budget", "du budget").
function text2SqlScatterWords(axis, lang) {
  const fr = t2sLang(lang) === "fr";
  const quantity = String(axis?.quantity || "");
  const column = String(axis?.column || "").toUpperCase();
  let key = quantity;
  if (quantity === "rating") {
    key = /IMDB/.test(column) ? "rating_imdb" : /VOTE_AVERAGE|TMDB/.test(column) ? "rating_tmdb" : "rating";
  } else if (quantity === "votes") {
    key = /IMDB/.test(column) ? "votes_imdb" : "votes";
  } else if (quantity === "year") {
    key = /BIRTH/.test(column) ? "year_birth" : /DEATH/.test(column) ? "year_death"
      : /AIR/.test(column) ? "year_air" : /RELEASE/.test(column) ? "year_release" : "year";
  }
  const entry = T2S_SCATTER_WORDS[key];
  if (entry) {
    return fr ? { name: entry[2], without: entry[3], of: entry[4] } : { name: entry[0], without: entry[1], of: "" };
  }
  const name = text2SqlMetricLabel(axis?.column, lang);
  return { name, without: name, of: /^[aeiouyéèêàâîôûh]/i.test(name) ? `de l'${name}` : `du ${name}` };
}

// "Budget ($)", "Runtime (min)", "IMDb votes (log scale)" / "Votes IMDb (échelle log)".
function text2SqlScatterAxisTitle(axis, lang) {
  const fr = t2sLang(lang) === "fr";
  const words = text2SqlScatterWords(axis, lang);
  const unit = axis?.unit === "usd" ? " ($)" : axis?.unit === "minutes" ? " (min)" : "";
  const log = axis?.scale === "log" ? (fr ? " (échelle log)" : " (log scale)") : "";
  return `${capitalizeFirst(words.name)}${unit}${log}`;
}

function text2SqlTrimNumber(n, digits) {
  return String(Number(Number(n).toFixed(digits)));
}

// A tick: money and big counts in the short form ($150M, $1.5B, 10K, 2.5M), a year bare.
function text2SqlScatterTickText(value, axis) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return "";
  }
  const unit = axis?.unit || null;
  if (unit === "year") {
    return String(Math.round(n));
  }
  const abs = Math.abs(n);
  const short = (v) => {
    if (v >= 1e9) return `${text2SqlTrimNumber(v / 1e9, 2)}B`;
    if (v >= 1e6) return `${text2SqlTrimNumber(v / 1e6, 2)}M`;
    if (v >= 1e3) return `${text2SqlTrimNumber(v / 1e3, 2)}K`;
    return text2SqlTrimNumber(v, 2);
  };
  if (unit === "usd") {
    return `${n < 0 ? "-" : ""}$${short(abs)}`;
  }
  if (abs >= 1000 && unit !== "minutes") {
    return `${n < 0 ? "-" : ""}${short(abs)}`;
  }
  return text2SqlPlainNumber(n);
}

// A point's value in words: "$160M", "148 min", "1958", "8.4", "2,482,559"; spoken spells the
// money and the minutes out.
function text2SqlScatterValueText(value, axis, lang, spoken = false) {
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return "";
  }
  const unit = axis?.unit || null;
  if (spoken && (unit === "usd" || unit === "minutes")) {
    return spokenMetricValue(n, unit, lang);
  }
  if (unit === "usd") {
    return formatMoney(n) || "$0";
  }
  if (unit === "minutes") {
    return `${text2SqlPlainNumber(n)} min`;
  }
  if (unit === "year") {
    return String(Math.round(n));
  }
  if (unit === "rating") {
    return n.toFixed(1);
  }
  return text2SqlPlainNumber(n);
}

function text2SqlNiceStep(raw) {
  if (!(raw > 0) || !Number.isFinite(raw)) {
    return 1;
  }
  const power = 10 ** Math.floor(Math.log10(raw));
  const f = raw / power;
  const m = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return m * power;
}

// Four to six round ticks over the axis's values; decades on a log axis. Positions 0 to 100.
function text2SqlScatterTicks(axis) {
  const lo0 = Number(axis?.min);
  const hi0 = Number(axis?.max);
  if (!Number.isFinite(lo0) || !Number.isFinite(hi0)) {
    return null;
  }
  if (axis?.scale === "log" && lo0 > 0) {
    let e0 = Math.floor(Math.log10(lo0));
    let e1 = Math.ceil(Math.log10(hi0));
    if (e1 <= e0) {
      e1 = e0 + 1;
    }
    const every = e1 - e0 > 6 ? 2 : 1;
    const ticks = [];
    for (let e = e0; e <= e1; e += every) {
      ticks.push(10 ** e);
    }
    const span = e1 - e0;
    return {
      lo: 10 ** e0,
      hi: 10 ** e1,
      log: true,
      pos: (v) => ((Math.log10(Number(v)) - e0) / span) * 100,
      ticks: ticks.map((v) => ({ value: v, pos: ((Math.log10(v) - e0) / span) * 100, text: text2SqlScatterTickText(v, axis) })),
    };
  }
  let lo = lo0;
  let hi = hi0;
  if (hi === lo) {
    const pad = lo ? Math.abs(lo) * 0.1 : 1;
    lo -= pad;
    hi += pad;
  }
  let step = text2SqlNiceStep((hi - lo) / 4);
  const whole = ["year", "count"].includes(axis?.unit) || ["seasons", "episodes", "year"].includes(axis?.quantity);
  if (whole) {
    step = Math.max(1, Math.ceil(step));
  }
  let start = Math.floor(lo / step) * step;
  const end = Math.max(Math.ceil(hi / step) * step, start + step);
  // A point exactly on the low edge would sit on the axis line, among the tick labels: one more
  // step on that side, never below 0 for a quantity that cannot be negative. The far edges keep
  // their round value: a dot there stays inside the frame's margin.
  if (start === lo && lo !== 0) {
    start = lo > 0 && start - step < 0 ? 0 : start - step;
  }
  const ticks = [];
  for (let i = 0; i <= 12; i += 1) {
    const v = Number((start + i * step).toPrecision(12));
    if (v > end + step / 1000) {
      break;
    }
    ticks.push(v);
  }
  const span = end - start;
  return {
    lo: start,
    hi: end,
    log: false,
    pos: (v) => ((Number(v) - start) / span) * 100,
    ticks: ticks.map((v) => ({ value: v, pos: ((v - start) / span) * 100, text: text2SqlScatterTickText(v, axis) })),
  };
}

// The plot: the two axes with their titles and ticks, one entry per point with its place (left
// and top in percent of the plot), its title and both values, the highest point first chosen.
function text2SqlScatterModel(upstream, lang) {
  const scatter = upstream?.summary_facts?.scatter;
  const points = Array.isArray(scatter?.points) ? scatter.points : [];
  if (!scatter?.x || !scatter?.y || points.length < 2) {
    return null;
  }
  const xTicks = text2SqlScatterTicks(scatter.x);
  const yTicks = text2SqlScatterTicks(scatter.y);
  if (!xTicks || !yTicks) {
    return null;
  }
  const fr = t2sLang(lang) === "fr";
  const xWords = text2SqlScatterWords(scatter.x, lang);
  const yWords = text2SqlScatterWords(scatter.y, lang);
  const yMax = Number.isInteger(scatter?.extremes?.y_max) ? scatter.extremes.y_max : -1;
  const sep = fr ? " : " : ": ";
  const items = points.map((p, i) => {
    const xText = text2SqlScatterValueText(p?.x, scatter.x, lang);
    const yText = text2SqlScatterValueText(p?.y, scatter.y, lang);
    const label = String(p?.label ?? "").trim() || String(p?.id ?? "");
    return {
      index: Number.isInteger(p?.index) ? p.index : null,
      label,
      left: Math.round(xTicks.pos(p?.x) * 100) / 100,
      top: Math.round((100 - yTicks.pos(p?.y)) * 100) / 100,
      xText,
      yText,
      values: `${capitalizeFirst(xWords.name)} ${xText} · ${capitalizeFirst(yWords.name)} ${yText}`,
      aria: `${label}${sep}${xWords.name} ${xText}, ${yWords.name} ${yText}`,
      highest: i === yMax,
    };
  });
  return {
    x: { ...scatter.x, title: text2SqlScatterAxisTitle(scatter.x, lang), name: xWords.name, ticks: xTicks.ticks },
    y: { ...scatter.y, title: text2SqlScatterAxisTitle(scatter.y, lang), name: yWords.name, ticks: yTicks.ticks },
    points: items,
    highlight: yMax >= 0 && yMax < items.length ? yMax : 0,
    count: Number(scatter.count) || points.length,
    plotted: Number(scatter.plotted) || points.length,
  };
}

// "18 films, runtime against IMDb rating; highest IMDb rating: Paths of Glory, 8.4."
// "18 of 31 films, budget against box-office revenue (13 without a budget or box-office
// revenue); highest box-office revenue: The Odyssey, $1.8B."
// "18 films sur 31, recettes en fonction du budget (13 sans budget ou sans recettes) ; maximum
// des recettes : L'Odyssée, $1.8B."
function text2SqlScatterSummary(upstream, { lang = "", spoken = false, hasMore = false } = {}) {
  const language = t2sLang(lang);
  const fr = language === "fr";
  const scatter = upstream?.summary_facts?.scatter;
  const points = Array.isArray(scatter?.points) ? scatter.points : [];
  if (!scatter?.x || !scatter?.y || !points.length) {
    return "";
  }
  const count = Number(scatter.count) || points.length;
  const plotted = Number(scatter.plotted) || points.length;
  const entry = T2S_ROW_NOUNS[text2SqlRowNounKey(text2SqlResultColumns(upstream), upstream?.result)];
  const noun = fr ? entry[count === 1 ? 3 : 2] : entry[count === 1 ? 1 : 0];
  const first = entry[4] === "f" ? "premières" : "premiers";
  let lead;
  if (plotted >= count) {
    lead = hasMore ? (fr ? `les ${count} ${first} ${noun}` : `the first ${count} ${noun}`) : `${count} ${noun}`;
  } else if (fr) {
    lead = hasMore ? `${plotted} des ${count} ${first} ${noun}` : `${plotted} ${noun} sur ${count}`;
  } else {
    lead = hasMore ? `${plotted} of the first ${count} ${noun}` : `${plotted} of ${count} ${noun}`;
  }
  const xw = text2SqlScatterWords(scatter.x, language);
  const yw = text2SqlScatterWords(scatter.y, language);
  let text = `${capitalizeFirst(lead)}, ${fr ? `${yw.name} en fonction ${xw.of}` : `${xw.name} against ${yw.name}`}`;
  const left = count - plotted;
  if (left > 0) {
    const mx = Number(scatter?.missing?.x) || 0;
    const my = Number(scatter?.missing?.y) || 0;
    let what;
    if (fr) {
      what = mx && my ? `sans ${xw.without} ou sans ${yw.without}` : mx ? `sans ${xw.without}` : `sans ${yw.without}`;
    } else {
      what = `without ${mx && my ? `${xw.without} or ${yw.without}` : mx ? xw.without : yw.without}`;
    }
    text += ` (${left} ${what})`;
  }
  const yMax = Number.isInteger(scatter?.extremes?.y_max) ? points[scatter.extremes.y_max] : null;
  const label = String(yMax?.label ?? "").trim();
  if (yMax && label) {
    const value = text2SqlScatterValueText(yMax.y, scatter.y, language, spoken);
    text += fr ? ` ; maximum ${yw.of} : ${label}, ${value}` : `; highest ${yw.name}: ${label}, ${value}`;
  }
  return `${text}.`;
}

// Phase 3 lot C (contract table `hierarchy`). Pure functions, no DOM, pinned by
// tools/check-result-representations.mjs with the p3c-* fixtures; the same groups, names and
// sentence as t2s-front (f_t2srep_hierarchy_model(), f_t2srep_caption_hierarchy()). The groups,
// their order and their counts are the API's (summary_facts.hierarchy), never recomputed.
// [English plural, French plural, French gender] of what a level groups (`kind`) and of the leaves.
const T2S_HIERARCHY_KINDS = {
  trilogy: ["trilogies", "trilogies", "f"], saga: ["sagas", "sagas", "f"], franchise: ["franchises", "franchises", "f"],
  universe: ["universes", "univers", "m"], collection: ["collections", "collections", "f"], region: ["regions", "régions", "f"],
  state: ["states", "États", "m"], nation: ["nations", "nations", "f"], country: ["countries", "pays", "m"],
  province: ["provinces", "provinces", "f"], county: ["counties", "comtés", "m"], department: ["departments", "départements", "m"],
  city: ["cities", "villes", "f"], actor: ["actors", "acteurs", "m"], director: ["directors", "réalisateurs", "m"],
  company: ["companies", "sociétés", "f"], network: ["networks", "chaînes", "f"], genre: ["genres", "genres", "m"],
  person: ["people", "personnes", "f"], group: ["groups", "groupes", "m"],
};
const T2S_HIERARCHY_LEAVES = {
  ID_MOVIE: ["films", "films", "m"], ID_SERIE: ["series", "séries", "f"], ID_CONTENT: ["titles", "titres", "m"],
  ID_PERSON: ["people", "personnes", "f"], ID_LOCATION: ["places", "lieux", "m"],
  ID_T2S_COLLECTION: ["collections", "collections", "f"], ID_COLLECTION: ["collections", "collections", "f"],
  ID_COMPANY: ["companies", "sociétés", "f"], ID_NETWORK: ["networks", "chaînes", "f"],
};

function text2SqlHierarchyKind(kind) {
  return T2S_HIERARCHY_KINDS[String(kind || "")] || T2S_HIERARCHY_KINDS.group;
}

// The leaves' noun: films and series mixed are titles, one type alone takes its own noun.
function text2SqlHierarchyLeafNoun(idColumn, records) {
  let key = String(idColumn || "").toUpperCase();
  if (key === "ID_CONTENT") {
    const types = new Set(records.map((r) => String(r?.CONTENT_TYPE || "")));
    if (types.size === 1 && types.has("movie")) {
      key = "ID_MOVIE";
    } else if (types.size === 1 && types.has("serie")) {
      key = "ID_SERIE";
    }
  }
  return T2S_HIERARCHY_LEAVES[key] || ["results", "résultats", "m"];
}

// {image, groups}, or null without the facts. A group: {name, unnamed, count, record, groups,
// leaves}; `record` the group's own entity when its level has an id ({ID_T2S_COLLECTION, the name
// column}); a leaf: {index, record, title, year}. The leaf's record is the whole row when the leaf
// is the row's own entity (`leaf.image`), else its id and name alone, so a film beside its
// collection never shows the collection's poster nor opens the collection.
function text2SqlHierarchyModel(upstream, lang) {
  const facts = upstream?.summary_facts?.hierarchy;
  if (!facts || !Array.isArray(facts.groups) || !Array.isArray(facts.levels) || !facts.levels.length || !facts.leaf) {
    return null;
  }
  const fr = t2sLang(lang) === "fr";
  const records = (Array.isArray(upstream?.result) ? upstream.result : []).map((row) => row?.data || row);
  const idColumn = String(facts.leaf.id_column || "");
  const labelColumn = String(facts.leaf.label_column || "");
  const image = Boolean(facts.leaf.image);
  const leaf = (index) => {
    const full = records[index];
    if (!full || typeof full !== "object") {
      return null;
    }
    const record = image ? full : Object.fromEntries([idColumn, labelColumn, "CONTENT_TYPE"]
      .filter((key) => key && full[key] !== undefined && full[key] !== null).map((key) => [key, full[key]]));
    const year = image ? text2SqlYearOf(full.DAT_RELEASE ?? full.DAT_FIRST_AIR ?? null) : null;
    return { index, record, title: labelColumn && full[labelColumn] != null ? String(full[labelColumn]) : "", year: year === null ? "" : String(year) };
  };
  const group = (g, depth) => {
    const level = facts.levels[depth] || {};
    const unnamed = g?.label === null || g?.label === undefined || String(g.label).trim() === "";
    const hasId = !unnamed && level.id_column && g.id !== null && g.id !== undefined && g.id !== "";
    return {
      name: unnamed ? (fr ? "Autres" : "Other") : String(g.label),
      unnamed,
      count: Number(g?.count) || 0,
      record: hasId ? { [level.id_column]: g.id, [level.column]: g.label } : null,
      groups: Array.isArray(g?.groups) ? g.groups.map((sub) => group(sub, depth + 1)) : [],
      leaves: Array.isArray(g?.rows) ? g.rows.map(leaf).filter(Boolean) : [],
    };
  };
  return { image, groups: facts.groups.map((g) => group(g, 0)) };
}

// "Six films in two trilogies, three in each." / "Six films en deux trilogies, trois dans
// chacune."; "37 films in twelve collections; the largest, The Avengers Collection, has six." /
// "37 films en douze collections ; la plus grande, The Avengers Collection, en compte six.";
// three levels: "Seven places in five counties and three nations; ..." / "Sept lieux dans cinq
// comtés et trois nations ; ..."; leaves shared: "44 places in 19 regions (five in more than
// one); ..." / "44 lieux en 19 régions (cinq dans plusieurs) ; ...". "The first N" while another
// page may follow. Counts up to twelve in words.
function text2SqlHierarchySummary(upstream, { lang = "", spoken = false, hasMore = false } = {}) {
  const facts = upstream?.summary_facts?.hierarchy;
  if (!facts || !Array.isArray(facts.levels) || !facts.levels.length || !Array.isArray(facts.groups) || !facts.leaf) {
    return "";
  }
  const language = t2sLang(lang);
  const fr = language === "fr";
  const records = (Array.isArray(upstream?.result) ? upstream.result : []).map((row) => row?.data || row);
  const noun = text2SqlHierarchyLeafNoun(facts.leaf.id_column, records);
  const gender = noun[2];
  const word = (n, g) => text2SqlCountWord(Number(n) || 0, g, language);
  const plural = fr ? noun[1] : noun[0];
  const n = word(facts.leaf.count, gender);
  let lead = hasMore
    ? (fr ? `les ${n} ${gender === "f" ? "premières" : "premiers"} ${plural}` : `the first ${n} ${plural}`)
    : `${n} ${plural}`;
  const outer = text2SqlHierarchyKind(facts.levels[0].kind);
  const outerText = `${word(facts.levels[0].count, outer[2])} ${fr ? outer[1] : outer[0]}`;
  if (facts.levels.length > 1) {
    const inner = text2SqlHierarchyKind(facts.levels[1].kind);
    const innerText = `${word(facts.levels[1].count, inner[2])} ${fr ? inner[1] : inner[0]}`;
    lead += fr ? ` dans ${innerText} et ${outerText}` : ` in ${innerText} and ${outerText}`;
  } else {
    lead += fr ? ` en ${outerText}` : ` in ${outerText}`;
  }
  const shared = Number(facts.shared) || 0;
  if (shared > 0) {
    lead += fr ? ` (${word(shared, gender)} dans plusieurs)` : ` (${word(shared, gender)} in more than one)`;
  }
  const top = facts.groups[Number(facts.largest)];
  let tail = "";
  if (top && facts.even) {
    tail = fr ? `, ${word(top.count, gender)} dans ${outer[2] === "f" ? "chacune" : "chacun"}` : `, ${word(top.count, gender)} in each`;
  } else if (top) {
    const name = top.label === null || top.label === undefined || String(top.label).trim() === "" ? (fr ? "Autres" : "Other") : String(top.label);
    tail = fr
      ? ` ; ${outer[2] === "f" ? "la plus grande" : "le plus grand"}, ${name}, en compte ${word(top.count, gender)}`
      : `; the largest, ${name}, has ${word(top.count, gender)}`;
  }
  return `${capitalizeFirst(lead)}${tail}.`;
}

// Phase 3 lot E (contract table `chain`). Pure functions, no DOM, pinned by
// tools/check-result-representations.mjs with the p3e-* fixtures; the same cards, links and
// sentence as t2s-front (f_t2srep_chain_model(), f_t2srep_caption_chain()). The nodes, edges,
// generations and anchor are the API's (summary_facts.chain), never recomputed from the rows.
const T2S_CHAIN_BADGES = {
  movie: ["Film", "Film"], serie: ["Series", "Série"], literary: ["Book", "Livre"], comic: ["Comic", "BD"],
  stage: ["Play", "Pièce"], game: ["Game", "Jeu"], folklore: ["Tale", "Conte"], screen: ["Film", "Film"],
  other: ["Work", "Œuvre"],
};
const T2S_CHAIN_VERBS = {
  en: { remake: "remakes", adaptation: "is adapted from", based_on: "is based on" },
  fr: { remake: "est un remake", adaptation: "est une adaptation", based_on: "s'inspire" },
};

// French "de" and "à" before a title: elided before a vowel, contracted before Le and Les.
function text2SqlFrDe(title) {
  const t = String(title || "");
  if (t.startsWith("Le ")) {
    return `du ${t.slice(3)}`;
  }
  if (t.startsWith("Les ")) {
    return `des ${t.slice(4)}`;
  }
  return /^[aeiouyàâäéèêëîïôöùûüœæ]/i.test(t) ? `d'${t}` : `de ${t}`;
}

function text2SqlFrA(title) {
  const t = String(title || "");
  if (t.startsWith("Le ")) {
    return `au ${t.slice(3)}`;
  }
  if (t.startsWith("Les ")) {
    return `aux ${t.slice(4)}`;
  }
  return `à ${t}`;
}

// The chain facts, or null without two links. {chain, nodes, label(i), labelYear(i)}: a title
// shared by two works of the chain carries its year.
function text2SqlChainFacts(upstream) {
  const chain = upstream?.summary_facts?.chain;
  if (!chain || !Array.isArray(chain.nodes) || !Array.isArray(chain.edges) || chain.edges.length < 2 || !Array.isArray(chain.layers)) {
    return null;
  }
  const nodes = chain.nodes;
  const seen = {};
  nodes.forEach((n) => {
    const key = String(n?.title || "").toLowerCase();
    seen[key] = (seen[key] || 0) + 1;
  });
  const label = (i) => {
    const n = nodes[i] || {};
    const t = String(n.title || "");
    return seen[t.toLowerCase()] > 1 && n.year ? `${t} (${n.year})` : t;
  };
  const labelYear = (i) => {
    const n = nodes[i] || {};
    const t = String(n.title || "");
    return n.year ? `${t} (${n.year})` : t;
  };
  return { chain, nodes, label, labelYear };
}

// {generations: [[card...]...]} or null. A card: {index, type, id, title, year, label, anchor,
// badge, record, links: [{text, cycle}]}; `record` the work's own id, name and picture, so the
// card opens the work's sheet and shows its poster (or a source work's Wikipedia image).
function text2SqlChainModel(upstream, lang) {
  const facts = text2SqlChainFacts(upstream);
  if (!facts) {
    return null;
  }
  const fr = t2sLang(lang) === "fr";
  const { chain, nodes, label } = facts;
  const pick = (entries) => Object.fromEntries(entries.filter(([, v]) => v !== null && v !== undefined && v !== ""));
  const card = (index) => {
    const n = nodes[index] || {};
    const type = String(n.type || "");
    const badgeKey = type === "source_work" ? (T2S_CHAIN_BADGES[n.source_type] ? n.source_type : "other") : type;
    const badge = (T2S_CHAIN_BADGES[badgeKey] || T2S_CHAIN_BADGES.other)[fr ? 1 : 0];
    let record;
    if (type === "movie") {
      record = pick([["ID_MOVIE", n.id], ["MOVIE_TITLE", n.title], ["POSTER_PATH", n.poster_path]]);
    } else if (type === "serie") {
      record = pick([["ID_SERIE", n.id], ["SERIE_TITLE", n.title], ["POSTER_PATH", n.poster_path]]);
    } else {
      record = pick([["ID_SOURCE_WORK", n.id], ["SOURCE_WORK_NAME", n.title], ["POSTER_PATH", n.poster_path],
        ["WIKIPEDIA_IMAGE_PATH", n.wikipedia_image_path]]);
    }
    const links = chain.edges.filter((e) => e.to === index).map((e) => {
      const from = label(e.from);
      let text;
      if (fr) {
        text = e.kind === "remake" ? `Remake ${text2SqlFrDe(from)}`
          : e.kind === "adaptation" ? `Adaptation ${text2SqlFrDe(from)}` : `D'après ${from}`;
      } else {
        text = e.kind === "remake" ? `Remake of ${from}`
          : e.kind === "adaptation" ? `Adapted from ${from}` : `Based on ${from}`;
      }
      if (e.cycle) {
        text += fr ? " (une boucle dans les données)" : " (a loop in the data)";
      }
      return { text, cycle: Boolean(e.cycle) };
    });
    return {
      index, type, id: n.id, title: String(n.title || ""), year: n.year ? String(n.year) : "",
      label: label(index), anchor: Boolean(n.anchor), badge, record, links,
    };
  };
  return { generations: chain.layers.map((layer) => (Array.isArray(layer) ? layer : []).map(card)) };
}

// "Three works from Red Harvest (1927) to Last Man Standing (1996); Last Man Standing remakes
// Yojimbo." / "Trois œuvres, de La Moisson rouge (1927) à Dernier recours (1996) ; Dernier recours
// est un remake du Garde du corps."; several sources: "...; A Star Is Born (2018) draws on three
// of them." / "... en reprend trois."; walking down: "...; Seven Samurai directly inspired three
// of them." / "... en a inspiré directement trois."; cut: "(the lineage goes on beyond five
// works)". The noun is films (all movies), series, else works / œuvres; counts up to twelve in
// words. The chain is not paged, so no "the first N".
function text2SqlChainSummary(upstream, { lang = "" } = {}) {
  const facts = text2SqlChainFacts(upstream);
  if (!facts) {
    return "";
  }
  const language = t2sLang(lang);
  const fr = language === "fr";
  const { chain, nodes, label, labelYear } = facts;
  const types = new Set(nodes.map((n) => n?.type));
  let noun = fr ? "œuvres" : "works";
  let gender = "f";
  if (types.size === 1 && types.has("movie")) {
    noun = "films";
    gender = "m";
  } else if (types.size === 1 && types.has("serie")) {
    noun = fr ? "séries" : "series";
  }
  const word = (n, g = gender) => text2SqlCountWord(Number(n) || 0, g, language);
  const count = capitalizeFirst(word(chain.count ?? nodes.length));
  const anchor = Array.isArray(chain.anchor) && chain.anchor.length ? chain.anchor[0] : null;
  const e = chain.earliest;
  const l = chain.latest;
  let s1;
  if (e !== null && e !== undefined && l !== null && l !== undefined && e !== l) {
    s1 = fr
      ? `${count} ${noun}, ${text2SqlFrDe(labelYear(e))} ${text2SqlFrA(labelYear(l))}`
      : `${count} ${noun} from ${labelYear(e)} to ${labelYear(l)}`;
  } else {
    s1 = fr
      ? `${count} ${noun} dans la filiation ${text2SqlFrDe(label(anchor))}`
      : `${count} ${noun} in the lineage of ${label(anchor)}`;
  }
  if (chain.truncated) {
    if (chain.truncated_by === "nodes") {
      s1 += fr
        ? ` (la filiation continue au-delà de ${word(chain.max_nodes, "f")} œuvres)`
        : ` (the lineage goes on beyond ${word(chain.max_nodes)} works)`;
    } else if (chain.truncated_by === "depth") {
      s1 += fr
        ? ` (la filiation continue au-delà de ${word(chain.max_depth, "f")} générations)`
        : ` (the lineage goes on beyond ${word(chain.max_depth)} generations)`;
    } else {
      s1 += fr ? " (le parcours s'est arrêté avant la fin)" : " (the walk stopped early)";
    }
  }
  let s2 = "";
  if (anchor !== null) {
    const parents = chain.edges.filter((x) => x.to === anchor && !x.cycle);
    const children = chain.edges.filter((x) => x.from === anchor && !x.cycle);
    const verbs = T2S_CHAIN_VERBS[fr ? "fr" : "en"];
    const rel = (child, parent, kind) => (fr
      ? `${label(child)} ${verbs[kind] || verbs.based_on} ${text2SqlFrDe(label(parent))}`
      : `${label(child)} ${verbs[kind] || verbs.based_on} ${label(parent)}`);
    if (chain.direction !== "down" && parents.length) {
      if (parents.length === 1) {
        s2 = rel(anchor, parents[0].from, parents[0].kind);
      } else {
        s2 = fr ? `${label(anchor)} en reprend ${word(parents.length)}` : `${label(anchor)} draws on ${word(parents.length)} of them`;
      }
    } else if (children.length) {
      if (children.length === 1) {
        s2 = rel(children[0].to, anchor, children[0].kind);
      } else {
        s2 = fr
          ? `${label(anchor)} en a inspiré directement ${word(children.length)}`
          : `${label(anchor)} directly inspired ${word(children.length)} of them`;
      }
    }
  }
  if (!s2) {
    return `${s1}.`;
  }
  return fr ? `${s1} ; ${s2}.` : `${s1}; ${s2}.`;
}

// 2026-11-14. A detail tool call made in the same user turn as a search keeps that search's
// result on screen in two cases; the detail still goes to the model, only the painting is
// withheld. (1) The search drew two rows or more and the model made the call on its own, not
// forced by the server (log of 20:00:08: the Seven Samurai lineage, three rows drawn as a chain,
// ended on the page of the third film the model looked up to write its answer). (2) The search
// drew one record and the call asks for that same record, forced or not: its page is already on
// screen, with the feedback pair of the search, which a redraw from the detail tool would drop.
// A tap on a card never comes through here, and a turn whose only call is a detail (the user
// asked about one film) has no search and still opens the page.
function detailCallKeepsSearchOnScreen({ search = null, turn = 0, forced = false, detailKey = "" } = {}) {
  if (!search || search.turn !== turn) {
    return false;
  }
  if (search.rows >= 2) {
    return !forced;
  }
  return search.rows === 1 && Boolean(search.recordKey) && search.recordKey === detailKey;
}

// The record a detail call or a result row stands for: the tool and its ids, "" when none.
function detailRecordKey(toolName, args) {
  if (!toolName || !args || typeof args !== "object") {
    return "";
  }
  const text = (value) => (value === null || value === undefined ? "" : String(value).trim());
  const nested = toolName === "get_season_detail" || toolName === "get_episode_detail";
  const parts = nested
    ? [text(args.id_serie), text(args.season_number), text(args.episode_number)]
    : [text(args.id) || text(args.id_serie)];
  return parts[0] ? `${toolName}|${parts.join("|")}` : "";
}

// Cover flow (2026-11-14; contract table `cover-flow` in fastapi-text2sql's README). The card
// grid's own records, cards and caption, drawn as a poster carousel: one card in the centre
// facing the viewer, up to four on each side turned towards it. Pure helpers, pinned by
// tools/check-result-representations.mjs with the cf-* fixtures; the drawing is renderCoverFlow().
// t2s-front has the twin, with the same slots and the same fallback.
const T2S_COVER_FLOW_SIDE = 4;
const T2S_COVER_FLOW_PICTURE = /(POSTER_PATH|PROFILE_PATH|LOGO_PATH|IMAGE_PATH)$/;

// Rows carrying a picture, by the API's own test (a non-empty *_POSTER_PATH, *_PROFILE_PATH,
// *_LOGO_PATH or *_IMAGE_PATH column).
function text2SqlPictureCount(rows) {
  return text2SqlRecords(rows).filter((record) => Object.entries(record).some(([key, value]) =>
    T2S_COVER_FLOW_PICTURE.test(String(key).toUpperCase()) &&
    value !== null && value !== undefined && String(value).trim() !== "")).length;
}

// A carousel of fewer than two pictures is a grid with extra steps: the card grid is drawn instead.
function text2SqlCoverFlowUsable(rows) {
  return text2SqlPictureCount(rows) >= 2;
}

// Where card `index` stands when card `current` is in the centre: its side (-1 left, 1 right, 0
// centre), its distance k, its scale, its stacking order, and whether it is hidden (beyond four
// on a side, still in the DOM) or loads its picture (the visible cards and one more each side).
function text2SqlCoverFlowSlot(index, current, side = T2S_COVER_FLOW_SIDE) {
  const offset = index - current;
  const k = Math.abs(offset);
  return {
    side: Math.sign(offset),
    k,
    scale: k ? 0.85 : 1,
    z: 100 - k,
    hidden: k > side,
    load: k <= side + 1,
    eager: k <= 1,
  };
}

// The card in the centre after a key, a button or a swipe of `steps` cards; never past an end
// (no wrap-around).
function text2SqlCoverFlowStep(current, count, key, steps = 1) {
  const last = Math.max(0, Number(count) - 1);
  let next = Number(current) || 0;
  if (key === "ArrowLeft" || key === "prev") {
    next -= steps;
  } else if (key === "ArrowRight" || key === "next") {
    next += steps;
  } else if (key === "Home") {
    next = 0;
  } else if (key === "End") {
    next = last;
  }
  return Math.min(last, Math.max(0, next));
}

// A horizontal drag of `dx` pixels in cards to move: none up to 40 px, one beyond, one more per
// half card width on a long drag. Dragging left brings the next cards in (positive steps).
function text2SqlCoverFlowSwipeSteps(dx, cardWidth) {
  const distance = Math.abs(Number(dx) || 0);
  if (distance <= 40) {
    return 0;
  }
  const unit = Math.max(40, (Number(cardWidth) || 150) / 2);
  const steps = Math.max(1, Math.floor(distance / unit));
  return dx < 0 ? steps : -steps;
}

function text2SqlCoverFlowCounter(current, count) {
  return `${(Number(current) || 0) + 1} / ${Number(count) || 0}`;
}

// One result row as a poster card, with the value(s) under it when value cards are being drawn.
function appendText2SqlRowCard(grid, record) {
  const cardSpec = cardSpecFromRecord(record);
  if (!cardSpec) {
    appendAggregateCard(grid, record);
    return;
  }
  appendCard(grid, cardSpec);
  if (activeValueColumns.length) {
    appendCardValues(grid.lastElementChild, record, activeValueColumns);
  }
}

function appendCardValues(card, record, valueColumns) {
  if (!card) {
    return;
  }
  const parts = valueColumns
    .map((column) => ({ column, text: formatCardValue(record?.[column.name], column) }))
    .filter((part) => part.text);
  if (!parts.length) {
    return; // a row with no value shows nothing, never "0"
  }
  const box = document.createElement("div");
  box.className = "t2sCardValues";
  parts.forEach(({ column, text }) => {
    const line = document.createElement("div");
    line.className = "t2sCardValue";
    const label = document.createElement("span");
    label.className = "t2sCardValueLabel";
    // A film of a films-and-series union carries its release date as DAT_FIRST_AIR
    const film = column.name === "DAT_FIRST_AIR" && (record?.CONTENT_TYPE === "movie" || record?.ENTITY_TYPE === "movie");
    label.textContent = capitalizeFirst(text2SqlMetricLabel(film ? "DAT_RELEASE" : column.name));
    const number = document.createElement("span");
    number.className = "t2sCardValueNumber";
    number.textContent = text;
    line.append(label, number);
    box.append(line);
  });
  (card.querySelector(".search-poster-card-text") || card).append(box);
}

// Compact feedback bar (2026-11-14): the chips row scrolls sideways inside itself on a narrow
// screen. The active chip is brought into view by moving the row's own scrollLeft (never
// scrollIntoView, which would also scroll the page), and `hasMoreRight` draws the fade while
// chips are hidden past the right edge.
function updateText2SqlChipsFade(bar) {
  if (!bar) {
    return;
  }
  bar.classList.toggle("hasMoreRight", bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 1);
}

function revealActiveText2SqlChip(bar) {
  if (!bar || !bar.isConnected) {
    return;
  }
  const active = bar.querySelector('.t2sViewChip[aria-pressed="true"]');
  if (active && bar.scrollWidth > bar.clientWidth) {
    const left = active.getBoundingClientRect().left - bar.getBoundingClientRect().left + bar.scrollLeft;
    const right = left + active.getBoundingClientRect().width;
    if (left < bar.scrollLeft) {
      bar.scrollLeft = Math.max(0, left - 8);
    } else if (right > bar.scrollLeft + bar.clientWidth) {
      bar.scrollLeft = right - bar.clientWidth + 8;
    }
  }
  updateText2SqlChipsFade(bar);
}

function buildText2SqlChips(chips, active) {
  const bar = document.createElement("div");
  bar.className = "t2sViewChips";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", uiText("Show as", "Afficher en"));
  chips.forEach((rep) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "t2sViewChip";
    chip.dataset.representation = rep;
    chip.textContent = text2SqlRepresentationLabel(rep);
    chip.setAttribute("aria-pressed", rep === active ? "true" : "false");
    chip.addEventListener("click", () => {
      learnTip("view");
      switchText2SqlRepresentation(rep);
    });
    bar.append(chip);
  });
  bar.addEventListener("scroll", () => updateText2SqlChipsFade(bar), { passive: true });
  return bar;
}

// Draw `t2sView.rep` into its body from the rows already on hand. Grid forms build the poster
// grid the rest of the page knows (Load more, spoken-card focus); the others go through
// renderText2SqlRepresentation().
function renderText2SqlView(view) {
  const { body, rep, rows, upstream } = view;
  body.replaceChildren();
  body.dataset.representation = rep;
  const columns = text2SqlResultColumns(upstream);
  activeValueColumns = rep === "value-cards" ? text2SqlValueColumns(columns, upstream?.intent) : [];
  // Cover flow: with fewer than two pictures, the card grid is drawn instead.
  if (rep === "cover-flow" && text2SqlCoverFlowUsable(rows)) {
    renderCoverFlow(body, view);
    return null;
  }
  if (T2S_GRID_REPRESENTATIONS.includes(rep) || rep === "cover-flow") {
    const section = document.createElement("div");
    section.className = "search-poster-results";
    const grid = document.createElement("div");
    grid.className = "search-poster-card-grid";
    section.append(grid);
    body.append(section);
    rows.forEach((item) => {
      const record = item?.data || item;
      if (record && typeof record === "object") {
        appendText2SqlRowCard(grid, record);
      }
    });
    return grid;
  }
  renderText2SqlRepresentation(rep, body, rows, upstream);
  return null;
}

// Cover flow: the cards appendText2SqlRowCard() builds for the card grid, in the same order,
// placed in 3D around the centre one (the transforms are in styles.css, driven by the --cf-*
// properties set here from text2SqlCoverFlowSlot()). A side card brings itself to the centre;
// the centre card opens the record exactly as in the grid. Pictures beyond the visible cards wait
// in data-cf-src, so the carousel never loads more than the grid would.
function renderCoverFlow(container, view) {
  const fr = t2sLang(view.lang) === "fr";
  const wrap = document.createElement("div");
  wrap.className = "t2sCoverFlow";
  const stage = document.createElement("div");
  stage.className = "t2sCoverFlowStage";
  stage.tabIndex = 0;
  stage.setAttribute("role", "region");
  stage.setAttribute("aria-roledescription", fr ? "carrousel" : "carousel");
  stage.setAttribute("aria-label", text2SqlViewSummaryLine(view) || text2SqlRepresentationLabel("cover-flow", view.lang));
  const track = document.createElement("div");
  track.className = "t2sCoverFlowTrack";
  view.rows.forEach((item) => {
    const record = item?.data || item;
    if (record && typeof record === "object") {
      appendText2SqlRowCard(track, record);
    }
  });
  const cards = Array.from(track.children);
  cards.forEach((card) => {
    card.classList.add("t2sCoverFlowCard");
    const title = card.querySelector(".search-poster-card-title")?.textContent?.trim() || "";
    const link = card.querySelector(".search-poster-card-link");
    if (link && title && link.tagName !== "DIV") {
      link.setAttribute("aria-label", title);
    }
    card.querySelectorAll("img").forEach((img) => {
      img.draggable = false;
      const src = img.getAttribute("src");
      if (src) {
        img.dataset.cfSrc = src;
        img.removeAttribute("src");
      }
      const srcset = img.getAttribute("srcset");
      if (srcset) {
        img.dataset.cfSrcset = srcset;
        img.removeAttribute("srcset");
      }
    });
  });
  stage.append(track);

  const info = document.createElement("div");
  info.className = "t2sCoverFlowInfo";
  const titleLine = document.createElement("p");
  titleLine.className = "t2sCoverFlowTitle";
  const subLine = document.createElement("p");
  subLine.className = "t2sCoverFlowSub";
  const nav = document.createElement("div");
  nav.className = "t2sCoverFlowNav";
  const navButton = (cls, glyph, label) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `t2sCoverFlowButton ${cls}`;
    button.textContent = glyph;
    button.setAttribute("aria-label", label);
    button.title = label;
    return button;
  };
  const prev = navButton("isPrev", "\u2190", fr ? "Précédent" : "Previous");
  const next = navButton("isNext", "\u2192", fr ? "Suivant" : "Next");
  const counter = document.createElement("span");
  counter.className = "t2sCoverFlowCount";
  counter.setAttribute("aria-live", "polite");
  nav.append(prev, counter, next);
  info.append(titleLine, subLine, nav);
  wrap.append(stage, info);
  container.append(wrap);

  let current = text2SqlCoverFlowStep(view.coverFlowIndex || 0, cards.length, "");
  const place = () => {
    cards.forEach((card, index) => {
      const slot = text2SqlCoverFlowSlot(index, current);
      card.style.setProperty("--cf-side", String(slot.side));
      card.style.setProperty("--cf-k", String(slot.k));
      card.style.setProperty("--cf-scale", String(slot.scale));
      card.style.zIndex = String(slot.z);
      card.style.visibility = slot.hidden ? "hidden" : "";
      card.classList.toggle("isCenter", slot.k === 0);
      if (slot.hidden) {
        card.setAttribute("aria-hidden", "true");
      } else {
        card.removeAttribute("aria-hidden");
      }
      if (slot.load) {
        card.querySelectorAll("img[data-cf-src]").forEach((img) => {
          img.loading = slot.eager ? "eager" : "lazy";
          if (img.dataset.cfSrcset) {
            // The cover flow card is larger than a grid card: tell the browser its real width
            // (the --cf-w of the stylesheet, read from the laid-out card) so it picks w500 or
            // w780 on a desktop and keeps w342 on a phone.
            img.sizes = `${card.offsetWidth || 210}px`;
            img.srcset = img.dataset.cfSrcset;
            delete img.dataset.cfSrcset;
          }
          img.src = img.dataset.cfSrc;
          delete img.dataset.cfSrc;
        });
      }
    });
    const centre = cards[current];
    titleLine.textContent = centre?.querySelector(".search-poster-card-title")?.textContent || "";
    const sub = centre?.querySelector(".search-poster-card-year")?.textContent || "";
    subLine.textContent = sub;
    subLine.hidden = !sub;
    counter.textContent = text2SqlCoverFlowCounter(current, cards.length);
    prev.disabled = current <= 0;
    next.disabled = current >= cards.length - 1;
    view.coverFlowIndex = current;
  };
  const go = (index) => {
    const target = Math.min(cards.length - 1, Math.max(0, index));
    if (target === current) {
      return;
    }
    const focusInTrack = track.contains(document.activeElement);
    current = target;
    place();
    if (focusInTrack) {
      cards[current]?.querySelector(".search-poster-card-link")?.focus?.({ preventScroll: true });
    }
  };
  prev.addEventListener("click", () => go(text2SqlCoverFlowStep(current, cards.length, "prev")));
  next.addEventListener("click", () => go(text2SqlCoverFlowStep(current, cards.length, "next")));
  stage.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      return;
    }
    event.preventDefault();
    go(text2SqlCoverFlowStep(current, cards.length, event.key));
  });
  // A drag that moved the carousel is not a click on the card it ended over.
  let dragStartX = null;
  let dragged = false;
  stage.addEventListener("dragstart", (event) => event.preventDefault());
  stage.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    dragStartX = event.clientX;
    dragged = false;
  });
  stage.addEventListener("pointerup", (event) => {
    if (dragStartX === null) {
      return;
    }
    const steps = text2SqlCoverFlowSwipeSteps(event.clientX - dragStartX, cards[current]?.offsetWidth);
    dragStartX = null;
    if (steps) {
      dragged = true;
      go(current + steps);
    }
  });
  stage.addEventListener("pointercancel", () => {
    dragStartX = null;
  });
  let wheel = 0;
  stage.addEventListener("wheel", (event) => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) {
      return;
    }
    event.preventDefault();
    wheel += event.deltaX;
    if (Math.abs(wheel) >= 60) {
      go(current + Math.sign(wheel));
      wheel = 0;
    }
  }, { passive: false });
  track.addEventListener("click", (event) => {
    if (dragged) {
      dragged = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const card = event.target.closest?.(".t2sCoverFlowCard");
    const index = card ? cards.indexOf(card) : -1;
    if (index >= 0 && index !== current) {
      event.preventDefault();
      event.stopPropagation();
      go(index);
    }
  }, true);
  place();
}

function updateText2SqlViewChrome(view) {
  view.chipsBar?.querySelectorAll(".t2sViewChip").forEach((chip) => {
    chip.setAttribute("aria-pressed", chip.dataset.representation === view.rep ? "true" : "false");
  });
  revealActiveText2SqlChip(view.chipsBar);
  if (view.caption) {
    const line = text2SqlViewSummaryLine(view);
    view.caption.textContent = line;
    view.caption.hidden = !line;
  }
}

// VOICE-AGENT-247: a chip re-renders the same rows locally (no API call) and becomes the
// preference for the rest of the conversation.
function switchText2SqlRepresentation(rep) {
  const view = t2sView;
  if (!view || !view.body?.isConnected || !view.chips.includes(rep)) {
    return;
  }
  t2sPreferredRepresentation = rep;
  if (rep === view.rep) {
    return;
  }
  view.rep = rep;
  clearActiveSpokenCard();
  renderText2SqlView(view);
  updateText2SqlViewChrome(view);
  refreshPaginationControls();
  clientLog("t2s_representation_switch", { representation: rep, rows: view.rows.length });
}

// VOICE-AGENT-250. The spoken or typed "as a table": the result on screen is redrawn in the form
// the view asks for when its chips offer it, exactly as a chip click (local re-render, kept as
// the preference), with no new search. Shared by the typed route (sendTextChatMessage) and the
// voice tool show_results_as. Returns {ok, view, representation, available, error}.
function applyRequestedRepresentation(view, source) {
  const onScreen = t2sView && t2sView.body?.isConnected && !resultsPanel.hidden ? t2sView : null;
  const available = onScreen ? onScreen.chips.slice() : [];
  const representation = onScreen ? text2SqlRepresentationForView(view, available, onScreen.rep) : "";
  let result;
  if (!onScreen) {
    result = { ok: false, view, representation: "", available, error: "no_result_view" };
  } else if (!representation) {
    result = { ok: false, view, representation: "", available, error: "not_available" };
  } else {
    learnTip("view");
    switchText2SqlRepresentation(representation);
    result = { ok: true, view, representation, available, error: "" };
  }
  clientLog("t2s_representation_request", {
    source,
    view,
    ok: result.ok,
    representation: result.representation || null,
    error: result.error || null,
    available,
  });
  return result;
}

// The typed route: true when the message was a view request and has been answered here, so the
// caller must not post it to /text-chat (which would fire a search for "show it as a table").
// Only with a switchable result on screen: with nothing to redraw, the message takes the usual
// path.
function handleTypedRepresentationRequest(text) {
  const view = text2SqlRequestedView(text);
  if (!view || resultsPanel.hidden || !(t2sView && t2sView.body?.isConnected)) {
    return false;
  }
  const lang = detectUiLanguageFromText(text);
  activeUiLanguage = lang;
  lastUserTranscript = text;
  questionInput.value = "";
  syncQuestionInputUi();
  addRetainedContext({ type: "user", text });
  const result = applyRequestedRepresentation(view, "typed");
  const reply = text2SqlRequestedViewReply(result, lang);
  addRetainedContext({ type: "assistant", text: reply });
  showSubtitleText(reply);
  setStatus("Text response", "live");
  return true;
}

// VOICE-AGENT-218. Source works (FASTAPI-TEXT2SQL-320/-323): the novel, manga, play, game, tale
// or earlier film a movie or series is adapted from. A source work row carries ID_MOVIE or
// ID_SERIE when the source is itself a film or series of the catalogue (Scarface 1932 for
// Scarface 1983), so ID_SOURCE_WORK alone is not enough to tell it from a movie row that merely
// joined the source: what settles it is that the row names no film, series or person of its own.
function isSourceWorkRecord(record) {
  if (!record || typeof record !== "object") {
    return false;
  }
  const id = record.ID_SOURCE_WORK;
  if (id === null || id === undefined || String(id).trim() === "") {
    return false;
  }
  const type = String(record.CONTENT_TYPE || "").toLowerCase();
  return !record.MOVIE_TITLE && !record.SERIE_TITLE && !record.PERSON_NAME &&
    !record.ID_PERSON && !record.ID_EPISODE && !record.ID_SEASON &&
    !["movie", "serie", "season", "episode"].includes(type);
}

// TMDb's departments, which the database holds in English only.
const DEPARTMENTS_FR = {
  Acting: "Interprétation", Directing: "Réalisation", Writing: "Scénario", Production: "Production", Camera: "Image",
  Editing: "Montage", Sound: "Son", Art: "Décors", "Costume & Make-Up": "Costumes et maquillage",
  "Visual Effects": "Effets visuels", Lighting: "Éclairage", Crew: "Équipe technique", Creator: "Création",
};

function departmentLabel(department) {
  return uiText(department, DEPARTMENTS_FR[department] || department);
}

// UI wording for the labels this feature adds, in the language of the conversation.
function uiText(en, fr) {
  return normalizeUiLanguage(activeUiLanguage) === "fr" ? fr : en;
}

const SOURCE_WORK_FORM_LABELS = {
  manga: ["Manga", "Manga"],
  light_novel: ["Light novel", "Light novel"],
  play: ["Play", "Pièce de théâtre"],
  musical: ["Musical", "Comédie musicale"],
};
const SOURCE_WORK_TYPE_LABELS = {
  literary: ["Book", "Livre"],
  comic: ["Comic", "Bande dessinée"],
  stage: ["Stage work", "Œuvre scénique"],
  game: ["Game", "Jeu"],
  screen: ["Film or series", "Film ou série"],
  folklore: ["Folk tale", "Conte"],
  // 'other' (a character, a franchise...) says nothing worth a line under the name.
  other: ["", ""],
};

// The form refines the type (a manga is a comic), so it wins when present. A screen source
// that is a catalogue film or series says which of the two it is.
function sourceWorkKindLabel(record) {
  const form = String(record?.SOURCE_WORK_FORM || "").trim().toLowerCase();
  const type = String(record?.SOURCE_WORK_TYPE || "").trim().toLowerCase();
  if (SOURCE_WORK_FORM_LABELS[form]) {
    return uiText(...SOURCE_WORK_FORM_LABELS[form]);
  }
  if (type === "screen" && record?.ID_MOVIE) {
    return uiText("Film", "Film");
  }
  if (type === "screen" && record?.ID_SERIE) {
    return uiText("TV series", "Série");
  }
  if (SOURCE_WORK_TYPE_LABELS[type]) {
    return uiText(...SOURCE_WORK_TYPE_LABELS[type]);
  }
  return form || type ? prettyLabel(form || type) : "";
}

// Wikidata dates the Odyssey and the Iliad before year 0, so the year can be negative.
function sourceWorkYear(record) {
  const year = Number(record?.SOURCE_WORK_YEAR);
  if (!Number.isFinite(year) || year === 0) {
    return "";
  }
  return year < 0 ? uiText(`${-year} BC`, `${-year} av. J.-C.`) : String(year);
}

function sourceWorkSubtitle(record) {
  return uniqueNonEmpty([sourceWorkKindLabel(record), sourceWorkYear(record)]).join(" · ");
}

function sourceWorkAdaptationCount(record) {
  const total = (Number(record?.MOVIE_COUNT) || 0) + (Number(record?.SERIE_COUNT) || 0);
  if (!total) {
    return "";
  }
  return total === 1 ? "1 adaptation" : `${total} adaptations`;
}

function detailRequestFromRecord(record) {
  const type = String(record.CONTENT_TYPE || "").toLowerCase();
  // VOICE-AGENT-218: tested first, for the same reason as in cardSpecFromRecord (a based_on item
  // or a source_work search row keeps the source-work card look). But when the source IS itself a
  // catalogue film or series (ID_MOVIE / ID_SERIE set), the click opens that richer sheet, which
  // now carries the adaptation rails this source-work view used to hold. ID_SOURCE_WORK only when
  // the source is a book, play or other off-screen work. Mirrors tmdb-front's "Based on" routing.
  if (isSourceWorkRecord(record)) {
    if (record.ID_MOVIE) {
      return { toolName: "get_movie_detail", id: record.ID_MOVIE };
    }
    if (record.ID_SERIE) {
      return { toolName: "get_series_detail", id: record.ID_SERIE };
    }
    return { toolName: "get_source_work_detail", id: record.ID_SOURCE_WORK };
  }
  if (record.ID_EPISODE || type === "episode") {
    if (
      record.ID_SERIE !== null && record.ID_SERIE !== undefined &&
      record.SEASON_NUMBER !== null && record.SEASON_NUMBER !== undefined &&
      record.EPISODE_NUMBER !== null && record.EPISODE_NUMBER !== undefined
    ) {
      return {
        toolName: "get_episode_detail",
        id_serie: record.ID_SERIE,
        season_number: record.SEASON_NUMBER,
        episode_number: record.EPISODE_NUMBER,
      };
    }
    return null;
  }
  if (record.ID_SEASON || type === "season") {
    if (
      record.ID_SERIE !== null && record.ID_SERIE !== undefined &&
      record.SEASON_NUMBER !== null && record.SEASON_NUMBER !== undefined
    ) {
      return {
        toolName: "get_season_detail",
        id_serie: record.ID_SERIE,
        season_number: record.SEASON_NUMBER,
      };
    }
    return null;
  }
  if (record.ID_MOVIE || type === "movie") {
    // VOICE-AGENT-125: a mixed movie+serie search is a UNION that aliases both ids to a generic
    // ID_CONTENT (with CONTENT_TYPE), so ID_MOVIE is absent on those rows. Fall back to
    // ID_CONTENT, but ONLY when CONTENT_TYPE says "movie" — the same integer can be a movie id
    // OR a serie id, so the id is only meaningful paired with its type.
    const id = record.ID_MOVIE ?? (type === "movie" ? record.ID_CONTENT : undefined);
    return id !== null && id !== undefined && id !== "" ? { toolName: "get_movie_detail", id } : null;
  }
  if (record.ID_SERIE || type === "serie") {
    const id = record.ID_SERIE ?? (type === "serie" ? record.ID_CONTENT : undefined);
    return id !== null && id !== undefined && id !== "" ? { toolName: "get_series_detail", id } : null;
  }
  if (record.ID_PERSON) {
    return { toolName: "get_person_detail", id: record.ID_PERSON };
  }
  if (record.ID_COMPANY) {
    return { toolName: "get_company_detail", id: record.ID_COMPANY };
  }
  if (record.ID_NETWORK) {
    return { toolName: "get_network_detail", id: record.ID_NETWORK };
  }
  if (record.ID_T2S_COLLECTION) {
    return { toolName: "get_collection_detail", id: record.ID_T2S_COLLECTION };
  }
  if (record.ID_TOPIC) {
    return { toolName: "get_topic_detail", id: record.ID_TOPIC };
  }
  if (record.ID_T2S_LIST) {
    return { toolName: "get_list_detail", id: record.ID_T2S_LIST };
  }
  if (record.ID_MOVEMENT) {
    return { toolName: "get_movement_detail", id: record.ID_MOVEMENT };
  }
  if (record.ID_TECHNICAL) {
    return { toolName: "get_technical_detail", id: record.ID_TECHNICAL };
  }
  if (record.ID_GENRE) {
    return { toolName: "get_genre_detail", id: record.ID_GENRE };
  }
  if (record.ID_GROUP) {
    return { toolName: "get_group_detail", id: record.ID_GROUP };
  }
  if (record.ID_DEATH) {
    return { toolName: "get_death_detail", id: record.ID_DEATH };
  }
  if (record.ID_AWARD) {
    return { toolName: "get_award_detail", id: record.ID_AWARD };
  }
  if (record.ID_NOMINATION) {
    return { toolName: "get_nomination_detail", id: record.ID_NOMINATION };
  }
  if (record.ID_OCCUPATION) {
    return { toolName: "get_occupation_detail", id: record.ID_OCCUPATION };
  }
  // Locations key on ID_LOCATION since API 1.1.19 (FASTAPI-TEXT2SQL-247). This used to fall
  // back to any record carrying ID_WIKIDATA, which is wrong twice over: thirteen other tables
  // carry that column, so a non-location row reaching here was opened as a location, and the
  // Q-id it sent is now rejected by the route with a 422.
  if (record.ID_LOCATION) {
    return { toolName: "get_location_detail", id: record.ID_LOCATION };
  }
  return null;
}

function namesFrom(items, key, count = 6) {
  return (Array.isArray(items) ? items : [])
    .map((item) => item?.[key])
    .filter((value) => value !== null && value !== undefined && String(value).trim())
    .slice(0, count);
}

function directorCredit(record) {
  const crew = Array.isArray(record.crew) ? record.crew : [];
  return crew.find((item) => {
    const department = String(item.CREW_DEPARTMENT || "").toLowerCase();
    const character = String(item.CAST_CHARACTER || "").toLowerCase();
    return department.includes("directing") || character.includes("director");
  });
}

function movieDirectorName(record) {
  const director = directorCredit(record);
  return director?.PERSON_NAME || record.DIRECTOR_NAME || record.DIRECTOR || "";
}

function appendList(parent, title, values) {
  const clean = values.filter((value) => String(value || "").trim());
  if (!clean.length) {
    return;
  }
  const section = document.createElement("section");
  section.className = "detailSubsection";
  appendText(section, "detailSubheading", title);
  const list = document.createElement("div");
  list.className = "detailChipList";
  clean.forEach((value) => appendText(list, "detailChip", value));
  section.append(list);
  parent.append(section);
}

function visualTitle(item) {
  return firstValue(
    item.SEASON_TITLE,
    item.EPISODE_TITLE,
    item.TITLE,
    item.MOVIE_TITLE,
    item.SERIE_TITLE,
    item.PERSON_NAME,
    item.COMPANY_NAME,
    item.NETWORK_NAME,
    item.COLLECTION_NAME,
    item.TOPIC_NAME,
    item.LIST_NAME,
    item.MOVEMENT_NAME,
    item.GROUP_NAME,
    item.DEATH_NAME,
    item.AWARD_NAME,
    item.NOMINATION_NAME,
    item.OCCUPATION_NAME,
    item.DESCRIPTION,
    item.DESCRIPTION_FR,
    item.ITEM_LABEL,
    item.LOCATION_NAME,
    item.SOURCE_WORK_NAME
  );
}

function visualSubtitle(item) {
  return firstValue(
    isSourceWorkRecord(item) ? sourceWorkSubtitle(item) : "", // VOICE-AGENT-218
    item.SEASON_SUBTITLE,
    item.EPISODE_SUBTITLE,
    item.CAST_CHARACTER,
    item.CREW_DEPARTMENT,
    serieAirYears(item),
    yearFromDate(item.DAT_RELEASE),
    yearFromDate(item.DAT_FIRST_AIR),
    item.GROUP_TYPE,
    item.DEATH_TYPE,
    item.AWARD_TYPE,
    item.NOMINATION_TYPE,
    item.TECHNICAL_TYPE ? prettyLabel(item.TECHNICAL_TYPE) : "",
    item.TOPIC_TYPE,
    item.COLLECTION_TYPE,
    item.LIST_TYPE,
    item.MOVEMENT_TYPE,
    item.LOCATION_TYPE ? prettyLabel(item.LOCATION_TYPE) : "" // VOICE-AGENT-227, the "Set in" / "Filmed in" cards
  );
}

function seasonRailItems(items, idSerie) {
  return (Array.isArray(items) ? items : [])
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const seasonNumber = Number(item.SEASON_NUMBER);
      const title = firstValue(
        item.SEASON_TITLE,
        item.TITLE,
        Number.isFinite(seasonNumber)
          ? seasonNumber === 0
            ? "Specials"
            : `Season ${seasonNumber}`
          : "",
        "Season"
      );
      const airDate = firstValue(formatDate(item.DAT_AIR), item.AIR_YEAR);
      const episodes = item.EPISODE_COUNT ? `${item.EPISODE_COUNT} episodes` : "";
      return {
        ...item,
        ID_SERIE: item.ID_SERIE || idSerie,
        SEASON_TITLE: title,
        SEASON_SUBTITLE: uniqueNonEmpty([airDate, episodes]).join(" / "),
      };
    });
}

function episodeRailItems(items, idSerie, seasonNumber) {
  return (Array.isArray(items) ? items : [])
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const episodeNumber = Number(item.EPISODE_NUMBER);
      const episodeLabel = Number.isFinite(episodeNumber) ? `Episode ${episodeNumber}` : "Episode";
      const title = firstValue(item.EPISODE_TITLE, item.TITLE, episodeLabel);
      const airDate = firstValue(formatDate(item.DAT_AIR), item.AIR_YEAR);
      // VOICE-AGENT-139: the IMDb rating joins the subtitle, and only when it exists.
      // uniqueNonEmpty() drops the empty string, so an episode that has not aired shows
      // "Episode 6 / July 26, 2026" with nothing where the rating would be. That hole is
      // the point: the record is already there, the verdict is not.
      const imdbRating = formatImdbRating(item);
      return {
        ...item,
        ID_SERIE: item.ID_SERIE || idSerie,
        SEASON_NUMBER: item.SEASON_NUMBER ?? seasonNumber,
        EPISODE_TITLE: title,
        EPISODE_SUBTITLE: uniqueNonEmpty([
          episodeLabel,
          airDate,
          formatRuntime(item.RUNTIME),
          imdbRating ? `IMDb ${imdbRating}` : "",
        ]).join(" / "),
      };
    });
}

function uniqueNonEmpty(values) {
  const seen = new Set();
  return values
    .map((value) => String(value || "").trim())
    .filter((value) => {
      const key = value.toLowerCase();
      if (!value || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
}

function crewCreditLabels(item) {
  return uniqueNonEmpty([
    item.CREW_DEPARTMENT,
    item.CREW_JOB,
    item.JOB,
    item.DEPARTMENT,
  ]);
}

function contentCreditKey(item) {
  return firstValue(
    item.ID_MOVIE ? `movie:${item.ID_MOVIE}` : "",
    item.ID_SERIE ? `serie:${item.ID_SERIE}` : "",
    item.MOVIE_TITLE ? `movie-title:${String(item.MOVIE_TITLE).toLowerCase()}` : "",
    item.SERIE_TITLE ? `serie-title:${String(item.SERIE_TITLE).toLowerCase()}` : "",
    visualTitle(item).toLowerCase()
  );
}

function dedupeCrewCredits(items) {
  const grouped = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== "object" || !visualTitle(item)) {
      continue;
    }
    const key = contentCreditKey(item);
    const current = grouped.get(key);
    if (!current) {
      grouped.set(key, {
        item: { ...item },
        roles: crewCreditLabels(item),
      });
      continue;
    }
    current.roles = uniqueNonEmpty([...current.roles, ...crewCreditLabels(item)]);
  }

  return Array.from(grouped.values()).map(({ item, roles }) => ({
    ...item,
    CREW_DEPARTMENT: roles.join(", ") || item.CREW_DEPARTMENT,
  }));
}

// VOICE-AGENT-168. The fourth corner of a grid that was missing one. Two axes exist already:
// group a TITLE's credits by person (dedupePersonCastCredits / dedupePersonCrewCredits, used on
// movie and serie pages), and group a PERSON's credits by title, which existed for crew only
// (dedupeCrewCredits). Cast never got it, so Tim Curry's seven voices in Dinosaurs filled the
// Series rail with seven identical posters while tmdb-front, doing the same job in PHP, has
// always shown one line with the seven characters after it.
//
// Same shape as dedupeCrewCredits, the character labels replacing the job labels. First
// occurrence keeps its Map position, so the API's ordering (popularity, then billing) survives.
function dedupeContentCastCredits(items) {
  const grouped = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== "object" || !visualTitle(item)) {
      continue;
    }
    const key = contentCreditKey(item);
    const current = grouped.get(key);
    if (!current) {
      grouped.set(key, { item: { ...item }, roles: castCreditLabels(item) });
      continue;
    }
    current.roles = uniqueNonEmpty([...current.roles, ...castCreditLabels(item)]);
    // A repeated credit can be the one carrying the artwork; keep the first non-empty.
    if (!current.item.POSTER_PATH && item.POSTER_PATH) {
      current.item.POSTER_PATH = item.POSTER_PATH;
    }
  }

  return Array.from(grouped.values()).map(({ item, roles }) => ({
    ...item,
    CAST_CHARACTER: roles.join(", ") || item.CAST_CHARACTER,
  }));
}

function personCreditKey(item) {
  return firstValue(
    item.ID_PERSON ? `person:${item.ID_PERSON}` : "",
    item.PERSON_NAME ? `person-name:${String(item.PERSON_NAME).toLowerCase()}` : "",
    visualTitle(item).toLowerCase()
  );
}

function dedupePersonCrewCredits(items) {
  const grouped = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== "object" || !visualTitle(item)) {
      continue;
    }
    const key = personCreditKey(item);
    const current = grouped.get(key);
    if (!current) {
      grouped.set(key, {
        item: { ...item },
        roles: crewCreditLabels(item),
      });
      continue;
    }
    current.roles = uniqueNonEmpty([...current.roles, ...crewCreditLabels(item)]);
    if (!current.item.PROFILE_PATH && item.PROFILE_PATH) {
      current.item.PROFILE_PATH = item.PROFILE_PATH;
    }
    if (!current.item.ID_PERSON && item.ID_PERSON) {
      current.item.ID_PERSON = item.ID_PERSON;
    }
  }

  return Array.from(grouped.values()).map(({ item, roles }) => ({
    ...item,
    CREW_DEPARTMENT: roles.join(", ") || item.CREW_DEPARTMENT,
  }));
}

function castCreditLabels(item) {
  return uniqueNonEmpty([item.CAST_CHARACTER, item.CHARACTER, item.ROLE]);
}

// Group a content's cast by person so someone credited for several characters shows a
// single portrait with all their character names joined below it (mirrors
// dedupePersonCrewCredits for crew). First-billed occurrence keeps its Map position, so
// billing order is preserved.
function dedupePersonCastCredits(items) {
  const grouped = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== "object" || !visualTitle(item)) {
      continue;
    }
    const key = personCreditKey(item);
    const current = grouped.get(key);
    if (!current) {
      grouped.set(key, { item: { ...item }, roles: castCreditLabels(item) });
      continue;
    }
    current.roles = uniqueNonEmpty([...current.roles, ...castCreditLabels(item)]);
    if (!current.item.PROFILE_PATH && item.PROFILE_PATH) {
      current.item.PROFILE_PATH = item.PROFILE_PATH;
    }
    if (!current.item.ID_PERSON && item.ID_PERSON) {
      current.item.ID_PERSON = item.ID_PERSON;
    }
  }

  return Array.from(grouped.values()).map(({ item, roles }) => ({
    ...item,
    CAST_CHARACTER: roles.join(", ") || item.CAST_CHARACTER,
  }));
}

function visualImage(item, kind = "poster") {
  const size = kind === "profile" ? "w185" : kind === "logo" ? "w342" : "w342";
  return imageUrl(item.PROFILE_PATH || item.POSTER_PATH || item.STILL_PATH || item.IMAGE_PATH || item.LOGO_PATH || item.WIKIPEDIA_IMAGE_PATH, size);
}

// VOICE-AGENT-175: raw TMDb paths now, not pre-built URLs, see movieOrSeriePosterImages above.
function personPortraitImages(record) {
  const portraits = (Array.isArray(record.portraits) ? record.portraits : [])
    .map((item) => item?.IMAGE_PATH)
    .filter(Boolean);
  return uniqueNonEmpty([...portraits, record.PROFILE_PATH]);
}

function toggleFullscreenImageViewer(viewer) {
  const wasFullscreen = viewer.classList.contains("isFullscreen");
  document.querySelectorAll(".personPortraitViewer.isFullscreen").forEach((item) => {
    item.classList.remove("isFullscreen");
    resetImageZoom(item);
  });
  document.body.classList.toggle("imageViewerOpen", !wasFullscreen);
  if (!wasFullscreen) {
    viewer.classList.add("isFullscreen");
  }
}

// VOICE-AGENT-099: `body.imageViewerOpen` puts `overflow: hidden` on <body>, and it is only
// released by closing the viewer — whose callers are the Escape and Backspace key handlers
// (VOICE-AGENT-138 added the second), keys a touch device does not have. Wiping the results
// content destroys any fullscreen portrait viewer along with it and STRANDS the lock: the page then never scrolls again for the whole
// session. That matches the iPad/iPhone report exactly (vertical scrolling dead on a film
// detail, while its horizontal rails and every click kept working — the lock only blocks page
// scrolling). Every content wipe goes through here, so the lock is re-derived from the DOM
// and can never outlive the viewer that owns it.
function clearResultsContent() {
  resultsContent.replaceChildren();
  document.body.classList.toggle("imageViewerOpen", isFullscreenImageViewerOpen());
}

// VOICE-AGENT-138: single reading of "an image currently owns the screen", used by the
// results wipe above and by the Backspace shortcut (which closes the viewer instead of
// navigating the page hidden underneath it).
function isFullscreenImageViewerOpen() {
  return Boolean(document.querySelector(".personPortraitViewer.isFullscreen"));
}

function closeFullscreenImageViewer() {
  document.querySelectorAll(".personPortraitViewer.isFullscreen").forEach((item) => {
    item.classList.remove("isFullscreen");
    resetImageZoom(item);
  });
  document.body.classList.remove("imageViewerOpen");
}

const SLIDESHOW_INTERVAL_MS = 2600;

// VOICE-AGENT-055: pinch-to-zoom on a fullscreen image, to look at a detail of a poster, a
// backdrop or a portrait. Fullscreen only: inline, the card keeps `touch-action: pan-y` so the
// page still scrolls under the finger. Two fingers zoom around their midpoint (1x to 5x), one
// finger pans while zoomed, a double tap goes back to 1x. While zoomed a single tap does NOT
// close the viewer (it would throw away the detail the user just reached); at 1x it does, as
// before. The swipe navigation is the caller's, and it asks `isGestureOwned()` first: a pinch,
// or any gesture on a zoomed image, is never a swipe. Closing the viewer and changing the
// picture both come back to 1x through `resetImageZoom()`.
const IMAGE_ZOOM_MAX = 5;
const IMAGE_ZOOM_DOUBLE_TAP_MS = 350;
const imageZoomControllers = new WeakMap();

function resetImageZoom(viewer) {
  imageZoomControllers.get(viewer)?.reset();
}

function attachImageZoom(viewer, img, { onPinchStart } = {}) {
  const pointers = new Map();
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let pinch = null;
  let pan = null;
  let gestureOwned = false;
  let suppressClick = false;
  let lastTapAt = 0;

  const apply = () => {
    img.style.transform = scale > 1 ? `translate(${tx}px, ${ty}px) scale(${scale})` : "";
    viewer.classList.toggle("isZoomed", scale > 1);
  };
  const reset = () => {
    scale = 1;
    tx = 0;
    ty = 0;
    pinch = null;
    pan = null;
    apply();
  };
  // Keep the picture over the screen: the bounds come from the picture's own rendered size
  // (object-fit: contain letterboxes it inside the img box), not from the box.
  const clamp = () => {
    const boxWidth = img.clientWidth;
    const boxHeight = img.clientHeight;
    const fit = img.naturalWidth && img.naturalHeight
      ? Math.min(boxWidth / img.naturalWidth, boxHeight / img.naturalHeight)
      : 0;
    const shownWidth = fit ? img.naturalWidth * fit : boxWidth;
    const shownHeight = fit ? img.naturalHeight * fit : boxHeight;
    const maxX = Math.max(0, (shownWidth * scale - boxWidth) / 2);
    const maxY = Math.max(0, (shownHeight * scale - boxHeight) / 2);
    tx = Math.min(maxX, Math.max(-maxX, tx));
    ty = Math.min(maxY, Math.max(-maxY, ty));
  };
  // Centre of the img box without the current transform (scaling about the centre does not
  // move it, translating does).
  const layoutCentre = () => {
    const rect = img.getBoundingClientRect();
    return { x: rect.left + rect.width / 2 - tx, y: rect.top + rect.height / 2 - ty };
  };
  const pinchGeometry = () => {
    const [a, b] = [...pointers.values()];
    return {
      distance: Math.hypot(b.x - a.x, b.y - a.y) || 1,
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  };
  const startPinch = () => {
    const { distance, mid } = pinchGeometry();
    const centre = layoutCentre();
    pinch = {
      distance,
      scale,
      centre,
      // The point of the picture under the fingers, in unscaled picture coordinates.
      anchor: { x: (mid.x - centre.x - tx) / scale, y: (mid.y - centre.y - ty) / scale },
    };
    pan = null;
  };
  const startPan = (point) => {
    pan = { x: point.x, y: point.y, tx, ty };
    pinch = null;
  };

  img.draggable = false;
  viewer.addEventListener("pointerdown", (event) => {
    if (pointers.size === 0) {
      // A new gesture starts: forget what the previous one decided.
      gestureOwned = scale > 1;
      suppressClick = false;
    }
    if (!viewer.classList.contains("isFullscreen") || event.target.closest("button")) {
      return;
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY });
    if (pointers.size === 2) {
      gestureOwned = true;
      onPinchStart?.();
      startPinch();
    } else if (pointers.size === 1 && scale > 1) {
      startPan(event);
    }
  });
  viewer.addEventListener("pointermove", (event) => {
    const point = pointers.get(event.pointerId);
    if (!point) {
      return;
    }
    point.x = event.clientX;
    point.y = event.clientY;
    if (Math.hypot(point.x - point.startX, point.y - point.startY) > 8 && gestureOwned) {
      suppressClick = true;
    }
    if (pinch && pointers.size >= 2) {
      const { distance, mid } = pinchGeometry();
      scale = Math.min(IMAGE_ZOOM_MAX, Math.max(1, pinch.scale * (distance / pinch.distance)));
      tx = mid.x - pinch.centre.x - scale * pinch.anchor.x;
      ty = mid.y - pinch.centre.y - scale * pinch.anchor.y;
      clamp();
      apply();
      event.preventDefault();
    } else if (pan && scale > 1) {
      tx = pan.tx + (point.x - pan.x);
      ty = pan.ty + (point.y - pan.y);
      clamp();
      apply();
      event.preventDefault();
    }
  });
  const release = (event) => {
    if (!pointers.delete(event.pointerId)) {
      return;
    }
    if (pinch) {
      suppressClick = true;
    }
    if (pointers.size === 1) {
      // One finger left after a pinch: carry on as a pan from where it is.
      const [remaining] = pointers.values();
      if (scale > 1) {
        startPan(remaining);
      } else {
        pinch = null;
      }
    } else if (pointers.size === 0) {
      pinch = null;
      pan = null;
      if (scale < 1.02) {
        reset();
      }
    }
  };
  viewer.addEventListener("pointerup", release);
  viewer.addEventListener("pointercancel", release);

  const controller = {
    reset,
    isZoomed: () => scale > 1,
    // True while (and just after) a gesture that belongs to the zoom: the caller must not read
    // it as a swipe.
    isGestureOwned: () => gestureOwned,
    // Called first by the img click handler; true means "the zoom used this tap".
    handleClick: () => {
      if (suppressClick) {
        suppressClick = false;
        return true;
      }
      if (scale <= 1) {
        return false;
      }
      const now = Date.now();
      if (now - lastTapAt < IMAGE_ZOOM_DOUBLE_TAP_MS) {
        lastTapAt = 0;
        reset();
      } else {
        lastTapAt = now;
      }
      return true;
    },
  };
  imageZoomControllers.set(viewer, controller);
  return controller;
}

// VOICE-AGENT-175: TMDb only serves pictures at a handful of pre-rendered widths (its
// /configuration endpoint's poster_sizes / backdrop_sizes / profile_sizes), fixed at build
// time until now (w500 posters, h632 portraits, w1280 backdrops) regardless of how large the
// picture is actually displayed. On an iPad or a desktop the fullscreen viewer can render far
// bigger than that, so a small source just sits there upscaled and soft. Each entry's second
// value is that rung's pixel size along the picture's own long edge (height for the
// portrait-shaped kinds, width for the landscape-shaped ones), so every kind compares on the
// same footing against the box it will actually fill.
const TMDB_SIZE_LADDER = {
  poster: [["w92", 138], ["w154", 231], ["w185", 278], ["w342", 513], ["w500", 750], ["w780", 1170]],
  portrait: [["h632", 632]],
  backdrop: [["w300", 300], ["w780", 780], ["w1280", 1280]],
  still: [["w300", 300], ["w780", 780], ["w1280", 1280]],
};
const TMDB_DEFAULT_SIZE = { poster: "w500", portrait: "h632", backdrop: "w1280", still: "w780" };

// Smallest TMDb rung whose long edge still covers the box, in device pixels: never smaller
// than the box needs, but not "original" just because the screen is large. `boxWidthPx` /
// `boxHeightPx` are the CSS pixel box the picture is about to render into; using the larger of
// the two as the target is a safe upper bound for object-fit:contain (the rendered picture's
// long edge can never exceed it), even when the box and the picture don't share an orientation.
function tmdbSizeForBox(kind, boxWidthPx, boxHeightPx) {
  const ladder = TMDB_SIZE_LADDER[kind] || TMDB_SIZE_LADDER.poster;
  const dpr = window.devicePixelRatio || 1;
  const target = Math.max(boxWidthPx || 0, boxHeightPx || 0) * dpr;
  const fit = ladder.find(([, longEdge]) => longEdge >= target);
  return fit ? fit[0] : "original";
}

// VOICE-AGENT-169: one swipe viewer behind the portraits, the posters and the backdrops. The
// three used to be near-identical copies that had each drifted to a different subset of the
// controls (the arrows on portraits only, the slideshow on backdrops only), the same incomplete
// symmetry that produced VOICE-AGENT-168. Built once and switched by options, so a control added
// here appears on all three.
function buildSwipeImageViewer(record, {
  kind,
  images,
  altText,
  viewerClass = "personPortraitViewer",
  counterClass = "personPortraitCounter",
  autoStart = false,
}) {
  const viewer = document.createElement("div");
  viewer.className = viewerClass;

  if (!images.length) {
    const fallback = document.createElement("div");
    fallback.className = "posterFallback";
    fallback.textContent = titleForRecord(record);
    viewer.append(fallback);
    return viewer;
  }

  // VOICE-AGENT-169: restore the frame and the running state saved for this kind of viewer on
  // this page; `running: null` means nothing was saved, so this viewer's own default applies.
  const saved = readPendingSlideshowState(kind, images.length);
  let index = saved.index;
  let pointerStartX = null;
  let swiped = false;
  let slideshowTimer = null;

  const img = document.createElement("img");
  setImageText(img, altText);
  viewer.append(img);

  const counter = document.createElement("div");
  counter.className = counterClass;

  const previous = document.createElement("button");
  previous.className = "portraitNav portraitNavPrev";
  previous.type = "button";
  previous.setAttribute("aria-label", "Previous image");
  previous.textContent = "‹";

  const next = document.createElement("button");
  next.className = "portraitNav portraitNavNext";
  next.type = "button";
  next.setAttribute("aria-label", "Next image");
  next.textContent = "›";

  const slideshowButton = document.createElement("button");
  slideshowButton.className = "slideshowToggle";
  slideshowButton.type = "button";
  slideshowButton.textContent = "▶";
  slideshowButton.setAttribute("aria-label", "Start slideshow");
  slideshowButton.setAttribute("aria-pressed", "false");

  // VOICE-AGENT-175: `images` holds raw TMDb paths, not pre-built URLs. The size is picked
  // fresh each render, fullscreen (viewport-sized) getting a sharper rung than the card.
  const update = () => {
    const isFullscreen = viewer.classList.contains("isFullscreen");
    const size = isFullscreen
      ? tmdbSizeForBox(kind, window.innerWidth - 36, window.innerHeight - 36)
      : (TMDB_DEFAULT_SIZE[kind] || TMDB_DEFAULT_SIZE.poster);
    const src = imageUrl(images[index], size) || "";
    if (img.getAttribute("src") !== src) {
      // VOICE-AGENT-055: a new picture (or a new size of it) always arrives at 1x.
      resetImageZoom(viewer);
    }
    img.src = src;
    counter.textContent = `${index + 1} / ${images.length}`;
  };
  const show = (direction) => {
    if (images.length < 2) {
      return;
    }
    index = (index + direction + images.length) % images.length;
    update();
  };
  const setSlideshowRunning = (running) => {
    if (slideshowTimer) {
      window.clearInterval(slideshowTimer);
      slideshowTimer = null;
    }
    if (running && images.length > 1) {
      slideshowTimer = window.setInterval(() => {
        if (!viewer.isConnected) {
          setSlideshowRunning(false);
          return;
        }
        show(1);
      }, SLIDESHOW_INTERVAL_MS);
    }
    const isRunning = Boolean(slideshowTimer);
    slideshowButton.textContent = isRunning ? "■" : "▶";
    slideshowButton.setAttribute("aria-label", `${isRunning ? "Stop" : "Start"} slideshow`);
    slideshowButton.setAttribute("aria-pressed", isRunning ? "true" : "false");
  };
  // VOICE-AGENT-169: a deliberate move by the user wins over the automatic one. An arrow or a
  // swipe stops the slideshow instead of being overwritten by it 2.6 seconds later.
  const showByHand = (direction) => {
    setSlideshowRunning(false);
    show(direction);
  };

  activeSlideshowViewers.set(kind, {
    getState: () => ({ index, running: Boolean(slideshowTimer) }),
    resume: () => setSlideshowRunning(true),
  });

  previous.addEventListener("click", (event) => {
    event.stopPropagation();
    showByHand(-1);
  });
  next.addEventListener("click", (event) => {
    event.stopPropagation();
    showByHand(1);
  });
  slideshowButton.addEventListener("click", (event) => {
    event.stopPropagation();
    const starting = !slideshowTimer;
    if (starting) {
      // VOICE-AGENT-055: the slideshow never runs over a zoomed picture.
      resetImageZoom(viewer);
    }
    setSlideshowRunning(starting);
  });

  // VOICE-AGENT-055: a pinch pauses a running slideshow, through the same switch as the ■
  // button, so the button shows ▶ and the saved page state records "stopped". Coming back to
  // 1x does not restart it: the user resumes with ▶.
  const zoom = attachImageZoom(viewer, img, { onPinchStart: () => setSlideshowRunning(false) });

  img.addEventListener("click", () => {
    if (zoom.handleClick()) {
      swiped = false;
      return;
    }
    if (swiped) {
      swiped = false;
      return;
    }
    toggleFullscreenImageViewer(viewer);
    // VOICE-AGENT-175: the class just flipped, re-run at the (now current) box's resolution.
    update();
  });
  viewer.addEventListener("pointerdown", (event) => {
    pointerStartX = event.clientX;
    swiped = false;
  });
  viewer.addEventListener("pointerup", (event) => {
    if (pointerStartX === null) {
      return;
    }
    const deltaX = event.clientX - pointerStartX;
    pointerStartX = null;
    if (zoom.isGestureOwned() || zoom.isZoomed()) {
      // VOICE-AGENT-055: a pinch, or a pan on a zoomed picture, is not a swipe.
      return;
    }
    if (Math.abs(deltaX) >= 40) {
      swiped = true;
      showByHand(deltaX < 0 ? 1 : -1);
    }
  });
  viewer.addEventListener("pointercancel", () => {
    pointerStartX = null;
  });

  update();
  if (images.length > 1) {
    viewer.append(counter, previous, next, slideshowButton);
    // A restored state wins over the auto-start default in both directions: a slideshow the user
    // had stopped stays stopped, one they had running resumes. Reduced motion suppresses the
    // default only, never a state the user set by hand.
    const shouldRun = saved.running === null
      ? (autoStart && !prefersReducedMotion())
      : saved.running;
    setSlideshowRunning(shouldRun);
  }

  return viewer;
}

function buildPersonPortraitViewer(record) {
  // VOICE-AGENT-169: portraits auto-play on arrival, like the backdrops of a movie page.
  return buildSwipeImageViewer(record, {
    kind: "portrait",
    images: personPortraitImages(record),
    altText: titleForRecord(record),
    autoStart: true,
  });
}

// VOICE-AGENT-175: takes the raw TMDb path (not a pre-built URL) plus its kind, so the picture
// can be re-fetched at a sharper rung when the viewer goes fullscreen, same as the swipe viewers.
function buildSingleImageViewer(record, path, kind = "poster") {
  const viewer = document.createElement("div");
  viewer.className = "personPortraitViewer";
  const img = document.createElement("img");
  const render = () => {
    const isFullscreen = viewer.classList.contains("isFullscreen");
    const size = isFullscreen
      ? tmdbSizeForBox(kind, window.innerWidth - 36, window.innerHeight - 36)
      : (TMDB_DEFAULT_SIZE[kind] || TMDB_DEFAULT_SIZE.poster);
    img.src = imageUrl(path, size) || "";
  };
  fitWikipediaImage(viewer, img);
  render();
  setImageText(img, titleForRecord(record));
  const zoom = attachImageZoom(viewer, img);
  img.addEventListener("click", () => {
    if (zoom.handleClick()) {
      return;
    }
    toggleFullscreenImageViewer(viewer);
    render();
  });
  viewer.append(img);
  return viewer;
}

// VOICE-AGENT-175: raw TMDb paths now, not pre-built URLs; buildSwipeImageViewer picks the
// size per render (card vs fullscreen).
function movieOrSeriePosterImages(record) {
  const posters = (Array.isArray(record.posters) ? record.posters : [])
    .map((item) => item?.IMAGE_PATH)
    .filter(Boolean);
  return uniqueNonEmpty([...posters, record.POSTER_PATH]);
}

function buildPosterSwipeViewer(record) {
  // VOICE-AGENT-169: posters get the button and the arrows but NO auto-start (decision
  // 2026-08-27). A movie page would otherwise open with two slideshows running side by side.
  return buildSwipeImageViewer(record, {
    kind: "poster",
    images: movieOrSeriePosterImages(record),
    altText: titleForRecord(record),
    autoStart: false,
  });
}

function movieOrSerieBackdropImages(record) {
  const backdrops = (Array.isArray(record.backdrops) ? record.backdrops : [])
    .map((item) => item?.IMAGE_PATH)
    .filter(Boolean);
  return uniqueNonEmpty([...backdrops, record.BACKDROP_PATH]);
}

function buildBackdropSwipeViewer(record) {
  const images = movieOrSerieBackdropImages(record);
  if (!images.length) {
    // The caller appends nothing rather than an empty frame.
    return null;
  }
  return buildSwipeImageViewer(record, {
    kind: "backdrop",
    images,
    altText: `${titleForRecord(record)} backdrop`,
    viewerClass: "personPortraitViewer backdropViewer",
    counterClass: "personPortraitCounter backdropCounter",
    autoStart: true,
  });
}

function buildDetailVisualCard(item, kind = "poster") {
  const title = visualTitle(item);
  const request = detailRequestFromRecord(item);
  const card = document.createElement(request ? "button" : "div");
  card.className = "detailVisualCard";
  // VOICE-AGENT-140: the API already flagged the entry you are currently looking at
  // (IS_CURRENT on a collection's members, on a series' seasons), but the front ignored it,
  // so a rail showed every sibling with nothing to say which one is the page you are on.
  // Harmless for a film collection, where posters differ; confusing for seasons of one
  // show, whose posters are often identical bar the number. MySQL returns the boolean as
  // 1/0, hence the loose truthiness check rather than === true.
  if (item && (item.IS_CURRENT === true || item.IS_CURRENT === 1)) {
    card.classList.add("isCurrentEntry");
    card.setAttribute("aria-current", "true");
  }
  if (request) {
    card.type = "button";
    card.setAttribute("aria-label", `Open ${title}`);
    card.addEventListener("click", () => {
      showRecordDetail(item).catch((error) => {
        log("detail page click error", error.message);
      });
    });
  }

  const media = document.createElement("div");
  media.className = "detailVisualMedia";
  const src = visualImage(item, kind);
  const synthetic = (item.ID_COMPANY || item.ID_NETWORK)
    ? { itemClass: item.ID_NETWORK ? "network" : "company", id: item.ID_NETWORK || item.ID_COMPANY }
    : null;
  if (src) {
    const img = document.createElement("img");
    img.src = src;
    setImageText(img, title);
    media.append(img);
    fitWikipediaImage(media, img);
    applySyntheticLogo(media, img, title, synthetic);
  } else {
    const fallback = document.createElement("div");
    fallback.className = "posterFallback";
    fallback.textContent = title;
    media.append(fallback);
    applySyntheticLogo(media, null, title, synthetic);
  }
  // VOICE-AGENT-225: only a group's work rows carry MEMBER_COUNT / IS_GROUP_CREDITED.
  if (item && (item.MEMBER_COUNT !== undefined || item.IS_GROUP_CREDITED !== undefined)) {
    appendGroupWorkBadges(media, item);
  }

  const text = document.createElement("div");
  text.className = "detailVisualText";
  appendText(text, "detailVisualTitle", title);
  const subtitleText = visualSubtitle(item);
  if (subtitleText) {
    const subtitle = document.createElement("div");
    subtitle.className = "detailVisualSubtitle";
    subtitle.textContent = subtitleText;
    // Long credits (e.g. one actor's many roles) are clamped to 3 lines so cards
    // keep an even height; tapping a clamped subtitle reveals the full text.
    // stopPropagation keeps that tap from also opening the card's detail page.
    subtitle.addEventListener("click", (event) => {
      if (!subtitle.classList.contains("isClampable")) {
        return;
      }
      event.stopPropagation();
      subtitle.classList.toggle("isExpanded");
    });
    text.append(subtitle);
    // Flag as clampable only once it's laid out and actually overflows, so short
    // credits stay non-interactive.
    requestAnimationFrame(() => {
      if (subtitle.scrollHeight > subtitle.clientHeight + 1) {
        subtitle.classList.add("isClampable");
      }
    });
  }
  // VOICE-AGENT-085: make this rail card participate in spoken-card highlighting, so when
  // the assistant names it (e.g. a recommendation from the Recommend rail) it lights up
  // like a search result card. Page-scoped unique index (across all rails); highlight only,
  // no scroll (VOICE-AGENT-065). Cards without a usable title stay unmatched.
  if (title) {
    card.dataset.resultIndex = String((detailSpokenCardIndexCounter += 1));
    setSpokenCardMatchData(card, { title, subtitle: subtitleText });
  }
  card.append(media, text);
  return card;
}

// One upstream collection can feed SEVERAL rails (a location splits `movies` into filmed-here
// and set-here on LOCATION_ROLE), so the lookup returns every section, not the first match.
function findDetailRailSections(collectionName, state = currentDetailState) {
  if (!state?.container?.isConnected || !collectionName) {
    return [];
  }
  return Array.from(state.container.querySelectorAll(".detailVisualSection[data-detail-collection]"))
    .filter((section) => section.dataset.detailCollection === collectionName);
}

// The role an association row carries. Only locations use it today (LOCATION_ROLE, 'filming'
// or 'narrative'); everything else returns "" and takes the unsplit path.
function detailItemRole(item) {
  return String(item?.LOCATION_ROLE || "").trim().toLowerCase();
}

function detailRailAutoLoadThreshold(rail) {
  return Math.max(DETAIL_RAIL_AUTO_LOAD_THRESHOLD_PX, rail.clientWidth * 0.5);
}

function maybeAutoLoadDetailRailPage(rail, { allowErrorRetry = false } = {}) {
  const collectionName = rail?.dataset?.detailCollection || "";
  const meta = collectionName ? detailCollectionPagination(collectionName) : null;
  const hasLoadError = Boolean(currentDetailState?.collectionErrors?.[collectionName]);
  if (
    !collectionName ||
    !meta ||
    meta.total <= meta.loaded ||
    loadingDetailCollections.has(collectionName) ||
    (hasLoadError && !allowErrorRetry)
  ) {
    return;
  }

  const remaining = rail.scrollWidth - rail.clientWidth - rail.scrollLeft;
  if (remaining <= detailRailAutoLoadThreshold(rail)) {
    if (hasLoadError) {
      delete currentDetailState.collectionErrors[collectionName];
      updateDetailRailHeader(collectionName);
    }
    loadDetailCollectionPage(collectionName);
  }
}

function scheduleDetailRailAutoLoadCheck(rail, { allowErrorRetry = false } = {}) {
  if (!rail || rail.dataset.detailRailAutoLoadScheduled === "true") {
    if (rail && allowErrorRetry) {
      rail.dataset.detailRailAutoLoadRetry = "true";
    }
    return;
  }

  rail.dataset.detailRailAutoLoadScheduled = "true";
  rail.dataset.detailRailAutoLoadRetry = allowErrorRetry ? "true" : "false";
  window.requestAnimationFrame(() => {
    const shouldAllowErrorRetry = rail.dataset.detailRailAutoLoadRetry === "true";
    delete rail.dataset.detailRailAutoLoadScheduled;
    delete rail.dataset.detailRailAutoLoadRetry;
    maybeAutoLoadDetailRailPage(rail, { allowErrorRetry: shouldAllowErrorRetry });
  });
}

// "N of M" only means something on a rail that holds the whole collection. A role rail holds
// half of it while `total` counts both halves, and the API exposes no per-role total, so it
// reports what it actually shows rather than a number that would always look short.
function detailRailCountText(meta, role, railCardCount) {
  return role ? String(railCardCount) : `${meta.loaded} of ${meta.total}`;
}

function updateDetailRailHeader(collectionName) {
  findDetailRailSections(collectionName).forEach((section) => {
    updateDetailRailHeaderSection(section, collectionName);
  });
}

function updateDetailRailHeaderSection(section, collectionName) {
  const meta = detailCollectionPagination(collectionName);
  const titleBlock = section.querySelector(".detailRailTitleBlock");
  if (!titleBlock) {
    return;
  }

  const role = section.dataset.detailRole || "";
  const railCardCount = section.querySelectorAll(".detailVisualCard").length;
  let count = titleBlock.querySelector(".detailRailCount");
  if (meta && meta.total > 0) {
    if (!count) {
      count = document.createElement("div");
      count.className = "detailRailCount";
      titleBlock.append(count);
    }
    count.textContent = detailRailCountText(meta, role, railCardCount);
  } else if (count) {
    count.remove();
  }

  let errorText = titleBlock.querySelector(".detailRailError");
  const loadError = currentDetailState?.collectionErrors?.[collectionName] || "";
  if (loadError) {
    if (!errorText) {
      errorText = document.createElement("div");
      errorText.className = "detailRailError";
      titleBlock.append(errorText);
    }
    errorText.textContent = "Load failed";
    errorText.title = loadError;
  } else if (errorText) {
    errorText.remove();
  }
}

function appendDetailRailItems(collectionName, items) {
  const sections = findDetailRailSections(collectionName);
  if (!sections.length) {
    return false;
  }

  const displayItems = detailRailDisplayItems(collectionName, items, currentDetailState?.detail);
  const clean = (Array.isArray(displayItems) ? displayItems : [])
    .filter((item) => item && typeof item === "object" && visualTitle(item));

  let handled = false;
  sections.forEach((section) => {
    const rail = section.querySelector(".detailVisualRail[data-detail-collection]");
    if (!rail) {
      return;
    }
    // The rail exists, so the page is accounted for even when this half of it is empty;
    // returning false here would make the caller re-render the whole detail.
    handled = true;
    const role = rail.dataset.detailRole || "";
    const mine = role ? clean.filter((item) => detailItemRole(item) === role) : clean;
    if (!mine.length) {
      return;
    }

    const kind = rail.dataset.detailRailKind || "poster";
    const scrollLeft = rail.scrollLeft;
    const fragment = document.createDocumentFragment();
    mine.forEach((item) => {
      fragment.append(buildDetailVisualCard(item, kind));
    });
    rail.append(fragment);
    rail.scrollLeft = scrollLeft;
    rail.dispatchEvent(new CustomEvent("detailRailUpdated"));
  });
  return handled;
}

function detailRailDisplayItems(collectionName, items, detail = currentDetailState?.detail) {
  if (collectionName === "seasons") {
    return seasonRailItems(items, detail?.ID_SERIE);
  }
  if (collectionName === "episodes") {
    // VOICE-AGENT-232: a location's episodes span many series and carry their own keys.
    if (detail?.ID_LOCATION && !detail?.ID_EPISODE) {
      return locationEpisodeRailItems(items);
    }
    return episodeRailItems(items, detail?.ID_SERIE, detail?.SEASON_NUMBER);
  }
  if (collectionName === "crew") {
    return dedupePersonCrewCredits(items);
  }
  if (collectionName === "movie_crew" || collectionName === "series_crew") {
    return dedupeCrewCredits(items);
  }
  return items;
}

function appendVisualRail(parent, title, items, { kind = "poster", collectionName = "", role = "", allowEmpty = false } = {}) {
  const clean = (Array.isArray(items) ? items : [])
    .filter((item) => item && typeof item === "object" && visualTitle(item));
  // `allowEmpty` keeps a role rail on screen when its half of the first page came back empty
  // but later pages can still fill it. Without it the rail would not exist and the rows would
  // have nowhere to land.
  if (!clean.length && !allowEmpty) {
    return false;
  }

  const section = document.createElement("section");
  section.className = "detailVisualSection";
  if (collectionName) {
    section.dataset.detailCollection = collectionName;
    section.dataset.detailRailTitle = title;
  }
  if (role) {
    section.dataset.detailRole = role;
  }
  const header = document.createElement("div");
  header.className = "detailRailHeader";
  const titleBlock = document.createElement("div");
  titleBlock.className = "detailRailTitleBlock";
  appendText(titleBlock, "detailSubheading", title);
  const meta = collectionName ? detailCollectionPagination(collectionName) : null;
  if (meta && meta.total > 0) {
    const count = document.createElement("div");
    count.className = "detailRailCount";
    count.textContent = detailRailCountText(meta, role, clean.length);
    titleBlock.append(count);
  }
  const loadError = collectionName ? currentDetailState?.collectionErrors?.[collectionName] : "";
  if (loadError) {
    const errorText = document.createElement("div");
    errorText.className = "detailRailError";
    errorText.textContent = "Load failed";
    errorText.title = loadError;
    titleBlock.append(errorText);
  }
  header.append(titleBlock);

  const controls = document.createElement("div");
  controls.className = "detailRailControls";
  const previous = document.createElement("button");
  previous.className = "detailRailControl";
  previous.type = "button";
  previous.textContent = "<";
  previous.setAttribute("aria-label", `Scroll ${title} left`);
  const next = document.createElement("button");
  next.className = "detailRailControl";
  next.type = "button";
  next.textContent = ">";
  next.setAttribute("aria-label", `Scroll ${title} right`);
  controls.append(previous, next);
  header.append(controls);

  const rail = document.createElement("div");
  rail.className = `detailVisualRail ${kind === "profile" ? "profileRail" : ""}`;
  rail.dataset.detailRailKind = kind;
  if (collectionName) {
    rail.dataset.detailCollection = collectionName;
  }
  if (role) {
    rail.dataset.detailRole = role;
  }
  clean.forEach((item) => {
    rail.append(buildDetailVisualCard(item, kind));
  });

  const scrollRail = (direction) => {
    const firstCard = rail.querySelector(".detailVisualCard");
    const cardWidth = firstCard ? firstCard.getBoundingClientRect().width : 140;
    rail.scrollBy({
      left: direction * Math.max(cardWidth * 3, rail.clientWidth * 0.75),
      behavior: "smooth",
    });
  };
  const updateControls = () => {
    const hasOverflow = rail.scrollWidth > rail.clientWidth + 1;
    previous.hidden = !hasOverflow;
    next.hidden = !hasOverflow;
    previous.disabled = !hasOverflow || rail.scrollLeft <= 1;
    next.disabled = !hasOverflow || rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
  };
  const updateRailState = (options = {}) => {
    const config = options && options.allowErrorRetry ? options : {};
    updateControls();
    scheduleDetailRailAutoLoadCheck(rail, config);
  };
  previous.addEventListener("click", () => scrollRail(-1));
  next.addEventListener("click", () => scrollRail(1));
  rail.addEventListener("scroll", () => updateRailState({ allowErrorRetry: true }), { passive: true });
  rail.addEventListener("detailRailUpdated", () => updateRailState());
  window.requestAnimationFrame(updateRailState);
  if (typeof ResizeObserver === "function") {
    const resizeObserver = new ResizeObserver(updateRailState);
    resizeObserver.observe(rail);
  } else {
    window.addEventListener("resize", updateRailState);
  }

  section.append(header, rail);
  parent.append(section);
  return true;
}

// VOICE-AGENT-070: YouTube/Vimeo video rail on a movie/serie detail. The API `videos`
// field already carries THUMBNAIL_URL / EMBED_URL / WATCH_URL / VIDEO_NAME per row; clicking
// a card plays the video inline in a modal (no leaving the app).
function isPlayableVideo(video) {
  if (!video || typeof video !== "object") return false;
  const embeddable = video.EMBED_URL || video.WATCH_URL;
  const hasThumb = video.THUMBNAIL_URL || video.VIDEO_KEY;
  return Boolean(embeddable && hasThumb);
}

function videoThumbUrl(video) {
  if (video.THUMBNAIL_URL) return video.THUMBNAIL_URL;
  if (String(video.VIDEO_SITE || "").toLowerCase() === "youtube" && video.VIDEO_KEY) {
    return `https://img.youtube.com/vi/${video.VIDEO_KEY}/hqdefault.jpg`;
  }
  return "";
}

// VOICE-AGENT-207: `large` fills the browser window (16:9, small margin), which is how a trailer
// asked for by voice opens, since a voice command cannot request real fullscreen (every browser
// demands a click or a key for that). The ⤡/⤢ button switches between the large and the small
// window; YouTube's own button still gives true fullscreen.
function openVideoModal(video, { large = false, source = "click" } = {}) {
  const site = String(video.VIDEO_SITE || "").toLowerCase();
  let embed = video.EMBED_URL || "";
  if (!embed && site === "youtube" && video.VIDEO_KEY) embed = `https://www.youtube.com/embed/${video.VIDEO_KEY}`;
  if (!embed) {
    if (video.WATCH_URL) window.open(video.WATCH_URL, "_blank", "noopener");
    return;
  }
  closeActiveVideoModal?.();
  const src = embed + (embed.includes("?") ? "&" : "?") + "autoplay=1&rel=0";
  const overlay = document.createElement("div");
  overlay.className = "videoModalOverlay";
  const frameWrap = document.createElement("div");
  frameWrap.className = "videoModalFrame";
  frameWrap.classList.toggle("isLarge", large);
  const iframe = document.createElement("iframe");
  iframe.src = src;
  iframe.title = video.VIDEO_NAME || "Video";
  iframe.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share");
  iframe.setAttribute("allowfullscreen", "");
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "videoModalClose";
  closeBtn.setAttribute("aria-label", "Close video");
  closeBtn.textContent = "✕";
  const sizeBtn = document.createElement("button");
  sizeBtn.type = "button";
  sizeBtn.className = "videoModalSize";
  const syncSizeButton = () => {
    const isLarge = frameWrap.classList.contains("isLarge");
    sizeBtn.textContent = isLarge ? "⤡" : "⤢";
    sizeBtn.setAttribute("aria-label", isLarge ? "Smaller video window" : "Larger video window");
    sizeBtn.title = isLarge ? "Smaller window" : "Larger window";
  };
  syncSizeButton();
  sizeBtn.addEventListener("click", () => {
    frameWrap.classList.toggle("isLarge");
    syncSizeButton();
    clientLog("video_modal_resize", { large: frameWrap.classList.contains("isLarge") });
  });
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
    if (closeActiveVideoModal === close) {
      closeActiveVideoModal = null;
      videoModalOpen = false;
      syncMicrophone("video closed");
      clientLog("video_modal_closed", { source });
    }
  };
  const onKey = (event) => { if (event.key === "Escape") close(); };
  overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });
  closeBtn.addEventListener("click", close);
  document.addEventListener("keydown", onKey);
  frameWrap.append(iframe, sizeBtn, closeBtn);
  overlay.append(frameWrap);
  document.body.append(overlay);
  closeActiveVideoModal = close;
  videoModalOpen = true;
  syncMicrophone("video opened");
  clientLog("video_modal_opened", { source, large, site, type: video.VIDEO_TYPE || "", name: video.VIDEO_NAME || "" });
}

// VOICE-AGENT-207: the video "the trailer" means on this page. A Trailer before a Teaser before
// anything else (featurette, clip), then the UI language, then the API's own order.
const TRAILER_TYPE_RANK = { trailer: 0, teaser: 1 };
function pickTrailerVideo(videos, uiLanguage) {
  const playable = (Array.isArray(videos) ? videos : []).filter(isPlayableVideo);
  const language = String(uiLanguage || "").toLowerCase();
  const rank = (video, position) => {
    const type = String(video.VIDEO_TYPE || "").toLowerCase();
    const typeRank = TRAILER_TYPE_RANK[type] ?? 2;
    const videoLanguage = String(video.ISO_639_1 || video.VIDEO_LANGUAGE || video.LANGUAGE || "").toLowerCase();
    const languageRank = language && videoLanguage === language ? 0 : 1;
    return [typeRank, languageRank, position];
  };
  return playable
    .map((video, position) => ({ video, key: rank(video, position) }))
    .sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2])[0]?.video || null;
}

function buildVideoCard(video) {
  const name = video.VIDEO_NAME || "Video";
  const card = document.createElement("button");
  card.type = "button";
  card.className = "detailVisualCard videoCard";
  card.setAttribute("aria-label", `Play ${name}`);
  card.addEventListener("click", () => openVideoModal(video));

  const media = document.createElement("div");
  media.className = "detailVisualMedia videoMedia";
  const thumb = videoThumbUrl(video);
  if (thumb) {
    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.src = thumb;
    setImageText(img, name);
    media.append(img);
  } else {
    const fallback = document.createElement("div");
    fallback.className = "posterFallback";
    fallback.textContent = name;
    media.append(fallback);
  }
  const play = document.createElement("span");
  play.className = "videoPlayBadge";
  media.append(play);

  const text = document.createElement("div");
  text.className = "detailVisualText";
  appendText(text, "detailVisualTitle", name);
  const subtitleText = video.VIDEO_TYPE || "";
  if (subtitleText) {
    const subtitle = document.createElement("div");
    subtitle.className = "detailVisualSubtitle";
    subtitle.textContent = subtitleText;
    text.append(subtitle);
  }
  card.append(media, text);
  return card;
}

function appendVideoRail(parent, videos) {
  const clean = (Array.isArray(videos) ? videos : []).filter(isPlayableVideo);
  if (!clean.length) return false;

  const section = document.createElement("section");
  section.className = "detailVisualSection";
  const header = document.createElement("div");
  header.className = "detailRailHeader";
  const titleBlock = document.createElement("div");
  titleBlock.className = "detailRailTitleBlock";
  appendText(titleBlock, "detailSubheading", "Videos");
  header.append(titleBlock);

  const controls = document.createElement("div");
  controls.className = "detailRailControls";
  const previous = document.createElement("button");
  previous.className = "detailRailControl";
  previous.type = "button";
  previous.textContent = "<";
  previous.setAttribute("aria-label", "Scroll Videos left");
  const next = document.createElement("button");
  next.className = "detailRailControl";
  next.type = "button";
  next.textContent = ">";
  next.setAttribute("aria-label", "Scroll Videos right");
  controls.append(previous, next);
  header.append(controls);

  const rail = document.createElement("div");
  rail.className = "detailVisualRail";
  clean.forEach((video) => rail.append(buildVideoCard(video)));

  const scrollRail = (direction) => {
    const firstCard = rail.querySelector(".detailVisualCard");
    const cardWidth = firstCard ? firstCard.getBoundingClientRect().width : 220;
    rail.scrollBy({ left: direction * Math.max(cardWidth * 3, rail.clientWidth * 0.75), behavior: "smooth" });
  };
  const updateControls = () => {
    const hasOverflow = rail.scrollWidth > rail.clientWidth + 1;
    previous.hidden = !hasOverflow;
    next.hidden = !hasOverflow;
    previous.disabled = !hasOverflow || rail.scrollLeft <= 1;
    next.disabled = !hasOverflow || rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 1;
  };
  previous.addEventListener("click", () => scrollRail(-1));
  next.addEventListener("click", () => scrollRail(1));
  rail.addEventListener("scroll", updateControls, { passive: true });
  window.requestAnimationFrame(updateControls);
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(updateControls).observe(rail);
  } else {
    window.addEventListener("resize", updateControls);
  }

  section.append(header, rail);
  parent.append(section);
  return true;
}

// VOICE-AGENT-076 (from the -063 proposal): make the client.log self-sufficient for
// grounded-reco attribution. When a movie/serie detail page renders its Similar /
// Recommended rails, journal the entity IDs actually shown per collection, so a later
// reco turn can be cross-checked against the on-screen grounded set (no fuzzy title
// matching, no Nosferatu-style collisions). Observability only — not the grounding fix.
function logRecoCardsShown(record) {
  const activeId = record?.ID_MOVIE || record?.ID_SERIE || null;
  ["similar", "recommendations", "like"].forEach((source) => {
    const ids = (Array.isArray(record?.[source]) ? record[source] : [])
      .filter((item) => item && typeof item === "object" && visualTitle(item))
      .map((item) => item.ID_MOVIE || item.ID_SERIE)
      .filter((id) => id !== undefined && id !== null && id !== "");
    if (!ids.length) {
      return;
    }
    clientLog("reco_cards_shown", { movie_id: activeId, source, ids });
  });
}

// The generic rails, keyed by their API collection. appendMixedVisualSections renders them in
// this order for the pages that have no order of their own; the movie and series sheets
// (VOICE-AGENT-230) place some of them by name with appendMixedRail, then skip those.
const MIXED_VISUAL_RAILS = [
  ["movies", "Movies", "poster"],
  ["series", "Series", "poster"],
  ["persons", "People", "profile"],
  ["awards", "Awards", "poster"],
  ["nominations", "Nominations", "poster"],
  ["collections", "Collections", "poster"],
  ["topics", "Topics", "poster"],
  ["lists", "Lists", "poster"],
  ["movements", "Movements", "poster"],
  ["siblings", "Related technicals", "poster"],
  ["groups", "Groups", "profile"],
  ["deaths", "Deaths", "profile"],
  ["companies", "Companies", "logo"],
  ["networks", "Networks", "logo"],
];

function appendMixedRail(parent, record, key) {
  const rail = MIXED_VISUAL_RAILS.find(([name]) => name === key);
  if (!rail) {
    return false;
  }
  const [collectionName, title, kind] = rail;
  return appendVisualRail(parent, title, record[collectionName], { kind, collectionName });
}

function appendMixedVisualSections(parent, record, { skip = [] } = {}) {
  const skipped = new Set(skip);
  MIXED_VISUAL_RAILS.forEach(([key]) => {
    if (!skipped.has(key)) {
      appendMixedRail(parent, record, key);
    }
  });
  appendWikipediaMentionRails(parent, record);
}

// The persons, movies and series linked with this entity through Wikipedia articles, from the
// six mention lists every Wikipedia-carrying detail endpoint returns since 2026-10-16
// (mentions_* and mentioned_in_*, read from T_WC_WIKIPEDIA_PAGE_LANG_LINK). Two rails, each
// mixing the three kinds: what this page's article names, in the order the article names them
// (MENTION_ORDER), then the pages whose own article names this one, most popular first. The
// API pages each list (50 rows by default); the rails show that first page only, so they carry
// no collectionName. Both stay absent while the crawler's backfill has not reached the article.
// The lists never reach the model: compactDetailForModel drops them.
const WIKIPEDIA_MENTION_KEYS = [
  "mentions_persons", "mentions_movies", "mentions_series",
  "mentioned_in_persons", "mentioned_in_movies", "mentioned_in_series",
];

function wikipediaMentionItems(record, prefix) {
  return ["persons", "movies", "series"].flatMap((suffix) => {
    const items = record?.[`${prefix}_${suffix}`];
    return Array.isArray(items) ? items : [];
  });
}

function appendWikipediaMentionRails(parent, record) {
  const forward = wikipediaMentionItems(record, "mentions")
    .slice()
    .sort((a, b) => (Number(a.MENTION_ORDER) || 0) - (Number(b.MENTION_ORDER) || 0));
  const backward = wikipediaMentionItems(record, "mentioned_in")
    .slice()
    .sort((a, b) => (Number(b.POPULARITY) || 0) - (Number(a.POPULARITY) || 0));
  appendVisualRail(parent, uiText("In the Wikipedia article", "Cités dans l'article Wikipédia"), forward, { kind: "poster" });
  appendVisualRail(parent, uiText("Mentioned in their Wikipedia articles", "Cité dans leurs articles Wikipédia"), backward, { kind: "poster" });
}

// VOICE-AGENT-230. One order for the movie and series sheets, from the work itself outwards,
// the exits last: watch it, who made it, its recognition, where it comes from, what it belongs
// to, its family, then elsewhere. `seasons` is the series' own rail, after the videos.
const TITLE_SHEET_PLACED_RAILS = ["companies", "networks", "awards", "nominations", "movements", "topics", "collections", "lists"];

function appendTitleSheetRails(body, record, { castCredits, crewCredits, seasons = null }) {
  appendVideoRail(body, record.videos); // VOICE-AGENT-070
  if (seasons) {
    appendVisualRail(body, "Seasons", seasons, { kind: "poster", collectionName: "seasons" });
  }
  if (!appendVisualRail(body, "Cast", castCredits, { kind: "profile", collectionName: "cast" })) {
    appendList(body, "Cast", namesFrom(castCredits, "PERSON_NAME", Infinity));
  }
  appendVisualRail(body, "Crew", crewCredits, { kind: "profile", collectionName: "crew" });
  appendMixedRail(body, record, "companies");
  appendMixedRail(body, record, "networks");
  appendMixedRail(body, record, "awards");
  appendMixedRail(body, record, "nominations");
  appendBasedOnRail(body, record); // VOICE-AGENT-218
  // The reverse of "Based on": when this film / series is itself a source work, the works adapted
  // from it (API adapted_movies / adapted_series on /movies/{id} & /series/{id}). The same
  // two rails the source-work sheet carries, now on the title sheet the "Based on" link opens.
  appendVisualRail(body, uiText("Movies adapted from this work", "Films adaptés de cette œuvre"), record.adapted_movies, {
    kind: "poster",
    collectionName: "adapted_movies",
  });
  appendVisualRail(body, uiText("TV shows adapted from this work", "Séries TV adaptées de cette œuvre"), record.adapted_series, {
    kind: "poster",
    collectionName: "adapted_series",
  });
  appendSongList(body, record.songs, "work");
  appendTitleLocationRails(body, record); // VOICE-AGENT-227
  appendMixedRail(body, record, "movements");
  appendMixedRail(body, record, "topics");
  appendVisualRail(body, "Technicals", record.technicals, { kind: "poster", collectionName: "technicals" });
  // FASTAPI-152: cross-type T2S collection rail, movies and series mixed in release order.
  appendVisualRail(body, record.collection_name || "Collection", record.collection_movies, { kind: "poster", collectionName: "collection_movies" });
  appendMixedRail(body, record, "collections");
  appendMixedRail(body, record, "lists");
  appendVisualRail(body, "Similar", record.similar, { kind: "poster", collectionName: "similar" });
  appendVisualRail(body, "Recommended", record.recommendations, { kind: "poster", collectionName: "recommendations" });
  // The movies sharing the most topics with this one (computed daily from the topics of both
  // films, sequels of the same saga left out). Movies only: a series record has no `like`.
  appendVisualRail(body, uiText("Same topics", "Mêmes thèmes"), record.like, { kind: "poster", collectionName: "like" });
  logRecoCardsShown(record);
  appendMixedVisualSections(body, record, { skip: TITLE_SHEET_PLACED_RAILS });
}

// A place is the same place whether a film was shot there or set there, so the distinction is
// not on the location but on the association row (LOCATION_ROLE). Rendering one mixed rail
// would drop the only thing that separates "filmed in Paris" from "set in Paris", which is the
// question people actually ask. One rail per role, same wording as the tmdb-front page.
function appendLocationRoleRails(parent, record) {
  // VOICE-AGENT-232: the episodes rails (FASTAPI-TEXT2SQL-334, T_WC_T2S_EPISODE_LOCATION) come
  // after the series ones. 440 places are cited by episodes only, so without them their sheet
  // had no rail at all. Bilingual from the start; VOICE-AGENT-231 does the four titles above.
  const rails = [
    ["movies", "filming", uiText("Movies filmed here", "Films tournés ici")],
    ["movies", "narrative", uiText("Movies set here", "Films qui s'y déroulent")],
    ["series", "filming", uiText("TV shows filmed here", "Séries TV tournées ici")],
    ["series", "narrative", uiText("TV shows set here", "Séries TV qui s'y déroulent")],
    ["episodes", "filming", uiText("Episodes filmed here", "Épisodes tournés ici")],
    ["episodes", "narrative", uiText("Episodes set here", "Épisodes qui s'y déroulent")],
  ];
  rails.forEach(([collectionName, role, title]) => {
    const rows = collectionName === "episodes" ? locationEpisodeRailItems(record.episodes) : record[collectionName];
    const items = locationRoleItems(rows, role);
    appendVisualRail(parent, title, items, {
      kind: "poster",
      collectionName,
      role,
      allowEmpty: detailCollectionHasUnloadedPages(collectionName),
    });
  });
}

function locationRoleItems(items, role) {
  return (Array.isArray(items) ? items : []).filter((item) => detailItemRole(item) === role);
}

// VOICE-AGENT-232. An episode card on a location sheet comes from many series, so unlike the
// season rail it must name its series: "The West Wing / S01E10 / 1999" under the episode
// title. The image is the series poster (POSTER_PATH, 2:3) the API puts on each row, which
// visualImage picks before the landscape STILL_PATH. ID_EPISODE, ID_SERIE, SEASON_NUMBER and
// EPISODE_NUMBER are on the row, so detailRequestFromRecord opens the episode.
function locationEpisodeRailItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const code = item.SEASON_NUMBER !== null && item.SEASON_NUMBER !== undefined &&
        item.EPISODE_NUMBER !== null && item.EPISODE_NUMBER !== undefined
        ? `S${String(item.SEASON_NUMBER).padStart(2, "0")}E${String(item.EPISODE_NUMBER).padStart(2, "0")}`
        : "";
      return {
        ...item,
        EPISODE_TITLE: firstValue(item.EPISODE_TITLE, code, "Episode"),
        EPISODE_SUBTITLE: uniqueNonEmpty([item.SERIE_TITLE, code, item.AIR_YEAR]).join(" / "),
      };
    });
}

// VOICE-AGENT-218. "Based on" on a movie or series sheet: one card per source work, shown only
// when the API returned some. Each card opens the source work (detailRequestFromRecord checks
// ID_SOURCE_WORK before the ID_MOVIE a film source also carries). No image means the neutral
// title placeholder every image-less card gets; type or form and year go under the name.
function appendBasedOnRail(parent, record) {
  const items = Array.isArray(record?.based_on) ? record.based_on : [];
  if (!items.length) {
    return false;
  }
  return appendVisualRail(parent, uiText("Based on", "D'après"), items, {
    kind: "poster",
    collectionName: "based_on",
  });
}

// VOICE-AGENT-227. The reverse of appendLocationRoleRails: on a movie or series sheet, the places
// from its `locations` collection (FASTAPI-TEXT2SQL-329), one rail per LOCATION_ROLE, "Set in"
// before "Filmed in" as the API orders them. Each card opens the location (ID_LOCATION in
// detailRequestFromRecord). Both rails share the one collection, so a page loaded later is split
// between them by appendDetailRailItems on data-detail-role, and `allowEmpty` keeps a rail
// whose half of page 1 came back empty while later pages may still fill it.
function appendTitleLocationRails(parent, record) {
  const rails = [
    ["narrative", uiText("Set in", "Lieux de l'histoire")],
    ["filming", uiText("Filmed in", "Lieux de tournage")],
  ];
  rails.forEach(([role, title]) => {
    appendVisualRail(parent, title, locationRoleItems(record?.locations, role), {
      kind: "poster",
      collectionName: "locations",
      role,
      allowEmpty: detailCollectionHasUnloadedPages("locations"),
    });
  });
}

// VOICE-AGENT-218. The source-work sheet: what kind of work, when, how often adapted, then the
// film or series it IS when it is one (source_entity), then its adaptations in two rails paged
// like the person credits (collection=movies / collection=series).
function appendSourceWorkSheet(body, metrics, record) {
  appendMetric(metrics, "Type", sourceWorkKindLabel(record));
  appendMetric(metrics, uiText("Year", "Année"), sourceWorkYear(record));
  appendMetric(metrics, uiText("Movies", "Films"), record.MOVIE_COUNT);
  appendMetric(metrics, uiText("Series", "Séries"), record.SERIE_COUNT);
  appendMetric(metrics, "IMDb", formatRating(record.IMDB_RATING || record.IMDB_RATING_WEIGHTED));
  appendMetric(metrics, uiText("Popularity", "Popularité"), formatRating(record.POPULARITY));
  if (metrics.children.length) {
    body.append(metrics);
  }
  const source = record.source_entity && typeof record.source_entity === "object" ? record.source_entity : null;
  if (source) {
    const isSerie = String(source.ENTITY_TYPE || "").toLowerCase() === "serie" || (!source.ID_MOVIE && source.ID_SERIE);
    appendVisualRail(
      body,
      isSerie ? uiText("The original series", "La série d'origine") : uiText("The original film", "Le film d'origine"),
      [source],
      { kind: "poster" }
    );
  }
  appendVisualRail(body, uiText("Movies adapted from it", "Films adaptés de cette œuvre"), record.movies, {
    kind: "poster",
    collectionName: "movies",
  });
  appendVisualRail(body, uiText("TV shows adapted from it", "Séries adaptées de cette œuvre"), record.series, {
    kind: "poster",
    collectionName: "series",
  });
  appendWikipediaMentionRails(body, record);
}

// VOICE-AGENT-225, API FASTAPI-TEXT2SQL-325. A group's page: its members first, then the films
// and series the group made, paged like the person credits (collection=movies / =series). Each
// work card carries a "N of M" badge (MEMBER_COUNT of the group's members) and a mark when the
// group itself is credited (IS_GROUP_CREDITED). The two rails are simply absent while the API
// returns empty lists (tables not built yet). The rest of the mixed rails follow unchanged.
// Songs (API songs / song_movies / song_series, from tmdb-movie-preprocess process 77). A film or
// series sheet lists the songs the work uses, with who performs them in it and how the page says
// they are used; a person or group sheet lists the songs Wikidata says they perform, then the
// movies and series that use them as poster rails. A song has no picture, so the songs
// themselves are chips, not a rail.
const SONG_USAGE_LABELS = {
  theme: ["Theme song", "Générique"],
  original: ["Written for it", "Écrite pour l'œuvre"],
  end_credits: ["End credits", "Générique de fin"],
  performed_on_screen: ["Performed on screen", "Chantée à l'écran"],
  featured: ["Featured", "Entendue"],
  soundtrack_album: ["Soundtrack album", "Album de la BO"],
};

function songChipText(song, mode) {
  const bits = [String(song?.SONG_TITLE || "").trim()];
  if (!bits[0]) {
    return "";
  }
  if (mode === "work") {
    if (song.PERFORMER) { bits.push(String(song.PERFORMER).trim()); }
    const usage = SONG_USAGE_LABELS[song.USAGE_CODE];
    if (usage) { bits.push(uiText(usage[0], usage[1])); }
  } else {
    if (song.SONG_YEAR) { bits.push(String(song.SONG_YEAR)); }
    const movies = Number(song.MOVIE_COUNT) || 0;
    const series = Number(song.SERIE_COUNT) || 0;
    if (movies) { bits.push(uiText(`${movies} ${movies > 1 ? "movies" : "movie"}`, `${movies} film${movies > 1 ? "s" : ""}`)); }
    if (series) { bits.push(uiText(`${series} series`, `${series} série${series > 1 ? "s" : ""}`)); }
  }
  return bits.join(" · ");
}

function appendSongList(parent, songs, mode) {
  if (!Array.isArray(songs) || !songs.length) {
    return;
  }
  appendList(parent, uiText("Songs", "Chansons"), songs.map((song) => songChipText(song, mode)));
}

function appendPerformerSongRails(body, record) {
  appendSongList(body, record.songs, "performer");
  appendVisualRail(body, uiText("Movies using these songs", "Films utilisant ces chansons"), record.song_movies, {
    kind: "poster",
    collectionName: "song_movies",
  });
  appendVisualRail(body, uiText("TV shows using these songs", "Séries utilisant ces chansons"), record.song_series, {
    kind: "poster",
    collectionName: "song_series",
  });
}

function appendGroupSheet(body, record) {
  appendVisualRail(body, uiText("Members", "Membres"), record.persons, { kind: "profile", collectionName: "persons" });
  appendVisualRail(body, uiText("Movies", "Films"), record.movies, { kind: "poster", collectionName: "movies" });
  appendVisualRail(body, uiText("TV shows", "Séries"), record.series, { kind: "poster", collectionName: "series" });
  appendPerformerSongRails(body, record);
  appendMixedVisualSections(body, record, { skip: ["movies", "series", "persons"] });
}

// The group's member count for the "N of M" badge: PERSON_COUNT when the record carries it,
// else the total of the paged members collection. 0 means unknown ("N members" then).
function groupMemberTotal() {
  const detail = currentDetailState?.entity === "group" ? currentDetailState.detail : null;
  if (!detail) {
    return 0;
  }
  const count = Number(detail.PERSON_COUNT || 0);
  if (Number.isFinite(count) && count > 0) {
    return count;
  }
  const meta = detailCollectionPagination("persons");
  if (meta && meta.total > 0) {
    return meta.total;
  }
  return Array.isArray(detail.persons) ? detail.persons.length : 0;
}

function groupMemberBadgeText(item) {
  const count = Number(item?.MEMBER_COUNT);
  if (!Number.isFinite(count) || count <= 0) {
    return "";
  }
  const total = groupMemberTotal();
  if (total >= count) {
    return uiText(`${count} of ${total}`, `${count} sur ${total}`);
  }
  return count === 1 ? uiText("1 member", "1 membre") : uiText(`${count} members`, `${count} membres`);
}

function appendGroupWorkBadges(media, item) {
  const badgeText = groupMemberBadgeText(item);
  const credited = item?.IS_GROUP_CREDITED === 1 || item?.IS_GROUP_CREDITED === true || item?.IS_GROUP_CREDITED === "1";
  if (!badgeText && !credited) {
    return;
  }
  media.classList.add("hasGroupBadge");
  if (badgeText) {
    const badge = document.createElement("span");
    badge.className = "groupMemberBadge";
    badge.textContent = badgeText;
    if (item.MEMBER_NAMES) {
      badge.title = String(item.MEMBER_NAMES);
    }
    media.append(badge);
  }
  if (credited) {
    const mark = document.createElement("span");
    mark.className = "groupCreditedMark";
    mark.textContent = "★";
    const label = uiText("Credited as the group", "Crédité au nom du groupe");
    mark.title = label;
    mark.setAttribute("aria-label", label);
    media.append(mark);
  }
}

function hasWikipediaContent(record) {
  return Array.isArray(record?.wikipedia_content) && record.wikipedia_content.length > 0;
}

function detailCollectionHasUnloadedPages(collectionName) {
  const meta = detailCollectionPagination(collectionName);
  return Boolean(meta && meta.total > meta.loaded);
}

function titleForRecord(record) {
  // VOICE-AGENT-199: an episode or season record names its title EPISODE_TITLE /
  // SEASON_TITLE; TITLE stays for the other records and as the deprecated duplicate.
  return firstValue(
    record.EPISODE_TITLE,
    record.SEASON_TITLE,
    record.TITLE,
    record.MOVIE_TITLE,
    record.SERIE_TITLE,
    record.PERSON_NAME,
    record.COMPANY_NAME,
    record.NETWORK_NAME,
    record.COLLECTION_NAME,
    record.TOPIC_NAME,
    record.LIST_NAME,
    record.MOVEMENT_NAME,
    record.GENRE_NAME,
    record.DESCRIPTION,
    record.DESCRIPTION_FR,
    record.GROUP_NAME,
    record.DEATH_NAME,
    record.AWARD_NAME,
    record.NOMINATION_NAME,
    record.OCCUPATION_NAME,
    record.SOURCE_WORK_NAME,
    // VOICE-AGENT-267: API 1.1.19 renamed the location label from ITEM_LABEL to LOCATION_NAME.
    record.LOCATION_NAME,
    record.ITEM_LABEL,
    record.CONTENT_TITLE,
    "Result"
  );
}

// VOICE-AGENT-195. "Brief me": one button on a record page asks what matters about that record.
// The words are written once by the server (`POST /brief`, which owns the instructions) and then
// delivered by whichever transport is live: read aloud by the Realtime model during a voice
// session, so they come with its subtitles, or shown in the subtitle overlay otherwise. The
// briefing never repaints the page, and it stays on the sheet as "The essentials", cached per
// record, language and persona, so Back/Forward and a second press cost nothing.
const BRIEF_VOICE_TURN_PREFIX =
  "[The user pressed Brief me on the page on screen. Read this briefing aloud as written, adding nothing:]";
const briefCache = new Map();
let briefInFlightKey = "";

function briefRequestForRecord(record) {
  // The page's own detail request, and only when the sheet being painted is the one the
  // detail state describes (both render paths set the state with this very object first).
  if (!currentDetailState || currentDetailState.detail !== record || !currentDetailState.toolName) {
    return null;
  }
  const { toolName: _toolName, ...args } = currentDetailState.args || {};
  return {
    toolName: currentDetailState.toolName,
    args,
    ui_language: normalizeUiLanguage(currentDetailState.ui_language || activeUiLanguage),
  };
}

function briefCacheKey(request) {
  const args = Object.keys(request.args).sort().map((key) => [key, request.args[key]]);
  return JSON.stringify([request.toolName, args, request.ui_language, soulPreference() || ""]);
}

function appendBriefControls(body, record) {
  const request = briefRequestForRecord(record);
  if (!request) {
    return;
  }
  const key = briefCacheKey(request);
  const row = document.createElement("div");
  row.className = "detailBriefRow";
  row.dataset.briefKey = key;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "detailBriefButton";
  button.title = "What's the big deal?";
  button.setAttribute("aria-label", "Brief me: what matters about this record");
  const icon = document.createElement("span");
  icon.className = "detailBriefIcon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = "🧠";
  const label = document.createElement("span");
  label.className = "detailBriefText";
  label.textContent = briefInFlightKey === key ? "Thinking…" : "Brief me";
  button.append(icon, label);
  button.disabled = briefInFlightKey === key;
  button.addEventListener("click", () => {
    runBrief(request, key, titleForRecord(record));
  });
  row.append(button);
  body.append(row);
  const cached = briefCache.get(key);
  if (cached) {
    showBriefEssentials(row, cached);
  }
}

function liveBriefRow(key) {
  // The row of the page on screen, if that page is the record this key names. A briefing that
  // lands after the user moved on is cached for the way back, never shown on another sheet.
  return Array.from(resultsContent.querySelectorAll(".detailBriefRow"))
    .find((row) => row.dataset.briefKey === key) || null;
}

function showBriefEssentials(row, text) {
  // The button lives in the title row, so "The essentials" goes after the tagline (or after
  // the title row when there is none), where the button's own row used to be.
  let anchor = row.closest(".singleDetailHead") || row;
  if (anchor.nextElementSibling?.classList.contains("singleDetailTagline")) {
    anchor = anchor.nextElementSibling;
  }
  let block = anchor.nextElementSibling;
  if (!block || !block.classList.contains("detailBrief")) {
    block = document.createElement("section");
    block.className = "detailBrief";
    anchor.after(block);
  }
  block.replaceChildren();
  appendText(block, "detailBriefLabel", "The essentials");
  appendText(block, "detailBriefBody", text);
}

function setBriefButtonBusy(row, busy) {
  const button = row.querySelector(".detailBriefButton");
  if (!button) {
    return;
  }
  button.disabled = busy;
  const label = button.querySelector(".detailBriefText");
  if (label) {
    label.textContent = busy ? "Thinking…" : "Brief me";
  }
}

function deliverBrief(text, { cached }) {
  const voice = canSendTypedRealtimeTurn() && dc && dc.readyState === "open";
  clientLog("brief_delivered", { mode: voice ? "voice" : "text", cached, length: text.length });
  if (voice) {
    // The Realtime model reads the words; its transcript reaches the retained context and the
    // spoken subtitles through the ordinary assistant-audio path.
    sendTypedRealtimeTurn(`${BRIEF_VOICE_TURN_PREFIX}\n${text}`);
    return;
  }
  addRetainedContext({ type: "assistant", text });
  showPersonaBadge();
  showSubtitleText(text);
}

async function runBrief(request, key, title) {
  const cached = briefCache.get(key);
  if (cached) {
    deliverBrief(cached, { cached: true });
    return;
  }
  if (briefInFlightKey === key) {
    return;
  }
  briefInFlightKey = key;
  const startRow = liveBriefRow(key);
  if (startRow) {
    setBriefButtonBusy(startRow, true);
  }
  clientLog("brief_requested", { tool_name: request.toolName, title, ui_language: request.ui_language });
  try {
    const soul = soulPreference();
    const response = await fetch(appUrl("brief"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tool_name: request.toolName,
        args: request.args,
        ui_language: request.ui_language,
        ...(soul ? { soul } : {}),
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof body.detail === "string" ? body.detail : `HTTP ${response.status}`);
    }
    const text = sanitizeAssistantFeedbackText(body.text || "");
    if (!text) {
      throw new Error("empty briefing");
    }
    briefCache.set(key, text);
    const row = liveBriefRow(key);
    if (row) {
      showBriefEssentials(row, text);
      deliverBrief(text, { cached: false });
    }
  } catch (error) {
    clientLog("brief_error", { tool_name: request.toolName, error: error.message }, "error");
    if (liveBriefRow(key)) {
      showSubtitleText(pageFr("The briefing could not be prepared. Try again in a moment."));
    }
  } finally {
    briefInFlightKey = "";
    const row = liveBriefRow(key);
    if (row) {
      setBriefButtonBusy(row, false);
    }
  }
}

// The page title of a film or a series carries its years: "Title (1999)" for a film,
// "Title (2008-2013)" for a series, "Title (2020-)" while the end year is unknown.
// Seasons, episodes and source works keep the bare title.
function detailTitleWithYears(record, sourceWork) {
  const title = titleForRecord(record);
  if (sourceWork || record.ID_EPISODE || record.ID_SEASON || record.ID_PERSON) {
    return title;
  }
  const type = String(record.CONTENT_TYPE || record.ENTITY_TYPE || "").toLowerCase();
  let years = "";
  if (record.ID_MOVIE || type === "movie") {
    years = yearFromDate(record.DAT_RELEASE || record.DAT_FIRST_AIR);
  } else if (record.ID_SERIE || type === "serie") {
    years = serieAirYears({ ...record, ENTITY_TYPE: "serie" });
  }
  return title && years ? `${title} (${years})` : title;
}

function renderSingleDetail(container, record, { loading = false, error = "" } = {}) {
  container.replaceChildren();
  const sourceWork = isSourceWorkRecord(record); // VOICE-AGENT-218
  const detail = document.createElement("section");
  detail.className = "singleDetail";

  const backdrop = imageUrl(record.BACKDROP_PATH, "w1280");
  if (backdrop) {
    detail.style.setProperty("--detail-backdrop", `url("${backdrop.replace(/"/g, "%22")}")`);
    detail.classList.add("hasBackdrop");
  }

  const media = document.createElement("div");
  media.className = "singleDetailPoster";
  if (record.ID_PERSON) {
    media.append(buildPersonPortraitViewer(record));
  } else if (record.ID_EPISODE) {
    const still = record.STILL_PATH || record.WIKIPEDIA_IMAGE_PATH;
    if (still) {
      media.append(buildSingleImageViewer(record, still, "still"));
    } else {
      const fallback = document.createElement("div");
      fallback.className = "posterFallback";
      fallback.textContent = titleForRecord(record);
      media.append(fallback);
    }
  } else if (!sourceWork && (record.ID_MOVIE || record.ID_SERIE || record.ID_SEASON)) {
    media.append(buildPosterSwipeViewer(record));
    const backdropViewer = buildBackdropSwipeViewer(record);
    if (backdropViewer) {
      media.append(backdropViewer);
    }
  } else {
    // An occupation has one picture, the lead image of its Wikipedia article, under this name.
    const poster = record.POSTER_PATH || record.PROFILE_PATH || record.LOGO_PATH || record.WIKIPEDIA_IMAGE_PATH
      || (record.ID_OCCUPATION ? record.WIKIPEDIA_MAIN_IMAGE_URL : "");
    const synthetic = (record.ID_COMPANY || record.ID_NETWORK)
      ? { itemClass: record.ID_NETWORK ? "network" : "company", id: record.ID_NETWORK || record.ID_COMPANY }
      : null;
    if (poster) {
      const viewer = buildSingleImageViewer(record, poster, "poster");
      applySyntheticLogo(viewer, viewer.querySelector("img"), titleForRecord(record), synthetic);
      media.append(viewer);
    } else if (record.ID_OCCUPATION) {
      // Many occupations have no picture, and a box repeating the name looked unfinished: the text
      // takes the full width. The column stays reserved while loading, because the chip that opened
      // the page carries no picture and the full record may bring one.
      if (loading) {
        media.style.visibility = "hidden";
      } else {
        media.hidden = true;
        detail.classList.add("noPoster");
      }
    } else {
      const fallback = document.createElement("div");
      fallback.className = "posterFallback";
      fallback.textContent = titleForRecord(record);
      media.append(fallback);
      applySyntheticLogo(media, null, titleForRecord(record), synthetic);
    }
  }

  const body = document.createElement("div");
  body.className = "singleDetailBody";
  appendText(body, "singleDetailEyebrow", loading ? "Loading details..." : "");
  // The title and the "Brief me" button share one row: the button sits after the title and
  // wraps under it only when the line is full, so it no longer costs a row of its own.
  const head = document.createElement("div");
  head.className = "singleDetailHead";
  appendText(head, "singleDetailTitle", detailTitleWithYears(record, sourceWork));
  body.append(head);
  if (!record.ID_PERSON) {
    appendText(body, "singleDetailTagline", firstValue(record.TAGLINE, record.OVERVIEW, record.DESCRIPTION));
  }
  // VOICE-AGENT-218: a source work has nothing to brief from until the Wikipedia crawl covers
  // source works (wikipedia_content stays [] until then), so the button waits for it.
  if (!loading && !error && (!sourceWork || hasWikipediaContent(record))) {
    appendBriefControls(head, record);
  }

  const metrics = document.createElement("div");
  metrics.className = "detailMetrics";

  if (sourceWork) {
    appendSourceWorkSheet(body, metrics, record);
  } else if (record.ID_EPISODE || String(record.CONTENT_TYPE || "").toLowerCase() === "episode") {
    const crewCredits = dedupePersonCrewCredits(record.crew);
    const castCredits = dedupePersonCastCredits(record.cast);
    const episodeNumber = record.EPISODE_NUMBER !== null && record.EPISODE_NUMBER !== undefined
      ? `Episode ${record.EPISODE_NUMBER}`
      : "";
    appendMetric(metrics, "Episode", episodeNumber);
    appendMetric(metrics, "Aired", firstValue(formatDate(record.DAT_AIR), record.AIR_YEAR));
    appendMetric(metrics, "Duration", formatRuntime(record.RUNTIME));
    // VOICE-AGENT-139: IMDb only, like every other sheet in the app. Movies, series,
    // people, collections all display IMDb and nothing else, so surfacing a TMDb score
    // here made the episode the one odd sheet out. It also actively misled: three voters
    // gave the latest episode a TMDb 1.0, which next to an absent IMDb rating reads as a
    // massacred episode rather than an unrated one. The tile disappears entirely when
    // there is no rating, which is the honest rendering of an episode nobody has judged
    // yet. (Replaces the labelled TMDb / TMDb votes pair, and the VOICE-AGENT-091 votes
    // tile it came from: the vote count now rides inside the IMDb value, "7.8 (15k)".)
    appendMetric(metrics, "IMDb", formatImdbRating(record));
    appendMetric(metrics, "Type", prettyEpisodeType(record.EPISODE_TYPE));  // premiere/finale/mid-season only
    if (metrics.children.length) {
      body.append(metrics);
    }
    appendVisualRail(body, "Series", record.series ? [record.series] : [], { kind: "poster" });
    appendVisualRail(body, "Season", record.season ? [{ ...record.season, ID_SERIE: record.ID_SERIE }] : [], { kind: "poster" });
    // VOICE-AGENT-141: the sibling episodes of this season, mirroring the seasons rail a
    // season sheet got in -140. Placed right after Season so the page keeps reading as a
    // descent: the show, its season, that season's episodes, then this episode's own
    // content (cast, crew, stills). The .isCurrentEntry marker comes for free from
    // buildDetailVisualCard, which honours IS_CURRENT for any rail.
    appendVisualRail(
      body,
      "Episodes",
      episodeRailItems(record.episodes, record.ID_SERIE, record.SEASON_NUMBER),
      { kind: "poster", collectionName: "episodes" }
    );
    if (!appendVisualRail(body, "Cast", castCredits, { kind: "profile", collectionName: "cast" })) {
      appendList(body, "Cast", namesFrom(castCredits, "PERSON_NAME", Infinity));
    }
    appendVisualRail(body, "Crew", crewCredits, { kind: "profile", collectionName: "crew" });
    // VOICE-AGENT-232: the episode's own places (FASTAPI-TEXT2SQL-334), same rails as a series
    // sheet. Usually absent: most episodes have no place of their own.
    appendTitleLocationRails(body, record);
    appendVisualRail(
      body,
      "Stills",
      (Array.isArray(record.stills) ? record.stills : []).map((item, index) => ({
        ...item,
        TITLE: `${titleForRecord(record)} still ${index + 1}`,
      })),
      { kind: "poster" }
    );
    appendWikipediaMentionRails(body, record);
  } else if (record.ID_SEASON || String(record.CONTENT_TYPE || "").toLowerCase() === "season") {
    const crewCredits = dedupePersonCrewCredits(record.crew);
    const castCredits = dedupePersonCastCredits(record.cast);
    appendMetric(metrics, "Aired", firstValue(formatDate(record.DAT_AIR), record.AIR_YEAR));
    appendMetric(metrics, "Episodes", record.EPISODE_COUNT);
    // VOICE-AGENT-139: the TMDb season score is gone for the same reason as the episode
    // one, IMDb is the only rating this app shows. A season carries no IMDb rating of its
    // own (IMDb rates titles and episodes, never seasons), so this tile stays empty until
    // the rolled-up average of the season's episodes lands on the read-model. Showing
    // nothing is the correct intermediate state: better an absent figure than the only
    // TMDb score left in the whole interface.
    appendMetric(metrics, "IMDb", formatImdbRating(record));
    if (metrics.children.length) {
      body.append(metrics);
    }
    appendVisualRail(body, "Series", record.series ? [record.series] : [], { kind: "poster" });
    // VOICE-AGENT-140: the sibling seasons, the pendant of the collection rail on a film.
    // Placed between Series and Episodes so the page reads as a descent: the show, its
    // seasons, this season's episodes. Reuses the "seasons" collection name, so it inherits
    // the same card shaping and infinite paging as the rail on the series sheet, and the
    // card you are currently on carries the .isCurrentEntry marker.
    appendVisualRail(
      body,
      "Seasons",
      seasonRailItems(record.seasons, record.ID_SERIE),
      { kind: "poster", collectionName: "seasons" }
    );
    appendVisualRail(
      body,
      "Episodes",
      episodeRailItems(record.episodes, record.ID_SERIE, record.SEASON_NUMBER),
      { kind: "poster", collectionName: "episodes" }
    );
    if (!appendVisualRail(body, "Cast", castCredits, { kind: "profile", collectionName: "cast" })) {
      appendList(body, "Cast", namesFrom(castCredits, "PERSON_NAME", Infinity));
    }
    appendVisualRail(body, "Crew", crewCredits, { kind: "profile", collectionName: "crew" });
    appendWikipediaMentionRails(body, record);
  } else if (record.ID_MOVIE || String(record.CONTENT_TYPE || "").toLowerCase() === "movie") {
    const crewCredits = dedupePersonCrewCredits(record.crew);
    const castCredits = dedupePersonCastCredits(record.cast);
    appendMetric(metrics, "Released", firstValue(formatDate(record.DAT_RELEASE), record.RELEASE_YEAR));
    appendMetric(metrics, "Duration", formatRuntime(record.RUNTIME));
    appendMetric(metrics, "IMDb", formatRating(record.IMDB_RATING || record.IMDB_RATING_WEIGHTED));
    appendMetric(metrics, "Popularity", formatRating(record.POPULARITY));
    appendMetric(metrics, "Budget", formatMoney(record.BUDGET));
    appendMetric(metrics, "Revenue", formatMoney(record.REVENUE));
    appendMetric(metrics, "Original language", formatLanguageCode(record.ORIGINAL_LANGUAGE));
    // VOICE-AGENT-089: Director tile removed (it's already in the Crew rail below).
    // Original title only when it differs from the shown title (else it's a duplicate).
    const shownTitleKey = String(titleForRecord(record) || record.MOVIE_TITLE || "").trim().toLowerCase();
    const originalTitle = String(record.ORIGINAL_TITLE || "").trim();
    if (originalTitle && originalTitle.toLowerCase() !== shownTitleKey) {
      appendMetric(metrics, "Original title", originalTitle);
    }
    // VOICE-AGENT-153: the Criterion spine number, when the film has one. It is the
    // collection's own editorial numbering, printed on the case, and the app already sorts
    // Criterion results by it. Showing it on the sheet turns "this is the order they sit on
    // the shelf" from a claim into something the viewer can read for himself.
    // The guard is not decorative: the column is 0, never NULL, for a film outside the
    // collection (Fight Club: ID_CRITERION = 0, ID_CRITERION_SPINE = 0), and appendMetric
    // only skips empty strings, so it would happily render a tile reading "Spine #0".
    const criterionSpine = Number(record.ID_CRITERION_SPINE) || 0;
    if (criterionSpine > 0) {
      appendMetric(metrics, "Criterion", `Spine #${criterionSpine}`);
    }
    if (metrics.children.length) {
      body.append(metrics);
    }
    // Image-less label lists -> chip strips (no poster rail: image-less cards are hidden).
    appendChipStrip(body, "Genres", (record.genres || []).map((genre) => genre && genre.GENRE_NAME));
    appendChipStrip(body, "Spoken languages", (record.spoken_languages || []).map(formatLanguageCode));
    appendChipStrip(body, "Production countries", (record.production_countries || []).map((code) => ({ text: countryFlag(code), title: countryName(code) })));
    appendTitleSheetRails(body, record, { castCredits, crewCredits }); // VOICE-AGENT-230
  } else if (record.ID_SERIE || String(record.CONTENT_TYPE || "").toLowerCase() === "serie") {
    const crewCredits = dedupePersonCrewCredits(record.crew);
    const castCredits = dedupePersonCastCredits(record.cast);
    appendMetric(metrics, "First aired", firstValue(formatDate(record.DAT_FIRST_AIR), record.FIRST_AIR_YEAR));
    appendMetric(metrics, "Seasons", record.NUMBER_OF_SEASONS);
    appendMetric(metrics, "Episodes", record.NUMBER_OF_EPISODES);
    appendMetric(metrics, "IMDb", formatRating(record.IMDB_RATING || record.IMDB_RATING_WEIGHTED));
    appendMetric(metrics, "Popularity", formatRating(record.POPULARITY));
    appendMetric(metrics, "Original language", formatLanguageCode(record.ORIGINAL_LANGUAGE));
    // VOICE-AGENT-090: mirror the movie page — Director tile removed (it's in the Crew rail),
    // Original title only when it differs from the shown title.
    const shownSerieTitleKey = String(titleForRecord(record) || record.SERIE_TITLE || "").trim().toLowerCase();
    const originalSerieTitle = String(record.ORIGINAL_TITLE || "").trim();
    if (originalSerieTitle && originalSerieTitle.toLowerCase() !== shownSerieTitleKey) {
      appendMetric(metrics, "Original title", originalSerieTitle);
    }
    if (metrics.children.length) {
      body.append(metrics);
    }
    appendChipStrip(body, "Genres", (record.genres || []).map((genre) => genre && genre.GENRE_NAME));
    appendChipStrip(body, "Spoken languages", (record.spoken_languages || []).map(formatLanguageCode));
    appendChipStrip(body, "Production countries", (record.production_countries || []).map((code) => ({ text: countryFlag(code), title: countryName(code) })));
    appendTitleSheetRails(body, record, { // VOICE-AGENT-230
      castCredits,
      crewCredits,
      seasons: seasonRailItems(record.seasons, record.ID_SERIE),
    });
  } else if (record.ID_PERSON) {
    // VOICE-AGENT-092: full birth/death dates (fall back to the year), plus Gender and
    // Popularity, to match the tmdb-front person page.
    appendMetric(metrics, "Born", firstValue(formatDate(record.BIRTHDAY), record.BIRTH_YEAR));
    appendMetric(metrics, "Died", firstValue(formatDate(record.DEATHDAY), record.DEATH_YEAR));
    appendMetric(metrics, "Known for", record.KNOWN_FOR_DEPARTMENT);
    appendMetric(metrics, "Gender", formatGender(record.GENDER));
    appendMetric(metrics, "Popularity", formatRating(record.POPULARITY));
    appendMetric(metrics, "Country", countryFlag(record.COUNTRY_OF_BIRTH));
    if (metrics.children.length) {
      body.append(metrics);
    }
    appendChipStrip(body, "Also known as", splitList(record.ALSO_KNOWN_AS ?? record.ALIASES, 10));
    // Wikidata occupations (P106), as the API orders them: preferred rank first, then the most
    // common. The name is already in the interface language, English where Wikidata has no French label.
    appendChipStrip(body, uiText("Occupations", "Professions"), (record.occupations || []).map((occupation) => occupation && ({ text: occupation.OCCUPATION_NAME, record: occupation })));
    const knownForActing = String(record.KNOWN_FOR_DEPARTMENT || "").toLowerCase() === "acting";
    const movieCrewCredits = dedupeCrewCredits(record.movie_crew);
    const seriesCrewCredits = dedupeCrewCredits(record.series_crew);
    // VOICE-AGENT-168: one card per title, characters joined, on BOTH rails. Series is where it
    // shows worst (a recurring voice role repeats per character), but a film casting the same
    // actor twice had the same duplicate.
    const movieCastCredits = dedupeContentCastCredits(record.movie_cast);
    const seriesCastCredits = dedupeContentCastCredits(record.series_cast);
    const displayedMovies = knownForActing
      ? appendVisualRail(body, "Movies", movieCastCredits, { kind: "poster", collectionName: "movie_cast" })
      : appendVisualRail(body, "Directed or crewed", movieCrewCredits, { kind: "poster", collectionName: "movie_crew" });
    if (knownForActing) {
      appendVisualRail(body, "Directed or crewed", movieCrewCredits, { kind: "poster", collectionName: "movie_crew" });
    } else {
      appendVisualRail(body, "Movies", movieCastCredits, { kind: "poster", collectionName: "movie_cast" });
    }
    appendVisualRail(body, "Series", seriesCastCredits, { kind: "poster", collectionName: "series_cast" });
    appendVisualRail(body, "Series crew", seriesCrewCredits, { kind: "poster", collectionName: "series_crew" });
    appendPerformerSongRails(body, record);
    appendMixedVisualSections(body, record);
    if (!displayedMovies) {
      appendList(
        body,
        knownForActing ? "Known movies" : "Known crew credits",
        // Deduped too (VOICE-AGENT-168): this text fallback listed the same title twice for the
        // same reason the rail showed the same poster twice.
        namesFrom(knownForActing ? movieCastCredits : movieCrewCredits, "MOVIE_TITLE", Infinity)
      );
    }
  } else {
    // Shared branch for company / network / collection / topic / list / location / movement /
    // technical / genre / group / death / award / nomination / occupation. Every tile is skip-empty, so each
    // entity surfaces only the fields its own table carries (VOICE-AGENT-092).
    appendMetric(metrics, "Type", firstValue(record.COLLECTION_TYPE, record.TOPIC_TYPE, record.LIST_TYPE, record.MOVEMENT_TYPE, record.TECHNICAL_TYPE ? prettyLabel(record.TECHNICAL_TYPE) : "", record.GROUP_TYPE, record.DEATH_TYPE, record.AWARD_TYPE, record.NOMINATION_TYPE, record.LOCATION_TYPE ? prettyLabel(record.LOCATION_TYPE) : "", record.INSTANCE_OF));
    appendMetric(metrics, "Movies", firstValue(record.MOVIE_COUNT, record.MOVIE_WORK_COUNT));  // MOVIE_WORK_COUNT: group (VOICE-AGENT-225)
    appendMetric(metrics, "Series", firstValue(record.SERIE_COUNT, record.SERIE_WORK_COUNT));
    if (record.ID_LOCATION) {
      appendMetric(metrics, uiText("Episodes", "Épisodes"), record.EPISODE_COUNT); // VOICE-AGENT-232
    }
    appendMetric(metrics, record.ID_GROUP ? uiText("Members", "Membres") : uiText("Persons", "Personnes"), record.PERSON_COUNT);
    appendMetric(metrics, "IMDb", formatRating(record.IMDB_RATING || record.IMDB_RATING_WEIGHTED));
    appendMetric(metrics, "Popularity", formatRating(record.POPULARITY));           // company/collection/topic/list/movement/technical/group
    appendMetric(metrics, "Country", countryFlag(record.ORIGIN_COUNTRY));            // company/network
    appendMetric(metrics, "Headquarters", record.HEADQUARTERS);                      // company/network
    // Provenance, only for the entities whose source value is human-readable (keyword /
    // custom / collection…). group/death/award/nomination sources are raw Wikidata property
    // codes (P108, P166…), so they are intentionally not shown.
    const sourceValue = firstValue(record.COLLECTION_SOURCE, record.TOPIC_SOURCE, record.LIST_SOURCE);
    appendMetric(metrics, "Source", sourceValue ? prettyLabel(sourceValue) : "");
    if (metrics.children.length) {
      body.append(metrics);
    }
    // genre: which content types it applies to.
    const appliesTo = [];
    if (record.APPLIES_TO_MOVIE) { appliesTo.push("Movies"); }
    if (record.APPLIES_TO_SERIE) { appliesTo.push("Series"); }
    appendChipStrip(body, "Applies to", appliesTo);
    appendChipStrip(body, "Also known as", splitList(record.ALIASES ?? record.ALSO_KNOWN_AS, 10));
    if (record.ID_LOCATION) {
      // Locations own their movies/series rails (one per LOCATION_ROLE), so the shared builder
      // must not draw the mixed pair on top of them.
      appendLocationRoleRails(body, record);
      appendMixedVisualSections(body, record, { skip: ["movies", "series"] });
    } else if (record.ID_GROUP) {
      appendGroupSheet(body, record); // VOICE-AGENT-225
    } else {
      appendMixedVisualSections(body, record);
    }
    if (!record.movies?.length && !record.series?.length && !record.persons?.length) {
      appendList(body, "Movies", namesFrom(record.movies, "MOVIE_TITLE", Infinity));
      appendList(body, "Series", namesFrom(record.series, "SERIE_TITLE", Infinity));
      appendList(body, "People", namesFrom(record.persons, "PERSON_NAME", Infinity));
    }
  }

  if (metrics.children.length && !metrics.parentElement) {
    body.append(metrics);
  }
  if (error) {
    appendText(body, "errorText", error);
  }

  detail.append(media, body);
  container.append(detail);
}

async function renderSingleRecordResult(parent, record) {
  const container = document.createElement("div");
  container.className = "singleDetailWrap";
  parent.append(container);
  renderSingleDetail(container, record, { loading: Boolean(detailRequestFromRecord(record)) });

  const request = detailRequestFromRecord(record);
  if (!request) {
    return null;
  }

  try {
    const output = await callEntityDetail(request.toolName, request);
    const detail = { ...record, ...(output.detail || {}) };
    const stateOutput = { ...output, detail };
    setCurrentDetailState(stateOutput, { ...request, ui_language: output.ui_language || activeUiLanguage }, container, detail);
    retainDetailToolContext(request.toolName, currentDetailState.args, stateOutput);
    renderSingleDetail(container, detail);
    return {
      toolName: request.toolName, // VOICE-AGENT-210: lets the voice path hand this page to the model
      output: stateOutput,
      args: cloneHistoryValue(currentDetailState.args),
    };
  } catch (error) {
    renderSingleDetail(container, record, { error: detailFetchErrorText(request.toolName, error.message) });
    return null;
  }
}

// VOICE-AGENT-218: /sourceworks/{id} only exists once the API runs FASTAPI-TEXT2SQL-323. Until
// then a click on a "Based on" card gets an upstream 404: keep the card's own name, type and year
// on the sheet and say the page is not available yet, instead of a raw JSON error.
function detailFetchErrorText(toolName, message) {
  if (toolName === "get_source_work_detail" && /upstream_status"?\s*:\s*404/.test(String(message || ""))) {
    return uiText("This source work page is not available yet.", "La fiche de cette œuvre n'est pas encore disponible.");
  }
  return `Detail fetch failed: ${message}`;
}

// VOICE-AGENT-108: build the spoken/typed selection the model should act on, using the
// candidate's discriminator (from FASTAPI-TEXT2SQL-176) so it is unambiguous and grounded.
function disambiguationChoiceText(candidate, entity) {
  const display = String(candidate?.display || "").trim() || "that one";
  const d = candidate?.discriminator || {};
  const bits = [];
  if (entity === "person") {
    const known = Array.isArray(d.known_for) ? d.known_for.filter(Boolean) : [];
    if (known.length) bits.push(`known for ${known[0]}`);
    else if (d.role) bits.push(String(d.role).toLowerCase());
    if (d.birth_year) bits.push(`born ${d.birth_year}`);
    if (d.country_of_birth) bits.push(String(d.country_of_birth));
  } else {
    if (d.year) bits.push(String(d.year));
    const directors = Array.isArray(d.directors) ? d.directors.filter(Boolean) : [];
    if (directors.length) bits.push(`directed by ${directors[0]}`);
  }
  const suffix = bits.length ? ` (${bits.join(", ")})` : "";
  return `Focus on ${display}${suffix}.`;
}

// VOICE-AGENT-108: a click on a name_ambiguity candidate card IS the user's disambiguation
// choice. Beyond opening the page (the caller does that), tell the model so it resolves the
// cluster and keeps talking about the chosen entity (voice or text), instead of still
// waiting or re-asking "which one?". No-op for normal navigation clicks.
function maybeResolveDisambiguationByClick(record) {
  const pending = pendingDisambiguation;
  if (!pending || !pending.ids?.size) {
    return;
  }
  const request = detailRequestFromRecord(record);
  const id = request && request.id != null ? String(request.id) : null;
  // Any navigation to a detail ends this disambiguation context (prevents a stale
  // candidate id from re-firing later while browsing deeper).
  pendingDisambiguation = null;
  if (!id || !pending.ids.has(id)) {
    return; // navigated away, not one of the current candidates
  }
  const candidate = (pending.candidates || []).find((c) => String(c.id) === id) || { id };
  const text = disambiguationChoiceText(candidate, pending.entity);
  clientLog("disambiguation_click_resolved", { entity: pending.entity, id, text });
  if (canSendTypedRealtimeTurn()) {
    sendTypedRealtimeTurn(text); // voice: the model resolves + continues by voice
  } else {
    sendTextChatMessage(text, { source: "disambiguation-click" }).catch((error) =>
      clientLog("disambiguation_click_error", { error: error.message }, "error"));
  }
}

async function showRecordDetail(record, { skipHistory = false, ui_language = "" } = {}) {
  // VOICE-AGENT-108: if this click answers a pending disambiguation, let the model know so
  // the conversation continues on the chosen entity (done before navigation so it still
  // fires even when the page is already the current view).
  maybeResolveDisambiguationByClick(record);
  if (!skipHistory) learnTip("card");  // a click; Back and Forward come here with skipHistory
  dismissLaunchShowcase();
  setConversationActive(true);
  activeUiLanguage = currentUiLanguage({ ui_language });
  const request = detailRequestFromRecord(record);
  if (request && matchesCurrentDetailRequest(request.toolName, { ...request, ui_language: activeUiLanguage })) {
    return;
  }
  const recordSignature = recordDetailPageSignature(record, activeUiLanguage);
  if (isSameRenderedPageView(recordSignature)) {
    return;
  }
  saveCurrentScrollPosition();
  resultsPanel.hidden = false;
  clearQueryDetailsDock();
  clearRenderedPageViewSignature();
  clearResultsContent();
  resultsLoader.hidden = true;
  loadMoreButton.hidden = true;
  resultsEnd.hidden = true;
  currentSearchState = null;
  resetDetailState();
  loadingMore = false;
  autoPagesLoaded = 0;

  const renderedDetail = await renderSingleRecordResult(resultsContent, record);
  const renderedOutput = renderedDetail?.output || {};
  const renderedArgs = renderedDetail?.args || detailRequestFromRecord(record) || {};
  markRenderedPageView(renderedDetail
    ? entityDetailPageSignature(renderedOutput, renderedArgs)
    : recordSignature);
  if (!skipHistory) {
    if (renderedDetail) {
      pushPageHistory({ type: "entityDetail", output: renderedDetail.output, args: renderedDetail.args });
    } else {
      pushPageHistory({ type: "recordDetail", record, ui_language: activeUiLanguage });
    }
  }
}

function setLoadingEntityDetail(toolName, args) {
  setConversationActive(true);
  activeUiLanguage = currentUiLanguage(args);
  if (matchesCurrentDetailRequest(toolName, { ...args, ui_language: activeUiLanguage })) {
    resultsPanel.hidden = false;
    resultsLoader.hidden = true;
    loadMoreButton.hidden = true;
    resultsEnd.hidden = true;
    loadingMore = false;
    autoPagesLoaded = 0;
    return;
  }
  resultsPanel.hidden = false;
  clearQueryDetailsDock();
  clearRenderedPageViewSignature();
  clearResultsContent();
  resultsLoader.hidden = true;
  loadMoreButton.hidden = true;
  resultsEnd.hidden = true;
  currentSearchState = null;
  resetDetailState();
  loadingMore = false;
  autoPagesLoaded = 0;

  const entity = DETAIL_TOOL_ENTITIES[toolName] || "entity";
  const container = document.createElement("div");
  container.className = "singleDetailWrap";
  resultsContent.append(container);
  renderSingleDetail(container, {
    [`ID_${entity.toUpperCase()}`]: args.id || "",
    CONTENT_TITLE: "Loading details...",
  }, { loading: true });
}

function renderEntityDetailOutput(output, args = {}, { skipHistory = false } = {}) {
  dismissLaunchShowcase();
  setConversationActive(true);
  activeUiLanguage = currentUiLanguage({ ui_language: output.ui_language || args.ui_language });
  const outputSignature = entityDetailPageSignature(output, args);
  if (isSameRenderedEntityDetail(output, args)) {
    return;
  }
  saveCurrentScrollPosition();
  resultsPanel.hidden = false;
  clearQueryDetailsDock();
  clearRenderedPageViewSignature();
  clearResultsContent();
  resultsLoader.hidden = true;
  loadMoreButton.hidden = true;
  resultsEnd.hidden = true;
  currentSearchState = null;
  resetDetailState();
  // VOICE-AGENT-085: restart per-page spoken-card indexing for the detail rails built below.
  detailSpokenCardIndexCounter = 0;
  loadingMore = false;
  autoPagesLoaded = 0;

  const container = document.createElement("div");
  container.className = "singleDetailWrap";
  resultsContent.append(container);

  if (output.error) {
    const errorRecord = {
      CONTENT_TITLE: "Unable to load details",
    };
    renderSingleDetail(container, errorRecord, { error: output.error });
    markRenderedPageView(outputSignature);
    if (!skipHistory) {
      pushPageHistory({ type: "entityDetail", output, args });
    }
    return;
  }

  const detail = output.detail && typeof output.detail === "object" ? output.detail : null;
  if (!detail) {
    const emptyRecord = {
      CONTENT_TITLE: output.entity ? prettyLabel(output.entity) : "Details",
    };
    renderSingleDetail(container, emptyRecord, { error: "No detail record returned." });
    markRenderedPageView(outputSignature);
    if (!skipHistory) {
      pushPageHistory({ type: "entityDetail", output, args });
    }
    return;
  }

  const detailRecord = {
    ...detail,
    ID_WIKIDATA: detail.ID_WIKIDATA || args.ID_WIKIDATA,
  };
  const stateOutput = { ...output, detail: detailRecord };
  setCurrentDetailState(stateOutput, args, container, detailRecord);
  renderSingleDetail(container, detailRecord);
  markRenderedPageView(entityDetailPageSignature(stateOutput, currentDetailState.args));
  if (!skipHistory) {
    pushPageHistory({ type: "entityDetail", output: stateOutput, args: currentDetailState.args });
  }
}

// VOICE-AGENT-241: true when `output` continues the search already on screen, i.e. the
// SAME question (same question_hashed, or same query text when the hash is absent) at a
// later page, so its rows must be appended to the current grid, not replace it. A new
// query or a page-1 re-run returns false and still replaces.
function isSearchContinuationPage(output, upstream, args) {
  if (!currentSearchState) return false;
  if (!resultsContent.querySelector(".search-poster-card-grid")) return false;
  const page = Number(output.page || upstream.page || args.page || 1);
  if (!(page > (Number(currentSearchState.page) || 1))) return false;
  const hash = output.question_hashed || upstream.question_hashed || args.question_hashed || "";
  if (hash && currentSearchState.question_hashed) {
    return hash === currentSearchState.question_hashed;
  }
  const incoming = (args.query || upstream.question || "").trim().toLowerCase();
  const current = (currentSearchState.query || "").trim().toLowerCase();
  return Boolean(incoming) && incoming === current;
}

async function renderText2SqlResult(output, args, { append = false, skipHistory = false } = {}) {
  dismissLaunchShowcase();
  setConversationActive(true);
  resultsPanel.hidden = false;

  const upstream = output.upstream && typeof output.upstream === "object" ? output.upstream : {};
  const uiLanguage = normalizeUiLanguage(
    args.ui_language ||
    upstream.ui_language ||
    detectUiLanguageFromText(args.query || upstream.question || lastUserTranscript)
  );
  activeUiLanguage = uiLanguage;
  const rows = Array.isArray(upstream.result)
    ? upstream.result
    : Array.isArray(output.rows)
      ? output.rows
      : [];
  // VOICE-AGENT-241: when the model walks pages of the same query in one turn (it re-sends
  // the same question_hashed with an increasing page), each render defaults to append=false
  // and repaints the grid, so the screen ends on the LAST page fetched (the Sight & Sound
  // list stopped on offset 100, 2026-10-26) while the spoken/written answer describes the
  // first. Stack those continuation pages instead of replacing. The Load more button passes
  // append=true explicitly and is untouched.
  if (!append && isSearchContinuationPage(output, upstream, args)) {
    append = true;
  }
  if (!append && !skipHistory) noteTipSearch(upstream);
  // The search now on screen, for the detail calls of the same turn (detailCallKeepsSearchOnScreen).
  if (!append) {
    const single = rows.length === 1 ? (rows[0]?.data || rows[0]) : null;
    const request = single && typeof single === "object" ? detailRequestFromRecord(single) : null;
    searchOnScreen = rows.length
      ? { turn: userTurnSerial, rows: rows.length, recordKey: request ? detailRecordKey(request.toolName, request) : "" }
      : null;
  }
  const outputSignature = searchPageSignature(output, args, upstream, rows);
  if (!append && isSameRenderedPageView(outputSignature)) {
    resultsPanel.hidden = false;
    resultsLoader.hidden = true;
    loadMoreButton.hidden = true;
    refreshPaginationControls();
    return;
  }

  let grid = resultsContent.querySelector(".search-poster-card-grid");
  // VOICE-AGENT-247: a page appended to a result drawn from the hint joins the rows a chip
  // re-renders from. In a form that is not a poster grid (ranked bars, table) the whole view is
  // redrawn with every row so far: appending cards to it, or rebuilding the page from the new
  // rows alone, were the two ways to lose the first page.
  let rowsAlreadyDrawn = false;
  if (append) {
    if (t2sView && t2sView.body?.isConnected) {
      t2sView.rows.push(...rows);
      t2sView.moreNow = reusableText2SqlQuestionHash(output, upstream, args, rows, Number(output.rows_per_page || upstream.rows_per_page || rows.length || 0)).has_more;
      if (!T2S_GRID_REPRESENTATIONS.includes(t2sView.rep)) {
        renderText2SqlView(t2sView);
        rowsAlreadyDrawn = true;
        grid = null;
      }
      updateText2SqlViewChrome(t2sView);
    } else {
      activeValueColumns = [];
    }
  }

  if (!append || (!grid && !rowsAlreadyDrawn)) {
    saveCurrentScrollPosition();
    clearActiveSpokenCard();
    clearQueryDetailsDock();
    resetDetailState();
    clearRenderedPageViewSignature();
    clearResultsContent();

    const answerBlock = document.createElement("div");
    answerBlock.className = "answerBlock";
    const answer = document.createElement("p");
    answer.className = "answerText";
    answer.textContent = output.answer || upstream.answer || `Results for: ${args.query || ""}`;
    answerBlock.append(answer);

    // VOICE-AGENT-185: a plain sentence, never the engine's own words. "Complex entity
    // resolution is required before SQL generation" is a note between the pipeline and its
    // author, and it was read by a user on 2026-09-22. The raw string keeps its place in the
    // log and in the details disclosure below, which is where someone debugging looks.
    // Skipped when the answer line above is already saying it, which is the usual case: the API
    // composes its own user-facing sentence on this failure, and it is better than any map.
    const rawError = searchErrorText(output);
    if (rawError) {
      const sentence = searchFailureSentence(output);
      if (sentence && sentence !== answer.textContent) {
        const errorEl = document.createElement("p");
        errorEl.className = "errorText";
        errorEl.textContent = sentence;
        answerBlock.append(errorEl);
      }
    }
    const detailsText = [
      upstream.justification || "",
      rawError,
      upstream.sql_query || output.sql_query || "",
      upstream.total_processing_time
        ? `Total processing time: ${Number(upstream.total_processing_time).toFixed(3)}s`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    const detailsToggle = buildQueryDetailsToggle(detailsText);
    if (detailsToggle) {
      answerBlock.append(detailsToggle);
    }
    // VOICE-AGENT-261: one feedback pair per search, here and only here (see
    // buildResultFeedbackRow). Also on an error or an empty result: a wrong "nothing found" is
    // the verdict most worth having. Absent when there is no upstream body to point at.
    // The bar goes where the view chips go, under the answer block: a view host below takes it
    // over and puts its chips in it; any other form keeps it here with the thumbs alone.
    const feedbackBar = append
      ? null
      : buildResultFeedbackRow(resultFeedbackContext(output, args, upstream, uiLanguage));
    resultsContent.append(answerBlock);
    resultsContent.append(queryDetailsDock);
    if (feedbackBar) {
      resultsContent.append(feedbackBar);
    }

    const rowsPerPage = Number(output.rows_per_page || upstream.rows_per_page || rows.length || 0);
    const pagination = reusableText2SqlQuestionHash(output, upstream, args, rows, rowsPerPage);
    const page = Number(output.page || upstream.page || args.page || 1);
    currentSearchState = {
      query: args.query || upstream.question || "",
      ui_language: uiLanguage,
      question_hashed: pagination.question_hashed,
      page,
      rows_per_page: rowsPerPage,
      has_more: pagination.has_more,
      group_name: groupNameFromRows(rows), // VOICE-AGENT-225
    };

    // VOICE-AGENT-243 / -244: draw the result from the API representation hint
    // (FASTAPI-TEXT2SQL-349) when it is a scalar, a stat strip, ranked bars or the table
    // fallback. Entity shapes (entity-page, card-grid) and hintless entity results keep the
    // existing renderers below. This replaces the empty "Result" page a one-row aggregate used
    // to produce.
    //
    // VOICE-AGENT-246 / -247 / -248: a multi-row form the chips can switch (card grid, value
    // cards, ranked bars, table) is drawn into a view host instead: the chips above it, the
    // summary line as the caption of the answer, and the rows kept for a local re-render. One
    // row in a grid form stays the detail sheet below, and an API without the hint takes the
    // path it always took.
    t2sView = null;
    activeValueColumns = [];
    const hintedRepresentation = resolveText2SqlRepresentation(upstream);
    // Phase 2 lot B: a verdict on an empty result (`result: []`, summary_facts.count 0) is the No
    // block, not the "No displayable rows" grid an empty search falls to below.
    if (
      T2S_SWITCHABLE_REPRESENTATIONS.includes(hintedRepresentation) &&
      (rows.length || hintedRepresentation === "verdict") &&
      !(rows.length === 1 && (T2S_GRID_REPRESENTATIONS.includes(hintedRepresentation) || hintedRepresentation === "cover-flow"))
    ) {
      const chips = text2SqlChipOptions(upstream);
      const chipsBar = chips.length ? buildText2SqlChips(chips, hintedRepresentation) : null;
      const caption = document.createElement("p");
      caption.className = "t2sCaption";
      caption.id = "t2sCaption";
      answer.after(caption);
      const host = document.createElement("div");
      host.className = "t2sViewHost";
      const body = document.createElement("div");
      body.className = "t2sViewBody";
      body.setAttribute("aria-describedby", caption.id);
      // Compact feedback (2026-11-14): the chips and the thumbs share one row.
      if (feedbackBar) {
        if (chipsBar) {
          feedbackBar.prepend(chipsBar);
        }
        host.append(feedbackBar);
      } else if (chipsBar) {
        host.append(chipsBar);
      }
      host.append(body);
      resultsContent.append(host);
      t2sView = {
        upstream,
        rows: rows.slice(),
        rep: hintedRepresentation,
        chips,
        body,
        chipsBar,
        caption,
        lang: uiLanguage,
        hasMore: Boolean(pagination.has_more),
        moreNow: Boolean(pagination.has_more),
      };
      const viewGrid = renderText2SqlView(t2sView);
      updateText2SqlViewChrome(t2sView);
      if (!viewGrid) {
        refreshPaginationControls();
        markRenderedPageView(outputSignature);
        if (!skipHistory) {
          pushPageHistory({ type: "search", output, args });
        }
        return {};
      }
      grid = viewGrid;
      rowsAlreadyDrawn = true;
    }

    const t2sRepresentation = t2sView ? "" : chooseText2SqlRepresentation(upstream, rows);
    if (t2sRepresentation) {
      renderText2SqlRepresentation(t2sRepresentation, resultsContent, rows, upstream);
      refreshPaginationControls();
      markRenderedPageView(outputSignature);
      if (!skipHistory) {
        pushPageHistory({ type: "search", output, args });
      }
      return {};
    }

    if (!t2sView && rows.length === 1) {
      const record = rows[0]?.data || rows[0];
      if (record && typeof record === "object") {
        const renderedDetail = await renderSingleRecordResult(resultsContent, record);
        const renderedOutput = renderedDetail?.output || {};
        const renderedArgs = renderedDetail?.args || detailRequestFromRecord(record) || {};
        refreshPaginationControls();
        markRenderedPageView(outputSignature);
        if (!skipHistory) {
          pushPageHistory({ type: "search", output, args });
        }
        // VOICE-AGENT-210: the page the screen just opened, for the voice path to pass on.
        return { singleRecord: renderedDetail || null };
      }
    }

    if (!t2sView) {
      const section = document.createElement("div");
      section.className = "search-poster-results";
      grid = document.createElement("div");
      grid.className = "search-poster-card-grid";
      section.append(grid);
      resultsContent.append(section);
    }
  }

  if (!rowsAlreadyDrawn) {
    rows.forEach((item) => {
      const record = item?.data || item;
      if (!record || typeof record !== "object") {
        return;
      }
      // VOICE-AGENT-246: the value under the poster when value cards are on screen.
      appendText2SqlRowCard(grid, record);
    });
  }

  if (grid && !grid.children.length) {
    const empty = document.createElement("div");
    empty.className = "search-poster-card-text";
    empty.textContent = "No displayable rows.";
    grid.append(empty);
  }
  if (assistantSpokenHighlightBuffer) {
    enqueueSpokenAudioHighlightCues(assistantSpokenHighlightBuffer);
  }

  const rowsPerPage = Number(output.rows_per_page || upstream.rows_per_page || rows.length || 0);
  const pagination = reusableText2SqlQuestionHash(output, upstream, args, rows, rowsPerPage);
  const page = Number(output.page || upstream.page || args.page || 1);
  currentSearchState = {
    query: args.query || upstream.question || "",
    ui_language: uiLanguage,
    question_hashed: pagination.question_hashed,
    page,
    rows_per_page: rowsPerPage,
    has_more: pagination.has_more,
    group_name: groupNameFromRows(rows), // VOICE-AGENT-225
  };
  // VOICE-AGENT-108: remember the same-name cluster of the fresh result (page 1 only) so a
  // click on a candidate card resolves the disambiguation. Cleared on a non-ambiguous result.
  if (!append) {
    const na = output?.name_ambiguity;
    pendingDisambiguation = na?.candidates?.length
      ? {
          entity: na.entity,
          ids: new Set((na.candidates || []).map((c) => String(c.id))),
          candidates: na.candidates || [],
        }
      : null;
  }
  refreshPaginationControls();
  if (!append && !skipHistory) {
    pushPageHistory({ type: "search", output, args });
  } else if (append && !skipHistory) {
    appendCurrentSearchHistory(output, args);
  }
  markRenderedPageView(append ? currentSearchDomSignature() : outputSignature);
}

function loadedCardCount() {
  return resultsContent.querySelectorAll(".search-poster-card").length;
}

function refreshPaginationControls() {
  if (!currentSearchState?.has_more) {
    resultsLoader.hidden = true;
    loadMoreButton.hidden = true;
    resultsEnd.hidden = loadedCardCount() === 0;
    resultsEnd.textContent = loadedCardCount()
      ? uiText(`No more results (${loadedCardCount()} retrieved)`, `Fin des résultats (${loadedCardCount()} affichés)`)
      : "";
    return;
  }

  resultsEnd.hidden = true;
  resultsLoader.hidden = !loadingMore;
  resultsLoader.textContent = uiText(`Loading more (${loadedCardCount()} retrieved)`, `Chargement de la suite (${loadedCardCount()} affichés)`);
  loadMoreButton.hidden = loadingMore || autoPagesLoaded < maxAutoPages;
  loadMoreButton.textContent = uiText(`Load more (${loadedCardCount()} retrieved)`, `Afficher la suite (${loadedCardCount()} affichés)`);
}

async function loadNextPage({ isAuto = false } = {}) {
  if (!currentSearchState?.has_more || loadingMore || !currentSearchState.question_hashed) {
    return;
  }

  loadingMore = true;
  refreshPaginationControls();

  try {
    const nextArgs = {
      query: currentSearchState.query,
      ui_language: currentSearchState.ui_language,
      question_hashed: currentSearchState.question_hashed,
      page: currentSearchState.page + 1,
    };
    const output = await callText2Sql(nextArgs);
    await renderText2SqlResult(output, nextArgs, { append: true });
    autoPagesLoaded = isAuto ? autoPagesLoaded + 1 : 0;
  } catch (error) {
    log("load more error", error.message);
    currentSearchState.has_more = false;
  } finally {
    loadingMore = false;
    refreshPaginationControls();
  }
}

function maybeLoadNextPage() {
  if (!currentSearchState?.has_more || loadingMore || autoPagesLoaded >= maxAutoPages) {
    refreshPaginationControls();
    return;
  }

  const rect = resultsPanel.getBoundingClientRect();
  const preloadDistance = Math.max(window.innerHeight, 900);
  if (rect.bottom - window.innerHeight < preloadDistance) {
    loadNextPage({ isAuto: true });
  }
}

function resultCardCount() {
  return resultsContent.querySelectorAll(SPOKEN_CARD_SELECTOR).length;
}

function currentVisibleResultCards() {
  return Array.from(resultsContent.querySelectorAll(".search-poster-card[data-result-index]"))
    .map((card) => {
      const index = Number(card.dataset.resultIndex);
      if (!card.dataset.resultTitle) {
        return null;
      }
      const title = card.querySelector(".search-poster-card-title")?.textContent?.trim() || "";
      const subtitle = card.querySelector(".search-poster-card-year")?.textContent?.trim() || "";
      const result = { index, title };
      if (subtitle) {
        result.subtitle = subtitle;
      }
      if (card.dataset.resultDetailTool) {
        result.detail_tool = card.dataset.resultDetailTool;
      }
      if (card.dataset.resultDetailId) {
        result.id = card.dataset.resultDetailId;
      }
      return result;
    })
    .filter((item) => item && Number.isInteger(item.index) && item.index > 0 && item.title);
}

function clearActiveSpokenCard() {
  activeSpokenCardIndex = null;
  resultsContent.querySelectorAll(SPOKEN_CARD_ACTIVE_SELECTOR).forEach((card) => {
    card.classList.remove("isSpokenActive");
    card.removeAttribute("aria-current");
  });
  resultsContent
    .querySelectorAll(".search-poster-card-grid.hasSpokenActive, .detailVisualRail.hasSpokenActive")
    .forEach((group) => {
      group.classList.remove("hasSpokenActive");
    });
}

function setActiveSpokenCard(index) {
  const numericIndex = Number(index);
  if (!Number.isInteger(numericIndex) || numericIndex < 1) {
    clearActiveSpokenCard();
    return;
  }

  const card = resultsContent.querySelector(spokenCardSelectorForIndex(numericIndex));
  if (!card) {
    return;
  }

  if (activeSpokenCardIndex === numericIndex && card.classList.contains("isSpokenActive")) {
    return;
  }

  clearActiveSpokenCard();
  activeSpokenCardIndex = numericIndex;
  card.classList.add("isSpokenActive");
  card.setAttribute("aria-current", "true");
  card.closest(SPOKEN_CARD_GROUP_SELECTOR)?.classList.add("hasSpokenActive");
  // VOICE-AGENT-065: highlight only, no auto-scroll. The page used to scrollIntoView the
  // spoken card, which yanked content under the user mid-read; the highlight alone conveys
  // which card is being discussed. Manual scrolling is untouched.
}

function usefulSpokenTitleKey(key) {
  if (!key || key.length < 4) {
    return false;
  }
  return key.split(" ").some((part) => part.length >= 3);
}

function pushSpokenCardMatch(matches, index, position, keyLength = 0, meta = null) {
  if (!Number.isInteger(index) || index < 1 || position < 0) {
    return;
  }
  const existing = matches.find((match) => (
    match.index === index && Math.abs(match.position - position) < 8
  ));
  if (existing) {
    existing.position = Math.min(existing.position, position);
    existing.keyLength = Math.max(existing.keyLength, keyLength);
    if (meta && !existing.source) {
      Object.assign(existing, meta);
    }
    return;
  }
  matches.push({ index, position, keyLength, ...(meta || {}) });
}

function spokenCardTitleKeys(card) {
  return [
    card.dataset.resultTitle || "",
    card.dataset.resultTitleKey || "",
  ].filter((value, position, values) => value && values.indexOf(value) === position);
}

function spokenCardYearKeys(card) {
  return String(card.dataset.resultYearKeys || "")
    .split(/\s+/)
    .filter(Boolean);
}

function visibleSpokenCardMetadata(cardCount) {
  return Array.from(resultsContent.querySelectorAll(SPOKEN_CARD_SELECTOR))
    .map((card) => {
      const index = Number(card.dataset.resultIndex);
      if (!Number.isInteger(index) || index < 1 || index > cardCount) {
        return null;
      }
      const titleKeys = spokenCardTitleKeys(card).filter(usefulSpokenTitleKey);
      if (!titleKeys.length) {
        return null;
      }
      return {
        index,
        titleKeys,
        yearKeys: spokenCardYearKeys(card),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.index - b.index);
}

function findInPaddedText(paddedText, key, onMatch) {
  const needle = ` ${key} `;
  let searchFrom = 0;
  while (searchFrom < paddedText.length) {
    const position = paddedText.indexOf(needle, searchFrom);
    if (position < 0) {
      break;
    }
    onMatch(position);
    searchFrom = position + Math.max(needle.length - 1, 1);
  }
}

function spokenTitleContext(paddedText, position, keyLength) {
  const radius = 42;
  const start = Math.max(0, position - radius);
  const end = Math.min(paddedText.length, position + keyLength + radius);
  return paddedText.slice(start, end);
}

function distanceFromSpokenTitle(position, keyLength, tokenStart, tokenLength) {
  const titleStart = position + 1;
  const titleEnd = titleStart + keyLength;
  const tokenEnd = tokenStart + tokenLength;
  if (tokenEnd <= titleStart) {
    return titleStart - tokenEnd;
  }
  if (tokenStart >= titleEnd) {
    return tokenStart - titleEnd;
  }
  return 0;
}

function nearbyYearTokens(paddedText, position, keyLength) {
  const radius = 42;
  const start = Math.max(0, position - radius);
  const end = Math.min(paddedText.length, position + keyLength + radius);
  const context = paddedText.slice(start, end);
  return Array.from(context.matchAll(/\b(?:18|19|20)\d{2}\b/g))
    .map((match) => ({
      year: match[0],
      distance: distanceFromSpokenTitle(position, keyLength, start + (match.index || 0), match[0].length),
    }))
    .sort((a, b) => a.distance - b.distance);
}

function resolveDuplicateTitleCard(group, paddedText, position, key, usedDuplicateTitleMatches) {
  const context = spokenTitleContext(paddedText, position, key.length);
  for (const { year } of nearbyYearTokens(paddedText, position, key.length)) {
    const matchingYearCards = group.filter((card) => card.yearKeys.includes(year));
    if (matchingYearCards.length === 1) {
      return { card: matchingYearCards[0], keyLength: key.length + year.length + 1 };
    }
  }

  for (const match of context.matchAll(/\b\d{1,3}\b/g)) {
    const cardIndex = Number(match[0]);
    const matchingIndexCard = group.find((card) => card.index === cardIndex);
    if (matchingIndexCard) {
      return { card: matchingIndexCard, keyLength: key.length + match[0].length + 1 };
    }
  }

  const spokenNumberPattern = /\b(one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b/g;
  for (const match of context.matchAll(spokenNumberPattern)) {
    const ordinal = SPOKEN_CARD_NUMBER_INDEX[match[1]];
    if (Number.isInteger(ordinal) && ordinal >= 1 && ordinal <= group.length) {
      return { card: group[ordinal - 1], keyLength: key.length + match[1].length + 1 };
    }
  }

  const used = usedDuplicateTitleMatches.get(key) || new Set();
  const nextUnusedCard = group.find((card) => !used.has(card.index)) || group[0];
  used.add(nextUnusedCard.index);
  usedDuplicateTitleMatches.set(key, used);
  return { card: nextUnusedCard, keyLength: key.length };
}

function addTitleSpokenCardMatches(matches, paddedText, cardCount) {
  const titleGroups = new Map();
  for (const card of visibleSpokenCardMetadata(cardCount)) {
    for (const key of card.titleKeys) {
      if (!titleGroups.has(key)) {
        titleGroups.set(key, []);
      }
      titleGroups.get(key).push(card);
    }
  }

  // Collect every title-key hit with its start position first, so we can keep only the
  // most specific (longest) title at each position. Otherwise a short article-stripped
  // key ("avengers", from "The Avengers") matches as a prefix of longer titles
  // ("Avengers: Endgame") and steals every mention.
  const hits = [];
  for (const [key, group] of titleGroups.entries()) {
    const uniqueGroup = Array.from(
      new Map(group.map((card) => [card.index, card])).values()
    ).sort((a, b) => a.index - b.index);
    findInPaddedText(paddedText, key, (position) => {
      hits.push({ key, position, group: uniqueGroup });
    });
  }

  const longestKeyLengthByPosition = new Map();
  for (const hit of hits) {
    const previous = longestKeyLengthByPosition.get(hit.position) || 0;
    if (hit.key.length > previous) {
      longestKeyLengthByPosition.set(hit.position, hit.key.length);
    }
  }

  const usedDuplicateTitleMatches = new Map();
  for (const hit of hits) {
    if (hit.key.length < (longestKeyLengthByPosition.get(hit.position) || 0)) {
      continue; // a longer, more specific card title matched at this same position
    }
    if (hit.group.length === 1) {
      pushSpokenCardMatch(matches, hit.group[0].index, hit.position, hit.key.length);
      continue;
    }
    const resolved = resolveDuplicateTitleCard(hit.group, paddedText, hit.position, hit.key, usedDuplicateTitleMatches);
    if (resolved?.card) {
      pushSpokenCardMatch(matches, resolved.card.index, hit.position, resolved.keyLength);
    }
  }
}

// VOICE-AGENT-120: for a same-title name_ambiguity cluster (7 "The Odyssey", 2 "Steve
// McQueen"…) the title matcher can't tell the cards apart. The model resolves them by
// DISCRIMINATOR — year + director (movie), known_for / role / country (person) — which it
// speaks aloud ("the 2016 one directed by Jérôme Salle", "the British director"). Map each
// candidate to its on-screen card via its detail id, derive distinctive spoken tokens, and
// feed them into the SAME audio-timed cue machinery as titles/ordinals, so the highlight
// follows the voice instead of the model's front-loaded focus_result_card burst (which raced
// ahead — see the removed prompt nudge).
function disambiguationDiscriminatorEntries() {
  const pending = pendingDisambiguation;
  if (!pending || !Array.isArray(pending.candidates) || !pending.candidates.length) {
    return [];
  }
  const indexByDetailId = new Map();
  resultsContent
    .querySelectorAll(".search-poster-card[data-result-index][data-result-detail-id]")
    .forEach((card) => {
      const idx = Number(card.dataset.resultIndex);
      if (Number.isInteger(idx)) {
        indexByDetailId.set(String(card.dataset.resultDetailId), idx);
      }
    });
  if (!indexByDetailId.size) {
    return [];
  }
  // A year shared by several candidates (e.g. two 2026 Odyssey films) can't disambiguate on
  // its own, so a year token is only used when exactly one candidate carries it. Directors /
  // known_for / role are candidate-specific and always usable.
  const yearCounts = new Map();
  for (const candidate of pending.candidates) {
    const d = candidate?.discriminator || {};
    const year = String(d.year || d.birth_year || "").trim();
    if (year) {
      yearCounts.set(year, (yearCounts.get(year) || 0) + 1);
    }
  }
  const entries = [];
  for (const candidate of pending.candidates) {
    const index = indexByDetailId.get(String(candidate?.id));
    if (!Number.isInteger(index)) {
      continue;
    }
    const d = candidate?.discriminator || {};
    const tokens = new Set();
    const addToken = (value) => {
      const norm = normalizeSpokenCardText(value);
      if (norm && norm.length >= 4) {
        tokens.add(norm);
        const last = norm.split(" ").filter(Boolean).pop();
        if (last && last.length >= 4 && last !== norm) {
          tokens.add(last); // surname / last word, spoken on its own ("directed by Nolan")
        }
      }
    };
    (Array.isArray(d.directors) ? d.directors : []).forEach(addToken);
    (Array.isArray(d.known_for) ? d.known_for : []).forEach(addToken);
    if (d.role) addToken(d.role);
    if (d.country_of_birth) addToken(d.country_of_birth);
    const year = String(d.year || d.birth_year || "").trim();
    if (year && yearCounts.get(year) === 1) {
      tokens.add(year);
    }
    if (tokens.size) {
      entries.push({ index, tokens: [...tokens] });
    }
  }
  return entries;
}

function addDisambiguationDiscriminatorMatches(matches, paddedText, cardCount) {
  for (const { index, tokens } of disambiguationDiscriminatorEntries()) {
    if (index < 1 || index > cardCount) {
      continue;
    }
    for (const token of tokens) {
      findInPaddedText(paddedText, token, (position) => {
        pushSpokenCardMatch(matches, index, position, token.length, { source: "disambiguation", token });
      });
    }
  }
}

function spokenCardMatchesFromText(text) {
  const cardCount = resultCardCount();
  if (!cardCount) {
    return [];
  }

  const clean = String(text || "");
  const matches = [];
  const numericPatterns = [
    /(^|[\s([{])(\d{1,3})[.)]\s+(?=\S)/g,
    /(^|[\s([{])(\d{1,3})\s*[-:]\s+(?=\S)/g,
    /(^|[\s([{])(?:card|result|number|#)\s*(\d{1,3})\b/gi,
  ];

  for (const pattern of numericPatterns) {
    for (const match of clean.matchAll(pattern)) {
      pushSpokenCardMatch(matches, Number(match[2]), (match.index || 0) + match[1].length);
    }
  }

  const ordinalPattern = /(^|[\s([{])(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b/gi;
  for (const match of clean.matchAll(ordinalPattern)) {
    pushSpokenCardMatch(
      matches,
      SPOKEN_CARD_NUMBER_INDEX[match[2].toLowerCase()],
      (match.index || 0) + match[1].length,
      match[2].length
    );
  }

  const namedReferencePattern = /(^|[\s([{])(?:card|result|number|movie|film|series|show|item|option)\s+(one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b/gi;
  for (const match of clean.matchAll(namedReferencePattern)) {
    pushSpokenCardMatch(
      matches,
      SPOKEN_CARD_NUMBER_INDEX[match[2].toLowerCase()],
      (match.index || 0) + match[1].length,
      match[2].length
    );
  }

  const normalizedText = normalizeSpokenCardText(clean);
  const paddedText = ` ${normalizedText} `;
  addTitleSpokenCardMatches(matches, paddedText, cardCount);
  addDisambiguationDiscriminatorMatches(matches, paddedText, cardCount);

  return matches
    .filter((match) => match.index >= 1 && match.index <= cardCount)
    .sort((a, b) => (
      a.position - b.position ||
      b.keyLength - a.keyLength ||
      a.index - b.index
    ));
}

function spokenCardIndexFromText(text) {
  const matches = spokenCardMatchesFromText(text);
  const latest = matches[matches.length - 1];

  return latest?.index || null;
}

function applyFallbackSpokenCard(index, options = {}) {
  // Voice and text both rely on the (now prefix-safe) title matcher to follow the
  // enumerated card: in practice the model rarely calls focus_result_card, so this is
  // what actually drives the highlight. focus_result_card, when it IS called, highlights
  // the same card directly; with accurate matching the two agree instead of fighting.
  setActiveSpokenCard(index, options);
}

function syncSpokenCardHighlightFromText(text, options = {}) {
  const index = spokenCardIndexFromText(text);
  if (index) {
    applyFallbackSpokenCard(index, options);
  }
}

function clearSpokenAudioHighlightTimer() {
  if (spokenAudioHighlightTimer) {
    clearTimeout(spokenAudioHighlightTimer);
    spokenAudioHighlightTimer = null;
  }
}

function resetSpokenAudioHighlightState({ clearHighlight = true } = {}) {
  clearSpokenAudioHighlightTimer();
  assistantSpokenHighlightBuffer = "";
  spokenAudioHighlightCues = [];
  spokenAudioHighlightCueKeys = new Set();
  spokenAudioHighlightPlaying = false;
  spokenAudioHighlightStartedAt = 0;
  // VOICE-AGENT-124: a new highlight context (new turn / response / barge-in) starts fresh, so
  // the next focus_result_card is judged on its own again (a lone selection applies immediately).
  structuredFocusBurstActive = false;
  lastStructuredFocusAt = 0;
  pendingStructuredFocusIndex = null;
  if (pendingStructuredFocusTimer) {
    clearTimeout(pendingStructuredFocusTimer);
    pendingStructuredFocusTimer = null;
  }
  if (clearHighlight) {
    clearActiveSpokenCard();
  }
}

function scheduleNextSpokenAudioHighlightCue() {
  if (!spokenAudioHighlightPlaying || spokenAudioHighlightTimer || !spokenAudioHighlightCues.length) {
    return;
  }

  const cue = spokenAudioHighlightCues[0];
  const elapsedMs = Date.now() - spokenAudioHighlightStartedAt;
  const dueMs = spokenAudioHighlightInitialDelayMs + cue.position * spokenAudioHighlightMsPerChar;
  const delayMs = Math.max(spokenAudioHighlightMinDelayMs, dueMs - elapsedMs);
  spokenAudioHighlightTimer = window.setTimeout(() => {
    spokenAudioHighlightTimer = null;
    const nextCue = spokenAudioHighlightCues.shift();
    if (nextCue) {
      applyFallbackSpokenCard(nextCue.index);
    }
    scheduleNextSpokenAudioHighlightCue();
  }, delayMs);
}

function enqueueSpokenAudioHighlightCues(text) {
  for (const match of spokenCardMatchesFromText(text)) {
    const key = `${match.index}:${Math.round(match.position / 8)}`;
    if (spokenAudioHighlightCueKeys.has(key)) {
      continue;
    }
    spokenAudioHighlightCueKeys.add(key);
    spokenAudioHighlightCues.push({
      index: match.index,
      position: match.position,
    });
    // VOICE-AGENT-120: trace the disambiguation highlight. The highlight itself is a client-only
    // DOM change (no tool call), so without this the log can't confirm it fired. Logged once per
    // new cue (the cue-key dedup guarantees no spam), with the discriminator token that matched.
    if (match.source === "disambiguation") {
      clientLog("disambiguation_highlight", {
        index: match.index,
        token: match.token || "",
        entity: pendingDisambiguation?.entity || "",
      });
    }
  }
  spokenAudioHighlightCues.sort((a, b) => a.position - b.position || a.index - b.index);
  scheduleNextSpokenAudioHighlightCue();
}

function startSpokenAudioHighlightPlayback() {
  spokenAudioHighlightPlaying = true;
  spokenAudioHighlightStartedAt = Date.now();
  scheduleNextSpokenAudioHighlightCue();
}

function syncSpokenCardHighlightFromTranscriptDelta(delta) {
  if (!delta) {
    return;
  }
  assistantSpokenHighlightBuffer = `${assistantSpokenHighlightBuffer}${delta}`;
  enqueueSpokenAudioHighlightCues(assistantSpokenHighlightBuffer);
}

const subtitleChunkTarget = 150;
const subtitleLongBlockLimit = 260;
const subtitleListItemPattern = /^(?:\d{1,3}[.)]|[-*]|\u2022)\s+\S/;
const realtimeSpokenSubtitleInitialDelayMs = 450;
const realtimeSpokenSubtitleMsPerChar = 68;
const realtimeSpokenSubtitleMinGapMs = 500;
const realtimeSpokenSubtitleStopHoldMs = 3600;
const spokenAudioHighlightInitialDelayMs = 450;
// ms per normalized-transcript char. Realtime voices speak at ~65-70 ms per raw char, and
// the cue position is measured on the punctuation-stripped normalized text (fewer chars),
// so this must sit a bit above the raw rate to track real speech. 52 ran the highlight
// noticeably ahead of the voice.
const spokenAudioHighlightMsPerChar = 72;
const spokenAudioHighlightMinDelayMs = 80;
const publicIdValuePattern = String.raw`(?:tt\d{5,}|nm\d{5,}|co\d{5,}|ev\d{5,}|ch\d{5,}|Q\d+)`;
const labeledIdValuePattern = String.raw`(?:${publicIdValuePattern}|[A-Z]{1,8}\d{2,}|[A-Za-z0-9_-]{8,}|\d+)`;
const idLabelPattern = String.raw`(?:ID_[A-Z0-9_]+|(?:imdb|wikidata|tmdb|tvdb|trakt|t2s)_id|(?:IMDb|Wikidata|TMDb|TVDB|Trakt|T2S)(?:\s+(?:ID|identifier|item|record))?|(?:internal|database|entity|movie|film|series|show|season|episode|person|company|network|collection|topic|list|movement|technical|group|death|award|nomination|location)\s+(?:ID|identifier)|(?:ID|identifier))`;

function sanitizeAssistantFeedbackText(text) {
  return String(text || "")
    .replace(new RegExp(String.raw`\s*[\[(]\s*${idLabelPattern}\s*(?:is|=|:|#|-)?\s*${labeledIdValuePattern}\s*[\])]`, "gi"), "")
    .replace(new RegExp(String.raw`\s*[\[(]\s*${publicIdValuePattern}\s*[\])]`, "g"), "")
    .replace(
      new RegExp(String.raw`(^|[\s,;:([{])${idLabelPattern}\s*(?:is|=|:|#|-)?\s*${labeledIdValuePattern}(?=$|[\s,;:.)\]}-])`, "gi"),
      (_match, prefix) => (prefix && !/[,;:([{]/.test(prefix) ? prefix : "")
    )
    .replace(
      new RegExp(String.raw`(^|[\s,;:([{])${publicIdValuePattern}(?=$|[\s,;:.)\]}-])`, "g"),
      (_match, prefix) => (prefix && !/[,;:([{]/.test(prefix) ? prefix : "")
    )
    .replace(/\b(?:and|or)\s+([,.;:!?])/gi, "$1")
    .replace(/\b(?:has|have|with|using|is|are)\s+([,.;:!?])/gi, "$1")
    .replace(/[ \t]+([,.;:!?])/g, "$1")
    .replace(/([([{])\s+|\s+([)\]}])/g, "$1$2")
    .replace(/\s+(-)\s+([,.;:!?])/g, "$2")
    .replace(/([,;:])\s*([,;:.!?])/g, "$2")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// 2026-11-12: a model drew a bar chart in block characters ("femmes ████ 33 · hommes ████") and
// the subtitles showed white boxes. Box drawing, block elements and geometric squares carry no
// words: dropped. Twin of TEXT_CHART_GLYPHS in app/main.py (text path).
const TEXT_CHART_GLYPHS = /[─-◿⬛⬜\u{1f7e5}-\u{1f7eb}]/gu;

function normalizeSubtitleText(text) {
  const clean = String(text || "")
    .replace(TEXT_CHART_GLYPHS, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!clean) {
    return "";
  }

  return clean
    .replace(/([^\n])\s+((?:\d{1,3}[.)])\s+\S)/g, "$1\n$2")
    .replace(/([.!?]"?)\s+((?:[-*]|\u2022)\s+\S)/g, "$1\n$2");
}

function isSubtitleListItem(text) {
  return subtitleListItemPattern.test(text.trim());
}

function splitSubtitleBlocks(text) {
  const clean = normalizeSubtitleText(text);
  if (!clean) {
    return [];
  }

  const blocks = [];
  let paragraphLines = [];
  let activeListIndex = -1;
  let previousWasBlank = false;

  function flushParagraph() {
    if (!paragraphLines.length) {
      return;
    }
    blocks.push(paragraphLines.join(" "));
    paragraphLines = [];
  }

  for (const rawLine of clean.split("\n")) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      activeListIndex = -1;
      previousWasBlank = true;
      continue;
    }

    if (isSubtitleListItem(line)) {
      flushParagraph();
      blocks.push(line);
      activeListIndex = blocks.length - 1;
      previousWasBlank = false;
      continue;
    }

    if (activeListIndex >= 0 && !previousWasBlank) {
      blocks[activeListIndex] = `${blocks[activeListIndex]} ${line}`;
    } else {
      paragraphLines.push(line);
      activeListIndex = -1;
    }
    previousWasBlank = false;
  }

  flushParagraph();
  return blocks;
}

function splitLongSubtitleBlock(block) {
  if (block.length <= subtitleLongBlockLimit) {
    return [block];
  }

  const listMatch = block.match(/^((?:\d{1,3}[.)]|[-*]|\u2022)\s+)(.+)$/);
  if (listMatch) {
    const [, marker, body] = listMatch;
    return splitLongSubtitleBlock(body).map((part, index) => (
      index === 0 ? `${marker}${part}` : part
    ));
  }

  const chunks = [];
  const sentences = block.match(/[^.!?]+[.!?]+(?:["')\]]+)?|[^.!?]+$/g) || [block];
  let current = "";
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) {
      continue;
    }
    const next = `${current} ${trimmed}`.trim();
    if (next.length <= subtitleChunkTarget) {
      current = next;
      continue;
    }
    if (current) {
      chunks.push(current);
    }
    if (trimmed.length <= subtitleLongBlockLimit) {
      current = trimmed;
      continue;
    }
    for (let index = 0; index < trimmed.length; index += subtitleChunkTarget) {
      chunks.push(trimmed.slice(index, index + subtitleChunkTarget).trim());
    }
    current = "";
  }
  if (current) {
    chunks.push(current);
  }
  return chunks;
}

function splitSubtitleText(text) {
  const blocks = splitSubtitleBlocks(text);
  const chunks = [];
  let current = "";
  let currentIsList = false;

  for (const block of blocks) {
    for (const part of splitLongSubtitleBlock(block)) {
      const partIsList = isSubtitleListItem(part);
      if (partIsList) {
        if (current) {
          chunks.push(current);
          current = "";
        }
        chunks.push(part);
        currentIsList = false;
        continue;
      }

      if (current && currentIsList !== partIsList) {
        chunks.push(current);
        current = "";
      }

      const separator = " ";
      const next = current ? `${current}${separator}${part}` : part;
      if (current && next.length > subtitleChunkTarget) {
        chunks.push(current);
        current = part;
      } else {
        current = next;
      }
      currentIsList = partIsList;
    }
  }

  if (current) {
    chunks.push(current);
  }
  return chunks;
}

// ---------------------------------------------------------------------------------------
// VOICE-AGENT-121: persona badge. The character only existed in the prompt; nothing on screen
// said who was talking, so a persona switch was invisible (including on camera). The portrait
// is bound to the ASSISTANT'S AUDIO, not to the captions: spoken subtitles default to off
// (ENABLE_SPOKEN_SUBTITLES=false), so tying the badge to them would leave it invisible in
// normal use. Everything here is decorative and fails silently: a missing portrait, an
// unreachable /souls, a persona with no avatar must never cost a session.
// ---------------------------------------------------------------------------------------
const personaBadgeFadeOutDelayMs = 1000;
let activePersona = null;
let personaBadgeHideTimer = null;

async function loadActivePersona() {
  if (!personaBadge || !personaBadgeImage) {
    return;
  }
  try {
    const response = await fetch(appUrl("souls"));
    if (!response.ok) {
      return;
    }
    const body = await response.json();
    const souls = Array.isArray(body.souls) ? body.souls : [];
    // Without ?soul= the active persona is the server's AGENT_SOUL, which the browser cannot
    // guess: `body.default` carries the RESOLVED slug, not the literal "default"
    // (VOICE-AGENT-118). Deducing "no parameter, therefore default" would show the wrong face
    // on any deployment that sets AGENT_SOUL.
    languageDefaultSoulAllowed = (body.default || "default") === "default";
    const wanted = soulPreference() || body.default;
    const match =
      souls.find((soul) => soul.slug === wanted) ||
      souls.find((soul) => soul.slug === body.default);
    personaServerDefault = body.default || "default";
    renderPersonaPicker(souls, match ? match.slug : "");
    if (!match || !match.avatar) {
      return;
    }
    setActivePersona(match);
    clientLog("persona_badge_ready", { soul: match.slug, voice: match.voice || "" });
  } catch (error) {
    log("persona badge unavailable", error.message);
  }
}

function setActivePersona(persona) {
  activePersona = persona;
  if (personaBadgeImage && persona.avatar) {
    personaBadgeImage.src = appUrl(persona.avatar);
  }
}

// ---------------------------------------------------------------------------------------
// VOICE-AGENT-215: persona picker in Settings. The portraits, one click to switch, and
// the persona's recorded intro played in its own voice. The choice is stored on this device
// (PERSONA_STORAGE_KEY) and wins over ?soul= and AGENT_SOUL. A Realtime session keeps the
// persona and voice it was opened with, so a switch during a session applies to the next one;
// typed questions pick it up immediately (they send soulPreference() on every request).
// ---------------------------------------------------------------------------------------
const personaSetting = document.querySelector("#personaSetting");
const personaPicker = document.querySelector("#personaPicker");
const personaPickerHint = document.querySelector("#personaPickerHint");
let personaCatalog = [];
let personaIntroAudio = null;

function personaDisplayName(persona) {
  if (browserLanguage() === "fr" && PERSONA_NAMES_FR[persona.slug]) return PERSONA_NAMES_FR[persona.slug];
  // Labels carry a note for the reader of /souls ("Chatterbox (test persona)"): not for a button.
  return String(persona.label || persona.slug).replace(/\s*\(.*\)\s*$/, "");
}

// The server's labels are in English.
const PERSONA_NAMES_FR = {
  default: "Complice de cinéma",
  chatterbox: "Moulin à paroles",
  "companion-fr": "Complice de cinéma, en français",
  "french-brise": "Cinéma français, Brise",
  "french-sillage": "Cinéma français, Sillage",
  scholar: "Esprit érudit",
  "video-store": "Vendeur de vidéoclub",
};

// On a button of a message in the persona's own language. "French cinema, Brise" in Settings: here
// everything around already says French.
function personaOfferLabel(persona) {
  return persona.slug === FRENCH_DEFAULT_SOUL ? "Tout le cinéma" : personaDisplayName(persona).split(",").pop().trim();
}

function renderPersonaPicker(souls, activeSlug) {
  if (!personaSetting || !personaPicker) {
    return;
  }
  personaCatalog = souls.filter((soul) => soul.avatar);
  if (personaCatalog.length < 2) {
    personaSetting.hidden = true;
    return;
  }
  personaPicker.replaceChildren(
    ...personaCatalog.map((persona) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "personaChoice";
      button.dataset.soul = persona.slug;
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", persona.slug === activeSlug ? "true" : "false");
      const image = document.createElement("img");
      image.src = appUrl(persona.avatar);
      image.alt = "";
      image.loading = "lazy";
      const name = document.createElement("span");
      name.textContent = personaDisplayName(persona);
      button.append(image, name);
      button.addEventListener("click", () => choosePersona(persona.slug));
      return button;
    })
  );
  personaSetting.hidden = false;
}

// Shared by the picker and by the persona offer: the choice is saved and shown the same way.
function applyPersonaChoice(persona) {
  rememberPersonaOfLanguage(activePersona);
  rememberPersonaOfLanguage(persona);
  storeSoulPreference(persona.slug);
  setActivePersona(persona);
  for (const button of personaPicker.querySelectorAll(".personaChoice")) {
    button.setAttribute("aria-checked", button.dataset.soul === persona.slug ? "true" : "false");
  }
}

function choosePersona(slug) {
  const persona = personaCatalog.find((soul) => soul.slug === slug);
  if (!persona) {
    return;
  }
  applyPersonaChoice(persona);
  if (personaPickerHint) {
    personaPickerHint.textContent = sessionRunning
      ? pageText(`${personaDisplayName(persona)} answers from your next session.`,
        `${personaDisplayName(persona)} vous répondra à la prochaine conversation.`)
      : pageText(`${personaDisplayName(persona)} answers you. Saved on this device.`,
        `${personaDisplayName(persona)} vous répond désormais. Enregistré sur cet appareil.`);
  }
  playPersonaIntro(persona);
  clientLog("persona_selected", { soul: slug, voice: persona.voice || "", session_running: sessionRunning });
}

function stopPersonaIntro() {
  personaIntroAudio?.pause();
  personaIntroAudio = null;
}

function playPersonaIntro(persona) {
  stopPersonaIntro();
  // Never over a live conversation: the intro would talk over the assistant and leak into the mic.
  if (!persona.intro_audio || sessionRunning) {
    return;
  }
  personaIntroAudio = new Audio(appUrl(persona.intro_audio));
  personaIntroAudio.play().catch((error) => log("persona intro unavailable", error.message));
}

// ---------------------------------------------------------------------------------------
// App messages (2026-12-24): what the app has to tell the user, with a call to action. Any part
// of the page hands one to enqueueAppMessage(); they are shown one at a time, highest priority
// first, at the bottom of the window, without stopping the conversation. The persona offer below
// was the first user; the tips for a newcomer, further down, have the lowest priority.
//
// A message: {
//   id          stable name, also its key for "already shown" and in the log
//   priority    one of APP_MESSAGE_PRIORITY (a strictly higher one takes the place of the one on
//               screen, which goes back in the queue)
//   lang, title, text, dismissLabel
//   actions     [{ id, label, image?, run() }], one button each
//   oncePer     "conversation" (default) or "device"
//   expiresMs   how long it may wait in the queue before it is out of date
//   durationMs  how long it stays on screen when nobody touches it
//   isEligible  checked again right before showing; false drops the message
//   onClosed(reason)  after it has been closed by an action, a refusal or the clock
//   open()      draws the message itself instead of the box at the bottom (the welcome dialog);
//               whoever draws it calls closeAppMessage()
// }
// ---------------------------------------------------------------------------------------
const APP_MESSAGE_PRIORITY = { welcome: 200, notice: 100, recommendation: 50, tip: 10 };
const APP_MESSAGE_DURATION_MS = 15000;
const APP_MESSAGE_RESUME_MS = 5000;  // left on screen once the pointer or the focus has gone
const APP_MESSAGE_GAP_MS = 2000;     // pause between two messages
const APP_MESSAGE_RETRY_MS = 1000;   // something else owns the screen: look again
const APP_MESSAGE_EXPIRES_MS = 60000;
const APP_MESSAGE_STORAGE_KEY = "voiceAgent.appMessagesSeen";
let appMessageQueue = [];
let appMessageShown = null;
let appMessageCloseTimer = null;
let appMessagePumpTimer = null;
let appMessageNextAt = 0;
let appMessageSerial = 0;
const appMessagesSeen = new Set();  // ids closed in this conversation

function appMessagesSeenOnDevice() {
  try {
    const ids = JSON.parse(window.localStorage.getItem(APP_MESSAGE_STORAGE_KEY) || "[]");
    return Array.isArray(ids) ? ids : [];
  } catch (_error) {
    return [];
  }
}

function enqueueAppMessage(message) {
  if (appMessageShown?.id === message.id || appMessagesSeen.has(message.id)
    || (message.oncePer === "device" && appMessagesSeenOnDevice().includes(message.id))) {
    return false;
  }
  appMessageQueue = appMessageQueue.filter((queued) => queued.id !== message.id);
  appMessageQueue.push({
    ...message,
    serial: ++appMessageSerial,
    expiresAt: Date.now() + (message.expiresMs ?? APP_MESSAGE_EXPIRES_MS),
  });
  pumpAppMessages();
  return true;
}

function pumpAppMessages() {
  clearTimeout(appMessagePumpTimer);
  const now = Date.now();
  appMessageQueue = appMessageQueue
    .filter((message) => message.expiresAt > now && (!message.isEligible || message.isEligible()))
    .sort((a, b) => b.priority - a.priority || a.serial - b.serial);
  const next = appMessageQueue[0];
  // Nothing waiting, or nothing more important than what is on screen: closing it pumps again.
  if (!next || (appMessageShown && next.priority <= appMessageShown.priority)) {
    return;
  }
  if (appMessageSurfaceBusy() || (!appMessageShown && now < appMessageNextAt)) {
    appMessagePumpTimer = window.setTimeout(pumpAppMessages, APP_MESSAGE_RETRY_MS);
    return;
  }
  appMessageQueue.shift();
  if (appMessageShown) appMessageQueue.push(appMessageShown);
  appMessageShown = next;
  renderAppMessage(next);
  armAppMessageClose(next.durationMs ?? APP_MESSAGE_DURATION_MS);
  clientLog("app_message_shown", { id: next.id, priority: next.priority });
}

function armAppMessageClose(delayMs) {
  clearTimeout(appMessageCloseTimer);
  // Infinity: stays until the user closes it (setTimeout would read it as 0).
  if (Number.isFinite(delayMs)) appMessageCloseTimer = window.setTimeout(() => closeAppMessage("timeout"), delayMs);
}

// Closed by an action, a refusal or the clock: in all three cases the user has had the message.
function closeAppMessage(reason) {
  const message = appMessageShown;
  if (!message) return;
  clearTimeout(appMessageCloseTimer);
  appMessageShown = null;
  appMessagesSeen.add(message.id);
  if (message.oncePer === "device") {
    try {
      window.localStorage.setItem(APP_MESSAGE_STORAGE_KEY,
        JSON.stringify([...new Set([...appMessagesSeenOnDevice(), message.id])]));
    } catch (_error) {
      // Blocked storage: the message may come back on the next page load.
    }
  }
  hideAppMessage();
  clientLog("app_message_closed", { id: message.id, reason });
  message.onClosed?.(reason);
  appMessageNextAt = Date.now() + APP_MESSAGE_GAP_MS;
  pumpAppMessages();
}

// The reason for the message has gone: taken away without counting as seen.
function withdrawAppMessage(id) {
  appMessageQueue = appMessageQueue.filter((message) => message.id !== id);
  if (appMessageShown?.id !== id) return;
  clearTimeout(appMessageCloseTimer);
  appMessageShown = null;
  hideAppMessage();
  clientLog("app_message_closed", { id, reason: "withdrawn" });
  pumpAppMessages();
}

function resetAppMessages() {
  clearTimeout(appMessageCloseTimer);
  clearTimeout(appMessagePumpTimer);
  appMessageQueue = [];
  appMessageShown = null;
  appMessageNextAt = 0;
  appMessagesSeen.clear();
  hideAppMessage();
}

// End of the message queue; the drawing of a message follows.

// Another surface owns the screen or the user's attention.
function appMessageSurfaceBusy() {
  return !appMessageElement || videoModalOpen || isFullscreenImageViewerOpen() || isLookPreviewOpen()
    || isLaunchSplashActive() || Boolean(appMenuDrawer && !appMenuDrawer.hidden)
    || Boolean(openAIKeyDialog?.open) || Boolean(welcomeDialog?.open) || document.body.classList.contains("cinemaMode");
}

function hideAppMessage() {
  if (!appMessageElement) return;
  appMessageElement.hidden = true;
  appMessageElement.replaceChildren();
  document.documentElement.style.removeProperty("--appMessageLift");
}

function measureAppMessage() {
  if (!appMessageElement || appMessageElement.hidden) return;
  document.documentElement.style.setProperty("--appMessageLift", `${appMessageElement.offsetHeight + 12}px`);
}

function renderAppMessage(message) {
  if (message.open) {
    message.open();
    return;
  }
  const text = document.createElement("div");
  text.className = "appMessageText";
  const title = document.createElement("p");
  title.className = "appMessageTitle";
  title.textContent = message.title;
  text.append(title);
  if (message.text) {
    const body = document.createElement("p");
    body.className = "appMessageBody";
    body.textContent = message.text;
    text.append(body);
  }
  const actions = document.createElement("div");
  actions.className = "appMessageActions";
  for (const action of message.actions || []) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.action = action.id;
    if (action.image) {
      button.className = "hasImage";
      const image = document.createElement("img");
      image.src = action.image;
      image.alt = "";
      button.append(image);
    }
    button.append(action.label);
    button.addEventListener("click", () => {
      clientLog("app_message_action", { id: message.id, action: action.id });
      closeAppMessage("action");
      action.run();
    });
    actions.append(button);
  }
  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.className = "appMessageDismiss";
  dismiss.textContent = message.dismissLabel || "No thanks";
  dismiss.addEventListener("click", () => closeAppMessage("dismissed"));
  actions.append(dismiss);
  appMessageElement.lang = message.lang || "en";
  appMessageElement.setAttribute("aria-label", message.title);
  appMessageElement.replaceChildren(text, actions);
  appMessageElement.hidden = false;
  measureAppMessage();
}

function setupAppMessages() {
  if (!appMessageElement) return;
  // The clock stops while the user is on the message: it must not vanish under the pointer.
  for (const type of ["pointerenter", "focusin"]) {
    appMessageElement.addEventListener(type, () => clearTimeout(appMessageCloseTimer));
  }
  for (const type of ["pointerleave", "focusout"]) {
    appMessageElement.addEventListener(type, () => {
      if (appMessageShown) armAppMessageClose(APP_MESSAGE_RESUME_MS);
    });
  }
  window.addEventListener("resize", measureAppMessage);
}

// ---------------------------------------------------------------------------------------
// Persona offer (VOICE-AGENT-286): someone who speaks French to an English persona, or the
// reverse, is offered the personas of their language, one click away. A Live session keeps the
// voice it was opened with, so the switch reopens it, and carries the exchanges over.
// ---------------------------------------------------------------------------------------
const LAST_PERSONA_STORAGE_KEY = "voiceAgent.lastPersona.";  // + language
const PERSONA_SWITCH_TOOL_WAIT_MS = 20000;
let personaServerDefault = "default";
let personaSwitchPending = null;
let personaSwitchTimer = null;
let personaHandover = null;

// "fr", "en", or null when the words do not say. detectUiLanguageFromText() cannot serve here: its
// "en" only means "no French found", and "Tell me about Le Fabuleux Destin d'Amelie Poulain" is
// French to it, because of the title. What counts is how the person talks: two different words of
// the conversation, one of them in the first four, where a quoted title rarely stands.
function utteranceLanguage(text) {
  const words = foldLanguageText(text).match(/[a-z]+/g) || [];
  if (words.length < 4) return null;
  const evidence = (list) => {
    const known = new Set(list || []);
    return {
      total: new Set(words.filter((word) => known.has(word))).size,
      opening: words.slice(0, 4).filter((word) => known.has(word)).length,
    };
  };
  const french = evidence(LEXICONS.conversation_words_fr);
  const english = evidence(LEXICONS.conversation_words_en);
  if (french.total >= 2 && french.opening > english.opening) return "fr";
  if (english.total >= 2 && english.opening > french.opening) return "en";
  return null;
}

// Who is talking now: a running session keeps its persona even after a new choice in Settings.
function conversationPersona() {
  return (sessionRunning && liveSessionReady && personaCatalog.find((soul) => soul.slug === realtimeSessionSoul))
    || activePersona;
}

// Two at most: all of them when there are two, else the last one used on this device and the
// generalist of that language.
function personasToOffer(language) {
  const candidates = personaCatalog.filter((soul) => soul.language === language);
  if (candidates.length <= 2) return candidates;
  let last = null;
  try {
    last = window.localStorage.getItem(LAST_PERSONA_STORAGE_KEY + language);
  } catch (_error) {
    // Blocked storage: the default alone.
  }
  const slugs = [...new Set([last, ...(language === "fr" ? [FRENCH_DEFAULT_SOUL] : [personaServerDefault, "default"])])];
  return slugs.map((slug) => candidates.find((soul) => soul.slug === slug)).filter(Boolean).slice(0, 2);
}

function rememberPersonaOfLanguage(persona) {
  if (!persona?.language) return;
  try {
    window.localStorage.setItem(LAST_PERSONA_STORAGE_KEY + persona.language, persona.slug);
  } catch (_error) {
    // Only used to order the offer.
  }
}

function considerPersonaOffer(text) {
  const language = utteranceLanguage(text);
  const current = conversationPersona();
  if (!language || !current?.language) return;
  if (language === current.language) {
    // Back to the persona's own language: the offer has lost its reason.
    withdrawAppMessage(`persona-offer-${language === "fr" ? "en" : "fr"}`);
    return;
  }
  const personas = personasToOffer(language);
  if (!personas.length) return;
  const french = language === "fr";
  enqueueAppMessage({
    id: `persona-offer-${language}`,
    priority: APP_MESSAGE_PRIORITY.recommendation,
    lang: language,
    title: french ? "Continuer en français ?" : "Continue in English?",
    text: french
      ? "Avec une voix française."
      : "With an English-speaking voice.",
    dismissLabel: french ? "Non merci" : "No thanks",
    isEligible: () => conversationPersona()?.language !== language,
    actions: personas.map((persona) => ({
      id: persona.slug,
      label: personaOfferLabel(persona),
      image: appUrl(persona.avatar),
      run: () => switchConversationPersona(persona),
    })),
  });
}

function switchConversationPersona(persona) {
  const from = conversationPersona();
  applyPersonaChoice(persona);
  activeUiLanguage = persona.language;
  clientLog("persona_switched", { from: from?.slug || "", to: persona.slug, session_running: sessionRunning });
  // No session: the next one opens with the new persona.
  if (!sessionRunning || manuallyStopped) return;
  personaSwitchPending = { persona, since: Date.now(), reopened: false };
  setStatus("Switching voice", "live");
  advancePersonaSwitch();
}

function advancePersonaSwitch() {
  clearTimeout(personaSwitchTimer);
  const pending = personaSwitchPending;
  if (!pending) return;
  if (!sessionRunning || manuallyStopped) {
    personaSwitchPending = null;
    return;
  }
  // A session still opening is left to finish: closing its peer under start() makes start() fail,
  // and its error handler would then tear down the new session. session.started calls back here.
  if (!liveSessionReady) return;
  // A search in flight belongs to the old session: its answer would reach a session that never
  // asked for it. Let it land first, it is also what the new persona will talk about.
  if (toolCallsInFlight > 0 && Date.now() - pending.since < PERSONA_SWITCH_TOOL_WAIT_MS) {
    personaSwitchTimer = window.setTimeout(advancePersonaSwitch, 250);
    return;
  }
  pending.reopened = true;
  const busy = liveBackendBusy();
  const typed = liveTypedTurnPending;
  clearReconnectTimer();
  pendingReconnectResume = null;
  cleanupConnection();
  const lastSpoken = retainedContext.filter((item) => item.type !== "tool").pop();
  personaHandover = {
    language: pending.persona.language,
    question: busy || lastSpoken?.type === "user" ? lastUserTranscript : "",
    typed,
  };
  start({ reconnecting: true, textOnly: !userMicrophoneOpen }).catch((error) => {
    clientLog("reconnect_failed", { name: error.name, message: error.message }, "error");
    clearPersonaSwitch();
    cleanupConnection();
    setStatus("Disconnected", "error");
    setSessionRunning(false);
  });
}

function clearPersonaSwitch() {
  clearTimeout(personaSwitchTimer);
  personaSwitchPending = null;
  personaHandover = null;
}

// First words of the new persona, once the past exchanges are in its context: the answer it was
// switched in the middle of, or one sentence to say it has taken over.
function deliverPersonaHandover() {
  const { language, question, typed } = personaHandover;
  personaHandover = null;
  const name = language === "fr" ? "French" : "English";
  if (question) {
    liveTypedTurnPending = typed;
    // Without this the voice goes on in the language of the exchanges it has just been given:
    // an English persona taking over from a French one opened with "J'ouvre l'oeil".
    sendEvent({
      type: "session.thinking.append",
      delegation_id: null,
      event_id: `persona_language_${Date.now()}`,
      content: `The caller now speaks ${name} and has just chosen you for that. From here on, say everything in ${name}, `
        + "including short remarks while a search runs.",
    });
    sendEvent({
      type: "response.item.create",
      item: {
        type: "message",
        role: "user",
        content: [{ type: "input_text", text: `Answer in ${name} my last request: ${question}\n`
          + "If the retained tool results above already answer it, use them without searching again: they are on screen." }],
      },
    });
    sendEvent({ type: "response.create" });
    return;
  }
  sendEvent({
    type: "session.commentary.append",
    delegation_id: null,
    event_id: `persona_handover_${Date.now()}`,
    content: `The caller has just chosen you to continue this conversation in ${name}. Say in ${name}, in one short `
      + "sentence, that you are taking over, then wait. Do not repeat the previous answer and do not start any task.",
  });
}

// ---------------------------------------------------------------------------------------
// Example questions of the welcome and of the tips. Each must be one the server lists in
// GET /tool/samples: on the demo that list holds only questions the search API answers from its
// cache, so an example never makes the visitor pay for a new SQL generation. Never write an example
// question into the page without passing through exampleQuestionsAmong(): the text must be the
// evaluation's, to the letter, or the cache does not find it.
// ---------------------------------------------------------------------------------------
const exampleQuestions = new Map();      // language -> questions listed by the server
const exampleQuestionLoads = new Map();  // language -> request in flight or done

function loadExampleQuestions(language) {
  if (!exampleQuestionLoads.has(language)) {
    const url = new URL(appUrl("tool/samples"));
    url.searchParams.set("ui_language", language);
    url.searchParams.set("set", "showcase");
    url.searchParams.set("simulate", "false");
    exampleQuestionLoads.set(language, fetch(url.toString())
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`))))
      .then((data) => {
        exampleQuestions.set(language, flattenSampleTree(data.categories).map((sample) => sample.question).filter(Boolean));
      })
      .catch((error) => {
        exampleQuestionLoads.delete(language);  // tried again at the next need
        log("example questions load error", error.message);
      }));
  }
  return exampleQuestionLoads.get(language);
}

// The preferred questions the server lists, completed with other short ones when `count` is not
// reached. Empty when the list could not be read: no example rather than one out of the cache.
function exampleQuestionsAmong(language, preferred, count = 0) {
  const listed = exampleQuestions.get(language) || [];
  const kept = preferred.filter((question) => listed.includes(question));
  const others = listed.filter((question) => !kept.includes(question) && question.length <= 60);
  return kept.concat(others.slice(0, Math.max(0, count - kept.length)));
}

// ---------------------------------------------------------------------------------------
// Tips for a newcomer (VOICE-AGENT-287): after an answer, once everybody is silent, one thing the
// app can do and this user has not found yet, with a button that does it. At most one per answer,
// TIP_MAX_PER_CONVERSATION per conversation, each once per device, and none for what the user has
// already done alone (learnTip). Two refusals in a row switch the tips off on this device; Settings
// switches them back on.
// ---------------------------------------------------------------------------------------
const TIP_SETTING_STORAGE_KEY = "voiceAgent.tips";            // "0": off
const TIP_LEARNED_STORAGE_KEY = "voiceAgent.tipsLearned";     // what the user already knows how to do
const TIP_REFUSALS_STORAGE_KEY = "voiceAgent.tipRefusals";    // refusals in a row
const TIP_MAX_PER_CONVERSATION = 2;
const TIP_MAX_REFUSALS = 2;
// The end of an answer is only known LIVE_TRANSCRIPT_QUIET_MS (2.8 s) after its last word: with this
// the tip comes about five seconds after the voice has stopped.
const TIP_QUIET_MS = 2000;
const TIP_GIVE_UP_MS = 30000;
// From the form that says the most to the one that says the least: the first one offered by the chips.
const TIP_VIEW_ORDER = ["map", "timeline", "ranked-bars", "histogram", "scatter", "hierarchy", "compare-cards",
  "share-bar", "trend-columns", "flag-list", "sequence-strip", "chain", "cover-flow", "table", "card-grid", "value-cards"];
let tipTimer = null;
let tipConversation = newTipConversation();

function newTipConversation() {
  return { questions: 0, typed: 0, shown: 0, views: 0, entities: [], considered: 0 };
}

function tipStorage(key, value) {
  try {
    if (value === undefined) return window.localStorage.getItem(key);
    window.localStorage.setItem(key, value);
  } catch (_error) {
    // Blocked storage: what is learned lasts for the page only, through tipsLearned.
  }
  return null;
}

const tipsLearned = new Set((tipStorage(TIP_LEARNED_STORAGE_KEY) || "").split(",").filter(Boolean));

function tipsEnabled() {
  return tipStorage(TIP_SETTING_STORAGE_KEY) !== "0";
}

function setTipsEnabled(enabled) {
  tipStorage(TIP_SETTING_STORAGE_KEY, enabled ? "1" : "0");
  tipStorage(TIP_REFUSALS_STORAGE_KEY, "0");
  const toggle = document.querySelector("#tipsToggle");
  if (toggle) toggle.checked = enabled;
  clientLog("tips_setting", { enabled });
}

function setupTipsSetting() {
  const toggle = document.querySelector("#tipsToggle");
  if (!toggle) return;
  toggle.checked = tipsEnabled();
  toggle.addEventListener("change", () => setTipsEnabled(toggle.checked));
}

function learnTip(name) {
  if (tipsLearned.has(name)) return;
  tipsLearned.add(name);
  tipStorage(TIP_LEARNED_STORAGE_KEY, [...tipsLearned].join(","));
  withdrawAppMessage(`tip-${name}`);
}

function resetTips() {
  clearTimeout(tipTimer);
  tipConversation = newTipConversation();
}

// The rows of a list of films or series on screen, else an empty list.
function tipListOnScreen() {
  if (resultsPanel.hidden || !t2sView?.body?.isConnected) return [];
  if (!["movie", "serie"].includes(t2sView.upstream?.result_entity)) return [];
  return t2sView.rows.length >= 2 ? t2sView.rows : [];
}

function noteTipQuestion({ spoken = false } = {}) {
  clearTimeout(tipTimer);
  // The conversation has moved on: a tip about the previous answer goes with it.
  if (appMessageShown?.id.startsWith("tip-")) closeAppMessage("next_question");
  if (spoken) learnTip("voice");
  else tipConversation.typed += 1;
  tipConversation.questions += 1;
  void loadExampleQuestions(activeUiLanguage);  // for the tip that suggests a question
}

function noteTipSearch(upstream) {
  const entity = String(upstream?.result_entity || "");
  tipConversation.entities.push(entity);
  if (text2SqlChipOptions(upstream).length) tipConversation.views += 1;
  const extracted = Object.keys(upstream?.entity_extraction || {});
  if (["award", "nomination"].includes(entity) || extracted.some((key) => /^(award|nomination)/i.test(key))) learnTip("awards");
}

// The agent has finished a sentence. The tip waits for the silence that follows the answer.
function noteTipAnswer() {
  if (tipConversation.considered === tipConversation.questions) return;
  clearTimeout(tipTimer);
  const giveUpAt = Date.now() + TIP_GIVE_UP_MS;
  const consider = () => {
    if (!tipMomentIsQuiet()) {
      if (Date.now() < giveUpAt) tipTimer = window.setTimeout(consider, 1000);
      return;
    }
    tipConversation.considered = tipConversation.questions;
    offerTip();
  };
  tipTimer = window.setTimeout(consider, TIP_QUIET_MS);
}

function tipMomentIsQuiet() {
  return !liveBackendBusy() && !liveAgentSpeaking() && !liveInputTranscript && !textChatInFlight
    && !personaSwitchPending && !questionInput.value.trim();
}

function tipCandidates(french) {
  const rows = tipListOnScreen();
  const view = rows.length ? t2sView : null;
  const chips = t2sView?.body?.isConnected && !resultsPanel.hidden ? t2sView.chips : [];
  const otherView = TIP_VIEW_ORDER.find((rep) => chips.includes(rep) && rep !== t2sView.rep);
  const first = rows[0]?.data || rows[0];
  const ask = (question) => ({ label: question, asks: true, run: () => runShowcaseQuestion(question) });
  const say = (fr, en) => (french ? fr : en);
  // No tip builds a question from the search on screen ("...: which one is the oldest?"): such a
  // question is never in the cache.
  const [award] = exampleQuestionsAmong(french ? "fr" : "en",
    [say("Qui a remporté l'Oscar de la meilleure actrice en 1982 ?", "Who won the Academy Award for Best Actress in 1982?")]);
  return [
    {
      name: "card",
      when: Boolean(view && [...T2S_GRID_REPRESENTATIONS, "cover-flow"].includes(view.rep) && detailRequestFromRecord(first)),
      title: say("Chaque affiche s'ouvre", "Every poster opens"),
      text: say("Touchez-la pour voir la fiche, ou demandez-la à voix haute.", "Tap it for the full page, or ask for it out loud."),
      action: { label: say("Ouvrir la première", "Open the first one"), run: () => showRecordDetail(first).catch((error) => log("tip card error", error.message)) },
    },
    {
      name: "view",
      when: Boolean(otherView) && tipConversation.views >= 2,
      title: say("Ce résultat existe sous d'autres formes", "This result has other forms"),
      text: say("Choisissez-en une avec les boutons au-dessus, ou demandez-la-moi.",
        "Pick one with the buttons above it, or just ask me for it."),
      action: {
        label: text2SqlRepresentationLabel(otherView, french ? "fr" : "en"),
        run: () => { learnTip("view"); switchText2SqlRepresentation(otherView); },
      },
    },
    {
      name: "awards",
      when: Boolean(award) && tipConversation.questions >= 3 && tipConversation.entities.length > 0
        && tipConversation.entities.every((entity) => ["movie", "serie", "person"].includes(entity)),
      title: say("Je connais aussi les récompenses", "I know the awards too"),
      text: say("Palmes, Oscars, César : demandez qui les a gagnés.", "Palme d'Or, Oscars, César: ask who won them."),
      action: ask(award),
    },
    {
      name: "voice",
      when: tipConversation.typed >= 3 && !(sessionRunning && userMicrophoneOpen) && !realtimeUnavailableReason(),
      title: say("Vous pouvez aussi me parler", "You can also talk to me"),
      text: say("Posez vos questions à voix haute, et interrompez-moi quand vous voulez.",
        "Ask your questions out loud, and interrupt me whenever you like."),
      action: {
        label: say("Ouvrir le micro", "Open the microphone"),
        run: () => { if (!(sessionRunning && userMicrophoneOpen)) toggleMicrophone(); },
      },
    },
  ];
}

function offerTip() {
  if (!tipsEnabled() || tipConversation.shown >= TIP_MAX_PER_CONVERSATION) return;
  const french = activeUiLanguage === "fr";
  const seen = appMessagesSeenOnDevice();
  const tip = tipCandidates(french).find(({ name, when }) => when && !tipsLearned.has(name)
    && !seen.includes(`tip-${name}`) && !appMessagesSeen.has(`tip-${name}`));
  if (!tip) return;
  // In the demo a question is paid by the visitor: the button says so, as the welcome does.
  const usd = (spokenQuestionUsd ?? WELCOME_SPOKEN_QUESTION_USD).toFixed(2);
  const price = !BYOK_REQUIRED || !tip.action.asks ? ""
    : french ? ` Environ ${usd.replace(".", ",")} $ sur votre clé.` : ` About $${usd} on your key.`;
  const question = tipConversation.questions;
  enqueueAppMessage({
    id: `tip-${tip.name}`,
    priority: APP_MESSAGE_PRIORITY.tip,
    lang: french ? "fr" : "en",
    title: tip.title,
    text: tip.text + price,
    dismissLabel: french ? "Non merci" : "No thanks",
    oncePer: "device",
    expiresMs: 10000,
    // It speaks of the answer on screen: not after the next question, nor over a voice.
    isEligible: () => tipsEnabled() && tipConversation.questions === question && tipMomentIsQuiet(),
    actions: [{ id: tip.name, label: tip.action.label, run: tip.action.run }],
    onClosed: noteTipClosed,
  });
}

function noteTipClosed(reason) {
  tipConversation.shown += 1;
  if (reason === "action") tipStorage(TIP_REFUSALS_STORAGE_KEY, "0");
  if (reason !== "dismissed") return;
  const refusals = Number(tipStorage(TIP_REFUSALS_STORAGE_KEY) || 0) + 1;
  tipStorage(TIP_REFUSALS_STORAGE_KEY, String(refusals));
  if (refusals >= TIP_MAX_REFUSALS) setTipsEnabled(false);
}

// ---------------------------------------------------------------------------------------
// Welcome of a first visit (VOICE-AGENT-288, 2026-12-24): what the app does, the OpenAI key where
// the visitor brings one, the first question. It goes through the app messages, at the highest
// priority and once per device, but as a dialog in the middle of the page: a key is typed in it.
// Closing it at any step counts as seen. Nothing here is required: the wall of examples stays
// free, and requireOpenAIKey() asks for the key at the first paid action, as before.
// ---------------------------------------------------------------------------------------
const WELCOME_STEP_STORAGE_KEY = "voiceAgent.welcomeStep";
// Shown when the page cannot compute it, which is the case before there is a key: the total of
// Settings with the default models, measured 2026-12-23 at $0.094.
const WELCOME_SPOKEN_QUESTION_USD = 0.09;
let spokenQuestionUsd = null;
let welcomeSteps = [];
let welcomeStep = "";
let welcomePersonaAsked = false;

function browserLanguage() {
  return normalizeUiLanguage(navigator.languages?.[0] || navigator.language || "en");
}

function welcomeTexts(language, usd) {
  if (language === "fr") {
    const price = usd.toFixed(2).replace(".", ",");
    return {
      introTitle: "Parlez cinéma avec moi",
      introText: "Posez vos questions sur les films, les séries et ceux qui les font, à voix haute ou par écrit. "
        + "Je vous réponds en parlant, et les affiches, les classements et les fiches s'affichent à l'écran.",
      examples: exampleQuestionsAmong("fr", ["Quels acteurs ont joué le Joker ?", "Quels sont les meilleurs films romantiques ?",
        "Quels sont les 10 films Pixar qui ont rapporté le plus d'argent ?"], 3),
      begin: "Commencer",
      look: "Regarder d'abord",
      keyTitle: "Votre clé OpenAI",
      keyText: `Cette démo utilise votre propre compte OpenAI : comptez environ ${price} $ par question parlée. `
        + "Il faut une clé API et un peu de crédit sur ce compte ; un abonnement ChatGPT ne suffit pas.",
      keyGet: "Créer une clé chez OpenAI",
      keyLabel: "Clé API OpenAI",
      keyRemember: "S'en souvenir 30 jours sur cet appareil",
      keyPrivacy: "Votre navigateur garde la clé dans un cookie qu'aucun script de la page ne peut lire. Le serveur de ce site "
        + "la transmet à OpenAI et à l'API de la base de films pour vos seules demandes, sans l'enregistrer. Les réponses vont dans un cache partagé.",
      keyUse: "Utiliser cette clé",
      keyLater: "Plus tard",
      keyNext: "Continuer",
      check: {
        checking: "Vérification de la clé auprès d'OpenAI…",
        empty: "Collez une clé qui commence par sk-.",
        malformed: "Cela ne ressemble pas à une clé OpenAI.",
        refused: "OpenAI a refusé cette clé.",
        failed: "La clé n'a pas pu être vérifiée. Réessayez.",
        missing: (models) => `Clé acceptée, mais ce compte n'a pas accès à : ${models}. La voix ou les réponses peuvent échouer.`,
      },
      askTitle: "Posez votre première question",
      askText: "Ouvrez le micro et dites par exemple :",
      askNoVoice: "Le micro n'est pas disponible dans ce navigateur. Écrivez par exemple :",
      personaText: (english) => "Qui vous répond ? Trois voix françaises : une pour tout le cinéma, et Brise et Sillage, "
        + `spécialistes du cinéma francophone. ${english} a une voix anglophone.`,
      personaLabel: "Qui vous répond",
      mic: "Ouvrir le micro",
      run: "Lancer cet exemple",
      type: "Écrire plutôt",
      deniedTitle: "Le micro est resté fermé",
      deniedText: "Le navigateur n'a pas pu l'ouvrir. Vous pouvez écrire vos questions.",
      deniedAction: "Écrire une question",
      deniedClose: "Fermer",
    };
  }
  return {
    introTitle: "Talk movies with me",
    introText: "Ask about films, series and the people who make them, out loud or in writing. "
      + "I answer by voice, and posters, rankings and details appear on screen.",
    examples: exampleQuestionsAmong("en", ["Which actors have played the Joker?", "What are the best romance movies?",
      "Which 10 Pixar films made the most money?"], 3),
    begin: "Get started",
    look: "Look around first",
    keyTitle: "Your OpenAI key",
    keyText: `This demo runs on your own OpenAI account: count about $${usd.toFixed(2)} per spoken question. `
      + "You need an API key and some credit on that account; a ChatGPT subscription is not enough.",
    keyGet: "Create a key at OpenAI",
    keyLabel: "OpenAI API key",
    keyRemember: "Remember for 30 days on this device",
    keyPrivacy: "Your browser keeps the key in a cookie that no script of the page can read. This site's server passes it "
      + "to OpenAI and to the movie database API for your own requests only, and does not store it. Answers go into a shared cache.",
    keyUse: "Use this key",
    keyLater: "Later",
    keyNext: "Continue",
    check: { ...openAIKeyTexts(), failed: "The key could not be checked. Try again." },
    askTitle: "Ask your first question",
    askText: "Open the microphone and say, for instance:",
    askNoVoice: "The microphone is not available in this browser. Type, for instance:",
    personaText: () => "",
    personaLabel: "Who answers you",
    mic: "Open the microphone",
    run: "Run this example",
    type: "Type instead",
    deniedTitle: "The microphone stayed closed",
    deniedText: "The browser could not open it. You can type your questions.",
    deniedAction: "Type a question",
    deniedClose: "Close",
  };
}

function welcomeStepsNeeded() {
  return BYOK_REQUIRED && !hasOpenAIKey() ? ["intro", "key", "ask"] : ["intro", "ask"];
}

function storeWelcomeStep(step) {
  try {
    if (step) window.localStorage.setItem(WELCOME_STEP_STORAGE_KEY, step);
    else window.localStorage.removeItem(WELCOME_STEP_STORAGE_KEY);
  } catch (_error) {
    // Blocked storage: a reload starts again at the first step.
  }
}

// A visitor sent to OpenAI for a key may find the page reloaded: back to the step they had reached.
function storedWelcomeStep() {
  try {
    return window.localStorage.getItem(WELCOME_STEP_STORAGE_KEY) || "";
  } catch (_error) {
    return "";
  }
}

function openWelcome({ resume = false } = {}) {
  if (!welcomeDialog || welcomeDialog.open) return;
  welcomeSteps = welcomeStepsNeeded();
  welcomePersonaAsked = false;
  const stored = resume ? storedWelcomeStep() : "";
  // The key was the step reached, and there is one now: on to the question.
  const first = stored === "key" && !welcomeSteps.includes("key") ? "ask" : stored;
  welcomeDialog.lang = browserLanguage();
  renderWelcomeStep(welcomeSteps.includes(first) ? first : "intro");
  welcomeDialog.showModal();
  welcomeDialog.querySelector(".welcomeTitle")?.focus({ preventScroll: true });
}

function closeWelcome(reason) {
  if (!welcomeDialog?.open) return;
  welcomeDialog.close();
  welcomeDialog.replaceChildren();  // no key left in a field
  storeWelcomeStep("");
  stopPersonaIntro();
  clientLog("welcome_closed", { step: welcomeStep, reason });
  if (appMessageShown?.id === "welcome") closeAppMessage(reason);
  // Who answers has just been asked: the offer of a French voice would ask it again.
  if (welcomePersonaAsked) appMessagesSeen.add("persona-offer-fr");
}

function welcomeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

// An example is a button: a click closes the welcome and asks the question, which opens the voice
// model (microphone closed) for the answer. Without a key, runShowcaseQuestion() asks for it first,
// then goes on with the question.
function welcomeExample(question, className = "") {
  // No line may start with the question mark: on the label only, the question is sent to the letter.
  const button = welcomeElement("button", `welcomeExample ${className}`.trim(), question.replace(/ (?=[?!:;])/g, "\u00a0"));
  button.type = "button";  // Enter in the form stays with its main button
  button.addEventListener("click", () => {
    closeWelcome("example");
    runShowcaseQuestion(question);
  });
  return button;
}

function welcomeActions(...items) {
  const actions = welcomeElement("div", "welcomeActions");
  items.forEach(([label, run], index) => {
    const button = welcomeElement("button", index ? "isSecondary" : "", label);
    // The first one is the submit button of the step, so Enter in the key field runs it.
    button.type = index ? "button" : "submit";
    if (index) button.addEventListener("click", run);
    actions.append(button);
  });
  return actions;
}

function renderWelcomeStep(step) {
  welcomeStep = step;
  storeWelcomeStep(step);
  clientLog("welcome_step", { step });
  const t = welcomeTexts(browserLanguage(), spokenQuestionUsd ?? WELCOME_SPOKEN_QUESTION_USD);
  const form = welcomeElement("form", "welcomeForm");
  form.noValidate = true;
  const title = welcomeElement("h2", "welcomeTitle", { intro: t.introTitle, key: t.keyTitle, ask: t.askTitle }[step]);
  title.id = "welcomeTitle";
  title.tabIndex = -1;
  form.append(welcomeElement("p", "welcomeProgress", `${welcomeSteps.indexOf(step) + 1} / ${welcomeSteps.length}`), title);
  let submit = () => {};
  if (step === "intro") {
    const examples = welcomeElement("ul", "welcomeExamples");
    examples.append(...t.examples.map((question) => {
      const item = document.createElement("li");
      item.append(welcomeExample(question));
      return item;
    }));
    submit = () => renderWelcomeStep(welcomeSteps[1]);
    form.append(welcomeElement("p", "welcomeText", t.introText), examples,
      welcomeActions([t.begin], [t.look, () => closeWelcome("look_first")]));
  } else if (step === "key") {
    submit = renderWelcomeKey(form, t);
  } else {
    submit = renderWelcomeAsk(form, t);
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    submit();
  });
  welcomeDialog.replaceChildren(form);
  welcomeDialog.scrollTop = 0;
  title.focus({ preventScroll: true });
}

function renderWelcomeKey(form, t) {
  const link = welcomeElement("a", "openaiKeyGet", t.keyGet);
  link.href = OPENAI_KEY_PAGE;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const label = welcomeElement("label", "openaiKeyLabel", t.keyLabel);
  const input = document.createElement("input");
  input.type = "password";
  input.autocomplete = "off";
  input.autocapitalize = "off";
  input.spellcheck = false;
  input.placeholder = "sk-...";
  label.append(input);
  const rememberLabel = welcomeElement("label", "openaiKeyRemember");
  const remember = document.createElement("input");
  remember.type = "checkbox";
  remember.checked = openAIKeyRemembered();
  rememberLabel.append(remember, t.keyRemember);
  const status = welcomeElement("p", "openaiKeyStatus");
  status.setAttribute("role", "status");
  const setStatusLine = (text, kind) => {
    status.textContent = text;
    status.dataset.kind = kind;
  };
  const actions = welcomeActions([t.keyUse], [t.keyLater, () => closeWelcome("key_later")]);
  const use = actions.firstElementChild;
  form.append(welcomeElement("p", "welcomeText", t.keyText), link, label, rememberLabel, status, actions,
    welcomeElement("p", "openaiKeyPrivacy", t.keyPrivacy));
  let accepted = false;
  return async () => {
    if (accepted) {
      renderWelcomeStep("ask");
      return;
    }
    if (use.disabled) return;
    use.disabled = true;
    const result = await checkOpenAIKey(input.value, remember.checked, t.check, setStatusLine);
    use.disabled = false;
    if (!result.ok) {
      input.focus();
      return;
    }
    input.value = "";
    // The dialog may have been closed during the check: the key is kept, nothing more to show.
    if (!welcomeDialog.open || welcomeStep !== "key") return;
    if (!result.missing.length) {
      renderWelcomeStep("ask");
      return;
    }
    // Accepted with a warning, left on screen until the visitor goes on.
    accepted = true;
    storeWelcomeStep("ask");
    use.textContent = t.keyNext;
  };
}

function renderWelcomeAsk(form, t) {
  const voice = !realtimeUnavailableReason();
  const example = t.examples[0];
  // Without the server's list there is no example to give: the buttons alone.
  if (example) {
    form.append(welcomeElement("p", "welcomeText", voice ? t.askText : t.askNoVoice),
      welcomeExample(example, "welcomeSay"));
  }
  const personas = welcomePersonas();
  if (personas.length) {
    welcomePersonaAsked = true;
    const group = welcomeElement("div", "welcomePersonas");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", t.personaLabel);
    group.append(...personas.map((persona) => {
      const button = welcomeElement("button", "personaChoice");
      button.type = "button";
      button.setAttribute("role", "radio");
      button.setAttribute("aria-checked", String(persona.slug === activePersona?.slug));
      const image = document.createElement("img");
      image.src = appUrl(persona.avatar);
      image.alt = "";
      button.append(image, welcomeElement("span", "", personaOfferLabel(persona)));
      button.addEventListener("click", () => {
        choosePersona(persona.slug);  // saved, and introduces itself aloud
        group.querySelectorAll("button").forEach((other) => other.setAttribute("aria-checked", String(other === button)));
      });
      return button;
    }));
    form.append(welcomeElement("p", "welcomeText", t.personaText(personaDisplayName(personas.at(-1)))), group);
  }
  const run = () => {
    closeWelcome("example");
    runShowcaseQuestion(example);
  };
  const type = () => {
    closeWelcome("type");
    questionInput.focus();
  };
  const microphone = () => {
    closeWelcome("microphone");
    // From the menu a session may already be listening: the switch would close the microphone.
    if (!(sessionRunning && userMicrophoneOpen)) toggleMicrophone();
  };
  const choices = [...(voice ? [[t.mic, microphone]] : []), ...(example ? [[t.run, run]] : []), [t.type, type]];
  form.append(welcomeActions(...choices));
  return choices[0][1];
}

// A French browser, and nobody has chosen a persona yet: the French ones, the one already in place
// first, then the default English-speaking one.
function welcomePersonas() {
  if (browserLanguage() !== "fr" || chosenSoul() || sessionRunning) return [];
  const french = personaCatalog.filter((soul) => soul.language === "fr")
    .sort((a, b) => (b.slug === FRENCH_DEFAULT_SOUL) - (a.slug === FRENCH_DEFAULT_SOUL));
  const english = personaCatalog.find((soul) => soul.slug === personaServerDefault && soul.language === "en");
  return french.length && english ? [...french, english] : [];
}

async function offerWelcome() {
  await loadExampleQuestions(browserLanguage());
  enqueueAppMessage({
    id: "welcome",
    priority: APP_MESSAGE_PRIORITY.welcome,
    oncePer: "device",
    expiresMs: Infinity,
    durationMs: Infinity,
    // Already at work before it could show: no longer a newcomer to stop.
    isEligible: () => !sessionRunning && !retainedContext.length && resultsPanel.hidden,
    open: () => openWelcome({ resume: true }),
  });
}

function setupWelcome() {
  if (!welcomeDialog) return;
  // Escape. preventDefault, then our own closing, which records it.
  welcomeDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeWelcome("escape");
  });
  document.querySelector("#appMenuWelcomeButton")?.addEventListener("click", () => {
    closeAppMenu({ restoreFocus: false });
    void loadExampleQuestions(browserLanguage()).then(() => openWelcome());
  });
}

// The browser could not open the microphone: say it in words, with the other way in, and give back the
// home screen, which start() had cleared.
function offerTypingInstead() {
  const t = welcomeTexts(browserLanguage(), WELCOME_SPOKEN_QUESTION_USD);
  if (resultsPanel.hidden) {
    launchShowcaseDismissed = false;
    void maybeShowLaunchShowcase();
  }
  enqueueAppMessage({
    id: "microphone-denied",
    priority: APP_MESSAGE_PRIORITY.notice,
    lang: browserLanguage(),
    title: t.deniedTitle,
    text: t.deniedText,
    dismissLabel: t.deniedClose,
    actions: [{ id: "type", label: t.deniedAction, run: () => questionInput.focus() }],
  });
}

function showPersonaBadge() {
  if (!personaBadge || !activePersona) {
    return;
  }
  if (personaBadgeHideTimer) {
    clearTimeout(personaBadgeHideTimer);
    personaBadgeHideTimer = null;
  }
  // The badge owns the bottom-left corner; on a narrow window the stylesheet steps the caption
  // up over it. One class, no measurement: the badge's height is a constant, the caption's is
  // not (see the styles.css note on the iPhone regression).
  document.body.classList.add("personaBadgeVisible");
  personaBadge.hidden = false;
  // Next frame, so the opacity/transform transition runs from the hidden state instead of
  // being skipped by the same-tick style recalculation.
  window.requestAnimationFrame(() => {
    if (!personaBadge.hidden) {
      personaBadge.classList.add("isVisible");
    }
  });
}

function hidePersonaBadge({ immediate = false } = {}) {
  if (!personaBadge) {
    return;
  }
  if (personaBadgeHideTimer) {
    clearTimeout(personaBadgeHideTimer);
    personaBadgeHideTimer = null;
  }
  const finish = () => {
    personaBadge.classList.remove("isVisible");
    // Released with the fade, so the caption comes back down in step with the portrait.
    document.body.classList.remove("personaBadgeVisible");
    // Keep the node around for the fade, then take it out of the layout.
    window.setTimeout(() => {
      if (!personaBadge.classList.contains("isVisible")) {
        personaBadge.hidden = true;
      }
    }, 300);
  };
  if (immediate) {
    finish();
    return;
  }
  personaBadgeHideTimer = window.setTimeout(() => {
    personaBadgeHideTimer = null;
    finish();
  }, personaBadgeFadeOutDelayMs);
}

function showNextSubtitle() {
  if (!subtitleOverlay) {
    return;
  }
  if (subtitleTimer) {
    clearTimeout(subtitleTimer);
    subtitleTimer = null;
  }
  const text = subtitleQueue.shift();
  if (!text) {
    subtitleOverlay.hidden = true;
    subtitleOverlay.textContent = "";
    clearActiveSpokenCard();
    // VOICE-AGENT-121: the typed answer finished rendering. On the voice path the audio events
    // own the badge, so only release it when nothing is playing.
    if (!activeAudioResponseId) {
      hidePersonaBadge();
    }
    return;
  }
  subtitleOverlay.textContent = text;
  subtitleOverlay.hidden = false;
  const spokenCardIndex = spokenCardIndexFromText(text);
  if (spokenCardIndex) {
    applyFallbackSpokenCard(spokenCardIndex);
  }
  const duration = Math.max(3500, Math.min(12000, text.length * 65));
  subtitleTimer = window.setTimeout(showNextSubtitle, duration);
}

// Subtitles are plain text. The typed path shows the delegated backend's written answer, which
// may carry Markdown ("Try *Whistle* next", seen on pv7 2026-12-23): emphasis, code ticks,
// headings, bullets and links are reduced to their words. An underscore is only removed when it
// wraps a word, so a title with an underscore inside it keeps it.
function stripSubtitleMarkdown(text) {
  return String(text || "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*`]+/g, "")
    .replace(/(^|[\s(])_{1,2}([^_\s][^_]*?)_{1,2}(?=[\s).,;:!?]|$)/g, "$1$2")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-+]\s+/gm, "");
}

function showSubtitleText(text) {
  subtitleQueue = splitSubtitleText(sanitizeAssistantFeedbackText(stripSubtitleMarkdown(text)));
  showNextSubtitle();
}

function showLiveSubtitleText(text) {
  if (!subtitleOverlay) return;
  // Live sends append-only fragments while it is speaking. Requeueing the full
  // accumulated transcript on every fragment restarts at the first caption.
  const chunks = splitSubtitleText(sanitizeAssistantFeedbackText(stripSubtitleMarkdown(text)));
  const latest = chunks[chunks.length - 1];
  if (!latest) return;
  if (subtitleTimer) clearTimeout(subtitleTimer);
  subtitleQueue = [];
  subtitleOverlay.textContent = latest;
  subtitleOverlay.hidden = false;
  const spokenCardIndex = spokenCardIndexFromText(latest);
  if (spokenCardIndex) applyFallbackSpokenCard(spokenCardIndex);
  const duration = Math.max(3500, Math.min(12000, latest.length * 65));
  subtitleTimer = window.setTimeout(showNextSubtitle, duration);
}

function showUserSubtitleText(text) {
  if (!userTranscriptSubtitlesEnabled() || !userSubtitleOverlay) {
    return;
  }
  const clean = normalizeSubtitleText(text);
  if (!clean) {
    return;
  }
  if (userSubtitleTimer) {
    clearTimeout(userSubtitleTimer);
    userSubtitleTimer = null;
  }
  userSubtitleOverlay.textContent = clean;
  userSubtitleOverlay.hidden = false;
  const duration = Math.max(3500, Math.min(9000, clean.length * 55));
  userSubtitleTimer = window.setTimeout(() => {
    userSubtitleTimer = null;
    userSubtitleOverlay.hidden = true;
    userSubtitleOverlay.textContent = "";
  }, duration);
}

function stableRealtimeSpokenSubtitleChunks(text, { includeTrailing = false } = {}) {
  const chunks = splitSubtitleText(sanitizeAssistantFeedbackText(text));
  const isStableChunk = (chunk) => /[.!?]["')\]]?$/.test(String(chunk || "").trim());
  if (includeTrailing) {
    return chunks;
  }
  if (chunks.length <= 1) {
    const onlyChunk = chunks[0] || "";
    return isStableChunk(onlyChunk) ? chunks : [];
  }
  const lastChunk = chunks[chunks.length - 1] || "";
  if (isStableChunk(lastChunk)) {
    return chunks;
  }
  return chunks.slice(0, -1);
}

function realtimeSpokenSubtitleDueMs(index) {
  const previousChars = realtimeSpokenSubtitleChunks
    .slice(0, index)
    .reduce((total, chunk) => total + Math.max(20, chunk.length), 0);
  return realtimeSpokenSubtitleInitialDelayMs + previousChars * realtimeSpokenSubtitleMsPerChar;
}

function renderRealtimeSpokenSubtitleChunk(text) {
  if (!subtitleOverlay) {
    return;
  }
  const clean = sanitizeAssistantFeedbackText(text);
  if (!clean) {
    return;
  }
  subtitleQueue = [];
  subtitleOverlay.textContent = clean;
  subtitleOverlay.hidden = false;
  const spokenCardIndex = spokenCardIndexFromText(clean);
  if (spokenCardIndex) {
    applyFallbackSpokenCard(spokenCardIndex);
  }
  realtimeSpokenSubtitleLastText = clean;
}

function finishRealtimeSpokenSubtitleAfterAudioStop() {
  if (subtitleTimer) {
    clearTimeout(subtitleTimer);
    subtitleTimer = null;
  }
  const finalChunk = realtimeSpokenSubtitleChunks[realtimeSpokenSubtitleChunks.length - 1] || "";
  if (
    realtimeSpokenSubtitleFinal &&
    finalChunk &&
    (
      realtimeSpokenSubtitleIndex < realtimeSpokenSubtitleChunks.length ||
      realtimeSpokenSubtitleLastText !== finalChunk
    )
  ) {
    realtimeSpokenSubtitleIndex = realtimeSpokenSubtitleChunks.length;
    renderRealtimeSpokenSubtitleChunk(finalChunk);
  }
  if (!subtitleOverlay || subtitleOverlay.hidden) {
    return;
  }
  subtitleTimer = window.setTimeout(() => {
    subtitleTimer = null;
    if (!realtimeSpokenSubtitlePlaying && !subtitleQueue.length) {
      subtitleOverlay.hidden = true;
      subtitleOverlay.textContent = "";
    }
  }, realtimeSpokenSubtitleStopHoldMs);
}

function scheduleNextRealtimeSpokenSubtitle() {
  if (
    !spokenSubtitlesEnabled() ||
    !realtimeSpokenSubtitlePlaying ||
    subtitleTimer ||
    realtimeSpokenSubtitleIndex >= realtimeSpokenSubtitleChunks.length
  ) {
    return;
  }

  const elapsedMs = Date.now() - realtimeSpokenSubtitleStartedAt;
  const dueMs = realtimeSpokenSubtitleDueMs(realtimeSpokenSubtitleIndex);
  const delayMs = Math.max(
    realtimeSpokenSubtitleIndex === 0 ? 0 : realtimeSpokenSubtitleMinGapMs,
    dueMs - elapsedMs
  );
  subtitleTimer = window.setTimeout(() => {
    subtitleTimer = null;
    if (!spokenSubtitlesEnabled() || !realtimeSpokenSubtitlePlaying) {
      return;
    }
    const nextText = realtimeSpokenSubtitleChunks[realtimeSpokenSubtitleIndex];
    realtimeSpokenSubtitleIndex += 1;
    renderRealtimeSpokenSubtitleChunk(nextText);
    scheduleNextRealtimeSpokenSubtitle();
  }, delayMs);
}

function refreshRealtimeSpokenSubtitleChunks({ final = false } = {}) {
  if (!spokenSubtitlesEnabled()) {
    return;
  }
  realtimeSpokenSubtitleFinal = realtimeSpokenSubtitleFinal || final;
  realtimeSpokenSubtitleChunks = stableRealtimeSpokenSubtitleChunks(
    realtimeSpokenSubtitleBuffer,
    { includeTrailing: realtimeSpokenSubtitleFinal }
  );
  if (
    realtimeSpokenSubtitleFinal &&
    realtimeSpokenSubtitleChunks.length &&
    realtimeSpokenSubtitleIndex >= realtimeSpokenSubtitleChunks.length &&
    realtimeSpokenSubtitleLastText !== realtimeSpokenSubtitleChunks[realtimeSpokenSubtitleChunks.length - 1]
  ) {
    realtimeSpokenSubtitleIndex = realtimeSpokenSubtitleChunks.length - 1;
  }
  if (realtimeSpokenSubtitleIndex > realtimeSpokenSubtitleChunks.length) {
    realtimeSpokenSubtitleIndex = realtimeSpokenSubtitleChunks.length;
  }
  if (realtimeSpokenSubtitleAudioStopped) {
    finishRealtimeSpokenSubtitleAfterAudioStop();
    return;
  }
  scheduleNextRealtimeSpokenSubtitle();
}

function startRealtimeSpokenSubtitlePlayback() {
  if (!spokenSubtitlesEnabled()) {
    return;
  }
  realtimeSpokenSubtitlePlaying = true;
  realtimeSpokenSubtitleAudioStopped = false;
  realtimeSpokenSubtitleStartedAt = Date.now();
  scheduleNextRealtimeSpokenSubtitle();
}

function stopRealtimeSpokenSubtitlePlayback() {
  if (!realtimeSpokenSubtitlePlaying && realtimeSpokenSubtitleAudioStopped) {
    return;
  }
  realtimeSpokenSubtitlePlaying = false;
  realtimeSpokenSubtitleAudioStopped = true;
  finishRealtimeSpokenSubtitleAfterAudioStop();
}

function resetRealtimeSpokenSubtitles({ clearVisible = false } = {}) {
  const hadRealtimeSubtitleState = Boolean(
    realtimeSpokenSubtitleBuffer ||
    realtimeSpokenSubtitleChunks.length ||
    realtimeSpokenSubtitlePlaying ||
    realtimeSpokenSubtitleFinal ||
    realtimeSpokenSubtitleLastText ||
    realtimeSpokenSubtitleSawDelta
  );
  realtimeSpokenSubtitleBuffer = "";
  realtimeSpokenSubtitleChunks = [];
  realtimeSpokenSubtitleIndex = 0;
  realtimeSpokenSubtitlePlaying = false;
  realtimeSpokenSubtitleStartedAt = 0;
  realtimeSpokenSubtitleFinal = false;
  realtimeSpokenSubtitleAudioStopped = false;
  realtimeSpokenSubtitleLastText = "";
  realtimeSpokenSubtitleSawDelta = false;
  if ((hadRealtimeSubtitleState || clearVisible) && subtitleTimer) {
    clearTimeout(subtitleTimer);
    subtitleTimer = null;
  }
  if (!clearVisible || !subtitleOverlay) {
    return;
  }
  subtitleQueue = [];
  subtitleOverlay.hidden = true;
  subtitleOverlay.textContent = "";
}

function appendRealtimeSpokenSubtitleDelta(delta) {
  if (!spokenSubtitlesEnabled()) {
    return;
  }
  const text = String(delta || "");
  if (!text) {
    return;
  }
  realtimeSpokenSubtitleSawDelta = true;
  realtimeSpokenSubtitleBuffer = `${realtimeSpokenSubtitleBuffer}${text}`;
  refreshRealtimeSpokenSubtitleChunks();
}

function completeRealtimeSpokenSubtitle(transcript) {
  if (!spokenSubtitlesEnabled()) {
    return;
  }
  const clean = sanitizeAssistantFeedbackText(transcript);
  if (!clean) {
    return;
  }
  realtimeSpokenSubtitleBuffer = clean;
  realtimeSpokenSubtitleSawDelta = true;
  refreshRealtimeSpokenSubtitleChunks({ final: true });
}

function clearUserSubtitleOutput() {
  if (userSubtitleTimer) {
    clearTimeout(userSubtitleTimer);
    userSubtitleTimer = null;
  }
  if (userSubtitleOverlay) {
    userSubtitleOverlay.hidden = true;
    userSubtitleOverlay.textContent = "";
  }
}

function clearSubtitleOutput() {
  if (subtitleTimer) {
    clearTimeout(subtitleTimer);
    subtitleTimer = null;
  }
  subtitleQueue = [];
  resetRealtimeSpokenSubtitles();
  clearUserSubtitleOutput();
  if (subtitleOverlay) {
    subtitleOverlay.hidden = true;
    subtitleOverlay.textContent = "";
  }
  clearActiveSpokenCard();
  // VOICE-AGENT-121: a stop or a new conversation must take the portrait down at once, not
  // after the courtesy delay, otherwise it lingers over an empty screen.
  hidePersonaBadge({ immediate: true });
}

function isCurrentTextChatRequest(generation, abortController) {
  return (
    generation === textChatGeneration &&
    textChatAbortController === abortController &&
    !abortController.signal.aborted
  );
}

function cancelTextChatOutput(reason = "cancelled") {
  if (!textChatAbortController && !textChatInFlight) {
    return false;
  }
  textChatGeneration += 1;
  textChatAbortController?.abort();
  textChatAbortController = null;
  textChatInFlight = false;
  updateSessionButtons();
  clientLog("text_chat_cancelled", { reason });
  return true;
}

function sendEvent(event) {
  if (!dc || dc.readyState !== "open") {
    log("data channel is not open");
    return false;
  }

  // Live accepts a smaller command set than Realtime. Legacy callers still supply
  // response-scoped options; the Live backend is configured at session creation.
  if (["response.cancel", "output_audio_buffer.clear", "input_audio_buffer.clear"].includes(event.type)) {
    return false;
  }
  if (event.type === "conversation.item.create") event = { ...event, type: "response.item.create" };
  if (event.type === "response.create") event = { type: "response.create", event_id: event.event_id };
  if ((event.type === "response.item.create" || event.type === "response.create") && !event.event_id) {
    event.event_id = `voice_agent_${++liveClientEventSerial}`;
  }
  dc.send(JSON.stringify(event));
  // response.create runs the delegated backend: the agent is working from now on, even before
  // the round's own response.created arrives (refreshLiveActivity(), status and holding line).
  if (event.type === "response.create") {
    liveRoundRequestedAt = Date.now();
    refreshLiveActivity();
  }
  return true;
}

function resizeQuestionInput() {
  const maxHeight = Number.parseFloat(getComputedStyle(questionInput).maxHeight) || 180;
  questionInput.style.height = "auto";
  const nextHeight = Math.min(questionInput.scrollHeight, maxHeight);
  questionInput.style.height = `${nextHeight}px`;
  questionInput.style.overflowY = questionInput.scrollHeight > maxHeight ? "auto" : "hidden";
}

function syncQuestionInputUi() {
  resizeQuestionInput();
  submitQuestionButton.hidden = !hasQuestionToSend();
  updateSessionButtons();
  window.setTimeout(updateSessionButtons, 0);
}

// VOICE-AGENT-236: a transient gateway failure (Cloudflare 502/503/504, or any HTML error page
// served in place of JSON) is retried silently a few times before the user ever sees it. The raw
// HTML body is never surfaced: on exhaustion we throw a short, clean message, not the
// <!DOCTYPE html> Cloudflare page that used to land in the subtitle as "Text error".
const TEXT_CHAT_MAX_RETRIES = 2;
const TEXT_CHAT_RETRY_BASE_MS = 600;

function isTransientGatewayStatus(status) {
  // 502/503/504 are the classic proxy failures; 52x are Cloudflare's own origin-unreachable codes.
  return status === 502 || status === 503 || status === 504 || (status >= 520 && status <= 526);
}

function looksLikeHtmlBody(rawBody) {
  const head = String(rawBody || "").slice(0, 200).toLowerCase();
  return head.includes("<!doctype html") || head.includes("<html");
}

async function callTextChat(message, signal, { imageRef = "" } = {}) {
  // VOICE-AGENT-118: /text-chat is a JSON POST, so the persona slug rides in the body (the
  // voice path puts it on the /session query string instead). Omitted when unset.
  const soul = soulPreference();
  const requestBody = JSON.stringify({
    message,
    context: retainedContext.slice(-maxContextItems),
    ...(soul ? { soul } : {}),
    // VOICE-AGENT-158: a filename, never bytes. It is what makes a second question about the
    // same photo free, the API recognizes the fingerprint and skips the reading, and what
    // keeps the request JSON, so one endpoint serves a text question and a picture question.
    ...(imageRef ? { image_ref: imageRef } : {}),
  });

  let lastStatus = 0;
  for (let attempt = 0; attempt <= TEXT_CHAT_MAX_RETRIES; attempt += 1) {
    const response = await fetch(appUrl("text-chat"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: requestBody,
    });

    const rawBody = await response.text();
    let body;
    try {
      body = JSON.parse(rawBody);
    } catch {
      body = { text: rawBody };
    }

    if (response.ok) {
      return body;
    }

    lastStatus = response.status;
    // A 4xx or a well-formed JSON error is the server speaking on purpose: surface it unchanged,
    // as before. Only a gateway status or a non-JSON HTML page is treated as transient.
    const transient = isTransientGatewayStatus(response.status) || looksLikeHtmlBody(rawBody);
    if (!transient) {
      throw new Error(JSON.stringify(body));
    }
    if (attempt >= TEXT_CHAT_MAX_RETRIES || (signal && signal.aborted)) {
      break;
    }
    clientLog(
      "text_chat_retry",
      {
        source: "text-chat",
        status: response.status,
        attempt: attempt + 1,
        ...(imageRef ? { image_ref: imageRef } : {}),
      },
      "warn",
    );
    // Linear backoff (0.6s, 1.2s): the origin was just restarting, a brief pause is enough.
    await delay(TEXT_CHAT_RETRY_BASE_MS * (attempt + 1));
  }

  // Retries exhausted on a transient gateway failure. A clean message, never the HTML page.
  const gatewayError = new Error("the movie service is briefly unavailable, please try again");
  gatewayError.code = "gateway_unavailable";
  gatewayError.status = lastStatus;
  throw gatewayError;
}

async function callAudioTranscription(audioBlob, signal) {
  const response = await fetch(appUrl("transcribe"), {
    method: "POST",
    headers: { "Content-Type": audioBlob.type || "audio/webm" },
    body: audioBlob,
    signal,
  });

  const rawBody = await response.text();
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    body = { text: rawBody };
  }

  if (!response.ok) {
    throw new Error(JSON.stringify(body));
  }
  return body;
}

function canSendTypedRealtimeTurn() {
  return sessionRunning;
}

function sendTypedRealtimeTurn(text, { createResponse = true } = {}) {
  userTurnSerial += 1;
  clearAgentAboutRequest();
  setStatus("Thinking", "live");
  liveTypedTurnPending = true;
  clientLog("live_text_sent", { length: text.length });

  // A typed turn has no microphone transcript. Give Live the exact question and
  // language before the delegated response so its spoken answer follows the caller.
  const language = detectUiLanguageFromText(text) === "fr" ? "French" : "English";
  activeUiLanguage = language === "French" ? "fr" : "en";
  lastUserTranscript = text;
  sendEvent({
    type: "session.thinking.append",
    delegation_id: null,
    event_id: `typed_context_${Date.now()}`,
    content: `The caller typed this ${language} question: ${text.slice(0, 600)}. Answer this turn in ${language}.`,
  });

  const inputSent = sendEvent({
    type: "response.item.create",
    item: {
      type: "message",
      role: "user",
      content: [{ type: "input_text", text }],
    },
  });
  const responseSent = !createResponse || sendEvent({ type: "response.create" });
  if (!inputSent || !responseSent) {
    setStatus("Live text error", "error");
    clientLog("live_text_error", { error: "data channel is not open" }, "error");
  }
}

function submitQuestion() {
  sendTextMessage().catch((error) => {
    log("text submit error", error.message);
  });
}

// VOICE-AGENT-142. On /text-chat the server pre-fires a query_text2sql for EVERY typed
// message, and that search is what paints the grid. When it came back diagnosed as a failure,
// the render wiped the sheet the user was reading and replaced it with nothing: measured
// 2026-07-29 on "How does this season compare to the first two?" (no_sql) and "Is there
// another show set in the same world?" (entity_unresolved), both of which blanked a season
// sheet while the voice kept talking about that same season.
//
// `empty_result` and `ok` are deliberately NOT in this set, and the distinction is the whole
// point. `empty_result` means the SQL ran and matched nothing: that is a true answer to the
// user's question ("no film matches") and it must keep its right to repaint, otherwise the
// screen would silently keep showing the previous title while the caption says nothing was
// found. Only a search that never managed to REPRESENT the question loses that right.
const SEARCH_FAILURE_REASONS = new Set([
  "no_sql",
  "sql_error",
  "entity_unresolved",
  "ambiguous",
  "transient",
  // The API's decline codes (fastapi-text2sql 1.1.21): no row, and the question was not
  // answered, so the sheet on screen stays; the API's `answer` is what the user reads.
  "clarification_needed",
  "unanswerable_question",
  "sql_timeout",
  "unknown",
]);

function searchDiagnosticReason(toolOutput) {
  const diagnostic = toolOutput && typeof toolOutput.diagnostic === "object" && toolOutput.diagnostic
    ? toolOutput.diagnostic
    : {};
  return String(diagnostic.reason || "").trim();
}

// VOICE-AGENT-185. The two strings a failed search carries, read the same way everywhere: on
// screen, in the log, and in the sentence shown to the user. `error` is written by the API's
// engine for its own operators; `answer` is the sentence the API composed FOR the user, and on
// this failure it is the good one ("Could you please specify the movie or series you are
// referring to?"). The app used to print the first and ignore the second.
function searchErrorText(toolOutput) {
  const upstream = toolOutput?.upstream && typeof toolOutput.upstream === "object" ? toolOutput.upstream : {};
  return String(toolOutput?.error || upstream.error || "");
}

function searchUpstreamAnswer(toolOutput) {
  const upstream = toolOutput?.upstream && typeof toolOutput.upstream === "object" ? toolOutput.upstream : {};
  return String(toolOutput?.answer || upstream.answer || "");
}

// VOICE-AGENT-185. What the user is allowed to read. The engine's own phrasing is not it:
// "Complex entity resolution is required before SQL generation" (fastapi-text2sql main.py:3782)
// is a note between the pipeline and its author, and it reached a user's screen on 2026-09-22.
// The app already does this for the vision failures, turning each error_code into a plain
// sentence; this is the same treatment for the search ones.
//
// Order matters. The API's own `answer` wins when there is one, because it was written for the
// user and is usually more specific than anything that could be written here. The map is the
// fallback, and the raw string is never shown: it stays in the log, where it belongs.
const SEARCH_FAILURE_SENTENCES = {
  no_sql: "I could not tell what this question is about. Name the film, series or person and ask again.",
  entity_unresolved: "I could not find what this question refers to in the catalogue.",
  ambiguous: "That could mean several things. Say which one you mean.",
  sql_error: "Something went wrong building that search.",
  transient: "The catalogue did not answer in time. Ask again in a moment.",
  clarification_needed: "Which film, series or person do you mean? Add a title, a name or a year.",
  unanswerable_question: "The catalogue holds nothing that answers this question as it is asked.",
  sql_timeout: "That search was too heavy to finish. Narrow it down, with a year or a genre for example.",
  unknown: "That search did not return anything I can show.",
};

function searchFailureSentence(toolOutput) {
  const answer = searchUpstreamAnswer(toolOutput);
  if (answer) {
    return answer;
  }
  const reason = searchDiagnosticReason(toolOutput);
  return SEARCH_FAILURE_SENTENCES[reason] || SEARCH_FAILURE_SENTENCES.unknown;
}

// VOICE-AGENT-185 added `hadContent`. The text path can read `resultsPanel.hidden` at the
// moment of the decision, because nothing has touched the panel yet. The voice path cannot: it
// calls setLoadingResults() when the tool call STARTS (VOICE-AGENT-146, the screen must not keep
// showing one film while the voice asks about another), and that unhides the panel. Reading the
// flag afterwards would always say "there was something to protect", so a failed FIRST search
// would be withheld and leave the user with a blank panel and no word at all. The voice path
// therefore captures the answer before the wipe and passes it in.
function searchFailedWithNothingToShow(toolOutput, { hadContent = !resultsPanel.hidden } = {}) {
  const reason = searchDiagnosticReason(toolOutput);
  if (!SEARCH_FAILURE_REASONS.has(reason)) {
    return false;
  }
  // Nothing on screen yet (cold start, showcase still up): there is no sheet to protect, and
  // silence would leave the user with no visible acknowledgement at all. Render as before.
  if (!hadContent) {
    return false;
  }
  return Number(toolOutput.result_count || 0) <= 0;
}

async function sendTextChatMessage(text, { source = "typed", imageRef = "" } = {}) {
  if (text && !imageRef && !activeLookImageRef()) {
    questionInput.value = text;
    await sendTextMessage();
    return;
  }
  // VOICE-AGENT-158: the second half of this guard is the picture turn. An image with no words is
  // the nominal Look question, so an empty message is only nothing to send when there is no photo
  // behind it either.
  const aboutRequest = agentAboutIntent(text);
  const attachedImageRef = aboutRequest ? "" : imageRef || activeLookImageRef();
  if (!text && !attachedImageRef) {
    return;
  }
  // VOICE-AGENT-277: a typed or showcase question needs the visitor's key in the demo; it is
  // sent as soon as a key has been accepted.
  if (!requireOpenAIKey(() => sendTextChatMessage(text, { source, imageRef }))) {
    return;
  }
  // VOICE-AGENT-250: "en tableau", "show it as a chart": answered here by redrawing the result on
  // screen, before /text-chat, whose server pre-fires a search for every typed message.
  if (!imageRef && text && handleTypedRepresentationRequest(text)) {
    return;
  }

  cancelTextChatOutput("new text message");
  const requestGeneration = ++textChatGeneration;
  const requestAbortController = new AbortController();
  textChatAbortController = requestAbortController;

  // A photo is read through the HTTP vision path, but the Live conversation stays
  // connected so its verified result can be used by the next spoken or typed turn.

  textChatInFlight = true;
  updateSessionButtons();
  questionInput.value = "";
  // VOICE-AGENT-181: a sync, not a bare `hidden = true`. The photo survives the send, and with it
  // the ability to ask a second question about it without typing a word.
  syncQuestionInputUi();
  // VOICE-AGENT-158: on a picture turn the words may be empty, and the transcript is what the
  // subtitle lane and the retained context show. A bracketed description keeps the conversation
  // readable without pretending the user typed anything.
  const transcript = text || "📷 Photo";
  lastUserTranscript = transcript;
  userTurnSerial += 1;
  activeUiLanguage = detectUiLanguageFromText(text);
  addRetainedContext({ type: "user", text: transcript });
  setStatus(attachedImageRef ? "Reading the photo" : "Thinking in text", "live");
  // VOICE-AGENT-186: the waiting screen, on the typed path too, but only where it hides nothing.
  // A photo turn (the armed photo, passed in as `imageRef`) is a new question and wipes the
  // screen as the voice picture turn does. A question asked on an empty screen has nothing to
  // wipe. Any other typed question keeps the answer on screen, because /text-chat may well answer
  // it from context without searching, and wiping it then would be the VOICE-AGENT-146 lie in
  // reverse: a blank screen while the voice talks about the film that was there.
  const photoTurn = Boolean(imageRef);
  const pendingTurnPainted = !aboutRequest && (photoTurn || resultsPanel.hidden);
  if (pendingTurnPainted) {
    setLoadingResults(text, activeUiLanguage, {
      imageUrl: photoTurn ? lookAttachedImage?.objectUrl || "" : "",
      question: text,
    });
  }
  clientLog("text_chat_sent", {
    length: text.length,
    source,
    ...(attachedImageRef ? { image_ref: attachedImageRef } : {}),
  });

  try {
    const output = await callTextChat(text, requestAbortController.signal, {
      imageRef: attachedImageRef,
    });
    if (!isCurrentTextChatRequest(requestGeneration, requestAbortController)) {
      return;
    }
    for (const toolResult of Array.isArray(output.tool_outputs) ? output.tool_outputs : []) {
      const toolArgs = toolResult.args || {};
      const toolOutput = toolResult.output || {};
      if (toolResult.name === "query_text2sql") {
        // VOICE-AGENT-142: a search that failed does not get to repaint. The model still
        // receives the output and its diagnostic below, so grounding and recovery are
        // untouched: what is withheld is a painting, not a fact.
        // VOICE-AGENT-186: once the waiting screen is painted there is nothing left to protect,
        // so the failure renders; reading the panel now would see the waiting screen and say
        // "keep it", leaving it orphaned. Same trap as the voice path's hadResultsOnScreen.
        if (searchFailedWithNothingToShow(toolOutput, {
          hadContent: pendingTurnPainted ? false : !resultsPanel.hidden,
        })) {
          clientLog("forced_search_render_skipped", {
            source: "text",
            forced: toolResult.forced === true,
            reason: searchDiagnosticReason(toolOutput),
            result_count: Number(toolOutput.result_count || 0),
            // VOICE-AGENT-185: same two fields as the voice path, so one harvest covers both.
            error: searchErrorText(toolOutput),
          });
        } else {
          await renderText2SqlResult(toolOutput, toolArgs);
          if (!isCurrentTextChatRequest(requestGeneration, requestAbortController)) {
            return;
          }
        }
        addRetainedContext({
          type: "tool",
          tool_name: toolResult.name,
          ...compactToolContext(toolArgs, toolOutput),
        });
      } else if (DETAIL_TOOL_ENTITIES[toolResult.name]) {
        if (detailCallKeepsSearchOnScreen({
          search: searchOnScreen,
          turn: userTurnSerial,
          forced: toolResult.forced === true,
          detailKey: detailRecordKey(toolResult.name, toolArgs),
        })) {
          clientLog("detail_render_skipped", {
            source: "text",
            name: toolResult.name,
            id: toolArgs.id ?? null,
            reason: searchOnScreen.rows >= 2 ? "multi_row_result_on_screen" : "same_record_on_screen",
          });
        } else {
          renderEntityDetailOutput(toolOutput, toolArgs);
        }
        if (!isCurrentTextChatRequest(requestGeneration, requestAbortController)) {
          return;
        }
        retainDetailToolContext(toolResult.name, toolArgs, toolOutput);
      }
      if (!isCurrentTextChatRequest(requestGeneration, requestAbortController)) {
        return;
      }
    }
    const responseText = sanitizeAssistantFeedbackText(output.text || "");
    if (responseText) {
      addRetainedContext({ type: "assistant", text: responseText });
      // VOICE-AGENT-121: typed answers have no audio to hang the badge on, so it follows the
      // caption instead, from the first chunk to the moment the queue drains.
      showPersonaBadge();
      showSubtitleText(responseText);
    }
    // The image was read by the HTTP vision path. Carry only its verified text/result
    // into the Live conversation so a later spoken or typed follow-up has the referent.
    if (attachedImageRef && liveSessionReady && dc?.readyState === "open") {
      const photoContext = [
        `The user asked about an attached photo: ${transcript}`,
        ...((output.tool_outputs || []).slice(0, 2).map((toolResult) =>
          `${toolResult.name}: ${JSON.stringify(compactToolContext(toolResult.args || {}, toolResult.output || {}))}`)),
        responseText ? `The assistant answered: ${responseText}` : "",
      ].filter(Boolean).join("\n");
      sendEvent({ type: "response.item.create", item: {
        type: "message", role: "user", content: [{ type: "input_text", text: photoContext.slice(0, 12000) }],
      } });
    }
    setStatus("Text response", "live");
    clientLog("text_chat_success", {
      model: output.model || "",
      source,
      length: responseText.length,
      tool_count: Array.isArray(output.tool_outputs) ? output.tool_outputs.length : 0,
      // VOICE-AGENT-158: echoed by the server, so a harvest can pair the answer with the photo it
      // was built from without re-reading the turn's request.
      ...(output.image_ref ? { image_ref: output.image_ref } : {}),
    });
  } catch (error) {
    if (requestAbortController.signal.aborted || error.name === "AbortError") {
      clientLog("text_chat_cancelled", { source, reason: "aborted" });
      return;
    }
    if (!isCurrentTextChatRequest(requestGeneration, requestAbortController)) {
      return;
    }
    const message = `Text response failed: ${error.message}`;
    showSubtitleText(message);
    setStatus("Text error", "error");
    log("text chat error", error.message);
    clientLog("text_chat_error", { source, error: error.message }, "error");
  } finally {
    if (isCurrentTextChatRequest(requestGeneration, requestAbortController)) {
      dismissPendingTurn();
      textChatAbortController = null;
      textChatInFlight = false;
      updateSessionButtons();
    }
  }
}

async function sendTextMessage() {
  const text = questionInput.value.trim();
  if (!text && !activeLookImageRef()) {
    return;
  }
  // VOICE-AGENT-277: in the demo, ask for the key while the question is still in the field; it
  // is sent as soon as a key has been accepted.
  if (!requireOpenAIKey(() => sendTextMessage())) {
    return;
  }

  // A request to change only the form already on screen is a local UI action,
  // including when the typed conversation otherwise runs through Live.
  if (text && !agentAboutIntent(text) && !armedLookImageRef() && handleTypedRepresentationRequest(text)) {
    return;
  }

  // VOICE-AGENT-183. A photo that has been attached but not yet asked about owns this
  // submission, words or not: attaching filed the image, and THIS is the moment the user asks
  // about it. It comes before everything below, because everything below assumes the photo has
  // already been read.
  if (agentAboutIntent(text)) {
    // An explicit presentation is not a question about the attached picture.
    if (!canSendTypedRealtimeTurn()) {
      // The Live backend can answer this in the same conversation.
    }
  } else if (armedLookImageRef()) {
    const voicePath = sessionRunning && dc?.readyState === "open";
    const imageRef = consumeArmedLookImage({ trigger: "typed", mode: voicePath ? "voice" : "text" });
    if (voicePath) {
      await sendLookVoiceTurn(imageRef, lookAttachedImage, { trigger: "typed" });
    } else {
      if (sessionRunning) {
        showSubtitleText(pageFr("Voice session paused to look at the photo."));
      }
      await sendTextChatMessage(text, { source: "look", imageRef });
    }
    return;
  }

  // VOICE-AGENT-180 lifted the VOICE-AGENT-158 limit that sent every turn carrying a photo to
  // /text-chat, stopping the audio session with it. Two cases now, and neither costs the session:
  //
  //   - With words, the turn is an ORDINARY typed Realtime turn and carries no image_ref at all.
  //     The photo has already been read, and its clues and result are in the conversation as the
  //     injected block, so "who directed it?" is answered from the entity that was resolved, with
  //     the detail tools. That is the multi-turn rule of VOICE-AGENT-179 and the acceptance
  //     criterion of this ticket: no second reading of the same picture, which would cost four
  //     cents and two seconds to learn what the model already has in front of it.
  //   - With no words, there is nothing to say in a typed turn, so the photo is asked again over
  //     the voice path with the reference already held. The bytes are never re-sent and the API
  //     serves its vision cache, which is what VOICE-AGENT-181 specified for the text path.
  if (!text && activeLookImageRef() && sessionRunning && dc?.readyState === "open") {
    await sendLookVoiceTurn(activeLookImageRef(), lookAttachedImage);
    return;
  }
  considerPersonaOffer(text);
  noteTipQuestion();
  if (canSendTypedRealtimeTurn() && text) {
    questionInput.value = "";
    syncQuestionInputUi();
    lastUserTranscript = text;
    activeUiLanguage = detectUiLanguageFromText(text);
    if (liveSessionReady && dc?.readyState === "open") {
      addRetainedContext({ type: "user", text });
      sendTypedRealtimeTurn(text);
    } else {
      pendingRealtimeTextTurns.push(text);
      setStatus("Connecting for voice reply", "live");
      clientLog("realtime_text_queued", { length: text.length });
    }
    return;
  }

  if (text) {
    questionInput.value = "";
    syncQuestionInputUi();
    lastUserTranscript = text;
    activeUiLanguage = detectUiLanguageFromText(text);
    pendingRealtimeTextTurns.push(text);
    if (!sessionRunning) {
      userMicrophoneOpen = false;
      try {
        await start({ textOnly: true });
      } catch (error) {
        pendingRealtimeTextTurns = [];
        cleanupConnection();
        setSessionRunning(false);
        setStatus("Text start failed", "error");
        clientLog("live_text_start_error", { message: error.message }, "error");
        throw error;
      }
    }
    setStatus("Connecting for reply", "live");
  }
}

function loadRetainedContext() {
  try {
    const raw = window.localStorage.getItem(CONTEXT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(-maxContextItems) : [];
  } catch {
    return [];
  }
}

function saveRetainedContext() {
  try {
    window.localStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify(retainedContext.slice(-maxContextItems)));
  } catch (error) {
    clientLog("context_save_error", { name: error.name, message: error.message }, "error");
  }
}

function clearRetainedContext() {
  retainedContext = [];
  try {
    window.localStorage.removeItem(CONTEXT_STORAGE_KEY);
  } catch (error) {
    clientLog("context_clear_error", { name: error.name, message: error.message }, "error");
  }
}

function addRetainedContext(item) {
  setConversationActive(true);
  retainedContext.push({
    ...item,
    ts: new Date().toISOString(),
  });
  retainedContext = retainedContext.slice(-maxContextItems);
  saveRetainedContext();
  clientLog("context_retained", {
    type: item.type,
    count: retainedContext.length,
  });
}

function compactToolContext(args, output) {
  return {
    query: args?.query || "",
    answer: output?.answer || "",
    error: output?.error || "",
    result_count: output?.result_count ?? null,
    rows: (output?.rows || []).slice(0, 5),
    sql_query: output?.sql_query || "",
    // VOICE-AGENT-093: retain the same-name candidates (id + discriminator) so a
    // later typed reply that selects one ("the director") can be resolved from this
    // list instead of re-searching the reply text. Capped to keep the context small.
    name_ambiguity: output?.name_ambiguity
      ? {
          entity: output.name_ambiguity.entity,
          anchor: output.name_ambiguity.anchor,
          count: output.name_ambiguity.count,
          candidates: (output.name_ambiguity.candidates || [])
            .slice(0, 12)
            .map((c) => ({ id: c.id, display: c.display, discriminator: c.discriminator })),
        }
      : null,
  };
}

function retainDetailToolContext(toolName, args = {}, output = {}) {
  addRetainedContext({
    type: "tool",
    tool_name: toolName,
    entity: output.entity || DETAIL_TOOL_ENTITIES[toolName],
    id: output.id || args.id || args.wikidata_id || "",
    endpoint: output.endpoint || "",
    ui_language: output.ui_language || args.ui_language || "",
    error: output.error || "",
  });
}

function retainedContextText(reason) {
  if (!retainedContext.length) {
    return "";
  }

  const lines = [
    `Retained context restored after ${reason}.`,
    "Use this as prior conversation context. Do not answer this context message directly.",
  ];

  for (const item of retainedContext.slice(-maxContextItems)) {
    if (item.type === "user") {
      lines.push(`User asked: ${item.text}`);
    } else if (item.type === "tool") {
      if (item.tool_name && DETAIL_TOOL_ENTITIES[item.tool_name]) {
        lines.push(`Detail tool: ${item.tool_name}`);
        if (item.entity) {
          lines.push(`Detail entity: ${item.entity}`);
        }
        if (item.id !== null && item.id !== undefined && item.id !== "") {
          lines.push(`Detail id JSON: ${JSON.stringify(item.id)}`);
        }
        if (item.endpoint) {
          lines.push(`Detail endpoint: ${item.endpoint}`);
        }
      } else {
        lines.push(`Tool query: ${item.query || ""}`);
        if (item.answer) {
          lines.push(`Tool answer: ${item.answer}`);
        }
        if (item.result_count !== null && item.result_count !== undefined) {
          lines.push(`Tool result count: ${item.result_count}`);
        }
        if (item.rows?.length) {
          lines.push(`Tool rows JSON: ${JSON.stringify(item.rows)}`);
        }
      }
    } else if (item.type === "assistant") {
      lines.push(`Assistant answered: ${item.text}`);
    }
  }

  return lines.join("\n");
}

function seedRetainedContext(reason) {
  const text = retainedContextText(reason);
  if (!text || !dc || dc.readyState !== "open") {
    return false;
  }

  sendEvent({
    type: "response.item.create",
    item: {
      type: "message",
      role: "user",
      content: [{ type: "input_text", text }],
    },
  });
  clientLog("context_seeded", {
    reason,
    count: retainedContext.length,
  });
  return true;
}

function scheduleResponseFallback() {
  if (pendingResponseFallbackTimer) {
    clearTimeout(pendingResponseFallbackTimer);
  }

  pendingResponseFallbackTimer = window.setTimeout(() => {
    pendingResponseFallbackTimer = null;
    if (!dc || dc.readyState !== "open" || activeResponseId) {
      return;
    }
    log("response fallback", "No automatic response was created after speech commit.");
    sendEvent({ type: "response.create" });
  }, 1200);
}

function clearResponseFallback() {
  if (pendingResponseFallbackTimer) {
    clearTimeout(pendingResponseFallbackTimer);
    pendingResponseFallbackTimer = null;
  }
}

// VOICE-AGENT-094: backstop against a wedged voice turn. A tool output was sent to the
// model but the response that should speak it never materialised (a filler stole the
// response slot, or a response.create was dropped in a race). Without this, awaitingToolResponse
// stays true forever → canEnableMicrophone() returns false → the mic is muted and the user's
// next questions are never captured (observed: no further log lines at all). After a few
// seconds, break the stuck state and re-trigger the response if the channel is idle.
function scheduleToolResponseWatchdog() {
  // GPT Live's backend lifecycle arrives inside response.event, not as the top-level
  // Realtime response.created that used to disarm this timer. Retrying response.create
  // after four seconds starts a second delegated task, possibly repeating a search.
  // Live keeps the microphone usable while tools run, so no recovery timer is needed.
  if (liveSessionReady) return;
  clearToolResponseWatchdog();
  toolResponseWatchdogTimer = window.setTimeout(() => {
    toolResponseWatchdogTimer = null;
    if (!dc || dc.readyState !== "open") {
      return;
    }
    if (!awaitingToolResponse && !pendingToolResponseRequest) {
      return; // The model already responded; nothing stuck.
    }
    clientLog("tool_response_watchdog_recover", {
      awaitingToolResponse,
      pendingToolResponseRequest,
      activeResponseId,
      activeAudioResponseId,
    }, "error");
    awaitingToolResponse = false;
    if (!activeResponseId) {
      // Channel is idle but the model never answered the tool output — re-trigger it.
      flushPendingToolResponse(lastToolResponseEvent);
    }
    // If a response is still active, let it finish; clearing awaitingToolResponse above is
    // enough to un-mute the mic so the session is no longer wedged.
    syncMicrophone("tool response watchdog");
  }, 4000);
}

function clearToolResponseWatchdog() {
  if (toolResponseWatchdogTimer) {
    clearTimeout(toolResponseWatchdogTimer);
    toolResponseWatchdogTimer = null;
  }
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function clearDisconnectWatchdog() {
  if (disconnectWatchdogTimer) {
    clearTimeout(disconnectWatchdogTimer);
    disconnectWatchdogTimer = null;
  }
}

function sendKeepAlivePing() {
  // Live has no harmless session update. ICE consent keeps the media path alive.
}

function createKeepAliveWorker() {
  // Run setInterval inside a dedicated Worker so the keepalive cadence is
  // NOT throttled when the tab/window loses focus. Firefox (and other
  // browsers) throttle main-thread setInterval/setTimeout to as little
  // as 1 fire/second in background tabs and even more aggressively in
  // unfocused windows; a 5s keepalive can miss multiple fires that way,
  // long enough for ICE consent freshness to declare the peer dead.
  // Workers are not subject to that throttling, so the worker posts a
  // "tick" message which the main thread translates into a data-channel
  // send.
  const source = [
    "let timer = null;",
    "self.onmessage = (event) => {",
    "  const data = event.data || {};",
    "  if (data.type === 'start') {",
    "    if (timer) { clearInterval(timer); }",
    "    timer = setInterval(function () { self.postMessage({ type: 'tick' }); }, data.intervalMs || 5000);",
    "  } else if (data.type === 'stop') {",
    "    if (timer) { clearInterval(timer); timer = null; }",
    "  }",
    "};",
  ].join("\n");
  const blob = new Blob([source], { type: "application/javascript" });
  const url = URL.createObjectURL(blob);
  const worker = new Worker(url);
  worker._blobUrl = url;
  return worker;
}

function startKeepAlive() {
  if (keepAliveWorker || keepAliveInterval) {
    return;
  }
  try {
    keepAliveWorker = createKeepAliveWorker();
    keepAliveWorker.onmessage = (event) => {
      if (event.data && event.data.type === "tick") {
        sendKeepAlivePing();
      }
    };
    keepAliveWorker.onerror = (error) => {
      clientLog(
        "keepalive_worker_error",
        { message: error.message || String(error) },
        "error"
      );
    };
    keepAliveWorker.postMessage({
      type: "start",
      intervalMs: keepAliveIntervalMs,
    });
    clientLog("keepalive_started", {
      intervalMs: keepAliveIntervalMs,
      mode: "worker",
    });
  } catch (error) {
    // Workers may be unavailable (CSP, very old browsers). Fall back to
    // main-thread setInterval; this is the throttle-prone path the worker
    // is designed to avoid, but it's better than no keepalive at all.
    clientLog(
      "keepalive_worker_unavailable",
      { name: error.name, message: error.message },
      "error"
    );
    keepAliveInterval = window.setInterval(
      sendKeepAlivePing,
      keepAliveIntervalMs
    );
    clientLog("keepalive_started", {
      intervalMs: keepAliveIntervalMs,
      mode: "interval",
    });
  }
}

function stopKeepAlive() {
  let stopped = false;
  if (keepAliveWorker) {
    try {
      keepAliveWorker.postMessage({ type: "stop" });
      keepAliveWorker.terminate();
      if (keepAliveWorker._blobUrl) {
        URL.revokeObjectURL(keepAliveWorker._blobUrl);
      }
    } catch (_error) {
      /* ignore */
    }
    keepAliveWorker = null;
    stopped = true;
  }
  if (keepAliveInterval) {
    clearInterval(keepAliveInterval);
    keepAliveInterval = null;
    stopped = true;
  }
  if (stopped) {
    clientLog("keepalive_stopped");
  }
}

function buildReconnectResume(reason) {
  if (!activeResponseId && !activeAudioResponseId && toolCallsInFlight === 0 && !awaitingToolResponse) {
    return null;
  }

  return {
    reason,
    userTranscript: lastUserTranscript,
    toolArgs: lastToolArgs,
    toolOutput: lastToolOutput,
    hadActiveResponse: Boolean(activeResponseId),
    hadActiveAudio: Boolean(activeAudioResponseId),
    hadToolWork: toolCallsInFlight > 0 || awaitingToolResponse,
  };
}

// VOICE-AGENT-258: keep the legacy recovery instruction for default/unknown profiles.
function reconnectAnswerInstructions(soul) {
  return ["video-store", "scholar", "chatterbox", "french-brise", "french-sillage"].includes(soul)
    ? "Continue the interrupted spoken answer in this session's usual style and level of detail."
    : "Continue the interrupted spoken answer concisely.";
}

function resumeDroppedAnswer() {
  if (!pendingReconnectResume || !dc || dc.readyState !== "open") {
    return;
  }

  const resume = pendingReconnectResume;
  pendingReconnectResume = null;
  const toolSummary = resume.toolOutput
    ? JSON.stringify({
        answer: resume.toolOutput.answer || "",
        result_count: resume.toolOutput.result_count ?? null,
        rows: resume.toolOutput.rows || [],
        sql_query: resume.toolOutput.sql_query || "",
      })
    : "";
  const requestText = [
    "The WebRTC connection dropped while you were answering.",
    reconnectAnswerInstructions(realtimeSessionSoul),
    retainedContextText("connection drop"),
    resume.userTranscript ? `User request: ${resume.userTranscript}` : "",
    resume.toolArgs?.query ? `Tool query: ${resume.toolArgs.query}` : "",
    toolSummary ? `Tool result JSON: ${toolSummary}` : "If needed, call query_text2sql again for the user's request.",
  ].filter(Boolean).join("\n");

  clientLog("reconnect_resume_sent", {
    reason: resume.reason,
    hasTranscript: Boolean(resume.userTranscript),
    hasToolOutput: Boolean(resume.toolOutput),
  });
  sendEvent({
    type: "conversation.item.create",
    item: {
      type: "message",
      role: "user",
      content: [{ type: "input_text", text: requestText }],
    },
  });
  sendEvent({ type: "response.create" });
}

function clearRemoteAudioOutput() {
  if (!remoteAudio) {
    return;
  }
  const remoteStream = remoteAudio.srcObject;
  if (remoteStream && typeof remoteStream.getTracks === "function") {
    remoteStream.getTracks().forEach((track) => track.stop());
  }
  try {
    remoteAudio.pause();
  } catch (_error) {
    /* ignore */
  }
  remoteAudio.srcObject = null;
  remoteAudio.removeAttribute("src");
  try {
    remoteAudio.load();
  } catch (_error) {
    /* ignore */
  }
}

function cancelRealtimeOutput(reason = "cancelled") {
  const hadActiveResponse = Boolean(activeResponseId);
  const hadActiveAudio = Boolean(activeAudioResponseId);
  const hadRemoteAudio = Boolean(remoteAudio?.srcObject && !remoteAudio.paused);
  if (dc?.readyState === "open") {
    if (hadActiveResponse) {
      sendEvent({ type: "response.cancel" });
    }
    if (hadActiveAudio || hadRemoteAudio) {
      sendEvent({ type: "output_audio_buffer.clear" });
    }
  }
  activeResponseId = null;
  activeAudioResponseId = null;
  resetSpokenAudioHighlightState();
  resetRealtimeSpokenSubtitles({ clearVisible: spokenSubtitlesEnabled() });
  clearResponseFallback();
  clearToolResponseWatchdog(); // VOICE-AGENT-094
  pendingToolResponseRequest = false;
  pendingToolResponseEvent = null;
  clearAgentAboutRequest();
  awaitingToolResponse = false;
  if (hadActiveResponse || hadActiveAudio || hadRemoteAudio) {
    clientLog("realtime_output_cancelled", {
      reason,
      hadActiveResponse,
      hadActiveAudio,
      hadRemoteAudio,
    });
  }
}

function cancelAssistantOutput(reason = "cancelled") {
  clearSubtitleOutput();
  cancelTextChatOutput(reason);
  cancelRealtimeOutput(reason);
  // VOICE-AGENT-207 regression: do NOT clearRemoteAudioOutput() here. That stops the live inbound
  // WebRTC track and nulls remoteAudio.srcObject, which pc.ontrack sets only once per connection,
  // so the session voice stays dead for good. Opening a trailer (and any other cancel) then muted
  // the app until reconnect. Cutting the current utterance is handled by output_audio_buffer.clear
  // in cancelRealtimeOutput(); the sink teardown belongs only in cleanupConnection().
}

function cleanupConnection() {
  flushLiveInputTranscript({ allowLook: false });
  flushLiveOutputTranscript();
  connectionGeneration += 1;
  clearResponseFallback();
  clearDisconnectWatchdog();
  resetSpokenAudioHighlightState();
  stopKeepAlive();
  if (microphoneEnableTimer) {
    clearTimeout(microphoneEnableTimer);
    microphoneEnableTimer = null;
  }
  dc?.close();
  pc?.close();
  localStream?.getTracks().forEach((track) => track.stop());
  liveSilenceTrack?.stop();
  liveSilenceSource?.stop();
  liveSilenceContext?.close().catch(() => {});
  liveSilenceTrack = null;
  liveSilenceSource = null;
  liveSilenceContext = null;
  clearRemoteAudioOutput();
  dc = undefined;
  pc = undefined;
  liveAudioSender = null;
  liveSessionReady = false;
  resetLiveActivity();
  clearTimeout(liveInputTranscriptTimer);
  clearTimeout(liveOutputTranscriptTimer);
  liveInputTranscript = "";
  liveOutputTranscript = "";
  liveInputTranscriptStartMs = null;
  liveInputTranscriptEndMs = null;
  liveOutputTranscriptStartMs = null;
  liveOutputTranscriptEndMs = null;
  liveInputTranscriptFragments = 0;
  liveOutputTranscriptFragments = 0;
  liveBackendResponses.clear();
  liveTypedTurnPending = false;
  localStream = undefined;
  localAudioTrack = undefined;
  activeResponseId = null;
  activeAudioResponseId = null;
  structuredCardFocusActive = false;
  spokenSubtitlesActive = false;
  userTranscriptSubtitlesActive = false;
  resetRealtimeSpokenSubtitles();
  toolCallsInFlight = 0;
  awaitingToolResponse = false;
  clearToolResponseWatchdog(); // VOICE-AGENT-094
  pendingToolResponseRequest = false;
  pendingToolResponseEvent = null;
  clearAgentAboutRequest();
  agentAboutResponseIds.clear();
  agentAboutItemResponseIds.clear();
}

function scheduleReconnect(reason, delayMs = 1500) {
  if (manuallyStopped || reconnectTimer || reconnectInProgress) {
    return;
  }

  pendingReconnectResume ||= buildReconnectResume(reason);

  // VOICE-AGENT-180: the system camera has the screen and, on iOS, the microphone with it. A
  // rebuild starts with getUserMedia, which cannot succeed from a background page, so firing now
  // would spend one of five attempts to learn nothing. The reason is kept and honoured by
  // healVoiceSessionAfterCapture() the moment the page has the screen back, including its
  // resume payload, captured just above, which is why this returns AFTER building it.
  if (lookCaptureHoldActive) {
    lookDeferredReconnectReason = reason;
    clientLog("look_session_guard", {
      phase: "reconnect_deferred",
      reason,
      source: lookCaptureHoldSource,
      ...voiceSessionSnapshot(),
    }, "error");
    return;
  }

  if (reconnectAttempts >= maxReconnectAttempts) {
    setStatus("Disconnected", "error");
    log("connection", "Realtime disconnected. Click Start to create a new session.");
    clientLog("reconnect_abandoned", { reason, reconnectAttempts }, "error");
    cleanupConnection();
    setSessionRunning(false);
    return;
  }

  reconnectAttempts += 1;

  setStatus("Reconnecting", "error");
  log("connection", `reconnecting after ${reason} (attempt ${reconnectAttempts})`);
  clientLog("reconnect_scheduled", { reason, delayMs, reconnectAttempts }, "error");

  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    if (manuallyStopped) {
      return;
    }
    // Self-heal check: if the peer recovered while we were waiting,
    // do NOT tear down the working connection.
    if (
      pc &&
      pc.connectionState === "connected" &&
      dc &&
      dc.readyState === "open"
    ) {
      clientLog("reconnect_aborted_self_healed", {
        reason,
        connectionState: pc.connectionState,
        iceConnectionState: pc.iceConnectionState,
        dataChannelState: dc.readyState,
        reconnectAttempts,
      });
      reconnectAttempts = Math.max(0, reconnectAttempts - 1);
      pendingReconnectResume = null;
      setStatus("Connected", "live");
      return;
    }
    reconnectInProgress = true;
    cleanupConnection();
    start({ reconnecting: true, textOnly: !userMicrophoneOpen }).catch((error) => {
      clientLog("reconnect_failed", { name: error.name, message: error.message }, "error");
      setStatus("Disconnected", "error");
      setSessionRunning(false);
      log("reconnect failed", error.message);
    }).finally(() => {
      reconnectInProgress = false;
    });
  }, delayMs);
}

function clearDictationMonitor() {
  if (dictationMaxTimer) {
    clearTimeout(dictationMaxTimer);
    dictationMaxTimer = null;
  }
  if (dictationAnimationFrame) {
    cancelAnimationFrame(dictationAnimationFrame);
    dictationAnimationFrame = null;
  }
  dictationAnalyser = null;
  if (dictationAudioContext) {
    dictationAudioContext.close().catch(() => {});
    dictationAudioContext = null;
  }
  dictationSilenceStartedAt = null;
}

function stopDictationTracks() {
  dictationStream?.getTracks().forEach((track) => track.stop());
  dictationStream = undefined;
}

function resetDictationCaptureState() {
  dictationRecorder = undefined;
  dictationChunks = [];
  dictationMimeType = "";
  dictationStopReason = "";
  dictationDiscard = false;
  dictationRecordStartedAt = 0;
  dictationSpeechDetected = false;
}

function startDictationSilenceMonitor(stream, generation) {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) {
    return;
  }

  try {
    dictationAudioContext = new AudioContextConstructor();
    const source = dictationAudioContext.createMediaStreamSource(stream);
    dictationAnalyser = dictationAudioContext.createAnalyser();
    dictationAnalyser.fftSize = 2048;
    source.connect(dictationAnalyser);
  } catch (error) {
    clientLog("dictation_monitor_error", { name: error.name, message: error.message }, "error");
    return;
  }

  const samples = new Uint8Array(dictationAnalyser.fftSize);
  const tick = () => {
    if (generation !== dictationGeneration || !dictationActive || !dictationAnalyser) {
      return;
    }

    dictationAnalyser.getByteTimeDomainData(samples);
    let sumSquares = 0;
    for (const sample of samples) {
      const normalized = (sample - 128) / 128;
      sumSquares += normalized * normalized;
    }
    const rms = Math.sqrt(sumSquares / samples.length);
    const now = Date.now();

    if (rms >= dictationSilenceThreshold) {
      dictationSpeechDetected = true;
      dictationSilenceStartedAt = null;
    } else if (dictationSpeechDetected) {
      dictationSilenceStartedAt ||= now;
      if (now - dictationSilenceStartedAt >= dictationSilenceMs) {
        stopIdleDictation("silence");
        return;
      }
    } else if (now - dictationRecordStartedAt >= dictationNoSpeechMs) {
      stopIdleDictation("no speech");
      return;
    }

    dictationAnimationFrame = requestAnimationFrame(tick);
  };

  dictationAnimationFrame = requestAnimationFrame(tick);
}

function stopIdleDictation(reason = "manual", { discard = false } = {}) {
  if (!dictationActive) {
    return;
  }

  dictationStopReason = reason;
  dictationDiscard = dictationDiscard || discard;
  dictationActive = false;
  dictationTranscribing = !dictationDiscard;
  clearDictationMonitor();
  setStatus(dictationDiscard ? "Idle" : "Transcribing speech", dictationDiscard ? "idle" : "live");
  updateSessionButtons();

  if (dictationRecorder && dictationRecorder.state !== "inactive") {
    try {
      dictationRecorder.requestData();
    } catch (error) {
      clientLog("dictation_request_data_error", { name: error.name, message: error.message }, "error");
    }
    dictationRecorder.stop();
  } else {
    finishIdleDictation(dictationGeneration).catch((error) => {
      log("dictation finish error", error.message);
    });
  }
}

async function finishIdleDictation(generation) {
  const chunks = dictationChunks.slice();
  const mimeType = dictationMimeType || dictationRecorder?.mimeType || chunks[0]?.type || "audio/webm";
  const stopReason = dictationStopReason;
  const discard = dictationDiscard;

  stopDictationTracks();
  if (discard || generation !== dictationGeneration) {
    dictationTranscribing = false;
    clearDictationMonitor();
    resetDictationCaptureState();
    updateSessionButtons();
    releaseWakeLock("dictation");
    return;
  }

  if (!chunks.length) {
    dictationTranscribing = false;
    resetDictationCaptureState();
    setStatus("No speech detected", "error");
    showSubtitleText(pageFr("I could not hear a question."));
    clientLog("dictation_empty", { stopReason }, "error");
    updateSessionButtons();
    releaseWakeLock("dictation");
    return;
  }

  const audioBlob = new Blob(chunks, { type: mimeType });
  if (!audioBlob.size) {
    dictationTranscribing = false;
    resetDictationCaptureState();
    setStatus("No speech detected", "error");
    showSubtitleText(pageFr("I could not hear a question."));
    clientLog("dictation_empty_blob", { stopReason }, "error");
    updateSessionButtons();
    releaseWakeLock("dictation");
    return;
  }

  dictationAbortController = new AbortController();
  try {
    clientLog("dictation_transcribe_sent", {
      bytes: audioBlob.size,
      mimeType: audioBlob.type,
      stopReason,
      durationMs: Date.now() - dictationRecordStartedAt,
    });
    const output = await callAudioTranscription(audioBlob, dictationAbortController.signal);
    if (generation !== dictationGeneration) {
      return;
    }
    const transcript = String(output.text || "").trim();
    if (!transcript) {
      setStatus("No speech detected", "error");
      showSubtitleText(pageFr("I could not hear a question."));
      clientLog("dictation_transcript_empty", { model: output.model || "" }, "error");
      return;
    }

    clientLog("dictation_transcribed", {
      model: output.model || "",
      length: transcript.length,
    });
    await sendTextChatMessage(transcript, { source: "dictation" });
  } catch (error) {
    if (error.name === "AbortError") {
      return;
    }
    const message = `Dictation failed: ${error.message}`;
    showSubtitleText(message);
    setStatus("Dictation error", "error");
    log("dictation error", error.message);
    clientLog("dictation_error", { error: error.message }, "error");
  } finally {
    if (generation === dictationGeneration) {
      dictationTranscribing = false;
      dictationAbortController = null;
      resetDictationCaptureState();
      updateSessionButtons();
      releaseWakeLock("dictation");
    }
  }
}

async function startIdleDictation() {
  if (sessionRunning || dictationActive || dictationTranscribing || textChatInFlight) {
    return;
  }

  const unavailableReason = dictationUnavailableReason();
  if (unavailableReason) {
    throw new Error(unavailableReason);
  }

  const generation = ++dictationGeneration;
  dictationDiscard = false;
  dictationChunks = [];
  dictationMimeType = chooseDictationMimeType();
  dictationRecordStartedAt = Date.now();
  dictationSpeechDetected = false;
  dictationSilenceStartedAt = null;

  setConversationActive(true);
  setStatus("Requesting microphone", "live");
  updateSessionButtons();
  requestWakeLock("dictation");

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    if (generation !== dictationGeneration) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    const recorderOptions = dictationMimeType ? { mimeType: dictationMimeType } : {};
    const recorder = new MediaRecorder(stream, recorderOptions);
    dictationStream = stream;
    dictationRecorder = recorder;
    dictationMimeType = recorder.mimeType || dictationMimeType || "audio/webm";

    recorder.addEventListener("dataavailable", (event) => {
      if (event.data?.size) {
        dictationChunks.push(event.data);
      }
    });
    recorder.addEventListener("stop", () => {
      finishIdleDictation(generation).catch((error) => {
        log("dictation finish error", error.message);
      });
    }, { once: true });
    recorder.addEventListener("error", (event) => {
      clientLog("dictation_recorder_error", {
        name: event.error?.name || "",
        message: event.error?.message || "Recorder error",
      }, "error");
      stopIdleDictation("recorder error");
    });

    recorder.start(250);
    dictationActive = true;
    dictationTranscribing = false;
    setStatus("Dictation listening", "live");
    updateSessionButtons();
    startDictationSilenceMonitor(stream, generation);
    dictationMaxTimer = window.setTimeout(() => {
      stopIdleDictation("max duration");
    }, dictationMaxMs);
    clientLog("dictation_started", { mimeType: dictationMimeType });
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop());
    dictationActive = false;
    dictationTranscribing = false;
    resetDictationCaptureState();
    updateSessionButtons();
    releaseWakeLock("dictation");
    throw error;
  }
}

function cancelIdleDictation(reason = "dictation cancelled") {
  dictationGeneration += 1;
  dictationAbortController?.abort();
  dictationAbortController = null;
  if (dictationActive) {
    stopIdleDictation(reason, { discard: true });
  } else {
    clearDictationMonitor();
    stopDictationTracks();
    dictationActive = false;
    dictationTranscribing = false;
    resetDictationCaptureState();
    updateSessionButtons();
    releaseWakeLock("dictation");
  }
}

function setMicrophoneEnabled(enabled) {
  if (localAudioTrack) {
    localAudioTrack.enabled = enabled;
  }
  updateMicrophoneToggle();
  const microphoneState = enabled ? "enabled" : userMicrophoneOpen ? "muted during tool work" : "closed by user";
  log("microphone", microphoneState);
  clientLog("microphone", {
    enabled,
    activeResponseId,
    activeAudioResponseId,
    toolCallsInFlight,
    awaitingToolResponse,
  });

  if (microphoneEnableTimer) {
    clearTimeout(microphoneEnableTimer);
    microphoneEnableTimer = null;
  }

  if (!enabled) {
    microphoneEnableTimer = window.setTimeout(() => {
      microphoneEnableTimer = null;
      if (localAudioTrack && canEnableMicrophone()) {
        localAudioTrack.enabled = true;
        updateMicrophoneToggle();
        log("microphone", "auto re-enabled after audio watchdog");
        clientLog("microphone_watchdog_reenabled", {
          activeResponseId,
          activeAudioResponseId,
          toolCallsInFlight,
          awaitingToolResponse,
        });
      } else {
        clientLog("microphone_watchdog_deferred", {
          activeResponseId,
          activeAudioResponseId,
          toolCallsInFlight,
          awaitingToolResponse,
        });
      }
    }, 30000);
  }
}

function canEnableMicrophone() {
  // VOICE-AGENT-207: a playing video keeps the mic shut, or its soundtrack becomes turns.
  return userMicrophoneOpen && !videoModalOpen;
}

function syncMicrophone(reason) {
  const enabled = canEnableMicrophone();
  setMicrophoneEnabled(enabled);
  clientLog("microphone_sync", {
    reason,
    enabled,
    activeResponseId,
    activeAudioResponseId,
    toolCallsInFlight,
    awaitingToolResponse,
  });
}

async function toggleMicrophone() {
  if (!sessionRunning) {
    userMicrophoneOpen = true;
    start().catch((error) => {
      const permissionDenied = error.name === "NotAllowedError" || error.name === "SecurityError";
      setStatus(permissionDenied ? "Microphone permission denied" : "Voice start failed", "error");
      clientLog("live_voice_start_error", { message: error.message }, "error");
      cleanupConnection();
      setSessionRunning(false);
      // Refused, or no microphone on this machine.
      if (permissionDenied || error.name === "NotFoundError") offerTypingInstead();
    });
    return;
  }

  userMicrophoneOpen = !userMicrophoneOpen;
  if (!userMicrophoneOpen && liveAudioSender && liveSilenceTrack) {
    await liveAudioSender.replaceTrack(liveSilenceTrack);
    localStream?.getTracks().forEach((track) => track.stop());
    localStream = undefined;
    localAudioTrack = undefined;
  }
  if (userMicrophoneOpen && !localAudioTrack) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: {
        echoCancellation: true, noiseSuppression: true, autoGainControl: true,
      } });
      if (!sessionRunning || !liveAudioSender) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      localStream = stream;
      localAudioTrack = stream.getAudioTracks()[0];
      await liveAudioSender.replaceTrack(localAudioTrack);
      attachTrackDiagnostics(localAudioTrack, "microphone");
    } catch (error) {
      userMicrophoneOpen = false;
      setStatus("Microphone unavailable", "error");
      clientLog("live_microphone_error", { message: error.message }, "error");
    }
  }
  syncMicrophone("manual microphone toggle");
  log("microphone switch", userMicrophoneOpen ? "open" : "closed");
}

// ---------------------------------------------------------------------------------------------
// VOICE-AGENT-158 — Look: a photo becomes a question
//
// The whole path in one place, in order: a click opens the source menu, a source opens a file
// input, the file is decoded and resized here in the browser, the preview asks for confirmation,
// the confirmed bytes are deposited on the API through /tool/vision-upload, and the reference that
// comes back rides the ordinary /text-chat turn as `image_ref`.
//
// Three things this deliberately does NOT do:
//   - No getUserMedia and no viewfinder in the page. `capture="environment"` hands the job to the
//     system camera, which already has the permission prompt, the flash, the focus and the retake;
//     a refusal there lands as "no file chosen" and cannot touch a running audio session, which is
//     the acceptance criterion for the permission case.
//   - No image on the WebRTC data channel, ever. Its maximum message size is the subject of
//     VOICE-AGENT-109, and the bytes travel over HTTP instead. On the voice path only the
//     bounded structured result travels, as an injected turn (see sendLookVoiceTurn).
//   - No bytes kept after the deposit. What survives the turn is an object URL for the local
//     thumbnail and a filename; the API owns the image for thirty days under a name of its own
//     (FASTAPI-TEXT2SQL-275).
//
// VOICE-AGENT-180 added the voice half, which is three separate problems and not one:
//   1. Opening the system camera backgrounds the page, and a live WebRTC session may not
//      survive it. Handled by the capture hold plus the healing pass below, which also MEASURE
//      the outcome (`look_session_guard`) on the real devices, since that verdict cannot be had
//      from a desktop.
//   2. The user triggers the turn, not the model, so the event has to be injected into the
//      Realtime conversation and a response asked for afterwards (the VOICE-AGENT-106 order,
//      with the VOICE-AGENT-094 watchdog behind it).
//   3. The search runs here instead of being called by the model, because the model must never
//      be handed `image_ref`: one photo is read once (about four cents), and a recovery
//      re-query must not be able to read it again.
// ---------------------------------------------------------------------------------------------

// The system camera is a foreign app with the screen, so the page goes to the background and
// comes back. Two things can be broken on the way back, the peer connection and the microphone
// track, and they are broken differently, so they are healed differently. The hold stops the
// ordinary reconnect machinery from firing into a background page; the healing pass runs once,
// in the foreground, when the page has the screen again.
//
// The ceiling exists for the platforms where nothing announces the return. A desktop file dialog
// fires no visibilitychange (the page stays visible), and `focus` is not guaranteed either; the
// hold must not outlive the gesture and leave a genuinely dead session unrepaired.
const LOOK_CAPTURE_HOLD_CEILING_MS = 45000;

function beginLookCaptureHold(source) {
  if (!sessionRunning) {
    return;
  }
  lookCaptureHoldActive = true;
  lookCaptureHoldSource = source;
  lookCaptureHoldStartedAt = performance.now();
  if (lookCaptureHoldTimer) {
    window.clearTimeout(lookCaptureHoldTimer);
  }
  lookCaptureHoldTimer = window.setTimeout(() => {
    lookCaptureHoldTimer = null;
    endLookCaptureHold("ceiling");
  }, LOOK_CAPTURE_HOLD_CEILING_MS);
  clientLog("look_session_guard", {
    phase: "hold_started",
    source,
    ...voiceSessionSnapshot(),
  });
}

// Idempotent: the return is announced by whichever of visibilitychange, focus, the file arriving
// or the picker's `cancel` gets there first, and on a phone several of them will.
function endLookCaptureHold(reason) {
  if (!lookCaptureHoldActive) {
    return;
  }
  // Read before the clear, which drops it: the healing pass owes a held reconnect its own reason,
  // because that is the one carrying the resume payload built when the connection went.
  const deferredReason = lookDeferredReconnectReason;
  clearLookCaptureHold();
  healVoiceSessionAfterCapture(reason, deferredReason);
}

// Drops the hold without healing, for the one case where there is nothing left to heal.
function clearLookCaptureHold() {
  lookCaptureHoldActive = false;
  lookDeferredReconnectReason = "";
  if (lookCaptureHoldTimer) {
    window.clearTimeout(lookCaptureHoldTimer);
    lookCaptureHoldTimer = null;
  }
}

function voiceSessionSnapshot() {
  return {
    sessionRunning,
    connectionState: pc?.connectionState || null,
    iceConnectionState: pc?.iceConnectionState || null,
    dataChannelState: dc?.readyState || null,
    micReadyState: localAudioTrack?.readyState || null,
    micMuted: localAudioTrack?.muted ?? null,
    micEnabled: localAudioTrack?.enabled ?? null,
    visibilityState: document.visibilityState,
  };
}

// The acceptance criterion in prose: "the microphone still works on the way back, with no page
// reload and no catch-up click". Three degrees of damage, three answers.
//
// It also writes the verdict the ticket asks for. `look_session_guard` carries the session state
// before and after every capture, so the question "does <input capture> survive a voice session
// on iPhone and on iPad" is answered by the first real use on each device instead of by a
// promise: `actions: []` means the camera cost nothing, `mic_replaced` means the track died and
// was bought back, `reconnect` means the session itself went.
async function healVoiceSessionAfterCapture(reason, deferredReconnectReason = "") {
  const holdMs = lookCaptureHoldStartedAt
    ? Math.round(performance.now() - lookCaptureHoldStartedAt)
    : null;
  const before = voiceSessionSnapshot();
  if (!sessionRunning || manuallyStopped) {
    clientLog("look_session_guard", { phase: "skipped", reason, hold_ms: holdMs, ...before });
    return;
  }
  const actions = [];
  // Cheapest first: main-thread timers are throttled in the background, so the keepalive cadence
  // has holes in it. Pump bytes now, before judging the connection on a stale state.
  sendKeepAlivePing();
  if (!localAudioTrack || localAudioTrack.readyState === "ended") {
    actions.push("mic_replaced");
    const replaced = await replaceLocalAudioTrack("look capture returned");
    if (!replaced) {
      actions.push("mic_replace_failed");
    }
  }
  const channelDown = !dc || dc.readyState !== "open";
  const peerDown = !pc || pc.connectionState === "failed" || pc.connectionState === "disconnected";
  if (channelDown || peerDown) {
    actions.push("reconnect");
    // The reason of the reconnect that was held, when there was one: it carries the resume
    // payload built at the moment the connection went, which a generic reason would not.
    scheduleReconnect(deferredReconnectReason || `look capture returned (${reason})`, 500);
  } else {
    syncMicrophone(`look capture returned (${reason})`);
  }
  clientLog("look_session_guard", {
    phase: "healed",
    reason,
    source: lookCaptureHoldSource,
    hold_ms: holdMs,
    actions,
    before,
    after: voiceSessionSnapshot(),
  }, actions.length ? "error" : "info");
}

// A microphone track that ended cannot be revived, only replaced. Done on the existing sender
// rather than by rebuilding the session: replaceTrack needs no renegotiation, so the
// conversation, its context and the model's turn all survive the swap.
async function replaceLocalAudioTrack(reason) {
  if (!pc) {
    return false;
  }
  const sender = pc.getSenders().find((candidate) => !candidate.track || candidate.track.kind === "audio");
  if (!sender || typeof sender.replaceTrack !== "function") {
    return false;
  }
  const generation = connectionGeneration;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (error) {
    clientLog("microphone_track_replace_error", {
      reason,
      name: error.name,
      message: error.message,
    }, "error");
    return false;
  }
  // The session may have been rebuilt while the permission round-trip was in flight, and the new
  // one has its own track on its own sender. Dropping this one is the whole correction.
  if (generation !== connectionGeneration) {
    stream.getTracks().forEach((track) => track.stop());
    return false;
  }
  const nextTrack = stream.getAudioTracks()[0];
  if (!nextTrack) {
    stream.getTracks().forEach((track) => track.stop());
    return false;
  }
  try {
    await sender.replaceTrack(nextTrack);
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    clientLog("microphone_track_replace_error", {
      reason,
      stage: "replaceTrack",
      name: error.name,
      message: error.message,
    }, "error");
    return false;
  }
  const previousStream = localStream;
  localStream = stream;
  localAudioTrack = nextTrack;
  previousStream?.getTracks().forEach((track) => track.stop());
  attachTrackDiagnostics(nextTrack, "microphone (replaced)");
  clientLog("microphone_track_replaced", {
    reason,
    label: nextTrack.label,
    readyState: nextTrack.readyState,
    muted: nextTrack.muted,
  });
  syncMicrophone("microphone track replaced");
  return true;
}

// The resize is what decides the latency of a picture turn, not the model. 1024 px on the long
// side is also what the cost was calculated against: at detail "high" the API bills about
// ceil(1024/32)² patches, and a 4000 px phone photo would multiply that for indices no sharper.
// q0.8 keeps a poster's credits block readable, which is the single most discriminating clue.
const LOOK_MAX_EDGE_PX = 1024;
const LOOK_JPEG_QUALITY = 0.8;
// The browser converts to JPEG on the way out whatever came in, which is also how an iPhone HEIC
// becomes something the API accepts: it refuses HEIC by decision (FASTAPI-TEXT2SQL-279) rather
// than carry an image decoder, so the conversion belongs here, where the photo still is.
const LOOK_UPLOAD_MIME = "image/jpeg";

// Arbitrage 4 of VOICE-AGENT-179: two entries now, photo library and camera, and a structure that
// takes a third without a rewrite. Hence a list the menu is built from, not two hardcoded buttons.
const LOOK_MENU_ITEMS = [
  { id: "camera", label: "Take a photo", icon: "📷", source: "camera", requiresCamera: true },
  { id: "library", label: "Choose from library", icon: "🖼️", source: "library" },
];

function lookFileInputFor(source) {
  return source === "camera" ? lookCameraInput : lookLibraryInput;
}

// A desktop with no camera should not offer to take a photo. `enumerateDevices()` reports the
// KINDS of devices without any permission (only the labels are gated), so this needs no prompt.
// It fails open on purpose: a browser that will not answer gets the entry enabled, because a
// pointless file picker is a smaller failure than a control that is missing for no visible reason.
async function probeLookCameraAvailability() {
  try {
    if (!navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    lookCameraAvailable = devices.some((device) => device.kind === "videoinput");
  } catch {
    lookCameraAvailable = true;
  }
}

function buildLookMenu() {
  lookMenu.replaceChildren();
  for (const item of LOOK_MENU_ITEMS) {
    if (item.requiresCamera && !lookCameraAvailable) {
      continue;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "lookMenuItem";
    button.dataset.lookSource = item.source;
    button.setAttribute("role", "menuitem");
    const icon = document.createElement("span");
    icon.className = "lookMenuItemIcon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = item.icon;
    const label = document.createElement("span");
    label.className = "lookMenuItemLabel";
    label.textContent = pageFr(item.label);
    button.append(icon, label);
    button.addEventListener("click", () => {
      closeLookMenu();
      pickLookImage(item.source);
    });
    lookMenu.append(button);
  }
}

function openLookMenu() {
  buildLookMenu();
  lookMenu.hidden = false;
  lookMenuOpen = true;
  lookToggleButton.setAttribute("aria-expanded", "true");
  const first = lookMenu.querySelector(".lookMenuItem");
  if (first) {
    first.focus();
  }
}

function closeLookMenu({ restoreFocus = false } = {}) {
  if (!lookMenuOpen) {
    return;
  }
  lookMenu.hidden = true;
  lookMenuOpen = false;
  lookToggleButton.setAttribute("aria-expanded", "false");
  if (restoreFocus) {
    lookToggleButton.focus();
  }
}

function toggleLook() {
  if (lookMenuOpen) {
    closeLookMenu({ restoreFocus: true });
    return;
  }
  openLookMenu();
}

// The same input element is reused for a retake, so its value is cleared first: picking the same
// file twice fires no `change` event otherwise, and a retake of the identical photo would hang.
function pickLookImage(source) {
  const input = lookFileInputFor(source);
  if (!input) {
    return;
  }
  input.dataset.lookSource = source;
  input.value = "";
  // VOICE-AGENT-180: from here until the page has the screen back, the session is not to be
  // rebuilt. A no-op outside a voice session, which is why the branch lives in the guard.
  beginLookCaptureHold(source);
  input.click();
}

function lookSourceOf(input) {
  return input?.dataset?.lookSource === "camera" ? "camera" : "library";
}

async function decodeImageFile(file) {
  if (window.createImageBitmap) {
    try {
      return await window.createImageBitmap(file);
    } catch {
      // Falls through to the <img> path: Safari has historically been the one to decode a format
      // through <img> that createImageBitmap refused.
    }
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("The browser could not read this image"));
      image.decoding = "async";
      image.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function lookScaledSize(width, height) {
  const longest = Math.max(width, height);
  if (!longest || longest <= LOOK_MAX_EDGE_PX) {
    return { width: Math.max(1, width), height: Math.max(1, height), scaled: false };
  }
  const ratio = LOOK_MAX_EDGE_PX / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
    scaled: true,
  };
}

async function prepareLookImage(file) {
  const bitmap = await decodeImageFile(file);
  const sourceWidth = bitmap.width || bitmap.naturalWidth || 0;
  const sourceHeight = bitmap.height || bitmap.naturalHeight || 0;
  if (!sourceWidth || !sourceHeight) {
    throw new Error("The browser could not read this image");
  }
  const size = lookScaledSize(sourceWidth, sourceHeight);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("This browser cannot prepare the photo");
  }
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  if (typeof bitmap.close === "function") {
    bitmap.close();
  }
  const blob = await new Promise((resolve) => {
    canvas.toBlob(resolve, LOOK_UPLOAD_MIME, LOOK_JPEG_QUALITY);
  });
  if (!blob) {
    throw new Error("This browser could not encode the photo");
  }
  return {
    blob,
    width: size.width,
    height: size.height,
    sourceWidth,
    sourceHeight,
    sourceBytes: file.size || 0,
  };
}

async function handleLookFileSelected(input) {
  const file = input?.files?.[0];
  const source = lookSourceOf(input);
  // VOICE-AGENT-180: the page has the screen again, whether a photo came back or not. Released
  // before the decode, which is foreground work and can take a second on a large photo, so a
  // session that needs healing is not made to wait for it.
  endLookCaptureHold(file ? "file_selected" : "no_file");
  if (!file) {
    // A cancelled picker, or a camera permission the user refused at the system prompt. Nothing to
    // report and, by construction, nothing to undo: the audio session was held, not stopped, and
    // the release above has already checked it over.
    return;
  }
  try {
    await handleLookFile(file, source);
  } finally {
    // The same input is reused for a retake, and a picker fires no `change` for a file it already
    // holds; clearing it here is what lets the same photo be chosen twice.
    if (input) {
      input.value = "";
    }
  }
}

// VOICE-AGENT-184: the file, wherever it came from. The hidden picker is one caller and a drop
// from the desktop is the other, and they share everything that matters downstream: the same
// resize to 1024px at quality 0.8, the same confirmation overlay, the same attachment. A dropped
// file is not a second kind of photo, it is the same photo arriving through a different door.
async function handleLookFile(file, source) {
  if (!requireOpenAIKey(() => handleLookFile(file, source))) {  // VOICE-AGENT-277
    return;
  }
  const generation = ++lookCaptureGeneration;
  const startedAt = performance.now();
  setStatus("Preparing the photo", "live");
  try {
    const prepared = await prepareLookImage(file);
    if (generation !== lookCaptureGeneration) {
      return;
    }
    const resizeMs = Math.round(performance.now() - startedAt);
    discardLookPendingCapture();
    lookPendingCapture = {
      ...prepared,
      source,
      resizeMs,
      objectUrl: URL.createObjectURL(prepared.blob),
    };
    openLookPreview();
  } catch (error) {
    if (generation !== lookCaptureGeneration) {
      return;
    }
    const message = String(error?.message || error || "The photo could not be prepared");
    setStatus("Photo error", "error");
    showSubtitleText(message);
    log("look capture error", message);
    clientLog("look_capture_error", { source, stage: "prepare", error: message, bytes: file.size || 0 }, "error");
  }
}

// VOICE-AGENT-184: dropping a picture from the desktop.
//
// The listeners are on the window and they are there even when the app wants nothing from the
// drag. That is the point: with no listener the browser applies its own default and REPLACES the
// page with the dropped file. This app is a single page whose conversation lives in the tab's
// memory, so a misaimed drop destroys it without a word. The guard is the part of this feature
// that matters most, and it runs before any of the rest.
//
// The target is the whole window, not the question box. The screen is taken up by a grid or a
// detail card and the box is a one-line strip at the bottom; aiming at it is a precision gesture
// no chat application asks for. The veil is what says the whole page will do.

// Known image extensions, used only when the drag hands over no MIME type at all. Windows
// Explorer does that for a format Chrome does not know, HEIC being the one that will actually
// happen: letting it through by name means the failure arrives from the decoder, with the message
// the picker already produces ("The browser could not read this image"), rather than as a blanket
// "that is not an image" that would be a lie about the file.
const LOOK_DROP_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|bmp|avif|heif|heic|tiff?)$/i;

let lookDropDepth = 0;

function isDroppableImageFile(file) {
  if (!file) {
    return false;
  }
  if (typeof file.type === "string" && file.type.startsWith("image/")) {
    return true;
  }
  return !file.type && LOOK_DROP_IMAGE_EXTENSIONS.test(file.name || "");
}

// A drop is refused while something modal owns the screen: the confirmation overlay is a question
// waiting for an answer, a full-size viewer is a photo already being looked at, the drawer is a
// panel over the app. Two states fighting over one screen is the VOICE-AGENT-138 lesson.
function lookDropBlocked() {
  return (
    isLookPreviewOpen() ||
    isLaunchSplashActive() ||
    Boolean(document.querySelector(".videoModalOverlay")) ||
    Boolean(appMenuDrawer && !appMenuDrawer.hidden)
  );
}

// A drag from a web page carries a URL and no file; a drag from Explorer carries "Files". Read
// from `types` because `files` is empty during the drag itself, by design: the bytes are only
// handed over on the drop.
function dragCarriesFiles(event) {
  const types = event.dataTransfer?.types;
  if (!types) {
    return false;
  }
  return Array.from(types).includes("Files");
}

function showLookDropVeil() {
  if (!lookDropOverlay || !lookDropOverlay.hidden) {
    return;
  }
  lookDropOverlay.hidden = false;
}

function hideLookDropVeil() {
  lookDropDepth = 0;
  if (lookDropOverlay) {
    lookDropOverlay.hidden = true;
  }
}

function reportLookDropRefusal(message, details) {
  setStatus("Photo error", "error");
  showSubtitleText(message);
  log("look drop refused", message);
  clientLog("look_drop", { outcome: "refused", ...details });
}

async function handleLookDrop(event) {
  // Before anything else, and unconditionally: this is what stops the browser navigating to the
  // file and taking the conversation with it.
  event.preventDefault();
  const blocked = lookDropBlocked();
  hideLookDropVeil();
  if (blocked) {
    return;
  }
  const files = Array.from(event.dataTransfer?.files || []);
  if (!files.length) {
    reportLookDropRefusal(
      "Drop an image file from your computer. A picture dragged from a web page carries a link, not the file itself.",
      { reason: "no_files", types: Array.from(event.dataTransfer?.types || []).join(",") },
    );
    return;
  }
  const images = files.filter(isDroppableImageFile);
  if (!images.length) {
    const name = files[0]?.name ? ` (${files[0].name})` : "";
    reportLookDropRefusal(`That is not an image${name}. Drop a JPEG, PNG or WEBP.`, {
      reason: "not_image",
      files: files.length,
      type: files[0]?.type || "",
    });
    return;
  }
  const file = images[0];
  // Explorer is happy to hand over a whole selection. One photo is one question, so the first
  // image wins and the user is told which one, rather than losing the rest in silence or having
  // the whole gesture refused for being too generous.
  if (files.length > 1) {
    showSubtitleText(`${files.length} files dropped. Attaching the first picture: ${file.name}.`);
  }
  clientLog("look_drop", {
    outcome: "accepted",
    files: files.length,
    images: images.length,
    name: file.name || "",
    type: file.type || "",
    bytes: file.size || 0,
  });
  await handleLookFile(file, "drop");
}

function registerLookDropListeners() {
  // Every `dragover` must be prevented, not just the first: a single unprevented one and `drop`
  // never fires at all. This is the number one cause of drag and drop that "does not work".
  window.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = dragCarriesFiles(event) && !lookDropBlocked() ? "copy" : "none";
    }
  });
  // `dragenter` and `dragleave` fire once per element crossed on the way across the page, so the
  // veil is driven by a depth counter rather than by the events themselves. Without it, it
  // strobes for the whole length of the journey.
  window.addEventListener("dragenter", (event) => {
    event.preventDefault();
    if (!dragCarriesFiles(event) || lookDropBlocked()) {
      return;
    }
    lookDropDepth += 1;
    showLookDropVeil();
  });
  window.addEventListener("dragleave", () => {
    if (lookDropDepth === 0) {
      return;
    }
    lookDropDepth -= 1;
    if (lookDropDepth === 0) {
      hideLookDropVeil();
    }
  });
  window.addEventListener("drop", handleLookDrop);
  // A drag abandoned outside the window (Escape, or released over another application) leaves no
  // drop and no final dragleave on some paths, so the veil comes down on this too.
  window.addEventListener("dragend", hideLookDropVeil);
}

function openLookPreview() {
  if (!lookPendingCapture) {
    return;
  }
  lookPreviewImage.src = lookPendingCapture.objectUrl;
  lookPreviewNote.textContent = lookPreviewSummary(lookPendingCapture);
  lookPreviewOverlay.hidden = false;
  document.body.classList.add("lookPreviewOpen");
  lookPreviewUseButton.focus();
  setStatus("Confirm the photo", "live");
}

function lookPreviewSummary(capture) {
  const dimensions = `${capture.width}×${capture.height}`;
  const kb = Math.max(1, Math.round((capture.blob?.size || 0) / 1024));
  const resized = capture.sourceWidth > capture.width || capture.sourceHeight > capture.height
    ? ` (resized from ${capture.sourceWidth}×${capture.sourceHeight})`
    : "";
  return `${dimensions}, ${kb} KB${resized}`;
}

function closeLookPreview({ restoreFocus = true } = {}) {
  lookPreviewOverlay.hidden = true;
  lookPreviewImage.removeAttribute("src");
  lookPreviewNote.textContent = "";
  document.body.classList.remove("lookPreviewOpen");
  if (restoreFocus) {
    lookToggleButton.focus();
  }
}

function isLookPreviewOpen() {
  return !lookPreviewOverlay.hidden;
}

function discardLookPendingCapture() {
  if (lookPendingCapture?.objectUrl) {
    URL.revokeObjectURL(lookPendingCapture.objectUrl);
  }
  lookPendingCapture = null;
}

// Where the status goes when a photo episode ends without a question being asked: a cancelled
// preview, and since VOICE-AGENT-183 an attach too, which now ends the same way.
function restoreRestingStatus() {
  setStatus(sessionRunning ? "Listening" : "Idle", sessionRunning ? "live" : "idle");
}

function cancelLookPreview() {
  const source = lookPendingCapture?.source || "library";
  lookCaptureGeneration += 1;
  discardLookPendingCapture();
  closeLookPreview();
  restoreRestingStatus();
  clientLog("look_capture", { source, outcome: "cancelled" });
}

function retakeLookPreview() {
  const source = lookPendingCapture?.source || "library";
  lookCaptureGeneration += 1;
  discardLookPendingCapture();
  closeLookPreview({ restoreFocus: false });
  // VOICE-AGENT-184: a dropped file has no picker to reopen, so "Retake" on one falls back to the
  // library. Mapped here rather than inside pickLookImage(), which would otherwise stamp "drop"
  // onto a real file input and get it back as a source the menu never offered.
  pickLookImage(source === "camera" ? "camera" : "library");
}

async function depositLookImage(blob, signal) {
  const response = await fetch(appUrl("tool/vision-upload"), {
    method: "POST",
    headers: { "Content-Type": blob.type || LOOK_UPLOAD_MIME },
    body: blob,
    signal,
  });
  const rawBody = await response.text();
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    body = { detail: rawBody };
  }
  if (!response.ok) {
    throw new Error(lookUploadErrorMessage(response.status, body));
  }
  if (!body?.image_ref) {
    throw new Error("The photo was accepted but came back without a reference");
  }
  return body;
}

// The upstream statuses are meaningful and the proxy passes them through, so they are turned into
// something the user can act on rather than a status code. 415 is the one that will actually
// happen: a picker can still hand over a format the canvas re-encode could not normalize.
function lookUploadErrorMessage(status, body) {
  const detail = typeof body?.detail === "string" ? body.detail : "";
  if (status === 415) {
    return detail || "That image format is not accepted. JPEG, PNG and WEBP are.";
  }
  if (status === 413) {
    return detail || "That photo is too large to send.";
  }
  return detail || `The photo could not be sent (${status})`;
}

// The attached photo, as the chip under the control row. The label is short on purpose: the
// thumbnail says what it is, and the rest of the row is already crowded.
function renderLookAttachment() {
  if (lookAttachedImage) {
    lookAttachmentThumb.src = lookAttachedImage.objectUrl;
    lookAttachmentLabel.textContent = pageFr(lookAttachedImage.source === "camera" ? "Photo" : "Picture");
    lookAttachment.hidden = false;
  } else {
    lookAttachment.hidden = true;
    lookAttachmentThumb.removeAttribute("src");
    lookAttachmentLabel.textContent = "";
  }
  // VOICE-AGENT-181: attaching a photo gives the turn something to send and removing it takes it
  // away, so the submit button follows the chip. releaseLookAttachment() ends up here too, which
  // is why it does not sync on its own.
  syncQuestionInputUi();
}

// Called on New conversation and whenever the user removes the chip. The object URL is the only
// thing the browser still holds of the image, so revoking it IS releasing the capture; the copy
// the API keeps is its own, under its own name, for thirty days.
function releaseLookAttachment(reason = "released") {
  if (!lookAttachedImage) {
    return;
  }
  const { source, imageRef } = lookAttachedImage;
  if (lookAttachedImage.objectUrl) {
    URL.revokeObjectURL(lookAttachedImage.objectUrl);
  }
  lookAttachedImage = null;
  renderLookAttachment();
  log("look image released", reason);
  clientLog("look_capture", { source, outcome: "released", reason, image_ref: imageRef });
}

function activeLookImageRef() {
  return lookAttachedImage?.imageRef || "";
}

// VOICE-AGENT-183: attaching is not sending, so an attached photo has two lives and `armed` is
// the first one. Armed means deposited on the API, shown as the chip, and not yet asked about by
// anything. The turn the user actually submits spends it: the arrow, Enter, or the next sentence
// spoken into a live session, and the words of that turn are the question. Afterwards the same
// photo stays attached under the VOICE-AGENT-179 rule, where a follow-up is answered from the
// entity that was resolved rather than by reading the picture a second time.
function armedLookImageRef() {
  return lookAttachedImage?.armed ? lookAttachedImage.imageRef : "";
}

// Spent BEFORE the search starts, never after. Two transcripts can land while one picture search
// is still running, and the second must not fire the same photo again at four cents a reading.
function consumeArmedLookImage({ trigger, mode }) {
  const imageRef = armedLookImageRef();
  if (!imageRef) {
    return "";
  }
  lookAttachedImage.armed = false;
  clientLog("look_capture", {
    outcome: "sent",
    // What turned the photo into a question: the submit arrow or Enter ("typed"), or a sentence
    // spoken while it was armed ("spoken"). The attach itself never does, which is the ticket.
    trigger,
    mode,
    // Kept under its old name so one harvest covers both eras of the log: what it means is "this
    // photo cost the audio session", which only the text path still does, and only at send time.
    session_stopped: mode === "text" && sessionRunning,
    source: lookAttachedImage.source,
    image_ref: imageRef,
    ...voiceSessionSnapshot(),
  });
  return imageRef;
}

// VOICE-AGENT-180. The voice half of a picture turn, which the model did not ask for.
//
// Why the browser runs the search itself instead of letting the model call query_text2sql: the
// model must never be handed `image_ref`. It is the same rule the server applies to
// text_tool_definitions() and it has a price behind it: one photo is read once, for about four
// cents, and a model free to pass the reference could read it again on every recovery re-query.
// So the search happens here, once, and what reaches the model is its result.
//
// What reaches the model, precisely: a bracketed user turn carrying the structured result. Not
// the image (VOICE-AGENT-109 owns the channel's size limit and an image has no business on it),
// and not a summary written here either. The agent must speak from the clues the vision model
// read and the rows the catalogue returned, which is the VOICE-AGENT-044 grounding guardrail
// arriving by a new door. The rules for reading this block are in the session instructions
// (`VISION_TURN_INSTRUCTIONS` in app/main.py), where they are written once for both modes; this
// prefix only says what the block is and where it came from.
const LOOK_VOICE_TURN_PREFIX =
  "[Photo turn: the user has just shown you a photo. You did not see it: a vision model read it "
  + "server-side and the catalogue answered what it read. Everything known about the picture and "
  + "the answer is the query_text2sql result below, including its vision_evidence. Answer the "
  + "user now from this block, as someone who recognises the picture, without describing how it "
  + "was read; do not call query_text2sql again for this photo.]";

// VOICE-AGENT-183, the spoken half of the arming rule. A voice session has no Enter key: its
// submission is speech, so the sentence said while a photo is armed is what asks about it.
//
// Why it has to be intercepted here rather than left to the model: the model is never told a
// photo exists (it holds no `image_ref`, by the VOICE-AGENT-180 rule), so a spoken "what film is
// this?" would be answered blind, on a picture nothing has read. The turn is therefore taken over
// by the browser, which runs the search itself and injects the result, exactly as it does for the
// typed trigger.
//
// The model has usually started a response by the time a transcript lands. sendLookVoiceTurn
// cancels it, which is the same interruption a photo has always performed on a sentence in
// progress; the cost is at worst half a word spoken before the answer proper.
//
// Returns true when it has taken the turn over, so the caller knows not to treat it as ordinary.
function startArmedLookTurnFromTranscript(transcript) {
  // No channel, nothing to inject into. Belt and braces: a transcript cannot arrive without one.
  if (!dc || dc.readyState !== "open") {
    return false;
  }
  const capture = lookAttachedImage;
  const imageRef = consumeArmedLookImage({ trigger: "spoken", mode: "voice" });
  if (!imageRef) {
    return false;
  }
  // Fire and forget, like the verbose re-fetch it stands in for: the event handler must not be
  // held open for the length of a vision search, and sendLookVoiceTurn owns its own failure path.
  void sendLookVoiceTurn(imageRef, capture, { words: transcript, trigger: "spoken" });
  return true;
}

async function sendLookVoiceTurn(imageRef, capture, options = {}) {
  // Two triggers since VOICE-AGENT-183, and they differ only in where the words come from.
  //
  //   - "typed": the words are the ones in the question box, which may be empty. Nothing has
  //     announced this turn yet, so the bookkeeping below does it.
  //   - "spoken": the user said something while a photo was armed, and THAT sentence is the
  //     question about it. The transcript handler has already made it a user turn (subtitle lane,
  //     retained context, lastUserTranscript), so it is passed in here and not announced twice.
  //
  // What is never used, in either case, is an OLD spoken transcript: it has already been sent as
  // its own turn and probably answered, and pairing the photo with it would ask the same question
  // twice. A photo on its own remains the nominal gesture ("what is this?").
  const trigger = options.trigger === "spoken" ? "spoken" : "typed";
  const spokenTrigger = typeof options.words === "string";
  const words = spokenTrigger ? options.words.trim() : questionInput.value.trim();
  if (!spokenTrigger && words) {
    questionInput.value = "";
    syncQuestionInputUi();
  }

  // A photo is an interruption, exactly like starting to speak or sending a typed turn. The
  // alternative, queueing it behind the end of the agent's sentence, would be the only queue in
  // the application, and it would make the gesture feel broken on the one device it is for.
  const interruptedResponse = Boolean(activeResponseId);
  const interruptedAudio = Boolean(activeAudioResponseId);
  if (interruptedResponse) {
    sendEvent({ type: "response.cancel" });
    activeResponseId = null;
  } else if (spokenTrigger) {
    // VOICE-AGENT-183: on the spoken trigger the server created its own response the moment the
    // speech was committed, and the transcript that brought us here arrives after it. If that
    // `response.created` has not reached us yet, the branch above does not fire and the model
    // speaks a blind answer over the picture search. So the cancel goes out anyway; the worst
    // case is an "no active response" error event in the log, which is the trade the forced
    // verbose re-fetch has made from this same handler since VOICE-AGENT-107.
    sendEvent({ type: "response.cancel" });
  }
  if (interruptedAudio) {
    sendEvent({ type: "output_audio_buffer.clear" });
    activeAudioResponseId = null;
  }
  if (interruptedResponse || interruptedAudio) {
    resetSpokenAudioHighlightState();
    resetRealtimeSpokenSubtitles({ clearVisible: spokenSubtitlesEnabled() });
  }
  // VOICE-AGENT-183: the speech commit that opened this turn armed the fallback that asks for a
  // response when the model produced none within 1200ms. It must not fire behind a picture
  // search: it would create a response on a conversation that has not been told about the photo
  // yet, and the agent would answer the question blind while the block was still being fetched.
  clearResponseFallback();

  const transcript = words || "📷 Photo";
  if (!spokenTrigger) {
    userTurnSerial += 1;
    lastUserTranscript = transcript;
    activeUiLanguage = detectUiLanguageFromText(words);
    addRetainedContext({ type: "user", text: transcript });
    showUserSubtitleText(transcript);
  }

  const args = { query: words, ui_language: activeUiLanguage };
  // Counted as tool work, because that is what it is: the mic mutes for the duration and comes
  // back when the model speaks, which is the same contract as a call the model made itself.
  toolCallsInFlight += 1;
  syncMicrophone("look photo turn started");
  setStatus("Reading the photo", "live");
  // VOICE-AGENT-146: the screen moves off the previous grid before the answer arrives, so a
  // picture turn never leaves the voice talking about one thing while the screen shows another.
  // VOICE-AGENT-186: and what it moves to is the photo itself, in large, with the words under it.
  setLoadingResults(words, args.ui_language, { imageUrl: capture?.objectUrl || "", question: words });
  // VOICE-AGENT-111: the vision pre-stage plus the pipeline is the longest tool call in the
  // application (the target is under five seconds, not under one), and the response.cancel above
  // has just removed whatever was covering the silence. The early delay, because nothing else is
  // going to speak.
  const holdingLineTimer = scheduleHoldingLine("look_photo", HOLDING_LINE_DELAY_MS);
  const startedAt = performance.now();
  let output;
  let searchMs = null;
  // The same shape as handleFunctionCall, and for the same reasons: the render happens on both
  // branches (a failed picture turn must still move the screen off the previous grid), the
  // holding line is cancelled whatever happened so it cannot speak behind the answer, and the
  // tool-work counter is only released once all of that is done, so the microphone does not
  // re-open for the half second between the answer arriving and the model being asked to speak.
  try {
    output = await callText2Sql(args, { imageRef });
    searchMs = Math.round(performance.now() - startedAt);
    await renderText2SqlResult(output, args);
  } catch (error) {
    searchMs ??= Math.round(performance.now() - startedAt);
    output = { error: error.message };
    clientLog("look_voice_turn_error", {
      stage: "search",
      image_ref: imageRef,
      error: error.message,
      search_ms: searchMs,
    }, "error");
    await renderText2SqlResult(output, args);
  } finally {
    cancelHoldingLine(holdingLineTimer);
    toolCallsInFlight = Math.max(0, toolCallsInFlight - 1);
  }

  // The channel may have gone while the photo was being read (the capture that preceded this is
  // exactly the event that can take it). Nothing to inject into, and the guard above is already
  // healing it; the screen keeps the answer, which is what the user is looking at.
  if (!dc || dc.readyState !== "open") {
    clientLog("look_voice_turn_error", {
      stage: "inject",
      image_ref: imageRef,
      error: "data channel is not open",
      search_ms: searchMs,
      ...voiceSessionSnapshot(),
    }, "error");
    setStatus("Photo answer on screen", "error");
    return { injected: false, searchMs, output };
  }

  awaitingToolResponse = true;
  const block = lookVoiceTurnBlock(output);
  // VOICE-AGENT-109: the structured result is subject to the same ceiling as every other tool
  // output, so it is fitted before it is sent rather than discovered to be too big by a throwing
  // send. The prefix and the event envelope are taken out of the budget first.
  const budget = dataChannelBudgetBytes() - serializedByteSize(LOOK_VOICE_TURN_PREFIX) - 1024;
  const fitted = fitLookVoiceTurnBlock(block, budget);
  const payload = fitted.fits ? fitted.output : lookVoiceTurnMinimalBlock(block);
  const text = [LOOK_VOICE_TURN_PREFIX, JSON.stringify(payload)].join("\n");
  // VOICE-AGENT-109, learned the hard way in handleFunctionCall: a send can THROW when the
  // channel's real maximum is below the one it reports, and a throw here would skip the three
  // recovery calls below. awaitingToolResponse is already true, so that would leave the mic muted
  // on a session nothing is going to un-wedge, the exact deadlock VOICE-AGENT-094 exists for.
  // Hence the send in a try, the recovery in a finally, and a minimal block as the second chance.
  let injected = false;
  try {
    injected = sendLookVoiceTurnItem(text);
  } catch (error) {
    clientLog("look_voice_turn_error", {
      stage: "send",
      image_ref: imageRef,
      error: error.message,
      attempted_bytes: serializedByteSize(text),
      budget_bytes: dataChannelBudgetBytes(),
      channel_reported_max: dataChannelReportedMaxMessageSize(),
      channel_effective_max: dataChannelMaxMessageSize(),
    }, "error");
    try {
      injected = sendLookVoiceTurnItem(
        [LOOK_VOICE_TURN_PREFIX, JSON.stringify(lookVoiceTurnMinimalBlock(block))].join("\n"),
      );
    } catch (fallbackError) {
      clientLog("look_voice_turn_error", {
        stage: "send_fallback",
        image_ref: imageRef,
        error: fallbackError.message,
      }, "error");
    }
  } finally {
    // VOICE-AGENT-106 order: the result first, the request for a response after it, through the
    // helper that waits for a free response slot instead of being rejected. VOICE-AGENT-094
    // behind it, because awaitingToolResponse above keeps the mic muted until something answers.
    requestRealtimeResponseAfterToolOutput();
    scheduleToolResponseWatchdog();
    syncMicrophone("look photo turn injected");
  }
  addRetainedContext({
    type: "tool",
    tool_name: "query_text2sql",
    ...compactToolContext(args, output),
  });
  clientLog("look_voice_turn", {
    image_ref: imageRef,
    source: capture?.source || "",
    // VOICE-AGENT-183: which gesture asked the question, the arrow/Enter or a spoken sentence.
    trigger,
    words: words.length,
    interruptedResponse,
    interruptedAudio,
    search_ms: searchMs,
    result_count: output?.result_count ?? null,
    error: output?.error || "",
    error_code: output?.error_code || "",
    vision_candidate_count: Array.isArray(output?.vision_evidence?.candidates)
      ? output.vision_evidence.candidates.length
      : null,
    vision_dominant: output?.vision_evidence?.dominant ?? null,
    vision_about_image: output?.vision_evidence?.about_image ?? null,
    vision_cached: output?.vision_evidence?.cached ?? null,
    injected: Boolean(injected),
    truncated: Boolean(fitted.truncated),
    fits: Boolean(fitted.fits),
    // How far down LOOK_EVIDENCE_SHED_STEPS this turn had to go. 0 is the expected value and the
    // measured one for a nominal photo; anything above 2 says the API is sending more evidence
    // prose than the channel can hold and that its caps, not this shedder, are the place to look.
    evidence_steps: fitted.evidenceSteps ?? 0,
    sent_bytes: serializedByteSize(text),
    budget_bytes: dataChannelBudgetBytes(),
  }, injected ? "info" : "error");
  return { injected: Boolean(injected), searchMs, output };
}

// VOICE-AGENT-180. A picture turn's block has one part the ordinary search fitter will not touch:
// `vision_evidence`. fitSearchOutputToDataChannel() sheds rows and then result cards, and when
// that is not enough it reports fits:false and the caller sends a minimal block, which on this
// path would be a block with no clues in it at all. That is the one degradation this feature
// cannot afford: the clues ARE the justification of the answer, and an agent that names a title
// without them is back to the guess VOICE-AGENT-044 was written against.
//
// Measured on 2026-09-21 against the real fitter, budget 12.9 KB after the prefix: a nominal turn
// is 1.9 KB and fits whole; a fat one is 15.6 KB and fits once the rows go; a saturated one (the
// server's caps all reached at once) is 22 KB and does not fit at all. So the evidence is shed by
// degree here, cheapest thing first, and the block keeps its shape down to one candidate and the
// title read off the poster.
const LOOK_EVIDENCE_SHED_STEPS = [
  // 1. Every candidate keeps its best reason only. Eight second reasons are worth less than one
  //    first reason, and a spoken answer gives one clause of evidence anyway.
  (evidence) => ({ ...evidence, candidates: trimCandidateEvidence(evidence.candidates, 1) }),
  // 2. The hints keep their heads. A credits block is the most discriminating clue there is, but
  //    its first 200 characters carry the names; the rest is the small print of a poster.
  (evidence) => ({ ...evidence, hints: trimEvidenceHints(evidence.hints, 200) }),
  // 3. The ranking stops meaning anything past a handful, and this is also where the
  //    VOICE-AGENT-093 "present the candidates" case lives: three is a choice, eight is a list.
  (evidence) => ({ ...evidence, candidates: (evidence.candidates || []).slice(0, 3), candidates_truncated: true }),
  // 4. The last stand: the winning candidate, the question the catalogue answered, and the title
  //    text. Everything a sentence needs to say what was seen and why.
  (evidence) => ({
    kind: evidence.kind || "",
    dominant: evidence.dominant ?? null,
    about_image: evidence.about_image ?? null,
    composed_question: evidence.composed_question || "",
    // VOICE-AGENT-214: small, and what keeps a removed face name out of the answer.
    credits_check: evidence.credits_check || null,
    hints: trimEvidenceHints({ title_text: evidence.hints?.title_text }, 200),
    candidates: trimCandidateEvidence((evidence.candidates || []).slice(0, 1), 1),
    candidates_truncated: true,
    hints_truncated: true,
  }),
];

function trimCandidateEvidence(candidates, keep) {
  if (!Array.isArray(candidates)) {
    return candidates;
  }
  return candidates.map((candidate) => {
    if (!candidate || typeof candidate !== "object" || !Array.isArray(candidate.evidence)) {
      return candidate;
    }
    return { ...candidate, evidence: candidate.evidence.slice(0, keep) };
  });
}

function trimEvidenceHints(hints, maxChars) {
  if (!hints || typeof hints !== "object") {
    return hints;
  }
  const trimmed = {};
  for (const [key, value] of Object.entries(hints)) {
    if (value === undefined || value === null) {
      continue;
    }
    if (typeof value === "string") {
      trimmed[key] = value.slice(0, maxChars);
    } else if (Array.isArray(value)) {
      trimmed[key] = value
        .slice(0, 3)
        .map((item) => (typeof item === "string" ? item.slice(0, maxChars) : item));
    } else {
      trimmed[key] = value;
    }
  }
  return trimmed;
}

function fitLookVoiceTurnBlock(block, budgetBytes) {
  // The rows and the result cards go first, by the proven fitter: a picture turn's list is a list
  // like any other, and nothing here should re-decide that order.
  let fitted = fitSearchOutputToDataChannel(block, budgetBytes);
  if (fitted.fits) {
    return { ...fitted, evidenceSteps: 0 };
  }
  const evidence = block.vision_evidence;
  if (!evidence || typeof evidence !== "object") {
    return { ...fitted, evidenceSteps: 0 };
  }
  let shed = evidence;
  for (const [index, step] of LOOK_EVIDENCE_SHED_STEPS.entries()) {
    shed = step(shed);
    fitted = fitSearchOutputToDataChannel(
      { ...block, vision_evidence: shed, vision_evidence_truncated: true },
      budgetBytes,
    );
    if (fitted.fits) {
      return { ...fitted, truncated: true, evidenceSteps: index + 1 };
    }
  }
  return { ...fitted, truncated: true, evidenceSteps: LOOK_EVIDENCE_SHED_STEPS.length };
}

function sendLookVoiceTurnItem(text) {
  return sendEvent({
    type: "conversation.item.create",
    item: { type: "message", role: "user", content: [{ type: "input_text", text }] },
  });
}

// The whitelist that decides what the voice model is allowed to read of a picture turn. Same
// principle as the one in handleFunctionCall: a field the API adds and this list omits never
// reaches the model. `vision_evidence` is the addition that makes the answer honest: the hints
// and the per-candidate evidence are what let the agent say WHY this title came back.
function lookVoiceTurnBlock(output) {
  const block = {
    today: output?.today || "",
    answer: output?.answer || "",
    error: output?.error || "",
    result_count: output?.result_count ?? null,
    rows_per_page: output?.rows_per_page ?? null,
    has_more: Boolean(output?.has_more),
    visible_results: structuredCardFocusEnabled() ? currentVisibleResultCards() : [],
    rows: output?.rows || [],
    sql_query: output?.sql_query || "",
    diagnostic: output?.diagnostic || null,
    name_ambiguity: output?.name_ambiguity || null,
    vision_evidence: output?.vision_evidence || null,
  };
  // The same substitution the server makes for the text path (compact_search_for_model): on an
  // image failure the model is shown the sentence and not the machinery. Given the raw `error`
  // (which names the reference) and `error_code` beside the instruction not to mention them, it
  // read them out to the user anyway. The sentence itself comes from the server, so there is one
  // copy of it; what is duplicated here is only the rule that hides the rest.
  const imageError = output?.image_error;
  if (imageError && imageError.message) {
    block.error = imageError.message;
    block.image_unavailable = true;
  }
  return block;
}

// Last resort, if even a row-less and result-less block is over budget. Keeps the fact that a
// photo was read and the sentence to say, drops everything that could have made it heavy.
function lookVoiceTurnMinimalBlock(block) {
  return {
    today: block.today || "",
    answer: block.answer || "",
    error: block.error || "",
    result_count: block.result_count ?? null,
    partial: true,
    note: "The full result of the photo could not be loaded for this turn. Say what you can from "
      + "the conversation, or say you could not identify the picture. Never mention technical, "
      + "channel or payload-size problems to the user.",
  };
}

// "Attach this photo": deposit, then hand back. VOICE-AGENT-183, attaching is not sending. The
// bytes do go up to the API here, but that is the image being FILED, not the question being
// asked, and it is exactly what the web front has always done (tmdb-front, `f_visionupload`).
// What the photo does instead is arm the next turn: the submit arrow, Enter, or the next sentence
// spoken into a live session. The words of that turn are optional, since an image alone is the
// nominal question ("what is this?"), and both paths accept a turn with an image_ref and no
// message.
async function confirmLookCapture() {
  const capture = lookPendingCapture;
  if (!capture) {
    return;
  }
  const generation = lookCaptureGeneration;
  lookPreviewUseButton.disabled = true;
  lookPreviewRetakeButton.disabled = true;
  lookPreviewNote.textContent = pageFr("Attaching the photo…");
  setStatus("Attaching the photo", "live");
  const startedAt = performance.now();
  try {
    const deposit = await depositLookImage(capture.blob);
    if (generation !== lookCaptureGeneration) {
      return;
    }
    const uploadMs = Math.round(performance.now() - startedAt);
    releaseLookAttachment("replaced by a new photo");
    lookAttachedImage = {
      imageRef: deposit.image_ref,
      objectUrl: capture.objectUrl,
      source: capture.source,
      bytes: capture.blob.size,
      width: capture.width,
      height: capture.height,
      purgeAfter: deposit.purge_after || "",
      // VOICE-AGENT-183: filed, not yet asked about. The next submission spends it.
      armed: true,
    };
    // The object URL now belongs to the attachment, so the pending capture must not revoke it.
    if (lookPendingCapture) {
      lookPendingCapture.objectUrl = null;
    }
    discardLookPendingCapture();
    renderLookAttachment();
    closeLookPreview({ restoreFocus: false });
    // The same gesture as the web front at the same moment (tmdb-front, `f_visionhandlefile`):
    // the thumbnail appears and the cursor goes back to the box, so the next keystroke is the
    // question rather than a hunt for where to type it. The submit arrow is already visible, put
    // there by renderLookAttachment() above (VOICE-AGENT-181).
    questionInput.focus();
    restoreRestingStatus();
    clientLog("look_capture", {
      outcome: "attached",
      // VOICE-AGENT-180's test, recorded at the moment of the attach because it is a fact about
      // the app's state; which path actually carries the turn is decided again when the user
      // submits, since a session can start or stop in between.
      mode: sessionRunning && dc?.readyState === "open" ? "voice" : "text",
      source: capture.source,
      image_ref: deposit.image_ref,
      bytes: capture.blob.size,
      width: capture.width,
      height: capture.height,
      source_bytes: capture.sourceBytes,
      source_width: capture.sourceWidth,
      source_height: capture.sourceHeight,
      resize_ms: capture.resizeMs,
      upload_ms: uploadMs,
      ...voiceSessionSnapshot(),
    });
  } catch (error) {
    if (generation !== lookCaptureGeneration) {
      return;
    }
    const message = String(error?.message || error || "The photo could not be sent");
    lookPreviewNote.textContent = message;
    setStatus("Photo error", "error");
    log("look upload error", message);
    clientLog("look_capture_error", {
      source: capture.source,
      stage: "upload",
      error: message,
      bytes: capture.blob.size,
    }, "error");
  } finally {
    lookPreviewUseButton.disabled = false;
    lookPreviewRetakeButton.disabled = false;
  }
}

// The full-size view of the attached photo, reusing the image viewer overlay the detail cards use
// (VOICE-AGENT-174): the thumbnail has to stay reachable so the user can check what the answer was
// built from.
function openLookAttachmentViewer() {
  if (!lookAttachedImage) {
    return;
  }
  const overlay = document.createElement("div");
  overlay.className = "videoModalOverlay lookImageOverlay";
  const image = document.createElement("img");
  image.className = "lookImageOverlayImage";
  image.src = lookAttachedImage.objectUrl;
  image.alt = "The photo attached to this conversation";
  image.decoding = "async";
  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "videoModalClose";
  closeButton.setAttribute("aria-label", pageFr("Close the photo"));
  closeButton.textContent = "✕";
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
    lookAttachmentThumbButton.focus();
  };
  const onKey = (event) => { if (event.key === "Escape") close(); };
  overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });
  closeButton.addEventListener("click", close);
  document.addEventListener("keydown", onKey);
  overlay.append(image, closeButton);
  document.body.append(overlay);
  closeButton.focus();
}

function compactWikipediaContent(detail, { verbose = false } = {}) {
  let sections = Array.isArray(detail?.wikipedia_content) ? detail.wikipedia_content : [];
  const compact = [];
  const maxSections = verbose ? verboseWikipediaMaxSections : defaultWikipediaMaxSections;
  const maxChars = verbose ? verboseWikipediaMaxChars : defaultWikipediaMaxChars;
  // VOICE-AGENT-106: prioritise the sections whose title matches the background topic the
  // user asked about, keeping the first section (Intro) as a grounding anchor. Only when a
  // topic is detected; otherwise keep the original "first N" order.
  const relevantKeywords = relevantSectionKeywords(lastUserTranscript);
  if (relevantKeywords.length && sections.length) {
    const titleMatches = (section) => {
      const title = normalizedIntentText(String(section?.title || section?.TITLE || ""));
      return relevantKeywords.some((kw) => title.includes(kw));
    };
    const anchor = sections[0];
    const matched = sections.filter((s) => s !== anchor && titleMatches(s));
    const rest = sections.filter((s) => s !== anchor && !titleMatches(s));
    // VOICE-AGENT-113: order the matched sections by how well their title answers THIS
    // question, not by their position in the article. On "the production, especially the music
    // and the invented languages" the production family matches 9 sections; ranking by original
    // index left Music (idx 12) and Language (idx 13) at the very END, so they were the first
    // two dropped by the byte trimmer and the model answered "I don't see coverage of the score
    // or the invented languages" (client-20260723.log 13:41:40). Stable: equal scores keep the
    // article order.
    const questionTokens = intentTokens(lastUserTranscript);
    const ranked = matched
      .map((section, index) => ({
        section,
        index,
        score: titleIntentScore(String(section?.title || section?.TITLE || ""), questionTokens),
      }))
      .sort((a, b) => (b.score - a.score) || (a.index - b.index))
      .map((entry) => entry.section);
    sections = [anchor, ...ranked, ...rest];
  }
  for (const section of sections) {
    if (!section || typeof section !== "object") {
      continue;
    }
    const title = String(section.title || section.TITLE || "").trim();
    let content = String(section.content || section.CONTENT || "").trim();
    if (!content) {
      continue;
    }
    if (content.length > maxChars) {
      content = `${content.slice(0, maxChars).trimEnd()}...`;
    }
    compact.push({ title, content });
    if (compact.length >= maxSections) {
      break;
    }
  }
  return compact;
}

// VOICE-AGENT-210. A search that resolves to ONE record opens that record's full page on screen
// (renderSingleRecordResult), but the model used to receive only the search output: for "Stanley
// Kubrick", one line, while the screen showed 53 credits. This hands the model the same page,
// compacted like a detail tool result. A person's four credit lists are the heavy part (a full
// filmography with posters and every field), so they become title, year and roles, in the
// order the rails show them, capped per list; the media lists are then shed by the ordinary
// detail fitter. Returns null when nothing useful fits, and the search output goes alone.
const SINGLE_RECORD_CREDIT_CAP = 30;

function creditYearForModel(item) {
  const year = firstValue(
    item.RELEASE_YEAR,
    item.YEAR,
    yearFromDate(item.DAT_RELEASE),
    yearFromDate(item.DAT_FIRST_AIR),
    yearFromDate(item.RELEASE_DATE),
    yearFromDate(item.FIRST_AIR_DATE)
  );
  return year ? String(year) : "";
}

function creditsForModel(items, rolesKey) {
  return items.slice(0, SINGLE_RECORD_CREDIT_CAP).map((item) => {
    const line = { title: visualTitle(item) };
    const year = creditYearForModel(item);
    if (year) line.year = year;
    if (item[rolesKey]) line.roles = String(item[rolesKey]);
    return line;
  });
}

function singleRecordDetailForModel(rendered, roomBytes) {
  const output = rendered?.output;
  const entity = DETAIL_TOOL_ENTITIES[rendered?.toolName];
  if (!entity || !output?.detail || roomBytes < 2048) {
    return null;
  }
  let detail = output.detail;
  if (entity === "person") {
    const movieCrew = dedupeCrewCredits(detail.movie_crew);
    const seriesCrew = dedupeCrewCredits(detail.series_crew);
    const movieCast = dedupeContentCastCredits(detail.movie_cast);
    const seriesCast = dedupeContentCastCredits(detail.series_cast);
    const {
      movie_crew: _movieCrew, series_crew: _seriesCrew, movie_cast: _movieCast, series_cast: _seriesCast,
      ...rest
    } = detail;
    detail = {
      ...rest,
      credits: {
        movies_directed_or_crewed: creditsForModel(movieCrew, "CREW_DEPARTMENT"),
        movies_acted: creditsForModel(movieCast, "CAST_CHARACTER"),
        series_directed_or_crewed: creditsForModel(seriesCrew, "CREW_DEPARTMENT"),
        series_acted: creditsForModel(seriesCast, "CAST_CHARACTER"),
      },
      credit_totals: {
        movies_directed_or_crewed: movieCrew.length,
        movies_acted: movieCast.length,
        series_directed_or_crewed: seriesCrew.length,
        series_acted: seriesCast.length,
      },
    };
  }
  const compacted = compactDetailForModel({ ...output, detail }, entity);
  const fitted = fitDetailToDataChannel(compacted, roomBytes);
  if (!fitted.fits || fitted.detailDropped) {
    return null;
  }
  return fitted.output;
}

function compactDetailForModel(output, fallbackEntity, { verbose = false } = {}) {
  const detail = output?.detail && typeof output.detail === "object" ? output.detail : null;
  if (!detail) {
    return output;
  }
  const { wikipedia_content: _wikipediaContent, ...compactDetail } = detail;
  // The Wikipedia mention lists feed two rails only: up to 300 cards the model has no use
  // for, and an amount the 16 KB data channel cannot carry.
  WIKIPEDIA_MENTION_KEYS.forEach((key) => { delete compactDetail[key]; });
  // adapted_movies / adapted_series (from the API detail) feed the two "adapted from this work" rails
  // only. The model already learns the source relation from based_on, and a heavily adapted
  // title (Dracula) would blow the data channel, so they stay out of the model payload.
  delete compactDetail.adapted_movies;
  delete compactDetail.adapted_series;
  // Songs: the poster rails of a performer's works stay out like the adapted ones; the songs
  // themselves reach the model trimmed to what it can say aloud, 25 at most, so a long
  // soundtrack cannot fill the 16 KB data channel.
  delete compactDetail.song_movies;
  delete compactDetail.song_series;
  if (Array.isArray(compactDetail.songs)) {
    compactDetail.songs = compactDetail.songs.slice(0, 25).map((song) => ({
      SONG_TITLE: song.SONG_TITLE,
      PERFORMER: song.PERFORMER,
      USAGE_CODE: song.USAGE_CODE,
      SONG_YEAR: song.SONG_YEAR,
      MOVIE_COUNT: song.MOVIE_COUNT,
      SERIE_COUNT: song.SERIE_COUNT,
    }));
  }
  return {
    // VOICE-AGENT-149: a second whitelist on the same path, and the one that matters most.
    // an episode sheet is exactly where the air dates are. Dropping it here would have made
    // the rule reach every payload except the one that motivated it.
    today: output.today || "",
    date_status: output.date_status || null,  // VOICE-AGENT-149 second pass, same reason
    // VOICE-AGENT-155: the per-episode verdict. Whitelisted here for the same reason as
    // date_status above — and it matters more on this path, because it is computed precisely
    // so it can outlive a `detail` block that the fitting below may have to drop.
    episode_air_status: output.episode_air_status || null,
    error: output.error || "",
    entity: output.entity || fallbackEntity || "",
    id_name: output.id_name || "",
    id: output.id || "",
    endpoint: output.endpoint || "",
    ui_language: output.ui_language || "",
    detail: compactDetail,
    wikipedia_content: compactWikipediaContent(detail, { verbose }),
    wikipedia_content_mode: verbose ? "verbose" : "compact",
  };
}

// VOICE-AGENT-109: WebRTC caps a single data-channel message (SCTP max-message-size),
// regardless of whether the model behind it is Realtime or GPT Live.
// A verbose detail payload can blow past it — observed on Game of Thrones (32 fine sections
// + 8 seasons / 73 episodes), where `dc.send` threw "Trying to send message larger than
// max-message-size" and the turn wedged (client-20260723.log). Everything we push through the
// channel is therefore fitted to the negotiated budget FIRST, so send() never throws.
const DATA_CHANNEL_SAFETY_MARGIN = 2048;
// Deliberately pessimistic. The 2026-07-23 session tells us the real ceiling sits BETWEEN a
// compact Game of Thrones payload (~5 KB of sections, sent fine) and a verbose one (~30 KB,
// rejected) — so it is far below the 256 KB browsers advertise for their own channels, and
// 16 KB is the working transport ceiling, not a GPT Live context or output limit.
// Only used when the browser does not expose the negotiated size.
const DATA_CHANNEL_FALLBACK_MAX = 16384;
// The 2026-07-23 v1.0.23 session settled this: `pc.sctp.maxMessageSize` OVER-STATES what the
// connection accepts. Not one `tool_output_truncated` was logged (so the guard judged every
// payload small enough) yet three `tool_output_send_error` fired. The reported number is
// therefore an upper HINT, never a permission — it is clamped by this hard cap. 16 KB is the
// only value the evidence supports: a compact Game of Thrones payload (detail + ~5 KB of
// sections) goes through, a verbose one (detail + ~30 KB) does not. Raise it only once
// `payload_bytes` from a real Live session proves a bigger message survives.
const DATA_CHANNEL_HARD_CAP = 16384;

// The value the browser claims, kept for logging so we can finally compare claim vs reality.
function dataChannelReportedMaxMessageSize() {
  const negotiated = Number(pc?.sctp?.maxMessageSize);
  return Number.isFinite(negotiated) && negotiated > 0 ? negotiated : DATA_CHANNEL_FALLBACK_MAX;
}

function dataChannelMaxMessageSize() {
  return Math.min(dataChannelReportedMaxMessageSize(), DATA_CHANNEL_HARD_CAP);
}

function dataChannelBudgetBytes() {
  return Math.max(4096, dataChannelMaxMessageSize() - DATA_CHANNEL_SAFETY_MARGIN);
}

// Byte length, not character length: the SCTP limit is on bytes, and accented / non-latin
// content (fr, ja, ru summaries) costs 2-3 bytes per character.
function serializedByteSize(value) {
  return new TextEncoder().encode(value).length;
}

// VOICE-AGENT-154. Measured on House of the Dragon (2026-08-06): a series sheet is 259 KB, of
// which posters (95 KB), Wikipedia prose (86 KB) and backdrops (34 KB) are 83 %. What a
// question actually needs is tiny by comparison — the season list is 2.8 KB, and on a season
// sheet the eight episodes with their air dates and ratings are 4.1 KB. So the lists are shed
// by weight, not all at once.
const DETAIL_MEDIA_LISTS = [
  "posters", "backdrops", "stills", "logos", "profiles", "videos", "wikipedia_images",
];
// Never shed: small, and they are what episode and season questions are made of.
// VOICE-AGENT-218: based_on too, a few rows that answer "what is it based on?".
const DETAIL_KEEP_LISTS = ["episodes", "seasons", "based_on"];
const DETAIL_SHED_STEPS = [
  { label: "media", drop: DETAIL_MEDIA_LISTS },
  {
    label: "media+caps",
    drop: DETAIL_MEDIA_LISTS,
    cap: { cast: 12, crew: 8, topics: 6, similar: 12, recommendations: 12, like: 12, lists: 8, movements: 6, locations: 20 },
  },
  // VOICE-AGENT-148: `similar` and `recommendations` are what the front has just drawn as
  // cards, so a model that cannot see them ends up denying what is on screen. They are also
  // small (2.8 and 4.4 KB on House of the Dragon). This step buys their survival with the
  // credit and topic lists, which the cards do not show.
  {
    label: "recos",
    drop: [...DETAIL_MEDIA_LISTS, "cast", "crew", "topics", "lists", "movements"],
    cap: { similar: 8, recommendations: 8, like: 8, locations: 12 },
  },
  // The three recommendation lists are slimmed here, never dropped: the core persona rule only
  // lets the model recommend titles from them and has it say it has nothing to suggest when
  // they are missing. Dropping them made "If I like this movie, what should I watch next?"
  // on Obsession answer "I don't have a next film" under GPT Live's 14 KB budget (typed replay
  // of 2026-12-23), where v1 had named three; a slim row is about 90 bytes instead of 250-370.
  {
    label: "essentials",
    drop: [...DETAIL_MEDIA_LISTS, "cast", "crew", "topics", "lists", "movements", "pagination"],
    // VOICE-AGENT-227: capped, never dropped. Narrative rows come first, so the cap keeps
    // where the story is set and the first filming places.
    cap: { locations: 8 },
    slim: { similar: 6, recommendations: 6, like: 6 },
  },
];
// The fields a slimmed recommendation row keeps: what the model needs to name a title, place
// it in time, and give the shared topics of a "like" row as the reason.
const DETAIL_SLIM_ROW_KEYS = [
  "ID_MOVIE", "MOVIE_TITLE", "ID_SERIE", "SERIE_TITLE", "DAT_RELEASE", "DAT_FIRST_AIR", "LIKE_TOPICS",
];

// Returns a lighter `detail`, or null when this step would change nothing (so the caller does
// not pay to re-measure an identical payload).
function shedDetailLists(detail, shed) {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) {
    return null;
  }
  const out = {};
  let changed = false;
  for (const [key, value] of Object.entries(detail)) {
    if (!Array.isArray(value) || DETAIL_KEEP_LISTS.includes(key)) {
      out[key] = value;
      continue;
    }
    if (shed.drop && shed.drop.includes(key)) {
      changed = true;
      continue;
    }
    const slim = shed.slim && shed.slim[key];
    if (slim) {
      out[key] = value.slice(0, slim).map((row) => (row && typeof row === "object"
        ? Object.fromEntries(DETAIL_SLIM_ROW_KEYS.filter((k) => k in row).map((k) => [k, row[k]]))
        : row));
      changed = true;
      continue;
    }
    const cap = shed.cap && shed.cap[key];
    if (cap && value.length > cap) {
      out[key] = value.slice(0, cap);
      changed = true;
      continue;
    }
    out[key] = value;
  }
  return changed ? out : null;
}

// Shrink a model payload until it fits `budgetBytes`. Sections are dropped from the TAIL
// first because VOICE-AGENT-106 has already moved the sections the question is about to the
// front, so the tail is by construction the least useful content.
function fitDetailToDataChannel(modelOutput, budgetBytes) {
  const withinBudget = (payload) => serializedByteSize(JSON.stringify(payload)) <= budgetBytes;
  const sections = Array.isArray(modelOutput?.wikipedia_content) ? modelOutput.wikipedia_content : null;
  if (!sections || !sections.length) {
    if (withinBudget(modelOutput)) {
      return { output: modelOutput, truncated: false, keptSections: 0, fits: withinBudget(modelOutput) };
    }
    // VOICE-AGENT-154: an oversized sheet with no Wikipedia prose used to return fits:false,
    // and the caller then substituted the "could not be loaded" stub — so episode questions
    // would have kept failing on every series without a Wikipedia page. The lists are the
    // only lever here, so use it.
    for (const shed of DETAIL_SHED_STEPS) {
      const trimmed = shedDetailLists(modelOutput.detail, shed);
      if (!trimmed) {
        continue;
      }
      const candidate = { ...modelOutput, detail: trimmed, detail_trimmed: shed.label };
      if (withinBudget(candidate)) {
        return { output: candidate, truncated: true, keptSections: 0, fits: true };
      }
    }
    const { detail: _oversizedDetail, ...withoutDetail } = modelOutput;
    const stripped = { ...withoutDetail, detail_omitted: true };
    return {
      output: stripped, truncated: true, keptSections: 0,
      fits: withinBudget(stripped), detailDropped: true,
    };
  }
  if (withinBudget(modelOutput)) {
    return { output: modelOutput, truncated: false, keptSections: sections.length, fits: true };
  }
  // Try to fit the sections inside a given base payload (everything except the sections).
  const tryFit = (base, detailDropped) => {
    const build = (kept) => ({ ...base, wikipedia_content: kept, wikipedia_content_truncated: true });
    // Never trim below the anchor + the first section VOICE-AGENT-106 moved to the front: on a
    // background question THAT section carries the answer, so it must survive ahead of the
    // Intro anchor. Trimming blindly to one section would keep Intro and throw the answer away.
    const minKeep = Math.min(2, sections.length);
    for (let keep = sections.length; keep >= minKeep; keep -= 1) {
      const candidate = build(sections.slice(0, keep));
      if (withinBudget(candidate)) {
        return { output: candidate, truncated: true, keptSections: keep, fits: true, detailDropped };
      }
    }
    // Still over budget: clip the surviving sections' prose by halves rather than dropping the
    // matched one entirely.
    let kept = sections.slice(0, minKeep).map((s) => ({ ...s, content: String(s.content || "") }));
    while (kept.some((s) => s.content.length > 200)) {
      kept = kept.map((s) => (s.content.length > 200
        ? { ...s, content: `${s.content.slice(0, Math.floor(s.content.length / 2)).trimEnd()}...` }
        : s));
      const candidate = build(kept);
      if (withinBudget(candidate)) {
        return { output: candidate, truncated: true, keptSections: kept.length, fits: true, detailDropped };
      }
    }
    const anchorOnly = build(kept.slice(0, 1));
    if (withinBudget(anchorOnly)) {
      return { output: anchorOnly, truncated: true, keptSections: 1, fits: true, detailDropped };
    }
    return null;
  };

  const withDetail = tryFit(modelOutput, false);
  if (withDetail) {
    return withDetail;
  }
  // VOICE-AGENT-154: between "everything" and "nothing" there was no middle, and the whole
  // detail block went over the side as one piece. Measured on House of the Dragon, that was
  // throwing away the answer to keep the wrapping: of a 259 KB series sheet, 224 KB is
  // posters, backdrops and image lists, while the season list is 2.8 KB and, on a season
  // sheet, the eight episodes are 4.1 KB. So shed by weight, heaviest and least answerable
  // first, and stop at the first size that fits.
  for (const shed of DETAIL_SHED_STEPS) {
    const trimmed = shedDetailLists(modelOutput.detail, shed);
    if (!trimmed) {
      continue;
    }
    const partial = tryFit({ ...modelOutput, detail: trimmed, detail_trimmed: shed.label }, false);
    if (partial) {
      return partial;
    }
  }
  // Prose over metadata. Last resort only: nothing above fitted, so the sections get the whole
  // budget rather than returning a payload that carries neither.
  const { detail: _droppedDetail, ...withoutDetail } = modelOutput;
  const leaner = tryFit({ ...withoutDetail, detail_omitted: true }, true);
  if (leaner) {
    return leaner;
  }
  const stripped = { ...withoutDetail, detail_omitted: true, wikipedia_content: [], wikipedia_content_truncated: true };
  return { output: stripped, truncated: true, keptSections: 0, fits: withinBudget(stripped), detailDropped: true };
}

// VOICE-AGENT-119: fit a query_text2sql output to the data-channel budget. fitDetailToDataChannel
// only knows how to shed `wikipedia_content`; a SEARCH output has none, so a large result list
// (e.g. 50 Tom Hanks movies) came back fits:false and the caller substituted the minimal
// "could not be loaded" note -- the model then said "I can't load the movie list" while the cards
// were on screen (client-20260725.log, a VOICE-AGENT-109 regression). The model enumerates and
// highlights the list from `visible_results` (compact: index/title/subtitle/id); the full `rows`
// are much heavier and redundant for that, so shed rows first, then trim visible_results from the
// tail. When there are no cards (scalar/analytics answer lives in `rows`), trim rows instead so the
// answer survives.
function fitSearchOutputToDataChannel(output, budgetBytes) {
  const withinBudget = (payload) => serializedByteSize(JSON.stringify(payload)) <= budgetBytes;
  if (withinBudget(output)) {
    return { output, truncated: false, fits: true };
  }
  const visibleResults = Array.isArray(output.visible_results) ? output.visible_results : [];
  const rows = Array.isArray(output.rows) ? output.rows : [];
  if (visibleResults.length) {
    // Cards are on screen: visible_results IS the model's list. Drop the heavy full rows.
    const withoutRows = { ...output, rows: [], rows_omitted: rows.length };
    if (withinBudget(withoutRows)) {
      return { output: withoutRows, truncated: true, fits: true, keptResults: visibleResults.length };
    }
    for (let keep = visibleResults.length - 1; keep >= 1; keep -= 1) {
      const candidate = { ...withoutRows, visible_results: visibleResults.slice(0, keep), visible_results_truncated: true };
      if (withinBudget(candidate)) {
        return { output: candidate, truncated: true, fits: true, keptResults: keep };
      }
    }
  } else {
    // No cards: the answer lives in `rows` (scalar / analytics). Keep as many head rows as fit.
    for (let keep = rows.length - 1; keep >= 1; keep -= 1) {
      const candidate = { ...output, rows: rows.slice(0, keep), rows_truncated: true };
      if (withinBudget(candidate)) {
        return { output: candidate, truncated: true, fits: true, keptRows: keep };
      }
    }
  }
  // Even one entry does not fit (should not happen with compact visible_results): send metadata
  // only, but keep result_count/has_more/diagnostic so the model knows the search succeeded.
  const stripped = { ...output, rows: [], visible_results: [], visible_results_truncated: true, rows_truncated: true };
  return { output: stripped, truncated: true, fits: withinBudget(stripped), keptResults: 0 };
}

// VOICE-AGENT-180: `imageRef` is a second argument and never a field of `args`, on purpose.
// `args` is what the Realtime model produced, and `image_ref` is deliberately absent from the
// tool schema, the same rule the server applies to text_tool_definitions(). Only the picture
// turn passes it, once, so no recovery re-query can make the API read the same photo twice.
async function callText2Sql(args, { imageRef = "" } = {}) {
  const uiLanguage = normalizeUiLanguage(
    args.ui_language ||
    detectUiLanguageFromText(args.query || lastUserTranscript)
  );
  activeUiLanguage = uiLanguage;
  const response = await fetch(appUrl("tool/text2sql"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: args.query,
      ui_language: uiLanguage,
      page: args.page || 1,
      question_hashed: args.question_hashed || null,
      ...(imageRef ? { image_ref: imageRef } : {}),
    }),
  });

  const rawBody = await response.text();
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    body = { text: rawBody };
  }

  if (!response.ok) {
    throw new Error(JSON.stringify(body));
  }
  return body;
}

async function callEntityDetail(toolName, args) {
  const entity = DETAIL_TOOL_ENTITIES[toolName];
  const hasValue = (value) => value !== null && value !== undefined && String(value).trim() !== "";
  const uiLanguage = currentUiLanguage(args);
  let detailPath = "";
  if (entity === "season") {
    const idSerie = args.id_serie ?? args.ID_SERIE;
    const seasonNumber = args.season_number ?? args.SEASON_NUMBER;
    if (!hasValue(idSerie) || !hasValue(seasonNumber)) {
      throw new Error(`Missing id for ${toolName}`);
    }
    detailPath = `tool/detail/season/${encodeURIComponent(String(idSerie))}/${encodeURIComponent(String(seasonNumber))}`;
  } else if (entity === "episode") {
    const idSerie = args.id_serie ?? args.ID_SERIE;
    const seasonNumber = args.season_number ?? args.SEASON_NUMBER;
    const episodeNumber = args.episode_number ?? args.EPISODE_NUMBER;
    if (!hasValue(idSerie) || !hasValue(seasonNumber) || !hasValue(episodeNumber)) {
      throw new Error(`Missing id for ${toolName}`);
    }
    detailPath = `tool/detail/episode/${encodeURIComponent(String(idSerie))}/${encodeURIComponent(String(seasonNumber))}/${encodeURIComponent(String(episodeNumber))}`;
  }
  const id =
    args.id ||
    // VOICE-AGENT-218: ahead of ID_MOVIE, which a source work that is a film also carries.
    (entity === "source_work" ? args.ID_SOURCE_WORK : "") ||
    args.wikidata_id ||
    args.ID_WIKIDATA ||
    args.ID_MOVIE ||
    args.ID_SERIE ||
    args.ID_PERSON ||
    args.ID_COMPANY ||
    args.ID_NETWORK ||
    args.ID_T2S_COLLECTION ||
    args.ID_TOPIC ||
    args.ID_T2S_LIST ||
    args.ID_MOVEMENT ||
    args.ID_TECHNICAL ||
    args.ID_GROUP ||
    args.ID_DEATH ||
    args.ID_AWARD ||
    args.ID_NOMINATION ||
    args.ID_OCCUPATION ||
    args.ID_LOCATION;
  if (!entity || (!detailPath && !id)) {
    throw new Error(`Missing id for ${toolName}`);
  }

  const detailUrl = new URL(
    appUrl(detailPath || `tool/detail/${encodeURIComponent(entity)}/${encodeURIComponent(String(id))}`)
  );
  detailUrl.searchParams.set("ui_language", uiLanguage);
  const collection = String(args.collection || "").trim();
  if (collection) {
    detailUrl.searchParams.set("collection", collection);
    detailUrl.searchParams.set("page", String(args.page || 1));
  }
  if (args.rows_per_page !== null && args.rows_per_page !== undefined && String(args.rows_per_page).trim() !== "") {
    detailUrl.searchParams.set("rows_per_page", String(args.rows_per_page));
  }
  const response = await fetch(detailUrl.toString());

  const rawBody = await response.text();
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    body = { text: rawBody };
  }

  if (!response.ok) {
    throw new Error(JSON.stringify(body));
  }
  return body;
}

function parseFunctionCallArgs(item) {
  try {
    return JSON.parse(item.arguments || "{}");
  } catch {
    return {};
  }
}

function sendFunctionCallOutput(callId, output) {
  return sendEvent({
    type: "response.item.create",
    event_id: `tool_result_${callId}`,
    item: {
      type: "function_call_output",
      call_id: callId,
      output: JSON.stringify(output),
    },
  });
}

function flushPendingToolResponse(fallbackEvent = null) {
  const event = pendingToolResponseEvent || fallbackEvent || { type: "response.create" };
  pendingToolResponseRequest = false;
  pendingToolResponseEvent = null;
  if (event.response?.metadata?.purpose === "agent_about") lastToolResponseEvent = event;
  sendEvent(event);
}

function clearAgentAboutRequest() {
  agentAboutGeneration += 1;
  if (pendingToolResponseEvent?.response?.metadata?.purpose === "agent_about") {
    pendingToolResponseEvent = null;
    pendingToolResponseRequest = false;
    awaitingToolResponse = false;
  }
  lastToolResponseEvent = null;
}

function requestRealtimeResponseAfterToolOutput(responseEvent = null) {
  if (responseEvent) pendingToolResponseEvent = responseEvent;
  if (toolOutputBatchActive) {
    // VOICE-AGENT-209: another call of the same model turn may still be running; response.done
    // sends the one response.create once they are all in.
    toolOutputBatchRequests += 1;
    pendingToolResponseRequest = true;
    return;
  }
  if (!activeResponseId) {
    flushPendingToolResponse();
    return;
  }
  // A response is active (typically a "still loading" filler the model is speaking). The
  // Realtime API rejects response.create while one is active, so we must wait. The old
  // code retried once after 250ms and then GAVE UP if the filler was still streaming —
  // the response.create was silently dropped, the model never spoke from the tool result,
  // and awaitingToolResponse stayed true → mic muted → session deadlock (VOICE-AGENT-094).
  // Instead, mark the request pending and fire it deterministically when the active
  // response ends (see the response.done handler); the watchdog is the final backstop.
  pendingToolResponseRequest = true;
}

// VOICE-AGENT-111. A background question left 16 to 24 seconds of TOTAL silence. Two causes
// stack: the verbose payload has to be fetched before the model can speak, and the forced
// re-fetch of VOICE-AGENT-107 cancels the server's auto-response to stop the model answering
// from stale context. That auto-response was the only thing covering its own loading time.
//
// Philippe's words for what the silence does to a listener: "j'ai cru que l'agent etait plante
// et j'etais surpris d'entendre parler l'app apres si longtemps". Past a threshold a late
// answer is no longer an answer, it is a resurrection: the visitor has already filed the app
// as broken. In a single-take video the silence is in the published file.
//
// The line is an OUT-OF-BAND response (conversation: "none"): spoken, but never written into
// the conversation. The model therefore cannot read it back as an answer it already gave, and
// the grounded answer that follows is built from the same context it would have had.
const HOLDING_LINE_INSTRUCTIONS =
  "Say one short sentence, at most eight words, telling the user you are looking this up right "
  + "now. Speak in the language the user is speaking. Do not answer the question, do not name "
  + "or describe any data, do not apologize, do not ask anything, and say nothing else.";
// Two delays, two situations. After the forced re-fetch we have just cancelled the auto-response
// and know nothing else will speak, so the line comes early. During an ordinary tool call the
// model often speaks its own filler within the first second, so we wait longer and stay silent
// if it did.
const HOLDING_LINE_DELAY_MS = 900;
const TOOL_HOLDING_LINE_DELAY_MS = 2500;

function scheduleHoldingLine(_reason, _delayMs) {
  // GPT Live speaks while its delegated backend works. A Realtime-style filler
  // (response.create) would launch another backend task, so these per-tool timers stay
  // off; the Live holding line is speakLiveHoldingLine(), a commentary armed by
  // refreshLiveActivity() whenever the backend is busy and nothing has been said.
  return null;
}

function cancelHoldingLine(timer) {
  if (timer) {
    window.clearTimeout(timer);
  }
}

// VOICE-AGENT-124: apply a focus_result_card highlight only when it is an ISOLATED call
// (selection, "focus card 3"); suppress a front-loaded BURST (enumeration) and let the
// audio-timed cue path own the highlight so it follows the voice instead of flashing up front.
function scheduleStructuredFocusHighlight(index) {
  const now = Date.now();
  const gap = now - lastStructuredFocusAt;
  lastStructuredFocusAt = now;
  if (gap < STRUCTURED_FOCUS_BURST_WINDOW_MS) {
    // A second focus arrived on the heels of the first: this is a burst. Cancel the first call's
    // pending single-apply and hand the whole response to the audio-timed path.
    structuredFocusBurstActive = true;
    if (pendingStructuredFocusTimer) {
      clearTimeout(pendingStructuredFocusTimer);
      pendingStructuredFocusTimer = null;
    }
    return;
  }
  if (structuredFocusBurstActive) {
    return; // already in burst mode for this response; audio path drives the highlight
  }
  // Possibly a lone call. Defer briefly; a successor within the window flips us to burst mode
  // (handled above) and cancels this apply.
  if (pendingStructuredFocusTimer) {
    clearTimeout(pendingStructuredFocusTimer);
  }
  pendingStructuredFocusIndex = index;
  pendingStructuredFocusTimer = window.setTimeout(() => {
    pendingStructuredFocusTimer = null;
    if (!structuredFocusBurstActive) {
      setActiveSpokenCard(pendingStructuredFocusIndex);
    }
  }, STRUCTURED_FOCUS_APPLY_DELAY_MS);
}

function handleStructuredCardFocusCall(item, args) {
  const requestedIndex = Number(args.index);
  const cardCount = resultCardCount();
  const visibleResults = currentVisibleResultCards();
  const enabled = structuredCardFocusEnabled();
  const focusedResult = visibleResults.find((result) => result.index === requestedIndex) || null;
  const validIndex = Boolean(focusedResult);
  // VOICE-AGENT-124: a focus_result_card that lands AFTER the search grid is gone (the user
  // navigated to a detail page, or the disambiguation was resolved by click) is stale, not a
  // real failure — the model just fired a beat late. Treat "no search results on screen" as a
  // benign no-op logged at info, and keep the genuine "bad index while results ARE visible" as
  // the only error (client-20260725.log 19:18:09: focus(7) after a click navigation, ok:false).
  const stale = enabled && !validIndex && visibleResults.length === 0;
  const output = {
    ok: Boolean(enabled && validIndex),
    enabled,
    index: validIndex ? requestedIndex : null,
    title: focusedResult?.title || "",
    result_count: cardCount,
    visible_result_count: visibleResults.length,
  };

  if (enabled && validIndex) {
    scheduleStructuredFocusHighlight(requestedIndex);
  } else if (!enabled) {
    output.error = "Structured card focus is disabled for this session.";
  } else if (stale) {
    output.stale = true;
    output.note = "No search results are on screen anymore (the user has moved on); nothing to focus.";
  } else {
    output.error = "No visible result card exists for that index.";
  }

  awaitingToolResponse = true;
  clientLog("structured_card_focus", {
    call_id: item.call_id,
    requestedIndex,
    enabled,
    ok: output.ok,
    stale,
    result_count: cardCount,
    visible_result_count: visibleResults.length,
  }, (output.ok || stale) ? "info" : "error");
  sendFunctionCallOutput(item.call_id, output);
  requestRealtimeResponseAfterToolOutput();
  scheduleToolResponseWatchdog(); // VOICE-AGENT-094: same anti-wedge guarantee.
  syncMicrophone("structured card focus output sent");
}

// VOICE-AGENT-197: a deep-dive voice question is answered by the server from the full record
// (POST /deep-answer), and only the answer crosses the data channel. The material does not fit
// the channel budget (VOICE-AGENT-109): on the French New Wave the trimmer kept a 50-film list
// and two clipped sections out of 31 KB, and the model said it knew nothing about techniques or
// directors (VOICE-AGENT-196). The rules for the model live in Python
// (DEEP_ANSWER_VOICE_INSTRUCTIONS); this file only carries the transport label. Any failure
// returns null and the caller keeps today's trimmed payload, so a turn can never wedge on it.
// `?deepAnswer=off` keeps the old path reachable for an A/B comparison in the same build.
const DEEP_ANSWER_TIMEOUT_MS = 20000;
const DEEP_ANSWER_CONTEXT_TURNS = 6;
const DEEP_ANSWER_VOICE_TURN_PREFIX = "[Deep answer: the answer to the user's question about the record on screen.]";

function deepAnswerEnabled() {
  const params = new URLSearchParams(window.location.search);
  return parseUrlBooleanFlag(params.get("deepAnswer") ?? params.get("deep_answer")) !== false;
}

// The last few spoken turns, so the composer can tell what "and the directors?" refers to. The
// question itself travels separately and is dropped here if it is the latest user turn.
function deepAnswerContextTurns(question) {
  const turns = retainedContext
    .filter((item) => (item.type === "user" || item.type === "assistant") && item.text)
    .map((item) => ({ type: item.type, text: String(item.text).trim() }));
  const last = turns[turns.length - 1];
  if (last && last.type === "user" && last.text === String(question || "").trim()) {
    turns.pop();
  }
  return turns
    .slice(-DEEP_ANSWER_CONTEXT_TURNS)
    .map((turn) => `${turn.type === "user" ? "User" : "Assistant"}: ${turn.text.slice(0, 600)}`);
}

async function fetchDeepAnswer(toolName, args, question) {
  const started = performance.now();
  const id = args?.id ?? args?.wikidata_id ?? null;
  clientLog("deep_answer_requested", { tool_name: toolName, id, question: String(question || "").slice(0, 200) });
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), DEEP_ANSWER_TIMEOUT_MS);
  try {
    const soul = soulPreference();
    const response = await fetch(appUrl("deep-answer"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        tool_name: toolName,
        args,
        question,
        context: deepAnswerContextTurns(question),
        ui_language: args?.ui_language,
        ...(soul ? { soul } : {}),
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(typeof body.detail === "string" ? body.detail : `HTTP ${response.status}`);
    }
    const text = sanitizeAssistantFeedbackText(body.text || "").trim();
    if (!text) {
      throw new Error("empty deep answer");
    }
    if (body.episode_pick && toolName === "get_series_detail") {
      showDeepAnswerEpisode(body.episode_pick, args?.ui_language);
    }
    return { text, ms: Math.round(performance.now() - started) };
  } catch (error) {
    clientLog("deep_answer_error", {
      tool_name: toolName,
      id,
      error: error.name === "AbortError" ? "timeout" : error.message,
      ms: Math.round(performance.now() - started),
    }, "error");
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

// VOICE-AGENT-216. "Which episode has the best rating?" on a series page: the server ranked
// every season's episodes and names the one its answer is about, and the screen opens it while
// the answer is spoken. Not awaited, so the voice never waits on the page. Skipped when the
// user has left that series in the meantime, since the page would then land on a new subject.
async function showDeepAnswerEpisode(pick, uiLanguage) {
  const episodeArgs = {
    id_serie: pick.id_serie,
    season_number: pick.season_number,
    episode_number: pick.episode_number,
    ui_language: normalizeUiLanguage(uiLanguage || activeUiLanguage || "en"),
  };
  const onSeries = () => currentDetailState?.entity === "serie"
    && String(currentDetailState.detail?.ID_SERIE ?? currentDetailState.args?.id ?? "") === String(pick.id_serie);
  if (!onSeries()) {
    clientLog("deep_answer_episode_skipped", { ...episodeArgs, reason: "series no longer on screen" });
    return;
  }
  try {
    const output = await callEntityDetail("get_episode_detail", episodeArgs);
    if (!onSeries() || output?.error || !output?.detail) {
      clientLog("deep_answer_episode_skipped", {
        ...episodeArgs,
        reason: output?.error || (!output?.detail ? "no detail" : "series no longer on screen"),
      });
      return;
    }
    lastDetailCall = { toolName: "get_episode_detail", args: baseDetailArgs(episodeArgs) };
    renderEntityDetailOutput(output, episodeArgs);
    clientLog("deep_answer_episode_shown", { ...episodeArgs, title: pick.title || "", rating: pick.rating ?? null });
  } catch (error) {
    clientLog("deep_answer_episode_skipped", { ...episodeArgs, reason: error.message }, "error");
  }
}

// The detail payload the model receives when a deep answer exists: the record's own fields for
// follow-up questions, the answer, and no Wikipedia prose, which is what overflowed the channel.
function deepAnswerToolOutput(modelToolOutput, text) {
  const {
    wikipedia_content: _sections,
    wikipedia_content_mode: _mode,
    ...rest
  } = modelToolOutput || {};
  return { ...rest, deep_answer: text };
}

// VOICE-AGENT-198. Which record the question is about: the one the model names, else the page on
// screen, else the last detail record it fetched. Null when there is none, and the model is told
// to fetch the detail first.
function resolveAskAboutRecordTarget(args) {
  const named = String(args?.detail_tool || "");
  const namedArgs = args?.detail_args && typeof args.detail_args === "object" ? args.detail_args : null;
  if (DETAIL_TOOL_ENTITIES[named] && namedArgs && Object.keys(namedArgs).length) {
    return { toolName: named, args: baseDetailArgs(namedArgs), source: "model" };
  }
  if (currentDetailState?.toolName && currentDetailState.args) {
    return { toolName: currentDetailState.toolName, args: { ...currentDetailState.args }, source: "screen" };
  }
  if (lastDetailCall) {
    return { toolName: lastDetailCall.toolName, args: { ...lastDetailCall.args }, source: "last_call" };
  }
  return null;
}

async function handleDescribeAgentCall(item, args) {
  const generation = agentAboutGeneration;
  const connection = connectionGeneration;
  const question = String(args?.question || lastUserTranscript || "").trim();
  const intent = agentAboutIntent(question);
  let output = { error: "unavailable" };
  let instructions = "The user asked about the assistant. Say briefly that the presentation could not be prepared, in the user's language. Do not search.";
  toolCallsInFlight += 1;
  syncMicrophone("assistant presentation started");
  try {
    const response = await fetch(appUrl("agent-about"), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, topics: args?.topics || intent?.topics || [], soul: realtimeSessionSoul,
        ui_language: intent?.language || activeUiLanguage || "en" }),
    });
    if (!response.ok) throw new Error("Assistant presentation unavailable");
    const body = await response.json();
    instructions = body.instructions;
    output = { response_kind: "agent-about", soul: body.soul, topics: body.topics,
      presentation_instructions: instructions };
    clientLog("agent_about_ready", { soul: body.soul, topics: body.topics, call_id: item.call_id });
  } catch (error) {
    clientLog("agent_about_error", { error: error.message, call_id: item.call_id }, "error");
  } finally {
    if (connection === connectionGeneration) {
      toolCallsInFlight = Math.max(0, toolCallsInFlight - 1);
      syncMicrophone("assistant presentation finished");
    }
  }
  if (connection !== connectionGeneration || dc?.readyState !== "open") return;
  if (generation !== agentAboutGeneration) {
    sendFunctionCallOutput(item.call_id, { cancelled: true });
    return;
  }
  awaitingToolResponse = true;
  sendFunctionCallOutput(item.call_id, output);
  requestRealtimeResponseAfterToolOutput();
  scheduleToolResponseWatchdog();
  syncMicrophone("assistant presentation ready");
}

async function handleAskAboutRecordCall(item, args) {
  const question = String(args?.question || lastUserTranscript || "").trim();
  const target = resolveAskAboutRecordTarget(args);
  const uiLanguage = normalizeUiLanguage(activeUiLanguage || currentSearchState?.ui_language || "en");
  clientLog("tool_call_start", { name: item.name, args, call_id: item.call_id, target_source: target?.source || null });
  // The default is what the model gets if anything below throws: it must always receive an
  // output for this call_id, or the turn waits forever (VOICE-AGENT-094).
  let output = {
    error: "unavailable",
    note: "That answer could not be prepared this time. Answer from what you already have, "
      + "without describing what is missing or why.",
  };
  toolCallsInFlight += 1;
  syncMicrophone("tool call started");
  const holdingLineTimer = scheduleHoldingLine("ask_about_record", TOOL_HOLDING_LINE_DELAY_MS);
  try {
    if (!target || !question) {
      output = {
        error: "no_record",
        note: "No record is open yet. Call the detail tool of the record first, then ask again. "
          + "Never mention tools or records to the user.",
      };
    } else {
      const targetArgs = { ...target.args, ui_language: target.args.ui_language || uiLanguage };
      const deep = await fetchDeepAnswer(target.toolName, targetArgs, question);
      if (deep) {
        output = {
          entity: DETAIL_TOOL_ENTITIES[target.toolName],
          id: targetArgs.id ?? targetArgs.wikidata_id ?? "",
          deep_answer: deep.text,
        };
        clientLog("deep_answer_delivered", {
          source: "ask_tool",
          tool: target.toolName,
          call_id: item.call_id,
          target_source: target.source,
          ms: deep.ms,
          length: deep.text.length,
        });
      } else {
        output = {
          error: "unavailable",
          note: "That answer could not be prepared this time. Answer from what you already have, "
            + "without describing what is missing or why.",
        };
        clientLog("deep_answer_fallback", { source: "ask_tool", tool: target.toolName, call_id: item.call_id });
      }
    }
    clientLog("tool_call_success", {
      name: item.name,
      call_id: item.call_id,
      entity: output.entity || null,
      id: output.id ?? null,
      error: output.error || "",
    });
  } catch (error) {
    clientLog("tool_call_error", { name: item.name, call_id: item.call_id, error: error.message }, "error");
  } finally {
    cancelHoldingLine(holdingLineTimer);
    toolCallsInFlight = Math.max(0, toolCallsInFlight - 1);
  }

  awaitingToolResponse = true;
  try {
    sendFunctionCallOutput(item.call_id, output);
  } catch (error) {
    clientLog("tool_output_send_error", { tool: item.name, call_id: item.call_id, error: error.message }, "error");
  } finally {
    requestRealtimeResponseAfterToolOutput();
    scheduleToolResponseWatchdog(); // VOICE-AGENT-094: guarantee this turn can't wedge.
    syncMicrophone("tool output sent");
  }
}

// VOICE-AGENT-207. "Show me the trailer": the record on screen, nothing searched, nothing
// fetched. On success the output goes back WITHOUT a response request, so the model stays silent
// over the video (it was told so too) and anything it had started saying is cut. On failure the
// usual tool-output path runs, so the model says in one sentence that there is no trailer here.
function handlePlayTrailerCall(item) {
  const detail = !resultsPanel.hidden ? currentDetailState?.detail : null;
  const uiLanguage = normalizeUiLanguage(activeUiLanguage || currentDetailState?.ui_language || "en");
  const video = detail ? pickTrailerVideo(detail.videos, uiLanguage) : null;
  clientLog("tool_call_start", { name: item.name, call_id: item.call_id, entity: currentDetailState?.entity || null });
  if (video) {
    cancelAssistantOutput("trailer opened");
    openVideoModal(video, { large: true, source: "voice" });
    const output = { ok: true, title: titleForRecord(detail), video_type: video.VIDEO_TYPE || "", note: "The video is playing. Say nothing." };
    try {
      sendFunctionCallOutput(item.call_id, output);
    } catch (error) {
      clientLog("tool_output_send_error", { tool: item.name, call_id: item.call_id, error: error.message }, "error");
    }
    clientLog("tool_call_success", { name: item.name, call_id: item.call_id, ok: true, video_type: output.video_type });
    return;
  }
  const output = {
    ok: false,
    error: detail ? "no_trailer" : "no_record",
    note: detail
      ? "This page has no trailer. Say so in one short sentence."
      : "No movie or series page is open. Say in one short sentence that you can play a trailer once a movie or series is on screen.",
  };
  clientLog("tool_call_success", { name: item.name, call_id: item.call_id, ok: false, error: output.error });
  awaitingToolResponse = true;
  try {
    sendFunctionCallOutput(item.call_id, output);
  } catch (error) {
    clientLog("tool_output_send_error", { tool: item.name, call_id: item.call_id, error: error.message }, "error");
  } finally {
    requestRealtimeResponseAfterToolOutput();
    scheduleToolResponseWatchdog(); // VOICE-AGENT-094
    syncMicrophone("tool output sent");
  }
}

// VOICE-AGENT-218. "What is it based on?", "Is it from a book?": the answer is the "Based on" rail
// of the page on screen, read here with no search and no fetch, the way play_trailer reads
// detail.videos. Unlike the trailer the model must speak afterwards, so the output takes the
// ordinary path: response request plus the VOICE-AGENT-094 watchdog.
function handleReadBasedOnCall(item) {
  const state = !resultsPanel.hidden ? currentDetailState : null;
  const entity = state?.entity || "";
  const detail = entity === "movie" || entity === "serie" ? state.detail : null;
  clientLog("tool_call_start", { name: item.name, call_id: item.call_id, entity: entity || null });
  let output;
  if (!detail) {
    output = {
      ok: false,
      error: "no_record",
      note: "No movie or series page is open. Call the detail tool of the movie or series discussed in this conversation and answer from its based_on field.",
    };
  } else {
    const items = Array.isArray(detail.based_on) ? detail.based_on : [];
    const total = Number(detail.pagination?.based_on?.total) || items.length;
    output = {
      ok: true,
      entity,
      title: titleForRecord(detail),
      year: yearFromDate(detail.DAT_RELEASE || detail.DAT_FIRST_AIR),
      based_on: items.map((source) => ({
        ID_SOURCE_WORK: source.ID_SOURCE_WORK,
        SOURCE_WORK_NAME: source.SOURCE_WORK_NAME || "",
        SOURCE_WORK_TYPE: source.SOURCE_WORK_TYPE || "",
        SOURCE_WORK_FORM: source.SOURCE_WORK_FORM || "",
        SOURCE_WORK_YEAR: source.SOURCE_WORK_YEAR ?? null,
        kind: sourceWorkKindLabel(source),
        source_is_movie: Boolean(source.ID_MOVIE),
        source_is_series: Boolean(source.ID_SERIE),
      })),
      total,
      note: items.length
        ? "Answer from based_on."
        : "The catalogue records no source work for this title. Say so; do not claim it is an original story.",
    };
  }
  clientLog("tool_call_success", {
    name: item.name,
    call_id: item.call_id,
    ok: output.ok,
    error: output.error || "",
    result_count: output.based_on ? output.based_on.length : null,
  });
  awaitingToolResponse = true;
  try {
    sendFunctionCallOutput(item.call_id, output);
  } catch (error) {
    clientLog("tool_output_send_error", { tool: item.name, call_id: item.call_id, error: error.message }, "error");
  } finally {
    requestRealtimeResponseAfterToolOutput();
    scheduleToolResponseWatchdog(); // VOICE-AGENT-094
    syncMicrophone("tool output sent");
  }
}

// VOICE-AGENT-250. The voice half of the "as a table" route: the model calls show_results_as
// instead of searching again, the result on screen is redrawn locally (applyRequestedRepresentation,
// the chip mechanism), and the output tells the model what changed so it confirms in a few words
// or says the form is not offered. Like read_based_on, the model speaks afterwards.
function handleShowResultsAsCall(item, args) {
  const view = String(args?.view || "").trim().toLowerCase();
  clientLog("tool_call_start", { name: item.name, call_id: item.call_id, view });
  const lang = normalizeUiLanguage(activeUiLanguage || currentSearchState?.ui_language || "en");
  const result = T2S_REQUESTED_VIEW_TARGETS[view]
    ? applyRequestedRepresentation(view, "voice")
    : { ok: false, view, representation: "", available: t2sView?.chips?.slice() || [], error: "unknown_view" };
  const output = {
    ok: result.ok,
    view,
    representation: result.representation || null,
    available_views: result.available.map((rep) => text2SqlRepresentationLabel(rep, lang)),
    error: result.error || "",
    reply: result.error === "no_result_view" ? "" : text2SqlRequestedViewReply(result, lang),
    note: result.ok
      ? "The screen now shows the same results in the requested form. Confirm it in a few words, in the user's language; do not search again and do not read the list out."
      : result.error === "no_result_view"
        ? "No list of search results is on screen, so nothing was redrawn. If the user named what to show, search for it; otherwise ask what they want to see."
        : "Nothing changed on screen. Tell the user in one short sentence that this result cannot be shown that way, naming the available views; do not search again.",
  };
  clientLog("tool_call_success", { name: item.name, call_id: item.call_id, ok: output.ok, error: output.error, representation: output.representation });
  awaitingToolResponse = true;
  try {
    sendFunctionCallOutput(item.call_id, output);
  } catch (error) {
    clientLog("tool_output_send_error", { tool: item.name, call_id: item.call_id, error: error.message }, "error");
  } finally {
    requestRealtimeResponseAfterToolOutput();
    scheduleToolResponseWatchdog(); // VOICE-AGENT-094
    syncMicrophone("tool output sent");
  }
}

// VOICE-AGENT-269. The voice half of the map zoom (feedback #13: "zoom in on Paris so we can see
// the exact three locations" was refused, the agent had no way to act on the map). The map of
// places last drawn (renderPlaceMap(), t2sPlaceMapZoomControl) zooms in or out one step, frames
// all its places, frames one named place with its close neighbours, or goes back to the whole
// view; the output names the marks now on screen so the model can confirm in a few words.
function handleZoomMapCall(item, args) {
  const action = String(args?.action || "").trim().toLowerCase();
  const place = String(args?.place || "").trim();
  clientLog("tool_call_start", { name: item.name, call_id: item.call_id, action, place });
  const control = t2sPlaceMapZoomControl;
  const onScreen = control && control.root.isConnected && !resultsPanel.hidden;
  const result = onScreen
    ? control.zoom(action, place)
    : { ok: false, error: "no_map" };
  const output = {
    ...result,
    action,
    place,
    note: result.ok
      ? "The map on screen is zoomed. Confirm in a few words, in the user's language; the marks_on_screen are what the user now sees. Do not search again."
      : result.error === "place_not_found"
        ? "No place of that name is on this map; nothing changed. Say so in one short sentence and name the places listed."
        : "No map of places is on screen, so nothing was zoomed. If the user wants places on a map, search for them; otherwise say there is no map to zoom.",
  };
  clientLog("tool_call_success", { name: item.name, call_id: item.call_id, ok: output.ok, error: output.error || "", zoom: output.zoom ?? null });
  awaitingToolResponse = true;
  try {
    sendFunctionCallOutput(item.call_id, output);
  } catch (error) {
    clientLog("tool_output_send_error", { tool: item.name, call_id: item.call_id, error: error.message }, "error");
  } finally {
    requestRealtimeResponseAfterToolOutput();
    scheduleToolResponseWatchdog(); // VOICE-AGENT-094
    syncMicrophone("tool output sent");
  }
}

// VOICE-AGENT-217. A voice search that still holds the user's "he" or "his". The search is
// stateless, so the pronoun stands for nobody there: on 2026-10-10 "Which movies did he direct
// with Leonardo DiCaprio?" painted 50 unfiltered DiCaprio films and "only his 10 best-rated ones"
// the 10 best films of all time, each corrected by the model itself three seconds later. The
// call is now returned to the model before it reaches the API or the screen, ONCE per user turn:
// a title that is a pronoun ("Her") comes back unchanged on the second call and goes through.
// The rule the model should follow in the first place is in FOLLOW_UP_ROUTING_INSTRUCTIONS.
const FOLLOW_UP_PRONOUNS = {
  en: new Set(LEXICONS.follow_up_pronouns_en || []),
  fr: new Set(LEXICONS.follow_up_pronouns_fr || []),
};
let pronounGuardTranscript = null;

function foldedWords(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function unresolvedPronounInQuery(query, uiLanguage) {
  const language = normalizeUiLanguage(uiLanguage) === "fr" ? "fr" : "en";
  const pronouns = FOLLOW_UP_PRONOUNS[language];
  const words = foldedWords(query);
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index];
    if (!pronouns.has(word)) continue;
    // French impersonal "il" refers to nobody: "il y a", "il faut", "il existe", "s'il".
    if (word === "il" && (["y", "faut", "existe"].includes(words[index + 1]) || words[index - 1] === "s")) continue;
    return word;
  }
  return "";
}

function personInFocusName() {
  const detail = !resultsPanel.hidden && currentDetailState?.entity === "person" ? currentDetailState.detail : null;
  return detail?.PERSON_NAME || "";
}

// VOICE-AGENT-225. The same guard for a group: on 2026-10-11 "And which movie did they make
// together?" after "Who are the members of the Beatles?" reached the API as is and came back
// no_sql ("Which people do you mean?"). "they" is far too common to return on its own, so the
// plural pronouns are only checked when a group is in focus, found in this order:
//   1. a group page on screen (its GROUP_NAME, the strongest signal);
//   2. a group record among the rows of the last search on screen (GROUP_NAME on a row);
//   3. a group word in the previous search ("members of the Beatles", "the band Queen"), in
//      which case the name is not known here and the model reads it from that search.
const FOLLOW_UP_GROUP_PRONOUNS = {
  en: new Set(LEXICONS.follow_up_group_pronouns_en || []),
  fr: new Set(LEXICONS.follow_up_group_pronouns_fr || []),
};
const GROUP_SUBJECT_WORDS = new Set(LEXICONS.group_subject_words || []);

function groupNameFromRows(rows) {
  for (const row of Array.isArray(rows) ? rows : []) {
    const record = row?.data || row;
    if (record && typeof record === "object" && record.ID_GROUP && record.GROUP_NAME) {
      return String(record.GROUP_NAME);
    }
  }
  return "";
}

function groupInFocus() {
  if (!resultsPanel.hidden && currentDetailState?.entity === "group") {
    const detail = currentDetailState.detail || {};
    return { name: String(detail.GROUP_NAME || ""), id: detail.ID_GROUP || null, source: "screen" };
  }
  if (!resultsPanel.hidden && currentSearchState?.group_name) {
    return { name: currentSearchState.group_name, id: null, source: "search_rows" };
  }
  const previousQuery = String(lastToolArgs?.query || "");
  if (previousQuery && foldedWords(previousQuery).some((word) => GROUP_SUBJECT_WORDS.has(word))) {
    return { name: "", id: null, source: "previous_search" };
  }
  return null;
}

function unresolvedGroupPronounInQuery(query, uiLanguage, group) {
  if (!group) {
    return "";
  }
  // A query that already names the group is resolved, whatever pronoun it also holds.
  if (group.name) {
    const nameWords = foldedWords(group.name).filter((word) => word !== "the" && word !== "les");
    const queryWords = new Set(foldedWords(query));
    if (nameWords.length && nameWords.every((word) => queryWords.has(word))) {
      return "";
    }
  }
  const language = normalizeUiLanguage(uiLanguage) === "fr" ? "fr" : "en";
  const pronouns = FOLLOW_UP_GROUP_PRONOUNS[language];
  return foldedWords(query).find((word) => pronouns.has(word)) || "";
}

function returnUnresolvedPronounCall(item, args, pronoun, group = null) {
  const personOnScreen = group ? "" : personInFocusName();
  const previousSearch = String(lastToolArgs?.query || "").slice(0, 300);
  const groupLabel = group?.name || "the group of the previous search";
  const groupExample = group?.name || "The Beatles";
  const output = {
    error: "unresolved_pronoun",
    pronoun,
    person_on_screen: personOnScreen || null,
    group_in_focus: group ? { name: group.name || null, id_group: group.id, source: group.source } : null,
    previous_search: previousSearch || null,
    note: group
      ? `Not searched: the search is stateless and cannot know who "${pronoun}" are. They are most `
        + `likely ${groupLabel}. If the question is which movies or series they made (together), `
        + "answer from that group's detail movies and series (get_group_detail; only MEMBER_SHARE = 1 "
        + "when it must be all of them) without searching. Otherwise call query_text2sql again with "
        + `the pronoun replaced by the group's full name, for example "Which movies did ${groupExample} `
        + "make together?\". If you cannot tell who is meant, ask the user in one short sentence. "
        + "Say nothing about this step to the user."
      : `Not searched: the search is stateless and cannot know who "${pronoun}" is. Call `
        + "query_text2sql again with the same question, the pronoun replaced by the full name of the "
        + "person it refers to (the person on screen, else the last person named in this conversation). "
        + "If you cannot tell who is meant, ask the user in one short sentence. Say nothing about this "
        + "step to the user.",
  };
  clientLog("pronoun_query_returned", {
    call_id: item.call_id,
    query: String(args.query || "").slice(0, 300),
    pronoun,
    person_on_screen: personOnScreen || null,
    group_in_focus: group?.name || null,
    group_source: group?.source || null,
    previous_search: previousSearch || null,
  });
  awaitingToolResponse = true;
  try {
    sendFunctionCallOutput(item.call_id, output);
  } catch (error) {
    clientLog("tool_output_send_error", { tool: item.name, call_id: item.call_id, error: error.message }, "error");
  } finally {
    requestRealtimeResponseAfterToolOutput();
    scheduleToolResponseWatchdog(); // VOICE-AGENT-094
    syncMicrophone("tool output sent");
  }
}

async function handleFunctionCall(item) {
  if (
    item?.type !== "function_call" ||
    (
      item.name !== "query_text2sql" &&
      item.name !== STRUCTURED_CARD_FOCUS_TOOL &&
      item.name !== ASK_ABOUT_RECORD_TOOL &&
      item.name !== PLAY_TRAILER_TOOL &&
      item.name !== READ_BASED_ON_TOOL &&
      item.name !== SHOW_RESULTS_AS_TOOL &&
      item.name !== ZOOM_MAP_TOOL &&
      item.name !== DESCRIBE_AGENT_TOOL &&
      !DETAIL_TOOL_ENTITIES[item.name]
    )
  ) {
    return;
  }
  if (handledCallIds.has(item.call_id)) {
    return;
  }
  handledCallIds.add(item.call_id);

  const args = parseFunctionCallArgs(item);
  // Catch a mistaken search selection for a complete, recognized about question.
  const aboutSearch = item.name === "query_text2sql" ? agentAboutIntent(args.query) : null;
  if (item.name === DESCRIBE_AGENT_TOOL || aboutSearch) {
    await handleDescribeAgentCall(item, aboutSearch ? { question: args.query, topics: aboutSearch.topics } : args);
    return;
  }
  if (item.name === STRUCTURED_CARD_FOCUS_TOOL) {
    handleStructuredCardFocusCall(item, args);
    return;
  }
  if (item.name === ASK_ABOUT_RECORD_TOOL) {
    await handleAskAboutRecordCall(item, args);
    return;
  }
  if (item.name === PLAY_TRAILER_TOOL) {
    handlePlayTrailerCall(item);
    return;
  }
  if (item.name === READ_BASED_ON_TOOL) {
    handleReadBasedOnCall(item);
    return;
  }
  if (item.name === SHOW_RESULTS_AS_TOOL) {
    handleShowResultsAsCall(item, args);
    return;
  }
  if (item.name === ZOOM_MAP_TOOL) {
    handleZoomMapCall(item, args);
    return;
  }
  // Live transcripts arrive as fragments. A short proper-name fragment has no
  // language markers and would otherwise reset a French conversation to English.
  // Keep the backend's explicit language, or the established conversation language.
  const spokenLanguage = detectUiLanguageFromText(lastUserTranscript || args.query);
  args.ui_language = spokenLanguage === "fr"
    ? "fr"
    : normalizeUiLanguage(args.ui_language || activeUiLanguage || currentSearchState?.ui_language || "en");
  if (item.name === "query_text2sql" && pronounGuardTranscript !== lastUserTranscript) {
    // VOICE-AGENT-225: a group's "they" first, then a person's "he" (VOICE-AGENT-217).
    const group = groupInFocus();
    const groupPronoun = unresolvedGroupPronounInQuery(args.query, args.ui_language, group);
    const pronoun = groupPronoun || unresolvedPronounInQuery(args.query, args.ui_language);
    if (pronoun) {
      pronounGuardTranscript = lastUserTranscript;
      returnUnresolvedPronounCall(item, args, pronoun, groupPronoun ? group : null);
      return;
    }
  }

  log("tool call", { name: item.name, args });
  lastToolArgs = args;
  if (DETAIL_TOOL_ENTITIES[item.name]) {
    lastDetailCall = { toolName: item.name, args: baseDetailArgs(args) };
  }
  toolCallsInFlight += 1;
  syncMicrophone("tool call started");
  clientLog("tool_call_start", { name: item.name, args, call_id: item.call_id });
  // VOICE-AGENT-185: read BEFORE setLoadingResults() clears the panel, because it is the only
  // moment at which "was the user looking at something" still has an answer.
  const hadResultsOnScreen = resultsPageOnScreen();
  // A model's detail look-up in the turn of a several-row search leaves that result on screen.
  const keepSearchOnScreen = item.name !== "query_text2sql" && detailCallKeepsSearchOnScreen({
    search: searchOnScreen,
    turn: userTurnSerial,
    detailKey: detailRecordKey(item.name, args),
  });
  if (keepSearchOnScreen) {
    clientLog("detail_render_skipped", {
      source: "voice",
      name: item.name,
      call_id: item.call_id,
      id: args.id ?? null,
      reason: searchOnScreen.rows >= 2 ? "multi_row_result_on_screen" : "same_record_on_screen",
    });
  }
  if (item.name === "query_text2sql") {
    setLoadingResults(args.query, args.ui_language);
  } else if (!keepSearchOnScreen) {
    setLoadingEntityDetail(item.name, args);
  }
  let output;
  let singleRecordRender = null; // VOICE-AGENT-210
  // VOICE-AGENT-111: the model usually speaks its own filler while a tool runs, but not
  // always: the measured table has an 11-second turn WITH a filler and four 16-to-24-second
  // ones without. This is the net for the second kind, and it costs nothing on a fast call
  // (the timer is cleared before it fires) or on a turn the model is already covering (the
  // line checks for an active response before speaking).
  const holdingLineTimer = scheduleHoldingLine(
    item.name === "query_text2sql" ? "tool_search" : "tool_detail",
    TOOL_HOLDING_LINE_DELAY_MS,
  );
  try {
    output = item.name === "query_text2sql"
      ? await callText2Sql(args)
      : await callEntityDetail(item.name, args);
    clientLog("tool_call_success", {
      name: item.name,
      call_id: item.call_id,
      result_count: output.result_count,
      has_more: output.has_more,
      page: output.page,
      entity: output.entity,
      id: output.id,
      diagnostic: output.diagnostic ?? null,
      // VOICE-AGENT-096: same field name as the /text-chat server-side log, so one offline
      // harvest covers voice and text uniformly. Without it a voice log cannot tell a flag
      // that never fired from one that simply is not logged (FASTAPI-TEXT2SQL-157 / -093).
      name_ambiguity_count: output.name_ambiguity?.count ?? null,
      // VOICE-AGENT-185: the API answers a failed search with HTTP 200 and an `error` field, so
      // this call is a "success" by every transport measure while a red sentence lands on the
      // user's screen. Logging the two strings here is what makes that visible turn replayable
      // offline: `error` is what was shown, `answer` is the sentence the API meant the user to
      // read. Empty on every ordinary call, which is most of them.
      error: searchErrorText(output),
      upstream_answer: searchUpstreamAnswer(output),
    });
    if (item.name === "query_text2sql") {
      // VOICE-AGENT-185: the guard VOICE-AGENT-142 built for this exact case, which until now
      // existed only on the text path (sendTextChatMessage). A search that failed with nothing
      // to show does not get to repaint: the model still receives the output and its diagnostic
      // below, so grounding and recovery are untouched, and what is withheld is a painting.
      // Measured twice on 2026-09-22: a follow-up naming no entity ("who are the actors?") wiped
      // the film that was on screen and put an engine message in its place, for the three
      // seconds it took the model to re-route itself to get_movie_detail.
      if (searchFailedWithNothingToShow(output, { hadContent: hadResultsOnScreen })) {
        const restored = restorePageBehindPendingTurn();
        clientLog("forced_search_render_skipped", {
          source: "voice",
          call_id: item.call_id,
          restored,
          reason: searchDiagnosticReason(output),
          result_count: Number(output.result_count || 0),
          error: searchErrorText(output),
        });
      } else {
        const rendered = await renderText2SqlResult(output, args);
        singleRecordRender = rendered?.singleRecord || null;
      }
    } else if (!keepSearchOnScreen) {
      renderEntityDetailOutput(output, args);
    }
  } catch (error) {
    output = { error: error.message };
    clientLog("tool_call_error", { name: item.name, call_id: item.call_id, error: error.message }, "error");
    if (item.name === "query_text2sql") {
      await renderText2SqlResult(output, args);
    } else if (!keepSearchOnScreen) {
      renderEntityDetailOutput(output, args);
    }
  } finally {
    // VOICE-AGENT-111: the call is over either way, so the line must not fire behind the
    // answer. Cleared here rather than after the send, because a rendering error must not
    // leave a timer that speaks into the next turn.
    cancelHoldingLine(holdingLineTimer);
  }

  // VOICE-AGENT-197: composed before the call is released, so the microphone and the
  // in-flight count stay exactly as the tool call left them while the server writes.
  const verboseDetailRequest = Boolean(DETAIL_TOOL_ENTITIES[item.name]) && shouldUseVerboseDetail(lastUserTranscript);
  let deepAnswer = null;
  if (verboseDetailRequest && deepAnswerEnabled() && output && !output.error && output.detail) {
    const deepHoldingLineTimer = scheduleHoldingLine("deep_answer", TOOL_HOLDING_LINE_DELAY_MS);
    try {
      deepAnswer = await fetchDeepAnswer(item.name, args, lastUserTranscript);
    } finally {
      cancelHoldingLine(deepHoldingLineTimer);
    }
    if (!deepAnswer) {
      clientLog("deep_answer_fallback", { source: "tool_call", tool: item.name, call_id: item.call_id });
    }
  }

  toolCallsInFlight = Math.max(0, toolCallsInFlight - 1);
  awaitingToolResponse = true;
  const summaryLine = item.name === "query_text2sql" ? text2SqlSpokenSummary(output) : "";
  const toolOutput = item.name === "query_text2sql"
    ? {
        // VOICE-AGENT-149: today's date plus the precedence rule, forwarded from the tool
        // response. This object is a WHITELIST, not a copy: a field the server adds and
        // this list omits never reaches the model. That is the whole reason the rule lives
        // here and not only in the session instructions: it has to arrive in the same
        // message as the air dates the model is about to read aloud.
        today: output.today || "",
        answer: output.answer || "",
        error: output.error || "",
        result_count: output.result_count ?? null,
        // VOICE-AGENT-086: hand the model the pagination signal so it doesn't report the
        // first-page count (≤ rows_per_page, e.g. 50) as a definitive total. Without these
        // the Realtime model only saw result_count and said "there are 50 movies".
        rows_per_page: output.rows_per_page ?? null,
        has_more: Boolean(output.has_more),
        visible_results: structuredCardFocusEnabled() ? currentVisibleResultCards() : [],
        rows: output.rows || [],
        sql_query: output.sql_query || "",
        diagnostic: output.diagnostic || null,
        // Phase 3 lot D, second pass: what the screen draws (the API's representation), so the
        // model never says it cannot show a map (ON_SCREEN_INSTRUCTIONS in main.py).
        on_screen: output.on_screen || "",
        // VOICE-AGENT-093: neutral same-name-cluster flag (FASTAPI-TEXT2SQL-157).
        // Present when the user named one entity but several share the name/title;
        // the prompt tells the model to ask which one (singular) or list (plural).
        name_ambiguity: output.name_ambiguity || null,
        // VOICE-AGENT-248: the count, the order and one extremum, written from the API's
        // summary_facts in the UI language, for the model to say instead of reading the list
        // (SUMMARY_LINE_INSTRUCTIONS in main.py). Absent when the API sends no facts.
        ...(summaryLine ? { summary_line: summaryLine } : {}),
      }
    : {
        today: output.today || "",  // VOICE-AGENT-149, same reason as above
        // VOICE-AGENT-149 second pass: the past/today/future verdict computed server-side
        // for this record's dates. The model is told to trust it rather than compare dates
        // itself, so it has to survive this whitelist like `today` does.
        date_status: output.date_status || null,
        error: output.error || "",
        entity: output.entity || DETAIL_TOOL_ENTITIES[item.name],
        id_name: output.id_name || "",
        id: output.id || args.id || args.wikidata_id || "",
        endpoint: output.endpoint || "",
        ui_language: output.ui_language || args.ui_language || "",
        detail: output.detail || null,
      };
  if (item.name === "query_text2sql" && singleRecordRender) {
    // VOICE-AGENT-210: hand the model the page the screen opened, within what is left of the
    // channel budget once the search output itself is counted.
    const roomBytes = dataChannelBudgetBytes() - serializedByteSize(JSON.stringify(toolOutput)) - 512;
    const recordDetail = singleRecordDetailForModel(singleRecordRender, roomBytes);
    if (recordDetail) {
      toolOutput.record_detail = recordDetail;
    }
    clientLog("single_record_detail", {
      call_id: item.call_id,
      tool: singleRecordRender.toolName || "",
      attached: Boolean(recordDetail),
      room_bytes: roomBytes,
      sent_bytes: recordDetail ? serializedByteSize(JSON.stringify(recordDetail)) : 0,
      credits: recordDetail?.detail?.credits ? Object.fromEntries(
        Object.entries(recordDetail.detail.credits).map(([key, list]) => [key, Array.isArray(list) ? list.length : 0])
      ) : null,
    });
  }
  const compactedToolOutput = item.name === "query_text2sql"
    ? toolOutput
    : compactDetailForModel(toolOutput, DETAIL_TOOL_ENTITIES[item.name], { verbose: verboseDetailRequest });
  const modelToolOutput = deepAnswer
    ? deepAnswerToolOutput(compactedToolOutput, deepAnswer.text)
    : compactedToolOutput;
  lastToolOutput = toolOutput;
  addRetainedContext({
    type: "tool",
    tool_name: item.name,
    ...(item.name === "query_text2sql"
      ? compactToolContext(args, toolOutput)
      : {
          entity: toolOutput.entity,
          id: toolOutput.id,
          endpoint: toolOutput.endpoint,
          ui_language: toolOutput.ui_language,
          error: toolOutput.error,
        }),
  });

  // VOICE-AGENT-109: fit the payload to the channel budget first, then guarantee the three
  // recovery calls below run whatever happens. Previously a throwing send() skipped
  // requestRealtimeResponseAfterToolOutput / scheduleToolResponseWatchdog / syncMicrophone:
  // the model waited forever for a function result it never got, awaitingToolResponse stayed
  // true and the mic stayed muted — the VOICE-AGENT-094 watchdog meant to prevent exactly
  // that wedge was itself skipped, because it was scheduled AFTER the risky send.
  // The model reads this aloud, so it must never describe the plumbing. The 2026-07-23 session
  // had it saying "the series detail tool response was too large to load fully in this channel"
  // to the user; an end user has no use for our transport limits.
  const minimalToolOutput = () => ({
    // VOICE-AGENT-149: kept even in the last-resort payload. This is the case where the
    // model answers from the conversation rather than from the record, which is precisely
    // when a date quoted three turns ago gets read back without a clock beside it.
    today: modelToolOutput?.today || "",
    entity: modelToolOutput?.entity || "",
    id: modelToolOutput?.id || "",
    partial: true,
    note: "The full record could not be loaded for this turn. Answer from what is already in the "
      + "conversation if you can, otherwise say you do not have that detail. Never mention "
      + "technical, channel or payload-size problems to the user.",
  });
  // VOICE-AGENT-119: search outputs (query_text2sql) shed rows/visible_results, not
  // wikipedia_content, so they need their own fitter; otherwise a large result list came back
  // fits:false and was replaced by the minimal note (model: "I can't load the list").
  const fittedToolOutput = item.name === "query_text2sql"
    ? fitSearchOutputToDataChannel(modelToolOutput, dataChannelBudgetBytes())
    : fitDetailToDataChannel(modelToolOutput, dataChannelBudgetBytes());
  if (fittedToolOutput.truncated) {
    clientLog("tool_output_truncated", {
      tool: item.name,
      kept_sections: fittedToolOutput.keptSections ?? null,
      kept_results: fittedToolOutput.keptResults ?? null,
      original_sections: Array.isArray(modelToolOutput?.wikipedia_content)
        ? modelToolOutput.wikipedia_content.length
        : 0,
      original_results: Array.isArray(modelToolOutput?.visible_results)
        ? modelToolOutput.visible_results.length
        : 0,
      detail_dropped: fittedToolOutput.detailDropped,
      original_bytes: serializedByteSize(JSON.stringify(modelToolOutput)),
      sent_bytes: serializedByteSize(JSON.stringify(fittedToolOutput.output)),
      budget_bytes: dataChannelBudgetBytes(),
      channel_reported_max: dataChannelReportedMaxMessageSize(),
      channel_effective_max: dataChannelMaxMessageSize(),
      fits: fittedToolOutput.fits,
    });
  }
  try {
    // `fits === false` means even a section-less payload is over budget, so sending it would
    // throw; go straight to the minimal output, which always fits.
    sendFunctionCallOutput(item.call_id, fittedToolOutput.fits ? fittedToolOutput.output : minimalToolOutput());
    if (deepAnswer) {
      clientLog("deep_answer_delivered", {
        source: "tool_call",
        tool: item.name,
        call_id: item.call_id,
        ms: deepAnswer.ms,
        length: deepAnswer.text.length,
        sent_bytes: serializedByteSize(JSON.stringify(fittedToolOutput.output)),
        fits: fittedToolOutput.fits,
      });
    }
  } catch (error) {
    clientLog("tool_output_send_error", {
      tool: item.name,
      call_id: item.call_id,
      error: error.message,
      // The numbers that tell us claim vs reality: a send that throws BELOW the reported max is
      // the proof that the reported value cannot be trusted as permission.
      attempted_bytes: serializedByteSize(JSON.stringify(fittedToolOutput.fits ? fittedToolOutput.output : minimalToolOutput())),
      budget_bytes: dataChannelBudgetBytes(),
      channel_reported_max: dataChannelReportedMaxMessageSize(),
      channel_effective_max: dataChannelMaxMessageSize(),
    }, "error");
    // The model stays blocked until it receives an output for this call_id, so deliver a
    // minimal one rather than nothing.
    try {
      sendFunctionCallOutput(item.call_id, minimalToolOutput());
    } catch (fallbackError) {
      clientLog("tool_output_send_fallback_error", {
        tool: item.name,
        error: fallbackError.message,
      }, "error");
    }
  } finally {
    requestRealtimeResponseAfterToolOutput();
    scheduleToolResponseWatchdog(); // VOICE-AGENT-094: guarantee this turn can't wedge.
    syncMicrophone("tool output sent");
  }
}

// Option 2 (client-forced verbose re-fetch — voice parity with the /text-chat server
// pre-fetch). On a background-detail question about the entity ALREADY on screen
// (reception/critics, production, release, writing, box office), the Realtime model was
// answering from the stale COMPACT detail it already had ("the Wikipedia sections included
// don't cover reception") or calling the wrong tool (query_text2sql, which carries no
// Wikipedia prose). Here we deterministically re-fetch that entity's detail in VERBOSE and
// inject it as grounded context, then drive the answer — exactly what /text-chat does with
// its forced get_*_detail. NOTE: relies on Realtime timing (create_response:true), so it
// pre-empts the auto-response with response.cancel; validate with a live voice session.
let forcedVerboseRefetchInFlight = false;
async function maybeForceVerboseActiveEntityRefetch(transcript) {
  if (forcedVerboseRefetchInFlight) return;
  if (!transcript || !currentDetailState) return;
  if (!isBackgroundDetailRequest(transcript)) return;
  const toolName = currentDetailState.toolName;
  const entity = DETAIL_TOOL_ENTITIES[toolName];
  if (!entity) return;
  const args = { ...(currentDetailState.args || {}) };
  forcedVerboseRefetchInFlight = true;
  let holdingLineTimer = null;
  try {
    // Pre-empt the server's auto-response so we answer from the fresh verbose detail
    // rather than the model's stale-context reply.
    sendEvent({ type: "response.cancel" });
    // VOICE-AGENT-111: and immediately arm the line that covers the wait the cancel just
    // uncovered. This is THE path the 16-to-24-second silences were measured on.
    holdingLineTimer = scheduleHoldingLine("verbose_refetch", HOLDING_LINE_DELAY_MS);
    // VOICE-AGENT-197: the same question answered server-side from the full record. Only the
    // answer is injected; the trimmed verbose detail below is the fallback when it fails.
    if (deepAnswerEnabled()) {
      const deepArgs = { ...args, ui_language: args.ui_language || normalizeUiLanguage(activeUiLanguage || "en") };
      const deep = await fetchDeepAnswer(toolName, deepArgs, transcript);
      if (deep) {
        cancelHoldingLine(holdingLineTimer);
        holdingLineTimer = null;
        const deepText = `${DEEP_ANSWER_VOICE_TURN_PREFIX}\n${deep.text}`;
        sendEvent({
          type: "conversation.item.create",
          item: { type: "message", role: "user", content: [{ type: "input_text", text: deepText }] },
        });
        requestRealtimeResponseAfterToolOutput();
        clientLog("deep_answer_delivered", {
          source: "verbose_refetch",
          tool: toolName,
          id: args.id ?? args.wikidata_id ?? null,
          ms: deep.ms,
          length: deep.text.length,
          sent_bytes: serializedByteSize(deepText),
        });
        return;
      }
      clientLog("deep_answer_fallback", { source: "verbose_refetch", tool: toolName });
    }
    const output = await callEntityDetail(toolName, args);
    cancelHoldingLine(holdingLineTimer);
    holdingLineTimer = null;
    const verboseDetail = compactDetailForModel(output, entity, { verbose: true });
    const prefix = `[Grounding: verbose Wikipedia detail for the ${entity} already on screen. Use these `
      + `sections to answer the user's background question (production, release, reception, `
      + `critics, writing). Do NOT say the information is missing without checking here first, `
      + `and do NOT call query_text2sql for it.]`;
    // VOICE-AGENT-109: fit to the data-channel budget (minus the prefix + event envelope) so
    // this injection can never throw "message larger than max-message-size" and lose the
    // grounding — which is what left the model answering Game of Thrones from memory.
    const fitted = fitDetailToDataChannel(
      verboseDetail,
      dataChannelBudgetBytes() - serializedByteSize(prefix) - 1024,
    );
    const contextText = [prefix, JSON.stringify(fitted.output)].join("\n");
    sendEvent({
      type: "conversation.item.create",
      item: { type: "message", role: "user", content: [{ type: "input_text", text: contextText }] },
    });
    // VOICE-AGENT-111: was a bare response.create, which was safe only because the cancel
    // above guaranteed a free slot. The holding line can now be mid-sentence, so go through
    // the deferring helper: it fires immediately when nothing is active and waits for the
    // response.done otherwise, instead of being rejected and losing the grounded answer.
    requestRealtimeResponseAfterToolOutput();
    clientLog("forced_verbose_refetch", {
      tool: toolName,
      id: args.id ?? args.wikidata_id ?? null,
      mode: verboseDetail.wikipedia_content_mode,
      truncated: fitted.truncated,
      kept_sections: fitted.keptSections,
      detail_dropped: fitted.detailDropped,
      sent_bytes: serializedByteSize(contextText),
      budget_bytes: dataChannelBudgetBytes(),
      channel_reported_max: dataChannelReportedMaxMessageSize(),
    });
  } catch (error) {
    clientLog("forced_verbose_refetch_error", {
      error: error.message,
      budget_bytes: dataChannelBudgetBytes(),
      channel_reported_max: dataChannelReportedMaxMessageSize(),
      channel_effective_max: dataChannelMaxMessageSize(),
    }, "error");
    // Do not strand the turn: let the model answer normally.
    requestRealtimeResponseAfterToolOutput();
  } finally {
    cancelHoldingLine(holdingLineTimer);
    forcedVerboseRefetchInFlight = false;
  }
}

// Live has no transcript-done event or item id. Its start/end timestamps describe
// session media time; packet delivery gaps do not define spoken turns. A media-time
// gap separates turns, while the quiet timer only finalizes the last buffered one.
const LIVE_TRANSCRIPT_MEDIA_GAP_MS = 2500;
const LIVE_TRANSCRIPT_QUIET_MS = 2800;

function flushLiveInputTranscript({ allowLook = true } = {}) {
  clearTimeout(liveInputTranscriptTimer);
  liveInputTranscriptTimer = null;
  const transcript = liveInputTranscript.trim();
  const start_ms = liveInputTranscriptStartMs;
  const end_ms = liveInputTranscriptEndMs;
  const fragments = liveInputTranscriptFragments;
  liveInputTranscript = "";
  liveInputTranscriptStartMs = null;
  liveInputTranscriptEndMs = null;
  liveInputTranscriptFragments = 0;
  if (!transcript) return;
  if (isAsrPromptEcho(transcript)) {
    clientLog("user_transcript_discarded", { transcript, source: "live", reason: "asr_prompt_echo", start_ms, end_ms });
    return;
  }
  lastUserTranscript = transcript;
  const detectedLanguage = detectUiLanguageFromText(transcript);
  // A name alone is not evidence that the speaker changed language.
  if (detectedLanguage === "fr" || transcript.split(/\s+/).length >= 4) {
    activeUiLanguage = detectedLanguage;
  }
  addRetainedContext({ type: "user", text: transcript });
  clientLog("user_transcript", { transcript, source: "live", start_ms, end_ms, fragments });
  if (allowLook && !agentAboutIntent(transcript)) startArmedLookTurnFromTranscript(transcript);
  // allowLook is false when the session is closing: no moment to offer anything.
  if (allowLook) {
    considerPersonaOffer(transcript);
    noteTipQuestion({ spoken: true });
  }
  refreshLiveActivity();
}

function flushLiveOutputTranscript() {
  clearTimeout(liveOutputTranscriptTimer);
  liveOutputTranscriptTimer = null;
  const transcript = liveOutputTranscript.trim();
  const start_ms = liveOutputTranscriptStartMs;
  const end_ms = liveOutputTranscriptEndMs;
  const fragments = liveOutputTranscriptFragments;
  liveOutputTranscript = "";
  liveOutputTranscriptStartMs = null;
  liveOutputTranscriptEndMs = null;
  liveOutputTranscriptFragments = 0;
  if (transcript) {
    addRetainedContext({ type: "assistant", text: transcript });
    clientLog("assistant_transcript", { transcript, source: "live", start_ms, end_ms, fragments });
    liveTypedTurnPending = false;
  }
  hidePersonaBadge();
  refreshLiveActivity();
  if (transcript) noteTipAnswer();
}

// Live status and holding line (2026-12-23). GPT Live emits none of the Realtime events the
// status used to follow (input_audio_buffer.*, response.created, response.done), so the
// status stayed "Connected" for a whole conversation. It is derived here from what Live does
// send: input transcript deltas (the caller speaks), output transcript deltas (the agent
// speaks), and the nested rounds of the delegated Responses backend (the agent works).
//
// The backend is "busy" while a round runs, while a browser tool call is in flight, or once
// the browser has sent response.create and the next round has not started yet. A browser tool
// that asks for no new round (play_trailer on success) therefore leaves it idle.
//
// The holding line: in the replay of seven demo videos (2026-12-23, 41 spoken turns), Live
// spoke its opening filler at once, then stayed silent while gpt-6-sol chained its rounds:
// 9.2 s median, 32 s at worst, 19 turns over 8 s, against a v1 that said "I'm looking this
// up". When the backend is busy and nothing has been said for LIVE_HOLDING_LINE_FIRST_MS, the
// browser appends a commentary telling Live to say it is still looking. Commentary is the
// documented way to give Live something to say aloud; the content states a verified fact
// (the search is still running), never a result. It is not a response.create, which is what
// the disabled Realtime holding line would have sent and what would start another backend task.
const LIVE_HOLDING_LINE_FIRST_MS = 7000;
const LIVE_HOLDING_LINE_REPEAT_MS = 15000;
const LIVE_HOLDING_LINE_MAX = 2;
const LIVE_ROUND_START_TIMEOUT_MS = 45000;
let liveRoundActive = false;
let liveRoundRequestedAt = 0;
let liveHoldingLineTimer = null;
let liveHoldingLineCount = 0;
let liveBusySince = 0;
let liveLastSpeechAt = 0;

function liveBackendBusy() {
  if (liveRoundRequestedAt && Date.now() - liveRoundRequestedAt > LIVE_ROUND_START_TIMEOUT_MS) {
    liveRoundRequestedAt = 0;
  }
  return liveRoundActive || toolCallsInFlight > 0 || liveRoundRequestedAt > 0;
}

function liveAgentSpeaking() {
  return Boolean(liveOutputTranscript);
}

function refreshLiveActivity() {
  if (!liveSessionReady) return;
  const busy = liveBackendBusy();
  if (busy && !liveBusySince) {
    liveBusySince = Date.now();
  } else if (!busy) {
    liveBusySince = 0;
    liveHoldingLineCount = 0;
  }
  if (liveAgentSpeaking()) {
    setStatus("Responding", "live");
  } else if (busy) {
    setStatus("Thinking", "live");
  } else if (liveInputTranscript) {
    setStatus("Listening", "live");
  } else {
    setStatus("Connected", "live");
  }
  armLiveHoldingLine();
}

function clearLiveHoldingLine() {
  clearTimeout(liveHoldingLineTimer);
  liveHoldingLineTimer = null;
}

function armLiveHoldingLine() {
  clearLiveHoldingLine();
  if (!liveBackendBusy() || liveHoldingLineCount >= LIVE_HOLDING_LINE_MAX) return;
  const wait = liveHoldingLineCount ? LIVE_HOLDING_LINE_REPEAT_MS : LIVE_HOLDING_LINE_FIRST_MS;
  const quietSince = Math.max(liveLastSpeechAt, liveBusySince || Date.now());
  const delay = Math.max(250, quietSince + wait - Date.now());
  liveHoldingLineTimer = window.setTimeout(speakLiveHoldingLine, delay);
}

function speakLiveHoldingLine() {
  liveHoldingLineTimer = null;
  const skip = !liveBackendBusy() ? "backend idle"
    : liveAgentSpeaking() ? "agent speaking"
    : liveInputTranscript ? "caller speaking"
    // A typed turn with the speaker on is heard like a spoken one: in the typed replay of
    // 2026-12-23 a "typed turn" skip left "Tell me about Bernadette Nakamura" silent for 64 s
    // (three searches), since liveTypedTurnPending stays set until the agent first speaks.
    : !speakerOutputEnabled ? "speaker off"
    : videoModalOpen ? "video open"
    : "";
  if (skip) {
    if (skip === "agent speaking" || skip === "caller speaking") armLiveHoldingLine();
    return;
  }
  const french = activeUiLanguage === "fr";
  const silentMs = Date.now() - Math.max(liveLastSpeechAt, liveBusySince);
  const sent = sendEvent({
    type: "session.commentary.append",
    delegation_id: null,
    event_id: `holding_line_${Date.now()}`,
    content: "Status only, not a result: the database search is still running. "
      + `Tell the caller in ${french ? "French" : "English"}, in one short sentence of at most eight words, `
      + (liveHoldingLineCount ? "that you are still on it. " : "that you are still looking. ")
      + "Do not answer, guess, name or describe any data, do not apologize, ask nothing, "
      + "and do not start any new task.",
  });
  liveHoldingLineCount += 1;
  clientLog(sent ? "holding_line" : "holding_line_skipped", {
    source: "live",
    count: liveHoldingLineCount,
    silent_ms: silentMs,
    busy_ms: Date.now() - liveBusySince,
    tool_calls_in_flight: toolCallsInFlight,
    ...(sent ? {} : { reason_skipped: "data channel closed" }),
  });
  liveLastSpeechAt = Date.now();
  armLiveHoldingLine();
}

function resetLiveActivity() {
  clearLiveHoldingLine();
  liveRoundActive = false;
  liveRoundRequestedAt = 0;
  liveHoldingLineCount = 0;
  liveBusySince = 0;
  liveLastSpeechAt = 0;
}

function liveTranscriptHasNewTurn(previousEndMs, startMs) {
  return Number.isFinite(previousEndMs) && Number.isFinite(startMs)
    && startMs - previousEndMs > LIVE_TRANSCRIPT_MEDIA_GAP_MS;
}

async function handleServerEvent(event) {
  const nestedType = event.type === "response.event" ? event.event?.type : null;
  if (["session.started", "session.closed", "session.delegation.created", "error"].includes(event.type)
    || (event.type === "response.event" && (
      ["response.completed", "response.failed"].includes(nestedType)
      || (nestedType === "response.output_item.done" && event.event?.item?.type === "function_call")
    ))) {
    log("live event", summarizeLiveEvent(event));
  }
  // Persist specific Live milestones below. Posting every transcript/Responses delta to
  // /client-log flooded NGINX even though the server discarded realtime_event on write.
  if (event.type === "error") {
    clientLog("live_error", {
      code: event.error?.code || null,
      message: event.error?.message || null,
      client_event_id: event.client_event_id || event.error?.event_id || null,
    }, "error");
  }

  if (event.type === "session.started") {
    liveSessionReady = true;
    clientLog("live_session_started", {
      model: event.session?.model || null,
      speech_eagerness: event.session?.speech_eagerness || null,
      delegation_type: event.session?.delegation?.type || null,
    });
    // The persona was changed while this session was opening with the old one. The questions typed
    // meanwhile stay queued for the next session.
    if (personaSwitchPending && !personaSwitchPending.reopened && realtimeSessionSoul !== personaSwitchPending.persona.slug) {
      advancePersonaSwitch();
      return;
    }
    personaSwitchPending = null;
    setStatus("Connected", "live");
    seedRetainedContext("new Live session");
    const queued = pendingRealtimeTextTurns.splice(0);
    for (const [index, text] of queued.entries()) {
      addRetainedContext({ type: "user", text });
      sendTypedRealtimeTurn(text, { createResponse: index === queued.length - 1 });
    }
    if (personaHandover) {
      pendingReconnectResume = null;
      if (queued.length) personaHandover = null;
      else deliverPersonaHandover();
    }
    if (pendingReconnectResume) resumeDroppedAnswer();
    return;
  }
  if (event.type === "session.closed") {
    clientLog("live_session_closed", { reason: event.reason || null, usage: event.usage || null });
    cleanupConnection();
    handledCallIds.clear();
    pendingReconnectResume = null;
    setSessionRunning(false);
    setStatus("Idle");
    return;
  }
  if (event.type === "session.input_transcript.delta") {
    // A caller interruption ends the assistant utterance even if its final delta
    // was delivered less than one quiet interval ago.
    if (liveOutputTranscript) flushLiveOutputTranscript();
    if (liveTranscriptHasNewTurn(liveInputTranscriptEndMs, event.start_ms)) flushLiveInputTranscript();
    if (!liveInputTranscript) {
      userTurnSerial += 1;
      liveInputTranscriptStartMs = Number.isFinite(event.start_ms) ? event.start_ms : null;
    }
    liveInputTranscript += event.delta || "";
    liveInputTranscriptFragments += 1;
    if (Number.isFinite(event.end_ms)) liveInputTranscriptEndMs = event.end_ms;
    lastUserTranscript = liveInputTranscript;
    if (detectUiLanguageFromText(liveInputTranscript) === "fr") activeUiLanguage = "fr";
    showUserSubtitleText(liveInputTranscript);
    clearTimeout(liveInputTranscriptTimer);
    liveInputTranscriptTimer = window.setTimeout(flushLiveInputTranscript, LIVE_TRANSCRIPT_QUIET_MS);
    refreshLiveActivity();
    return;
  }
  if (event.type === "session.output_transcript.delta") {
    if (liveTranscriptHasNewTurn(liveOutputTranscriptEndMs, event.start_ms)) flushLiveOutputTranscript();
    if (!liveOutputTranscript) liveOutputTranscriptStartMs = Number.isFinite(event.start_ms) ? event.start_ms : null;
    const delta = event.delta || "";
    liveOutputTranscript += delta;
    liveOutputTranscriptFragments += 1;
    if (Number.isFinite(event.end_ms)) liveOutputTranscriptEndMs = event.end_ms;
    if (liveTypedTurnPending || !speakerOutputEnabled || spokenSubtitlesEnabled()) {
      showLiveSubtitleText(liveOutputTranscript);
    }
    syncSpokenCardHighlightFromTranscriptDelta(delta);
    showPersonaBadge();
    clearTimeout(liveOutputTranscriptTimer);
    liveOutputTranscriptTimer = window.setTimeout(flushLiveOutputTranscript, LIVE_TRANSCRIPT_QUIET_MS);
    liveLastSpeechAt = Date.now();
    refreshLiveActivity();
    return;
  }
  if (event.type === "session.delegation.created") {
    clientLog("live_delegation_created", {
      delegation_id: event.delegation?.id || null,
      target: event.delegation?.target || null,
      offset_ms: event.offset_ms ?? null,
    });
    if (event.delegation?.target !== "client") liveRoundRequestedAt = Date.now();
    refreshLiveActivity();
    return;
  }
  if (event.type === "response.event") {
    const nested = event.event || {};
    const delegationId = event.delegation_id || "uncorrelated";
    const backend = liveBackendResponses.get(delegationId) || { text: "", hadTool: false };
    liveBackendResponses.set(delegationId, backend);
    if (nested.type === "response.created") {
      liveRoundActive = true;
      liveRoundRequestedAt = 0;
      refreshLiveActivity();
    }
    if (nested.type === "response.output_text.delta") {
      backend.text += nested.delta || "";
    } else if (nested.type === "response.output_text.done" && !backend.text) {
      backend.text = nested.text || "";
    } else if (nested.type === "response.output_item.done" && nested.item?.type === "message" && !backend.text) {
      backend.text = (nested.item.content || [])
        .filter((part) => part.type === "output_text")
        .map((part) => part.text || "")
        .join("\n");
    }
    if (nested.type === "response.output_item.done" && nested.item?.type === "function_call") {
      backend.hadTool = true;
      await handleFunctionCall(nested.item);
      refreshLiveActivity();
    } else if (nested.type === "response.completed" || nested.type === "response.failed") {
      liveRoundActive = false;
      if (nested.type === "response.failed") {
        setStatus("Task failed", "error");
        clientLog("live_backend_failed", {
          delegation_id: delegationId,
          response_id: nested.response?.id || null,
          status_details: nested.response?.status_details || null,
        }, "error");
        liveBackendResponses.delete(delegationId);
        awaitingToolResponse = false;
        clearToolResponseWatchdog();
      } else {
        const answer = backend.text.trim();
        clientLog("live_backend_completed", {
          delegation_id: delegationId,
          response_id: nested.response?.id || null,
          had_tool: backend.hadTool,
          answer_length: answer.length,
          usage: nested.response?.usage || null,
        });
        if (answer && (liveTypedTurnPending || !speakerOutputEnabled)) {
          showSubtitleText(answer);
        }
        if (answer && liveTypedTurnPending && !backend.hadTool) {
          sendEvent({ type: "session.commentary.append", delegation_id: null,
            event_id: `typed_answer_${Date.now()}`,
            content: `Answer the caller's ${activeUiLanguage === "fr" ? "French" : "English"} question in that language, using this verified answer: ${answer.slice(0, 1350)}` });
        }
        backend.text = "";
        if (!backend.hadTool || answer) liveBackendResponses.delete(delegationId);
        awaitingToolResponse = false;
        clearToolResponseWatchdog();
        refreshLiveActivity();
      }
      if (!liveBackendBusy()) clearLiveHoldingLine();
    }
    return;
  }

  if (event.type === "response.output_item.added" && event.item?.id && event.response_id) {
    agentAboutItemResponseIds.set(event.item.id, event.response_id);
    if (agentAboutItemResponseIds.size > 128) agentAboutItemResponseIds.delete(agentAboutItemResponseIds.keys().next().value);
  }

  if (event.type === "input_audio_buffer.speech_started") {
    // VOICE-AGENT-192: logged before the muted early return, so a detection that is ignored
    // still leaves its trace. audio_start_ms already includes the prefix padding.
    clientLog("speech_started", {
      item_id: event.item_id,
      audio_start_ms: event.audio_start_ms,
      mic_enabled: localAudioTrack?.enabled ?? null,
    });
    if (activeResponseId || activeAudioResponseId) {
      resetSpokenAudioHighlightState();
      resetRealtimeSpokenSubtitles({ clearVisible: spokenSubtitlesEnabled() });
    }
    if (!canEnableMicrophone()) {
      clientLog("speech_started_while_muted", {
        activeResponseId,
        activeAudioResponseId,
        toolCallsInFlight,
        awaitingToolResponse,
      });
      return;
    }
    setStatus("Listening", "live");
  }

  if (event.type === "input_audio_buffer.speech_stopped") {
    clientLog("speech_stopped", {
      item_id: event.item_id,
      audio_end_ms: event.audio_end_ms,
    });
  }

  if (event.type === "input_audio_buffer.committed") {
    userTurnSerial += 1;
    clearAgentAboutRequest();
    setStatus("Thinking", "live");
    scheduleResponseFallback();
  }

  if (event.type === "conversation.item.input_audio_transcription.delta") {
    const current = inputTranscripts.get(event.item_id) || "";
    inputTranscripts.set(event.item_id, `${current}${event.delta || ""}`);
  }

  if (event.type === "conversation.item.input_audio_transcription.completed") {
    const transcript = event.transcript || inputTranscripts.get(event.item_id) || "";
    // VOICE-AGENT-167: drop the transcriber's own bias prompt before it becomes a user turn.
    // Discarded here rather than downstream: this is where lastUserTranscript, the retained
    // context and the verbose refetch all start, and a phantom that reaches any of them has
    // already derailed the conversation.
    const asrPromptEcho = transcript.trim() ? isAsrPromptEcho(transcript) : false;
    const asrConfidence = asrLogprobSummary(event.logprobs);
    if (asrPromptEcho) {
      clientLog("user_transcript_discarded", {
        item_id: event.item_id,
        reason: "asr_prompt_echo",
        transcript: transcript.trim().slice(0, 200),
        ...asrConfidence,
      });
    }
    if (transcript.trim() && !asrPromptEcho) {
      lastUserTranscript = transcript.trim();
      activeUiLanguage = detectUiLanguageFromText(lastUserTranscript);
      addRetainedContext({ type: "user", text: lastUserTranscript });
      clientLog("user_transcript", { item_id: event.item_id, transcript: lastUserTranscript, ...asrConfidence });
      showUserSubtitleText(lastUserTranscript);
      // VOICE-AGENT-183: a photo attached and not yet asked about arms this turn, and the
      // sentence just spoken IS the question about it. Checked before the verbose re-fetch,
      // because the two are alternatives: one takes over the turn, the other enriches it.
      if (!agentAboutIntent(lastUserTranscript) && !startArmedLookTurnFromTranscript(lastUserTranscript)) {
        // Option 2: on a background question about the active entity, force a verbose
        // re-fetch + inject grounded context (fire-and-forget; guarded internally).
        maybeForceVerboseActiveEntityRefetch(lastUserTranscript);
      }
    }
    inputTranscripts.delete(event.item_id);
  }

  if (event.type === "response.output_audio_transcript.done") {
    const transcript = event.transcript || "";
    if (transcript.trim()) {
      addRetainedContext({ type: "assistant", text: transcript.trim() });
      clientLog("assistant_transcript", { item_id: event.item_id, transcript: transcript.trim() });
      const responseId = event.response_id || agentAboutItemResponseIds.get(event.item_id);
      const metaTalk = agentAboutResponseIds.has(responseId) ? [] : metaTalkHits(transcript);
      if (metaTalk.length) {
        clientLog("meta_talk_detected", { source: "voice", item_id: event.item_id, terms: metaTalk });
      }
      assistantSpokenHighlightBuffer = transcript.trim();
      enqueueSpokenAudioHighlightCues(assistantSpokenHighlightBuffer);
      completeRealtimeSpokenSubtitle(transcript);
    }
  }

  if (
    event.type === "response.output_audio_transcript.delta" ||
    event.type === "response.audio_transcript.delta"
  ) {
    const delta = event.delta || "";
    syncSpokenCardHighlightFromTranscriptDelta(delta);
    appendRealtimeSpokenSubtitleDelta(delta);
  }

  if (event.type === "response.created") {
    activeResponseId = event.response?.id || null;
    if (event.response?.metadata?.purpose === "agent_about") {
      agentAboutResponseIds.add(activeResponseId);
      if (agentAboutResponseIds.size > 64) agentAboutResponseIds.delete(agentAboutResponseIds.values().next().value);
      lastToolResponseEvent = null;
    }
    resetSpokenAudioHighlightState();
    resetRealtimeSpokenSubtitles({ clearVisible: spokenSubtitlesEnabled() });
    awaitingToolResponse = false;
    clearResponseFallback();
    clearToolResponseWatchdog(); // VOICE-AGENT-094: a response started; the turn isn't wedged.
    syncMicrophone("response created");
    setStatus("Responding", "live");
  }

  if (event.type === "output_audio_buffer.started") {
    activeAudioResponseId = event.response_id || activeResponseId;
    startSpokenAudioHighlightPlayback();
    startRealtimeSpokenSubtitlePlayback();
    // VOICE-AGENT-121: the character shows itself exactly while it speaks.
    showPersonaBadge();
    syncMicrophone("audio playback started");
  }

  if (event.type === "output_audio_buffer.stopped") {
    if (!event.response_id || event.response_id === activeAudioResponseId) {
      activeAudioResponseId = null;
    }
    resetSpokenAudioHighlightState();
    stopRealtimeSpokenSubtitlePlayback();
    // Held for a beat after the last word, so a two-part answer does not blink the portrait.
    hidePersonaBadge();
    syncMicrophone("audio playback stopped");
  }

  if (event.type === "response.done") {
    const responseId = event.response?.id || event.response_id || null;
    if (!responseId || responseId === activeResponseId) {
      activeResponseId = null;
    }
    clearResponseFallback();
    setStatus("Connected", "live");

    const output = event.response?.output || [];
    const functionCallCount = output.filter((item) => item?.type === "function_call").length;
    // VOICE-AGENT-209: several calls in one turn get one answer, not one per call.
    toolOutputBatchActive = functionCallCount > 1;
    toolOutputBatchRequests = 0;
    try {
      for (const item of output) {
        await handleFunctionCall(item);
      }
    } finally {
      if (toolOutputBatchActive) {
        clientLog("tool_output_batch", {
          function_calls: functionCallCount,
          response_requests: toolOutputBatchRequests,
          responses_sent: pendingToolResponseRequest ? 1 : 0,
        });
      }
      toolOutputBatchActive = false;
      toolOutputBatchRequests = 0;
    }
    // VOICE-AGENT-094: if a tool output was waiting for a free response slot while this
    // response (e.g. a "still loading" filler) was active, fire the deferred response.create
    // now so the model actually answers from the tool result instead of stalling. Guarded by
    // !activeResponseId in case a function_call in this response's own output re-armed one.
    if (pendingToolResponseRequest && !activeResponseId) {
      flushPendingToolResponse();
    }
    syncMicrophone("response done");
  }

  if (event.type === "error") {
    if (event.error?.code === "conversation_already_has_active_response") {
      if (lastToolResponseEvent) {
        pendingToolResponseEvent = lastToolResponseEvent;
        pendingToolResponseRequest = true;
        scheduleToolResponseWatchdog();
      }
      log("response timing", "Realtime still has an active response; waiting for it to finish.");
      return;
    }
    setStatus("Error", "error");
  }
}

async function attachSilentLiveAudio(sender) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) throw new Error("This browser cannot create a Live audio track.");
  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const destination = context.createMediaStreamDestination();
  gain.gain.value = 0;
  oscillator.connect(gain).connect(destination);
  oscillator.start();
  const track = destination.stream.getAudioTracks()[0];
  await context.resume();
  await sender.replaceTrack(track);
  liveSilenceContext = context;
  liveSilenceSource = oscillator;
  liveSilenceTrack = track;
}

async function start({ reconnecting = false, textOnly = false } = {}) {
  // VOICE-AGENT-277: the demo asks for the visitor's OpenAI key before the first session.
  if (!reconnecting && !requireOpenAIKey(() => {
    start({ reconnecting: false, textOnly }).catch((error) => {
      setStatus("Start failed", "error");
      clientLog("live_start_error", { message: error.message }, "error");
      cleanupConnection();
      setSessionRunning(false);
    });
  })) {
    return;
  }
  dismissLaunchShowcase();
  if (!reconnecting && !textOnly) userMicrophoneOpen = true;
  if (dictationActive || dictationTranscribing) {
    cancelIdleDictation("start voice session");
  }
  manuallyStopped = false;
  setConversationActive(true);
  if (!reconnecting) {
    reconnectAttempts = 0;
    reconnectInProgress = false;
    clearReconnectTimer();
  }
  setSessionRunning(true);
  handledCallIds.clear();
  setStatus(reconnecting ? "Reconnecting" : textOnly ? "Connecting" : "Requesting microphone");
  clientLog("realtime_support", {
    ...realtimeSupportSnapshot(reconnecting ? "reconnect start" : "start"),
    structuredCardFocusRequested: structuredCardFocusRequested(),
    spokenSubtitlesRequested: spokenSubtitlesRequested(),
    userTranscriptSubtitlesRequested: userTranscriptSubtitlesRequested(),
  });
  requestWakeLock(reconnecting ? "reconnect start" : "start");

  const PeerConnection = getPeerConnectionConstructor();
  if (!PeerConnection) {
    const message = explainWebRtcUnavailable();
    clientLog("webrtc_unavailable", realtimeSupportSnapshot("start"), "error");
    setSessionRunning(false);
    throw new Error(message);
  }
  if (!textOnly && !navigator.mediaDevices?.getUserMedia) {
    setSessionRunning(false);
    throw new Error("Microphone is not supported in this browser. Use typed questions here, or use voice on iPhone Safari.");
  }

  const generation = ++connectionGeneration;
  const nextPc = new PeerConnection();
  pc = nextPc;
  liveSessionReady = false;
  resetLiveActivity();
  // Negotiate audio without requiring microphone permission for a typed first turn.
  liveAudioSender = nextPc.addTransceiver("audio", { direction: "sendrecv" }).sender;
  await attachSilentLiveAudio(liveAudioSender);
  nextPc.addEventListener("connectionstatechange", () => {
    if (generation !== connectionGeneration) {
      return;
    }
    const connectionState = nextPc.connectionState;
    const iceConnectionState = nextPc.iceConnectionState;
    clientLog("peer_connection_state", {
      connectionState,
      iceConnectionState,
      signalingState: nextPc.signalingState,
    });
    if (connectionState === "failed") {
      clearDisconnectWatchdog();
      logPeerStats("connection failed", nextPc);
      scheduleReconnect("peer connection failed", 500);
    } else if (connectionState === "disconnected") {
      logPeerStats("connection disconnected", nextPc);
      // "disconnected" is officially transient per the WebRTC spec.
      // Give the peer a chance to recover on its own before tearing
      // down the session, instead of forcing a costly rebuild that
      // discards mid-answer state.
      if (!disconnectWatchdogTimer) {
        disconnectWatchdogTimer = window.setTimeout(() => {
          disconnectWatchdogTimer = null;
          if (generation !== connectionGeneration || manuallyStopped) {
            return;
          }
          const stillBad =
            nextPc.connectionState === "disconnected" ||
            nextPc.connectionState === "failed";
          clientLog("disconnect_watchdog_check", {
            connectionState: nextPc.connectionState,
            iceConnectionState: nextPc.iceConnectionState,
            dataChannelState: dc?.readyState || null,
            stillBad,
          });
          if (stillBad) {
            scheduleReconnect("peer connection disconnected (watchdog)", 500);
          }
        }, disconnectGracePeriodMs);
      }
    } else if (connectionState === "connected") {
      clearDisconnectWatchdog();
      clearReconnectTimer();
      reconnectInProgress = false;
      reconnectAttempts = 0;
      logPeerStats("connection connected", nextPc);
    }
  });
  nextPc.addEventListener("iceconnectionstatechange", () => {
    if (generation !== connectionGeneration) {
      return;
    }
    clientLog("ice_connection_state", {
      iceConnectionState: nextPc.iceConnectionState,
      connectionState: nextPc.connectionState,
      signalingState: nextPc.signalingState,
    });
  });
  nextPc.addEventListener("icegatheringstatechange", () => {
    if (generation !== connectionGeneration) {
      return;
    }
    clientLog("ice_gathering_state", {
      iceGatheringState: nextPc.iceGatheringState,
      connectionState: nextPc.connectionState,
    });
  });
  nextPc.addEventListener("signalingstatechange", () => {
    if (generation !== connectionGeneration) {
      return;
    }
    clientLog("signaling_state", {
      signalingState: nextPc.signalingState,
      connectionState: nextPc.connectionState,
      iceConnectionState: nextPc.iceConnectionState,
    });
  });
  nextPc.ontrack = (event) => {
    if (generation !== connectionGeneration) {
      return;
    }
    remoteAudio.srcObject = event.streams[0];
    remoteAudio.muted = !speakerOutputEnabled;
    clientLog("remote_audio_track", { streams: event.streams.length });
    event.streams[0]?.getAudioTracks().forEach((track) => attachTrackDiagnostics(track, "remote audio"));
  };

  const nextDc = nextPc.createDataChannel("oai-events");
  dc = nextDc;
  nextDc.addEventListener("open", () => {
    if (generation !== connectionGeneration) {
      return;
    }
    log("data channel open");
    clientLog("data_channel_open");
  });
  nextDc.addEventListener("close", () => {
    if (generation !== connectionGeneration) {
      return;
    }
    clientLog("data_channel_close", { readyState: nextDc.readyState || null });
    if (!manuallyStopped) {
      scheduleReconnect("data channel closed", 500);
    }
  });
  nextDc.addEventListener("error", (event) => {
    if (generation !== connectionGeneration) {
      return;
    }
    clientLog("data_channel_error", { message: event.message || "data channel error" }, "error");
  });
  nextDc.addEventListener("message", (event) => {
    if (generation !== connectionGeneration) {
      return;
    }
    handleServerEvent(JSON.parse(event.data)).catch((error) => {
      log("event handler error", error.message);
    });
  });

  if (!textOnly && userMicrophoneOpen) {
  const nextLocalStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  if (generation !== connectionGeneration) {
    nextLocalStream.getTracks().forEach((track) => track.stop());
    return;
  }
  localStream = nextLocalStream;
  localAudioTrack = nextLocalStream.getAudioTracks()[0];
  clientLog("microphone_track_acquired", {
    label: localAudioTrack.label,
    enabled: localAudioTrack.enabled,
    muted: localAudioTrack.muted,
    readyState: localAudioTrack.readyState,
  });
  attachTrackDiagnostics(localAudioTrack, "microphone");
  syncMicrophone("microphone track acquired");
  await liveAudioSender.replaceTrack(localAudioTrack);
  }

  const offer = await nextPc.createOffer();
  await nextPc.setLocalDescription(offer);
  if (nextPc.iceGatheringState !== "complete") {
    await new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        nextPc.removeEventListener("icegatheringstatechange", onGathered);
        reject(new Error("Timed out gathering WebRTC candidates"));
      }, 10000);
      function onGathered() {
        if (nextPc.iceGatheringState !== "complete") return;
        clearTimeout(timeout);
        nextPc.removeEventListener("icegatheringstatechange", onGathered);
        resolve();
      }
      nextPc.addEventListener("icegatheringstatechange", onGathered);
      onGathered();
    });
  }

  setStatus("Creating Live call");
  structuredCardFocusActive = false;
  spokenSubtitlesActive = false;
  userTranscriptSubtitlesActive = false;
  const sdpResponse = await fetch(realtimeSessionUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/sdp",
    },
    body: nextPc.localDescription?.sdp || offer.sdp,
  });

  const answerSdp = await sdpResponse.text();
  if (!sdpResponse.ok) {
    // An account without GPT Live access gets a sentence on screen, not only "Start failed"
    // (live_unavailable, logged server-side as live_session_refused).
    let detail = null;
    try {
      detail = JSON.parse(answerSdp)?.detail;
    } catch (_error) {
      detail = null;
    }
    if (detail?.error_code === "live_unavailable") {
      showSubtitleText(detail.error);
      setStatus("Voice unavailable", "error");
    }
    throw new Error(answerSdp);
  }
  structuredCardFocusActive = sdpResponse.headers.get("X-Structured-Card-Focus") === "1";
  spokenSubtitlesActive = sdpResponse.headers.get("X-Spoken-Subtitles") === "1";
  userTranscriptSubtitlesActive = sdpResponse.headers.get("X-User-Transcript-Subtitles") === "1";
  clientLog("structured_card_focus_session", {
    requested: structuredCardFocusRequested(),
    active: structuredCardFocusActive,
  });
  clientLog("spoken_subtitles_session", {
    requested: spokenSubtitlesRequested(),
    active: spokenSubtitlesActive,
  });
  clientLog("user_transcript_subtitles_session", {
    requested: userTranscriptSubtitlesRequested(),
    active: userTranscriptSubtitlesActive,
  });

  const callId = sdpResponse.headers.get("X-OpenAI-Call-ID");
  if (callId) {
    log("call id", callId);
  }

  if (generation !== connectionGeneration) {
    setSessionRunning(false);
    return;
  }
  realtimeSessionSoul = sdpResponse.headers.get("X-Agent-Soul") || "default";
  await nextPc.setRemoteDescription({ type: "answer", sdp: answerSdp });
  setSessionRunning(true);
}

function stop() {
  manuallyStopped = true;
  clearPersonaSwitch();
  pendingRealtimeTextTurns = [];
  cancelIdleDictation("stop");
  // VOICE-AGENT-180: there is no session left to hold open or to heal. Dropped rather than
  // released, so a stop during a capture does not schedule a reconnect the user just cancelled.
  clearLookCaptureHold();
  clearReconnectTimer();
  releaseWakeLock("stop");
  if (liveSessionReady && dc?.readyState === "open") {
    const closingChannel = dc;
    sendEvent({ type: "session.close" });
    window.setTimeout(() => {
      if (dc === closingChannel) {
        cleanupConnection();
        setSessionRunning(false);
        setStatus("Idle");
      }
    }, 15000);
    setStatus("Finishing conversation");
    return;
  } else {
    cleanupConnection();
  }
  handledCallIds.clear();
  pendingReconnectResume = null;
  setSessionRunning(false);
  setStatus("Idle");
  log("stopped");
}

// ---------------------------------------------------------------------------
// Launch showcase (sample questions + simulated result previews)
// ---------------------------------------------------------------------------

function launchShowcaseUiLanguage() {
  // No question yet to detect a language from: the browser's.
  return browserLanguage();
}

function shuffleArray(items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Walk the /samples category tree into a flat list of {question, category, sim},
// tagging each sample with its top-level category for diversity selection.
function flattenSampleTree(categories, topLabel = "") {
  const flat = [];
  for (const category of Array.isArray(categories) ? categories : []) {
    const label = topLabel || category.DESCRIPTION || "";
    for (const sample of Array.isArray(category.samples) ? category.samples : []) {
      flat.push({
        question: String(sample.QUESTION || "").trim(),
        category: label,
        sim: sample.simulated_result || null,
      });
    }
    if (Array.isArray(category.categories) && category.categories.length) {
      flat.push(...flattenSampleTree(category.categories, label));
    }
  }
  return flat;
}

// Keep samples that have a renderable preview, then round-robin across categories
// so the showcase mixes topics instead of clustering one category.
function selectShowcaseSamples(flat, max = 300) {
  const renderable = flat.filter(
    (sample) =>
      sample.question &&
      sample.sim &&
      Array.isArray(sample.sim.result) &&
      sample.sim.result.length > 0 &&
      (sample.sim.result_kind === "entity_rows" || sample.sim.result_kind === "scalar")
  );
  const byCategory = new Map();
  for (const sample of shuffleArray(renderable)) {
    if (!byCategory.has(sample.category)) {
      byCategory.set(sample.category, []);
    }
    byCategory.get(sample.category).push(sample);
  }
  const queues = shuffleArray([...byCategory.values()]);
  const picked = [];
  let progressed = true;
  while (picked.length < max && progressed) {
    progressed = false;
    for (const queue of queues) {
      if (queue.length) {
        picked.push(queue.shift());
        progressed = true;
        if (picked.length >= max) {
          break;
        }
      }
    }
  }
  return picked;
}

function runShowcaseQuestion(question) {
  const text = String(question || "").trim();
  if (!text) {
    return;
  }
  // VOICE-AGENT-277: ask for the key BEFORE the showcase is dismissed, so a visitor who cancels
  // finds the home screen as it was.
  if (!requireOpenAIKey(() => runShowcaseQuestion(text))) {
    return;
  }
  dismissLaunchShowcase();
  questionInput.value = text;
  syncQuestionInputUi();
  submitQuestion();
}

// One marquee group: a question chip followed inline by its result cards (or a
// single scalar value). Groups are laid out horizontally in a lane and flow
// right-to-left. Returns null when no card/value could be rendered.
function buildShowcaseGroup(sample) {
  const group = document.createElement("div");
  group.className = "showcaseGroup";

  const question = document.createElement("button");
  question.type = "button";
  question.className = "showcaseQuestion";
  // Normalize CR/CRLF to LF so multi-line questions break cleanly under
  // white-space: pre-line; the chip wraps long/multi-line questions and stays
  // single-line for short ones.
  const questionLabel = sample.question.replace(/\r\n?/g, "\n");
  question.textContent = questionLabel;
  question.title = questionLabel;
  question.addEventListener("click", () => runShowcaseQuestion(sample.question));
  group.append(question);

  let rendered = 0;
  if (sample.sim.result_kind === "scalar") {
    const data = sample.sim.result[0]?.data || {};
    const value = Object.values(data)[0];
    const answer = document.createElement("div");
    answer.className = "showcaseScalar";
    answer.textContent = String(value ?? "");
    group.append(answer);
    rendered = 1;
  } else {
    // All samples (including image-query galleries) cap at 8 preview cards. Image-query
    // samples still differ in that each row is one of the entity's *_IMAGE posters/
    // portraits, so the group shows up to 8 posters instead of a single entity card.
    for (const row of sample.sim.result.slice(0, 8)) {
      const record = row?.data || row;
      if (!record || typeof record !== "object") {
        continue;
      }
      const cardSpec = cardSpecFromRecord(record);
      // VOICE-AGENT-068: the showcase is a posters-only teaser wall, so an element with no
      // image would render as an alt-text-only fallback tile and read like a bug. Skip
      // image-less cards here (aggregate cards too). Normal result screens are unaffected —
      // they still render image-less items with their alt text.
      if (!cardSpec || !cardSpec.imageUrl) {
        continue;
      }
      appendCard(group, cardSpec);
      // Showcase cards are posters-only (title text is hidden via CSS); keep the name
      // as a hover tooltip on the card so it stays identifiable and accessible.
      if (cardSpec.title) {
        group.lastElementChild?.setAttribute("title", cardSpec.title);
      }
      rendered += 1;
    }
  }
  return rendered ? group : null;
}

function cancelShowcaseAutoScroll() {
  if (launchShowcaseRaf !== null) {
    cancelAnimationFrame(launchShowcaseRaf);
    launchShowcaseRaf = null;
  }
  // VOICE-AGENT-097: drop any pending resume so a rebuilt wall (resize re-flow, re-entry)
  // never inherits a stale pause.
  if (showcaseInteractionTimer !== null) {
    window.clearTimeout(showcaseInteractionTimer);
    showcaseInteractionTimer = null;
  }
  showcaseUserPaused = false;
}

// Horizontal marquee: every lane's track holds two identical copies of its groups, and the
// lane is scrolled rightward through them, so cards enter from the right, cross the screen,
// and exit on the left, wrapping seamlessly after one copy's width. Paused on hover, during
// a hand gesture (VOICE-AGENT-097), and when the tab is hidden. scrollWidth is read each
// frame because poster images change the width as they load in.
//
// VOICE-AGENT-097: driven by scrollLeft, not transform. The lane is a native scroll
// container, which buys three things a hand-rolled drag would have had to reinvent: touch
// momentum, and — crucially — the browser NOT firing a click after a swipe, so a tap on a
// question/card still behaves exactly as before.
function startShowcaseMarquee(viewport, lanes) {
  cancelShowcaseAutoScroll();
  bindShowcaseLaneGestures(lanes);
  // Respect reduced-motion: no auto-scroll. The lanes stay hand-scrollable (the CSS makes
  // every lane overflow-x: auto), so the gesture bindings above still apply.
  if (prefersReducedMotion()) {
    return;
  }
  let last = performance.now();
  let hoverPaused = false;
  viewport.addEventListener("mouseenter", () => {
    hoverPaused = true;
  });
  viewport.addEventListener("mouseleave", () => {
    hoverPaused = false;
  });
  const step = (now) => {
    const delta = (now - last) / 1000;
    last = now;
    if (!hoverPaused && !showcaseUserPaused && !document.hidden) {
      for (const lane of lanes) {
        // Carry the sub-pixel remainder so the lane keeps its exact speed even if the
        // browser rounds scrollLeft to whole pixels.
        lane.carry += lane.speed * delta;
        const whole = Math.trunc(lane.carry);
        if (!whole) {
          continue;
        }
        lane.carry -= whole;
        // Read-modify-write, so any scrolling the user did since the last frame is kept.
        lane.el.scrollLeft += whole;
        const loopWidth = lane.el.scrollWidth / 2;
        if (loopWidth > 0 && lane.el.scrollLeft >= loopWidth) {
          lane.el.scrollLeft -= loopWidth;
        }
      }
    }
    launchShowcaseRaf = requestAnimationFrame(step);
  };
  launchShowcaseRaf = requestAnimationFrame(step);
}

// VOICE-AGENT-097: hand-gesture handling for the showcase lanes — pause while the user
// swipes, resume SHOWCASE_RESUME_DELAY_MS after the last interaction, and let the "past"
// keep unrolling when they swipe backwards.
function bindShowcaseLaneGestures(lanes) {
  const markInteraction = (lane) => {
    showcaseUserPaused = true;
    lane.userScrolling = true;
    // Re-armed on every interaction, so a second swipe is never cut short by a resume
    // scheduled from the first one.
    window.clearTimeout(showcaseInteractionTimer);
    showcaseInteractionTimer = window.setTimeout(() => {
      showcaseInteractionTimer = null;
      showcaseUserPaused = false;
      for (const other of lanes) {
        other.userScrolling = false;
      }
    }, SHOWCASE_RESUME_DELAY_MS);
  };

  for (const lane of lanes) {
    for (const type of ["pointerdown", "touchstart", "touchmove", "wheel"]) {
      lane.el.addEventListener(type, () => markInteraction(lane), { passive: true });
    }
    // Backward wrap. scrollLeft cannot go below 0 natively, so swiping right would hit a
    // hard wall at the very start and the past would stop unrolling. When the user reaches
    // 0, jump forward exactly one copy: the two copies are identical, so the seam is
    // invisible and they can keep going back.
    //
    // Gated on an active gesture on purpose: the forward wrap above lands at ~0, so an
    // ungated backward wrap would bounce it straight back and the two would ping-pong every
    // frame. The auto-scroll only ever moves forward, so it never needs this branch.
    lane.el.addEventListener("scroll", () => {
      if (!lane.userScrolling) {
        return;
      }
      const loopWidth = lane.el.scrollWidth / 2;
      if (loopWidth > 0 && lane.el.scrollLeft <= 0) {
        lane.el.scrollLeft = loopWidth - 1;
      }
    }, { passive: true });
  }
}

// VOICE-AGENT-074: how many showcase rows (lanes) fit the visible height. The showcase
// viewport is a fixed-height flex column — clamp(320px, 100dvh - 260px, 1100px), 18px gap
// (see .showcaseViewport in styles.css) — and each lane is ~one poster-card tall (a 118px
// poster is ~177px at 2:3, plus the 18px flex gap). Mirror the CSS clamp, then fit as many
// full lanes as the space allows. Recomputed on resize so the wall always fills the height.
function computeShowcaseLaneCount() {
  const viewportHeight = Math.max(320, Math.min(1100, window.innerHeight - 260));
  const laneHeight = 177 + 18; // poster height + flex gap
  return Math.max(2, Math.min(6, Math.floor((viewportHeight + 18) / laneHeight)));
}

// Re-flow the lane count when the window is resized (bound once).
function bindShowcaseResizeReflow() {
  if (showcaseResizeReflowBound) {
    return;
  }
  showcaseResizeReflowBound = true;
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (
        launchShowcase && !launchShowcase.hidden && !launchShowcaseDismissed &&
        launchShowcaseData && resultsPanel.hidden && !sessionRunning && !textChatInFlight
      ) {
        renderLaunchShowcase(launchShowcaseData.categories, launchShowcaseData.uiLanguage, { animate: false });
      }
    }, 250);
  });
}

function renderLaunchShowcase(categories, uiLanguage, { animate = false } = {}) {
  bindShowcaseResizeReflow();
  // Spread the groups over as many horizontal lanes as fit the available height, so the
  // wall fills the screen instead of leaving an empty band below (VOICE-AGENT-074).
  const laneCount = computeShowcaseLaneCount();
  // VOICE-AGENT-098: size the pool to what the lanes actually show rather than a flat 300.
  // selectShowcaseSamples still round-robins across top-level categories, so a smaller pool
  // stays just as varied — it simply stops building DOM nobody can ever scroll to.
  const picked = selectShowcaseSamples(
    flattenSampleTree(categories),
    laneCount * SHOWCASE_SAMPLES_PER_LANE
  );
  if (!picked.length) {
    return;
  }
  activeUiLanguage = normalizeUiLanguage(uiLanguage || activeUiLanguage);

  const heading = document.createElement("p");
  heading.className = "showcaseHeading";
  heading.textContent = activeUiLanguage === "fr" ? "Essayez de demander…" : "Try asking…";

  const viewport = document.createElement("div");
  viewport.className = "showcaseViewport";

  const laneSamples = Array.from({ length: laneCount }, () => []);
  picked.forEach((sample, index) => {
    laneSamples[index % laneCount].push(sample);
  });

  const lanes = [];
  laneSamples.forEach((samples, laneIndex) => {
    if (!samples.length) {
      return;
    }
    // VOICE-AGENT-097: groups go straight into the lane, which is itself the flex scroll
    // container — the same shape as .detailVisualRail, the rail measured to swipe perfectly
    // on iPad. The old intermediate .showcaseLaneTrack only existed to carry the marquee's
    // transform and became dead weight once the auto-scroll moved to the lane's scrollLeft.
    const lane = document.createElement("div");
    lane.className = "showcaseLane";
    let rendered = 0;
    // Two identical passes so the leftward scroll wraps seamlessly.
    for (let pass = 0; pass < 2; pass += 1) {
      for (const sample of samples) {
        const group = buildShowcaseGroup(sample);
        if (group) {
          lane.append(group);
          rendered += 1;
        }
      }
    }
    if (!rendered) {
      return;
    }
    viewport.append(lane);
    // Vary speed per lane for a natural wall; all clearly faster than before.
    // `el` is the scroll container that the auto-scroll and the hand gestures both drive;
    // `carry` holds the sub-pixel remainder.
    lanes.push({ el: lane, carry: 0, speed: 72 + (laneIndex % 3) * 12, userScrolling: false });
  });

  if (!lanes.length) {
    return;
  }

  launchShowcase.replaceChildren(heading, viewport);
  launchShowcase.hidden = false;
  launchShowcase.classList.remove("isEntering");
  if (animate && !prefersReducedMotion()) {
    launchShowcase.classList.add("isEntering");
    window.setTimeout(() => launchShowcase.classList.remove("isEntering"), 700);
  }
  startShowcaseMarquee(viewport, lanes);
  // VOICE-AGENT-098: report the wall we actually built. The lane's scrollWidth IS the
  // subject of this ticket (a 140k-420k px scroller made iOS drop the first swipes), so the
  // next iPad test should be settled by a measurement, not by how it feels. Sampled a few
  // seconds in, because posters keep widening the lane as they decode — measuring at render
  // time would report a fraction of the real width.
  window.setTimeout(() => {
    if (!lanes.length || launchShowcase.hidden) {
      return;
    }
    const widths = lanes.map((lane) => Math.round(lane.el.scrollWidth));
    clientLog("showcase_rendered", {
      lanes: lanes.length,
      samples_per_lane: SHOWCASE_SAMPLES_PER_LANE,
      groups_per_lane: Math.round((lanes[0].el.childElementCount || 0)),
      scroll_width_max: Math.max(...widths),
      scroll_width_min: Math.min(...widths),
    });
  }, 4000);
}

async function loadLaunchShowcaseData() {
  if (launchShowcaseData) {
    return launchShowcaseData;
  }
  if (launchShowcaseLoadPromise) {
    return launchShowcaseLoadPromise;
  }
  launchShowcaseLoading = true;
  launchShowcaseLoadPromise = (async () => {
    const showcaseUrl = new URL(appUrl("tool/samples"));
    showcaseUrl.searchParams.set("ui_language", launchShowcaseUiLanguage());
    showcaseUrl.searchParams.set("set", "showcase");  // advisor home-screen picks (IS_SHOWCASE=1)
    const response = await fetch(showcaseUrl.toString());
    if (!response.ok) {
      return null;
    }
    const data = await response.json();
    launchShowcaseData = {
      categories: Array.isArray(data.categories) ? data.categories : [],
      uiLanguage: data.ui_language,
    };
    return launchShowcaseData;
  })()
    .catch((error) => {
      log("launch showcase load error", error.message);
      return null;
    })
    .finally(() => {
      launchShowcaseLoading = false;
      launchShowcaseLoadPromise = null;
    });
  return launchShowcaseLoadPromise;
}

async function maybeShowLaunchShowcase({ animate = false } = {}) {
  if (launchShowcaseDismissed) {
    return;
  }
  if (!resultsPanel.hidden || sessionRunning || textChatInFlight) {
    return;
  }
  const showcaseData = await loadLaunchShowcaseData();
  if (!showcaseData) {
    return;
  }
  if (launchShowcaseDismissed || !resultsPanel.hidden || sessionRunning || textChatInFlight) {
    return;
  }
  renderLaunchShowcase(showcaseData.categories, showcaseData.uiLanguage, { animate });
}

function dismissLaunchShowcase() {
  cancelShowcaseAutoScroll();
  launchShowcaseDismissed = true;
  if (launchShowcase && !launchShowcase.hidden) {
    launchShowcase.hidden = true;
    launchShowcase.replaceChildren();
  }
}

function launchSplashUiLanguage() {
  return normalizeUiLanguage(activeUiLanguage || launchShowcaseUiLanguage());
}

function pickLaunchSplashHook(uiLanguage) {
  const hooks = launchSplashHooks[normalizeUiLanguage(uiLanguage)] || launchSplashHooks.en;
  return hooks[Math.floor(Math.random() * hooks.length)] || hooks[0];
}

function launchSplashAppName() {
  return String(appTitle?.textContent || document.title || "You talkin' to me?").trim();
}

function renderLaunchSplashContent() {
  const uiLanguage = launchSplashUiLanguage();
  const hookText = pickLaunchSplashHook(uiLanguage);
  const content = document.createElement("div");
  content.className = "launchSplashContent";

  const hook = document.createElement("p");
  hook.className = "launchSplashHook";
  hook.textContent = hookText;

  const name = document.createElement("div");
  name.className = "launchSplashName";
  name.textContent = launchSplashAppName();

  content.append(hook, name);
  launchSplash.replaceChildren(content);
  clientLog("launch_splash_shown", { ui_language: uiLanguage, hook: hookText });
}

function resolveLaunchSplashHold(reason) {
  if (launchSplashHoldTimer !== null) {
    window.clearTimeout(launchSplashHoldTimer);
    launchSplashHoldTimer = null;
  }
  if (launchSplashHoldResolver) {
    const resolve = launchSplashHoldResolver;
    launchSplashHoldResolver = null;
    resolve(reason);
  }
}

function waitForLaunchSplashHold() {
  return new Promise((resolve) => {
    launchSplashHoldResolver = resolve;
    launchSplashHoldTimer = window.setTimeout(() => resolveLaunchSplashHold("timer"), launchSplashHoldMs);
  });
}

function isLaunchSplashActive() {
  return launchSplashActive && !launchSplash.hidden && !launchSplashDone;
}

function skipLaunchSplash(reason = "skip") {
  if (!isLaunchSplashActive()) {
    return;
  }
  launchSplashSkipped = true;
  resolveLaunchSplashHold(reason);
}

function finishAnimation(animation) {
  if (!animation?.finished) {
    return Promise.resolve();
  }
  return animation.finished.catch(() => {});
}

async function animateLaunchSplashTitleToHeader() {
  const splashName = launchSplash.querySelector(".launchSplashName");
  if (!splashName || !appTitle || typeof splashName.getBoundingClientRect !== "function") {
    await delay(launchSplashHandoffMs);
    return;
  }

  const sourceRect = splashName.getBoundingClientRect();
  const targetRect = appTitle.getBoundingClientRect();
  if (!sourceRect.width || !sourceRect.height || !targetRect.width || !targetRect.height) {
    await delay(launchSplashHandoffMs);
    return;
  }

  const previousVisibility = appTitle.style.visibility;
  appTitle.style.visibility = "hidden";
  const targetStyle = window.getComputedStyle(appTitle);
  const flyTitle = document.createElement("div");
  flyTitle.className = "launchSplashTitleFly";
  flyTitle.textContent = launchSplashAppName();
  flyTitle.style.left = `${targetRect.left}px`;
  flyTitle.style.top = `${targetRect.top}px`;
  flyTitle.style.width = `${targetRect.width}px`;
  flyTitle.style.fontFamily = targetStyle.fontFamily;
  flyTitle.style.fontSize = targetStyle.fontSize;
  flyTitle.style.fontWeight = targetStyle.fontWeight;
  flyTitle.style.lineHeight = targetStyle.lineHeight;
  flyTitle.style.letterSpacing = targetStyle.letterSpacing;
  flyTitle.style.color = targetStyle.color;
  document.body.append(flyTitle);

  splashName.style.visibility = "hidden";
  const scale = sourceRect.height / targetRect.height;
  const translateX = sourceRect.left - targetRect.left;
  const translateY = sourceRect.top - targetRect.top;
  const startTransform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;
  try {
    if (typeof flyTitle.animate !== "function") {
      await delay(launchSplashHandoffMs);
      return;
    }
    const titleAnimation = flyTitle.animate(
      [
        { transform: startTransform, opacity: 1 },
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
      ],
      {
        duration: launchSplashHandoffMs,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        fill: "forwards",
      }
    );
    await finishAnimation(titleAnimation);
  } finally {
    flyTitle.remove();
    splashName.style.visibility = "";
    appTitle.style.visibility = previousVisibility;
  }
}

async function animateLaunchSplashHandoff() {
  launchSplash.classList.add("isLeaving");
  await Promise.all([animateLaunchSplashTitleToHeader(), delay(launchSplashHandoffMs)]);
}

function hideLaunchSplash() {
  resolveLaunchSplashHold("hide");
  launchSplash.hidden = true;
  launchSplash.className = "launchSplash";
  launchSplash.replaceChildren();
  document.body.classList.remove("launchSplashOpen");
  launchSplashActive = false;
  launchSplashDone = false;
  launchSplashSkipped = false;
}

// VOICE-AGENT-099: the splash MUST always release the page. `body.launchSplashOpen` puts
// `overflow: hidden` on <body>, and hideLaunchSplash() is the ONLY thing that removes it, so
// anything that skips it locks the page's vertical scrolling for the rest of the session.
// Observed on iPad/iPhone: a film detail could not be scrolled vertically, while its
// horizontal rails and every click still worked — because `.launchSplash.isLeaving` is
// `pointer-events: none`, so the splash looks gone but keeps its lock.
//
// Two guards, because they cover different failures:
//  - `finally` survives a throw;
//  - the timeout race survives a HANG, which `finally` cannot. That is the real risk here:
//    a throw is already absorbed (finishAnimation does `.catch(() => {})` and the fly-title
//    has its own `finally`), so what remains is a Web Animations `finished` promise that
//    never settles.
// `handoff` is reported to the log: if it ever reads "timeout", the hang is real and this
// was indeed the cause — the fix doubles as its own diagnostic.
async function completeLaunchSplash() {
  if (launchSplashDone) {
    return;
  }
  launchSplashDone = true;
  const skipped = launchSplashSkipped;
  void maybeShowLaunchShowcase({ animate: !launchSplashSkipped && !prefersReducedMotion() });
  let handoff = "skipped";
  try {
    if (!launchSplashSkipped && !prefersReducedMotion()) {
      handoff = await Promise.race([
        animateLaunchSplashHandoff().then(() => "animation"),
        delay(launchSplashHandoffTimeoutMs).then(() => "timeout"),
      ]);
    }
  } catch (error) {
    handoff = "error";
    log("launch splash handoff failed", error?.message || String(error));
  } finally {
    hideLaunchSplash();
    clientLog("launch_splash_dismissed", { skipped, handoff });
  }
}

async function runLaunchSplash() {
  if (launchSplashHasRun) {
    void maybeShowLaunchShowcase();
    return;
  }
  launchSplashHasRun = true;
  launchSplashActive = true;
  launchSplashDone = false;
  launchSplashSkipped = false;
  document.body.classList.add("launchSplashOpen");
  renderLaunchSplashContent();
  launchSplash.hidden = false;
  launchSplash.focus({ preventScroll: true });
  void loadLaunchShowcaseData();

  const reason = await waitForLaunchSplashHold();
  if (reason !== "timer") {
    launchSplashSkipped = true;
  }
  await completeLaunchSplash();
}

function clearConversationUi() {
  handledCallIds.clear();
  resetSpokenAudioHighlightState();
  resultsPanel.hidden = true;
  clearQueryDetailsDock();
  clearRenderedPageViewSignature();
  clearResultsContent();
  resultsLoader.hidden = true;
  loadMoreButton.hidden = true;
  resultsEnd.hidden = true;
  currentSearchState = null;
  resetDetailState();
  activeUiLanguage = browserLanguage();
  loadingMore = false;
  autoPagesLoaded = 0;
  pendingReconnectResume = null;
  lastUserTranscript = "";
  lastToolArgs = null;
  lastToolOutput = null;
  lastDetailCall = null;
  inputTranscripts.clear();
  t2sView = null; // VOICE-AGENT-247: the rows a chip re-renders from are gone with the page
  activeValueColumns = [];
}

function startNewConversation() {
  manuallyStopped = true;
  clearPersonaSwitch();
  resetAppMessages();
  resetTips();
  searchOnScreen = null;
  pendingRealtimeTextTurns = [];
  cancelIdleDictation("new conversation");
  cancelAssistantOutput("new conversation");
  // VOICE-AGENT-158: the photo belongs to a conversation, so it does not survive one. The full
  // reset path is the one that drops it; `clearConversationUi()` deliberately does not, because
  // it also runs on a reconnect, where the attachment is exactly what has to be kept.
  lookCaptureGeneration += 1;
  closeLookMenu();
  discardLookPendingCapture();
  if (isLookPreviewOpen()) {
    closeLookPreview({ restoreFocus: false });
  }
  releaseLookAttachment("new conversation");
  clearReconnectTimer();
  releaseWakeLock("new conversation");
  cleanupConnection();
  clearConversationUi();
  clearRetainedContext();
  // VOICE-AGENT-247: the chip choice lasts for the conversation, not past it. Kept by
  // clearConversationUi() on purpose, since that one also runs on a reconnect.
  t2sPreferredRepresentation = "";
  setConversationActive(false);
  clearPageHistory();
  setSessionRunning(false);
  setStatus("Idle");
  log("new conversation");
  clientLog("conversation_reset");
  // Back to the launch state with no user query: bring the showcase back.
  launchShowcaseDismissed = false;
  maybeShowLaunchShowcase();
}

setupPageDiagnostics();
setupRemoteAudioDiagnostics();
clearRetainedContext();
clientLog("realtime_support", realtimeSupportSnapshot("page load"));

applyPageLanguage();
setupOpenAIKeyDialog();  // VOICE-AGENT-277, BYOK mode only
migrateStoredOpenAIKey();  // 1.19.0: a key left in browser storage moves into the cookie
setupTaskSpeedSettings();
setupTaskModelSettings();
setupCardFocusSetting();
setupAppMessages();
setupWelcome();
setupTipsSetting();

stopButton.addEventListener("click", () => {
  closeAppMenu();
  stop();
  updateSessionButtons();
});
microphoneToggleButton.addEventListener("click", toggleMicrophone);
speakerToggleButton?.addEventListener("click", () => {
  speakerOutputEnabled = !speakerOutputEnabled;
  remoteAudio.muted = !speakerOutputEnabled;
  speakerToggleButton.classList.toggle("isClosed", !speakerOutputEnabled);
  speakerToggleButton.setAttribute("aria-pressed", String(speakerOutputEnabled));
  speakerToggleButton.title = pageFr(speakerOutputEnabled ? "Audio output on" : "Audio output off");
  speakerToggleButton.setAttribute("aria-label", speakerToggleButton.title);
  clientLog("live_speaker_toggle", { enabled: speakerOutputEnabled });
});
lookToggleButton.addEventListener("click", toggleLook);
// VOICE-AGENT-158: the Look wiring. The two file inputs share one handler and are told apart by
// the source recorded on them when they were opened, so a third entry in LOOK_MENU_ITEMS needs
// nothing here beyond its own input.
lookCameraInput.addEventListener("change", () => { handleLookFileSelected(lookCameraInput); });
lookLibraryInput.addEventListener("change", () => { handleLookFileSelected(lookLibraryInput); });
// VOICE-AGENT-180: a refused camera permission and a dismissed picker both arrive here, on
// browsers that have the event (and nowhere at all on those that do not, which is why the hold
// also ends on visibility, on focus and on a ceiling). This is the acceptance case "a refused
// permission leaves the audio session intact": the release checks the session over and says so in
// `look_session_guard` instead of leaving it to be discovered by a mute microphone.
lookCameraInput.addEventListener("cancel", () => { endLookCaptureHold("picker_cancelled"); });
lookLibraryInput.addEventListener("cancel", () => { endLookCaptureHold("picker_cancelled"); });
lookPreviewUseButton.addEventListener("click", () => { confirmLookCapture(); });
lookPreviewRetakeButton.addEventListener("click", retakeLookPreview);
lookPreviewCancelButton.addEventListener("click", cancelLookPreview);
lookPreviewOverlay.addEventListener("click", (event) => {
  if (event.target === lookPreviewOverlay) {
    cancelLookPreview();
  }
});
lookAttachmentThumbButton.addEventListener("click", openLookAttachmentViewer);
lookAttachmentRemoveButton.addEventListener("click", () => {
  releaseLookAttachment("removed by the user");
});
// A menu that closes on the next click anywhere else, like the burger drawer's backdrop but
// without one: this popup is small and must not dim the app behind it.
document.addEventListener("click", (event) => {
  if (!lookMenuOpen) {
    return;
  }
  if (lookMenu.contains(event.target) || lookToggleButton.contains(event.target)) {
    return;
  }
  closeLookMenu();
});
probeLookCameraAvailability();
historyBackButton.addEventListener("click", () => {
  goHistory(-1).catch((error) => {
    log("history back error", error.message);
  });
});
historyForwardButton.addEventListener("click", () => {
  goHistory(1).catch((error) => {
    log("history forward error", error.message);
  });
});
questionInput.addEventListener("input", syncQuestionInputUi);
questionInput.addEventListener("input", () => {
  if (questionInput.value.trim()) {
    dismissLaunchShowcase();
  }
});
questionInput.addEventListener("change", syncQuestionInputUi);
questionInput.addEventListener("keyup", syncQuestionInputUi);
questionInput.addEventListener("paste", syncQuestionInputUi);
questionInput.addEventListener("cut", syncQuestionInputUi);
questionInput.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) {
    return;
  }
  event.preventDefault();
  submitQuestion();
});
submitQuestionButton.addEventListener("click", submitQuestion);
syncQuestionInputUi();
renderLookAttachment();
// VOICE-AGENT-184: registered at load and never removed. The page-replacing default it
// neutralises is in force from the first paint, so the guard has to be too.
registerLookDropListeners();
setSessionRunning(false);
updateHistoryButtons();
newConversationButton.addEventListener("click", startNewConversation);
if (appMenuButton) {
  appMenuButton.addEventListener("click", openAppMenu);
}
if (appMenuBackButton) {
  appMenuBackButton.addEventListener("click", backToAppMenuIndex);
}
if (appMenuCloseButton) {
  appMenuCloseButton.addEventListener("click", () => closeAppMenu());
}
if (appMenuSettingsButton) {
  appMenuSettingsButton.addEventListener("click", () => openAppMenuScreen("settings", appMenuSettingsButton));
}
if (appMenuAboutButton) {
  appMenuAboutButton.addEventListener("click", () => openAppMenuScreen("about", appMenuAboutButton));
}
if (appMenuBackdrop) {
  appMenuBackdrop.addEventListener("click", () => closeAppMenu());
}
if (appMenuDrawer) {
  appMenuDrawer.addEventListener("keydown", handleAppMenuKeydown);
}
if (spokenSubtitlesMenuToggle) {
  spokenSubtitlesMenuToggle.addEventListener("change", () => {
    setAppMenuBooleanSetting(
      spokenSubtitlesMenuToggle,
      "spokenSubtitles",
      "spoken_subtitles",
      "spoken_subtitles"
    );
  });
}
if (userTranscriptSubtitlesMenuToggle) {
  userTranscriptSubtitlesMenuToggle.addEventListener("change", () => {
    setAppMenuBooleanSetting(
      userTranscriptSubtitlesMenuToggle,
      "userTranscriptSubtitles",
      "user_transcript_subtitles",
      "user_transcript_subtitles"
    );
  });
}
launchSplash.addEventListener("pointerdown", () => skipLaunchSplash("pointer"));
launchSplash.addEventListener("keydown", (event) => {
  if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    event.stopPropagation();
    skipLaunchSplash(event.key === "Escape" ? "escape" : "keyboard");
  }
});
updateAppMenuToggles();
loadMoreButton.addEventListener("click", () => loadNextPage({ isAuto: false }));
window.addEventListener("scroll", maybeLoadNextPage, { passive: true });
window.addEventListener("resize", maybeLoadNextPage, { passive: true });
// VOICE-AGENT-138: ONE predicate for "the keyboard is not ours right now", shared by BOTH
// keydown listeners below (Escape + "?" here, the single-key controls further down). They
// used to carry different guard lists, so with an image fullscreen "?" opened the About page
// while "M" did nothing — same keyboard, same instant, two behaviours.
// A fullscreen image viewer is deliberately NOT in this list: it owns the SCREEN, not the
// keyboard. It is `position: fixed; inset: 0; z-index: 1000` over an opaque backdrop, so it
// also covers the whole `.controls` bar — blocking the keys on top of that left no way at all
// to mute the mic or stop a running session (the subtitles at z-index 1200 stay visible, so
// the conversation visibly goes on). Escape still closes it, and the shortcut toast
// (z-index 1300) renders above it, so the feedback is visible where it matters.
function isTypingTarget(target) {
  return (
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
  );
}
function keyboardOwnedElsewhere(event) {
  return (
    isTypingTarget(event.target) ||
    isLaunchSplashActive() ||
    // The YouTube iframe has focus and swallows keys anyway; don't act behind it.
    Boolean(document.querySelector(".videoModalOverlay")) ||
    // VOICE-AGENT-158: the photo confirmation is a real modal with three buttons and one
    // question to answer. Letting "t" start a session or "n" reset the conversation from behind
    // it would act on an app the user cannot see, which is the same reason the burger drawer
    // handles its own keys.
    isLookPreviewOpen() ||
    // Same reason: a modal, with buttons of its own.
    Boolean(welcomeDialog?.open)
  );
}
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (isLaunchSplashActive()) {
      event.preventDefault();
      skipLaunchSplash("escape");
      return;
    }
    if (appMenuDrawer && !appMenuDrawer.hidden) {
      closeAppMenu();
      return;
    }
    // VOICE-AGENT-158: innermost first. Escape on the confirmation means "not this photo", and it
    // must not fall through to the viewer behind it.
    if (isLookPreviewOpen()) {
      event.preventDefault();
      cancelLookPreview();
      return;
    }
    if (lookMenuOpen) {
      event.preventDefault();
      closeLookMenu({ restoreFocus: true });
      return;
    }
    closeFullscreenImageViewer();
    return;
  }
  // VOICE-AGENT-080: "?" opens the About page (credits/attribution). preventDefault stops
  // Firefox's quick-find from hijacking the key. Esc already closes the menu (symmetric).
  // VOICE-AGENT-138: guarded by the shared predicate instead of its own inline copy.
  if (event.key === "?" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (keyboardOwnedElsewhere(event)) {
      return;
    }
    event.preventDefault();
    openAboutScreen();
  }
});

// VOICE-AGENT-087: floating status toast for shortcut-driven state changes. Auto-
// dismisses; role="status" + aria-live announce the change to assistive tech. The
// hidden attribute is removed before the transition so the fade-in runs from the
// off-screen state, and reinstated after the fade-out so screen readers don't read
// stale content.
let shortcutToastShowTimer = null;
let shortcutToastHideTimer = null;
function showToast(label, icon = "") {
  if (!shortcutToast) {
    return;
  }
  clearTimeout(shortcutToastShowTimer);
  clearTimeout(shortcutToastHideTimer);
  shortcutToastIcon.textContent = icon;
  shortcutToastIcon.hidden = !icon;
  shortcutToastLabel.textContent = pageFr(label);
  shortcutToast.hidden = false;
  void shortcutToast.offsetWidth; // force reflow so the transition starts from hidden
  shortcutToast.classList.add("isVisible");
  shortcutToastShowTimer = setTimeout(() => {
    shortcutToast.classList.remove("isVisible");
    shortcutToastHideTimer = setTimeout(() => {
      shortcutToast.hidden = true;
      shortcutToastLabel.textContent = "";
      shortcutToastIcon.textContent = "";
    }, 240);
  }, 1500);
}

// VOICE-AGENT-087: single-key shortcuts for the main controls. Each key maps to the
// existing button and reuses its click handler, so all disabled/hidden guards and
// state updates stay in one place; a shortcut is a no-op when its button is hidden
// or disabled. Ignored while typing, during the launch splash, behind the video modal
// and while the burger menu is open, and it never fires with Ctrl/Meta/Alt held (those
// are OS/browser). A fullscreen image no longer blocks anything (VOICE-AGENT-138):
// `triggerControl` only checks `hidden`/`disabled`, and the controls are merely COVERED
// by the viewer, so the buttons still respond.
function triggerControl(button) {
  if (button && !button.hidden && !button.disabled) {
    button.click();
    return true;
  }
  return false;
}
window.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  if (keyboardOwnedElsewhere(event)) {
    return;
  }
  // The burger drawer is a real modal with a focus trap and its own Tab/Escape handler.
  if (appMenuDrawer && !appMenuDrawer.hidden) {
    return;
  }

  // Backspace / Shift+Backspace = history back / forward (browser-style navigation).
  if (event.key === "Backspace") {
    // VOICE-AGENT-138: with an image fullscreen, "back" means leaving the image, not
    // navigating the page buried underneath it. Same one-step-back gesture as Escape.
    if (isFullscreenImageViewerOpen()) {
      event.preventDefault();
      closeFullscreenImageViewer();
      return;
    }
    const target = event.shiftKey ? historyForwardButton : historyBackButton;
    if (triggerControl(target)) {
      event.preventDefault();
    }
    return;
  }
  // The remaining shortcuts are all shift-free single letters.
  if (event.shiftKey) {
    return;
  }

  switch (event.key.toLowerCase()) {
    case "m": {
      // The ear opens voice when idle and toggles microphone input during a session.
      const wasRunning = sessionRunning;
      if (triggerControl(microphoneToggleButton)) {
        event.preventDefault();
        if (wasRunning) {
          const open = microphoneToggleButton.getAttribute("aria-pressed") === "true";
          showToast(open ? "Mic on" : "Mic off", open ? "🎙️" : "🔇");
        } else {
          showToast("Starting voice", "🎙️");
        }
      }
      break;
    }
    case "l":
      // VOICE-AGENT-158: no more "Look on / Look off" — there is no state to report. The key
      // opens the source menu, which is what the click does, and the toast says so.
      if (triggerControl(lookToggleButton)) {
        event.preventDefault();
        showToast(lookMenuOpen ? "Look" : "Look closed", "👁️");
      }
      break;
    case "n":
      if (triggerControl(newConversationButton)) {
        event.preventDefault();
        showToast("New conversation", "🔄");
      }
      break;
    default:
      break;
  }
});
window.addEventListener("error", (event) => {
  clientLog("window_error", { message: event.message, filename: event.filename, lineno: event.lineno }, "error");
});
window.addEventListener("unhandledrejection", (event) => {
  clientLog("unhandled_rejection", { reason: String(event.reason) }, "error");
});

// ---------------------------------------------------------------------------------------------
// VOICE-AGENT-235 (APP-IDEAS-010): cinema mode. A scripted two-voice episode, built offline by
// tools/build-cinema-assets.py into cinema/assets/<slug>/ (timeline.json, episode.mp3, frames,
// posters), played here when the page is opened with `?cinema=<slug>`. The live app stays
// untouched: body.cinemaMode hides <main>, the stage takes the viewport, no session starts.
//
// The cue scheduler has the shape of the spoken-card engine above (scheduleNextSpokenAudioHighlightCue):
// a sorted queue, one timer at a time, the next cue armed when the previous one fires, the due
// time compared with an elapsed time. Two deliberate differences, which is why it is a sibling
// and not a parameter of that function: the clock is the episode's <audio> element
// (currentTime and playbackRate), not Date.now(), so pause and seek keep the bricks in step with
// the voice; and a cue applies a brick and a spoken line, not a result-card index.
const CINEMA_CUE_MIN_DELAY_MS = 40;
const CINEMA_BRICK_LEAVE_MS = 520;
const CINEMA_SEEK_STEP_S = 5;
const cinemaStage = document.getElementById("cinemaStage");
const cinemaBrick = document.getElementById("cinemaBrick");
const cinemaLine = document.getElementById("cinemaLine");
const cinemaSpeaker = document.getElementById("cinemaSpeaker");
const cinemaText = document.getElementById("cinemaText");
const cinemaPlayButton = document.getElementById("cinemaPlayButton");
const cinemaClock = document.getElementById("cinemaClock");
const cinemaTitle = document.getElementById("cinemaTitle");
const cinemaProgressBar = document.getElementById("cinemaProgressBar");
const cinemaAudio = document.getElementById("cinemaAudio");
let cinemaState = null;

function cinemaSlugFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const slug = String(params.get("cinema") || "").trim();
  return /^[a-z0-9][a-z0-9-]{0,80}$/i.test(slug) ? slug : "";
}

function cinemaAssetUrl(slug, path) {
  return appUrl(`cinema/assets/${slug}/${String(path).replace(/^\/+/, "")}`);
}

function cinemaFormatClock(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function cinemaClearTimer() {
  if (cinemaState?.timer) {
    clearTimeout(cinemaState.timer);
    cinemaState.timer = null;
  }
}

// One timer, armed on the audio clock. Mirrors scheduleNextSpokenAudioHighlightCue.
function cinemaScheduleNextCue() {
  const state = cinemaState;
  if (!state || state.timer || !state.queue.length || cinemaAudio.paused) {
    return;
  }
  const cue = state.queue[0];
  const elapsedMs = cinemaAudio.currentTime * 1000;
  const rate = cinemaAudio.playbackRate > 0 ? cinemaAudio.playbackRate : 1;
  const delayMs = Math.max(CINEMA_CUE_MIN_DELAY_MS, (cue.atMs - elapsedMs) / rate);
  state.timer = window.setTimeout(() => {
    state.timer = null;
    const nextCue = state.queue.shift();
    if (nextCue) {
      applyCinemaCue(nextCue);
    }
    cinemaScheduleNextCue();
  }, delayMs);
}

// After play, seek or rate change: rebuild the queue from the clock, show the beat under the
// playhead (its brick resolved through any `hold`), and arm the next cue.
function cinemaResyncQueue() {
  const state = cinemaState;
  if (!state) {
    return;
  }
  cinemaClearTimer();
  const nowMs = cinemaAudio.currentTime * 1000;
  state.queue = state.cues.filter((cue) => cue.atMs > nowMs);
  let current = null;
  for (const cue of state.cues) {
    if (cue.atMs <= nowMs) {
      current = cue;
    }
  }
  if (current && current.index !== state.currentIndex) {
    applyCinemaCue(current, { instant: true });
  }
  cinemaScheduleNextCue();
}

// A `hold` brick keeps the previous picture: walk back to the last beat that set one.
function cinemaBrickIndexFor(index) {
  const beats = cinemaState.timeline.beats;
  for (let i = index; i >= 0; i -= 1) {
    if (beats[i].brick && beats[i].brick.type !== "hold") {
      return i;
    }
  }
  return 0;
}

// How long a brick stays on screen: from its beat to the next beat that sets another picture (or the end).
// Card lines are revealed across that span, a poster pans across part of it.
function cinemaBrickSpanMs(brickIndex) {
  const beats = cinemaState.timeline.beats;
  const start = Number(beats[brickIndex].start_ms) || 0;
  for (let i = brickIndex + 1; i < beats.length; i += 1) {
    if (beats[i].brick && beats[i].brick.type !== "hold") {
      return Math.max(1500, (Number(beats[i].start_ms) || 0) - start);
    }
  }
  return Math.max(1500, (Number(cinemaState.timeline.duration_ms) || start + 8000) - start);
}

function applyCinemaCue(cue, { instant = false } = {}) {
  const state = cinemaState;
  const beat = cue.beat;
  state.currentIndex = cue.index;
  // A scenario may name its speakers (`meta.voices.<key>.label`, e.g. "The reader") and put one of them on the
  // secondary accent (`accent: "secondary"`); without them, the candide / expert pair of the first episode.
  const voiceMeta = (state.timeline.meta.voices || {})[beat.voice] || {};
  const candide = voiceMeta.accent ? voiceMeta.accent === "secondary" : beat.voice === "candide";
  cinemaSpeaker.textContent = voiceMeta.label || (beat.voice === "candide" ? "Candide" : "Expert");
  cinemaLine.classList.toggle("isCandide", candide);
  cinemaLine.classList.toggle("isExpert", !candide);
  cinemaText.textContent = beat.text || "";
  cinemaLine.hidden = !beat.text;
  const brickIndex = cinemaBrickIndexFor(cue.index);
  if (brickIndex !== state.displayedBrickIndex) {
    state.displayedBrickIndex = brickIndex;
    renderCinemaBrick(state.timeline.beats[brickIndex].brick, { instant, spanMs: cinemaBrickSpanMs(brickIndex) });
  }
}

function cinemaWork(movieId) {
  return (cinemaState.timeline.meta.works || []).find((work) => work.movie_id === movieId) || null;
}

function cinemaSourceWork(sourceWorkId) {
  return (cinemaState.timeline.meta.source_works || []).find((work) => work.source_work_id === sourceWorkId) || null;
}

function cinemaElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined && text !== null) {
    element.textContent = text;
  }
  return element;
}

function cinemaImage(path, alt) {
  const img = document.createElement("img");
  img.src = cinemaAssetUrl(cinemaState.slug, path);
  img.alt = alt || "";
  img.decoding = "async";
  return img;
}

// Cinema look v3 (2026-11-03, Strangelove pilot): restrained motion on the film's own themes. Text that is typed
// (a novel paraphrase, a renamed character, a teleprinter code) appears letter by letter; every letter is a CSS
// animation with its own delay, set here when the brick is built, so tools/render-cinema-video.py steps it like
// the rest. Returns the time (ms from the brick's start) when the last letter appears.
function cinemaTypeInto(container, text, { startMs = 500, stepMs = 40 } = {}) {
  let k = 0;
  for (const part of String(text || "").split(/(\s+)/)) {
    if (!part) {
      continue;
    }
    if (/^\s+$/.test(part)) {
      container.appendChild(document.createTextNode(" "));
      k += 1;
      continue;
    }
    // letters of one word stay on one line: the layout is fixed before the first letter shows
    const word = cinemaElement("span", "cinemaTypeWord");
    for (const ch of Array.from(part)) {
      const letter = cinemaElement("span", "cinemaTypeChar", ch);
      letter.style.animationDelay = `${Math.round(startMs + k * stepMs)}ms`;
      word.appendChild(letter);
      k += 1;
    }
    container.appendChild(word);
  }
  return Math.round(startMs + k * stepMs);
}

// A quoted line lit word by word as the host says it: `sync` holds, per whitespace-separated word, its time in
// ms from the brick's start (tools/build-cinema-assets.py, from words.json); a word not heard takes its
// neighbour's time. Without `sync`, the plain text.
function cinemaSpokenInto(container, text, sync) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!Array.isArray(sync) || sync.length !== words.length || !sync.some((t) => Number.isFinite(t))) {
    container.textContent = text;
    return;
  }
  const times = sync.slice();
  for (let k = 0; k < times.length; k += 1) {
    if (!Number.isFinite(times[k])) {
      times[k] = k > 0 ? times[k - 1] : times.find((t) => Number.isFinite(t));
    }
  }
  container.classList.add("isSpoken");
  words.forEach((word, k) => {
    const span = cinemaElement("span", "cinemaSpokenWord", word);
    span.style.animationDelay = `${Math.max(0, Math.round(times[k]))}ms`;
    container.appendChild(span);
    if (k < words.length - 1) {
      container.appendChild(document.createTextNode(" "));
    }
  });
}

function buildCinemaRename(brick) {
  const card = cinemaElement("section", "cinemaRename");
  if (brick.label) {
    card.appendChild(cinemaElement("div", "cinemaCardKicker", brick.label));
  }
  const meta = cinemaState.timeline.meta || {};
  const novelWork = brick.novel_work || meta.source_works?.[0]?.name || meta.source_works?.[0]?.title || "Novel";
  const filmWork = brick.film_work || meta.works?.[0]?.title || "Film";
  const novelRow = cinemaElement("div", "cinemaRenameRow isNovel");
  novelRow.appendChild(cinemaElement("span", "cinemaRenameWork", novelWork));
  const novelName = cinemaElement("span", "cinemaRenameName");
  novelName.appendChild(cinemaElement("span", "", brick.novel));
  novelName.appendChild(cinemaElement("span", "cinemaRenameStrike"));
  novelRow.appendChild(novelName);
  const filmRow = cinemaElement("div", "cinemaRenameRow isFilm");
  filmRow.appendChild(cinemaElement("span", "cinemaRenameWork", filmWork));
  const filmName = cinemaElement("span", "cinemaRenameName");
  cinemaTypeInto(filmName, brick.film, { startMs: 2300, stepMs: 60 });
  filmRow.appendChild(filmName);
  card.append(novelRow, filmRow);
  return card;
}

function buildCinemaTeletype(brick) {
  const wrapper = cinemaElement("div", "cinemaTeletype");
  const strip = cinemaElement("div", "cinemaTeletypeStrip");
  const text = cinemaElement("span", "cinemaTeletypeText");
  const end = cinemaTypeInto(text, brick.text, { startMs: 700, stepMs: 150 });
  strip.appendChild(text);
  wrapper.appendChild(strip);
  if (brick.caption) {
    const caption = cinemaElement("p", "cinemaTeletypeCaption", brick.caption);
    caption.style.animationDelay = `${end + 300}ms`;
    wrapper.appendChild(caption);
  }
  return wrapper;
}

// The Big Board: a thin line across the top of the stage, a tick at each chapter, a marker that moves with the
// episode and the current chapter's title in small type. Set from the audio clock, or by the renderer.
function buildCinemaBoard(timeline) {
  const chapters = timeline.meta?.chapters || [];
  const total = timeline.duration_ms || 0;
  if (!chapters.length || !total) {
    return null;
  }
  const startOf = new Map(timeline.beats.map((beat) => [beat.id, beat.start_ms]));
  const marks = chapters
    .map((chapter) => ({ title: chapter.title, at: startOf.get(chapter.beat) }))
    .filter((mark) => Number.isFinite(mark.at));
  const board = cinemaElement("div", "cinemaBoard");
  board.setAttribute("aria-hidden", "true");
  const track = cinemaElement("div", "cinemaBoardTrack");
  const fill = cinemaElement("div", "cinemaBoardFill");
  track.appendChild(fill);
  for (const mark of marks) {
    const tick = cinemaElement("i", "cinemaBoardTick");
    tick.style.left = `${(mark.at / total) * 100}%`;
    track.appendChild(tick);
  }
  const marker = cinemaElement("div", "cinemaBoardMarker");
  track.appendChild(marker);
  const label = cinemaElement("div", "cinemaBoardLabel");
  board.append(track, label);
  cinemaStage.appendChild(board);
  return {
    set(ms) {
      const share = Math.max(0, Math.min(1, ms / total));
      fill.style.width = `${share * 100}%`;
      marker.style.left = `${share * 100}%`;
      let current = null;
      for (const mark of marks) {
        if (mark.at <= ms + 1) {
          current = mark;
        }
      }
      const title = current ? current.title : "";
      if (label.textContent !== title) {
        label.textContent = title;
      }
    },
  };
}

function buildCinemaFrame(spec, caption) {
  const figure = cinemaElement("figure", "cinemaFrame");
  const media = cinemaElement("div", "cinemaFrameMedia");
  const work = cinemaWork(spec.movie_id);
  media.appendChild(cinemaImage(spec.image, work ? `${work.title}, ${spec.timecode}` : spec.timecode));
  if (spec.tag) {
    // lower-third name tag on a character's first still: "Character · Actor"
    const [who, actor] = String(spec.tag).split(/\s+·\s+/);
    const tag = cinemaElement("div", "cinemaTag");
    tag.appendChild(cinemaElement("span", "cinemaTagName", who));
    if (actor) {
      tag.appendChild(cinemaElement("span", "cinemaTagActor", actor));
    }
    media.appendChild(tag);
  }
  figure.appendChild(media);
  const text = caption ?? spec.caption;
  if (text) {
    const figcaption = cinemaElement("figcaption", "");
    cinemaSpokenInto(figcaption, text, caption === undefined ? spec.sync : null);
    figure.appendChild(figcaption);
  }
  return figure;
}

function buildCinemaTitleCard(brick) {
  const card = cinemaElement("div", "cinemaTitleCard");
  const ids = Array.isArray(brick.movie_id) ? brick.movie_id : brick.movie_id ? [brick.movie_id] : [];
  const texts = [];
  for (const movieId of ids) {
    const work = cinemaWork(movieId);
    const poster = (brick.images || []).find((path) => path.endsWith(`poster-${movieId}.jpg`));
    if (poster) {
      card.appendChild(cinemaImage(poster, work ? `${work.title} poster` : "poster"));
    }
    if (work) {
      const meta = [work.year, work.director, work.runtime ? `${work.runtime} min` : ""].filter(Boolean).join(" · ");
      texts.push({ title: work.title, meta });
    }
  }
  if (brick.source_work_id) {
    const work = cinemaSourceWork(brick.source_work_id);
    const cover = (brick.images || []).find((path) => path.endsWith(`cover-${brick.source_work_id}.jpg`));
    if (cover) {
      const coverImg = cinemaImage(cover, work ? `${work.name} cover` : "cover");
      coverImg.classList.add("isCover");  // book covers are often small scans: shown smaller, never panned
      card.appendChild(coverImg);
    }
    if (work) {
      texts.push({ title: work.name, meta: [work.author, work.year].filter(Boolean).join(" · ") });
    }
  }
  const textBlock = cinemaElement("div", "cinemaTitleText");
  for (const item of texts) {
    const line = cinemaElement("div", "cinemaTitleWork");
    line.appendChild(cinemaElement("div", "cinemaTitleName", item.title));
    if (item.meta) {
      line.appendChild(cinemaElement("div", "cinemaTitleMeta", item.meta));
    }
    textBlock.appendChild(line);
  }
  if (brick.caption) {
    textBlock.appendChild(cinemaElement("div", "cinemaTitleCaption", brick.caption));
  }
  if (textBlock.childNodes.length) {
    card.appendChild(textBlock);
  }
  // the poster fills the screen: its own picture, blurred, behind it; with `motion: "pan"` it first fills the
  // width and scrolls from top to bottom, then settles as the full poster (first appearance of a work)
  const images = brick.images || [];
  const wrapper = cinemaElement("div", `cinemaTitleStage${images.length === 1 ? " isSingle" : ""}`);
  if (images.length) {
    const blur = cinemaElement("div", "cinemaTitleBlur");
    blur.style.backgroundImage = `url("${cinemaAssetUrl(cinemaState.slug, images[0])}")`;
    wrapper.appendChild(blur);
  }
  if (brick.motion === "pan" && images.length === 1) {
    wrapper.classList.add("isPanning");
    const pan = cinemaElement("div", "cinemaTitlePan");
    pan.appendChild(cinemaImage(images[0], ""));
    wrapper.appendChild(pan);
  }
  wrapper.appendChild(card);
  return wrapper;
}

// A row of portraits (TMDb profiles): the people a line names, each with a short caption
// (a pseudonym, a credit, a refusal). A person without a photo gets their initials.
function buildCinemaPortraits(brick) {
  const wrapper = cinemaElement("div", "cinemaPortraitsWrapper");
  const row = cinemaElement("div", "cinemaPortraits");
  const people = brick.people || [];
  for (const person of people) {
    const figure = cinemaElement("figure", "cinemaPortrait");
    const media = cinemaElement("div", "cinemaPortraitMedia");
    if (person.image) {
      media.appendChild(cinemaImage(person.image, person.name));
    } else {
      const initials = (person.name || "").split(/\s+/).map((part) => part[0] || "").join("").slice(0, 3).toUpperCase();
      media.appendChild(cinemaElement("div", "cinemaPortraitInitials", initials));
    }
    figure.appendChild(media);
    const caption = cinemaElement("figcaption", "");
    caption.appendChild(cinemaElement("div", "cinemaPortraitName", person.name || ""));
    if (person.caption) {
      caption.appendChild(cinemaElement("div", "cinemaPortraitCaption", person.caption));
    }
    figure.appendChild(caption);
    row.appendChild(figure);
  }
  row.dataset.count = String(people.length);
  wrapper.appendChild(row);
  if (brick.caption) {
    wrapper.appendChild(cinemaElement("div", "cinemaSplitCaption", brick.caption));
  }
  return wrapper;
}

// A wall of posters (TMDb): the films and series a line names, title and year under each.
function buildCinemaPosterWall(brick) {
  const wrapper = cinemaElement("div", "cinemaPosterWallWrapper");
  const wall = cinemaElement("div", "cinemaPosterWall");
  const items = brick.items || [];
  for (const item of items) {
    const figure = cinemaElement("figure", "cinemaPoster");
    const media = cinemaElement("div", "cinemaPosterMedia");
    if (item.image) {
      media.appendChild(cinemaImage(item.image, item.title ? `${item.title} poster` : "poster"));
    }
    figure.appendChild(media);
    const caption = cinemaElement("figcaption", "");
    caption.appendChild(cinemaElement("div", "cinemaPosterTitle", item.title || ""));
    const meta = [item.year, item.kind === "tv" ? "series" : ""].filter(Boolean).join(" · ");
    if (meta) {
      caption.appendChild(cinemaElement("div", "cinemaPosterMeta", meta));
    }
    figure.appendChild(caption);
    wall.appendChild(figure);
  }
  wall.dataset.count = String(items.length);
  wrapper.appendChild(wall);
  if (brick.caption) {
    wrapper.appendChild(cinemaElement("div", "cinemaSplitCaption", brick.caption));
  }
  return wrapper;
}

function buildCinemaBrick(brick, spanMs = 8000) {
  switch (brick.type) {
    case "title_card":
      return buildCinemaTitleCard(brick);
    case "frame":
    case "quoted_frame":
      return buildCinemaFrame(brick);
    case "portraits":
      return buildCinemaPortraits(brick);
    case "poster_wall":
      return buildCinemaPosterWall(brick);
    case "split_frames": {
      const wrapper = cinemaElement("div", "cinemaSplitWrapper");
      const split = cinemaElement("div", "cinemaSplit");
      split.appendChild(buildCinemaFrame(brick.left));
      split.appendChild(buildCinemaFrame(brick.right));
      wrapper.appendChild(split);
      if (brick.caption) {
        wrapper.appendChild(cinemaElement("div", "cinemaSplitCaption", brick.caption));
      }
      return wrapper;
    }
    case "card": {
      // A text card: a heading, up to six short lines, the source in small type (fact cards, chapter cards,
      // credits). `variant` adds a class (`credits` uses two columns for long lists).
      const card = cinemaElement("section", `cinemaCard${brick.variant ? ` cinemaCard-${brick.variant}` : ""}`);
      if (brick.kicker) {
        card.appendChild(cinemaElement("div", "cinemaCardKicker", brick.kicker));
      }
      if (brick.title) {
        card.appendChild(cinemaElement("h2", "cinemaCardTitle", brick.title));
      }
      const lines = brick.lines || [];
      if (lines.length) {
        // one line at a time, spread over the time the card stays up: a card never shows what has not been said.
        // `line_at` (ms from the card's start, one per line) sets the times by hand, for a card a speaker reads
        // aloud or reacts to: spread out, its lines came up after the words that commented on them.
        const list = cinemaElement("ul", "cinemaCardLines");
        const step = Math.min(6000, Math.max(700, (spanMs - 600) / (lines.length + 0.5)));
        lines.forEach((line, k) => {
          const li = cinemaElement("li", "", line);
          li.style.animationDelay = `${brick.line_at?.[k] ?? Math.round(500 + k * step)}ms`;
          list.appendChild(li);
        });
        card.appendChild(list);
      }
      if (brick.source) {
        card.appendChild(cinemaElement("p", "cinemaCardSource", brick.source));
      }
      return card;
    }
    case "quote_card": {
      // A paraphrase (of a book the episode retells, never quotes) is shown without quotation marks.
      const quote = cinemaElement("blockquote", `cinemaQuote${brick.paraphrase ? " isParaphrase" : ""}${brick.image ? " hasImage" : ""}`);
      if (brick.image) {
        quote.appendChild(cinemaImage(brick.image, brick.attribution || ""));
      }
      const body = cinemaElement("p", "");
      if (brick.paraphrase) {
        // the novel retold: typed like a manuscript page, finished well before the card leaves
        const length = Array.from(brick.text || "").length || 1;
        const stepMs = Math.max(14, Math.min(55, (Math.min(spanMs * 0.6, length * 55) - 500) / length));
        const end = cinemaTypeInto(body, brick.text, { startMs: 500, stepMs });
        quote.style.setProperty("--cinema-typed", `${end}ms`);
      } else {
        cinemaSpokenInto(body, `“${brick.text}”`, brick.sync);
      }
      quote.appendChild(body);
      if (brick.attribution) {
        quote.appendChild(cinemaElement("footer", "", brick.attribution));
      }
      return quote;
    }
    case "rename":
      return buildCinemaRename(brick);
    case "teletype":
      return buildCinemaTeletype(brick);
    default:
      return cinemaElement("div", "cinemaUnknownBrick", brick.type || "");
  }
}

// Crossfade: the new brick enters over the old one, which fades out and is removed.
function renderCinemaBrick(brick, { instant = false, spanMs = 8000 } = {}) {
  const item = cinemaElement("div", `cinemaBrickItem cinemaBrickItem-${brick.type}${brick.variant ? ` cinemaBrickItem-${brick.variant}` : ""}`);
  item.style.setProperty("--cinema-span", `${spanMs}ms`);
  // text bricks sit on the film's backdrop, blurred and darkened (meta.images.backdrop_image)
  const backdrop = cinemaState.timeline.meta?.images?.backdrop_image;
  if (backdrop && ["card", "quote_card", "rename", "teletype"].includes(brick.type)) {
    const layer = cinemaElement("div", "cinemaBackdrop");
    layer.style.backgroundImage = `url("${cinemaAssetUrl(cinemaState.slug, backdrop)}")`;
    item.appendChild(layer);
  }
  item.appendChild(buildCinemaBrick(brick, spanMs));
  const previous = Array.from(cinemaBrick.children);
  if (instant) {
    item.classList.add("isInstant");
    previous.forEach((node) => node.remove());
  } else {
    previous.forEach((node) => {
      node.classList.add("isLeaving");
      // in render mode the renderer steps the animations and removes the leaving brick itself
      if (!document.body.classList.contains("cinemaRender")) {
        window.setTimeout(() => node.remove(), CINEMA_BRICK_LEAVE_MS);
      }
    });
  }
  cinemaBrick.appendChild(item);
}

function preloadCinemaImages(timeline, slug) {
  const paths = new Set();
  for (const beat of timeline.beats) {
    const brick = beat.brick || {};
    if (brick.image) {
      paths.add(brick.image);
    }
    for (const side of [brick.left, brick.right]) {
      if (side?.image) {
        paths.add(side.image);
      }
    }
    for (const path of brick.images || []) {
      paths.add(path);
    }
    for (const entry of [...(brick.people || []), ...(brick.items || [])]) {
      if (entry.image) {
        paths.add(entry.image);
      }
    }
  }
  for (const path of paths) {
    const img = new Image();
    img.decoding = "async";
    img.src = cinemaAssetUrl(slug, path);
  }
}

function updateCinemaClock() {
  const duration = Number.isFinite(cinemaAudio.duration) ? cinemaAudio.duration * 1000 : cinemaState?.timeline.duration_ms || 0;
  const current = cinemaAudio.currentTime * 1000;
  cinemaClock.textContent = `${cinemaFormatClock(current)} / ${cinemaFormatClock(duration)}`;
  cinemaProgressBar.style.width = duration ? `${Math.min(100, (current / duration) * 100)}%` : "0%";
  cinemaState?.board?.set(current);
}

function updateCinemaPlayButton() {
  const ended = cinemaAudio.ended;
  const label = ended ? "↻ Replay" : cinemaAudio.paused ? "▶ Play" : "❚❚ Pause";
  cinemaPlayButton.textContent = label;
  cinemaPlayButton.setAttribute("aria-label", ended ? "Replay" : cinemaAudio.paused ? "Play" : "Pause");
}

function toggleCinemaPlayback() {
  if (!cinemaState) {
    return;
  }
  if (cinemaAudio.ended) {
    cinemaAudio.currentTime = 0;
  }
  if (cinemaAudio.paused) {
    cinemaAudio.play().catch((error) => {
      log("cinema play blocked", error.message);
      clientLog("cinema_play_blocked", { slug: cinemaState.slug, error: error.message }, "warn");
    });
  } else {
    cinemaAudio.pause();
  }
}

function cinemaSeekBy(seconds) {
  if (!cinemaState || !Number.isFinite(cinemaAudio.duration)) {
    return;
  }
  cinemaAudio.currentTime = Math.min(cinemaAudio.duration, Math.max(0, cinemaAudio.currentTime + seconds));
}

function wireCinemaControls() {
  cinemaPlayButton.addEventListener("click", toggleCinemaPlayback);
  cinemaAudio.addEventListener("play", () => {
    cinemaStage.classList.add("isPlaying");
    cinemaResyncQueue();
    updateCinemaPlayButton();
    clientLog("cinema_play", { slug: cinemaState.slug, at_ms: Math.round(cinemaAudio.currentTime * 1000) });
  });
  cinemaAudio.addEventListener("pause", () => {
    cinemaClearTimer();
    cinemaStage.classList.remove("isPlaying");
    updateCinemaPlayButton();
    if (!cinemaAudio.ended) {
      clientLog("cinema_pause", { slug: cinemaState.slug, at_ms: Math.round(cinemaAudio.currentTime * 1000) });
    }
  });
  cinemaAudio.addEventListener("seeked", () => {
    cinemaResyncQueue();
    updateCinemaClock();
  });
  cinemaAudio.addEventListener("ratechange", cinemaResyncQueue);
  cinemaAudio.addEventListener("timeupdate", updateCinemaClock);
  cinemaAudio.addEventListener("loadedmetadata", updateCinemaClock);
  cinemaAudio.addEventListener("ended", () => {
    cinemaClearTimer();
    cinemaStage.classList.add("isEnded");
    updateCinemaPlayButton();
    clientLog("cinema_ended", { slug: cinemaState.slug, duration_ms: Math.round(cinemaAudio.duration * 1000) });
  });
  cinemaAudio.addEventListener("error", () => {
    cinemaTitle.textContent = `Audio unavailable: build the episode with tools/build-cinema-assets.py`;
    clientLog("cinema_audio_error", { slug: cinemaState.slug }, "error");
  });
  // Capture phase and stop: in cinema mode the app's own shortcuts (T, M, L, N) must not start a
  // session or open a menu, and Space / arrows belong to the player.
  document.addEventListener(
    "keydown",
    (event) => {
      if (!cinemaState || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      event.stopImmediatePropagation();
      if (event.key === " " || event.key === "k") {
        event.preventDefault();
        toggleCinemaPlayback();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        cinemaSeekBy(CINEMA_SEEK_STEP_S);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        cinemaSeekBy(-CINEMA_SEEK_STEP_S);
      } else if (event.key === "Home") {
        event.preventDefault();
        cinemaAudio.currentTime = 0;
      }
    },
    true,
  );
}

async function initCinemaMode(slug) {
  document.body.classList.add("cinemaMode");
  cinemaStage.hidden = false;
  cinemaTitle.textContent = "Loading the episode…";
  let timeline;
  try {
    const response = await fetch(cinemaAssetUrl(slug, "timeline.json"), { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    timeline = await response.json();
    if (!Array.isArray(timeline.beats) || !timeline.beats.length) {
      throw new Error("no beats");
    }
  } catch (error) {
    cinemaTitle.textContent = `Episode "${slug}" is not built (${error.message}): run tools/build-cinema-assets.py.`;
    clientLog("cinema_load_failed", { slug, error: error.message }, "error");
    return;
  }
  const cues = timeline.beats.map((beat, index) => ({ index, atMs: Math.max(0, Number(beat.start_ms) || 0), beat }));
  cues.sort((a, b) => a.atMs - b.atMs || a.index - b.index);
  cinemaState = { slug, timeline, cues, queue: [], timer: null, currentIndex: null, displayedBrickIndex: null };
  cinemaState.board = buildCinemaBoard(timeline);
  cinemaTitle.textContent = timeline.meta?.title || slug;
  document.title = `${timeline.meta?.title || slug} · cinema`;
  cinemaAudio.src = cinemaAssetUrl(slug, "episode.mp3");
  preloadCinemaImages(timeline, slug);
  wireCinemaControls();
  applyCinemaCue(cues[0], { instant: true });
  cinemaState.queue = cues.slice(1);
  updateCinemaClock();
  updateCinemaPlayButton();
  clientLog("cinema_loaded", { slug, beats: cues.length, duration_ms: timeline.duration_ms || null });
  const params = new URLSearchParams(window.location.search);
  // ?render=1: tools/render-cinema-stills.py drives the stage beat by beat and steps the CSS animations itself
  if (parseUrlBooleanFlag(params.get("render")) === true) {
    document.body.classList.add("cinemaRender");
    window.__cinemaRender = {
      beats: timeline.beats.map((beat) => ({ id: beat.id, start_ms: beat.start_ms, hold: !beat.brick || beat.brick.type === "hold" })),
      duration_ms: timeline.duration_ms,
      show(index) {
        const cue = cinemaState.cues.find((c) => c.index === index);
        applyCinemaCue(cue, { instant: false });
        return cinemaState.displayedBrickIndex;
      },
      setTime(ms) {
        cinemaState.board?.set(ms);
      },
    };
  }
  if (parseUrlBooleanFlag(params.get("autoplay")) === true) {
    cinemaAudio.play().catch((error) => log("cinema autoplay blocked", error.message));
  }
}

// VOICE-AGENT-121: resolve the active persona once per page load and preload its portrait, so
// the badge is ready before the first word instead of decoding an image mid-answer.
const activePersonaReady = loadActivePersona();

// On cold load, play the launch title before handing off to the sample showcase. With
// ?cinema=<slug> (VOICE-AGENT-235) the episode takes the page instead: no splash, no showcase.
const cinemaSlug = cinemaSlugFromUrl();
if (cinemaSlug) {
  void initCinemaMode(cinemaSlug);
} else {
  const splashOver = runLaunchSplash().catch((error) => {
    log("launch splash error", error.message);
    hideLaunchSplash();
    void maybeShowLaunchShowcase();
  });
  // After the splash, which a dialog would cover, and once the personas are known, since the last
  // step offers them (loadActivePersona() never rejects).
  void Promise.all([splashOver, activePersonaReady]).then(offerWelcome);
}
