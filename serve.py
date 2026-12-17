#!/usr/bin/env python3
"""Local preview with caching switched off, so a plain reload always shows the latest files.

    python3 serve.py        then open http://localhost:4173
"""
import http.server, sys

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, max-age=0')
        super().end_headers()
    def log_message(self, *a): pass

port = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
http.server.ThreadingHTTPServer(('', port), Handler).serve_forever()
