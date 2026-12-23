"""Offline checks of the provider keys and the model choice per task (2026-12-15).

No network: GET /models and the search are replaced by fakes. Covers the pure helpers of
app/main.py (provider_of, normalize_model_catalogue, filter_catalogue, resolve_task_models,
needed_key_providers, provider_key_headers, parse_task_models, missing_key_detail), then what a
search really sends (model fields and key headers) in the demo and on the owner instance, with
and without a catalogue, and the /tool/models answer Settings is drawn from.

Run with the application's requirements:
    uv run --no-project --with-requirements requirements.txt python -B tools/check-provider-keys.py
"""
from __future__ import annotations

import importlib.util
import os
from pathlib import Path
import sys
from unittest.mock import patch

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[1]
FAILURES: list[str] = []

# Shaped like fastapi-text2sql's GET /models (model_catalogue.catalogue()), names made up.
CATALOGUE_BODY = {
    "tasks": {
        task: {
            "field": field,
            "models": {
                "openai": ["gpt-6-sol", "gpt-6.2-astra"],
                "google": ["gemini-3.8-flash", "gemini-3.5-flash-lite"],
                "anthropic": ["claude-sonnet-5-5", "claude-haiku-5-5"],
            },
            "defaults": {"openai": "gpt-6.2-astra", "google": "gemini-3.5-flash-lite", "anthropic": "claude-haiku-5-5"},
        }
        for task, field in [
            ("entity_extraction", "llm_model_entity_extraction"),
            ("text2sql", "llm_model_text2sql"),
            ("complex", "llm_model_complex"),
            ("result_entity", "llm_model_result_entity"),
            ("vision", "llm_model_vision"),
        ]
    }
    | {
        "embeddings": {
            "field": "embedding_model",
            "models": {"openai": ["text-embedding-3-large"], "google": ["gemini-embedding-2"]},
            "defaults": {"openai": "text-embedding-3-large", "google": "gemini-embedding-2"},
        },
        "unknown_task": {"field": "llm_model_unknown", "models": {"openai": ["gpt-6-sol"]}, "defaults": {}},
    },
    "key_headers": {"openai": "X-OpenAI-Key", "google": "X-Google-Key", "anthropic": "X-Anthropic-Key"},
}
OPENAI_KEY = "sk-" + "o" * 40
GOOGLE_KEY = "AIza" + "g" * 35
ANTHROPIC_KEY = "sk-ant-" + "a" * 40


def check(condition: bool, label: str) -> None:
    print(("ok   " if condition else "FAIL ") + label)
    if not condition:
        FAILURES.append(label)


def load_app():
    spec = importlib.util.spec_from_file_location("provider_keys_checked_app", ROOT / "app/main.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def pure_helpers(va) -> None:
    for name, provider in [
        ("gpt-6-sol", "openai"), ("o3-mini", "openai"), ("o4-mini", "openai"), ("o1", "openai"),
        ("chatgpt-4o-latest", "openai"), ("text-embedding-3-large", "openai"),
        ("gemini-3.8-flash", "google"), ("gemma-4-27b", "google"), ("gemini-embedding-2", "google"),
        ("claude-haiku-5-5", "anthropic"), ("gemma-4", ""), ("mistral-large", ""), ("", ""),
    ]:
        check(va.provider_of(name) == provider, f"provider_of({name!r}) == {provider!r}")

    catalogue = va.normalize_model_catalogue(CATALOGUE_BODY)
    check(catalogue is not None and set(catalogue) == set(va.MODEL_TASKS), "catalogue keeps the six known tasks only")
    check("anthropic" not in catalogue["embeddings"]["models"], "embeddings have no Anthropic group")
    odd = va.normalize_model_catalogue({"tasks": {"text2sql": {
        "field": "llm_model_text2sql",
        "models": {"openai": ["gpt-6-sol", "claude-haiku-5-5", "bad,name"], "google": []},
        "defaults": {"openai": "gpt-9"},
    }}})
    check(odd["text2sql"]["models"] == {"openai": ["gpt-6-sol"]}, "a name outside its provider or of a bad shape is dropped")
    check(odd["text2sql"]["defaults"] == {}, "a default absent from its list is dropped")
    check(va.normalize_model_catalogue({"detail": "Not Found"}) is None, "a body without tasks gives no catalogue")

    priced = va.normalize_model_catalogue({"tasks": {"text2sql": {
        "field": "llm_model_text2sql",
        "models": {"openai": ["gpt-6-sol", "gpt-6-luna"], "google": ["gemini-3.8-flash"]},
        "estimated_usd": {"gpt-6-sol": 0.015, "gpt-6-luna": None, "gemini-3.8-flash": 0.01, "gpt-9": 1, "x": "2"},
    }}})
    check(priced["text2sql"]["costs"] == {"gpt-6-sol": 0.015, "gemini-3.8-flash": 0.01},
          "costs: listed models with a numeric estimate only")
    check(va.filter_catalogue(priced, {"openai"})["text2sql"]["costs"] == {"gpt-6-sol": 0.015},
          "costs: cut to the providers with a key")
    check(catalogue["text2sql"]["costs"] == {}, "costs: empty on an API without estimates")

    only_google = va.filter_catalogue(catalogue, {"google"})
    check(list(only_google["text2sql"]["models"]) == ["google"], "filter keeps only the providers with a key")
    only_anthropic = va.filter_catalogue(catalogue, {"anthropic"})
    check(only_anthropic["embeddings"]["models"] == {}, "embeddings stay empty with only an Anthropic key")

    all_keys = {"openai", "google", "anthropic"}
    resolved = va.resolve_task_models(catalogue, all_keys, {})
    check(resolved["text2sql"]["model"] == "gpt-6.2-astra", "no choice: the OpenAI default first")
    check(resolved["embeddings"]["model"] == "text-embedding-3-large", "no choice: OpenAI embeddings first")
    resolved = va.resolve_task_models(catalogue, {"google", "anthropic"}, {})
    check(resolved["text2sql"]["model"] == "gemini-3.5-flash-lite", "no OpenAI key: the Google default")
    resolved = va.resolve_task_models(catalogue, {"anthropic"}, {})
    check(resolved["text2sql"]["model"] == "claude-haiku-5-5", "only Anthropic: the Anthropic default")
    check(resolved["embeddings"]["model"] == "", "only Anthropic: no embeddings model")
    stored = {"text2sql": "claude-sonnet-5-5", "embeddings": "gemini-embedding-2", "vision": "gpt-9"}
    resolved = va.resolve_task_models(catalogue, all_keys, stored)
    check(resolved["text2sql"]["model"] == "claude-sonnet-5-5" and not resolved["text2sql"]["fallback"], "a possible choice is kept")
    check(resolved["vision"]["model"] == "gpt-6.2-astra" and resolved["vision"]["fallback"], "an unknown name falls back, flagged")
    resolved = va.resolve_task_models(catalogue, {"openai"}, stored)
    check(resolved["text2sql"]["model"] == "gpt-6.2-astra" and resolved["text2sql"]["fallback"],
          "a choice whose key is gone falls back to an available default, flagged")
    check(resolved["embeddings"]["model"] == "text-embedding-3-large", "embeddings fall back to OpenAI")

    resolved = va.resolve_task_models(catalogue, all_keys, {"text2sql": "claude-sonnet-5-5", "vision": "gemini-3.8-flash"})
    check(va.needed_key_providers(resolved, with_image=False) == {"openai", "anthropic"}, "vision's provider left out without a picture")
    check(va.needed_key_providers(resolved, with_image=True) == {"openai", "anthropic", "google"}, "vision's provider in with a picture")
    fields = va.model_request_fields(resolved)
    check(fields.get("llm_model_text2sql") == "claude-sonnet-5-5" and fields.get("embedding_model") == "text-embedding-3-large",
          "explicit names for every task, embeddings included")
    keys = {"openai": OPENAI_KEY, "google": GOOGLE_KEY}
    check(va.provider_key_headers({"openai", "anthropic"}, keys) == {"X-OpenAI-Key": OPENAI_KEY},
          "a header only for a needed provider that has a key")

    cookie = "a=b; t2s_task_model=" + "text2sql%3Agemini-3.8-flash%2Cembeddings%3Agemini-embedding-2%2Cbogus%3Agpt-6-sol%2Cvision%3Abad%20name"
    check(va.parse_task_models(cookie) == {"text2sql": "gemini-3.8-flash", "embeddings": "gemini-embedding-2"},
          "model cookie: known tasks, well-formed names")
    check(va.parse_key_cookie(f"t2sgooglekey=short; t2sgooglekey={GOOGLE_KEY}", "t2sgooglekey") == GOOGLE_KEY,
          "key cookie: the first well-formed value wins")

    detail = va.missing_key_detail(401, {"detail": {"error_code": "provider_key_required", "missing_providers": ["anthropic"],
                                                    "embeddings_need_one_of": ["google", "openai"]}})
    check(detail is not None and detail["missing_providers"] == ["anthropic"]
          and set(detail["key_pages"]) == {"anthropic", "google", "openai"}
          and detail["error"].startswith("Embeddings need an OpenAI or a Google key."),
          "missing key: providers named, key pages linked, embeddings explained")
    check(va.missing_key_detail(401, {"detail": "Invalid API key"}) is None, "another 401 is not a missing key")
    detail = va.missing_key_detail(401, {"detail": {"error_code": "openai_key_expired", "expired_providers": ["openai"]}})
    check(detail and detail["error_code"] == "openai_key_expired" and detail["expired_providers"] == ["openai"]
          and detail["error"] == "Your OpenAI key has expired: replace it." and "openai" in detail["key_pages"],
          "an expired OpenAI key: its own code, sentence and key page")
    detail = va.missing_key_detail(401, {"detail": {"error_code": "provider_key_expired", "expired_providers": ["google"]}})
    check(detail and detail["expired_providers"] == ["google"] and detail["missing_providers"] == [],
          "an expired Google key: named, nothing reported missing")


class FakeResponse:
    status_code = 200
    headers = {"content-type": "application/json"}

    def json(self):
        return {"result": [], "answer": "", "error": ""}


def search_sends(va, *, byok: bool, cookies: str, env: dict, catalogue, image_ref: str | None = None):
    """Run one search through the real middleware and endpoint; return (json, headers) sent."""
    from fastapi.testclient import TestClient

    sent: dict = {}

    async def fake_post(url, request_json, headers, **_):
        sent["json"], sent["headers"] = request_json, headers
        return FakeResponse()

    async def fake_catalogue():
        return catalogue

    clean_env = {k: v for k, v in os.environ.items() if k not in ("OPENAI_API_KEY", "GOOGLE_API_KEY", "ANTHROPIC_API_KEY")}
    with patch.dict(os.environ, {**clean_env, **env}, clear=True), \
            patch.object(va, "BYOK_REQUIRED", byok), \
            patch.object(va, "_post_text2sql_with_retry", fake_post), \
            patch.object(va, "model_catalogue", fake_catalogue):
        client = TestClient(va.app)
        if cookies:
            client.headers["Cookie"] = cookies
        body = {"query": "films by Agnès Varda"}
        if image_ref:
            body["image_ref"] = image_ref
        response = client.post("/tool/text2sql", json=body)
        models = client.get("/tool/models").json()
    return response.status_code, sent.get("json", {}), sent.get("headers", {}), models


def search_paths(va) -> None:
    catalogue = va.normalize_model_catalogue(CATALOGUE_BODY)
    choice = "t2s_task_model=text2sql%3Aclaude-sonnet-5-5%2Cvision%3Agemini-3.8-flash%2Cembeddings%3Agemini-embedding-2"

    status, body, headers, models = search_sends(
        va, byok=True, catalogue=catalogue, env={"GOOGLE_API_KEY": GOOGLE_KEY},
        cookies=f"t2sopenaikey={OPENAI_KEY}; t2santhropickey={ANTHROPIC_KEY}; {choice}")
    check(status == 200, "demo search answered")
    check(body.get("llm_model_text2sql") == "claude-sonnet-5-5", "demo: the Anthropic choice is sent")
    check(body.get("embedding_model") == "text-embedding-3-large",
          "demo: Google embeddings fall back to OpenAI without a Google cookie (env key ignored)")
    check(body.get("llm_model_vision") == "gpt-6.2-astra", "demo: Google vision falls back to OpenAI")
    check(set(headers) >= {"X-OpenAI-Key", "X-Anthropic-Key"} and "X-Google-Key" not in headers,
          "demo: OpenAI and Anthropic headers, no Google header")
    check(models["providers"] == {"openai": True, "google": False, "anthropic": True}, "demo /tool/models: providers from cookies")
    check(models["tasks"]["embeddings"]["fallback"] and models["tasks"]["embeddings"]["stored_provider"] == "google",
          "demo /tool/models: the set-aside Google choice is reported")
    check("google" not in models["tasks"]["text2sql"]["models"], "demo /tool/models: no Google group without a Google key")

    status, body, headers, _ = search_sends(
        va, byok=True, catalogue=catalogue, env={},
        cookies=f"t2sopenaikey={OPENAI_KEY}; t2sgooglekey={GOOGLE_KEY}; {choice}", image_ref="abc.jpg")
    check(body.get("llm_model_vision") == "gemini-3.8-flash" and headers.get("X-Google-Key") == GOOGLE_KEY,
          "demo picture search: Google vision and its header")
    check(body.get("llm_model_text2sql") == "gpt-6.2-astra", "demo: Anthropic choice without its key falls back")
    check("X-Anthropic-Key" not in headers, "demo: no Anthropic header when no model needs it")

    status, body, headers, _ = search_sends(
        va, byok=True, catalogue=catalogue, env={},
        cookies=f"t2sopenaikey={OPENAI_KEY}; t2sgooglekey={GOOGLE_KEY}; {choice}")
    check("X-Google-Key" in headers, "demo text search: Google header for the Google embeddings")

    status, body, headers, models = search_sends(
        va, byok=True, catalogue=None, env={}, cookies=f"t2sopenaikey={OPENAI_KEY}; t2sgooglekey={GOOGLE_KEY}; {choice}")
    check(not any(k.startswith("llm_model_") for k in body) and "embedding_model" not in body,
          "no catalogue: no model field at all")
    check(headers.get("X-OpenAI-Key") == OPENAI_KEY and "X-Google-Key" not in headers, "no catalogue: the OpenAI key alone")
    check(models["available"] is False and models["tasks"] == {}, "no catalogue: /tool/models says unavailable")

    status, body, headers, models = search_sends(
        va, byok=False, catalogue=catalogue,
        env={"OPENAI_API_KEY": OPENAI_KEY, "ANTHROPIC_API_KEY": ANTHROPIC_KEY},
        cookies=f"t2sgooglekey={GOOGLE_KEY}; {choice}")
    check(body.get("llm_model_text2sql") == "claude-sonnet-5-5" and headers.get("X-Anthropic-Key") == ANTHROPIC_KEY,
          "owner: the Anthropic key comes from the environment")
    check("X-Google-Key" not in headers and models["providers"]["google"] is False,
          "owner: a Google cookie is never read")

    status, body, headers, models = search_sends(
        va, byok=False, catalogue=catalogue, env={"ANTHROPIC_API_KEY": ANTHROPIC_KEY}, cookies="")
    check(models["tasks"]["embeddings"]["models"] == {} and models["tasks"]["embeddings"]["choice"] == "",
          "Anthropic only: Settings gets an empty embeddings entry (blocked)")
    check("embedding_model" not in body, "Anthropic only: no embedding_model sent, the API explains")


def key_endpoints(va) -> None:
    """POST /google-key and /anthropic-key: shape check, provider check, cookie flags, forget."""
    from fastapi.testclient import TestClient

    checked: list[str] = []

    async def fake_check(provider, strkey):
        checked.append(provider)

    with patch.object(va, "BYOK_REQUIRED", True), patch.object(va, "_check_provider_key", fake_check):
        client = TestClient(va.app)
        bad = client.post("/google-key", json={"key": "short"})
        check(bad.status_code == 400 and bad.json()["detail"]["error_code"] == "provider_key_malformed",
              "a key of the wrong shape is refused before any provider call")
        cross = client.post("/anthropic-key", json={"key": ANTHROPIC_KEY}, headers={"Sec-Fetch-Site": "cross-site"})
        check(cross.status_code == 403, "a key set from another site is refused")
        good = client.post("/anthropic-key", json={"key": ANTHROPIC_KEY, "remember": True})
        cookie = good.headers.get("set-cookie", "")
        check(good.status_code == 200 and checked == ["anthropic"], "a well-formed key is checked with its provider")
        check(cookie.startswith("t2santhropickey=") and "HttpOnly" in cookie and "SameSite=lax" in cookie
              and "Max-Age=2592000" in cookie and "Secure" in cookie,
              "cookie t2santhropickey: HttpOnly, Lax, 30 days, Secure off localhost")
        check(ANTHROPIC_KEY not in good.text, "the key is never echoed in the body")
        page = client.get("/", headers={"Cookie": f"t2sgooglekey={GOOGLE_KEY}"}).text
        check('name="google-key-present" content="1"' in page and 'name="anthropic-key-present" content="0"' in page,
              "the page says which extra keys are present, never the keys")
        forget = client.post("/google-key/forget")
        check(forget.status_code == 200 and 't2sgooglekey=""' in forget.headers.get("set-cookie", ""), "forget deletes the cookie")
    with patch.object(va, "BYOK_REQUIRED", False):
        check(TestClient(va.app).post("/google-key", json={"key": GOOGLE_KEY}).status_code == 404,
              "owner instance: no key endpoint")


def main() -> int:
    va = load_app()
    pure_helpers(va)
    search_paths(va)
    key_endpoints(va)
    print(f"\n{len(FAILURES)} failure(s)")
    return 1 if FAILURES else 0


if __name__ == "__main__":
    sys.exit(main())
