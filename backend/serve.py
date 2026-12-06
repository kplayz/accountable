"""Starts the backend against Supabase, serving the built frontend (3.13).

`npm start`, as on Render, listens on all addresses at the port Render gives it in PORT. With
`--live`, as `npm run live` runs it, it listens only on 127.0.0.1:8080 and answers only requests
addressed to this computer (Q7). The addresses live here, so no npm script names 0.0.0.0.
"""

import argparse
import os

import uvicorn
from sqlalchemy.exc import OperationalError

from backend import settings
from backend.main import create_app

LIVE_PORT = 8080  # leaves 8000 free for `npm run dev`


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Run Accountable against Supabase.")
    parser.add_argument(
        "--live", action="store_true", help="run on this computer only, at 127.0.0.1:8080"
    )
    live = parser.parse_args(argv).live
    port = LIVE_PORT if live else render_port()
    setup = settings.supabase(local_only=live)
    try:
        app = create_app(setup)
    except OperationalError:
        # The driver's message can quote parts of DATABASE_URL, so it isn't printed.
        raise SystemExit(
            "Couldn't reach the database in DATABASE_URL. Check the setting, and that the Supabase "
            "project isn't paused: a paused project is restored in Supabase's dashboard."
        ) from None
    uvicorn.run(app, host="127.0.0.1" if live else "0.0.0.0", port=port)


def render_port() -> int:
    """The port Render gives the service. Without one, this isn't Render, and listening on every
    address would let other computers on the network reach the data (Q7)."""
    port = os.environ.get("PORT", "").strip()
    if not port.isdigit():
        raise SystemExit(
            "PORT isn't set, and `npm start` is for Render, which sets it. To run against Supabase "
            "on this computer, use `npm run live`."
        )
    return int(port)


if __name__ == "__main__":
    main()
