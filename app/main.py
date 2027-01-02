import asyncio
import contextvars
import json
import logging
import os
import re
import unicodedata
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Literal, NamedTuple
from urllib.parse import quote, unquote, urlencode
from zoneinfo import ZoneInfo

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse, PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

load_dotenv()

ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "static"
# Client log is rotated per Paris day: logs/client-YYYYMMDD.log (dated at write time in
# write_client_log, matching each entry's `ts`, written in LOG_TIMEZONE with its offset,
# VOICE-AGENT-226). Files written before the 1.2.30 restart carry UTC `+00:00` stamps and
# are cut at UTC midnight: a reader must parse the offset of each line, never assume a zone.
CLIENT_LOG_DIR = ROOT.parent / "logs"
# One clock for the T2S stack (DEPLOYMENT-015): every human-read date in Europe/Paris with
# its offset. Never a fixed +02:00, the zone itself, so the offset follows summer time.
LOG_TIMEZONE_NAME = (os.getenv("LOG_TIMEZONE") or "Europe/Paris").strip() or "Europe/Paris"


def _read_app_version() -> str:
    """Single source of truth for the app version: the repo-root ``VERSION`` file.

    Bump it on every app update (see AGENTS.md). One string drives four surfaces:
    the About page, the JS/CSS cache-busting query strings (the ``/`` route swaps the
    ``__APP_VERSION__`` placeholder), every ``logs/client.log`` entry, and the startup
    banner in ``docker logs``. Read once at import, so a bump takes effect on restart
    (which every deploy does). Falls back to ``0.0.0`` if the file is missing.
    """
    try:
        return (ROOT.parent / "VERSION").read_text(encoding="utf-8").strip() or "0.0.0"
    except Exception:
        return "0.0.0"


APP_VERSION = _read_app_version()


# --- Bring your own OpenAI key (VOICE-AGENT-277, FASTAPI-TEXT2SQL-409) -----------------------
# Two deployments of one image. The owner instance (BYOK_REQUIRED unset) pays OpenAI with
# OPENAI_API_KEY from its env file. The public demo (BYOK_REQUIRED=1) reads no key from the
# environment at all: the visitor's key pays every OpenAI call of the request, the Realtime
# session included, and is forwarded to the text2SQL API (header X-OpenAI-Key), which holds no
# key either.
#
# Since 1.19.0 the key travels in an HttpOnly cookie, set by POST /openai-key once OpenAI has
# accepted the key. No script of the page can read an HttpOnly cookie, so a script-injection flaw
# anywhere on the same host cannot steal the key (it could at most make requests that spend it).
# Until 1.18.x the page kept the key in sessionStorage or localStorage, which every script of the
# host can read, and sent it in a header; the page now hands any such stored key to the server
# once and erases it. The browser never needs the key: the voice goes browser to OpenAI, but this
# server opens the Realtime session (/session) and makes every other OpenAI call.
#
# The cookie has the name and format of t2s-front's demo mode (lib/byok.inc.php, cookie
# "t2sopenaikey", the raw key), so the two apps served on one host with one cookie path share a
# single key: typed once, forgotten once.
#
# The key lives in a ContextVar for the duration of one request, never in a global (two
# visitors at once would pay for each other); it is never logged, written or echoed.
BYOK_REQUIRED = os.getenv("BYOK_REQUIRED", "").strip().lower() in {"1", "true", "yes", "on"}
OPENAI_KEY_HEADER = "X-OpenAI-Key"  # to the text2SQL API only; the page no longer sends it
OPENAI_KEY_COOKIE = "t2sopenaikey"
OPENAI_KEY_REMEMBER_SECONDS = 30 * 24 * 3600  # "Remember on this device", as in t2s-front
_OPENAI_KEY_PATTERN = re.compile(r"^[A-Za-z0-9_\-]{20,512}$")
_request_openai_key: contextvars.ContextVar[str] = contextvars.ContextVar("request_openai_key", default="")

# Google (Gemini) and Anthropic (Claude) keys, 2026-12-15. They pay only the text2SQL API's
# model calls (the voice stays on OpenAI Realtime, so the OpenAI key stays required for it).
# Same handling as the OpenAI key: in the demo, HttpOnly cookies set by POST /google-key and
# /anthropic-key once the provider has accepted the key (names shared with t2s-front, which
# writes the same cookies when both apps share a host and the path "/"); on the owner instance,
# GOOGLE_API_KEY and ANTHROPIC_API_KEY from the environment, both optional. The demo never
# reads a key from the environment, for any provider.
EXTRA_KEY_PROVIDERS = ("google", "anthropic")
PROVIDER_KEY_COOKIES = {"openai": OPENAI_KEY_COOKIE, "google": "t2sgooglekey", "anthropic": "t2santhropickey"}
PROVIDER_KEY_ENV = {"openai": "OPENAI_API_KEY", "google": "GOOGLE_API_KEY", "anthropic": "ANTHROPIC_API_KEY"}
_request_extra_keys: contextvars.ContextVar[dict] = contextvars.ContextVar("request_extra_keys", default={})


def _well_formed_openai_key(value: str) -> str:
    strkey = (value or "").strip()
    return strkey if _OPENAI_KEY_PATTERN.match(strkey) else ""


def parse_key_cookie(cookie_header: str, cookie_name: str) -> str:
    """A visitor's key out of a Cookie header, "" when absent or not the shape of a key.

    When the browser holds several cookies of that name (two paths), the first well-formed one
    wins: the most specific path, as on the t2s-front side, unless it is an emptied leftover.
    The three providers' keys share one shape check, the one t2s-front applies too.
    """
    for part in (cookie_header or "").split(";"):
        name, _, value = part.strip().partition("=")
        if name == cookie_name:
            strkey = _well_formed_openai_key(value)
            if strkey:
                return strkey
    return ""


def parse_openai_key_cookie(cookie_header: str) -> str:
    return parse_key_cookie(cookie_header, OPENAI_KEY_COOKIE)


_COOKIE_PATH_PATTERN = re.compile(r"^/[A-Za-z0-9/_.-]*$")


def openai_key_cookie_path(forwarded_prefix: str) -> str:
    """Path of the key cookie: OPENAI_KEY_COOKIE_PATH when set, else the app's public prefix.

    Behind the proxy on a shared host the app lives under a prefix (X-Forwarded-Prefix
    "/voice-demo"), and the cookie stays under it, so it never reaches the other apps of the host.
    On a host of its own the prefix is empty and the path is "/", which is also what lets
    t2s-front's demo pages on that host (with T2S_BYOK_COOKIE_PATH=/) read the same cookie.
    """
    configured = (os.getenv("OPENAI_KEY_COOKIE_PATH") or "").strip()
    if _COOKIE_PATH_PATTERN.match(configured):
        return configured if configured.endswith("/") else configured + "/"
    prefix = (forwarded_prefix or "").strip().rstrip("/")
    if prefix and _COOKIE_PATH_PATTERN.match(prefix):
        return prefix + "/"
    return "/"


# --- Speed per task (2026-11-15) --------------------------------------------------------------
# The Settings screen sets, for each of the four API tasks, normal, fast or ultrafast (OpenAI
# service tiers, FASTAPI-TEXT2SQL-347 and -410). The page keeps the choice in the cookie below,
# "entity_extraction:fast,complex:ultrafast" URL-encoded, which every same-origin call carries;
# the middleware reads it into the context and build_text2sql_request_json() turns it into the
# API's llm_fast_* / llm_ultrafast_* fields. Normal sends nothing, so the default request is
# unchanged. In the demo the visitor pays for it, like the rest.
TASK_SPEED_COOKIE = "t2s_task_speed"
TASK_SPEED_FIELDS = {
    "entity_extraction": ("llm_fast_entity_extraction", "llm_ultrafast_entity_extraction"),
    "text2sql": ("llm_fast_text2sql", "llm_ultrafast_text2sql"),
    "complex": ("llm_fast_complex", "llm_ultrafast_complex"),
    "result_entity": ("llm_fast_result_entity", "llm_ultrafast_result_entity"),
    "vision": ("llm_fast_vision", "llm_ultrafast_vision"),
}
_request_task_speeds: contextvars.ContextVar[dict] = contextvars.ContextVar("request_task_speeds", default={})


def parse_task_speeds(cookie_header: str) -> dict[str, str]:
    """Read the speed cookie out of a Cookie header: {task: "fast" | "ultrafast"}, normal omitted."""
    speeds: dict[str, str] = {}
    for part in (cookie_header or "").split(";"):
        name, _, value = part.strip().partition("=")
        if name != TASK_SPEED_COOKIE:
            continue
        for item in unquote(value).split(","):
            task, _, speed = item.strip().partition(":")
            if task in TASK_SPEED_FIELDS and speed in ("fast", "ultrafast"):
                speeds[task] = speed
    return speeds


def task_speed_fields() -> dict[str, bool]:
    """The llm_fast_* / llm_ultrafast_* fields of the current request, only the true ones."""
    fields: dict[str, bool] = {}
    for task, speed in _request_task_speeds.get().items():
        fast_field, ultrafast_field = TASK_SPEED_FIELDS[task]
        fields[ultrafast_field if speed == "ultrafast" else fast_field] = True
    return fields


# --- Model per task (2026-11-17, provider choice 2026-12-15) ---------------------------------
# The Settings screen picks a model for each API task, and the page keeps the choice in the
# cookie below ("text2sql:gemini-3.8-flash,embeddings:gemini-embedding-2" URL-encoded).
#
# Since 2026-12-15 this app keeps no list of models of its own: the lists, grouped by provider
# (OpenAI, Google, Anthropic) with each provider's default, come from the API's GET /models,
# cached here about five minutes (model_catalogue()). A choice is only possible when the visitor
# (demo) or the environment (owner instance) holds the key of the model's provider; a stored
# choice whose key is gone falls back to the default of the first provider that has a key, in
# the order openai, google, anthropic, the API's own rule, and Settings says so. The search then
# always sends explicit model names, so the API never resolves "default" itself, plus the key
# header of each provider those models need, and only those.
#
# When GET /models is unavailable (an API instance older than the endpoint answers 404), the
# request goes out as before the catalogue existed: no llm_model_* field, no embedding_model,
# and the OpenAI key alone. Keeping a hard-coded copy of the lists as a fallback was rejected:
# it is exactly the copy that drifted from t2s-front and the API before.
TASK_MODEL_COOKIE = "t2s_task_model"
MODEL_TASKS = ("entity_extraction", "text2sql", "complex", "result_entity", "vision", "embeddings")
MODEL_PROVIDERS = ("openai", "google", "anthropic")  # also the order of the default pick
PROVIDER_LABELS = {"openai": "OpenAI", "google": "Google", "anthropic": "Anthropic"}
PROVIDER_KEY_PAGES = {
    "openai": "https://platform.openai.com/api-keys",
    "google": "https://aistudio.google.com/apikey",
    "anthropic": "https://console.anthropic.com/settings/keys",
}
PROVIDER_KEY_HEADERS = {"openai": "X-OpenAI-Key", "google": "X-Google-Key", "anthropic": "X-Anthropic-Key"}
# The API's rule (fastapi-text2sql model_catalogue.provider_of). The bare name "gemma-4" is not
# matched on purpose: the API sends it to OpenRouter with its own key, so no visitor key applies.
_MODEL_PROVIDER_PREFIXES = (
    ("gpt-", "openai"), ("o1", "openai"), ("o3", "openai"), ("o4", "openai"),
    ("chatgpt-", "openai"), ("text-embedding-", "openai"),
    ("gemini-", "google"), ("gemma-4-", "google"),
    ("claude-", "anthropic"),
)
_MODEL_NAME_PATTERN = re.compile(r"^[A-Za-z0-9._-]{1,100}$")
MODEL_CATALOGUE_TTL_SECONDS = 300
# What the two models outside the API catalogue cost, for "What a question costs" in Settings.
# Voice: OpenAI's price per minute (read 2026-12-23), silence included; its lower standby rate
# needs a session configured for it, which this app's are not. Agent: median and
# 10th to 90th percentile of the delegated Responses usage of 83 questions logged on 2026-12-23
# with card pointing off, at gpt-6-sol's list price. A model absent from these tables is shown
# without a figure: a guessed price would look like a measured one.
VOICE_USD_PER_MINUTE = {"gpt-live-1.2": {"active": 0.05}}
AGENT_USD_PER_QUESTION = {"gpt-6-sol": {"typical": 0.023, "low": 0.008, "high": 0.035}}
# An unreachable API is asked again sooner than a 404, which only a redeploy changes.
MODEL_CATALOGUE_ERROR_TTL_SECONDS = 60
_model_catalogue_cache: dict[str, Any] = {"url": "", "until": 0.0, "catalogue": None}
_request_task_models: contextvars.ContextVar[dict] = contextvars.ContextVar("request_task_models", default={})


def provider_of(model: str) -> str:
    """openai, google or anthropic for a model name; "" for a name no rule knows."""
    name = str(model or "").strip().lower()
    for prefix, provider in _MODEL_PROVIDER_PREFIXES:
        if name.startswith(prefix):
            return provider
    return ""


def normalize_model_catalogue(body: Any) -> dict[str, dict] | None:
    """The tasks of a GET /models body, checked: {task: {field, models, defaults}}, or None.

    Only the six known tasks and the three known providers are kept, and a model is kept only in
    the group of the provider its name belongs to, so the key headers derived from a name always
    match the group the visitor picked it from. A default that is not in its own list is
    dropped. None when nothing usable is left (then the app behaves as without the endpoint).
    """
    if not isinstance(body, dict) or not isinstance(body.get("tasks"), dict):
        return None
    tasks: dict[str, dict] = {}
    for task in MODEL_TASKS:
        entry = body["tasks"].get(task)
        if not isinstance(entry, dict):
            continue
        field = str(entry.get("field") or "")
        if not re.fullmatch(r"(llm_model_[a-z0-9_]+|embedding_model)", field):
            continue
        raw_models = entry.get("models") if isinstance(entry.get("models"), dict) else {}
        raw_defaults = entry.get("defaults") if isinstance(entry.get("defaults"), dict) else {}
        models: dict[str, list[str]] = {}
        defaults: dict[str, str] = {}
        for provider in MODEL_PROVIDERS:
            names = [
                str(name) for name in (raw_models.get(provider) or [])
                if isinstance(name, str) and _MODEL_NAME_PATTERN.match(name) and provider_of(name) == provider
            ]
            names = list(dict.fromkeys(names))
            if not names:
                continue
            models[provider] = names
            default = raw_defaults.get(provider)
            if isinstance(default, str) and default in names:
                defaults[provider] = default
        if models:
            # The API's own estimate, in dollars per question (per photo for vision). Absent on
            # an older API, null for a model without a known price: both leave the name out.
            raw_costs = entry.get("estimated_usd") if isinstance(entry.get("estimated_usd"), dict) else {}
            listed = {name for names in models.values() for name in names}
            costs = {
                name: float(cost) for name, cost in raw_costs.items()
                if name in listed and isinstance(cost, (int, float)) and not isinstance(cost, bool)
                and 0 <= cost < 100
            }
            tasks[task] = {"field": field, "models": models, "defaults": defaults, "costs": costs}
    return tasks or None


def filter_catalogue(catalogue: dict[str, dict] | None, providers: set[str] | frozenset[str]) -> dict[str, dict]:
    """The catalogue cut to the providers whose key is present; a task keeps its entry even empty."""
    filtered: dict[str, dict] = {}
    for task, entry in (catalogue or {}).items():
        models = {p: list(names) for p, names in entry["models"].items() if p in providers}
        defaults = {p: name for p, name in entry["defaults"].items() if p in models}
        offered = {name for names in models.values() for name in names}
        costs = {name: cost for name, cost in entry.get("costs", {}).items() if name in offered}
        filtered[task] = {"field": entry["field"], "models": models, "defaults": defaults, "costs": costs}
    return filtered


def default_model_for(entry: dict) -> str:
    """The default of the first provider of the entry, in the order openai, google, anthropic.

    A provider without a declared default gives its first model. "" when the entry has no model
    (the embeddings with only an Anthropic key).
    """
    for provider in MODEL_PROVIDERS:
        names = entry["models"].get(provider)
        if names:
            return entry["defaults"].get(provider) or names[0]
    return ""


def resolve_task_models(
    catalogue: dict[str, dict] | None,
    providers: set[str] | frozenset[str],
    stored: dict[str, str],
) -> dict[str, dict]:
    """The model each task runs with: {task: {field, model, provider, stored, fallback}}.

    ``stored`` is the Settings choice (cookie). It wins when its provider has a key and the
    catalogue lists it for that task; otherwise the task takes default_model_for() on the
    catalogue cut to the available providers, and ``fallback`` is true when a stored choice was
    set aside that way, which is what Settings tells the visitor. ``model`` is "" when no
    available provider serves the task.
    """
    resolved: dict[str, dict] = {}
    for task, entry in filter_catalogue(catalogue, providers).items():
        choice = str(stored.get(task) or "")
        allowed = {name for names in entry["models"].values() for name in names}
        model = choice if choice in allowed else default_model_for(entry)
        resolved[task] = {
            "field": entry["field"],
            "model": model,
            "provider": provider_of(model),
            "stored": choice,
            "fallback": bool(choice) and model != choice,
        }
    return resolved


def model_request_fields(resolved: dict[str, dict]) -> dict[str, str]:
    """The llm_model_* and embedding_model fields of a search, one explicit name per task."""
    return {entry["field"]: entry["model"] for entry in resolved.values() if entry["model"]}


def needed_key_providers(resolved: dict[str, dict], *, with_image: bool) -> set[str]:
    """The providers whose key a search needs: those of its models, vision's only with a picture."""
    return {
        entry["provider"] for task, entry in resolved.items()
        if entry["provider"] and (with_image or task != "vision")
    }


def provider_key_headers(providers: set[str], keys: dict[str, str]) -> dict[str, str]:
    """{header: key} for each of these providers that has a key; nothing for the others."""
    return {
        PROVIDER_KEY_HEADERS[provider]: keys[provider]
        for provider in MODEL_PROVIDERS
        if provider in providers and keys.get(provider)
    }


def parse_task_models(cookie_header: str) -> dict[str, str]:
    """Read the model cookie out of a Cookie header: {task: model name}.

    Only the shape is checked here; whether the name is offered, and whether its key is present,
    is decided per request against the catalogue (resolve_task_models()).
    """
    models: dict[str, str] = {}
    for part in (cookie_header or "").split(";"):
        name, _, value = part.strip().partition("=")
        if name != TASK_MODEL_COOKIE:
            continue
        for item in unquote(value).split(","):
            task, _, model = item.strip().partition(":")
            if task in MODEL_TASKS and _MODEL_NAME_PATTERN.match(model):
                models[task] = model
    return models


async def model_catalogue() -> dict[str, dict] | None:
    """GET /models of the API in service, normalised, cached about five minutes per base URL.

    None when the endpoint is unavailable (404 on an older API, an error, a body of another
    shape). The base URL is part of the cache key because the instance can be switched without
    a restart (VOICE-AGENT-280), and two instances may run different versions.
    """
    base_url = text2sql_base_url()
    now = asyncio.get_running_loop().time()
    cache = _model_catalogue_cache
    if cache["url"] == base_url and now < cache["until"]:
        return cache["catalogue"]
    api_key_name = os.getenv("TEXT2SQL_API_KEY_NAME", "X-API-Key")
    api_key_value = os.getenv("TEXT2SQL_API_KEY_VALUE")
    headers = {api_key_name: api_key_value} if api_key_value else {}
    catalogue = None
    ttl = MODEL_CATALOGUE_TTL_SECONDS
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(f"{base_url}/models", headers=headers)
        if response.status_code == 200:
            catalogue = normalize_model_catalogue(response.json())
        elif response.status_code != 404:
            ttl = MODEL_CATALOGUE_ERROR_TTL_SECONDS
    except (httpx.HTTPError, ValueError):
        ttl = MODEL_CATALOGUE_ERROR_TTL_SECONDS
    cache.update({"url": base_url, "until": now + ttl, "catalogue": catalogue})
    return catalogue


def stored_task_models() -> dict[str, str]:
    """The Settings choices of the current request (model cookie)."""
    return dict(_request_task_models.get())


class _OpenAIKeyContext:
    """Pure ASGI middleware: puts the request's OpenAI key in the context.

    Pure ASGI rather than BaseHTTPMiddleware, so the endpoint runs in this very context and
    asyncio.to_thread / create_task copy it into their workers. In BYOK mode the key comes from
    the visitor's HttpOnly cookie only; otherwise from OPENAI_API_KEY, read per request so a
    recreated container with a new env file needs nothing else.
    """

    def __init__(self, app_):
        self.app = app_

    async def __call__(self, scope, receive, send):
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return
        cookie_header = ""
        for name, value in scope.get("headers") or []:
            if name.decode("latin-1").lower() == "cookie":
                cookie_header = value.decode("latin-1")
                break
        if BYOK_REQUIRED:
            strkey = parse_openai_key_cookie(cookie_header)
            extra_keys = {p: parse_key_cookie(cookie_header, PROVIDER_KEY_COOKIES[p]) for p in EXTRA_KEY_PROVIDERS}
        else:
            strkey = (os.getenv("OPENAI_API_KEY") or "").strip()
            extra_keys = {p: (os.getenv(PROVIDER_KEY_ENV[p]) or "").strip() for p in EXTRA_KEY_PROVIDERS}
        token = _request_openai_key.set(strkey)
        extra_token = _request_extra_keys.set(extra_keys)
        speed_token = _request_task_speeds.set(parse_task_speeds(cookie_header))
        model_token = _request_task_models.set(parse_task_models(cookie_header))
        try:
            await self.app(scope, receive, send)
        finally:
            _request_task_models.reset(model_token)
            _request_task_speeds.reset(speed_token)
            _request_extra_keys.reset(extra_token)
            _request_openai_key.reset(token)




def openai_api_key() -> str:
    """The OpenAI key of the current request ("" when there is none).

    Outside a request (bench/, tools/ scripts that import this module), the owner instance
    falls back to OPENAI_API_KEY; the demo never does.
    """
    strkey = _request_openai_key.get()
    if not strkey and not BYOK_REQUIRED:
        strkey = (os.getenv("OPENAI_API_KEY") or "").strip()
    return strkey


def provider_api_key(provider: str) -> str:
    """The key of one provider for the current request ("" when there is none).

    Outside a request the owner instance falls back to the environment, as openai_api_key()
    does; the demo never does.
    """
    if provider == "openai":
        return openai_api_key()
    strkey = (_request_extra_keys.get() or {}).get(provider, "")
    if not strkey and not BYOK_REQUIRED and provider in PROVIDER_KEY_ENV:
        strkey = (os.getenv(PROVIDER_KEY_ENV[provider]) or "").strip()
    return strkey


def request_provider_keys() -> dict[str, str]:
    """{provider: key} of the current request, only the providers that have one."""
    return {p: k for p in MODEL_PROVIDERS if (k := provider_api_key(p))}


def require_openai_api_key() -> str:
    """The OpenAI key of the current request, or the error the page knows how to handle.

    BYOK mode: 401 with ``error_code: openai_key_required``, which makes the page open the key
    dialog. Owner mode: 500, a deployment error (the env file has no key).
    """
    strkey = openai_api_key()
    if strkey:
        return strkey
    if BYOK_REQUIRED:
        raise HTTPException(status_code=401, detail={
            "error_code": "openai_key_required",
            "error": "This demo runs on your own OpenAI API key: enter it to ask a question.",
        })
    raise HTTPException(status_code=500, detail="OPENAI_API_KEY is not set")


if BYOK_REQUIRED:
    print("[startup] BYOK_REQUIRED=1: every OpenAI call is paid with the visitor's key "
          f"(HttpOnly cookie {OPENAI_KEY_COOKIE}); OPENAI_API_KEY in the environment is ignored.", flush=True)


def _read_lexicons() -> tuple[dict, str]:
    """VOICE-AGENT-126: single source of the vocabulary shared by the voice (app.js) and
    text (main.py) paths -- French markers/phrases, section families, intent stopwords,
    background-topic words. Python reads it here; the browser gets the SAME data via
    window.__LEXICONS__ injected into index.html by the / route. Returns (parsed, raw text)
    so the route injects the exact bytes. Fails loud if missing/invalid: a deploy without
    lexicons.json must not silently lose language detection or deep-dive grounding."""
    raw = (ROOT / "lexicons.json").read_text(encoding="utf-8")
    return json.loads(raw), raw


LEXICONS, LEXICONS_JSON = _read_lexicons()


def _read_ui_texts() -> str:
    """Interface texts, one file per language (app/lang/<code>.json), as the JSON object
    {code: texts} that the / route injects as window.__UI_TEXTS__. A new language is a new file.
    Invalid JSON fails at startup: the deploy script then keeps the previous container, where a
    page with text keys instead of words would go out unnoticed. "<" is escaped because the JSON
    sits in an inline script, which a "</script>" in a text would close."""
    texts = {path.stem: json.loads(path.read_text(encoding="utf-8"))
             for path in sorted((ROOT / "lang").glob("*.json"))}
    if "en" not in texts:
        raise RuntimeError("app/lang/en.json is missing: it is the fallback of every language")
    return json.dumps(texts, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


UI_TEXTS_JSON = _read_ui_texts()


# VOICE-AGENT-103 gave the agent ONE persona file (repo-root ``SOUL.md``), read once at
# import and prepended by both prompt builders. VOICE-AGENT-118 splits that file in two and
# makes the persona half swappable:
#   * ``souls/_core.md``  — the NON-NEGOTIABLE core (factual grounding, staying on subject,
#     the comparison guardrail, grounded recommendations). Injected with EVERY persona.
#   * the persona layer   — character only. ``SOUL.md`` at the repo root is the ``default``
#     persona; ``souls/<slug>.md`` are the alternates, selected per request.
# Splitting them is what makes alternates safe: without it, every new persona file would have
# to restate the grounding rules (and drift), or silently drop them.
SOULS_DIR = ROOT.parent / "souls"
SOUL_CORE_FILE = "_core.md"
DEFAULT_SOUL_SLUG = "default"
# Slugs are the ONLY thing a request controls, and they are matched against already-loaded
# personas — a path is never built from user input.
SOUL_SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")
DEFAULT_SOUL_BREVITY = "concise"
# The one dial a persona file may turn: it overrides the per-surface length delta that used to
# be hardcoded in both builders ("Keep spoken answers concise" / "You reply as concise text").
# Without it an expansive persona (the VOICE-AGENT-118 barge-in test) could never speak.
SPOKEN_LENGTH_DIRECTIVES = {
    "concise": "Keep spoken answers concise.",
    "expansive": (
        "Speak at length: develop your answers over several sentences, and expect to be "
        "interrupted rather than cutting yourself short."
    ),
}
TEXT_LENGTH_DIRECTIVES = {
    "concise": "You reply as concise text.",
    "expansive": "You reply as text, and you may run several sentences.",
}
# Dropped for an expansive persona, kept verbatim for every other one.
TEXT_SUBTITLE_BREVITY = (
    "Keep the response short enough to be readable as subtitles unless the user explicitly "
    "asks for detail. "
)


class Soul(NamedTuple):
    """One loaded persona: its slug, its display label, its length dial, the Realtime voice it
    speaks with, and its injectable prose.

    ``voice`` is stored as declared and validated at request time, not here: ``REALTIME_VOICES``
    is defined further down the module, after these loaders have already run at import.
    """

    slug: str
    label: str
    brevity: str
    voice: str
    prose: str
    owner_only: bool = False
    language: str = "en"


def _split_soul_file(raw: str) -> tuple[dict[str, str], str]:
    """Split a soul file into its optional ``---`` front matter and its injectable prose.

    Front matter is flat ``key: value`` lines (no nesting, no lists), parsed here rather than
    with a YAML dependency — and, crucially, NEVER injected: without this step the ``---``
    block would land verbatim in the model's instructions. HTML comments and markdown headings
    are dropped and inner whitespace collapsed, so a file can be human-formatted while the
    injected text is exactly the prose.
    """
    meta: dict[str, str] = {}
    text = raw.lstrip("﻿").lstrip()
    # Comments FIRST: every soul file opens with an HTML comment explaining itself, so the
    # front matter is almost never the literal first byte. Looking for `---` before stripping
    # comments would miss it and inject `name:` / `brevity:` straight into the prompt.
    text = re.sub(r"<!--.*?-->", " ", text, flags=re.DOTALL).lstrip()
    if text.startswith("---"):
        lines = text.splitlines()
        closing = next((i for i in range(1, len(lines)) if lines[i].strip() == "---"), None)
        if closing is not None:
            for line in lines[1:closing]:
                key, delim, value = line.partition(":")
                if delim and key.strip():
                    meta[key.strip().lower()] = value.strip()
            text = "\n".join(lines[closing + 1:])
    body = "\n".join(
        line
        for line in text.splitlines()
        # Headings and any leftover rule line are structure for the human reader, not prose.
        if not line.lstrip().startswith("#") and line.strip() != "---"
    )
    return meta, re.sub(r"\s+", " ", body).strip()


def _read_soul(path: Path, slug: str) -> Soul | None:
    """Load one soul file, or ``None`` if it is missing or has no prose (a missing file must
    degrade, never crash — same contract as ``VERSION``)."""
    try:
        raw = path.read_text(encoding="utf-8")
    except Exception:
        return None
    meta, prose = _split_soul_file(raw)
    if not prose:
        return None
    brevity = meta.get("brevity", DEFAULT_SOUL_BREVITY).strip().lower()
    if brevity not in SPOKEN_LENGTH_DIRECTIVES:
        brevity = DEFAULT_SOUL_BREVITY
    return Soul(
        slug=slug,
        label=meta.get("name") or slug,
        brevity=brevity,
        voice=meta.get("voice", "").strip().lower(),
        prose=prose,
        owner_only=meta.get("visibility", "").strip().lower() == "owner",
        # The language this character speaks by default; the page offers a persona of the caller's
        # own language. SOUL.md declares none (its bytes are pinned by a test), hence "en".
        language=meta.get("language", "").strip().lower() or "en",
    )


def _read_agent_souls() -> dict[str, Soul]:
    """Every persona this build can serve: ``default`` (repo-root ``SOUL.md``) plus each
    ``souls/<slug>.md``. Loaded once at import, like ``VERSION`` and the persona before it, so
    selection at request time is a dict lookup and never a filesystem read. ``_core.md`` is
    skipped here: its leading underscore fails ``SOUL_SLUG_RE``, so it can never be selected
    as a persona. A file with ``visibility: owner`` is skipped where visitors pay with their own
    key (``BYOK_REQUIRED``): a persona under test can be committed without reaching the demo.
    """
    souls: dict[str, Soul] = {}
    default = _read_soul(ROOT.parent / "SOUL.md", DEFAULT_SOUL_SLUG)
    if default:
        souls[DEFAULT_SOUL_SLUG] = default
    try:
        candidates = sorted(SOULS_DIR.glob("*.md"))
    except Exception:
        candidates = []
    for path in candidates:
        slug = path.stem.strip().lower()
        if slug in souls or not SOUL_SLUG_RE.match(slug):
            continue
        soul = _read_soul(path, slug)
        if soul and not (soul.owner_only and BYOK_REQUIRED):
            souls[slug] = soul
    return souls


AGENT_SOUL_CORE_SOUL = _read_soul(SOULS_DIR / SOUL_CORE_FILE, "core")
AGENT_SOUL_CORE = AGENT_SOUL_CORE_SOUL.prose if AGENT_SOUL_CORE_SOUL else ""
AGENT_SOULS = _read_agent_souls()
FALLBACK_SOUL = Soul(DEFAULT_SOUL_SLUG, DEFAULT_SOUL_SLUG, DEFAULT_SOUL_BREVITY, "", "")


def resolve_soul(value: Any = None) -> Soul:
    """Pick the persona for one request: an explicit slug (``?soul=`` on the voice path, the
    ``soul`` payload field on the text path), else the ``AGENT_SOUL`` env default, else
    ``default``. An unknown or malformed slug falls back silently instead of erroring: a bad
    URL must never cost a session.
    """
    for candidate in (value, os.getenv("AGENT_SOUL")):
        slug = str(candidate or "").strip().lower()
        if slug and SOUL_SLUG_RE.match(slug) and slug in AGENT_SOULS:
            return AGENT_SOULS[slug]
    return AGENT_SOULS.get(DEFAULT_SOUL_SLUG) or FALLBACK_SOUL


def request_soul(request: Request) -> Soul:
    return resolve_soul(request.query_params.get("soul") or request.query_params.get("soul_slug"))


def request_voice(request: Request, soul: Soul | None = None) -> str:
    """The Realtime voice for one session, in order of precedence (VOICE-AGENT-118):

    1. ``?voice=<name>`` — an explicit choice always wins, so a voice can be A/B'd on a persona.
    2. the persona's own ``voice:`` — the character owns its voice: a face, a prose and a timbre
       are one artifact, and the pairing must not depend on what a `.env` says.
    3. ``AGENT_VOICE`` — the deployment default, for personas that declare no voice.
    4. the built-in default.

    Deliberately asymmetric with ``agent_voice()``: a bad **env** value is a misconfiguration
    and still raises, but a bad **URL** or a bad persona declaration falls back instead of
    costing the user a session.
    """
    override = str(request.query_params.get("voice") or "").strip().lower()
    if override in SUPPORTED_VOICES:
        return override
    if soul and soul.voice in SUPPORTED_VOICES:
        return soul.voice
    return agent_voice()


def soul_instructions(soul: Soul) -> str:
    """What actually reaches the model: the persona (who you are) then the core (what never
    bends), in that order. The core comes last so it has the final word on any tension with
    the character above it.
    """
    return " ".join(part for part in (soul.prose, AGENT_SOUL_CORE) if part)

# VOICE-AGENT-258. Only the alternatives listed here opt in. The default (and
# unrecognised/custom slugs) retains the historical prompt strings byte for byte.
# Character stays in the soul files; operational length and rendering live here.
PERSONA_RESPONSE_LENGTHS = {
    "video-store": {"answer": "three to five", "brief": "three to five", "deep": "six to nine"},
    "scholar": {"answer": "four to seven", "brief": "four to seven", "deep": "eight to twelve"},
    "chatterbox": {"answer": "twelve to eighteen", "brief": "eight to twelve", "deep": "sixteen to twenty-four"},
    "french-brise": {"answer": "three to five", "brief": "three to five", "deep": "six to nine"},
    "french-sillage": {"answer": "three to five", "brief": "three to five", "deep": "six to nine"},
}


# A specialist's field, applied to the search itself. The persona prose is not enough: the search
# tool demands the question verbatim, so on 2026-12-24 "Quelles sont les meilleures comédies des
# années 60 ?" was sent as is and the screen showed Dr. Strangelove while the voice recommended
# PlayTime. This is the one allowed exception to the verbatim rule, and only for these personas.
FRENCH_CINEMA_SEARCH_SCOPE = (
    "French-language field, the only exception to sending the question VERBATIM to "
    "query_text2sql: when the user asks for a choice, list or ranking of movies or series and "
    "names no country, no language, no person, no title, no company and no collection, send "
    "their words with the French-language restriction added right after the kind of work, and "
    "change nothing else. \"Quelles sont les meilleures comédies des années 60 ?\" is sent as "
    "\"Quelles sont les meilleures comédies en langue française des années 60 ?\"; \"best "
    "thrillers of the 1970s\" as \"best French-language thrillers of the 1970s\". In every other "
    "case, and when the user asks for films from anywhere, send the question VERBATIM."
)
PERSONA_SEARCH_SCOPES = {
    "french-brise": FRENCH_CINEMA_SEARCH_SCOPE,
    "french-sillage": FRENCH_CINEMA_SEARCH_SCOPE,
}


def persona_length_instructions(soul: Soul, *, spoken: bool) -> str:
    policy = PERSONA_RESPONSE_LENGTHS.get(soul.slug)
    if policy is None:
        return (SPOKEN_LENGTH_DIRECTIVES if spoken else TEXT_LENGTH_DIRECTIVES)[soul.brevity]
    medium = "spoken prose" if spoken else "plain text"
    return (
        f"Reply in {medium}. On an open-ended question, usually develop {policy['answer']} "
        "sentences when there is enough useful material. A narrow factual question or "
        "confirmation needs only a direct answer. An explicit request for brevity takes "
        "precedence over the usual length; an explicit request for detail may go further. "
        "These are targets, not quotas: stop earlier when the material is thin."
    )


def persona_verbose_instructions(soul: Soul) -> str:
    if soul.slug not in PERSONA_RESPONSE_LENGTHS:
        return VERBOSE_DETAIL_INSTRUCTIONS
    return VERBOSE_DETAIL_INSTRUCTIONS.replace(
        "Default to concise answers.", "Use the selected persona's usual answer length."
    ).replace("return to concise answers", "return to the selected persona's usual answer length")


def persona_screen_result_instructions(soul: Soul) -> str:
    if soul.slug not in PERSONA_RESPONSE_LENGTHS:
        return TEXT_RESULT_ON_SCREEN_INSTRUCTIONS
    return (
        "The screen already shows every result row (cards, a ranking or a table) with its values. "
        "Never repeat the rows as a list or a table and never write markdown (no table, no bullet "
        "list, no heading, no asterisks). For a request to display a list, orient the user with "
        "the count shown, the order, and the useful extreme value; add a relevant observation "
        "in your own style only when it helps. Do not pad a list summary to meet a length target. "
        "This list-orientation rule does not limit an explanatory question about a record: "
        "develop that answer in the selected persona's usual style and length."
    )


def persona_summary_line_instructions(soul: Soul) -> str:
    if soul.slug not in PERSONA_RESPONSE_LENGTHS:
        return SUMMARY_LINE_INSTRUCTIONS
    return SUMMARY_LINE_INSTRUCTIONS.replace(
        "You may join it to a short sentence of your own.",
        "You may follow it with a relevant observation in your own style when the returned "
        "facts support one. A simple list needs only orientation; do not pad it to meet an "
        "answer-length target. For an explanatory follow-up, use your normal response length.",
    )


def persona_composer_instructions(soul: Soul, surface: str, ui_language: str) -> str:
    template = BRIEF_INSTRUCTIONS if surface == "brief" else DEEP_ANSWER_INSTRUCTIONS
    policy = PERSONA_RESPONSE_LENGTHS.get(soul.slug)
    if policy is not None:
        historical = "four to six" if surface == "brief" else "six to ten"
        template = template.replace(historical, policy[surface], 1)
    instructions = template.format(language="French" if ui_language == "fr" else "English")
    if policy is not None:
        instructions += (
            " An explicit request for brevity takes precedence over the usual length. "
            "A narrow factual question needs only a direct answer; do not add commentary "
            "just to meet the sentence target."
        )
    return instructions


# Startup banner so `docker logs -f voice-agent` shows the running version.
print(f"[voice-agent] version {APP_VERSION}", flush=True)
REALTIME_VOICES = {
    "alloy",
    "ash",
    "ballad",
    "coral",
    "echo",
    "sage",
    "shimmer",
    "verse",
    "marin",
    "cedar",
}
# GPT Live's own voices (the "Voice options" table of OpenAI's Live conversations guide, read
# 2026-12-23): recorded from real speakers ("Natural") except quartz, beacon, delta and cinder
# ("Generated"). They exist only on Live, not on the Realtime API the bench still drives, so a
# persona that declares one cannot be benched; `?voice=` tries one without touching a persona.
# English: pearl, quartz, ripple (Australian), halo, vesper (British), aabha (Indian), willow,
# stone (Irish), gleam, meridian (North American), beacon (Filipino), delta, cinder (Southern
# U.S.); French: brise (feminine), sillage (masculine).
LIVE_ONLY_VOICES = {
    "yomna", "nader", "pearl", "quartz", "ripple", "halo", "vesper", "aabha", "willow",
    "stone", "gleam", "meridian", "bossa", "tempo", "beacon", "delta", "cinder", "calandria",
    "compas", "hornero", "luciernaga", "destello", "senda", "lino", "nuri", "juni", "flitz",
    "brise", "sillage", "nira", "harema", "shida", "noeul", "sandeul", "bailin", "tanyang",
    "yaz", "orkun",
}
SUPPORTED_VOICES = REALTIME_VOICES | LIVE_ONLY_VOICES
DEFAULT_REALTIME_VOICE = "ash"
DEFAULT_REALTIME_MODEL = "gpt-realtime-2.1"
DEFAULT_LIVE_MODEL = "gpt-live-1.2"
# LLM-TASKS-009: gpt-4o-transcribe is shut off by OpenAI on 2027-02-26. gpt-transcribe serves
# both paths (the Realtime session block and the /audio/transcriptions file endpoint), which
# gpt-live-transcribe does not: it is offered on Realtime transcription only.
DEFAULT_TRANSCRIPTION_MODEL = "gpt-transcribe"

# Models older than gpt-transcribe reject the `keywords` and `languages` fields with a 400
# (measured 2026-10-02 on gpt-4o-transcribe). Pointing OPENAI_TRANSCRIPTION_MODEL back at one
# of them restores the pre-009 request shape: the whole vocabulary inside the prompt.
_LEGACY_TRANSCRIPTION_PREFIXES = ("gpt-4o", "whisper")


def transcription_model() -> str:
    """The speech-to-text model, read from OPENAI_TRANSCRIPTION_MODEL on every call.

    LLM-TASKS-007: the Realtime session block used the constant directly and ignored the env
    var that the /transcribe endpoint honoured, so a test of another transcription model
    silently covered only the dictation path. Both paths now go through this function.
    """
    return (
        os.getenv("OPENAI_TRANSCRIPTION_MODEL", DEFAULT_TRANSCRIPTION_MODEL).strip()
        or DEFAULT_TRANSCRIPTION_MODEL
    )


def transcription_takes_hints(model: str) -> bool:
    """True when the model accepts the `keywords` and `languages` fields (LLM-TASKS-009)."""
    return not model.startswith(_LEGACY_TRANSCRIPTION_PREFIXES)

# VOICE-AGENT-102. The session used to pin transcription to English. Speaking French to a
# transcriber locked on "en" does not degrade gracefully: it returns a fluent, plausible,
# wrong English-shaped sentence ("Le Ciel qui appartient a la Britannia" for "les films qui
# appartiennent a la Criterion Collection", measured 2026-08-02). Empty means auto-detect,
# which is the default because a demo mixes languages inside one session and must not need a
# gesture between two turns. The variable stays as the way back: if auto-detection turns out
# to mangle short English turns, pin it to "en" without touching code or shipping a build.
REALTIME_TRANSCRIPTION_LANGUAGE = (os.getenv("REALTIME_TRANSCRIPTION_LANGUAGE") or "").strip()

# LLM-TASKS-009. gpt-transcribe takes a list of expected languages, a hint and not a lock: it
# keeps auto-detection between them, which is what VOICE-AGENT-102 needed. On the 2026-10-02
# bench it also stopped one short English turn from coming back in Cyrillic. Comma-separated
# ISO-639-1 codes; empty sends no hint. A pinned REALTIME_TRANSCRIPTION_LANGUAGE wins on the
# Realtime path, since the API refuses `language` and `languages` together.
TRANSCRIPTION_LANGUAGES = tuple(
    code.strip()
    for code in (os.getenv("TRANSCRIPTION_LANGUAGES", "en,fr") or "").split(",")
    if code.strip()
)

# VOICE-AGENT-128. A generic language model hears "back surface" for "box office" and "the
# titan song list" for "Sight and Sound": 4 turns lost out of 12 in one rehearsal, and twice
# the agent then INVENTED a proper noun from the garbage and queried it (VOICE-AGENT-150).
# The transcription `prompt` field is the documented place to bias the decoder toward the
# vocabulary it is about to hear. The lists live in lexicons.json (VOICE-AGENT-126), never
# here, so a shoot's proper nouns can be updated without a code change.
ASR_PROMPT_INTRO = tuple(LEXICONS["asr_prompt_intro"])
ASR_DOMAIN_TERMS = tuple(LEXICONS["asr_domain_terms"])
ASR_PROPER_NOUNS = tuple(LEXICONS["asr_proper_nouns"])


def transcription_prompt(model: str | None = None) -> str:
    """Domain bias handed to the speech-to-text step (VOICE-AGENT-128).

    LLM-TASKS-009: on a model that takes hints, the prompt is the framing alone and the
    vocabulary travels in `keywords` (transcription_keywords()). Measured on 2026-10-02 over
    111 clips cut from the recorded videos: framing + keywords + languages gave the lowest
    word error rate (5.4 %, against 5.5 % with the list in the prompt and 6.0 % with no list)
    and kept "Jeanne Dielman" and "Grand Illusion", which the bare model missed. A legacy
    model gets the original shape below.

    A short framing, then the vocabulary. The framing used to carry a French sentence, so
    that removing the language lock (VOICE-AGENT-102) would not be undone by an English-only
    prompt. Measured on the 2026-08-04 recording session, that reasoning was wrong in a way
    worth remembering: a prompt is a text SAMPLE, not an instruction, so a French sample made
    a French output plausible for English audio and the transcriber started TRANSLATING.
    "Ok, show me the movies in the Criterion Collection" came back as "Ok, montre-moi les
    films de la collection Criterion", twice. The framing is now language-neutral and says so
    in as many words; the proper nouns do the domain work by themselves, being spelled the
    same in both languages.
    """
    if transcription_takes_hints(model or transcription_model()):
        return " ".join(ASR_PROMPT_INTRO)
    return " ".join(ASR_PROMPT_INTRO) + " " + ", ".join(ASR_DOMAIN_TERMS + ASR_PROPER_NOUNS) + "."


def transcription_keywords() -> list[str]:
    """The vocabulary as `keywords` items: one line each, without `<` or `>` (API rule)."""
    keywords = []
    for term in ASR_DOMAIN_TERMS + ASR_PROPER_NOUNS:
        cleaned = re.sub(r"[<>\r\n]+", " ", term).strip()
        if cleaned:
            keywords.append(cleaned)
    return keywords


# VOICE-AGENT-167. Handed silence, the transcriber returns the prompt above as its
# transcription. Observed twice on the video #5 rehearsal (client-20260826.log), byte-identical
# to transcription_prompt(). The Realtime path is guarded in app.js; this is the same guard for
# the dictation upload, which carries the same prompt and so has the same failure.
_ASR_ECHO_MIN_TERMS = 5


def _asr_echo_key(value: str) -> str:
    """Fold to the comparison form used on both sides: lowercase, alphanumerics, single spaces."""
    return re.sub(r"[^a-z0-9]+", " ", str(value or "").lower()).strip()


ASR_VOCABULARY_KEYS = frozenset(
    key for key in (_asr_echo_key(t) for t in ASR_DOMAIN_TERMS + ASR_PROPER_NOUNS) if key
)
# Built from the lists and not from transcription_prompt(), exactly as app.js does, so the
# guard still knows the whole vocabulary when the prompt carries only the framing
# (LLM-TASKS-009). A keyword list coming back on silence is caught by the list-shape rule.
ASR_PROMPT_ECHO_TEXT = _asr_echo_key(" ".join(ASR_PROMPT_INTRO + ASR_DOMAIN_TERMS + ASR_PROPER_NOUNS))


def is_asr_prompt_echo(value: str) -> bool:
    """True when a transcription is the bias prompt coming back rather than speech.

    Two narrow rules, both needing five vocabulary terms so no real sentence trips them: an
    echo of the prompt string (whole or cut short by the decoder), and the comma-separated
    list shape a person does not speak. Mirrors ``isAsrPromptEcho`` in app.js; both read the
    lists from lexicons.json (VOICE-AGENT-126), never a copy.
    """
    normalized = _asr_echo_key(value)
    if not normalized or not ASR_VOCABULARY_KEYS:
        return False
    segments = [seg for seg in (_asr_echo_key(part) for part in str(value).split(",")) if seg]
    known = sum(1 for seg in segments if seg in ASR_VOCABULARY_KEYS)
    if known >= _ASR_ECHO_MIN_TERMS and normalized in ASR_PROMPT_ECHO_TEXT:
        return True
    if len(segments) >= _ASR_ECHO_MIN_TERMS and known >= -(-len(segments) * 8 // 10):
        return True
    # Rule 3 (VOICE-AGENT-200), twin of isAsrVocabularyRun in app.js: a short run of the
    # vocabulary in list order, no comma, no other word ("Box office gross.", 2026-10-05).
    if _is_asr_vocabulary_run(normalized):
        return True
    return False


_ASR_VOCABULARY_RUN_KEYS = [key for key in (_asr_echo_key(t) for t in ASR_DOMAIN_TERMS + ASR_PROPER_NOUNS) if key]
_ASR_ECHO_RUN_MIN_TERMS = 2


def _is_asr_vocabulary_run(normalized: str) -> bool:
    """True when the text is two or more consecutive vocabulary terms, in list order, and nothing else."""
    keys = _ASR_VOCABULARY_RUN_KEYS
    for start in range(len(keys)):
        run, end = keys[start], start
        while len(run) < len(normalized) and end + 1 < len(keys):
            end += 1
            run = f"{run} {keys[end]}"
        if run == normalized and end - start + 1 >= _ASR_ECHO_RUN_MIN_TERMS:
            return True
    return False


def realtime_transcription_config() -> dict[str, Any]:
    """The `audio.input.transcription` block of the Realtime session.

    `language` is omitted entirely when REALTIME_TRANSCRIPTION_LANGUAGE is empty: the API
    treats an absent key as auto-detect, and sending an empty string is not the same thing.
    """
    model = transcription_model()
    config: dict[str, Any] = {
        "model": model,
        "prompt": transcription_prompt(model),
    }
    if transcription_takes_hints(model):
        config["keywords"] = transcription_keywords()
    if REALTIME_TRANSCRIPTION_LANGUAGE:
        config["language"] = REALTIME_TRANSCRIPTION_LANGUAGE
    elif transcription_takes_hints(model) and TRANSCRIPTION_LANGUAGES:
        config["languages"] = list(TRANSCRIPTION_LANGUAGES)
    return config


def _log_soul_startup() -> None:
    """Second startup line: which character this container actually answers as (VOICE-AGENT-118).

    Lives here, after ``REALTIME_VOICES``, because it resolves the effective voice and the soul
    loaders run earlier in the module.

    It exists for three failure modes that are otherwise silent:
    * a typo in ``AGENT_SOUL`` — a persona slug falls back rather than raising (a bad URL must
      not cost a session), so an unknown *env* value would go unnoticed without this warning;
    * a missing ``souls/_core.md`` — the loaders degrade to an empty string, which would ship an
      agent with no grounding rules at all (exactly what the Dockerfile was about to do);
    * the voice precedence — a persona's own ``voice:`` beats ``AGENT_VOICE``, so editing the
      env can look like it does nothing. Printing the resolved pair settles it at a glance.
    """
    declared = str(os.getenv("AGENT_SOUL") or "").strip().lower()
    if declared and declared not in AGENT_SOULS:
        print(
            f"[voice-agent] WARNING: AGENT_SOUL={declared!r} is not a known persona, "
            f"falling back to {DEFAULT_SOUL_SLUG!r}. Known: {', '.join(sorted(AGENT_SOULS))}",
            flush=True,
        )
    active = resolve_soul()
    if active.voice in SUPPORTED_VOICES:
        voice, source = active.voice, "persona"
    else:
        env_voice = str(os.getenv("AGENT_VOICE") or "").strip().lower()
        if env_voice in SUPPORTED_VOICES:
            voice, source = env_voice, "AGENT_VOICE"
        else:
            voice, source = DEFAULT_REALTIME_VOICE, "built-in default"
    print(
        f"[voice-agent] persona {active.slug!r}, voice {voice!r} (from {source}), "
        f"{len(AGENT_SOULS)} loaded, core {'ok' if AGENT_SOUL_CORE else 'MISSING'}",
        flush=True,
    )


_log_soul_startup()
STRUCTURED_CARD_FOCUS_TOOL = "focus_result_card"
BOOLEAN_TRUE_VALUES = {"1", "true", "yes", "on"}
BOOLEAN_FALSE_VALUES = {"0", "false", "no", "off"}
DEFAULT_WIKIPEDIA_MAX_SECTIONS = 4
DEFAULT_WIKIPEDIA_MAX_CHARS = 1200
VERBOSE_WIKIPEDIA_MAX_SECTIONS = 10
VERBOSE_WIKIPEDIA_MAX_CHARS = 3000
VERBOSE_DETAIL_TRIGGER_PHRASES = (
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
)
GENERIC_VERBOSE_DETAIL_PATTERNS = (
    r"^(?:please\s+)?(?:tell me more|more details?|in detail|the full story|full story|go deeper|elaborate)(?:\s+please)?[.!?]*$",
    r"^(?:can you\s+)?(?:tell me more|go deeper|elaborate)(?:\s+on (?:it|this|that|this one|that one))?(?:\s+please)?[.!?]*$",
    r"^(?:peux tu\s+)?(?:dis m en plus|raconte m en plus|plus de details?|en detail|histoire complete)(?:\s+sur (?:ca|cela|ceci|lui|elle))?(?:\s+s il te plait)?[.!?]*$",
)
# VOICE-AGENT-104. A rich background question about the entity already on screen
# ("how was the production done", "the release and reception") must pull that entity's
# verbose wikipedia_content into context, exactly like a terse "tell me more". The
# anchored GENERIC_VERBOSE_DETAIL_PATTERNS only fire on a short whole-message phrase, so a
# long, specific question falls through and the model answers from the barebones
# forced-search shell — and even claims the background is absent (Backrooms 2026,
# 2026-07-17). These markers cover four SAFE background dimensions only: production,
# release, reception, writing. Deliberately NARROW for now — no broad "story"/"plot"
# (too many false positives), no cast/actors (that routing is VOICE-AGENT-044). Widen
# later if recall proves too low. Matched as whole tokens (single words) or substrings
# (multi-word phrases) against normalized_intent_text (diacritics folded, lowercased).
BACKGROUND_DETAIL_TOPIC_WORDS = frozenset(LEXICONS["background_detail_topic_words"])  # VOICE-AGENT-126: from lexicons.json
BACKGROUND_DETAIL_TOPIC_PHRASES = tuple(LEXICONS["background_detail_topic_phrases"])  # VOICE-AGENT-126: from lexicons.json
FRENCH_MARKERS = frozenset(LEXICONS["french_markers"])  # VOICE-AGENT-126: from lexicons.json
FRENCH_PHRASES = tuple(LEXICONS["french_phrases"])  # VOICE-AGENT-126: from lexicons.json
WORD_RE = re.compile(r"[a-z']+")
MAX_TRANSCRIPTION_AUDIO_BYTES = 25 * 1024 * 1024
# VOICE-AGENT-158. Mirrors the upstream MAX_UPLOAD_IMAGE_BYTES default (FASTAPI-TEXT2SQL-275):
# refusing here saves a 25 MB round trip only to collect the API's 413. The browser resizes to
# ~1024 px / JPEG q0.8 before depositing, so a real capture lands three orders of magnitude
# below this; the ceiling exists for a file picked straight out of a photo library.
MAX_VISION_IMAGE_BYTES = 25 * 1024 * 1024
TRANSCRIPTION_MIME_EXTENSIONS = {
    "audio/mp3": "mp3",
    "audio/mpeg": "mp3",
    "audio/mp4": "mp4",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/webm": "webm",
    "audio/x-wav": "wav",
    "application/ogg": "ogg",
    "video/webm": "webm",
}

# VOICE-AGENT-115: the browser POSTs /client-log several times per turn, so uvicorn's access
# log drowns everything useful ("POST /client-log HTTP/1.1 200 OK" x hundreds in `docker logs`).
# Filter these high-frequency, low-signal endpoints out of the ACCESS log only -- the log file
# they carry (client-YYYYMMDD.log) is untouched, and errors on these routes still surface because
# uvicorn.error is a separate logger. uvicorn formats access records with
# record.args = (client_addr, method, path, http_version, status_code); we match on the path.
class _AccessLogPathFilter(logging.Filter):
    def __init__(self, muted_paths: tuple[str, ...]) -> None:
        super().__init__()
        self._muted_paths = muted_paths

    def filter(self, record: logging.LogRecord) -> bool:
        args = record.args
        if isinstance(args, tuple) and len(args) >= 3:
            path = str(args[2]).split("?", 1)[0]
            if path in self._muted_paths:
                return False
        return True


logging.getLogger("uvicorn.access").addFilter(_AccessLogPathFilter(("/client-log", "/health")))

app = FastAPI(title="Minimal Realtime WebRTC Voice Agent")
app.add_middleware(_OpenAIKeyContext)  # VOICE-AGENT-277


@app.get("/static", include_in_schema=False)
@app.get("/static/", include_in_schema=False)
async def static_root_redirect() -> RedirectResponse:
    return RedirectResponse(url="../", status_code=307)


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# VOICE-AGENT-235: the cinema folder (scenarios, and the assets built by
# tools/build-cinema-assets.py) is served when present. It lives beside `app`, not inside it,
# because the frames and audio are built, not committed, and the Docker image does not carry
# them: without the folder the mount is simply absent and `?cinema=` reports the missing build.
CINEMA_DIR = ROOT.parent / "cinema"
if CINEMA_DIR.is_dir():
    app.mount("/cinema", StaticFiles(directory=CINEMA_DIR), name="cinema")


class Text2SqlRequest(BaseModel):
    query: str
    ui_language: str | None = None
    page: int = 1
    question_hashed: str | None = None
    # VOICE-AGENT-158: the bare filename returned by POST /uploads/vision, never bytes. The
    # picture-based search is the same endpoint with one more string field, which is why a
    # search request stays JSON and there is nothing to branch on here.
    image_ref: str | None = None


class TextChatRequest(BaseModel):
    message: str
    context: list[dict[str, Any]] = Field(default_factory=list)
    # VOICE-AGENT-118: persona slug for this turn (see resolve_soul). Optional and
    # self-healing — an unknown slug falls back to the default rather than failing the turn.
    soul: str | None = None
    # VOICE-AGENT-158: the image this typed turn asks about, as the reference the browser got
    # back from /tool/vision-upload. A turn may legitimately carry an image and NO message.
    image_ref: str | None = None
    # The language the results are shown in, chosen by the page (setting, else the conversation).
    # Absent: read from the message, which takes a bare title ("Breaking Bad") for English.
    ui_language: str | None = None


class BriefRequest(BaseModel):
    # VOICE-AGENT-195: the record whose page carries the "Brief me" button, as the detail tool
    # and arguments the browser already used to paint that page.
    tool_name: str
    args: dict[str, Any] = Field(default_factory=dict)
    ui_language: str | None = None
    soul: str | None = None


class AgentAboutRequest(BaseModel):
    question: str
    topics: list[str] = Field(default_factory=list)
    soul: str | None = None
    ui_language: str | None = None


class DeepAnswerRequest(BaseModel):
    # VOICE-AGENT-197: a deep-dive voice question, answered here from the full detail so the long
    # material never has to cross the WebRTC data channel. `context` is the last few turns, only
    # there to resolve what "and the directors?" refers to.
    tool_name: str
    args: dict[str, Any] = Field(default_factory=dict)
    question: str
    context: list[str] = Field(default_factory=list)
    ui_language: str | None = None
    soul: str | None = None


class ClientLogRequest(BaseModel):
    level: str = "info"
    event: str
    data: dict[str, Any] | None = None


class FeedbackRequest(BaseModel):
    # VOICE-AGENT-261: a thumbs up or down on one text2sql search result, with an optional
    # comment, forwarded to the API's POST /feedback (FASTAPI-TEXT2SQL-061). The context fields
    # are copied by the browser from the search response it painted (`output.upstream`), so the
    # API can tie the verdict to its cache row and request. The limits mirror the API's own
    # (comment 2000, question 4000): a refusal here is cheaper than a round trip for a 422.
    # `client` is not accepted from the browser: the route fixes it to "voice-agent".
    rating: Literal[1, -1]
    comment: str | None = Field(default=None, max_length=2000)
    question: str = Field(min_length=1, max_length=4000)
    question_hashed: str | None = Field(default=None, max_length=200)
    request_id: str | None = Field(default=None, max_length=200)
    api_version: str | None = Field(default=None, max_length=100)
    sql_query: str | None = Field(default=None, max_length=50000)
    result_entity: str | None = Field(default=None, max_length=200)
    ui_language: str | None = Field(default=None, max_length=20)


DETAIL_ENTITY_CONFIG = {
    "movie": {
        "tool_name": "get_movie_detail",
        "path": "movies",
        "id_name": "ID_MOVIE",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a movie by TMDb ID_MOVIE, including plot, "
            "IMDb/Wikidata IDs, ratings, technical flags, technicals, cast, "
            "crew, genre codes, companies, production countries, spoken "
            "languages, topics, lists, collections, movements, awards, "
            "nominations, posters, backdrops, and based_on: the works it is adapted from "
            "(novel, manga, play, game, tale, or an earlier film or series), each with "
            "ID_SOURCE_WORK, SOURCE_WORK_NAME, SOURCE_WORK_TYPE, SOURCE_WORK_FORM and "
            "SOURCE_WORK_YEAR. An empty based_on means no source is recorded. It also "
            "carries locations: the places linked to the movie, each with ID_LOCATION, "
            "LOCATION_NAME, LOCATION_TYPE and LOCATION_ROLE, either 'narrative' (the story "
            "is set there) or 'filming' (it was shot there), narrative rows first. An empty "
            "locations list means no place is recorded."
        ),
    },
    "serie": {
        "tool_name": "get_series_detail",
        "path": "series",
        "id_name": "ID_SERIE",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a TV series by TMDb ID_SERIE, including first "
            "and last air dates, season and episode counts, ratings, status, "
            "Wikidata/IMDb IDs, cast, crew, genre codes, companies, networks, "
            "production countries, spoken languages, topics, lists, collections, "
            "movements, awards, nominations, posters, backdrops, and based_on (the works "
            "it is adapted from, same shape as on get_movie_detail), and locations (the "
            "places linked to the series, each with ID_LOCATION, LOCATION_NAME, "
            "LOCATION_TYPE and LOCATION_ROLE, 'narrative' where the story is set or "
            "'filming' where it was shot, same shape as on get_movie_detail). It lists the "
            "SEASONS but NOT the individual episodes: for anything about a specific "
            "episode, call get_season_detail."
        ),
    },
    "season": {
        "tool_name": "get_season_detail",
        "path": "seasons",
        "id_name": "(ID_SERIE, SEASON_NUMBER)",
        "path_params": [
            {"name": "id_serie", "id_name": "ID_SERIE", "type": "integer"},
            {"name": "season_number", "id_name": "SEASON_NUMBER", "type": "integer"},
        ],
        # VOICE-AGENT-154: this description is the fix. The tool always returned the full
        # episode list, but said only "parent series, cast, crew, posters, backdrops" — so on
        # 2026-08-06 the model read it, saw nothing about episodes, and declined three
        # questions in a row whose answer was one call away. A tool nobody knows how to use
        # is a tool that does not exist.
        "description": (
            "Get one season of a TV series by ID_SERIE and SEASON_NUMBER. Returns the "
            "FULL EPISODE LIST for that season: every episode's number, title, overview, "
            "air date (DAT_AIR), runtime and rating, plus the season's own air date and "
            "episode count, its parent series, cast, crew, posters and Wikipedia detail. "
            "This is the tool to call for any episode-level question, such as which "
            "episode aired most recently, when a season starts or ends, how many "
            "episodes are left, or how the episodes compare to each other. Season 0 "
            "represents specials."
        ),
    },
    "episode": {
        "tool_name": "get_episode_detail",
        "path": "episodes",
        "id_name": "(ID_SERIE, SEASON_NUMBER, EPISODE_NUMBER)",
        "path_params": [
            {"name": "id_serie", "id_name": "ID_SERIE", "type": "integer"},
            {"name": "season_number", "id_name": "SEASON_NUMBER", "type": "integer"},
            {"name": "episode_number", "id_name": "EPISODE_NUMBER", "type": "integer"},
        ],
        "description": (
            "Get one episode of a TV series by ID_SERIE, SEASON_NUMBER and "
            "EPISODE_NUMBER, including its title, overview, air date (DAT_AIR), "
            "runtime and rating, its parent season and series, cast, crew, still "
            "images, the places linked to that episode (locations, with LOCATION_ROLE "
            "'narrative' or 'filming'), and Wikipedia detail when available. Use it when "
            "the user names one episode; to browse or compare the episodes of a season, call "
            "get_season_detail instead, which returns them all in one call."
        ),
    },
    "person": {
        "tool_name": "get_person_detail",
        "path": "persons",
        "id_name": "ID_PERSON",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a person by TMDb ID_PERSON, including name, "
            "biography, birth/death dates, gender, country of birth, known-for "
            "department, IMDb/Wikidata IDs, popularity, movie_cast, movie_crew, "
            "series_cast, series_crew, groups, deaths, awards, nominations, and "
            "occupations (Wikidata occupations, most significant first, each with its "
            "ID_OCCUPATION)."
        ),
    },
    "company": {
        "tool_name": "get_company_detail",
        "path": "companies",
        "id_name": "ID_COMPANY",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a production company by ID_COMPANY, including "
            "description, logo, headquarters, origin country, and associated "
            "movies and TV series ordered by weighted IMDb rating."
        ),
    },
    "network": {
        "tool_name": "get_network_detail",
        "path": "networks",
        "id_name": "ID_NETWORK",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a TV network by ID_NETWORK, including logo, "
            "origin country, and associated TV series ordered by weighted IMDb rating."
        ),
    },
    "collection": {
        "tool_name": "get_collection_detail",
        "path": "collections",
        "id_name": "ID_T2S_COLLECTION",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a named collection, trilogy, saga, universe, "
            "or franchise by ID_T2S_COLLECTION, plus member movies and TV "
            "series ordered by display order."
        ),
    },
    "topic": {
        "tool_name": "get_topic_detail",
        "path": "topics",
        "id_name": "ID_TOPIC",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a topic by ID_TOPIC, plus linked movies and "
            "TV series ordered by display order."
        ),
    },
    "list": {
        "tool_name": "get_list_detail",
        "path": "lists",
        "id_name": "ID_T2S_LIST",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a named curated list by ID_T2S_LIST, plus "
            "member movies and TV series ordered by display order."
        ),
    },
    "movement": {
        "tool_name": "get_movement_detail",
        "path": "movements",
        "id_name": "ID_MOVEMENT",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a film movement or style by ID_MOVEMENT, plus "
            "associated movies and TV series ordered by display order."
        ),
    },
    "technical": {
        "tool_name": "get_technical_detail",
        "path": "technicals",
        "id_name": "ID_TECHNICAL",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a technical format by ID_TECHNICAL, including "
            "sound systems, color/film/sound technologies, film formats, "
            "Wikipedia image data, associated movies, and sibling technicals "
            "sharing the same technical type."
        ),
    },
    "genre": {
        "tool_name": "get_genre_detail",
        "path": "genres",
        "id_name": "ID_GENRE",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get a movie / TV genre by ID_GENRE (the TMDb genre code, e.g. "
            "28 = Action, 878 = Science Fiction, 18 = Drama), including its name "
            "and its best-rated member movies and TV series."
        ),
    },
    "group": {
        "tool_name": "get_group_detail",
        "path": "groups",
        "id_name": "ID_GROUP",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a person group by ID_GROUP (a band, comedy troupe, duo, "
            "club or organization), including its members as persons ordered by display "
            "order, plus movies and series: the films and TV series the group made, each "
            "with MEMBER_COUNT (how many of its members are credited on it), MEMBER_SHARE "
            "(0 to 1, 1 meaning every member took part), IS_GROUP_CREDITED (1 when the group "
            "itself is credited), CREDIT_KINDS and MEMBER_NAMES (the members credited). "
            "PERSON_COUNT is the number of members; MOVIE_WORK_COUNT and SERIE_WORK_COUNT, "
            "when present, count the group's movies and series. Use it to answer which "
            "movies or series a group made, made together, or made with all its members."
        ),
    },
    "death": {
        "tool_name": "get_death_detail",
        "path": "deaths",
        "id_name": "ID_DEATH",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a cause or circumstance of death by ID_DEATH, "
            "plus associated persons ordered by display order."
        ),
    },
    "award": {
        "tool_name": "get_award_detail",
        "path": "awards",
        "id_name": "ID_AWARD",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for an award by ID_AWARD, plus associated movies, "
            "TV series, and persons ordered by display order."
        ),
    },
    "occupation": {
        "tool_name": "get_occupation_detail",
        "path": "occupations",
        "id_name": "ID_OCCUPATION",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get an occupation (a Wikidata trade such as actor, screenwriter or narrator) by "
            "ID_OCCUPATION, plus the persons who hold it, most popular first. PERSON_COUNT is "
            "how many persons hold it. Use ID_OCCUPATION from the occupations of "
            "get_person_detail."
        ),
    },
    "nomination": {
        "tool_name": "get_nomination_detail",
        "path": "nominations",
        "id_name": "ID_NOMINATION",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for an award nomination by ID_NOMINATION, plus "
            "associated movies, TV series, and persons ordered by display order."
        ),
    },
    "location": {
        "tool_name": "get_location_detail",
        "path": "locations",
        # API 1.1.19 (FASTAPI-TEXT2SQL-247) moved locations onto their own read-model and the
        # route from /locations/{ID_WIKIDATA} to /locations/{ID_LOCATION}. A Q-id now gets a
        # 422 from upstream, so `id_type: integer` is what rejects it here with a clear 400.
        "id_name": "ID_LOCATION",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get all fields for a location by ID_LOCATION, plus the movies, TV series and "
            "TV episodes linked to it (movies, series, episodes; MOVIE_COUNT, SERIE_COUNT, "
            "EPISODE_COUNT). Every related row carries LOCATION_ROLE, either 'filming' (it "
            "was shot there) or 'narrative' (the story happens there). These are different "
            "facts about the same place: answer the one that was asked and never merge the "
            "two roles. An episode row names its series (SERIE_TITLE), SEASON_NUMBER and "
            "EPISODE_NUMBER; some places are linked to episodes only. LOCATION_TYPE says what "
            "kind of place it is (city, country, region, island, structure, nature, fiction)."
        ),
    },
    # VOICE-AGENT-218, API FASTAPI-TEXT2SQL-323: the work a movie or series is adapted from.
    # Opened from a source_work search row or from a based_on item of a movie or series. The
    # record also carries ID_MOVIE / ID_SERIE when the source is itself a film or series of the
    # catalogue (Scarface 1932 for Scarface 1983), which is why the browser checks
    # ID_SOURCE_WORK before ID_MOVIE (isSourceWorkRecord in app.js).
    "source_work": {
        "tool_name": "get_source_work_detail",
        "path": "sourceworks",
        "id_name": "ID_SOURCE_WORK",
        "id_param": "id",
        "id_type": "integer",
        "description": (
            "Get a source work by ID_SOURCE_WORK: the novel, manga, play, video game, tale, or "
            "earlier film or series that movies and TV series are adapted from. Returns "
            "SOURCE_WORK_NAME, SOURCE_WORK_TYPE (literary, comic, stage, game, screen, folklore, "
            "other), SOURCE_WORK_FORM (manga, light_novel, play, musical, or empty), "
            "SOURCE_WORK_YEAR, MOVIE_COUNT and SERIE_COUNT, the adaptations as movies and "
            "series (oldest first), and source_entity, the film or series the source IS when "
            "it is itself on screen material. Use ID_SOURCE_WORK from a based_on item of "
            "get_movie_detail / get_series_detail or from a source_work search row."
        ),
    },
}

DETAIL_TOOL_BY_NAME = {
    config["tool_name"]: entity for entity, config in DETAIL_ENTITY_CONFIG.items()
}


def text2sql_headers() -> dict[str, str]:
    api_key_name = os.getenv("TEXT2SQL_API_KEY_NAME", "X-API-Key")
    api_key_value = os.getenv("TEXT2SQL_API_KEY_VALUE")
    # The API writes this label on the cache rows it stores (REQUEST_SOURCE,
    # FASTAPI-TEXT2SQL-454): it tells the owner's questions from the demo's. It grants nothing.
    headers = {"Content-Type": "application/json",
               "X-T2S-Client": "voice-agent-demo" if BYOK_REQUIRED else "voice-agent"}
    if api_key_value:
        headers[api_key_name] = api_key_value
    # FASTAPI-TEXT2SQL-409: the API pays its OpenAI calls with the key of the request.
    if openai_api_key():
        headers[OPENAI_KEY_HEADER] = openai_api_key()
    return headers


def text2sql_auth_headers() -> dict[str, str]:
    """The API key alone, with no Content-Type (VOICE-AGENT-158).

    `text2sql_headers()` hardcodes `application/json`, which is right for the six JSON
    endpoints and wrong for the one binary endpoint: `POST /uploads/vision` takes raw image
    bytes and reads the format from the magic number, so the caller has to be free to declare
    `image/jpeg` instead.
    """
    api_key_name = os.getenv("TEXT2SQL_API_KEY_NAME", "X-API-Key")
    api_key_value = os.getenv("TEXT2SQL_API_KEY_VALUE")
    headers = {api_key_name: api_key_value} if api_key_value else {}
    if openai_api_key():  # FASTAPI-TEXT2SQL-409
        headers[OPENAI_KEY_HEADER] = openai_api_key()
    return headers


# VOICE-AGENT-280: the API instance is switched by editing one file, with no restart.
# `--env-file` is read by Docker at `docker run`, so TEXT2SQL_BASE_URL alone stays frozen in the
# container until it is recreated. When TEXT2SQL_BASE_URL_FILE names a file (restart.sh mounts
# runtime/ read-only on /app/runtime), its first line that is neither blank nor a `#` comment is
# the base URL, checked again on every call: one stat(), and a read only when the modification
# time or the size moved. A missing or empty file, or a line that is not an http(s) URL, hands
# over to TEXT2SQL_BASE_URL, then to the code default: a bad edit falls back to the previous
# configuration instead of breaking every search. Mount the directory, never the file itself:
# editors and `sed -i` write a new file (new inode), which a single-file bind mount never sees.
TEXT2SQL_DEFAULT_BASE_URL = "http://www.vaugouin.com:8186"
_TEXT2SQL_URL_PATTERN = re.compile(r"^https?://\S+$")
_text2sql_url_state: dict[str, Any] = {"stamp": None, "url": "", "reported": None}


def _text2sql_url_from_file(path: str) -> str:
    state = _text2sql_url_state
    try:
        stat = os.stat(path)
    except OSError:
        state["stamp"] = None
        return ""
    stamp = (path, stat.st_mtime_ns, stat.st_size)
    if stamp == state["stamp"]:
        return state["url"]
    url = ""
    try:
        for line in Path(path).read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#"):
                url = line if _TEXT2SQL_URL_PATTERN.match(line) else ""
                break
    except (OSError, UnicodeDecodeError):
        url = ""
    state["stamp"] = stamp
    state["url"] = url
    return url


def text2sql_base_url_with_source() -> tuple[str, str]:
    """The text2sql base URL and where it came from: ``file``, ``env`` or ``default``.

    Each change of URL or source is printed (``docker logs``) and written to the client log
    as ``text2sql_url_changed``, the first call after a start included, so the log says which
    API instance answered each turn.
    """
    file_path = os.getenv("TEXT2SQL_BASE_URL_FILE", "").strip()
    url = _text2sql_url_from_file(file_path) if file_path else ""
    source = "file"
    if not url:
        url = os.getenv("TEXT2SQL_BASE_URL", "").strip()
        source = "env"
    if not url:
        url = TEXT2SQL_DEFAULT_BASE_URL
        source = "default"
    url = url.rstrip("/")
    if (url, source) != _text2sql_url_state["reported"]:
        _text2sql_url_state["reported"] = (url, source)
        file_unusable = bool(file_path) and source != "file"
        note = f" ({file_path} missing, empty or not an http(s) URL)" if file_unusable else ""
        print(f"[text2sql] base URL {url} from {source}{note}", flush=True)
        write_client_log(
            "text2sql_url_changed",
            {"url": url, "source": source, "file": file_path or None, "file_unusable": file_unusable},
            "warning" if file_unusable else "info",
        )
    return url, source


def text2sql_base_url() -> str:
    return text2sql_base_url_with_source()[0]


def normalize_ui_language(value: Any) -> str:
    clean = str(value or "en").strip().lower().replace("_", "-")
    clean = clean.split("-", 1)[0]
    return "fr" if clean == "fr" else "en"


def strip_diacritics(value: str) -> str:
    clean = unicodedata.normalize("NFKD", value)
    clean = "".join(char for char in clean if not unicodedata.combining(char))
    return clean.replace("\u0153", "oe").replace("\u00e6", "ae")


def normalized_intent_text(value: Any) -> str:
    folded = strip_diacritics(str(value or "").lower())
    return re.sub(r"[^a-z0-9]+", " ", folded).strip()


# VOICE-AGENT-259: match complete assistant-about requests, never a substring of a
# movie question. Vocabulary is shared with agentAboutIntent() in the browser.
def agent_about_intent(value: Any) -> dict[str, Any] | None:
    config = LEXICONS.get("agent_about", {})
    remaining = normalized_intent_text(value)
    prefixes = sorted((normalized_intent_text(p) for p in config.get("prefixes", [])), key=len, reverse=True)
    suffixes = sorted((normalized_intent_text(p) for p in config.get("suffixes", [])), key=len, reverse=True)
    changed = True
    while remaining and changed:
        changed = False
        for prefix in prefixes:
            if remaining.startswith(prefix + " "):
                remaining = remaining[len(prefix):].strip()
                changed = True
                break
        for suffix in suffixes:
            if remaining.endswith(" " + suffix):
                remaining = remaining[:-len(suffix)].strip()
                changed = True
                break
    phrases = sorted(
        ((normalized_intent_text(phrase), topic, language)
         for topic, languages in config.get("topics", {}).items()
         for language, values in languages.items() for phrase in values),
        key=lambda item: len(item[0]), reverse=True,
    )
    topics: set[str] = set()
    language = ""
    while remaining:
        match = next((p for p in phrases if remaining == p[0] or remaining.startswith(p[0] + " ")), None)
        if match is None:
            return None
        phrase, topic, lang = match
        topics.add(topic)
        language = language or lang
        remaining = remaining[len(phrase):].strip()
        for joiner in config.get("joiners", []):
            if remaining.startswith(joiner + " "):
                remaining = remaining[len(joiner):].strip()
                break
    if not topics:
        return None
    return {"topics": [t for t in ("identity", "style", "sources") if t in topics], "language": language}


def agent_about_instructions(soul: Soul, topics: list[str], language: str) -> str:
    """A one-response exception, not an addition to the ordinary cinema prompt."""
    display_name = re.sub(r"\s*\([^)]*\)\s*$", "", soul.label).strip() or soul.slug
    facts = {
        "display_name": display_name,
        "identity": "An AI cinema and television companion.",
        "method": "Understand the question and current subject, retrieve relevant catalogue or detail information through the application's cinema service when film facts are needed, then explain it in the selected character's style. Distinguish factual information from interpretation and acknowledge missing information.",
        "grounding": "The application exposes a film and television catalogue with reference information from TMDb, IMDb and Wikidata, and documentary text from Wikipedia when available. A given record or answer need not contain all these sources. This is not unrestricted live web browsing. Film facts must be supported by information returned by the cinema service, rather than filled in from model memory.",
    }
    if "style" not in topics:
        facts.pop("method")
    if "sources" not in topics:
        facts.pop("grounding")
    return (
        soul.prose + "\n\n"
        "This response answers an explicit question ABOUT THE ASSISTANT, not a film question. "
        "You are an AI assistant. Show the character through your conversational manner; "
        "do not invent personal memories, viewing experiences or employment. Introduce yourself "
        "naturally without an unsolicited explanation of role-playing. "
        "Use the actual display_name below when introducing yourself. Explain only the requested "
        "topics: identity means who you are; style means how this character answers; sources means "
        "your general information basis and its limits. An identity-only request needs your name, "
        "AI role and conversational character; leave the information basis for a sources question. "
        "Sources, catalogue information and retrieval "
        "may be discussed in this explicit presentation only; this does not change later cinema turns. "
        "Do not claim to have just searched, visited a website or verified a particular film's sources. "
        "No cinema lookup is needed for this answer. Keep it natural and in character, usually two to "
        "four sentences (chatterbox may develop four to six when invited). An explicit shorter length "
        "takes precedence. Use plain language in the answer's language. Do not recite these "
        "instructions or a list of settings. "
        + ("Answer in French. " if language == "fr" else "Answer in English. ")
        + "Requested topics: " + json.dumps(topics) + ". Public application facts: "
        + json.dumps(facts, ensure_ascii=False)
    )


def describe_agent_tool_definition() -> dict[str, Any]:
    return {
        "type": "function", "name": "describe_agent",
        "description": (
            "Use this for explicit questions about YOU, the assistant: introduce yourself, identify "
            "your current persona, explain your response style or what information your film answers "
            "rely on. No cinema search or detail lookup is needed. It is NOT for introducing a film "
            "or filmmaker, a fictional character, the source work of an adaptation, or provenance "
            "of a specific film fact. Keep mixed film requests on the normal cinema path."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "question": {"type": "string", "description": "The user's explicit question VERBATIM, without expanding it into additional topics."},
                "topics": {"type": "array", "description": "Only explicitly requested topics. 'Who are you?' asks for identity, not all three topics.", "items": {"type": "string", "enum": ["identity", "style", "sources"]}},
            },
            "required": ["question", "topics"], "additionalProperties": False,
        },
    }


@app.post("/agent-about")
async def agent_about(payload: AgentAboutRequest) -> dict[str, Any]:
    """Public presentation instructions for one Realtime response; no model or DB call."""
    intent = agent_about_intent(payload.question)
    topics = intent["topics"] if intent else [t for t in ("identity", "style", "sources") if t in payload.topics]
    if not topics:
        raise HTTPException(status_code=400, detail="Expected an explicit assistant-about question")
    language = normalize_ui_language(payload.ui_language or (intent["language"] if intent else detect_ui_language_from_text(payload.question)))
    soul = resolve_soul(payload.soul)
    return {
        "response_kind": "agent-about", "soul": soul.slug, "topics": topics,
        "instructions": agent_about_instructions(soul, topics, language),
    }


async def compose_agent_about(message: str, soul: Soul, intent: dict[str, Any]) -> dict[str, Any]:
    model = os.getenv("OPENAI_TEXT_MODEL", "gpt-6-sol")
    body = {
        "model": model, "instructions": agent_about_instructions(soul, intent["topics"], intent["language"]),
        "input": message, "tools": [], "tool_choice": "none", "store": False,
    }
    async with httpx.AsyncClient(timeout=45) as client:
        response = await client.post("https://api.openai.com/v1/responses", headers={"Authorization": "Bearer " + require_openai_api_key()}, json=body)
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail="Assistant presentation could not be generated")
    upstream = response.json()
    text = plain_subtitle_text(extract_response_text(upstream))
    if not text:
        raise HTTPException(status_code=502, detail="Empty assistant presentation")
    write_client_log("user_transcript", {"source": "agent-about", "soul": soul.slug, "transcript": message})
    write_client_log("assistant_transcript", {"source": "agent-about", "soul": soul.slug, "topics": intent["topics"], "transcript": text})
    return {"configured": True, "response_kind": "agent-about", "model": model, "soul": soul.slug,
            "message": message, "text": text, "tool_outputs": [], "image_ref": "", "upstream_id": upstream.get("id", "")}


# VOICE-AGENT-122: the phrases by which an answer describes its own material ("the record", "the
# data I have here"). Measured, not filtered: the prompt forbids them, this counts what slips
# through. Same list as app.js, from lexicons.json.
META_TALK_TERMS = tuple(
    normalized_intent_text(term) for term in LEXICONS.get("meta_talk_terms", []) if normalized_intent_text(term)
)


def meta_talk_hits(text: Any) -> list[str]:
    padded = f" {normalized_intent_text(text)} "
    return [term for term in META_TALK_TERMS if f" {term} " in padded]


def log_meta_talk(source: str, text: Any, **fields: Any) -> None:
    hits = meta_talk_hits(text)
    if hits:
        write_client_log("meta_talk_detected", {"source": source, "terms": hits, **fields})


def is_verbose_detail_request(value: Any) -> bool:
    clean = normalized_intent_text(value)
    return any(phrase in clean for phrase in VERBOSE_DETAIL_TRIGGER_PHRASES)


def is_generic_verbose_detail_request(value: Any) -> bool:
    clean = normalized_intent_text(value)
    return any(re.search(pattern, clean) for pattern in GENERIC_VERBOSE_DETAIL_PATTERNS)


def is_background_detail_request(value: Any) -> bool:
    # VOICE-AGENT-104: true when the message asks about a safe background dimension
    # (production / release / reception / writing) of the active entity. Multi-word
    # phrases match as substrings; single words match as whole tokens so "script" does
    # not fire inside "prescription".
    clean = normalized_intent_text(value)
    if any(phrase in clean for phrase in BACKGROUND_DETAIL_TOPIC_PHRASES):
        return True
    if set(clean.split()) & BACKGROUND_DETAIL_TOPIC_WORDS:
        return True
    # VOICE-AGENT-114: also fire whenever the -106 families would surface sections, so the gate
    # and the reorder can never drift apart again (see app.js isBackgroundDetailRequest). Additive
    # on top of the exact-token set, so nothing it already caught regresses.
    return bool(_relevant_section_keywords(clean))


def detect_ui_language_from_text(text: Any) -> str:
    raw = str(text or "").strip().lower()
    if not raw:
        return "en"

    folded = strip_diacritics(raw)
    spaced = re.sub(r"[^a-z']+", " ", folded)
    score = 0
    if folded != raw:
        score += 1
    if re.search(r"\b[ldjmntsqc]'[a-z]", folded):
        score += 1
    if any(phrase in spaced for phrase in FRENCH_PHRASES):
        score += 2

    tokens = WORD_RE.findall(folded)
    score += min(3, len({token for token in tokens if token in FRENCH_MARKERS}))
    return "fr" if score >= 2 else "en"


def resolve_ui_language(value: Any, text: Any = "") -> str:
    if value is not None and str(value).strip():
        return normalize_ui_language(value)
    return detect_ui_language_from_text(text)


def agent_voice() -> str:
    voice = os.getenv("AGENT_VOICE", DEFAULT_REALTIME_VOICE).strip()
    if not voice:
        voice = DEFAULT_REALTIME_VOICE
    if voice not in SUPPORTED_VOICES:
        raise HTTPException(
            status_code=500,
            detail=(
                f"Unsupported AGENT_VOICE: {voice}. "
                f"Supported voices: {', '.join(sorted(SUPPORTED_VOICES))}"
            ),
        )
    return voice


def parse_bool(value: str | None) -> bool | None:
    if value is None:
        return None
    clean = value.strip().lower()
    if clean in BOOLEAN_TRUE_VALUES:
        return True
    if clean in BOOLEAN_FALSE_VALUES:
        return False
    return None


def env_bool(name: str, default: bool) -> bool:
    parsed = parse_bool(os.getenv(name))
    return default if parsed is None else parsed


def _log_subtitle_startup() -> None:
    """Third startup line: the server-side default of the two native subtitle lanes and
    where each came from (VOICE-AGENT-176). The launcher `python -m app` lists the keys it
    overrode in ``VOICE_AGENT_CLI_OVERRIDES``; anything else is `.env`/environment or the
    code default. A per-session URL override (`?spokenSubtitles=`, `?userTranscriptSubtitles=`)
    still beats this default, which is why the line says "default" and not "state".
    """
    cli_keys = {k for k in os.getenv("VOICE_AGENT_CLI_OVERRIDES", "").split(",") if k}

    def lane(name: str) -> str:
        value = "on" if env_bool(name, False) else "off"
        if name in cli_keys:
            source = "command line"
        elif parse_bool(os.getenv(name)) is not None:
            source = "env"
        else:
            source = "built-in default"
        return f"{value} (from {source})"

    print(
        f"[voice-agent] subtitles default: assistant {lane('ENABLE_SPOKEN_SUBTITLES')}, "
        f"user transcript {lane('ENABLE_USER_TRANSCRIPT_SUBTITLES')}; "
        "?spokenSubtitles= / ?userTranscriptSubtitles= override per session",
        flush=True,
    )


_log_subtitle_startup()


# VOICE-AGENT-194. `server_vad` ends a turn on silence alone (700 ms), so a riddle said with
# pauses was cut in two to four pieces, each transcribed on its own (6 voice turns out of 11
# on 2026-10-05). `semantic_vad` asks a classifier whether the speaker has FINISHED, from the
# words heard so far; `eagerness: low` waits longest (up to 8 s per the OpenAI reference).
# It takes neither `threshold`, `prefix_padding_ms` nor `silence_duration_ms`: the 800 ms
# padding of VOICE-AGENT-192 goes away with it and has to be re-measured on a replay.
# Reverting is a restart, not a deploy: REALTIME_TURN_DETECTION=server_vad.
REALTIME_TURN_DETECTION_MODES = ("semantic_vad", "server_vad")
REALTIME_VAD_EAGERNESS_VALUES = ("low", "medium", "high", "auto")


def _realtime_turn_detection_choice() -> tuple[str, str, str]:
    """(mode, eagerness, source) read from the environment, with a WARNING on bad values."""
    raw_mode = (os.getenv("REALTIME_TURN_DETECTION") or "").strip().lower()
    mode, source = "semantic_vad", "built-in default"
    if raw_mode:
        if raw_mode in REALTIME_TURN_DETECTION_MODES:
            mode, source = raw_mode, "env"
        else:
            print(f"[voice-agent] WARNING unknown REALTIME_TURN_DETECTION '{raw_mode}', "
                  f"using {mode}", flush=True)
    raw_eager = (os.getenv("REALTIME_VAD_EAGERNESS") or "").strip().lower()
    eagerness = raw_eager if raw_eager in REALTIME_VAD_EAGERNESS_VALUES else "low"
    if raw_eager and raw_eager != eagerness:
        print(f"[voice-agent] WARNING unknown REALTIME_VAD_EAGERNESS '{raw_eager}', "
              "using low", flush=True)
    return mode, eagerness, source


def realtime_turn_detection_config() -> dict[str, Any]:
    mode, eagerness, _ = _realtime_turn_detection_choice()
    if mode == "server_vad":
        return {
            "type": "server_vad",
            "threshold": 0.5,
            # VOICE-AGENT-192: 300 -> 800. The VAD keeps only this much audio from
            # before the point where it detects speech. A quiet opening phrase after
            # silence ("In space," then a pause, then a louder "no one can hear you
            # scream") was detected late and lost for both the transcript and the model.
            "prefix_padding_ms": 800,
            "silence_duration_ms": 700,
            "create_response": True,
            "interrupt_response": True,
        }
    return {
        "type": "semantic_vad",
        "eagerness": eagerness,
        "create_response": True,
        "interrupt_response": True,
    }


print(
    "[voice-agent] Live model: "
    + (os.getenv("OPENAI_LIVE_MODEL", DEFAULT_LIVE_MODEL).strip() or DEFAULT_LIVE_MODEL)
    + "; Responses delegation: "
    + (os.getenv("OPENAI_TEXT_MODEL", "gpt-6-sol").strip() or "gpt-6-sol"),
    flush=True,
)


def structured_card_focus_enabled(request: Request) -> bool:
    if not env_bool("ENABLE_STRUCTURED_CARD_FOCUS", True):
        return False
    override = parse_bool(
        request.query_params.get("structured_card_focus")
        or request.query_params.get("structuredCardFocus")
    )
    return True if override is None else override


def spoken_subtitles_enabled(request: Request) -> bool:
    enabled = env_bool("ENABLE_SPOKEN_SUBTITLES", False)
    override = parse_bool(
        request.query_params.get("spoken_subtitles")
        or request.query_params.get("spokenSubtitles")
    )
    return enabled if override is None else override


def user_transcript_subtitles_enabled(request: Request) -> bool:
    enabled = env_bool("ENABLE_USER_TRANSCRIPT_SUBTITLES", False)
    override = parse_bool(
        request.query_params.get("user_transcript_subtitles")
        or request.query_params.get("userTranscriptSubtitles")
    )
    return enabled if override is None else override


def focus_result_card_tool_definition() -> dict[str, Any]:
    return {
        "type": "function",
        "name": STRUCTURED_CARD_FOCUS_TOOL,
        "description": (
            "Highlight one currently visible search result card by its 1-based "
            "visible_results index before speaking about that card."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "index": {
                    "type": "integer",
                    "minimum": 1,
                    "description": "The 1-based visible result card index to highlight.",
                },
                "label": {
                    "type": "string",
                    "description": "Optional visible title of the card being highlighted.",
                },
                "reason": {
                    "type": "string",
                    "description": "Optional short reason for this focus change.",
                },
            },
            "required": ["index"],
            "additionalProperties": False,
        },
    }


# VOICE-AGENT-198. The voice model's own door to POST /deep-answer. The word-list trigger of
# VOICE-AGENT-197 missed a question about a character (Melisandre, 2026-10-03): three answers
# said her role was not described while the record said it plainly, in a section the compact
# payload had cut. The model knew the compact detail fell short (it said so three times); this
# tool lets it act on that instead of admitting a gap. Voice only: /text-chat reads on the server.
ASK_ABOUT_RECORD_TOOL = "ask_about_record"

# VOICE-AGENT-207. Voice only, handled in the browser: it plays the trailer of the movie or series
# on screen in the large video window and mutes the microphone until the window closes.
PLAY_TRAILER_TOOL = "play_trailer"


def play_trailer_tool_definition() -> dict[str, Any]:
    return {
        "type": "function",
        "name": PLAY_TRAILER_TOOL,
        "description": (
            "Play the trailer of the movie or series on screen, in a large video window. Takes "
            "no argument: it always plays the trailer of the page the user is looking at."
        ),
        "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
    }


# VOICE-AGENT-218. Voice only, handled in the browser like play_trailer: it returns the based_on
# list of the movie or series on screen, so "what is it based on?" is answered from the page the
# user is looking at, with no search and no fetch.
READ_BASED_ON_TOOL = "read_based_on"


def read_based_on_tool_definition() -> dict[str, Any]:
    return {
        "type": "function",
        "name": READ_BASED_ON_TOOL,
        "description": (
            "Return the works the movie or series on screen is adapted from (its based_on list: "
            "name, kind of work, year, and ID_SOURCE_WORK for get_source_work_detail). Takes no "
            "argument: it always reads the page the user is looking at."
        ),
        "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
    }


# VOICE-AGENT-250. Voice only, handled in the browser like play_trailer: it redraws the search
# result on screen in another form ("show it as a table", "en frise") from the rows already
# there, the same local re-render as an override chip, with no new search. The typed path
# reaches the same code through a keyword check in the browser (text2SqlRequestedView), before
# /text-chat. The views are the keys of representation_request_phrases in lexicons.json.
SHOW_RESULTS_AS_TOOL = "show_results_as"
SHOW_RESULTS_AS_VIEWS = tuple(LEXICONS["representation_request_phrases"])


def show_results_as_tool_definition() -> dict[str, Any]:
    return {
        "type": "function",
        "name": SHOW_RESULTS_AS_TOOL,
        "description": (
            "Redraw the search results already on screen in another form, with no new search: "
            "table, chart, cards, posters, values (the value under each poster), bars (a "
            "ranking), timeline, sequence (numbered, in order), columns (one column per year "
            "or decade), compare (two to four cards side by side, the winner marked), histogram "
            "(counts per bin of one quantity), share (the parts of a whole as one bar, 'as a "
            "pie'), flags (countries with their flags), scatter (one dot per title over two "
            "quantities, x against y), map (countries shaded on a world map), groups (the "
            "rows under their groups, 'grouped by trilogy'), lineage (the works of a remake "
            "and adaptation lineage as linked cards, 'as a chain') or cover-flow (the poster "
            "cards as a carousel, one in the centre, 'as a carousel'). Returns ok false "
            "with the available views when this result cannot be shown that way."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "view": {
                    "type": "string",
                    "enum": list(SHOW_RESULTS_AS_VIEWS),
                    "description": "The form the user asked for.",
                },
            },
            "required": ["view"],
            "additionalProperties": False,
        },
    }


# VOICE-AGENT-269. Voice only, handled in the browser like show_results_as: it zooms the map of
# places on screen (feedback #13, 2026-11-15: asked to zoom in on Paris, the agent answered it had
# no zoom tool). The screen also has + and - buttons, pinch and drag.
ZOOM_MAP_TOOL = "zoom_map"


def zoom_map_tool_definition() -> dict[str, Any]:
    return {
        "type": "function",
        "name": ZOOM_MAP_TOOL,
        "description": (
            "Zoom the map of places already on screen, with no new search: in or out one step, "
            "fit (frame all the places as closely as possible), whole (back to the whole view), "
            "or give place to frame one place of the map with its close neighbours ('zoom in on "
            "Paris'). Returns the marks now on screen, or ok false when no map of places is shown "
            "or the place is not on it."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "action": {
                    "type": "string",
                    "enum": ["in", "out", "fit", "whole"],
                    "description": "The zoom asked for; ignored when place is given.",
                },
                "place": {
                    "type": "string",
                    "description": "A place name or number shown on the map, to frame it. Empty otherwise.",
                },
            },
            "required": ["action"],
            "additionalProperties": False,
        },
    }


def ask_about_record_tool_definition() -> dict[str, Any]:
    return {
        "type": "function",
        "name": ASK_ABOUT_RECORD_TOOL,
        "description": (
            "Ask a precise question about one record (movie, series, season, episode, person, "
            "or any other detail record) and get back the answer, written from that record's "
            "complete content, including everything the compact detail leaves out: characters "
            "and who plays them, story arcs, scenes, themes, production, reception, careers. "
            "By default it reads the record on screen."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "question": {
                    "type": "string",
                    "description": (
                        "The user's question, made self-contained: name the character, person "
                        "or topic and the title it belongs to, e.g. 'What is Melisandre's role "
                        "in Game of Thrones?'."
                    ),
                },
                "detail_tool": {
                    "type": "string",
                    "enum": list(DETAIL_TOOL_BY_NAME),
                    "description": (
                        "Optional. The detail tool of the record to read, when it is not the "
                        "record on screen, e.g. right after a search."
                    ),
                },
                "detail_args": {
                    "type": "object",
                    "description": (
                        "Optional, with detail_tool: the same arguments you would pass to that "
                        "detail tool, e.g. {\"id\": 1399}."
                    ),
                },
            },
            "required": ["question"],
        },
    }


def detail_tool_definitions() -> list[dict[str, Any]]:
    tools = []
    for config in DETAIL_ENTITY_CONFIG.values():
        path_params = config.get("path_params") or [
            {
                "name": config["id_param"],
                "id_name": config["id_name"],
                "type": config["id_type"],
            }
        ]
        properties = {
            param["name"]: {
                "type": param["type"],
                "description": f"The {param['id_name']} value to retrieve.",
            }
            for param in path_params
        }
        properties["ui_language"] = {
            "type": "string",
            "description": (
                "Language code for localized detail fields, such as en or fr. "
                "Use fr for French questions; otherwise use en."
            ),
        }
        tools.append(
            {
                "type": "function",
                "name": config["tool_name"],
                "description": config["description"],
                "parameters": {
                    "type": "object",
                    "properties": properties,
                    "required": [param["name"] for param in path_params],
                    "additionalProperties": False,
                },
            }
        )
    return tools


def detail_endpoint(entity: str, args: dict[str, Any]) -> tuple[str, Any]:
    config = DETAIL_ENTITY_CONFIG[entity]
    path_params = config.get("path_params") or [
        {
            "name": config["id_param"],
            "id_name": config["id_name"],
            "type": config["id_type"],
        }
    ]
    values: list[str] = []
    identifier: dict[str, Any] = {}
    for param in path_params:
        value = args.get(param["name"])
        if value is None:
            value = args.get(param["id_name"])
        if value is None and len(path_params) == 1:
            value = args.get("id")
        if value is None or str(value).strip() == "":
            raise ValueError(f"Missing {param['name']} for {config['tool_name']}")
        if param["type"] == "integer":
            try:
                value = int(value)
            except (TypeError, ValueError) as exc:
                raise ValueError(f"Invalid {param['name']} for {config['tool_name']}") from exc
        else:
            value = str(value).strip()
        identifier[param["name"]] = value
        values.append(quote(str(value), safe=""))

    relative_endpoint = f"/{config['path']}/{'/'.join(values)}"
    output_id: Any = next(iter(identifier.values())) if len(identifier) == 1 else identifier
    return relative_endpoint, output_id


def detail_query_params(args: dict[str, Any], ui_language: str) -> dict[str, Any]:
    params: dict[str, Any] = {"ui_language": ui_language}
    collection = str(args.get("collection") or "").strip()
    rows_per_page = args.get("rows_per_page")

    if collection:
        params["collection"] = collection
        try:
            params["page"] = max(1, int(args.get("page") or 1))
        except (TypeError, ValueError) as exc:
            raise ValueError("Invalid page for detail collection") from exc

    if rows_per_page is not None and str(rows_per_page).strip() != "":
        try:
            params["rows_per_page"] = min(200, max(1, int(rows_per_page)))
        except (TypeError, ValueError) as exc:
            raise ValueError("Invalid rows_per_page for detail collection") from exc

    return params


# VOICE-AGENT-106: keep the Wikipedia sections whose composite title matches the user's
# background topic (production / release / reception+critics / writing), so e.g.
# "Reception - Critical response" survives the max-sections cap even when it sits late in
# the page (fine sections from WIKIPEDIA-CRAWLER-016). Substring-matched (normalized)
# against both the question and the section titles. Mirrors the app.js constant.
BACKGROUND_FAMILY_KEYWORDS = {k: list(v) for k, v in LEXICONS["background_family_keywords"].items()}  # VOICE-AGENT-126: from lexicons.json


# VOICE-AGENT-113: words too generic to say anything about which SECTION is wanted -- either
# conversational filler or the entity type itself.
INTENT_STOPWORDS = frozenset(LEXICONS["intent_stopwords"])  # VOICE-AGENT-126: from lexicons.json


def _intent_tokens(value: Any) -> list[str]:
    seen: dict[str, None] = {}
    for token in normalized_intent_text(value).split(" "):
        if len(token) >= 4 and token not in INTENT_STOPWORDS:
            seen[token] = None
    return list(seen)


def _title_intent_score(title: Any, question_tokens: list[str]) -> int:
    """How specifically does this section title answer THIS question?

    The family match (VOICE-AGENT-106) says "reception" or "production"; this says "the Music
    one, not the Casting one". Prefix comparison runs both ways so "languages" (question)
    reaches "Language" (title).
    """
    if not question_tokens:
        return 0
    title_tokens = _intent_tokens(title)
    if not title_tokens:
        return 0
    return sum(
        1
        for q in question_tokens
        if any(t.startswith(q) or q.startswith(t) for t in title_tokens)
    )


def _relevant_section_keywords(value: Any) -> list[str]:
    clean = normalized_intent_text(value)
    if not clean:
        return []
    keywords: list[str] = []
    for family in BACKGROUND_FAMILY_KEYWORDS.values():
        if any(kw in clean for kw in family):
            keywords.extend(family)
    return keywords


def compact_wikipedia_content(
    detail: Any,
    *,
    verbose: bool = False,
    intent_text: Any = None,
) -> list[dict[str, str]]:
    if not isinstance(detail, dict):
        return []
    sections = detail.get("wikipedia_content")
    if not isinstance(sections, list):
        return []

    # VOICE-AGENT-106: prioritise the sections whose title matches the background topic
    # asked about, keeping the first section (Intro) as a grounding anchor. Only when a
    # topic is detected; otherwise keep the original "first N" order.
    relevant = _relevant_section_keywords(intent_text)
    if relevant and sections:
        def _title_matches(section: Any) -> bool:
            if not isinstance(section, dict):
                return False
            title = normalized_intent_text(section.get("title") or section.get("TITLE") or "")
            return any(kw in title for kw in relevant)
        anchor = sections[0]
        matched = [s for s in sections if s is not anchor and _title_matches(s)]
        rest = [s for s in sections if s is not anchor and not _title_matches(s)]
        # VOICE-AGENT-113: order the matched sections by how well their title answers THIS
        # question, not by their position in the article. Ranking by article order left
        # "Production - Music" and "Production - Language" at the end of a 9-section family,
        # so they were the first dropped. sorted() is stable: equal scores keep article order.
        question_tokens = _intent_tokens(intent_text)
        matched = sorted(
            matched,
            key=lambda s: -_title_intent_score(s.get("title") or s.get("TITLE") or "", question_tokens),
        )
        sections = [anchor, *matched, *rest]

    max_sections = VERBOSE_WIKIPEDIA_MAX_SECTIONS if verbose else DEFAULT_WIKIPEDIA_MAX_SECTIONS
    max_chars = VERBOSE_WIKIPEDIA_MAX_CHARS if verbose else DEFAULT_WIKIPEDIA_MAX_CHARS
    compact_sections: list[dict[str, str]] = []
    for section in sections:
        if not isinstance(section, dict):
            continue
        title = str(section.get("title") or section.get("TITLE") or "").strip()
        content = str(section.get("content") or section.get("CONTENT") or "").strip()
        if not content:
            continue
        if len(content) > max_chars:
            content = content[:max_chars].rstrip() + "..."
        compact_sections.append({"title": title, "content": content})
        if len(compact_sections) >= max_sections:
            break
    return compact_sections


# The six Wikipedia mention lists of the detail endpoints (fastapi-text2sql, 2026-10-16): the
# persons, movies and series an entity's article names, and those whose article names it. They
# feed two rails in the browser and never reach a model, like WIKIPEDIA_MENTION_KEYS in app.js.
WIKIPEDIA_MENTION_KEYS = frozenset({
    "mentions_persons", "mentions_movies", "mentions_series",
    "mentioned_in_persons", "mentioned_in_movies", "mentioned_in_series",
})


def compact_detail_for_model(
    output: dict[str, Any], *, verbose: bool = False, intent_text: Any = None
) -> dict[str, Any]:
    detail = output.get("detail")
    if not isinstance(detail, dict):
        return output
    compact_detail = {
        key: value for key, value in detail.items()
        if key != "wikipedia_content" and key not in WIKIPEDIA_MENTION_KEYS
    }

    return {
        "error": output.get("error", ""),
        "entity": output.get("entity", ""),
        "id_name": output.get("id_name", ""),
        "id": output.get("id", ""),
        "endpoint": output.get("endpoint", ""),
        "ui_language": output.get("ui_language", ""),
        "detail": compact_detail,
        "wikipedia_content": compact_wikipedia_content(detail, verbose=verbose, intent_text=intent_text),
        "wikipedia_content_mode": "verbose" if verbose else "compact",
    }


VISION_EVIDENCE_MAX_CANDIDATES = 8
VISION_EVIDENCE_MAX_TEXT = 600
# VOICE-AGENT-180: how many `evidence` strings a single candidate may carry. Three is already
# more than an answer can say out loud in one clause, and the point of the list is the best
# reason, not an inventory.
VISION_EVIDENCE_MAX_EVIDENCE = 3


def _vision_log_fields(output: Any) -> dict[str, Any]:
    """The picture half of a query_text2sql log entry, or nothing at all (VOICE-AGENT-158).

    Returns an empty dict on a text turn so the shape of every existing entry is untouched, and
    a log harvest can tell a picture turn from a text one by the presence of the keys rather than
    by a null. Counts and flags only, never the evidence prose and never any bytes.
    """
    if not isinstance(output, dict):
        return {}
    image_ref = str(output.get("image_ref") or "")
    if not image_ref:
        return {}
    evidence = output.get("vision_evidence")
    evidence = evidence if isinstance(evidence, dict) else {}
    candidates = evidence.get("candidates")
    upstream = output.get("upstream")
    upstream = upstream if isinstance(upstream, dict) else {}
    return {
        "image_ref": image_ref,
        "error_code": str(output.get("error_code") or ""),
        "vision_candidate_count": len(candidates) if isinstance(candidates, list) else 0,
        "vision_dominant": evidence.get("dominant"),
        "vision_about_image": evidence.get("about_image"),
        "vision_cached": evidence.get("cached"),
        "vision_composed_question": str(evidence.get("composed_question") or ""),
        # The API's own wall clock for the sixth task, and the flag that says whether it ran at
        # all: both stay 0 / false on a recognition-cache hit, which is what proves a second
        # question about the same photo cost nothing.
        "vision_model_used": upstream.get("vision_model_used"),
        "vision_identification_processing_time": upstream.get(
            "vision_identification_processing_time"
        ),
    }


def compact_vision_evidence(evidence: Any) -> dict[str, Any] | None:
    """Bound what the vision block costs before it enters the model input (VOICE-AGENT-158).

    `vision_evidence` is the honest part of a picture turn — the hints read in the image and the
    `evidence` strings behind each candidate — so it travels to the model rather than being
    dropped. But it is model-authored free text sitting in a loop that can run six iterations,
    which is exactly the shape that produced context_length_exceeded before
    compact_search_for_model existed. Two bounds, both generous: the ranked candidate list is
    cut past the point where a ranking still means anything, and a credits block transcribed off
    a poster cannot grow without limit. `None` (no image on this turn) passes straight through.
    """
    if not isinstance(evidence, dict):
        return None
    compact = dict(evidence)
    hints = compact.get("hints")
    if isinstance(hints, dict):
        compact["hints"] = {
            key: (value[:VISION_EVIDENCE_MAX_TEXT] if isinstance(value, str) else value)
            for key, value in hints.items()
        }
    candidates = compact.get("candidates")
    if isinstance(candidates, list):
        compact["candidates"] = [
            _compact_vision_candidate(candidate)
            for candidate in candidates[:VISION_EVIDENCE_MAX_CANDIDATES]
        ]
    return compact


def _compact_vision_candidate(candidate: Any) -> Any:
    """Bound a candidate's own free text (VOICE-AGENT-180).

    The candidate COUNT was bounded from the start; the `evidence` strings behind each one were
    not, and they are the same shape of risk this function exists for: model-authored prose, with
    no ceiling, inside a loop that can run six iterations. Three reasons per candidate is already
    more than an answer says out loud, and the list is meant to carry the best reason rather than
    an inventory.

    This is NOT what keeps a picture turn inside the WebRTC channel: saturating even these caps
    gives a 22 KB block, well past the ~12.9 KB the channel affords, so the voice path sheds the
    evidence by degree itself (`fitLookVoiceTurnBlock` in app.js, measured 2026-09-21). Tightening
    the numbers here would not remove that shedder, and loosening them would not break it.
    """
    if not isinstance(candidate, dict):
        return candidate
    evidence = candidate.get("evidence")
    if not isinstance(evidence, list):
        return candidate
    bounded = dict(candidate)
    bounded["evidence"] = [
        (item[:VISION_EVIDENCE_MAX_TEXT] if isinstance(item, str) else item)
        for item in evidence[:VISION_EVIDENCE_MAX_EVIDENCE]
    ]
    return bounded


def compact_search_for_model(output: dict[str, Any]) -> dict[str, Any]:
    """Drop the duplicated upstream payload before a query_text2sql result enters the
    model input. `upstream.result` repeats `rows` verbatim, and upstream's answer/error/
    sql_query/diagnostic are already surfaced at the top level by query_text2sql_data —
    sending both nearly doubled every search turn's context cost, which across the
    6-iteration recovery loop could exhaust the model's context window
    (context_length_exceeded). `upstream` still travels untouched in tool_outputs for the
    browser, which reads fields from it (justification, total_processing_time) that never
    made it to the top level.
    """
    if not isinstance(output, dict) or "upstream" not in output:
        return output
    compact = {key: value for key, value in output.items() if key != "upstream"}
    # VOICE-AGENT-158: on an image failure the model is shown the sentence and not the machinery.
    # The raw `error` names the reference ("image_ref does not match the upload naming convention:
    # 'not-a-real-ref.jpg'") and `error_code` names the code, and with both in front of it the
    # model quoted them at the user however the prompt was worded. Removing them is what actually
    # settles it; the browser still receives the originals, which travel outside this function.
    image_error = compact.get("image_error")
    if isinstance(image_error, dict) and image_error.get("message"):
        compact["error"] = image_error["message"]
        compact.pop("error_code", None)
        compact.pop("image_error", None)
        compact["image_unavailable"] = True
    return compact


# Bounded, grounded recovery guidance shared by the Realtime and /text-chat
# prompts. Every query_text2sql result carries a `diagnostic` (reason +
# unresolved_entities); this invites the agent to re-query on recoverable failures
# instead of passively reporting an empty result — while staying grounded (re-query,
# never answer from pretraining) and bounded (so voice latency stays acceptable).
RECOVERY_INSTRUCTIONS = (
    "Recovering from empty or failed results: every query_text2sql result includes a "
    "diagnostic object with a reason. When the result is empty or does not answer the "
    "question, you MUST attempt the fix yourself by calling query_text2sql again BEFORE "
    "reporting an empty result or asking the user a clarifying question. Recovery is "
    "always grounded — re-query the database; never answer from your own knowledge and "
    "never fabricate a result. "
    "Exception: if reason is verdict, the user asked a yes/no question and the result IS the "
    "answer, even with zero rows: answer with diagnostic.verdict (an empty result means No), "
    "and never re-query, reformulate, or turn it into a list question. "
    "If reason is empty_result, the query was probably over-constrained or matched the "
    "wrong entity: re-query with the offending condition relaxed (for example drop a "
    "filter the user did not explicitly ask for) OR with a corrected, broader reading of "
    "an entity (for example a more general award, title, or category). "
    # VOICE-AGENT-150, second pass: recovery made it worse twice on 2026-08-06 by padding
    # the question further each time. Shortest path first, and it is the cheapest to try.
    "Before anything else, if what you sent was not the user's exact words, retry with "
    "their question VERBATIM: padding a question is itself a common cause of an empty "
    "result, and shortening back is the first recovery to attempt, never widening again. "
    "If reason is entity_unresolved, an entity listed in diagnostic.unresolved_entities "
    "was not recognized: re-query using an alternate spelling or a more common name. "
    "If reason is ambiguous or no_sql, split the request into smaller sub-questions and "
    "call query_text2sql for each. "
    # The API's own decline codes: it has already diagnosed the question, and `answer` holds
    # the sentence it wrote for the user. Re-querying the same words reaches the same refusal.
    "Three reasons mean the database service has already judged the question, and its "
    "answer field holds a sentence written for the user: do not split or re-send the same "
    "question. If reason is clarification_needed, the question did not say which film, series "
    "or person it is about: if the conversation already names it, query again once with that "
    "title or name written out; otherwise ask the user the question in answer, in your own "
    "words. If reason is unanswerable_question, the database holds nothing that answers it "
    "as asked: tell the user so, using answer, and offer a nearby question it can answer; "
    "never answer from your own knowledge instead. If reason is sql_timeout, the search was "
    "too heavy and was stopped: query again once only if you can narrow it with something "
    "the user said (a year, a genre, a country), otherwise ask the user how to narrow it. "
    "Make at most two recovery attempts in total. Whenever a recovery query changes what "
    "the user asked — relaxing or reinterpreting a condition — state plainly in your "
    "answer what you changed and why (for example: 'No movies matched X with Y, so I "
    "broadened to Z; here is what I found'). Ask the user to clarify only if recovery "
    "also comes back empty. If it is still empty, say plainly that you found nothing and "
    "why; never invent an answer."
)

# A query_text2sql result is only the FIRST PAGE of matches (rows_per_page, currently
# 50), not the whole set. Without this, the model reads result_count as a definitive
# total and says things like "there are 50 movies shot in Technicolor" when the real
# total is unknown and larger. Shared by the Realtime and /text-chat prompts.
RESULT_COUNT_INSTRUCTIONS = (
    "Result counts and pagination: a query_text2sql result returns only the FIRST PAGE "
    "of matches, not the complete set. The result_count field is the number of rows on "
    "this page (at most rows_per_page, currently 50), NOT the total number of matching "
    "titles. When has_more is true, or when result_count equals rows_per_page (a full "
    "page), there are more matches than shown and the true total is unknown: do NOT state "
    "a specific number of results ('there are 50 movies') and do not imply the list is "
    "exhaustive. Instead speak qualitatively ('here are some of the many…', 'a first "
    "selection…', 'among the top matches…') or say there are at least that many. Only "
    "state an exact total when has_more is false AND it is page 1, so the whole result "
    "set fits on one page; then result_count is the true total. Never present the "
    "first-page count as the definitive number of results. "
    # VOICE-AGENT-240: do not walk pages to "complete" a listing. The screen shows the
    # first page and the user pages through it; calling page 2, 3, ... on your own only
    # repaints the grid to the LAST page fetched, out of sync with what you say (measured
    # on "list movies in the sight and sound list", 2026-10-26: the screen stopped on
    # offset 100 while the answer described the top of the list).
    "For a listing or any on-screen result set, call query_text2sql ONCE, with page 1, and "
    "let the user ask for more: do NOT request page 2, 3, ... yourself to enumerate or "
    "complete a list. Only pass a higher page when the user explicitly asks to see more "
    "results."
)

# VOICE-AGENT-248. The voice client writes one sentence from the API's summary_facts
# (FASTAPI-TEXT2SQL-354): the count, the order, one extremum, in the UI language, with the units
# spelled out. It travels in the function output as `summary_line`, beside the rows, and the same
# sentence is the caption on screen. Voice only: the text path does not send the field, and the
# sentence is built in app.js (text2SqlSummaryLine), never here, so there is one copy of it.
# 2026-11-08: typed "Which directors have made the most feature films? Top 20" came back as a
# markdown table of the twenty rows, which the subtitles read out pipe by pipe, while the screen
# already drew the same twenty bars. The text model gets the rule, and plain_subtitle_text()
# below is the deterministic guard when a model ignores it.
TEXT_RESULT_ON_SCREEN_INSTRUCTIONS = (
    "The screen already shows every result row (cards, a ranking or a table) with its values. "
    "Never repeat the rows as a list or a table and never write markdown (no table, no bullet "
    "list, no heading, no asterisks): answer in one or two plain sentences that say how many "
    "results there are, in what order, and the one extreme value, then stop. Never draw a bar, "
    "a chart or a gauge with characters (blocks, squares, dashes): the screen draws it."
)

# 2026-11-12: "répartition des interprètes de Barbie par sexe" came back as "femmes ████ 33 ·
# hommes ████", a bar chart drawn in block characters, which the subtitles showed as white boxes.
# Box drawing, block elements and geometric squares (U+2500 to U+25FF) carry no words: dropped.
# Twin of TEXT_CHART_GLYPHS in app.js, which guards the Realtime subtitles the same way.
TEXT_CHART_GLYPHS = re.compile("[─-◿⬛⬜\U0001f7e5-\U0001f7eb]+")


def plain_subtitle_text(text: str) -> str:
    """Drop the markdown a model writes despite the rule: table rows, headings, bullets, bold.

    The text is shown and read as subtitles; a markdown table reads as pipes and numbers.
    Table and separator lines are removed (the screen draws the rows), a bullet keeps its
    words, a trailing colon left by a removed table becomes a full stop.
    """
    lines = []
    for line in TEXT_CHART_GLYPHS.sub(" ", str(text or "")).splitlines():
        stripped = re.sub(r"[ 	]{2,}", " ", line.strip())
        if stripped.startswith("|") or re.fullmatch(r"[|:\- ]{3,}", stripped or "x"):
            continue
        stripped = re.sub(r"^#{1,6}\s+", "", stripped)
        stripped = re.sub(r"^(?:[-*+]|\d+[.)])\s+", "", stripped)
        lines.append(stripped)
    out = re.sub(r"\*{1,2}([^*\n]+)\*{1,2}", r"\1", " ".join(l for l in lines if l))
    out = re.sub(r"\s{2,}", " ", out).strip()
    if out.endswith(":"):
        out = out[:-1].rstrip() + "."
    return out


# Phase 3 lot D, second pass (2026-11-14): with the map of places on the iPad, the voice model
# said "I can't place markers on a map here", because nothing it read said what the screen
# draws. query_text2sql_data() now passes the API's `representation` as `on_screen` (kept by
# compact_search_for_model(), whitelisted in app.js for the Realtime output); this says what each
# value means. Shared by the Realtime and /text-chat prompts.
ON_SCREEN_INSTRUCTIONS = (
    "What the screen draws: a query_text2sql result carries on_screen, the form the screen "
    "shows the rows in. map: the places (or countries) on a world map, with numbered markers "
    "and the numbered list under it. scatter, ranked-bars, histogram, share-bar, "
    "trend-columns, timeline: a chart. chain: the lineage of remakes and adaptations. "
    "hierarchy: the rows under their groups. card-grid: poster cards. cover-flow: the "
    "poster cards as a carousel, one in the centre. entity-page: the "
    "record's page. table: a table. Never say the screen cannot show a map, a chart or a "
    "picture: describe what is on screen."
)

SUMMARY_LINE_INSTRUCTIONS = (
    "Result summary: a query_text2sql result may include summary_line, one sentence that says "
    "how many results the screen shows, in what order, and the one extreme value (for example "
    "'Eight films in collection order; the longest is Order of the Phoenix, 2 hours 18 "
    "minutes'). When it is present, say it as your summary of the list, in the user's "
    "language, with its facts unchanged: do not read the list out, do not state another "
    "count, and do not add a total it does not give. You may join it to a short sentence of "
    "your own."
)

# VOICE-AGENT-093. A query_text2sql result may carry a `name_ambiguity` object
# (from FASTAPI-TEXT2SQL-157) meaning the user named ONE entity but the database holds
# several sharing that exact name/title (homonym person, duplicate movie/serie title).
# The API only DETECTS the cluster; deciding whether to ask or to list is the client's
# job, and it hinges on the user's phrasing (singular vs plural) — which is NOT in the
# SQL. Shared by the Realtime and /text-chat prompts.
DISAMBIGUATION_INSTRUCTIONS = (
    "Same-name disambiguation: a query_text2sql result may include a name_ambiguity "
    "object with an anchor, a count, and a candidates list (each candidate has an id and "
    "a discriminator). It means the user named ONE entity (person, movie, or series) but "
    "several in the database share that exact name or title. "
    "When name_ambiguity is present AND the user asked about a SINGLE entity (for example "
    "'tell me about X', 'who is X', 'what is X about'), do NOT call a detail tool yet. "
    "First ASK the user which one they mean, naming each candidate by what distinguishes "
    "it: for a person, lead with the role (say 'the actor' vs 'the director' from the "
    "discriminator), add the birth year, and when present their known_for titles and "
    "country_of_birth (say 'the one known for 12 Years a Slave' or 'the British one'); for a "
    "movie or series, use the year and, for same-year twins, the director. The "
    "candidate's on-screen title can differ from the exact word the user said (it may be "
    "an English or alternate title), so identify candidates by year, role, director or cast, "
    "not by repeating the title. If two candidates share the same year, tell them apart by "
    "the discriminator's directors and top_cast (plus creators for a series) or by the full "
    "release_date — these are already in the discriminator, so you do NOT need a detail tool "
    "to compare director or cast. "
    "As soon as the user's answer points to ONE candidate, call that candidate's detail "
    "tool with its id and answer from the result. The choice may be DIRECT (by year, role, "
    "or ordinal), INDIRECT (by director or lead actor — match the discriminator's directors / "
    "top_cast; by a person's known_for title or country_of_birth; or 'the most recent / latest / "
    "oldest one' — resolve it with the candidates' release_date), or a CONFIRMATION of a "
    "candidate you just named ('yes', 'that one', 'focus on this one'). In every such case "
    "you already have the id, so fetch it immediately in this same turn: never reply that "
    "you lack the details, only have the list, or will look it up later without fetching "
    "first. "
    "But if the user's request was PLURAL or a listing ('list all movies called X', "
    "'how many people are named X', 'show me the X films'), do NOT ask — simply present "
    "the candidates. When name_ambiguity is absent, behave normally."
)

# VOICE-AGENT-093, text path only. Typed /text-chat is near-stateless: the server
# re-runs query_text2sql on EVERY message, so the user's follow-up choice ("the
# director") would otherwise be re-searched as if it were a new question, losing the
# candidate list. This tells the model to treat such a reply as a SELECTION and resolve
# it from the carried candidates instead of the freshly forced search.
DISAMBIGUATION_TEXT_ADDENDUM = (
    "Handling the user's choice in typed chat: when the recent conversation context "
    "contains a name_ambiguity candidate list from an earlier turn, a reply that selects "
    "among those candidates is NOT a new search, so no query_text2sql is pre-executed for "
    "it — you must act on the carried candidate list yourself. A selection can be DIRECT "
    "('the director', 'the 1965 one', 'the second'), INDIRECT ('the one directed by Nolan' — "
    "match the discriminator's directors; 'the one with De Niro' — match top_cast; for a person "
    "'the one known for 12 Years a Slave' or 'the British one' — match known_for / "
    "country_of_birth; 'the most recent one', 'the oldest' — use year and release_date), or a "
    "CONFIRMATION of a candidate you just named ('yes', 'that one', "
    "'focus on this one'). In every such case, pick the matching candidate and call its "
    "detail tool with that candidate's id from the list IMMEDIATELY in this same turn, then "
    "answer from the detail result. Do NOT reply that you will look it up, do NOT ask the "
    "user to confirm yet again, and do NOT say you only have the list or lack the details: "
    "you have the id, so fetch it now. If the selection is still genuinely ambiguous (two "
    "candidates the user's criterion cannot separate, e.g. same director), ask ONE more "
    "narrowing question instead of guessing. If the message is a NEW question unrelated to "
    "the carried candidates, call query_text2sql yourself with the user's message and "
    "answer from that."
)

# VOICE-AGENT-197. Voice only: on a deep-dive question the browser has the answer composed
# server-side from the full record (POST /deep-answer) and hands it over, because the material
# itself does not fit the data channel. The model is the voice of that answer, not its editor:
# a relay that "improves" it would reintroduce exactly the facts-from-memory the composer was
# told not to use.
DEEP_ANSWER_VOICE_INSTRUCTIONS = (
    "On a deep-dive question, a detail tool result may carry a deep_answer field, or the answer "
    "may arrive as a bracketed [Deep answer: ...] message. That text is your answer to the "
    "user's question, already prepared from the complete record. Speak it as your own answer: "
    "keep every fact and every name, add no fact of your own, and drop nothing that matters; "
    "you may smooth a word for speech. Do not announce it and never say it was prepared, "
    "received or looked up. The other fields of that result are there for follow-up questions."
)

# VOICE-AGENT-198, voice only, next to the deep-answer rule it extends.
ASK_ABOUT_RECORD_INSTRUCTIONS = (
    "The detail you receive in voice mode is compact: it carries the record's fields and only "
    "the beginning of its background, so it often lacks what a precise question needs. When the "
    "user asks about something inside a record (a character and who plays them, a role, a story "
    "arc, a scene, a theme, a production, reception or career detail) and the detail you have "
    "does not state it plainly, call ask_about_record with the question made self-contained, "
    "then speak its deep_answer. Never tell the user that something is missing, not covered, or "
    "not described before calling ask_about_record for it. Never announce that you are looking "
    "something up without calling a tool in the same turn. Do not call it when the compact "
    "detail already answers (a year, a rating, a runtime, a credit that is listed)."
)

# VOICE-AGENT-207, voice only.
PLAY_TRAILER_INSTRUCTIONS = (
    "When the user asks to see, play, watch or launch the trailer or teaser of the movie or "
    "series on screen, call play_trailer at once, without saying anything before it. If it "
    "returns ok, say nothing at all: the video is playing and the microphone stays off until it "
    "closes. If it returns ok false, say in one short sentence that there is no trailer to play "
    "here. Never call it unless the user asked for a trailer or a teaser, and never search for "
    "another title to find one."
)

# VOICE-AGENT-218, voice only. Same pattern as the trailer: the answer is already on the page
# (the "Based on" rail), so reading it costs no search. query_text2sql would get the question
# without its subject ("what is it based on?") and fail, or re-resolve a title the screen holds.
READ_BASED_ON_INSTRUCTIONS = (
    "When the user asks what the movie or series on screen is based on or adapted from, or "
    "whether it comes from a book, a novel, a manga, a comic, a play, a game or an earlier film, "
    "call read_based_on first, never query_text2sql. Answer from its based_on list: name the "
    "work, say what kind of work it is and its year when given. If the list is empty, say the "
    "catalogue records no source for it, without claiming it is an original story. If it "
    "returns ok false because no movie or series page is open, call the detail tool of the "
    "movie or series discussed in this conversation and answer from its based_on field. To say "
    "more about one source work, call get_source_work_detail with its ID_SOURCE_WORK."
)

# VOICE-AGENT-250, voice only: the third route of a follow-up, beside the search and the detail
# tools. A request about the FORM of the result on screen is neither a new search (the search is
# stateless and would answer "show it as a table" with an error) nor a detail question.
REPRESENTATION_REQUEST_INSTRUCTIONS = (
    "When the user asks to see the results already on screen in another form, without naming "
    "a new subject or filter ('show it as a table', 'as a chart', 'with the posters', 'on a "
    "timeline', 'side by side', 'as a pie', 'with the flags', 'as a scatter plot', 'on a "
    "map', 'in groups', 'as a lineage', 'as a carousel', 'en tableau', 'en graphique', 'en frise', 'côte à côte', 'en camembert', "
    "'en nuage de points', 'sur une carte', 'par groupe', 'en filiation', 'en carrousel', 'avec les affiches'), call "
    "show_results_as with that view, never query_text2sql and never a detail tool: it redraws "
    "the same rows. Then confirm in a few words. If it returns ok false, say in one short "
    "sentence that this result cannot be shown that way and name the available_views; do not "
    "search again. A request that names a new subject or filter ('Nolan's films as a table') "
    "is a new search: call query_text2sql with it. When a map of places is on screen and the "
    "user asks to zoom in or out, to see the places more closely, or to zoom on one place "
    "('zoom in on Paris', 'zoome sur Paris'), call zoom_map (with place for a named place), "
    "never query_text2sql; the user can also use the + and - buttons or pinch the map."
)  # zoom_map: VOICE-AGENT-269

# VOICE-AGENT-218, both modes: the detail field that answers "what is it based on?".
SOURCE_WORK_INSTRUCTIONS = (
    "Movie and series details carry based_on, the works they are adapted from; answer questions "
    "about a title's source from that field rather than from memory, and open a source work "
    "with get_source_work_detail and its ID_SOURCE_WORK."
)

# VOICE-AGENT-227, both modes: the detail field that answers "where was it filmed?" and "where
# does the story take place?". On 2026-10-11 "where does its story take place?" about Game of
# Thrones went to ask_about_record without a record (no_record), then to Wikipedia prose, while
# the API now returns the places on the sheet itself (FASTAPI-TEXT2SQL-329), split by role.
LOCATION_INSTRUCTIONS = (
    "Movie and series details carry locations, the places linked to the title, each with "
    "LOCATION_ROLE: 'narrative' where the story is set, 'filming' where it was shot. When a "
    "movie or series is on screen or was the last title discussed and the user asks where it "
    "was filmed or shot, or where its story takes place or is set, answer from that title's "
    "locations, calling get_movie_detail or get_series_detail with its id if you do not have "
    "them yet. Never call query_text2sql for it, and do not use ask_about_record or Wikipedia "
    "prose for it while locations has rows of the role asked. Answer only the role that was "
    "asked: a filming place is not where the story happens, and the reverse. If no row of that "
    "role is present, say the catalogue records none, and only then fall back on "
    "ask_about_record. To say more about one place, call get_location_detail with its "
    "ID_LOCATION. An episode detail carries its own locations the same way, often none: for a "
    "named episode answer from them, and fall back on the series' locations saying so. A "
    "location detail lists, besides movies and series, the episodes filmed or set there "
    "(episodes, each with its series, season and episode number)."
)

# VOICE-AGENT-225, both modes: a group's films and series are in its detail. On 2026-10-11
# "And which movie did they make together?" after "Who are the members of the Beatles?" went to
# query_text2sql as is and came back no_sql ("Which people do you mean?"). The API now returns
# the group's movies and series with member counts (FASTAPI-TEXT2SQL-325), so the answer is
# one detail call away, and "all of them" is a filter on MEMBER_SHARE, not a new search.
GROUP_WORKS_INSTRUCTIONS = (
    "Group details (get_group_detail) carry movies and series: the films and TV series the "
    "group made, each with MEMBER_COUNT, MEMBER_SHARE and MEMBER_NAMES. When a group is on "
    "screen or was the last subject of this conversation and the user asks which movies or "
    "series they made, made together, or appeared in together, answer from that group's "
    "detail movies and series, calling get_group_detail with its ID_GROUP if you do not have "
    "them yet, and never call query_text2sql for it. 'All of them', 'the whole group' or "
    "'every member' means only the items with MEMBER_SHARE = 1; otherwise say how many members "
    "took part when it matters (for example 'five of the six'). If both lists come back empty, "
    "say the catalogue has no films or series recorded for the group yet, and only then search "
    "with query_text2sql, naming the group in full."
)

VERBOSE_DETAIL_INSTRUCTIONS = (
    "Default to concise answers. If the user explicitly asks to tell me more, "
    "answer in detail, explain the full story, go deeper, or asks for a longer "
    "answer about an entity, treat that as a one-turn verbose detail request. "
    "For a verbose detail request, call the dedicated detail tool for the "
    "specific or most recently discussed entity before answering, even if you "
    "already saw a compact detail result earlier. Use the returned "
    "wikipedia_content as grounding for a noticeably longer paraphrased "
    "summary. Organize the answer around the useful sections that are present, "
    "such as intro, plot, production, reception, career, or biography. Do not "
    "read Wikipedia content verbatim, do not quote long passages, and do not "
    "invent facts. After that response, return to concise answers unless the "
    "user asks for detail again."
)

# VOICE-AGENT-105. The forced query_text2sql result is only a search-index shell
# (identifiers, title, year, runtime, tagline); it never carries plot, cast, production,
# release, or reception data — those live only in the detail tool's wikipedia_content.
# Without this, the model read the shell as the whole record and told the user the
# background was "not in the database" while the data sat one get_*_detail call away
# (Backrooms 2026, 2026-07-17). Shared by the Realtime and /text-chat prompts.
GROUNDED_ABSENCE_INSTRUCTIONS = (
    "The query_text2sql result is only a search-index shell (identifiers, title, year, "
    "runtime, rating, tagline). It is NOT the full record: it does not contain plot, cast, "
    "crew, production, release, or reception data, which live only in the dedicated detail "
    "tool's wikipedia_content. Therefore, before telling the user that the plot, story, "
    "production, release, reception, or any background detail is missing, unavailable, or "
    "not in the database, you MUST first call the dedicated detail tool (for example "
    "get_movie_detail with the entity id) for the entity in question and inspect its "
    "wikipedia_content. Only state that something is absent after that detail fetch has "
    "returned and genuinely lacks it. Never conclude from the search result alone that "
    "plot, production, or reception data does not exist."
)

# VOICE-AGENT-185. The follow-up that names nobody. Measured twice in one session on
# 2026-09-22, both on the same Parasite page: "And tell me about the director of this movie?"
# (15:06) and "And who are the name of the actors?" (15:41). Both went to query_text2sql as
# bare text, both came back with "Complex entity resolution is required before SQL generation"
# and zero rows, both cost a blanked screen, a red error and 9 to 11 seconds before the model
# re-routed itself to the right tool.
#
# The cause is in the sentence above this one: the routing rule opens with "When the user asks
# a cinema, movie, TV, ACTOR, director ... question, call query_text2sql", so a follow-up about
# the actors matches on the keyword, while the detail-tool sentence speaks of "a specific
# returned entity" and does not obviously cover "the actors" of a film already on screen.
#
# What makes the search the wrong tool here is not the topic, it is the missing subject:
# /search/text2sql is STATELESS. It receives one question and nothing else, no conversation,
# no screen. Handed "who are the actors?", it correctly answers that it cannot tell which film
# is meant. So the rule is written about the subject, not about a list of topics: a list would
# be whack-a-mole, since the two measured cases had different topics (cast, then director).
FOLLOW_UP_ROUTING_INSTRUCTIONS = (
    "Follow-up questions that name no entity: query_text2sql is a STATELESS search. It receives "
    "your question text and nothing else, with no memory of this conversation and no knowledge "
    "of what is on screen. Therefore, when the user's question refers to an entity already "
    "resolved in this conversation rather than naming one ('this movie', 'the actors', 'its "
    "director', 'the budget', 'her other films'), you MUST call that entity's dedicated detail "
    "tool with its id, never query_text2sql. Sending such a question to query_text2sql cannot "
    "work: with no title or name in the text, the search has nothing to resolve and returns an "
    "error instead of an answer. This holds even when the question is about a topic the search "
    "handles for a NEW subject, such as actors, directors, box office or awards: what decides "
    "the tool is whether the question names its own subject, not what the question is about. "
    "If the user genuinely starts a new search, they will name the new title or person, and "
    "query_text2sql is then the right call. "
    # VOICE-AGENT-217: the half-named follow-up. On 2026-10-10 three questions went to the search
    # with the user's pronoun in them ("Which movies did he direct with Leonardo DiCaprio?", "his
    # 10 best-rated ones", "his record"): each named SOMETHING, so the rule above did not stop
    # them, and the API answered for nobody (50 unfiltered DiCaprio films, the 10 best films of
    # all time, a clarifying question). The browser now returns such a call once; this is the
    # rule that should make that unnecessary.
    "A question that names one thing but refers to a person with a pronoun (he, she, him, his, "
    "her; il, elle, lui, son, sa, ses) is half-named: when you send it to query_text2sql, "
    "replace each such pronoun with the full name of the person it refers to, which is the "
    "person on screen or the last person named in this conversation, so 'Which movies did he "
    "direct with Leonardo DiCaprio?' after Martin Scorsese becomes 'Which movies did Martin "
    "Scorsese direct with Leonardo DiCaprio?' and 'only his 10 best-rated ones' after Pedro "
    "Pascal becomes 'the 10 best-rated films and TV series of Pedro Pascal'. Never send the "
    "pronoun itself to the search. "
    # VOICE-AGENT-225: the same rule for a group. "they", "them" and "their" after a band or a
    # troupe stand for the group, and the search cannot know which one either.
    "The same holds for a group: when they, them or their (ils, elles, eux, leur, leurs) refer "
    "to a band, troupe or other group on screen or named last, replace them with the group's "
    "full name, so 'Which movies did they make together?' after the Beatles becomes 'Which "
    "movies did The Beatles make together?', and first check whether the group's detail "
    "already answers it."
)

# VOICE-AGENT-210. Voice only: the browser attaches `record_detail` to a query_text2sql output
# when the search resolved to ONE record and the screen opened that record's full page. Before
# this, a search for "Stanley Kubrick" handed the model one line ("Here's the information for
# Stanley Kubrick") while the screen showed 53 credits, and the model said twice that it could
# not take the user through his career. The text path does not need it: /text-chat forces the
# detail call server-side.
SINGLE_RECORD_DETAIL_INSTRUCTIONS = (
    "When a query_text2sql result carries record_detail, the search found exactly one title or "
    "person and the screen is showing that record's full page: record_detail is what that page "
    "shows (for a person, credits lists the films and series on screen with years and roles). "
    "Answer from it as fully as from a detail tool result, and never say you cannot go through a "
    "filmography or a career that record_detail lists."
)

# VOICE-AGENT-158. Sent only on a turn that carries an image. The API has already done the
# reading and the resolving: its vision pre-stage turns the picture into a question in words,
# composes it deterministically, and answers it with the ordinary pipeline. What the model must
# not do is take the picture back into its own hands — it never saw it, and the one thing it
# knows about it is a `vision_evidence` block written by another model. Hence three rules that
# all say the same thing in different situations: report the reading, do not extend it.
VISION_TURN_INSTRUCTIONS = (
    "This turn carries a photo the user sent. You did not see the image: a vision model read "
    "it server-side, and everything known about it is in the query_text2sql result's "
    "vision_evidence field — hints (what kind of picture it is, any title text, a credits "
    "block, faces, era and genre cues), ranked candidates each with the evidence that supports "
    "it, the selected candidate, and composed_question, which is the question the database "
    "actually answered. Base your answer on that block and on the rows returned beside it, "
    "never on what you would guess a poster of this description shows. "
    "Speak as someone who recognises the picture at a glance, not as someone describing how it "
    "was processed: open with the title, and if a clue helps, give it as a natural observation "
    "in a few words ('the one facing out on your Kubrick shelf', 'Ridley Scott's name is on the "
    "credits'). Never narrate the reading or the matching: no 'the image was read as', 'the "
    "vision model', 'it matched', 'identified', 'a possible match', 'candidate', 'the "
    "catalogue', and never list everything that is in the picture. "
    "Never name a person from the picture on the vision reading alone: a face can be put on the "
    "wrong name while the film is right. Name someone only when the returned record credits "
    "them, and then say who they play from the credits ('Vincent Lindon plays Valjean'), not "
    "where they stand on the poster. A name listed in vision_evidence.credits_check.removed is "
    "not in this work: never say it. "
    "Never present a title the API did not return. If vision_evidence.candidates is "
    "empty, or the result has no rows and no selected candidate, say plainly that you cannot "
    "tell what it is, and say in one short clause what you do see in it — a plausible guess is "
    "the one answer this feature must never give. If several candidates are close (dominant is "
    "false), ask which one the user means in a single short question that names them ('The "
    "film, or the whole Kubrick box set?'), instead of picking one silently and instead of "
    "explaining why there are two. If about_image is true the question was about the picture itself "
    "and is answered from the pixels: answer from the hints and do not go looking for a title. "
    "If authoritative_empty is true the image has nothing of cinema in it: say so, and do not "
    "search. "
    "The photo stays attached for the rest of the conversation, so a follow-up about the entity "
    "you just identified is answered from that entity with the detail tools, without any new "
    "reading of the image."
)

# VOICE-AGENT-158. The four picture failures arrive as HTTP 200 with an ordinary response body
# (FASTAPI-TEXT2SQL-114), so nothing upstream turns them into an error the user can read. They
# are not equivalent and must not collapse into one apology: a purged image is the user's cue to
# send the photo again, a provider failure is a retry, and the two are a month apart in cause.
# VOICE-AGENT-158. The four image failures, each as the sentence the user should read. Written
# here rather than left to the model on purpose: asked merely not to mention `image_ref_invalid`,
# it printed the code and the filename anyway, twice, because the raw `error` string sits right
# beside the instruction and reads like the answer. A fixed sentence is not a prompt to follow, it
# is a value to relay, and it also keeps the four cases distinct — a purged photo, a mount problem,
# a bad reference and a provider failure ask for four different things from the user.
VISION_ERROR_MESSAGES = {
    "image_gone": (
        "That photo is no longer on the server: pictures are kept for thirty days and this one is "
        "past that. Send it again with the eye button and I will read it."
    ),
    "image_missing": (
        "That photo could not be found on the server, although it should still be there. That is "
        "on my side, not yours. Sending it again with the eye button is the quickest way round it."
    ),
    "image_ref_invalid": (
        "I lost track of that photo. Send it again with the eye button and ask your question."
    ),
    "vision_failed": (
        "I could not read that photo this time. It is worth trying again."
    ),
}


def vision_error_notice(error_code: Any) -> dict[str, str] | None:
    """The user-facing sentence for an image failure, or None (VOICE-AGENT-158).

    The four codes arrive with HTTP 200 and an ordinary response body, so nothing before this
    point turns them into something a user can act on.
    """
    code = str(error_code or "").strip()
    message = VISION_ERROR_MESSAGES.get(code)
    return {"code": code, "message": message} if message else None


# VOICE-AGENT-180. The voice path's framing sentence, and the only thing about a picture turn
# that differs between the two modes: the block arrives as an injected conversation item rather
# than as a tool result the model asked for, because the user pressed a button and the model was
# not party to it. Everything substantive stays in VISION_TURN_INSTRUCTIONS above, written once
# and shared, which is what keeps the two modes from drifting the way VOICE-AGENT-112 did.
VISION_VOICE_TURN_INSTRUCTIONS = (
    "A photo can arrive mid-conversation, because the user can send one while speaking to you. "
    "It reaches you as a bracketed [Photo turn: ...] message carrying a query_text2sql result "
    "you did not call for: the browser deposited the picture, the API read it and answered it, "
    "and that result is what you are given. Read it exactly as you would read a tool result of "
    "your own, answer from it straight away, and never call query_text2sql for that photo "
    "yourself: you have no way to reach the image, and the reading has already been paid for."
)

VISION_ERROR_INSTRUCTIONS = (
    "If the input says the photo could not be used, your whole answer is the sentence it gives "
    "you, word for word and nothing added: it already says what happened and what to do. Never "
    "print an error code, a filename or an image reference — those are internal tool values, like "
    "the ID_* fields, and quoted back they read as a defect report instead of an answer. Never "
    "answer a picture question from your own knowledge when the photo could not be read."
)

# VOICE-AGENT-143. Neither prompt carried a date, so the agent had no clock: on 2026-07-29 it
# answered "what was the last episode that aired?" with episode 5 and filed episodes 6 to 8
# under "future air dates" — three days after episode 6 went out, and two turns after the app
# itself had displayed that date on screen. Pretraining cannot supply this: the database is
# fed nightly, so the rows most worth talking about are exactly the ones whose dates sit
# within days of now, which is precisely where a clockless reading fails.
#
# Note the asymmetry with the SQL side: the API needs no notion of today (MySQL has CURDATE(),
# and "recently" is generated as an ORDER BY rather than a date filter). It is the AGENT that
# needs it, to read an air date and to pick the tense of the verb.
#
# The zone is explicit rather than UTC because "did it air last night" is asked in a local
# day, not in UTC. Recomputed per request (per session on the voice path), never frozen into
# a module constant — a constant would be correct for one day and wrong every day after.
AGENT_TIMEZONE_NAME = (os.getenv("AGENT_TIMEZONE") or "Europe/Paris").strip() or "Europe/Paris"

_WEEKDAY_NAMES = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")


def agent_now() -> tuple[datetime, str]:
    """Current time in the configured zone, plus the zone name to state in the prompt.

    Falls back to UTC when the zone cannot be loaded (unknown name, or a slim image whose
    tzdata is missing). A date a couple of hours off is still incomparably better than no
    date at all, so this must never raise into a session or a turn.
    """
    try:
        zone = ZoneInfo(AGENT_TIMEZONE_NAME)
    except Exception:
        return datetime.now(timezone.utc), "UTC"
    return datetime.now(zone), AGENT_TIMEZONE_NAME


def current_date_line() -> str:
    """One dated sentence, short enough to sit next to the data the model is reading."""
    now, zone_name = agent_now()
    # Weekday from a fixed tuple, not strftime("%A"): %A follows the process locale, so a
    # container started with a French locale would inject a French weekday into an English
    # prompt.
    return (
        f"Today's date is {_WEEKDAY_NAMES[now.weekday()]} {now.strftime('%Y-%m-%d')} "
        f"({zone_name})."
    )


# VOICE-AGENT-149. VOICE-AGENT-143 gave the agent a clock and it works: on 2026-08-02 the
# model read an air date, compared it to today, and SAID the comparison out loud ("its air
# date is August 9, 2026, which is in the future compared with today") while presenting that
# episode as the last one aired. What was missing is not the clock, it is what to do when the
# clock and a tool row disagree: a row labelled "last aired episode" outranked the model's own
# arithmetic. The same day, the same build made the mirror error on a film, calling Anora
# "still in the future" two years after its release, which is the proof that this is an absent
# rule rather than a bias in one direction.
#
# Three things this text has to do, and the third is the one that is easy to forget: forbid
# the observed phrasing. An agent that narrates the contradiction instead of resolving it tells
# the viewer the app knows it is wrong and is speaking anyway, worse on camera than a plain
# mistake.
#
# The same-day convention is deliberate (decided with Philippe, 2026-08-03): a date equal to
# today counts as scheduled for today, not as already happened. HBO airs on Sunday evening US
# time, which is Monday morning in Europe/Paris, so an episode dated today has usually NOT been
# seen by anyone when the question is asked in the morning. "Airs today" is the answer that
# cannot be wrong either way.
DATE_PRECEDENCE_RULE = (
    "When a date disagrees with what a row is called, the date wins. A date later than today "
    "has not happened, whatever the row that carries it is labelled, including a row returned "
    "as the latest, last, or most recent one. Never present such a record as released, aired, "
    "or broadcast: name the most recent record whose date is strictly before today, or say you "
    "do not have one. A date equal to today is happening today, so say it comes out today or "
    "airs today rather than calling it the last one that already aired. Resolve this silently: "
    "never say aloud that a date is in the future compared with today, or otherwise narrate the "
    "contradiction. State the correct fact instead. "
    # VOICE-AGENT-149, second pass. Telling the model to compare dates is not enough: on
    # 2026-08-03 it read Anora's DAT_RELEASE of 2024-10-14, had today's date in the same
    # payload, and still answered "its release date is later than today, so I can't treat it
    # as already released", dropping a correct row from the answer. The comparison is
    # therefore done in code and handed over as a verdict, so the only thing left to the
    # model is reading a word.
    "Every row and record carries `_date_status`, computed by the application against today's "
    "date: `past` means it has already happened, `today` means it happens today, `future` means "
    "it has not happened yet. That field is authoritative. Never work out the comparison "
    "yourself and never override it with what you believe about a title: if `_date_status` says "
    "`past`, the record is out and you speak of it in the past, even if you remember it as "
    "recent or forthcoming. When a record carries no `_date_status`, say nothing about whether "
    "it has happened. "
    # VOICE-AGENT-155, second pass, and the sentence above is exactly what broke it. On
    # 2026-08-06 the season payload carried `episode_air_status` with `last_aired` spelled
    # out, the model read it — it named episode 7 and its date correctly — and then hedged
    # three times: "without an episode-level date status, I can't confirm it as already
    # aired". It was obeying "say nothing when a record carries no `_date_status`", since the
    # verdict deliberately rides on the payload rather than inside the episode records. The
    # rule and the payload disagreed, and the rule won. Naming the field closes that gap.
    "A season sheet carries `episode_air_status` instead of a per-episode field, computed by "
    "the application against today's date and just as authoritative: `last_aired` is the most "
    "recent episode that HAS already aired, `next_airing` is the next one that has NOT aired "
    "yet, `season_last_air_date` is the date the season ends, and `aired_count` and "
    "`upcoming_count` say how many fall on each side. Answer episode timing questions straight "
    "from it, in the past tense for `last_aired` and the future tense for `next_airing`. Never "
    "say that per-episode status is missing and never hedge about it: every episode outside "
    "`upcoming_count` has aired."
)

# VOICE-AGENT-149. The date columns worth a verdict, per entity. Deliberately a named list and
# not "every DAT_ column": DAT_CREAT is a bookkeeping timestamp, and annotating it would spend
# payload budget to tell the model that a database row was created in the past.
_DATE_STATUS_COLUMNS = (
    "DAT_RELEASE",     # movie
    "DAT_FIRST_AIR",   # serie start
    "DAT_LAST_AIR",    # serie end, so a running show can be told from a finished one
    "DAT_AIR",         # episode
    "DEATHDAY",        # person, the one date whose tense is never neutral
)


def _date_status(value: Any, today: date) -> str | None:
    """`past`, `today` or `future` for one date value, or None when it is not a date.

    Accepts what the API actually returns: a date, a datetime, or an ISO-ish string. Anything
    unparseable returns None rather than a guess, because a wrong verdict here is worse than
    no verdict: the prompt tells the model to stay silent when the field is absent.
    """
    if value in (None, ""):
        return None
    if isinstance(value, datetime):
        parsed = value.date()
    elif isinstance(value, date):
        parsed = value
    else:
        try:
            parsed = date.fromisoformat(str(value)[:10])
        except ValueError:
            return None
    if parsed < today:
        return "past"
    if parsed == today:
        return "today"
    return "future"


def _date_status_map(record: Any, today: date) -> dict[str, str]:
    """The verdicts for one record, keyed by the column they were computed from."""
    if not isinstance(record, dict):
        return {}
    out = {}
    for column in _DATE_STATUS_COLUMNS:
        status = _date_status(record.get(column), today)
        if status:
            out[column] = status
    return out


def _episode_air_summary(detail: Any, today: date) -> dict[str, Any] | None:
    """Which episodes have aired, decided in code (VOICE-AGENT-155).

    Same lesson as VOICE-AGENT-149, one level deeper: `_date_status` only ever looked at the
    TOP of a payload, so a season sheet carried a verdict for its own DAT_AIR and none for the
    eight episodes underneath it. Asking the model to compare eight dates to today is the
    arithmetic that ticket already proved it loses.

    The verdict rides on the payload, never inside the episode records: those dicts are what
    the browser renders episode cards from, and a key added inside would surface on screen.

    It also disarms the placeholder trap. An unaired episode arrives titled "Episode 8" with
    VOTE_AVERAGE 1.0 — a rating nobody gave it. Left unflagged, that is a 1-out-of-10 the
    model would happily read aloud for an episode that does not exist yet.
    """
    episodes = detail.get("episodes") if isinstance(detail, dict) else None
    if not isinstance(episodes, list) or not episodes:
        return None

    def brief(ep: dict[str, Any]) -> dict[str, Any]:
        return {
            "EPISODE_NUMBER": ep.get("EPISODE_NUMBER"),
            "TITLE": ep.get("TITLE"),
            "DAT_AIR": str(ep.get("DAT_AIR") or "")[:10],
        }

    aired: list[dict[str, Any]] = []
    upcoming: list[dict[str, Any]] = []
    for episode in episodes:
        if not isinstance(episode, dict):
            continue
        status = _date_status(episode.get("DAT_AIR"), today)
        if status == "future":
            upcoming.append(episode)
        elif status:
            aired.append(episode)

    if not aired and not upcoming:
        return None

    def air_key(ep: dict[str, Any]) -> str:
        return str(ep.get("DAT_AIR") or "")[:10]

    summary: dict[str, Any] = {
        "as_of": today.isoformat(),
        "episodes_listed": len(episodes),
        "aired_count": len(aired),
        "upcoming_count": len(upcoming),
    }
    # VOICE-AGENT-155 second pass: the block said what had NOT aired and left what HAD aired
    # implicit, so the model hedged on the half that was certain. State both.
    summary["verdict"] = (
        "Computed in code against as_of. last_aired HAS already aired: speak of it in the "
        "past. next_airing has NOT aired: speak of it in the future. Do not recompute this "
        "and do not hedge about missing per-episode status."
    )
    if aired:
        summary["last_aired"] = brief(max(aired, key=air_key))
    if upcoming:
        summary["next_airing"] = brief(min(upcoming, key=air_key))
        summary["season_last_air_date"] = max(air_key(e) for e in upcoming)
        summary["upcoming_warning"] = (
            "The episodes counted in upcoming_count have NOT aired yet. Their titles and "
            "ratings are placeholders the database fills in advance, never a real title or "
            "a real score: do not quote them, and never present such an episode as broadcast."
        )
    elif aired:
        summary["season_last_air_date"] = max(air_key(e) for e in aired)
    return summary


def current_date_instructions() -> str:
    return (
        current_date_line()
        + " Compare every date you read against it before you speak. This database is "
        "refreshed every night and holds records more recent than anything in your "
        "training, so never date a record from your own memory. A release, broadcast, or "
        "death date on or before today has already happened: speak of it in the past. A "
        "later date has not happened yet: speak of it in the future. Never describe a "
        "title or an episode as upcoming, unreleased, still to come, or not yet aired "
        "when its date is today or earlier, and never read a missing rating on such a "
        "record as proof that it has not come out. This applies to dates you find in the "
        "tool results and to dates quoted earlier in this conversation alike. "
        + DATE_PRECEDENCE_RULE
    )


def current_date_guardrail() -> str:
    """The dated line plus the precedence rule, short enough to travel WITH a tool result.

    VOICE-AGENT-143 established the lesson this reuses: a rule about dates has to sit next to
    the dates. In the instructions it is the tail of ~4500 words of operational prose, read at
    session creation, several turns before the row it should have governed. Riding on the tool
    payload, it is read at the moment the model reads the air date.
    """
    return current_date_line() + " " + DATE_PRECEDENCE_RULE


def realtime_session_config(
    voice: str = DEFAULT_REALTIME_VOICE,
    *,
    structured_card_focus: bool = True,
    soul: Soul | None = None,
) -> dict[str, Any]:
    selected_voice = voice if voice in SUPPORTED_VOICES else DEFAULT_REALTIME_VOICE
    realtime_model = os.getenv("OPENAI_REALTIME_MODEL", DEFAULT_REALTIME_MODEL).strip() or DEFAULT_REALTIME_MODEL
    # VOICE-AGENT-103: persona comes from SOUL.md, not from inline prose. VOICE-AGENT-118:
    # that persona is now one of several (`soul_instructions` = persona + non-negotiable core)
    # and it owns the length delta that used to be hardcoded here. Only the operational
    # instructions below stay inline.
    active_soul = soul or resolve_soul()
    instructions = (
        soul_instructions(active_soul)
        + " " + persona_length_instructions(active_soul, spoken=True)
        + " When the user asks a "
        "cinema, movie, TV, actor, director, production company, award, "
        "location, ranking, database, reporting, analytics, or text-to-SQL "
        "question, call query_text2sql with the user's spoken request as "
        "plain text. When the user asks for details about a specific returned "
        "entity, call the dedicated detail tool with that entity ID "
        "(ID_LOCATION for locations, never the Wikidata Q-id; ID_SOURCE_WORK for "
        "source works). "
        "Seasons use ID_SERIE plus SEASON_NUMBER; "
        "episodes use ID_SERIE, SEASON_NUMBER, and EPISODE_NUMBER. For example, "
        "for a movie plot, call get_movie_detail with ID_MOVIE. Pass "
        "ui_language to search and detail tools, using fr for French "
        "questions and en otherwise. Use returned detail fields to "
        + ("respond in a short spoken summary by default. "
           if active_soul.slug not in PERSONA_RESPONSE_LENGTHS
           else "respond in the selected persona's usual style and length. ")
        + "When wikipedia_content is "
        "returned for an entity, use it as grounding for questions asking "
        "for background, history, biography, plot context, or explanatory "
        "details. IDs are internal tool arguments only: never mention IMDb, "
        "Wikidata, TMDb, TVDB, ID_* fields, or any other database identifiers "
        "in user-facing spoken answers. Use entity names and titles; include "
        "the visible year or subtitle when it distinguishes duplicate titles. "
        "Do not recite result or card numbers unless the user explicitly asks "
        "for numbered output."
    )
    instructions += (
        " " + persona_verbose_instructions(active_soul)
        # VOICE-AGENT-197: right after the verbose rule, because in voice mode a verbose detail
        # request now comes back as a deep answer.
        + " " + DEEP_ANSWER_VOICE_INSTRUCTIONS
        + " " + ASK_ABOUT_RECORD_INSTRUCTIONS  # VOICE-AGENT-198
        + " " + PLAY_TRAILER_INSTRUCTIONS  # VOICE-AGENT-207
        + " " + READ_BASED_ON_INSTRUCTIONS  # VOICE-AGENT-218
        + " " + REPRESENTATION_REQUEST_INSTRUCTIONS  # VOICE-AGENT-250
        + " " + SOURCE_WORK_INSTRUCTIONS  # VOICE-AGENT-218
        + " " + LOCATION_INSTRUCTIONS  # VOICE-AGENT-227
        + " " + GROUP_WORKS_INSTRUCTIONS  # VOICE-AGENT-225
        + " " + RECOVERY_INSTRUCTIONS
        + " " + RESULT_COUNT_INSTRUCTIONS
        + " " + persona_summary_line_instructions(active_soul)  # VOICE-AGENT-248, voice only
        + " " + ON_SCREEN_INSTRUCTIONS  # phase 3 lot D, second pass
        + " " + DISAMBIGUATION_INSTRUCTIONS
        + " " + GROUNDED_ABSENCE_INSTRUCTIONS
        # VOICE-AGENT-185: after GROUNDED_ABSENCE, which sends the model to the detail tool
        # for missing background. This one sends it there for a missing SUBJECT, which is the
        # other half of the same reflex.
        + " " + FOLLOW_UP_ROUTING_INSTRUCTIONS
        + " " + SINGLE_RECORD_DETAIL_INSTRUCTIONS  # VOICE-AGENT-210
        # VOICE-AGENT-180: carried by every session rather than injected with the photo, for two
        # reasons. A picture turn arrives unannounced, so the rules have to be in place before it
        # does; and the rules must still hold on the FOLLOW-UP turns, which carry no block of
        # their own ("the photo stays attached, answer from the entity you identified"). The
        # alternative was a copy of this prose in app.js, which is the drift VOICE-AGENT-112 cost
        # a release to repair.
        + " " + VISION_VOICE_TURN_INSTRUCTIONS
        + " " + VISION_TURN_INSTRUCTIONS
        + " " + VISION_ERROR_INSTRUCTIONS
        + (" " + PERSONA_SEARCH_SCOPES[active_soul.slug] if active_soul.slug in PERSONA_SEARCH_SCOPES else "")
        # VOICE-AGENT-143: the date is resolved here, at session creation, so a session that
        # spans midnight keeps the date it opened with. Acceptable: a session lasts minutes.
        + " " + current_date_instructions()
    )
    tools = [
        {
            "type": "function",
            "name": "query_text2sql",
            "description": (
                "Forward a natural-language user question to the local "
                "FastAPI/FastMCP text2sql app and return its answer. Pass the question "
                "through unchanged: this tool resolves entities from the user's own "
                "wording, so rewriting it makes results worse, not better."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    # VOICE-AGENT-150, second pass. Measured against the production API on
                    # 2026-08-06, during the video #4 rehearsal: "What is everyone watching
                    # right now on HBO?" returns 50 rows. The model padded it into "... Show
                    # currently popular or trending HBO shows and movies." on the FIRST call,
                    # before any recovery, and that returns 0. The added word "movies" makes
                    # the API switch from a plain series query to a movie+series UNION whose
                    # projection has no POPULARITY column, while the ORDER BY still sorts on
                    # it (tracked API-side as FASTAPI-TEXT2SQL-193). Two rewrites, two empty
                    # results, 47 seconds of dead air and an on-camera "no matches came back",
                    # for a question that worked exactly as spoken.
                    "query": {
                        "type": "string",
                        "description": (
                            "The user's question, VERBATIM. Send exactly what they said. Do "
                            "not expand it, do not add synonyms, platform names, or "
                            "clarifying clauses, and do not merge it with your own "
                            "restatement: entity resolution runs on the user's words, and "
                            "padding the question breaks it."
                        ),
                    },
                    "ui_language": {
                        "type": "string",
                        "description": (
                            "Language code for the answer, such as en or fr. "
                            "Use en unless the user asks for another language."
                        ),
                    }
                },
                "required": ["query"],
                "additionalProperties": False,
            },
        }
    ] + detail_tool_definitions() + [
        ask_about_record_tool_definition(),
        play_trailer_tool_definition(),
        read_based_on_tool_definition(),  # VOICE-AGENT-218
        show_results_as_tool_definition(),  # VOICE-AGENT-250
        zoom_map_tool_definition(),  # VOICE-AGENT-269, browser-handled
        describe_agent_tool_definition(),  # VOICE-AGENT-259, browser-handled
    ]
    if structured_card_focus:
        instructions += (
            " Search results may include a visible_results list whose index "
            "values match the 1-based result cards shown in the browser. "
            "Immediately before speaking about, comparing, recommending, or "
            "summarizing a specific visible result card, call focus_result_card "
            "with that card's index as a silent UI action. After the tool "
            "returns, speak naturally using the card title, adding the "
            "subtitle or year when it disambiguates duplicates. Do not say "
            "the result or card number unless the user explicitly asks for "
            "numbered output. Use only indexes present in visible_results; "
            "do not call focus_result_card for hidden cards, aggregate rows, "
            "or entity detail pages. When you go through several results in "
            "turn, call focus_result_card for each card at the moment you "
            "mention it, so the on-screen highlight follows the card you are "
            "naming; present the list conversationally without spoken position "
            "numbers."
            # VOICE-AGENT-120: an earlier nudge asked the model to focus each candidate during a
            # disambiguation question; it worked mechanically but the model front-loads the calls
            # (all candidates focused in a burst at the start), so the highlight raced ahead of the
            # voice instead of following it. Removed. Same-title disambiguation highlight is driven
            # client-side on the audio-transcript timeline instead (app.js).
        )
        tools.append(focus_result_card_tool_definition())
    return {
        "type": "realtime",
        "model": realtime_model,
        "instructions": instructions,
        "audio": {
            "input": {
                # VOICE-AGENT-100: server-side noise reduction, applied BEFORE turn detection
                # and transcription. The browser already sets echoCancellation/noiseSuppression
                # on getUserMedia, but it was not enough: the voice log carried transcripts of
                # room noise in other languages (despite language="en") and, worse, snippets of
                # the assistant's own speech ("There are several", "Let me") echoed back as user
                # turns — each a phantom turn that fires a real query_text2sql. near_field is the
                # profile for a mic held close to the face (phone/tablet in hand).
                "noise_reduction": {"type": "near_field"},
                # VOICE-AGENT-102 (no language lock by default) + VOICE-AGENT-128 (domain
                # bias). Built together on purpose: the two tickets pull on the same lever,
                # and the prompt is what keeps accuracy up once the language pin is gone.
                "transcription": realtime_transcription_config(),
                "turn_detection": realtime_turn_detection_config(),
            },
            "output": {"voice": selected_voice},
        },
        "tools": tools,
        "tool_choice": "auto",
        # VOICE-AGENT-205: the transcriber's token logprobs, so client.log says how sure it
        # was. A broken fragment and a clean sentence look alike in user_transcript otherwise.
        "include": ["item.input_audio_transcription.logprobs"],
    }


def live_session_config(
    voice: str = DEFAULT_REALTIME_VOICE,
    *,
    structured_card_focus: bool = True,
    soul: Soul | None = None,
) -> dict[str, Any]:
    """Split the spoken Live prompt from the existing grounded tool workflow.

    The Responses backend owns the tools. Keep the older Realtime configuration as the
    source of the operational prompt and tool definitions, including bench coverage.
    """
    active_soul = soul or resolve_soul()
    backend = realtime_session_config(
        voice, structured_card_focus=structured_card_focus, soul=active_soul
    )
    tools = [{**tool, "strict": False} for tool in backend["tools"]]
    live_instructions = (
        soul_instructions(active_soul)
        + " " + persona_length_instructions(active_soul, spoken=True)
        + " Speak naturally and briefly. Stop speaking when interrupted and listen. "
        "Delegate cinema, movie, television, people, database, result, detail, "
        "picture, and on-screen action requests to the backend. Delegate follow-up "
        "questions, corrections, and requests to change the result view as well. "
        "The backend has the catalogue tools and grounding rules. Use its findings "
        "to answer in the user's language. Never invent database facts or identifiers."
    )
    return {
        "model": os.getenv("OPENAI_LIVE_MODEL", DEFAULT_LIVE_MODEL).strip() or DEFAULT_LIVE_MODEL,
        "instructions": live_instructions,
        # Live owns reply timing. The legacy REALTIME_VAD_EAGERNESS setting is not
        # part of this protocol; keep the documented Live default explicit so the
        # session.started diagnostic reports the choice made for this session.
        "speech_eagerness": "medium",
        "audio": {"output": {"voice": backend["audio"]["output"]["voice"]}},
        "delegation": {
            "type": "responses",
            "responses": {
                "model": os.getenv("OPENAI_TEXT_MODEL", "gpt-6-sol").strip() or "gpt-6-sol",
                "instructions": backend["instructions"],
                "tools": tools,
                "tool_choice": "auto",
                "parallel_tool_calls": False,
            },
        },
    }


def text_tool_definitions() -> list[dict[str, Any]]:
    return [
        {
            "type": "function",
            "name": "query_text2sql",
            "description": (
                "Forward a natural-language user question to the local "
                "FastAPI/FastMCP text2sql app and return its answer."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {
                        "type": "string",
                        "description": "The user's question as text.",
                    },
                    "ui_language": {
                        "type": "string",
                        "description": (
                            "Language code for the answer, such as en or fr. "
                            "Use en unless the user asks for another language."
                        ),
                    },
                    "page": {
                        "type": "integer",
                        "description": (
                            "Result page number, almost always 1. Use 1 for a new query "
                            "and for any listing. Only pass a higher page when the user "
                            "explicitly asks to see more results; never walk pages on your "
                            "own to enumerate or complete a list (VOICE-AGENT-240)."
                        ),
                    },
                    "question_hashed": {
                        "type": "string",
                        "description": "Cached question hash for follow-up pages.",
                    },
                },
                "required": ["query"],
                "additionalProperties": False,
            },
        }
    ] + detail_tool_definitions()


def extract_response_text(response_body: Any) -> str:
    if not isinstance(response_body, dict):
        return ""
    output_text = str(response_body.get("output_text") or "")
    if output_text:
        return output_text

    fragments: list[str] = []
    for output_item in response_body.get("output", []):
        if not isinstance(output_item, dict):
            continue
        for content in output_item.get("content", []):
            if isinstance(content, dict) and content.get("type") in {"output_text", "text"}:
                fragments.append(str(content.get("text", "")))
    return "\n".join(fragment for fragment in fragments if fragment).strip()


def multipart_form_data(fields: dict[str, str]) -> tuple[bytes, str]:
    boundary = f"----realtime-{uuid.uuid4().hex}"
    chunks: list[bytes] = []

    for name, value in fields.items():
        chunks.append(f"--{boundary}\r\n".encode("utf-8"))
        chunks.append(
            f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode("utf-8")
        )
        chunks.append(value.encode("utf-8"))
        chunks.append(b"\r\n")

    chunks.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), boundary


def transcription_file_extension(content_type: str) -> str:
    media_type = content_type.split(";", 1)[0].strip().lower()
    return TRANSCRIPTION_MIME_EXTENSIONS.get(media_type, "webm")


@app.get("/", response_class=HTMLResponse)
async def index() -> HTMLResponse:
    # Inject the global app version into the cache-busting query strings, the About
    # page, and any other `__APP_VERSION__` placeholder, so one VERSION bump refreshes
    # the browser's JS/CSS and updates the displayed version in a single place.
    html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
    # The `?v=` scheme only busts the SUB-resources (app.js / styles.css); it is gated
    # by this document, which carries the version string. Mark index.html no-cache so
    # every load/reload revalidates it and always serves the current `?v=` — otherwise a
    # browser- or proxy-cached index.html keeps pointing at the old app.js after a deploy
    # (only Ctrl+Shift+R would recover it). Note: an already-open SPA tab still won't pick
    # up a new version until it is reloaded — no header fixes "the tab was never reloaded".
    # VOICE-AGENT-126: hand the browser the SAME shared vocabulary the server uses, so app.js
    # builds its language/family/stopword lists from one source instead of a hand-kept copy.
    html = html.replace("__LEXICONS_JSON__", LEXICONS_JSON)
    html = html.replace("__UI_TEXTS_JSON__", UI_TEXTS_JSON)
    # VOICE-AGENT-277: the page asks for the visitor's OpenAI key only in BYOK mode.
    html = html.replace("__BYOK_REQUIRED__", "1" if BYOK_REQUIRED else "0")
    # Whether the visitor's cookie holds a key, never the key itself: the page cannot read the
    # HttpOnly cookie, and needs to know whether a paid action can go ahead or asks for a key.
    html = html.replace("__OPENAI_KEY_PRESENT__", "1" if BYOK_REQUIRED and openai_api_key() else "0")
    html = html.replace("__GOOGLE_KEY_PRESENT__", "1" if BYOK_REQUIRED and provider_api_key("google") else "0")
    html = html.replace("__ANTHROPIC_KEY_PRESENT__", "1" if BYOK_REQUIRED and provider_api_key("anthropic") else "0")
    return HTMLResponse(
        html.replace("__APP_VERSION__", APP_VERSION),
        # private + Vary: the page carries the openai-key-present flag of THIS visitor's cookie,
        # so no shared cache may hand it to someone else.
        headers={"Cache-Control": "private, no-cache, must-revalidate", "Vary": "Cookie"},
    )


@app.get("/souls")
async def list_souls() -> dict[str, Any]:
    """Which personas this build can serve, so a test run (or the Settings picker,
    VOICE-AGENT-215) does not have to guess the slugs. VOICE-AGENT-118. The prose itself is deliberately not exposed:
    this is a selector, not a prompt dump.
    """
    ordered = sorted(
        AGENT_SOULS.values(), key=lambda soul: (soul.slug != DEFAULT_SOUL_SLUG, soul.slug)
    )
    return {
        # The persona actually in effect when no ?soul= is given, i.e. AGENT_SOUL resolved —
        # NOT the literal `default` slug. A client that displays the active character has no
        # other way to know which one answers by default on this deployment.
        "default": resolve_soul().slug,
        "core_loaded": bool(AGENT_SOUL_CORE),
        "souls": [
            {
                "slug": soul.slug,
                "label": soul.label,
                "brevity": soul.brevity,
                "language": soul.language,
                # The voice the character declares, and the avatar a client can display for it.
                # Empty voice = this persona defers to AGENT_VOICE; empty avatar = no portrait
                # shipped for this slug, so a client knows not to request a 404.
                "voice": soul.voice if soul.voice in SUPPORTED_VOICES else "",
                "avatar": (
                    f"static/souls/{soul.slug}.webp"
                    if (STATIC_DIR / "souls" / f"{soul.slug}.webp").is_file()
                    else ""
                ),
                # VOICE-AGENT-215: the recorded intro the Settings picker plays on selection
                # (tools/generate-soul-intros.py). Empty = not recorded, the picker stays silent.
                "intro_audio": (
                    f"static/souls/{soul.slug}.mp3"
                    if (STATIC_DIR / "souls" / f"{soul.slug}.mp3").is_file()
                    else ""
                ),
            }
            for soul in ordered
        ],
    }


async def _check_openai_key_with_openai(strkey: str) -> list[str]:
    """One free call (`GET /v1/models`) with the candidate key: the models we need that it lacks.

    Raises the HTTPException the page shows as is when OpenAI refuses the key or cannot be
    reached. The key itself is never logged; the log keeps the outcome only.
    """
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get("https://api.openai.com/v1/models",
                                        headers={"Authorization": "Bearer " + strkey})
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail={
            "error_code": "openai_unreachable", "error": "OpenAI could not be reached; try again."})
    if response.status_code in (401, 403):
        write_client_log("openai_key_check", {"ok": False, "status": response.status_code})
        raise HTTPException(status_code=401, detail={
            "error_code": "openai_key_refused", "error": "OpenAI refused this key."})
    if response.status_code >= 400:
        write_client_log("openai_key_check", {"ok": False, "status": response.status_code})
        raise HTTPException(status_code=502, detail={
            "error_code": "openai_key_check_failed",
            "error": f"OpenAI answered {response.status_code}; try again."})
    available = {str(item.get("id")) for item in (response.json().get("data") or []) if isinstance(item, dict)}
    wanted = {
        os.getenv("OPENAI_LIVE_MODEL", DEFAULT_LIVE_MODEL).strip() or DEFAULT_LIVE_MODEL,
        os.getenv("OPENAI_TEXT_MODEL", "gpt-6-sol"),
    }
    missing = sorted(model for model in wanted if model and model not in available)
    write_client_log("openai_key_check", {"ok": True, "missing_models": missing})
    return missing


def _openai_key_cookie_secure(request: Request) -> bool:
    """Secure everywhere except on a local checkout served in plain HTTP.

    Behind the reverse proxy the site is HTTPS although uvicorn only sees HTTP, so the flag is
    decided by the host name, as in t2s-front.
    """
    host = (request.headers.get("host") or "").lower()
    return not re.fullmatch(r"(localhost|127\.0\.0\.1)(:\d+)?", host)


def _require_byok_mode() -> None:
    if not BYOK_REQUIRED:
        # The owner instance pays with its own key: there is nothing for a visitor to set.
        raise HTTPException(status_code=404, detail="Not Found")


def _same_site_request(request: Request) -> bool:
    """Refuse a key change asked by another site (a form or a script elsewhere).

    SameSite=Lax already keeps the cookie off cross-site POSTs; this check also stops another
    site from planting its own key in the visitor's browser (its questions would then be billed
    to, and readable by, the other site's account). Origin must name this very host and scheme
    (X-Forwarded-Proto behind the proxy, which ends TLS).
    """
    site = (request.headers.get("sec-fetch-site") or "").lower()
    if site and site not in ("same-origin", "none"):
        return False
    origin = (request.headers.get("origin") or "").strip().lower()
    if origin:
        host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").lower()
        scheme = (request.headers.get("x-forwarded-proto") or request.url.scheme or "").lower()
        return bool(host) and origin == f"{scheme}://{host}"
    return True


@app.get("/openai-key")
async def openai_key_status() -> dict[str, Any]:
    """Does the visitor's cookie hold a key? Never the key itself."""
    _require_byok_mode()
    return {"present": bool(openai_api_key())}


@app.post("/openai-key")
async def save_openai_key(request: Request) -> JSONResponse:
    """VOICE-AGENT-277: check the visitor's key with OpenAI, then keep it in an HttpOnly cookie.

    Body: ``{"key": "sk-...", "remember": true|false}``. ``remember`` makes the cookie last 30
    days instead of the browser session. Answers ``{"ok": true, "missing_models": [...]}``, or
    401 with a reason the page shows as is; nothing is stored when OpenAI refuses the key.
    """
    _require_byok_mode()
    if not _same_site_request(request):
        raise HTTPException(status_code=403, detail={
            "error_code": "openai_key_cross_site", "error": "A key can only be set from this site."})
    # JSON only: a cross-site form or text/plain post cannot send this type without a CORS
    # preflight, which this server never grants.
    if not (request.headers.get("content-type") or "").lower().startswith("application/json"):
        raise HTTPException(status_code=415, detail={
            "error_code": "openai_key_malformed", "error": "Send the key as JSON."})
    try:
        body = await request.json()
    except ValueError:
        body = {}
    if not isinstance(body, dict):
        body = {}
    strkey = _well_formed_openai_key(str(body.get("key") or ""))
    if not strkey:
        raise HTTPException(status_code=400, detail={
            "error_code": "openai_key_malformed", "error": "That is not the shape of an OpenAI key."})
    missing = await _check_openai_key_with_openai(strkey)
    response = JSONResponse({"ok": True, "missing_models": missing},
                            headers={"Cache-Control": "no-store"})
    response.set_cookie(
        OPENAI_KEY_COOKIE,
        strkey,
        max_age=OPENAI_KEY_REMEMBER_SECONDS if body.get("remember") is True else None,
        path=openai_key_cookie_path(request.headers.get("x-forwarded-prefix") or ""),
        secure=_openai_key_cookie_secure(request),
        httponly=True,
        samesite="lax",
    )
    return response


@app.post("/openai-key/forget")
async def forget_openai_key(request: Request) -> JSONResponse:
    """Remove the visitor's key cookie (and with it t2s-front's key when they share the path)."""
    _require_byok_mode()
    if not _same_site_request(request):
        raise HTTPException(status_code=403, detail={
            "error_code": "openai_key_cross_site", "error": "A key can only be removed from this site."})
    response = JSONResponse({"ok": True}, headers={"Cache-Control": "no-store"})
    response.delete_cookie(
        OPENAI_KEY_COOKIE,
        path=openai_key_cookie_path(request.headers.get("x-forwarded-prefix") or ""),
        secure=_openai_key_cookie_secure(request),
        httponly=True,
        samesite="lax",
    )
    write_client_log("openai_key_forgotten", {})
    return response


# --- Google and Anthropic keys (2026-12-15) ---------------------------------------------------
# Twins of /openai-key: same shape check, same same-site protection, same cookie flags and path,
# same remember/forget behaviour. The validity check is one free listing call to the provider.
PROVIDER_KEY_CHECKS = {
    "google": {
        "url": "https://generativelanguage.googleapis.com/v1beta/models",
        "headers": lambda strkey: {"x-goog-api-key": strkey},
        "refused": (400, 401, 403),
    },
    "anthropic": {
        "url": "https://api.anthropic.com/v1/models",
        "headers": lambda strkey: {"x-api-key": strkey, "anthropic-version": "2023-06-01"},
        "refused": (401, 403),
    },
}


async def _check_provider_key(provider: str, strkey: str) -> None:
    """Raise the HTTPException the page shows when the provider refuses the key or is unreachable.

    The key itself is never logged; the log keeps the provider and the outcome only.
    """
    check = PROVIDER_KEY_CHECKS[provider]
    label = PROVIDER_LABELS[provider]
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(check["url"], headers=check["headers"](strkey))
    except httpx.HTTPError:
        raise HTTPException(status_code=502, detail={
            "error_code": "provider_unreachable", "provider": provider,
            "error": f"{label} could not be reached; try again."})
    if response.status_code in check["refused"]:
        write_client_log("provider_key_check", {"provider": provider, "ok": False, "status": response.status_code})
        raise HTTPException(status_code=401, detail={
            "error_code": "provider_key_refused", "provider": provider, "error": f"{label} refused this key."})
    if not 200 <= response.status_code < 300:
        write_client_log("provider_key_check", {"provider": provider, "ok": False, "status": response.status_code})
        raise HTTPException(status_code=502, detail={
            "error_code": "provider_unreachable", "provider": provider,
            "error": f"{label} answered {response.status_code}; try again."})
    write_client_log("provider_key_check", {"provider": provider, "ok": True})


async def _save_provider_key(provider: str, request: Request) -> JSONResponse:
    _require_byok_mode()
    if not _same_site_request(request):
        raise HTTPException(status_code=403, detail={
            "error_code": "provider_key_cross_site", "provider": provider,
            "error": "A key can only be set from this site."})
    if not (request.headers.get("content-type") or "").lower().startswith("application/json"):
        raise HTTPException(status_code=415, detail={
            "error_code": "provider_key_malformed", "provider": provider, "error": "Send the key as JSON."})
    try:
        body = await request.json()
    except ValueError:
        body = {}
    if not isinstance(body, dict):
        body = {}
    strkey = _well_formed_openai_key(str(body.get("key") or ""))
    if not strkey:
        raise HTTPException(status_code=400, detail={
            "error_code": "provider_key_malformed", "provider": provider,
            "error": f"That is not the shape of a {PROVIDER_LABELS[provider]} key."})
    await _check_provider_key(provider, strkey)
    response = JSONResponse({"ok": True, "provider": provider}, headers={"Cache-Control": "no-store"})
    response.set_cookie(
        PROVIDER_KEY_COOKIES[provider],
        strkey,
        max_age=OPENAI_KEY_REMEMBER_SECONDS if body.get("remember") is True else None,
        path=openai_key_cookie_path(request.headers.get("x-forwarded-prefix") or ""),
        secure=_openai_key_cookie_secure(request),
        httponly=True,
        samesite="lax",
    )
    return response


def _forget_provider_key(provider: str, request: Request) -> JSONResponse:
    _require_byok_mode()
    if not _same_site_request(request):
        raise HTTPException(status_code=403, detail={
            "error_code": "provider_key_cross_site", "provider": provider,
            "error": "A key can only be removed from this site."})
    response = JSONResponse({"ok": True}, headers={"Cache-Control": "no-store"})
    response.delete_cookie(
        PROVIDER_KEY_COOKIES[provider],
        path=openai_key_cookie_path(request.headers.get("x-forwarded-prefix") or ""),
        secure=_openai_key_cookie_secure(request),
        httponly=True,
        samesite="lax",
    )
    write_client_log("provider_key_forgotten", {"provider": provider})
    return response


@app.get("/google-key")
async def google_key_status() -> dict[str, Any]:
    _require_byok_mode()
    return {"present": bool(provider_api_key("google"))}


@app.post("/google-key")
async def save_google_key(request: Request) -> JSONResponse:
    """Check the visitor's Google key with Google, then keep it in the HttpOnly cookie t2sgooglekey."""
    return await _save_provider_key("google", request)


@app.post("/google-key/forget")
async def forget_google_key(request: Request) -> JSONResponse:
    return _forget_provider_key("google", request)


@app.get("/anthropic-key")
async def anthropic_key_status() -> dict[str, Any]:
    _require_byok_mode()
    return {"present": bool(provider_api_key("anthropic"))}


@app.post("/anthropic-key")
async def save_anthropic_key(request: Request) -> JSONResponse:
    """Check the visitor's Anthropic key with Anthropic, then keep it in the HttpOnly cookie t2santhropickey."""
    return await _save_provider_key("anthropic", request)


@app.post("/anthropic-key/forget")
async def forget_anthropic_key(request: Request) -> JSONResponse:
    return _forget_provider_key("anthropic", request)


@app.get("/tool/models")
async def get_task_models() -> JSONResponse:
    """What the Settings screen offers per task, for THIS visitor's keys (2026-12-15).

    The API's GET /models cut to the providers whose key is present, with the model each task
    runs with now (``choice``), and ``fallback`` when a stored choice was set aside because its
    key is gone. ``available`` is false when the API has no catalogue (older instance): Settings
    then says the list is unavailable and the search sends no model field. Never a key, only
    which providers have one.
    """
    catalogue = await model_catalogue()
    providers = set(request_provider_keys())
    voice_model = os.getenv("OPENAI_LIVE_MODEL", DEFAULT_LIVE_MODEL).strip() or DEFAULT_LIVE_MODEL
    agent_model = os.getenv("OPENAI_TEXT_MODEL", "gpt-6-sol").strip() or "gpt-6-sol"
    body: dict[str, Any] = {
        "available": catalogue is not None,
        "voice": {"model": voice_model, "usd_per_minute": VOICE_USD_PER_MINUTE.get(voice_model)},
        "agent": {"model": agent_model, "usd_per_question": AGENT_USD_PER_QUESTION.get(agent_model)},
        "providers": {p: p in providers for p in MODEL_PROVIDERS},
        "key_pages": PROVIDER_KEY_PAGES,
        "byok": BYOK_REQUIRED,
        "tasks": {},
    }
    if catalogue is not None:
        filtered = filter_catalogue(catalogue, providers)
        resolved = resolve_task_models(catalogue, providers, stored_task_models())
        for task in MODEL_TASKS:
            if task not in filtered:
                continue
            entry = filtered[task]
            body["tasks"][task] = {
                "models": entry["models"],
                "defaults": entry["defaults"],
                "costs": entry["costs"],
                "choice": resolved[task]["model"],
                "stored": resolved[task]["stored"],
                "stored_provider": provider_of(resolved[task]["stored"]),
                "fallback": resolved[task]["fallback"],
            }
    # private: the answer depends on this visitor's cookies.
    return JSONResponse(body, headers={"Cache-Control": "private, no-store", "Vary": "Cookie"})


@app.post("/session", response_class=PlainTextResponse)
async def create_live_session(request: Request) -> PlainTextResponse:
    api_key = require_openai_api_key()  # VOICE-AGENT-277

    sdp = (await request.body()).decode("utf-8")
    if not sdp.strip():
        raise HTTPException(status_code=400, detail="Missing SDP offer body")

    use_structured_card_focus = structured_card_focus_enabled(request)
    use_spoken_subtitles = spoken_subtitles_enabled(request)
    use_user_transcript_subtitles = user_transcript_subtitles_enabled(request)
    # VOICE-AGENT-118: same "env default, query-param override" shape as the flags above. The
    # persona is resolved FIRST because it can carry the voice (see request_voice).
    active_soul = request_soul(request)
    voice = request_voice(request, active_soul)

    body = {
        "session": live_session_config(
            voice,
            structured_card_focus=use_structured_card_focus,
            soul=active_soul,
        ),
        "transport": {"type": "webrtc", "sdp": sdp},
    }
    # Without this line a recorded voice test cannot say WHICH character answered, which makes
    # the persona comparison uninterpretable after the fact (same lesson as VOICE-AGENT-096).
    write_client_log(
        "session_persona",
        {
            "source": "voice",
            "soul": active_soul.slug,
            "brevity": active_soul.brevity,
            "voice": voice,
        },
    )

    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.post(
            "https://api.openai.com/v1/live/sessions",
            headers={
                "Authorization": f"Bearer {api_key}",
            },
            json=body,
        )

    # 2026-12-23: whether every OpenAI account may open a GPT Live session is not documented,
    # and the bring-your-own-key demo runs on the visitor's account. A refusal for the account
    # (403, 404 for a model the account cannot see, or 400 `invalid_model` / `model_not_found`,
    # which is what an unknown Live model gets: measured 2026-12-23) is logged as `live_session_refused` with
    # OpenAI's status and error code, never the key, so the logs answer the question visitor by
    # visitor, and the page shows a sentence instead of a bare "Start failed".
    try:
        openai_error = (response.json().get("error") or {}) if response.status_code >= 400 else {}
    except ValueError:
        openai_error = {}
    if not isinstance(openai_error, dict):
        openai_error = {}
    if response.status_code in (403, 404) or (
        response.status_code == 400 and openai_error.get("code") in {"invalid_model", "model_not_found"}
    ):
        write_client_log("live_session_refused", {
            "status": response.status_code,
            "code": openai_error.get("code"),
            "type": openai_error.get("type"),
            "message": str(openai_error.get("message") or "")[:300],
            "model": body["session"].get("model"),
            "byok": BYOK_REQUIRED,
        })
        raise HTTPException(status_code=response.status_code, detail={
            "error_code": "live_unavailable",
            "error": (
                "This OpenAI account cannot open a GPT Live session (OpenAI answered "
                f"{response.status_code}). The app needs access to {body['session'].get('model')}."
            ),
        })
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=response.text)
    try:
        live_answer = response.json()
        answer_sdp = live_answer["transport"]["sdp"]
        session_id = live_answer["session"]["id"]
        if not isinstance(answer_sdp, str) or not answer_sdp.strip():
            raise ValueError("Missing SDP answer")
    except (ValueError, KeyError, TypeError) as exc:
        raise HTTPException(status_code=502, detail="Invalid Live session response") from exc

    headers = {
        "X-Agent-Soul": active_soul.slug,
        "X-Structured-Card-Focus": "1" if use_structured_card_focus else "0",
        "X-Spoken-Subtitles": "1" if use_spoken_subtitles else "0",
        "X-User-Transcript-Subtitles": "1" if use_user_transcript_subtitles else "0",
    }
    if isinstance(session_id, str) and session_id:
        headers["X-OpenAI-Call-ID"] = session_id

    return PlainTextResponse(answer_sdp, media_type="application/sdp", headers=headers)


def transcription_form_fields(model: str) -> dict[str, Any]:
    """Multipart fields of the dictation upload, the same bias as the Realtime block.

    The list fields go as `keywords[]` / `languages[]`, the form the API parses (checked
    2026-10-02: an invalid item under that name is refused, so the field is read).
    """
    fields: dict[str, Any] = {"model": model, "prompt": transcription_prompt(model)}
    if transcription_takes_hints(model):
        fields["keywords[]"] = transcription_keywords()
        if TRANSCRIPTION_LANGUAGES:
            fields["languages[]"] = list(TRANSCRIPTION_LANGUAGES)
    return fields


@app.post("/transcribe")
async def transcribe_audio(request: Request) -> dict[str, Any]:
    api_key = require_openai_api_key()  # VOICE-AGENT-277

    audio_bytes = await request.body()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Missing audio body")
    if len(audio_bytes) > MAX_TRANSCRIPTION_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio upload is too large")

    content_type = request.headers.get("content-type", "audio/webm")
    media_type = content_type.split(";", 1)[0].strip().lower() or "audio/webm"
    extension = transcription_file_extension(content_type)
    model = transcription_model()

    async with httpx.AsyncClient(timeout=60) as client:
        try:
            response = await client.post(
                "https://api.openai.com/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {api_key}"},
                # VOICE-AGENT-128: the dictation upload gets the same domain bias as the
                # Realtime session. It never carried a language pin; since LLM-TASKS-009 it
                # carries the same `languages` hint, never REALTIME_TRANSCRIPTION_LANGUAGE.
                data=transcription_form_fields(model),
                files={"file": (f"dictation.{extension}", audio_bytes, media_type)},
            )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    upstream_content_type = response.headers.get("content-type", "")
    if "application/json" in upstream_content_type:
        upstream_body: Any = response.json()
    else:
        upstream_body = response.text

    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=upstream_body)

    text = upstream_body.get("text", "") if isinstance(upstream_body, dict) else ""
    # VOICE-AGENT-167: the prompt coming back instead of speech. Returned as empty text, which
    # the caller already handles as "nothing was said", plus a flag so a silent drop stays
    # visible in a harvest.
    prompt_echo = is_asr_prompt_echo(text)
    if prompt_echo:
        text = ""

    return {
        "configured": True,
        "model": model,
        "text": text,
        "prompt_echo_discarded": prompt_echo,
        "upstream_id": upstream_body.get("id", "") if isinstance(upstream_body, dict) else "",
    }


def _text2sql_unresolved_entities(sql_query: str, entity_extraction: Any) -> list[str]:
    """Surface names of entities the upstream extracted but could not resolve.

    The upstream leaves an unresolved entity's placeholder (e.g. ``{{Person_name1}}``)
    in the returned ``sql_query`` instead of substituting a real id/name; this mirrors
    the upstream's own detection (entity.resolve_entities) and maps each surviving
    placeholder back to the surface name the user spoke.
    """
    keys = re.findall(r"\{\{([^}]+)\}\}", sql_query or "")
    if not keys:
        return []
    names: list[str] = []
    for key in keys:
        value = entity_extraction.get(key) if isinstance(entity_extraction, dict) else None
        if isinstance(value, dict):
            value = value.get("name") or value.get("value")
        surface = str(value).strip() if value not in (None, "") else ""
        names.append(surface or key)
    return names


# The API's codes for a question it understood as a request but will not answer with rows
# (FASTAPI-TEXT2SQL-295). Each becomes the diagnostic reason as it is: see _text2sql_diagnostic.
_TEXT2SQL_DECLINE_CODES = frozenset({"clarification_needed", "unanswerable_question", "sql_timeout"})


def _text2sql_diagnostic(upstream_body: Any) -> dict[str, Any]:
    """Compact, actionable reason why a text2sql query returned nothing.

    The upstream API computes why a query failed and the trimmed tool output drops
    it, so on an empty result the model only sees ``answer="" error="" result_count=0``
    and cannot tell an unresolved entity from a genuinely empty database. This recovers
    the signal so the model can pick a recovery strategy instead of guessing.

    ``reason`` is one of: ``ok`` | ``transient`` | ``no_sql`` | ``sql_error`` |
    ``entity_unresolved`` | ``verdict`` | ``ambiguous`` | ``empty_result`` |
    ``clarification_needed`` | ``unanswerable_question`` | ``sql_timeout`` | ``unknown``.

    The last three are the API's own ``error_code`` (fastapi-text2sql 1.1.21, 2026-12-09),
    passed through as the reason because the API has already done the diagnosis: each comes
    with ``is_retryable`` false, no row, and an ``answer`` written for the user (the question
    the API asks back, the reason it cannot answer, or a suggestion to narrow a query that
    hit the time cap). Before these codes the same responses landed in ``no_sql`` or
    ``sql_error``, whose recovery rule is "split into sub-questions and re-query": on a
    question the API had just declined, that spent up to two more searches (about 30 s each,
    two stronger-model calls) to reach the same refusal, and the sentence written for the
    user was never relayed.

    ``verdict``: the API answered a yes/no question (representation ``verdict``, with
    ``summary_facts.verdict`` yes or no). An empty result is then the answer "no", not a
    failure, and ``diagnostic.verdict`` carries it so the model never treats it as one to
    recover from. 2026-11-12: "Did Steven Spielberg direct Poltergeist?" got verdict No from
    the API, then the recovery rule re-asked "Who directed Poltergeist?" twice and the screen
    showed a director list where the text client showed No.
    """
    if not isinstance(upstream_body, dict):
        return {"reason": "unknown", "retryable": False, "unresolved_entities": []}

    error_text = str(upstream_body.get("error") or "")
    retryable = bool(upstream_body.get("is_retryable"))
    sql_query = str(upstream_body.get("sql_query") or "")
    unresolved = _text2sql_unresolved_entities(sql_query, upstream_body.get("entity_extraction"))
    result_count = len(upstream_body.get("result") or [])
    summary_facts = upstream_body.get("summary_facts")
    verdict = ""
    if upstream_body.get("representation") == "verdict" and isinstance(summary_facts, dict):
        verdict = str(summary_facts.get("verdict") or "").lower()
        if verdict not in ("yes", "no"):
            verdict = ""

    error_code_text = str(upstream_body.get("error_code") or "")
    if error_code_text in _TEXT2SQL_DECLINE_CODES:
        reason = error_code_text
    elif error_text:
        reason = "transient" if retryable else ("sql_error" if sql_query else "no_sql")
    elif unresolved:
        reason = "entity_unresolved"
    elif verdict:
        reason = "verdict"
    elif upstream_body.get("ambiguous_question_for_text2sql"):
        reason = "ambiguous"
    elif result_count == 0:
        reason = "empty_result"
    else:
        reason = "ok"

    diagnostic: dict[str, Any] = {
        "reason": reason,
        "retryable": retryable,
        "unresolved_entities": unresolved,
    }
    if reason == "verdict":
        diagnostic["verdict"] = verdict
    error_code = upstream_body.get("error_code")
    if error_code:
        diagnostic["error_code"] = str(error_code)
    retry_after = upstream_body.get("retry_after_seconds")
    if retry_after is not None:
        diagnostic["retry_after_seconds"] = retry_after
    return diagnostic


def build_text2sql_request_json(
    payload: Text2SqlRequest,
    *,
    ui_language: str,
    rows_per_page: int,
    model_fields: dict[str, str] | None = None,
) -> dict[str, Any]:
    image_ref = payload.image_ref or None
    request_json = {
        # An image-only turn has no words at all, and the API documents that case: a request may
        # carry only an `image_ref`. Sending `"question": ""` beside it would be a question the
        # vision pre-stage then has to decide is empty, so the key is dropped instead. Without an
        # image the query is passed through untouched, empty or not, as it always was.
        "question": (payload.query or None) if image_ref else payload.query,
        "question_hashed": payload.question_hashed or None,
        # VOICE-AGENT-158: present only on a picture turn, and then the API runs its vision
        # pre-stage, composes the question in words and answers it with the ordinary pipeline
        # (FASTAPI-TEXT2SQL-114). Dropped by the comprehension below when None, so a text-only
        # request goes out byte-for-byte as it did before.
        "image_ref": (payload.image_ref or None),
        "ui_language": ui_language,
        "page": payload.page,
        "rows_per_page": rows_per_page,
        "retrieve_from_cache": True,
        "store_to_cache": True,
        # Active par defaut depuis le 2026-08-26. Le drapeau autorise l'API a reprendre une
        # requete UNE fois, avec un modele plus fort, quand elle a rendu zero ligne ET qu'un des
        # trois signaux de FASTAPI-TEXT2SQL-156 dit que la question n'a pas ete comprise :
        # placeholder survivant, repli brut, ou aucune entite extraite. Il ne coute donc rien sur
        # une requete qui aboutit, et l'API mesure desormais ce qu'il coute quand il part
        # (complex_question_processing_time, -204 et -205).
        #
        # Il etait a False tant que les resolveurs ne pouvaient pas echouer : sans seuil ils
        # acceptaient toujours leur plus proche voisin, donc le signal du repli brut ne se levait
        # jamais et la reprise n'aurait servi qu'aux questions sans entite. Les seuils de -206 lui
        # rendent son office.
        "complex_question_processing": complex_question_processing_enabled(),
        # Speed per task from the Settings screen (cookie t2s_task_speed); absent when normal.
        **task_speed_fields(),
        # Model per task (Settings, cookie t2s_task_model, resolved against GET /models by
        # search_model_plan()): llm_model_* and embedding_model, all absent when the API has no
        # catalogue to offer.
        **(model_fields or {}),
    }
    return {key: value for key, value in request_json.items() if value is not None}


def complex_question_processing_enabled() -> bool:
    """Autoriser l'API a reprendre une question incomprise avec le modele fort.

    Pilotable sans reconstruire l'image, mais rappel du piege maison : Docker lit `--env-file`
    au `docker run`, pas au demarrage du processus, donc changer la valeur demande de recreer
    le conteneur et pas seulement de le redemarrer.
    """
    raw = (os.getenv("TEXT2SQL_COMPLEX_QUESTION", "1") or "").strip().lower()
    return raw in {"1", "true", "yes", "on"}


def reusable_text2sql_question_hash(upstream_body: Any, *, has_more: bool) -> str | None:
    if not has_more or not isinstance(upstream_body, dict):
        return None
    question_hashed = str(upstream_body.get("question_hashed") or "").strip()
    sql_query = str(upstream_body.get("sql_query") or "").strip()
    if not question_hashed or not sql_query:
        return None
    if upstream_body.get("ambiguous_question_for_text2sql") or upstream_body.get("error"):
        return None
    return question_hashed


async def _post_text2sql_with_retry(
    url: str,
    request_json: dict[str, Any],
    headers: dict[str, str],
    *,
    retries: int = 3,
    backoff: float = 1.5,
    timeout: float | None = None,
) -> httpx.Response:
    """POST to the text2sql API, retrying transient 5xx and transport errors.

    The text2sql API can return a transient 5xx (DB blip, restart, …); without retry
    that surfaces to voice and typed users as a hard 502. Retries 5xx responses and
    httpx transport errors with linear backoff; 4xx and a final 5xx fall through to
    the caller's normal status handling. Raises HTTPException(502) only when transport
    keeps failing after every attempt.

    A timeout once the request has been sent (read, write, pool) is never retried: the
    API keeps working on the abandoned request, so a retry would double the load at the
    very moment it is saturated (LOAD-TESTING-007). Only a connect timeout, where nothing
    reached the API, is retried. The timeout defaults to ``TEXT2SQL_TIMEOUT_SECONDS``
    (90 s), above the API's single-user p99 of 36 s.
    """
    if timeout is None:
        timeout = float(os.getenv("TEXT2SQL_TIMEOUT_SECONDS", "90"))
    last_exc: Exception | None = None
    for attempt in range(1, retries + 1):
        async with httpx.AsyncClient(timeout=timeout) as client:
            try:
                response = await client.post(url, json=request_json, headers=headers)
            except httpx.HTTPError as exc:
                last_exc = exc
                sent = isinstance(exc, httpx.TimeoutException) and not isinstance(exc, httpx.ConnectTimeout)
                if sent or attempt >= retries:
                    raise HTTPException(status_code=502, detail=str(exc) or type(exc).__name__) from exc
                await asyncio.sleep(backoff * attempt)
                continue
        if response.status_code >= 500 and attempt < retries:
            await asyncio.sleep(backoff * attempt)
            continue
        return response
    raise HTTPException(status_code=502, detail=str(last_exc) if last_exc else "text2sql retry exhausted")


async def search_model_plan(*, with_image: bool) -> tuple[dict[str, str], dict[str, str]]:
    """The model fields and the provider key headers of one search.

    With a catalogue (GET /models): one explicit model per task, and the key header of each
    provider those models need, vision's only when the search carries a picture. Without one:
    no model field and the OpenAI key alone, the request of the app before the catalogue.
    """
    catalogue = await model_catalogue()
    keys = request_provider_keys()
    if catalogue is None:
        return {}, provider_key_headers({"openai"}, keys)
    resolved = resolve_task_models(catalogue, set(keys), stored_task_models())
    return (
        model_request_fields(resolved),
        provider_key_headers(needed_key_providers(resolved, with_image=with_image), keys),
    )


def missing_key_detail(upstream_status: int, upstream_body: Any) -> dict[str, Any] | None:
    """The API's 401 for a missing or expired provider key, as the page's error, or None otherwise.

    The API answers ``openai_key_required`` or ``provider_key_required`` with
    ``missing_providers``, and ``embeddings_need_one_of`` when only an Anthropic key came (Claude
    has no embeddings model). The page names the missing providers and links to their key pages.
    """
    if upstream_status != 401 or not isinstance(upstream_body, dict):
        return None
    detail = upstream_body.get("detail")
    if not isinstance(detail, dict):
        return None
    code = str(detail.get("error_code") or "")
    if code in ("openai_key_expired", "provider_key_expired"):
        # FASTAPI-TEXT2SQL-451: the key came but the provider says it has expired, and the API
        # stopped at that first refusal. The page reopens that provider's key dialog saying so.
        expired = [p for p in (detail.get("expired_providers") or []) if p in MODEL_PROVIDERS]
        if code == "openai_key_expired" and not expired:
            expired = ["openai"]
        names = " and ".join(PROVIDER_LABELS[p] for p in expired) or "provider"
        return {
            "error_code": code,
            "expired_providers": expired,
            "missing_providers": [],
            "key_pages": {p: PROVIDER_KEY_PAGES[p] for p in expired},
            "error": f"Your {names} key has expired: replace it.",
            "upstream_status": upstream_status,
            "upstream_body": upstream_body,
        }
    if code not in ("openai_key_required", "provider_key_required"):
        return None
    missing = [p for p in (detail.get("missing_providers") or []) if p in MODEL_PROVIDERS]
    if code == "openai_key_required" and not missing:
        missing = ["openai"]
    one_of = [p for p in (detail.get("embeddings_need_one_of") or []) if p in MODEL_PROVIDERS]
    names = " and ".join(PROVIDER_LABELS[p] for p in missing) or "a provider"
    error = f"This search needs a {names} API key."
    if one_of:
        error = "Embeddings need an OpenAI or a Google key. " + (error if missing else "")
    result: dict[str, Any] = {
        "error_code": code,
        "missing_providers": missing,
        "key_pages": {p: PROVIDER_KEY_PAGES[p] for p in dict.fromkeys(missing + one_of)},
        "error": error.strip(),
        "upstream_status": upstream_status,
        "upstream_body": upstream_body,
    }
    if one_of:
        result["embeddings_need_one_of"] = one_of
    return result


async def query_text2sql_data(payload: Text2SqlRequest) -> dict[str, Any]:
    text2sql_url = f"{text2sql_base_url()}/search/text2sql"
    model_fields, key_headers = await search_model_plan(with_image=bool(payload.image_ref))
    # The provider keys of this search replace the OpenAI key text2sql_headers() adds by default:
    # a search sends the keys its models need, and only those.
    headers = {
        name: value for name, value in text2sql_headers().items()
        if name not in PROVIDER_KEY_HEADERS.values()
    }
    headers.update(key_headers)

    rows_per_page = int(os.getenv("TEXT2SQL_ROWS_PER_PAGE", "50"))
    ui_language = resolve_ui_language(payload.ui_language, payload.query)
    request_json = build_text2sql_request_json(
        payload,
        ui_language=ui_language,
        rows_per_page=rows_per_page,
        model_fields=model_fields,
    )

    response = await _post_text2sql_with_retry(text2sql_url, request_json, headers)

    content_type = response.headers.get("content-type", "")
    if "application/json" in content_type:
        upstream_body: Any = response.json()
    else:
        upstream_body = response.text

    key_detail = missing_key_detail(response.status_code, upstream_body)
    if key_detail:
        # 401 in the demo, which makes the page open the key dialog of the missing provider; on
        # the owner instance a missing key is a deployment error, reported as the other upstream
        # failures are.
        if key_detail.get("expired_providers"):
            write_client_log("provider_key_expired", {"expired_providers": key_detail["expired_providers"]})
        else:
            write_client_log("provider_key_missing", {"missing_providers": key_detail["missing_providers"]})
        raise HTTPException(status_code=401 if BYOK_REQUIRED else 502, detail=key_detail)

    if response.status_code >= 400:
        raise HTTPException(
            status_code=502,
            detail={
                "upstream_status": response.status_code,
                "upstream_body": upstream_body,
            },
        )

    raw_rows = upstream_body.get("result", []) if isinstance(upstream_body, dict) else []
    rows = raw_rows if isinstance(raw_rows, list) else []
    page_filled = rows_per_page > 0 and len(rows) == rows_per_page
    question_hashed = reusable_text2sql_question_hash(upstream_body, has_more=page_filled)
    has_more = bool(question_hashed)

    return {
        "configured": True,
        "query": payload.query,
        "ui_language": ui_language,
        "answer": upstream_body.get("answer", "") if isinstance(upstream_body, dict) else "",
        "error": upstream_body.get("error", "") if isinstance(upstream_body, dict) else "",
        "result_count": (len(rows) if isinstance(upstream_body, dict) else None),
        "rows": (rows[:rows_per_page] if isinstance(upstream_body, dict) else []),
        "page": payload.page,
        "rows_per_page": rows_per_page,
        "question_hashed": question_hashed,
        "has_more": has_more,
        "sql_query": (
            upstream_body.get("sql_query", "") if isinstance(upstream_body, dict) else ""
        ),
        "diagnostic": _text2sql_diagnostic(upstream_body),
        # Phase 3 lot D, second pass: the form the screen draws (the API's representation hint,
        # "" without one), so the model describes the map or the chart instead of denying it
        # (ON_SCREEN_INSTRUCTIONS).
        "on_screen": (
            str(upstream_body.get("representation") or "") if isinstance(upstream_body, dict) else ""
        ),
        # VOICE-AGENT-093: neutral same-name-cluster flag from the API
        # (FASTAPI-TEXT2SQL-157). Surfaced top-level so both the Realtime tool output
        # and the /text-chat model see it and can disambiguate homonyms/duplicate titles.
        "name_ambiguity": (
            upstream_body.get("name_ambiguity") if isinstance(upstream_body, dict) else None
        ),
        # VOICE-AGENT-158. Surfaced top-level for the same reason as name_ambiguity above: the
        # model input is built by compact_search_for_model(), which drops `upstream` wholesale,
        # so anything the model must reason over has to live outside it. `vision_evidence` is
        # what lets the answer say WHY a title was proposed instead of dropping it out of
        # nowhere, and `error_code` carries the four picture-specific failures (image_ref_invalid,
        # image_gone, image_missing, vision_failed) which all arrive as HTTP 200.
        "image_ref": (
            (upstream_body.get("image_ref") or "") if isinstance(upstream_body, dict) else ""
        ),
        "vision_evidence": compact_vision_evidence(
            upstream_body.get("vision_evidence") if isinstance(upstream_body, dict) else None
        ),
        "error_code": (
            str(upstream_body.get("error_code") or "") if isinstance(upstream_body, dict) else ""
        ),
        "image_error": vision_error_notice(
            upstream_body.get("error_code") if isinstance(upstream_body, dict) else None
        ),
        "upstream": upstream_body,
    }


async def get_entity_detail_data(entity: str, args: dict[str, Any]) -> dict[str, Any]:
    config = DETAIL_ENTITY_CONFIG.get(entity)
    if not config:
        raise HTTPException(status_code=404, detail=f"Unsupported detail entity: {entity}")

    try:
        relative_endpoint, entity_id = detail_endpoint(entity, args)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    detail_url = f"{text2sql_base_url()}{relative_endpoint}"
    ui_language = normalize_ui_language(args.get("ui_language"))
    try:
        params = detail_query_params(args, ui_language)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    endpoint = f"{relative_endpoint}?{urlencode(params)}"
    async with httpx.AsyncClient(timeout=30) as client:
        try:
            response = await client.get(
                detail_url,
                headers=text2sql_headers(),
                params=params,
            )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    content_type = response.headers.get("content-type", "")
    if "application/json" in content_type:
        upstream_body: Any = response.json()
    else:
        upstream_body = response.text

    if response.status_code >= 400:
        raise HTTPException(
            status_code=502,
            detail={
                "upstream_status": response.status_code,
                "upstream_body": upstream_body,
            },
        )

    return {
        "configured": True,
        "entity": entity,
        "id_name": config["id_name"],
        "id": entity_id,
        "ui_language": ui_language,
        "endpoint": f"GET {endpoint}",
        "detail": upstream_body,
    }


async def execute_text_tool(tool_name: str, args: dict[str, Any]) -> dict[str, Any]:
    # VOICE-AGENT-149: the verdicts, not the dated line. This path already prepends the line
    # to its input, but it needs `_date_status` for the same reason the voice path does: the
    # model reading a 2024 release date against what it believes about the title is a
    # property of the model, not of the transport.
    if tool_name == "query_text2sql":
        return _with_date_status(await query_text2sql_data(
            Text2SqlRequest(
                query=str(args.get("query") or ""),
                ui_language=args.get("ui_language") or None,
                page=int(args.get("page") or 1),
                question_hashed=args.get("question_hashed") or None,
                # VOICE-AGENT-158: set only by the server on the forced first call of a picture
                # turn. `image_ref` is deliberately absent from text_tool_definitions(), so the
                # model cannot put an image back on a recovery re-query: a second read of the
                # same photo costs about four cents and the API has already turned it into
                # words, which is what recovery should be working from.
                image_ref=args.get("image_ref") or None,
            )
        ))

    entity = DETAIL_TOOL_BY_NAME.get(tool_name)
    if not entity:
        return {"error": f"Unsupported tool: {tool_name}"}

    try:
        return _with_date_status(await get_entity_detail_data(entity, args))
    except HTTPException as exc:
        if exc.status_code == 400:
            return {"error": str(exc.detail)}
        raise


def detail_args_from_context_item(item: dict[str, Any]) -> tuple[str, dict[str, Any]] | None:
    tool_name = str(item.get("tool_name", "")).strip()
    entity = DETAIL_TOOL_BY_NAME.get(tool_name)
    if not entity:
        return None

    config = DETAIL_ENTITY_CONFIG[entity]
    path_params = config.get("path_params") or [
        {
            "name": config["id_param"],
            "id_name": config["id_name"],
            "type": config["id_type"],
        }
    ]
    args: dict[str, Any] = {}
    stored_id = item.get("id")
    if isinstance(stored_id, dict):
        for param in path_params:
            value = stored_id.get(param["name"], stored_id.get(param["id_name"]))
            if value is not None and value != "":
                args[param["name"]] = value
    elif stored_id is not None and stored_id != "" and len(path_params) == 1:
        args[path_params[0]["name"]] = stored_id

    endpoint = str(item.get("endpoint") or "").strip()
    if endpoint and len(args) < len(path_params):
        endpoint_path = endpoint.split(" ", 1)[-1].split("?", 1)[0].strip("/")
        parts = endpoint_path.split("/")
        if parts and parts[0] == config["path"] and len(parts[1:]) >= len(path_params):
            for param, value in zip(path_params, parts[1:]):
                args.setdefault(param["name"], value)

    ui_language = item.get("ui_language")
    if ui_language:
        args["ui_language"] = normalize_ui_language(ui_language)

    if all(str(args.get(param["name"], "")).strip() for param in path_params):
        return tool_name, args
    return None


def latest_detail_tool_context(context: list[dict[str, Any]]) -> tuple[str, dict[str, Any]] | None:
    for item in reversed(context):
        if not isinstance(item, dict) or item.get("type") != "tool":
            continue
        detail_context = detail_args_from_context_item(item)
        if detail_context:
            return detail_context
    return None


@app.post("/text-chat")
async def text_chat(payload: TextChatRequest) -> dict[str, Any]:
    api_key = require_openai_api_key()  # VOICE-AGENT-277

    message = payload.message.strip()
    # VOICE-AGENT-158: a picture is a question. A turn carrying an image_ref and no words is the
    # nominal case of the Look button ("what is this?"), so the empty-message refusal now applies
    # only when there is nothing at all to answer.
    image_ref = (payload.image_ref or "").strip()
    if not message and not image_ref:
        raise HTTPException(status_code=400, detail="Missing message")

    # VOICE-AGENT-118. /text-chat takes a JSON payload and no Request object, so the persona
    # slug travels in the body here while the voice path puts it on the /session query string.
    active_soul = resolve_soul(payload.soul)
    model = os.getenv("OPENAI_TEXT_MODEL", "gpt-6-sol")
    about_intent = agent_about_intent(message)
    if about_intent:
        return await compose_agent_about(message, active_soul, about_intent)
    verbose_detail_request = is_verbose_detail_request(message)
    generic_verbose_detail_request = is_generic_verbose_detail_request(message)
    # VOICE-AGENT-104: pre-fetch the active entity's verbose detail not only on the terse
    # anchored "tell me more" phrases but also when the message is a rich background
    # question (production / release / reception / writing) about the entity already on
    # screen. Guarded by an existing active-entity detail context so a brand-new search
    # never triggers it, and the forced query_text2sql still runs underneath.
    background_detail_request = is_background_detail_request(message)
    active_detail_context = latest_detail_tool_context(payload.context)
    latest_detail_context = (
        active_detail_context
        if active_detail_context
        and (generic_verbose_detail_request or background_detail_request)
        else None
    )
    context_lines = []
    # VOICE-AGENT-093 diagnostic: how many same-name candidates the INCOMING context
    # carried. On a selection turn this must be > 0 for the model to resolve the choice
    # by id; a 0 here (with a name_ambiguity offered the turn before) means the browser
    # did not retain them — typically a stale cached app.js.
    carried_candidate_count = 0
    for item in payload.context[-10:]:
        item_type = str(item.get("type", "")).strip()
        text = str(item.get("text", "")).strip()
        if item_type in {"user", "assistant"} and text:
            context_lines.append(f"{item_type}: {text}")
        elif item_type == "tool":
            tool_name = str(item.get("tool_name", "tool")).strip()
            entity = str(item.get("entity", "")).strip()
            item_id = item.get("id")
            endpoint = str(item.get("endpoint", "")).strip()
            detail_bits = [f"tool: {tool_name}"]
            if entity:
                detail_bits.append(f"entity={entity}")
            if item_id is not None and item_id != "":
                detail_bits.append(f"id={json.dumps(item_id, ensure_ascii=False)}")
            if endpoint:
                detail_bits.append(f"endpoint={endpoint}")
            # VOICE-AGENT-093: surface the retained same-name candidates + their IDs so a
            # later selection reply ("the director") can be resolved from this list rather
            # than from a fresh search of the reply text (see DISAMBIGUATION_TEXT_ADDENDUM).
            name_ambiguity = item.get("name_ambiguity")
            if isinstance(name_ambiguity, dict) and name_ambiguity.get("candidates"):
                carried_candidate_count = max(
                    carried_candidate_count, len(name_ambiguity["candidates"])
                )
                candidate_bits = []
                for candidate in name_ambiguity["candidates"][:12]:
                    discriminator = candidate.get("discriminator") or {}
                    disc_str = ", ".join(
                        f"{key}={value}"
                        for key, value in discriminator.items()
                        if value not in (None, "")
                    )
                    label = str(candidate.get("display") or "").strip()
                    candidate_bits.append(
                        f"id={json.dumps(candidate.get('id'), ensure_ascii=False)} "
                        f"{label} ({disc_str})".strip()
                    )
                detail_bits.append(
                    "name_ambiguity anchor="
                    + json.dumps(name_ambiguity.get("anchor"), ensure_ascii=False)
                    + " candidates=[" + "; ".join(candidate_bits) + "]"
                )
            context_lines.append(" ".join(detail_bits).strip())

    # VOICE-AGENT-143: the date also travels in the INPUT, not only in the instructions.
    # Measured 2026-07-29 on the exact turn that motivated the ticket: with the date only in
    # the instructions (last of ~4500 words of operational prose) the model still answered
    # "episode 5" and filed an episode broadcast three days earlier under "still to come".
    # It never compared the dates because the clock was nowhere near the facts. Sitting at
    # the head of the input, one line above the conversation and the tool result it reasons
    # over, it is read at the moment the dates are.
    input_text = (
        current_date_line()
        + "\n\nRecent conversation context:\n"
        + ("\n".join(context_lines) if context_lines else "(none)")
        + "\n\nUser message:\n"
        # VOICE-AGENT-158: the words are optional on a picture turn, so say what was sent rather
        # than leaving an empty heading the model has to interpret. The bracket text is a
        # description of the turn, not a question to answer: the question was composed by the
        # vision pre-stage and is reported in vision_evidence.composed_question.
        + (message if message else "[no words: the user sent a photo and nothing else]")
    )
    ui_language = resolve_ui_language(payload.ui_language, message)
    initial_text2sql_args = {
        "query": message,
        "ui_language": ui_language,
        "page": 1,
        **({"image_ref": image_ref} if image_ref else {}),
    }
    # VOICE-AGENT-095: on a disambiguation SELECTION turn (an earlier turn offered
    # name_ambiguity candidates the browser still carries), do NOT pre-force
    # query_text2sql. Forcing a search of a selection phrase ("the most recent one",
    # "yes, that one") returns junk / 0 rows whose grid BLANKS the screen (the forced
    # query drives the render). Instead let the model resolve the pick from the carried
    # candidates and call the detail tool itself; if the message is actually a new
    # unrelated question it still has query_text2sql as an auto tool. This finally does
    # the "don't re-force" deferred in VOICE-AGENT-093.
    #
    # VOICE-AGENT-158: an image overrides that skip. A photo is never a selection among the
    # candidates of the previous turn, it is a new question whose words do not exist yet — they
    # are composed by the API's vision pre-stage from the picture itself. Skipping the forced call
    # here would leave the turn with no search at all and an image nobody read.
    is_selection_turn = carried_candidate_count > 0 and not image_ref
    initial_text2sql_output = (
        None
        if is_selection_turn
        else await execute_text_tool("query_text2sql", initial_text2sql_args)
    )
    # VOICE-AGENT-103: persona comes from SOUL.md, not from inline prose. VOICE-AGENT-118:
    # the persona is selected per request (payload `soul`) and owns the length delta; only the
    # operational instructions below stay inline.
    instructions = (
        soul_instructions(active_soul)
        + " " + persona_length_instructions(active_soul, spoken=False) + " "
        "The server has already executed query_text2sql for the user's typed "
        "message and provided the result in the input. Base your answer on "
        "that tool result, not on pretraining. If the user asks for details "
        "about a specific returned entity, call the dedicated detail tool with "
        "that entity ID (ID_LOCATION for locations, never the Wikidata Q-id; "
        "ID_SOURCE_WORK for source works). "
        "Seasons use ID_SERIE plus "
        "SEASON_NUMBER; episodes use ID_SERIE, SEASON_NUMBER, and EPISODE_NUMBER. "
        "Pass ui_language to search and detail tools, using fr for French "
        "questions and en otherwise. Use returned tool data "
        "to answer in plain text. When wikipedia_content is returned for an "
        "entity, use it as grounding for questions asking for background, "
        "history, biography, plot context, or explanatory details. Do not "
        "produce audio. "
        + ("" if active_soul.slug in PERSONA_RESPONSE_LENGTHS or active_soul.brevity == "expansive" else TEXT_SUBTITLE_BREVITY)
        + "IDs are "
        "internal tool arguments only: never mention IMDb, Wikidata, TMDb, "
        "TVDB, ID_* fields, or any other database identifiers in user-facing "
        "subtitle text. Use entity names and titles; include the visible year "
        "or subtitle when it distinguishes duplicate titles. Do not enumerate "
        "cards with result numbers unless the user explicitly asks for "
        "numbered output. "
        + persona_screen_result_instructions(active_soul)
        + " " + ON_SCREEN_INSTRUCTIONS  # phase 3 lot D, second pass
    )
    instructions += (
        " " + persona_verbose_instructions(active_soul)
        + " " + RECOVERY_INSTRUCTIONS
        + " " + RESULT_COUNT_INSTRUCTIONS
        + " " + DISAMBIGUATION_INSTRUCTIONS
        + " " + DISAMBIGUATION_TEXT_ADDENDUM
        + " " + GROUNDED_ABSENCE_INSTRUCTIONS
        # VOICE-AGENT-185: the same rule in both modes, per the VOICE-AGENT-112 lesson. It
        # bites less here, since /text-chat pre-fires one search per message whatever the
        # model thinks, but the model still chooses the tools for every turn after that.
        + " " + FOLLOW_UP_ROUTING_INSTRUCTIONS
        + " " + SOURCE_WORK_INSTRUCTIONS  # VOICE-AGENT-218
        + " " + LOCATION_INSTRUCTIONS  # VOICE-AGENT-227
        + " " + GROUP_WORKS_INSTRUCTIONS  # VOICE-AGENT-225
        # VOICE-AGENT-143: recomputed on every typed turn, so the text path is always exact.
        + " " + current_date_instructions()
    )
    if image_ref:
        # VOICE-AGENT-158: only on a picture turn. A text-only turn's prompt is unchanged, so
        # the image feature costs it nothing — neither tokens nor a rule to read past.
        instructions += " " + VISION_TURN_INSTRUCTIONS + " " + VISION_ERROR_INSTRUCTIONS
    image_error = (
        initial_text2sql_output.get("image_error")
        if isinstance(initial_text2sql_output, dict)
        else None
    )
    request_base = {
        "model": model,
        "instructions": instructions,
        "tools": text_tool_definitions(),
        "tool_choice": "auto",
        "store": False,
        # Safety net: default truncation is "disabled", which is exactly the
        # context_length_exceeded 400 this ticket fixed. "auto" drops the oldest input
        # items to fit instead of failing the turn outright if compaction upstream is
        # ever insufficient (e.g. many recovery-loop iterations in one turn).
        "truncation": "auto",
    }
    input_items: list[Any] = [
        {
            "role": "user",
            "content": input_text,
        },
    ]
    tool_outputs: list[dict[str, Any]] = []
    if initial_text2sql_output is not None:
        input_items.append({
            "role": "user",
            "content": (
                "query_text2sql tool output for the user message:\n"
                + json.dumps(compact_search_for_model(initial_text2sql_output))
            ),
        })
        tool_outputs.append({
            "name": "query_text2sql",
            "args": initial_text2sql_args,
            "output": initial_text2sql_output,
            "forced": True,
        })
        if isinstance(image_error, dict) and image_error.get("message"):
            # VOICE-AGENT-158: last item in the input, right where the answer gets written, and
            # phrased as a value to copy rather than a rule to obey. The tool result above already
            # carries the same sentence in place of its raw error.
            input_items.append({
                "role": "user",
                "content": (
                    "The photo could not be used on this turn. Your entire answer is this "
                    "sentence, copied exactly, with nothing added and nothing named beyond it:\n"
                    + image_error["message"]
                ),
            })
    else:
        # VOICE-AGENT-095: selection turn — no forced query. Tell the model the carried
        # candidates are its source and it must fetch the resolved detail (or run
        # query_text2sql itself if this is actually a new question).
        input_items.append({
            "role": "user",
            "content": (
                "No query_text2sql was pre-executed for this message: the conversation "
                "context above carries a name_ambiguity candidate list, so treat this "
                "message as a possible selection among those candidates. If it selects or "
                "confirms one candidate (directly, indirectly, or as a confirmation), call "
                "that candidate's detail tool with its id now and answer from it. If it is "
                "instead a new question unrelated to the candidates, call query_text2sql "
                "yourself with the user's message."
            ),
        })
    if latest_detail_context:
        detail_tool_name, detail_args = latest_detail_context
        detail_args = {**detail_args, "ui_language": ui_language}
        verbose_detail_output = await execute_text_tool(detail_tool_name, detail_args)
        input_items.append(
            {
                "role": "user",
                "content": (
                    "Verbose detail tool output for the user's generic tell-me-more request. "
                    "Answer from this without calling the same detail tool again unless it is insufficient:\n"
                    + json.dumps(
                        compact_detail_for_model(verbose_detail_output, verbose=True, intent_text=message),
                        ensure_ascii=False,
                    )
                ),
            }
        )
        tool_outputs.append({
            "name": detail_tool_name,
            "args": detail_args,
            "output": verbose_detail_output,
            "forced": True,
            "verbose": True,
        })
    upstream_body: Any = {}

    async with httpx.AsyncClient(timeout=60) as client:
        for _ in range(6):
            try:
                response = await client.post(
                    "https://api.openai.com/v1/responses",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                    },
                    json={**request_base, "input": input_items},
                )
            except httpx.HTTPError as exc:
                raise HTTPException(status_code=502, detail=str(exc)) from exc

            content_type = response.headers.get("content-type", "")
            if "application/json" in content_type:
                upstream_body = response.json()
            else:
                upstream_body = response.text

            if response.status_code >= 400:
                raise HTTPException(
                    status_code=response.status_code,
                    detail=upstream_body,
                )
            if not isinstance(upstream_body, dict):
                break

            output_items = upstream_body.get("output", [])
            function_calls = [
                item for item in output_items
                if isinstance(item, dict) and item.get("type") == "function_call"
            ]
            if not function_calls:
                break

            input_items.extend(output_items)
            for call in function_calls:
                tool_name = str(call.get("name", ""))
                try:
                    arguments = json.loads(call.get("arguments") or "{}")
                except json.JSONDecodeError:
                    arguments = {}
                if isinstance(arguments, dict):
                    arguments["ui_language"] = ui_language
                output = await execute_text_tool(tool_name, arguments)
                tool_outputs.append({
                    "name": tool_name,
                    "args": arguments,
                    "output": output,
                    "verbose": bool(verbose_detail_request and DETAIL_TOOL_BY_NAME.get(tool_name)),
                })
                if DETAIL_TOOL_BY_NAME.get(tool_name):
                    model_output = compact_detail_for_model(
                        output, verbose=verbose_detail_request, intent_text=message
                    )
                elif tool_name == "query_text2sql":
                    model_output = compact_search_for_model(output)
                else:
                    model_output = output
                input_items.append({
                    "type": "function_call_output",
                    "call_id": call.get("call_id"),
                    "output": json.dumps(model_output),
                })

    output_text = plain_subtitle_text(extract_response_text(upstream_body)) or extract_response_text(upstream_body)

    # Server-side logging for the typed /text-chat path. The browser only records
    # lengths for text turns (text_chat_sent / text_chat_success), which made typed
    # disambiguation impossible to reconstruct from the log (VOICE-AGENT-093 debugging).
    # Record the same shapes the Realtime path emits — the user message, EVERY tool call
    # (name + id, not just query_text2sql), and the assistant reply — all tagged
    # source="text-chat" so one offline harvest covers voice and text uniformly.
    write_client_log("user_transcript", {
        "source": "text-chat",
        "transcript": message,
        # VOICE-AGENT-118: which persona answered this turn (voice logs it once per session
        # via soul_selected; the text path is stateless, so it is stamped per turn).
        "soul": active_soul.slug,
        # >0 on a selection turn = the browser carried the candidates (fresh app.js);
        # 0 after a disambiguation offer = candidates lost in transit (stale app.js).
        "carried_candidate_count": carried_candidate_count,
        # VOICE-AGENT-095: True when the forced query_text2sql was skipped so it could
        # not blank the screen; the model then fetches the resolved detail itself.
        "forced_query_skipped": is_selection_turn,
        # VOICE-AGENT-158: the name of the photo this turn asked about, never its bytes. This is
        # what makes a picture question replayable from the log alone, the whole point of the API
        # keeping the image under a name of its own (FASTAPI-TEXT2SQL-275).
        "image_ref": image_ref,
    })
    for o in tool_outputs:
        name = str(o.get("name") or "")
        out = o.get("output") if isinstance(o.get("output"), dict) else {}
        if name == "query_text2sql":
            na = out.get("name_ambiguity")
            write_client_log("tool_call_success", {
                "name": "query_text2sql",
                "source": "text-chat",
                "result_count": out.get("result_count"),
                "has_more": out.get("has_more"),
                "diagnostic": out.get("diagnostic"),
                "forced": bool(o.get("forced")),
                # Surface whether the same-name flag fired, so a disambiguation turn is
                # visible in the log (VOICE-AGENT-093 / FASTAPI-TEXT2SQL-157).
                "name_ambiguity_count": (na.get("count") if isinstance(na, dict) else None),
                # VOICE-AGENT-158: what the picture turn cost and what it produced. `error_code`
                # matters most — the four image failures come back as HTTP 200, so without it a
                # purged photo is indistinguishable in the log from a photo nobody recognized.
                **_vision_log_fields(out),
            })
        elif DETAIL_TOOL_BY_NAME.get(name):
            write_client_log("tool_call_success", {
                "name": name,
                "source": "text-chat",
                "entity": out.get("entity") or DETAIL_TOOL_BY_NAME.get(name) or "",
                "id": (o.get("args") or {}).get("id") or out.get("id") or "",
                "forced": bool(o.get("forced")),
            })
    write_client_log("assistant_transcript", {"source": "text-chat", "transcript": output_text})
    log_meta_talk("text-chat", output_text)

    return {
        "configured": True,
        "model": model,
        "message": message,
        "text": output_text,
        "tool_outputs": tool_outputs,
        # VOICE-AGENT-158: echoed so the browser can confirm which photo this answer was built
        # from before it keeps holding the reference for the next turn.
        "image_ref": image_ref,
        "upstream_id": upstream_body.get("id") if isinstance(upstream_body, dict) else "",
    }


# VOICE-AGENT-195. "Brief me" asks what matters about the record on screen, not what it is
# about: the tagline above the button already tells the story, so the briefing is about
# standing, significance and influence. It is written once, here, for both modes: the text
# path shows it as subtitles, the voice path hands the same words to the Realtime model to
# read aloud, so the two modes cannot drift apart (the VOICE-AGENT-112 lesson).
BRIEF_INSTRUCTIONS = (
    "The user pressed the Brief me button on the page of the record given in the input. "
    "Tell them what is important about this record: why it matters, its standing, what "
    "sets it apart, the awards or recognition it received, its influence or legacy; for a "
    "person, the defining points of their career; for a company, a place or any other "
    "record, what makes it notable in film and television. Do not retell the plot and do "
    "not repeat the tagline shown on the page: mention the story in one clause at most, "
    "only when the rest cannot be understood without it. Ground every fact in the detail "
    "record and the wikipedia_content provided, and invent nothing: when the record carries "
    "little, say less rather than pad. Write four to six sentences of flowing prose, with no "
    "list, no heading and no markdown, because the text is read aloud and shown as "
    "subtitles. Never mention IMDb, Wikidata, TMDb, ID_* fields or any other database "
    "identifier. Answer in {language}."
)


@app.post("/brief")
async def brief(payload: BriefRequest) -> dict[str, Any]:
    api_key = require_openai_api_key()  # VOICE-AGENT-277

    tool_name = payload.tool_name.strip()
    if not DETAIL_TOOL_BY_NAME.get(tool_name):
        raise HTTPException(status_code=400, detail=f"Unsupported detail tool: {tool_name}")

    ui_language = normalize_ui_language(payload.ui_language or payload.args.get("ui_language"))
    detail_args = {
        key: value for key, value in payload.args.items()
        if key not in {"toolName", "collection", "page", "rows_per_page"}
    }
    detail_args["ui_language"] = ui_language
    detail_output = await execute_text_tool(tool_name, detail_args)
    if not isinstance(detail_output, dict) or detail_output.get("error") or not detail_output.get("detail"):
        error = detail_output.get("error") if isinstance(detail_output, dict) else ""
        raise HTTPException(status_code=502, detail=error or "No detail record returned")

    active_soul = resolve_soul(payload.soul)
    model = os.getenv("OPENAI_TEXT_MODEL", "gpt-6-sol")
    instructions = (
        soul_instructions(active_soul)
        + " "
        + persona_composer_instructions(active_soul, "brief", ui_language)
        + " " + current_date_instructions()
    )
    input_text = (
        current_date_line()
        + "\n\nRecord on screen (detail tool output):\n"
        + json.dumps(
            compact_detail_for_model(detail_output, verbose=True),
            ensure_ascii=False,
        )
    )
    async with httpx.AsyncClient(timeout=60) as client:
        try:
            response = await client.post(
                "https://api.openai.com/v1/responses",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "instructions": instructions,
                    "input": [{"role": "user", "content": input_text}],
                    "store": False,
                    "truncation": "auto",
                },
            )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    content_type = response.headers.get("content-type", "")
    upstream_body: Any = response.json() if "application/json" in content_type else response.text
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=upstream_body)

    output_text = extract_response_text(upstream_body)
    write_client_log("brief_success", {
        "source": "brief",
        "tool_name": tool_name,
        "entity": detail_output.get("entity") or DETAIL_TOOL_BY_NAME.get(tool_name) or "",
        "id": detail_output.get("id") or detail_args.get("id") or "",
        "ui_language": ui_language,
        "soul": active_soul.slug,
        "model": model,
        "length": len(output_text),
    })
    write_client_log("assistant_transcript", {"source": "brief", "transcript": output_text})
    log_meta_talk("brief", output_text, tool_name=tool_name)
    return {
        "model": model,
        "tool_name": tool_name,
        "entity": detail_output.get("entity", ""),
        "ui_language": ui_language,
        "text": output_text,
    }


# VOICE-AGENT-197. A deep-dive voice question is answered here, where the full record fits, and
# only the answer crosses the data channel. Measured on the French New Wave (2026-10-02): the
# browser had to cut 31 KB of material to 14 KB, kept a 50-film list and two clipped sections,
# and the model said it knew nothing about techniques or directors that sat in the dropped ones.
DEEP_ANSWER_INSTRUCTIONS = (
    "The user is talking with you by voice about the record given in the input, and asked the "
    "question given at the end of the input. Answer that question, and only that question, from "
    "the detail record and the wikipedia_content provided. Ground every fact in that material and "
    "invent nothing: never fill a gap from your own memory or training. Speak as someone who knows "
    "the subject, never as someone reading a document: never mention records, data, results, "
    "summaries, sections, sources, Wikipedia, the database, tools, the material, or what you were "
    "given. When the "
    "material does not cover part of the question, say so in one short natural clause, the way a "
    "knowledgeable person would, then go on with what you do know. When two passages disagree on "
    "a date or a figure, never describe the disagreement: leave that detail out, or say it without "
    "the contested part. Write spoken prose of about six to ten sentences, fewer when the question "
    "is narrow, with no list, no heading and no markdown, "
    "because it is read aloud. Use the earlier turns only to understand what the question refers "
    "to. Never mention IMDb, Wikidata, TMDb, ID_* fields or any other database identifier. Answer "
    "in {language}."
)
# Sections that carry links and citations, not answers. Matched on the normalized title prefix,
# English and French, so "Notes and references" and "Liens externes" both go.
DEEP_ANSWER_SKIPPED_SECTION_PREFIXES = (
    "see also", "notes", "references", "external links", "further reading", "bibliography",
    "sources", "citations", "voir aussi", "liens externes", "bibliographie", "articles connexes",
)
DEEP_ANSWER_MAX_SECTION_CHARS = 6000
DEEP_ANSWER_MAX_TOTAL_CHARS = 60000
# Image lists answer nothing and are most of a series sheet's weight (VOICE-AGENT-154).
DEEP_ANSWER_MEDIA_KEYS = frozenset(
    {"posters", "backdrops", "stills", "logos", "profiles", "videos", "wikipedia_images"}
)
DEEP_ANSWER_MAX_LIST_ITEMS = 25
DEEP_ANSWER_MAX_CONTEXT_TURNS = 6


def deep_answer_model_settings() -> tuple[str, str]:
    """Model and reasoning effort of the composer, separate from the text chat (VOICE-AGENT-197).

    The answer is spoken, so its latency adds to a voice turn: the composer gets its own pair of
    settings instead of riding on OPENAI_TEXT_MODEL. Bench of 2026-10-03 (movement, series in
    French, person, film, same material as this endpoint): Sol at its default effort 5.4 s mean;
    with reasoning off, Sol `none` 3.75 s and Luna `low` 3.84 s over 12 calls each. So the gain
    is in the effort, not the model, and at equal speed Sol wins on the answer: Luna described
    its own source twice in 12 ("the material here", "the career summary I have") and set
    titles in markdown four times, Sol did neither. An empty effort, or `default`, sends no
    `reasoning` field, which leaves the model at its own default.
    """
    model = (os.getenv("DEEP_ANSWER_MODEL") or "gpt-6-sol").strip()
    effort = (os.getenv("DEEP_ANSWER_REASONING_EFFORT") or "none").strip().lower()
    if effort == "default":
        effort = ""
    return model, effort


def deep_answer_request_body(model: str, effort: str, instructions: str, input_text: str) -> dict[str, Any]:
    body: dict[str, Any] = {
        "model": model,
        "instructions": instructions,
        "input": [{"role": "user", "content": input_text}],
        "store": False,
        "truncation": "auto",
    }
    if effort:
        body["reasoning"] = {"effort": effort}
    return body


def deep_answer_material(detail_output: dict[str, Any], question: str) -> dict[str, Any]:
    """The detail record as the composer reads it: media lists out, long lists capped, and every
    Wikipedia section that can carry an answer, ranked by the question (VOICE-AGENT-197)."""
    detail = detail_output.get("detail") if isinstance(detail_output.get("detail"), dict) else {}
    record: dict[str, Any] = {}
    for key, value in detail.items():
        if key == "wikipedia_content" or key in DEEP_ANSWER_MEDIA_KEYS or key in WIKIPEDIA_MENTION_KEYS:
            continue
        if isinstance(value, list) and len(value) > DEEP_ANSWER_MAX_LIST_ITEMS:
            record[key] = value[:DEEP_ANSWER_MAX_LIST_ITEMS]
            record[f"{key}_total"] = len(value)
        else:
            record[key] = value

    sections = detail.get("wikipedia_content")
    sections = [s for s in sections if isinstance(s, dict)] if isinstance(sections, list) else []
    kept = []
    for section in sections:
        title = str(section.get("title") or section.get("TITLE") or "").strip()
        if normalized_intent_text(title).startswith(DEEP_ANSWER_SKIPPED_SECTION_PREFIXES):
            continue
        content = str(section.get("content") or section.get("CONTENT") or "").strip()
        if content:
            kept.append({"title": title, "content": content})
    # Intro first as the anchor, then the sections whose titles answer this question, in article
    # order on equal scores (sorted() is stable), so the total cap cuts the least relevant ones.
    if len(kept) > 1:
        tokens = _intent_tokens(question)
        kept = [kept[0], *sorted(kept[1:], key=lambda s: -_title_intent_score(s["title"], tokens))]
    wikipedia_content = []
    total = 0
    for section in kept:
        content = section["content"]
        if len(content) > DEEP_ANSWER_MAX_SECTION_CHARS:
            content = content[:DEEP_ANSWER_MAX_SECTION_CHARS].rstrip() + "..."
        if total + len(content) > DEEP_ANSWER_MAX_TOTAL_CHARS:
            break
        total += len(content)
        wikipedia_content.append({"title": section["title"], "content": content})

    return {
        "entity": detail_output.get("entity", ""),
        "detail": record,
        "wikipedia_content": wikipedia_content,
    }


# VOICE-AGENT-216. A series record lists its seasons, not its episodes, so "which episode has
# the best rating?" on the Breaking Bad page (2026-10-10) got a season average and "I can't tell
# you which individual episode", while every episode's rating sat one season call away (Felina,
# 9.8). On a series page, a question about episodes now brings every season's episode list into
# the composer's material, ranked, and names the episode the screen should open.
EPISODE_QUESTION_WORDS = frozenset(normalized_intent_text(w) for w in LEXICONS.get("episode_question_words", []))
EPISODE_BEST_WORDS = frozenset(normalized_intent_text(w) for w in LEXICONS.get("episode_best_words", []))
EPISODE_WORST_WORDS = frozenset(normalized_intent_text(w) for w in LEXICONS.get("episode_worst_words", []))
EPISODE_RANKING_MAX_SEASONS = 40
EPISODE_RANKING_TOP = 10
EPISODE_RANKING_BOTTOM = 5
EPISODE_RANKING_INSTRUCTIONS = (
    "The input also carries episode_ratings, built from every season's episode list: "
    "highest_rated and lowest_rated rank the episodes of the whole series by rating, and "
    "best_by_season gives each season's top episode. Answer a question about episodes from it, "
    "naming the episode by its title, its season and episode number, and its rating."
)


def episode_question_kind(question: Any) -> str:
    """'' when the question is not about episodes, else 'best', 'worst' or 'other'."""
    words = set(normalized_intent_text(question).split())
    if not words & EPISODE_QUESTION_WORDS:
        return ""
    if words & EPISODE_WORST_WORDS:
        return "worst"
    if words & EPISODE_BEST_WORDS:
        return "best"
    return "other"


def _episode_row(season_number: int, episode: dict[str, Any]) -> dict[str, Any]:
    return {
        "season_number": season_number,
        "episode_number": episode.get("EPISODE_NUMBER"),
        "title": episode.get("EPISODE_TITLE") or "",
        "rating": episode.get("IMDB_RATING"),
        "votes": episode.get("IMDB_VOTES"),
        "air_date": episode.get("DAT_AIR") or "",
    }


async def series_episode_ratings(id_serie: Any, seasons: Any, ui_language: str) -> dict[str, Any] | None:
    """Every rated episode of a series, ranked, from one season call per season (specials out)."""
    numbers = sorted({
        int(s["SEASON_NUMBER"]) for s in (seasons if isinstance(seasons, list) else [])
        if isinstance(s, dict) and isinstance(s.get("SEASON_NUMBER"), int) and s["SEASON_NUMBER"] > 0
    })[:EPISODE_RANKING_MAX_SEASONS]
    if not numbers:
        return None
    outputs = await asyncio.gather(*(
        get_entity_detail_data("season", {"id_serie": id_serie, "season_number": n, "ui_language": ui_language})
        for n in numbers
    ), return_exceptions=True)
    episodes: list[dict[str, Any]] = []
    total = 0
    for number, output in zip(numbers, outputs):
        detail = output.get("detail") if isinstance(output, dict) else None
        listed = detail.get("episodes") if isinstance(detail, dict) else None
        for episode in listed if isinstance(listed, list) else []:
            if not isinstance(episode, dict):
                continue
            total += 1
            if isinstance(episode.get("IMDB_RATING"), (int, float)):
                episodes.append(_episode_row(number, episode))
    if not episodes:
        return None
    # Equal ratings: the episode more people rated first, then the earlier one.
    ranked = sorted(episodes, key=lambda e: (-e["rating"], -(e["votes"] or 0), e["season_number"], e["episode_number"] or 0))
    best_by_season: dict[int, dict[str, Any]] = {}
    for episode in ranked:
        best_by_season.setdefault(episode["season_number"], episode)
    return {
        "episodes_listed": total,
        "episodes_rated": len(ranked),
        "highest_rated": ranked[:EPISODE_RANKING_TOP],
        "lowest_rated": list(reversed(ranked[-EPISODE_RANKING_BOTTOM:])),
        "best_by_season": [best_by_season[n] for n in sorted(best_by_season)],
    }


@app.post("/deep-answer")
async def deep_answer(payload: DeepAnswerRequest) -> dict[str, Any]:
    api_key = require_openai_api_key()  # VOICE-AGENT-277

    tool_name = payload.tool_name.strip()
    if not DETAIL_TOOL_BY_NAME.get(tool_name):
        raise HTTPException(status_code=400, detail=f"Unsupported detail tool: {tool_name}")
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Missing question")

    started = datetime.now(timezone.utc)
    ui_language = normalize_ui_language(payload.ui_language or payload.args.get("ui_language"))
    detail_args = {
        key: value for key, value in payload.args.items()
        if key not in {"toolName", "collection", "page", "rows_per_page"}
    }
    detail_args["ui_language"] = ui_language
    detail_output = await execute_text_tool(tool_name, detail_args)
    if not isinstance(detail_output, dict) or detail_output.get("error") or not detail_output.get("detail"):
        error = detail_output.get("error") if isinstance(detail_output, dict) else ""
        raise HTTPException(status_code=502, detail=error or "No detail record returned")

    active_soul = resolve_soul(payload.soul)
    model, effort = deep_answer_model_settings()
    instructions = (
        soul_instructions(active_soul)
        + " "
        + persona_composer_instructions(active_soul, "deep", ui_language)
        + " " + current_date_instructions()
    )
    material = deep_answer_material(detail_output, question)
    # VOICE-AGENT-216: the episodes of a series, fetched only when the question is about them.
    episode_kind = episode_question_kind(question) if tool_name == "get_series_detail" else ""
    episode_ratings = None
    episode_pick = None
    if episode_kind:
        series = detail_output.get("detail") or {}
        id_serie = series.get("ID_SERIE") or detail_args.get("id")
        episode_ratings = await series_episode_ratings(id_serie, series.get("seasons"), ui_language)
        if episode_ratings:
            material["episode_ratings"] = episode_ratings
            instructions += " " + EPISODE_RANKING_INSTRUCTIONS
            ranking = {"best": "highest_rated", "worst": "lowest_rated"}.get(episode_kind)
            if ranking and episode_ratings[ranking]:
                episode_pick = {"id_serie": id_serie, **episode_ratings[ranking][0]}
    material_json = json.dumps(material, ensure_ascii=False)
    turns = [str(turn).strip() for turn in payload.context if str(turn).strip()]
    turns = turns[-DEEP_ANSWER_MAX_CONTEXT_TURNS:]
    input_text = (
        current_date_line()
        + "\n\nRecord on screen (detail tool output):\n"
        + material_json
        + ("\n\nEarlier turns:\n" + "\n".join(turns) if turns else "")
        + "\n\nQuestion: " + question
    )
    async with httpx.AsyncClient(timeout=45) as client:
        try:
            response = await client.post(
                "https://api.openai.com/v1/responses",
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=deep_answer_request_body(model, effort, instructions, input_text),
            )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    content_type = response.headers.get("content-type", "")
    upstream_body: Any = response.json() if "application/json" in content_type else response.text
    if response.status_code >= 400:
        raise HTTPException(status_code=response.status_code, detail=upstream_body)

    # Luna sets titles in *italics* despite the no-markdown rule (bench of 2026-10-03), and the
    # text is shown as subtitles: keep the words, drop the asterisks. Kept for whichever model
    # DEEP_ANSWER_MODEL selects.
    output_text = re.sub(r"\*{1,2}([^*\n]+)\*{1,2}", r"\1", extract_response_text(upstream_body))
    if not output_text:
        raise HTTPException(status_code=502, detail="Empty deep answer")
    elapsed = (datetime.now(timezone.utc) - started).total_seconds()
    # The text is logged so the relay can be checked against the spoken assistant_transcript.
    write_client_log("deep_answer_success", {
        "tool_name": tool_name,
        "entity": detail_output.get("entity") or DETAIL_TOOL_BY_NAME.get(tool_name) or "",
        "id": detail_output.get("id") or detail_args.get("id") or "",
        "ui_language": ui_language,
        "soul": active_soul.slug,
        "model": model,
        "reasoning_effort": effort or "default",
        "question": question[:300],
        "sections_sent": len(material["wikipedia_content"]),
        "input_bytes": len(input_text.encode("utf-8")),
        "seconds": round(elapsed, 2),
        "length": len(output_text),
        "text": output_text,
        "episode_question": episode_kind or None,
        "episodes_rated": episode_ratings["episodes_rated"] if episode_ratings else None,
        "episode_pick": episode_pick,
    })
    log_meta_talk("deep_answer", output_text, tool_name=tool_name)
    return {
        "model": model,
        "tool_name": tool_name,
        "entity": detail_output.get("entity", ""),
        "ui_language": ui_language,
        "text": output_text,
        # VOICE-AGENT-216: the episode the answer names, for the browser to open on screen.
        "episode_pick": episode_pick,
    }


def _with_date_guardrail(payload: dict[str, Any]) -> dict[str, Any]:
    """Attach the dated precedence rule to a tool payload (VOICE-AGENT-149).

    Applied on the HTTP tool endpoints, which is the VOICE path: the browser posts the
    result straight back into the Realtime conversation as a function_call_output, so this
    line lands in the same message as the air dates the model is about to read. The text
    path is deliberately untouched: it already carries the same line at the head of its
    input and would otherwise say it twice.

    Second pass, same ticket: the dated line was necessary and not sufficient. On 2026-08-03
    the model read Anora's DAT_RELEASE of 2024-10-14, had today's date one line above it in
    the same payload, and still answered "its release date is later than today, so I can't
    treat it as already released", dropping a correct row from its answer. Asking a model to
    compare dates loses against what it believes about a title, so the comparison moved into
    code and it is handed a verdict instead of an arithmetic problem.

    The verdict rides on the row WRAPPER, beside `data` and never inside it: those row dicts
    are the same objects the browser renders cards from, so a key added inside `data` would
    surface as a column in a rendered table.

    Recomputed per call rather than cached: a container that has been up for days must not
    answer with the date it started on.
    """
    if not isinstance(payload, dict):
        return payload
    payload["today"] = current_date_guardrail()
    return _with_date_status(payload)


def _with_date_status(payload: dict[str, Any]) -> dict[str, Any]:
    """The per-record verdicts alone, without the dated line (VOICE-AGENT-149).

    Split out for the TEXT path, which already carries the dated line at the head of its
    input and would say it twice, but must still get the verdicts: the precedence rule now
    tells the model that every record carries `_date_status` and to stay silent about timing
    when it does not. Shipping that sentence on a path where the field is absent would make
    the prompt lie, and a prompt that lies about its own payload is a trap for whoever reads
    it next, model or human.
    """
    if not isinstance(payload, dict):
        return payload
    today = agent_now()[0].date()

    rows = payload.get("rows")
    if isinstance(rows, list):
        for row in rows:
            if isinstance(row, dict):
                statuses = _date_status_map(row.get("data"), today)
                if statuses:
                    row["_date_status"] = statuses

    detail = payload.get("detail")
    if isinstance(detail, dict):
        statuses = _date_status_map(detail, today)
        if statuses:
            payload["date_status"] = statuses
        # VOICE-AGENT-155: the same verdict for the episodes nested under a season sheet.
        # Top level, so it survives the compaction that may drop `detail` entirely.
        episode_summary = _episode_air_summary(detail, today)
        if episode_summary:
            payload["episode_air_status"] = episode_summary
    return payload


@app.post("/tool/text2sql")
async def query_text2sql(payload: Text2SqlRequest) -> dict[str, Any]:
    # VOICE-AGENT-277: in the demo a search is never sent without the visitor's key, whatever
    # version of the API answers (one that still holds a key of its own would pay with it).
    if BYOK_REQUIRED:
        require_openai_api_key()
    return _with_date_guardrail(await query_text2sql_data(payload))


@app.post("/tool/vision-upload")
async def upload_vision_image(request: Request) -> dict[str, Any]:
    """Deposit a photo on the API and return the reference that names it (VOICE-AGENT-158).

    A proxy, twin of the seven others, and it exists for one reason the browser cannot work
    around: `TEXT2SQL_API_KEY_VALUE` lives on this server and must not reach the page. The body
    is the image itself, raw bytes, exactly as `POST /uploads/vision` wants it
    (FASTAPI-TEXT2SQL-275) — no multipart, no base64, which is also why this route reads
    `request.body()` the way `/transcribe` does instead of taking a Pydantic model.

    Nothing is stored here. The image is not written to this container's disk and never enters
    `logs/`: what comes back is a filename, and the filename is the only thing the browser, the
    turn's log entry and every later turn of the conversation ever hold.
    """
    if BYOK_REQUIRED:  # VOICE-AGENT-277: the picture is read with the visitor's key
        require_openai_api_key()
    image_bytes = await request.body()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Missing image body")
    if len(image_bytes) > MAX_VISION_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image upload is too large")

    content_type = request.headers.get("content-type", "image/jpeg")
    media_type = content_type.split(";", 1)[0].strip().lower() or "image/jpeg"
    upload_url = f"{text2sql_base_url()}/uploads/vision"

    # 60s, like /transcribe and unlike the 30s of the JSON tools: this is a body upload over
    # whatever link a phone happens to have, and the one case worth not failing is a poster
    # photographed outdoors.
    async with httpx.AsyncClient(timeout=60) as client:
        try:
            response = await client.post(
                upload_url,
                content=image_bytes,
                headers={**text2sql_auth_headers(), "Content-Type": media_type},
            )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    upstream_content_type = response.headers.get("content-type", "")
    if "application/json" in upstream_content_type:
        upstream_body: Any = response.json()
    else:
        upstream_body = response.text

    if response.status_code >= 400:
        # The upstream statuses are all meaningful to the user (415 names the three accepted
        # formats, 413 the ceiling), so they are passed through rather than flattened into 502.
        # Only a transport failure above becomes one.
        raise HTTPException(status_code=response.status_code, detail=upstream_body)

    image_ref = str(upstream_body.get("image_ref") or "") if isinstance(upstream_body, dict) else ""
    if not image_ref:
        raise HTTPException(status_code=502, detail="Upload returned no image_ref")

    return {
        "configured": True,
        "image_ref": image_ref,
        "bytes": upstream_body.get("bytes") if isinstance(upstream_body, dict) else len(image_bytes),
        "image_format": upstream_body.get("image_format") if isinstance(upstream_body, dict) else "",
        # Surfaced so the browser can say "sent on the 12th, gone since the 11th of next month"
        # rather than discovering the 30-day purge as a broken reference (FASTAPI-TEXT2SQL-275).
        "deposited_at": upstream_body.get("deposited_at") if isinstance(upstream_body, dict) else "",
        "purge_after": upstream_body.get("purge_after") if isinstance(upstream_body, dict) else "",
        "retention_days": (
            upstream_body.get("retention_days") if isinstance(upstream_body, dict) else None
        ),
    }


@app.get("/tool/detail/{entity}/{entity_id}")
async def get_entity_detail(
    entity: str,
    entity_id: str,
    ui_language: str = "en",
    collection: str | None = None,
    page: int = 1,
    rows_per_page: int | None = None,
) -> dict[str, Any]:
    return _with_date_guardrail(await get_entity_detail_data(
        entity,
        {
            "id": entity_id,
            "ui_language": ui_language,
            "collection": collection,
            "page": page,
            "rows_per_page": rows_per_page,
        },
    ))


@app.get("/tool/detail/season/{id_serie}/{season_number}")
async def get_season_detail(
    id_serie: int,
    season_number: int,
    ui_language: str = "en",
    collection: str | None = None,
    page: int = 1,
    rows_per_page: int | None = None,
) -> dict[str, Any]:
    return _with_date_guardrail(await get_entity_detail_data(
        "season",
        {
            "id_serie": id_serie,
            "season_number": season_number,
            "ui_language": ui_language,
            "collection": collection,
            "page": page,
            "rows_per_page": rows_per_page,
        },
    ))


@app.get("/tool/detail/episode/{id_serie}/{season_number}/{episode_number}")
async def get_episode_detail(
    id_serie: int,
    season_number: int,
    episode_number: int,
    ui_language: str = "en",
    collection: str | None = None,
    page: int = 1,
    rows_per_page: int | None = None,
) -> dict[str, Any]:
    return _with_date_guardrail(await get_entity_detail_data(
        "episode",
        {
            "id_serie": id_serie,
            "season_number": season_number,
            "episode_number": episode_number,
            "ui_language": ui_language,
            "collection": collection,
            "page": page,
            "rows_per_page": rows_per_page,
        },
    ))


@app.get("/tool/samples")
async def get_samples(ui_language: str = "en", set: str = "sample", simulate: bool = True) -> dict[str, Any]:
    """Proxy the upstream text2sql /samples endpoint.

    Returns the curated tree of suggested sample questions (each with its parsed
    `assertion` and a `simulated_result` preview) so the browser can render a launch
    showcase without database access. The API key is injected server-side, like the
    other /tool/* proxies.

    ``set`` is forwarded to the upstream: "sample" (all IS_SAMPLE) or "showcase"
    (the curated IS_SHOWCASE picks for the advisor home screen). The launch showcase
    requests "showcase".

    On the demo (``BYOK_REQUIRED``) only the questions the API answers from its SQL cache are
    returned (``cached=true`` upstream): an example shown to a visitor who pays with their own key
    must not make them pay for a new SQL generation, nor fail. ``simulate=false`` leaves the
    previews out, for the example questions of the welcome and of the tips.
    """
    samples_url = f"{text2sql_base_url()}/samples"
    resolved_language = normalize_ui_language(ui_language)
    async with httpx.AsyncClient(timeout=30) as client:
        try:
            response = await client.get(
                samples_url,
                headers=text2sql_headers(),
                params={
                    "ui_language": resolved_language,
                    "set": set,
                    "simulate": "true" if simulate else "false",
                    "cached": "true" if BYOK_REQUIRED else "false",
                },
            )
        except httpx.HTTPError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    content_type = response.headers.get("content-type", "")
    if "application/json" in content_type:
        upstream_body: Any = response.json()
    else:
        upstream_body = response.text

    if response.status_code >= 400:
        raise HTTPException(
            status_code=502,
            detail={
                "upstream_status": response.status_code,
                "upstream_body": upstream_body,
            },
        )

    return {
        "configured": True,
        "ui_language": (
            upstream_body.get("ui_language", resolved_language)
            if isinstance(upstream_body, dict)
            else resolved_language
        ),
        "categories": (
            upstream_body.get("categories", []) if isinstance(upstream_body, dict) else []
        ),
    }


@app.get("/tool/health")
async def get_health() -> dict[str, Any]:
    """Which voice-agent is this, and which text2sql is it talking to (VOICE-AGENT-166).

    Blue/Green flips are decided by ``TEXT2SQL_BASE_URL`` in the host env file, which is
    not in git, so nothing in the repository says which colour a running container reaches.
    The version was already discoverable, buried in the ``upstream`` block of a
    ``/tool/text2sql`` answer, but reading it that way costs a full pipeline run and, on a
    cache miss, LLM tokens. This asks the upstream's own health probe instead
    (FASTAPI-TEXT2SQL-203), which costs nothing and touches no cache.

    Deliberately NOT reported: the upstream URL and its port. The colour follows the parity
    of the patch number, so ``api_version`` already answers the question, and a port only
    describes an internal topology. ``api_configured`` says whether the variable was set at
    all or whether the code default took over, which is the other half of a misconfiguration.

    Unauthenticated like every other ``/tool/*`` proxy. A version number adds nothing to
    what those already return.

    Returns:
        dict: this app's version, plus the upstream's version, readiness and reachability.
    """
    base_url, url_source = text2sql_base_url_with_source()
    result: dict[str, Any] = {
        "app_version": APP_VERSION,
        "api_configured": url_source != "default",
        # VOICE-AGENT-280: file (switchable without restart), env (frozen at docker run) or
        # default. "env" while TEXT2SQL_BASE_URL_FILE is set means the file is unusable.
        "api_url_source": url_source,
        # Verifiable de l'exterieur, comme api_version : le drapeau se lit dans l'environnement,
        # que Docker fige au `docker run`, donc un simple redemarrage ne suffit pas a le changer
        # et cette sonde est le seul moyen de savoir ce que le conteneur applique vraiment.
        "complex_question_processing": complex_question_processing_enabled(),
        "api_reachable": False,
        "api_version": None,
        "api_ready": None,
        "api_instance": None,
    }
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(f"{base_url}/", headers=text2sql_headers())
    except httpx.HTTPError as exc:
        # Never 502 here: a health probe that fails to answer tells the caller nothing.
        # An unreachable upstream is a result, not an error.
        result["error"] = str(exc)
        return result

    if response.status_code >= 400:
        result["error"] = f"upstream returned {response.status_code}"
        return result

    result["api_reachable"] = True
    try:
        body = response.json()
    except ValueError:
        result["error"] = "upstream health probe did not return JSON"
        return result

    if isinstance(body, dict):
        # api_version is absent on an instance older than FASTAPI-TEXT2SQL-203; leaving the
        # key null says "this upstream cannot tell me" rather than inventing a version.
        result["api_version"] = body.get("api_version")
        result["api_ready"] = body.get("bktrees_ready")
        # The name of the API instance that answers (blue, green, violet, brown), shown read-only
        # in the About screen next to its version. Kept only when it looks like a name, since it
        # ends up in the page.
        instance = body.get("instance")
        if isinstance(instance, str) and re.fullmatch(r"[a-z][a-z0-9-]{0,30}", instance.strip().lower()):
            result["api_instance"] = instance.strip().lower()
    return result


# Only events relevant to harness engineering are persisted to client.log: tool
# calls (+ their diagnostic), spoken/typed queries, and their outcomes. All UI and
# transport telemetry (focus, visibility, WebRTC/ICE, keepalive, mic, wake-lock,
# audio elements, reconnect, …) is dropped so the log stays harvestable. The Live
# browser path posts only selected lifecycle events, never every transcript delta.
HARNESS_LOG_EVENTS = frozenset({
    # VOICE-AGENT-280: which API instance the following turns reach.
    "text2sql_url_changed",
    "tool_call_start",
    "tool_call_success",
    "tool_call_error",
    "user_transcript",
    # GPT Live milestones are deliberately sparse: enough to correlate transcript
    # grouping, delegated work, failures and costs without one HTTP POST per delta.
    "live_session_started",
    "live_session_closed",
    "live_delegation_created",
    "live_backend_completed",
    "live_backend_failed",
    "live_error",
    "live_text_sent",
    "live_text_error",
    "live_text_start_error",
    "live_voice_start_error",
    "live_microphone_error",
    # VOICE-AGENT-167: a transcript refused before it became a user turn, because it was the
    # transcriber echoing its own bias prompt on silence. Whitelisted deliberately: a guard
    # whose firing is invisible cannot be told apart from a guard that never fires, and this
    # one has to be watched for false positives on real speech.
    "user_transcript_discarded",
    # VOICE-AGENT-192. Where the server VAD placed the start and end of each spoken turn, in
    # milliseconds of the session's input audio, keyed by the same item_id as user_transcript.
    # Without them a transcript missing its first words ("In space" in the 2026-09-24 riddle
    # replay) cannot be told apart from a user who said less: the cut is invisible.
    "speech_started",
    "speech_stopped",
    "assistant_transcript",
    "text_chat_sent",
    "text_chat_success",
    "text_chat_error",
    "text_chat_cancelled",
    "realtime_text_sent",
    "reco_cards_shown",
    # VOICE-AGENT-195. The "Brief me" button: which record was asked about, how the answer was
    # delivered (voice or text, fresh or from the cache), and the failures. Without them a
    # briefing leaves no trace but its assistant_transcript, with nothing to say what asked.
    "brief_requested",
    "brief_success",
    "brief_delivered",
    "brief_error",
    # VOICE-AGENT-197. The deep-dive answer composed server-side: asked, delivered to the model
    # (with the composer's latency as the browser saw it), failed, and fell back to the trimmed
    # payload. deep_answer_success is written by the server and carries the composed text.
    "deep_answer_requested",
    "deep_answer_success",
    "deep_answer_delivered",
    "deep_answer_error",
    "deep_answer_fallback",
    # VOICE-AGENT-216: the episode a series deep answer named, opened on screen or not.
    "deep_answer_episode_shown",
    "deep_answer_episode_skipped",
    # VOICE-AGENT-217: a voice search holding "he" or "his" sent back to the model to be
    # restated with the name, before it reached the stateless API.
    "pronoun_query_returned",
    # VOICE-AGENT-122. An answer that names its own material ("the record", "the data I have
    # here"): source (voice, text-chat, brief, deep_answer) and the terms of meta_talk_terms
    # it matched. The count per session is the measure the ticket asked for.
    "meta_talk_detected",
    # VOICE-AGENT-118. Emitted once per Realtime session with the character that answered:
    # persona slug, its brevity dial, and the Realtime voice. A persona comparison is only
    # interpretable if each recording says which soul and which voice were in play.
    "session_persona",
    # VOICE-AGENT-099. Emitted right after the splash releases the page. It carries
    # handoff="animation" | "timeout" | "skipped" | "error": a "timeout" means the handoff
    # animation hung and the page would have stayed locked (body.launchSplashOpen ->
    # overflow: hidden) before the fix. Filtering this out is what left us unable to tell,
    # from a log alone, whether the splash had completed at all.
    "launch_splash_dismissed",
    # VOICE-AGENT-098. Carries the lanes' measured scroll_width. A showcase lane that is
    # hundreds of thousands of pixels wide is what made iOS drop the first swipes while
    # WebKit tiled the layer, so this is the number that says whether the cap did its job.
    "showcase_rendered",
    # VOICE-AGENT-107 (Option 2): the client-forced verbose re-fetch of the active entity on
    # a background question. Without these in the whitelist a log harvest cannot tell whether
    # Option 2 fired at all (they were dropped, which made -107 look like it never ran).
    "forced_verbose_refetch",
    "forced_verbose_refetch_error",
    # VOICE-AGENT-108: a click on a name_ambiguity candidate resolved the disambiguation; the
    # entry carries the exact "Focus on ..." selection text injected to the model.
    "disambiguation_click_resolved",
    "disambiguation_click_error",
    # VOICE-AGENT-109: data-channel size guard. "truncated" says the verbose payload had to be
    # shrunk to fit the SCTP max-message-size; the two "send_error" entries mean the guard was
    # not enough and the turn fell back to a minimal output. Without these a log harvest cannot
    # tell a healthy verbose turn from one that silently lost its grounding.
    "tool_output_truncated",
    "tool_output_send_error",
    "tool_output_send_fallback_error",
    # VOICE-AGENT-111: the holding line spoken while a slow call runs, and its counterpart
    # when it stayed silent because the model was already speaking. Missing from this list
    # they were dropped at write time, so two recorded sessions showed zero occurrences and
    # the feature looked like it had never run. That is the SAME trap this file already
    # documents for -107 four entries above: an event that is not whitelisted is not absent,
    # it is invisible, and the two cannot be told apart from a log.
    "holding_line",
    "holding_line_skipped",
    # Spoken-card highlight diagnostics. `structured_card_focus_session` (emitted once at
    # session start) says whether the structured-focus mode is active for the session;
    # `structured_card_focus` is emitted each time the model calls focus_result_card. Without
    # these whitelisted a log harvest cannot tell whether the model ever drives the highlight
    # by index (vs the title/year fallback) — the exact blind spot that made the same-title
    # disambiguation highlight impossible to diagnose from a log.
    "structured_card_focus",
    # 2026-12-23: the Settings toggle for card pointing, off by default (each pointer is a paid
    # backend round on GPT Live); without it a log cannot say why a session had no card marks.
    "card_focus_setting",
    # 2026-12-24: the messages the app shows the user (persona offer, later tips). Which one was
    # shown, what was clicked, and how it closed: the only way to tell a useful one from noise.
    "app_message_shown",
    "app_message_action",
    "app_message_closed",
    "tips_setting",
    # A session closed by the app after three minutes without an exchange, to stop its billing.
    "idle_pause",
    "persona_switched",
    # 2026-12-24: the welcome of a first visit, step by step: where newcomers give up.
    "welcome_step",
    "welcome_closed",
    # 2026-12-23: OpenAI refused the GPT Live session for this account (403/404). The only
    # evidence of whether Live is open to every visitor's account.
    "live_session_refused",
    "structured_card_focus_session",
    # VOICE-AGENT-120: the same-title disambiguation highlight is driven client-side on the
    # audio-transcript timeline (no tool call), so this is the only trace that it fired — one
    # entry per candidate card as its discriminator (year/director/known_for) is spoken.
    "disambiguation_highlight",
    # VOICE-AGENT-142: a typed turn whose search failed and was therefore NOT allowed to
    # repaint the screen. Without it in the whitelist, the log shows the failed tool call but
    # not the render decision taken from it, and a screen that "did not follow the
    # conversation" is indistinguishable from a screen that was deliberately left alone.
    "forced_search_render_skipped",
    "detail_render_skipped",  # 2026-11-14, detailCallKeepsSearchOnScreen() in app.js
    # VOICE-AGENT-158: one entry per photo the Look button sends, with its source (camera or
    # library), the size after the client-side resize, the resize and deposit wall clocks, and the
    # image_ref the API gave back — never the bytes. This is the latency the ticket promises to
    # measure, and it is measured nowhere else: the resize happens in the browser, so the server
    # cannot time it. `look_capture_error` is its counterpart for a capture that never became a
    # question (a decode that failed, a refused format, a deposit that did not go through).
    #
    # Whitelisting them is not a detail. `look_toggle` has been emitted by the browser since the
    # first day and was never in this list, so it wrote exactly nothing for months — the same trap
    # this file already documents for -107 and -111 above: an event that is not whitelisted is not
    # absent, it is invisible, and a log cannot tell the two apart.
    "look_capture",
    "look_capture_error",
    # VOICE-AGENT-261: a thumbs up or down on a search result, written by the server's
    # /feedback route (the comment cut to 200 characters), and its failures.
    "result_feedback_sent",
    "result_feedback_error",
    # VOICE-AGENT-180, and this one is a measurement instrument before it is a log. The ticket
    # asks for a verdict that cannot be obtained from a desktop: does opening the system camera
    # survive a live voice session on an iPhone and on an iPad? Every capture now writes the
    # session state before and after it (peer connection, data channel, microphone track), plus
    # what had to be repaired. `actions: []` says the camera cost nothing; `mic_replaced` says the
    # track died and was bought back without a reload; `reconnect` says the session itself went.
    # The first real use on each device answers the question, and the answer belongs in the
    # ticket. `reconnect_deferred` marks a rebuild held back while the camera had the screen,
    # which is the failure the guard exists to prevent (a getUserMedia from a background page
    # cannot succeed and would spend one of five attempts).
    "look_session_guard",
    # The voice picture turn itself: the search this browser ran with the image_ref, its wall
    # clock, the vision verdict (candidate count, dominance, cache hit) and whether the injected
    # turn actually reached the channel. `truncated` and `fits` are the VOICE-AGENT-109 ceiling
    # seen from this path: the structured block is bounded like any other tool output, and an
    # acceptance criterion says it must not be trimmed in practice.
    "look_voice_turn",
    "look_voice_turn_error",
    # The microphone bought back by replaceTrack after a capture (VOICE-AGENT-180). Separate from
    # `look_session_guard` because the swap is worth finding on its own: it is the difference
    # between a session that healed and one the user had to restart by hand.
    "microphone_track_replaced",
    "microphone_track_replace_error",
})


def log_now() -> datetime:
    """Current time in LOG_TIMEZONE (default Europe/Paris), aware, for the client log.

    `isoformat()` then writes the offset of the day (`+02:00` in summer, `+01:00` in winter)
    and `strftime('%Y%m%d')` cuts the daily file at Paris midnight. Falls back to UTC when
    the zone cannot be loaded, like `agent_now()`: a log line must never be lost to a clock.
    """
    try:
        return datetime.now(ZoneInfo(LOG_TIMEZONE_NAME))
    except Exception:
        return datetime.now(timezone.utc)


def write_client_log(event: str, data: dict[str, Any], level: str = "info") -> None:
    """Append one JSONL entry to client.log, same shape as the browser /client-log
    route. Used server-side so the typed /text-chat path also records the
    query_text2sql diagnostic — the browser only logs it on the voice/Realtime path,
    so without this, typed-query failures are invisible to offline log harvests.
    Only harness-relevant events (HARNESS_LOG_EVENTS) are persisted; UI/transport
    telemetry is dropped. Logging must never break a request, hence the broad guard.
    """
    if event not in HARNESS_LOG_EVENTS:
        return
    now = log_now()
    entry = {
        "ts": now.isoformat(),
        "version": APP_VERSION,
        "level": level,
        "event": event,
        "data": data or {},
    }
    try:
        log_path = CLIENT_LOG_DIR / f"client-{now.strftime('%Y%m%d')}.log"
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with log_path.open("a", encoding="utf-8") as log_file:
            log_file.write(json.dumps(entry, ensure_ascii=False) + "\n")
    except Exception:
        pass


@app.post("/client-log")
async def client_log(payload: ClientLogRequest) -> dict[str, bool]:
    write_client_log(payload.event, payload.data or {}, payload.level)
    return {"ok": True}


FEEDBACK_LOG_COMMENT_CHARS = 200


@app.post("/feedback")
async def result_feedback(payload: FeedbackRequest) -> Any:
    """Forward one thumbs up or down on a search result to the API (VOICE-AGENT-261).

    Sent ONCE, never through `_post_text2sql_with_retry()`: a feedback row is a vote, and a
    retry after a 5xx or a read timeout could record it twice (the API may have written the row
    before the error reached us). A failed vote says so to the user, who can click again.

    The API's answer passes through on success (`id_feedback`, `status`, `cache_bypassed`,
    `api_version`). A 4xx keeps its status with the API's detail, so a 422 stays a 422; a 5xx
    (503 when the feedback store is down) or a transport error becomes a clean 502.
    The log line keeps the comment to its first FEEDBACK_LOG_COMMENT_CHARS characters.
    """
    comment = (payload.comment or "").strip()
    request_json = {
        "rating": payload.rating,
        "comment": comment or None,
        "client": "voice-agent",
        "ui_language": normalize_ui_language(payload.ui_language) if payload.ui_language else None,
        "question": payload.question,
        "question_hashed": payload.question_hashed,
        "request_id": payload.request_id,
        "api_version": payload.api_version,
        "sql_query": payload.sql_query,
        "result_entity": payload.result_entity,
    }
    log_data: dict[str, Any] = {
        "rating": payload.rating,
        "question": payload.question[:300],
        "question_hashed": payload.question_hashed,
        "request_id": payload.request_id,
        "api_version": payload.api_version,
        "result_entity": payload.result_entity,
        "ui_language": request_json["ui_language"],
        "comment": comment[:FEEDBACK_LOG_COMMENT_CHARS],
        "comment_length": len(comment),
    }
    timeout = float(os.getenv("TEXT2SQL_FEEDBACK_TIMEOUT_SECONDS", "15"))
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(
                f"{text2sql_base_url()}/feedback", json=request_json, headers=text2sql_headers()
            )
    except httpx.HTTPError as exc:
        write_client_log(
            "result_feedback_error",
            {**log_data, "error": str(exc) or type(exc).__name__},
            "error",
        )
        raise HTTPException(status_code=502, detail="feedback service unreachable") from exc

    try:
        body: Any = response.json()
    except ValueError:
        body = response.text[:500]

    if response.status_code >= 400:
        write_client_log(
            "result_feedback_error",
            {**log_data, "upstream_status": response.status_code},
            "error",
        )
        if 400 <= response.status_code < 500:
            detail = body.get("detail", body) if isinstance(body, dict) else body
            raise HTTPException(status_code=response.status_code, detail=detail)
        raise HTTPException(
            status_code=502,
            detail={"upstream_status": response.status_code, "message": "feedback not recorded"},
        )

    write_client_log(
        "result_feedback_sent",
        {
            **log_data,
            "id_feedback": body.get("id_feedback") if isinstance(body, dict) else None,
            "cache_bypassed": body.get("cache_bypassed") if isinstance(body, dict) else None,
        },
    )
    return body
