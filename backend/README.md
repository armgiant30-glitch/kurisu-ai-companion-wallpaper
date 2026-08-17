# Kurisu Wallpaper Bridge

Local bridge used by the Wallpaper Engine frontend.

## Start

Run `start_bridge.ps1`. It prefers `DASHSCOPE_API_KEY` from the Windows user
environment, loads the Kurisu GPT-SoVITS v3 voice, and listens on
`http://127.0.0.1:8765`. If no DashScope key exists, `OPENAI_API_KEY` remains
available as a fallback and uses the local v2rayN proxy at `127.0.0.1:10809`.

The default provider is Qwen. Chat uses `qwen-plus`; speech recognition uses
`qwen3-asr-flash`. Override them with `AI_CHAT_MODEL` and
`AI_TRANSCRIBE_MODEL`.

Replies contain Japanese spoken dialogue and a matching Simplified Chinese
subtitle. Aqua-TTS reads the downloaded trained voice directly from
`voice-model`. The low-latency profile keeps the original 1.0x speaking speed
while reducing the model's generation steps.

Conversation transcripts and a periodically condensed companion profile are
stored locally in `backend/data/companion_memory.db`. Raw microphone recordings
are deleted after transcription. Starting a new conversation preserves this
long-term memory; `/api/memory/clear` is the explicit erase operation.

The companion also keeps a local emotional state. An absence of 3, 7, or 21
days raises the mood from mildly sulky to hurt; sincere comfort lowers it one
level per turn. Emotional dialogue is constrained to avoid guilt, threats,
withheld support, or demands for exclusivity.

Relationship growth follows a slow timeline gated by both elapsed time and
conversation turns: guarded (start), familiar (14 days/20 turns), trusting
(45/80), unaware affection (120/200), aware but tsundere (240/450), and a
stable close bond (365/800). Starting a new conversation does not reset it.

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
