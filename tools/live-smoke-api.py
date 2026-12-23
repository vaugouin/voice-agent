"""Local text2SQL fixture server for a GPT Live browser smoke test.

Run on port 8000, then launch voice-agent with TEXT2SQL_BASE_URL=http://127.0.0.1:8000.
Only the fixture question is served. No database or provider call is made here.
"""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path


FIXTURE = Path(__file__).parent / "fixtures" / "result-representations" / "2610-en-table-trend.json"
BODY = FIXTURE.read_bytes()
QUESTION = json.loads(BODY)["question"]


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_error(404)

    def do_POST(self):
        if self.path != "/search/text2sql":
            self.send_error(404)
            return
        try:
            length = min(int(self.headers.get("Content-Length", "0")), 100_000)
            question = json.loads(self.rfile.read(length)).get("question")
        except (ValueError, KeyError):
            self.send_error(400)
            return
        if question != QUESTION:
            self.send_error(400, "Fixture question only")
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(BODY)))
        self.end_headers()
        self.wfile.write(BODY)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8000), Handler).serve_forever()
