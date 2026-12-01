"""Production Waitress runner for Windows on-premise gym hosting."""

import os
from waitress import serve
from config.wsgi import application


if __name__ == "__main__":
    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "8000"))
    threads = int(os.getenv("WAITRESS_THREADS", "8"))
    print(f"Serving FitSphere production WSGI on http://{host}:{port} (threads={threads})")
    serve(application, host=host, port=port, threads=threads)
