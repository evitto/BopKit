# BopKit

Web-based rhythm game engine. Static files, no build step.

Run locally: `python -m http.server`, then open `http://localhost:8000/?game=demo`.
Deploy: repo Settings, Pages, deploy from `main` (root).

A game is a folder in `games/` with `game.json`, a chart, and optional `hooks.js`.
