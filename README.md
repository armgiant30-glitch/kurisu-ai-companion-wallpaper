# KURISU AI Companion Wallpaper

A Wallpaper Engine web wallpaper with a local AI companion: hold to talk, and she
answers with Japanese speech plus matching Simplified Chinese subtitles. It includes
time-of-day scenes, a live computer clock, a local emotion/relationship model,
long-term memory, and an animation runtime, all driven by a local Python bridge.

> Fan work based on Kurisu Makise from *Steins;Gate*.

## Features

- Push-to-talk voice conversation (main button or `Space`)
- Japanese spoken dialogue with Simplified Chinese subtitles
- Live computer clock and scene switching (startup → morning/evening)
- Local emotional state and a slow relationship timeline
- Long-term memory stored locally in SQLite, with an explicit erase control
- Animation runtime: breathing, blinking, attention rings, pacing, and
  audio-reactive motion (procedural fallback until expression clips are generated)
- Default AI provider: Qwen (DashScope), with an optional OpenAI fallback
- Speech synthesis via GPT-SoVITS (weights not included)

## Architecture

```text
index.html / script.js / styles.css   Wallpaper Engine web frontend
animation.js / animation.css          procedural + clip-based animation runtime
backend/app.py                        FastAPI bridge on http://127.0.0.1:8765
project.json                          Wallpaper Engine project manifest
assets/                               production character images + expression spec
```

The frontend talks to `http://127.0.0.1:8765/api`. The backend handles speech
recognition, chat, subtitle generation, and voice synthesis, and stores transcripts
plus a condensed companion profile in `backend/data/companion_memory.db`.

## Requirements

- Windows for the included PowerShell scripts (the web frontend itself runs in any
  modern browser)
- Wallpaper Engine (optional, for the actual wallpaper; import `project.json`)
- Python 3.x with the packages in `backend/requirements.txt`
- GPT-SoVITS plus the trained Kurisu voice weights (see Voice model below)
- A DashScope API key (default) or an OpenAI API key (fallback)

## Setup

### 1. Frontend preview

Start the backend first, then open `index.html` in a browser. For Wallpaper Engine,
import `project.json`.

### 2. Backend bridge

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
backend\start_bridge.ps1
```

The included `start_bridge.ps1` expects the repository's parent directory to contain
`.venv-aqua\Scripts\python.exe` and `GPT-SoVITS\`. Adjust `$Python` inside the script
to match your virtual environment, or set `GPT_SOVITS_HOME` to your GPT-SoVITS folder.

### 3. API key

```powershell
backend\set_dashscope_key.ps1   # default (Qwen)
backend\set_openai_key.ps1      # fallback (OpenAI)
```

Keys are stored in your Windows user environment and are never written into the
project files.

### 4. Voice model

The trained GPT-SoVITS weights and reference audio are not included in this
repository. Place them under `voice-model/` using the layout in `MANIFEST.md`, or set
`VOICE_MODEL_DIR` to their location.

## Controls

| Input | Action |
| --- | --- |
| Main button / `Space` | hold to talk, release to send |
| Main button while speaking | stop her |
| `H` | show/hide clock and dialogue UI |
| ↻ | start a new session (keeps long-term memory) |
| ♪ / ♫ | request a short song / follow-singing |
| ⌫ | erase local conversation memory |

## Preview overrides

Append `?skipStartup=1&period=morning` or `?skipStartup=1&period=evening` to the
preview URL.

## API

- `GET /api/health`
- `POST /api/listen`
- `POST /api/stop`
- `POST /api/sing-along`
- `POST /api/respond`
- `GET /api/audio/{turn_id}.wav`
- `POST /api/reset`
- `GET /api/memory`
- `POST /api/memory/clear`

## What is intentionally not included

Generated audio, raw microphone recordings, logs, Python caches, source-image
candidates, the GPT-SoVITS environment, the 2.85 GiB voice-model directory, and the
runtime memory database are excluded. See `MANIFEST.md` for the full snapshot
inventory.

## License

No license is included yet. Add one before redistributing this code.
