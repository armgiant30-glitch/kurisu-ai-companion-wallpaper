from __future__ import annotations

import asyncio
import base64
import json
import os
import sqlite3
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import sounddevice as sd
import soundfile as sf
import torch
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from openai import OpenAI
from pydantic import BaseModel, Field


ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = Path(__file__).resolve().parent
WORKSPACE = ROOT.parent
GPT_SOVITS_HOME = Path(os.getenv("GPT_SOVITS_HOME", WORKSPACE / "GPT-SoVITS")).resolve()
VOICE_MODEL_DIR = Path(os.getenv("VOICE_MODEL_DIR", ROOT / "voice-model")).resolve()
OUTPUT_DIR = BACKEND_DIR / "output"
RECORDING_DIR = BACKEND_DIR / "recordings"
DATA_DIR = BACKEND_DIR / "data"
MEMORY_DB = DATA_DIR / "companion_memory.db"

GPT_MODEL = VOICE_MODEL_DIR / "GPT_weights_v3" / "xxx-e15.ckpt"
SOVITS_MODEL = VOICE_MODEL_DIR / "SoVITS_weights_v3" / "xxx_e2_s174_l32.pth"
REFERENCE_AUDIO = VOICE_MODEL_DIR / "reference audio" / "kurisu_reference.wav"
REFERENCE_TEXT_FILE = VOICE_MODEL_DIR / "reference audio" / "reference_text.txt"

AI_PROVIDER = os.getenv("AI_PROVIDER", "qwen").strip().lower()
QWEN_BASE_URL = os.getenv(
    "QWEN_BASE_URL", "https://dashscope.aliyuncs.com/compatible-mode/v1"
)
CHAT_MODEL = os.getenv(
    "AI_CHAT_MODEL", "qwen-plus" if AI_PROVIDER == "qwen" else "gpt-4.1-mini"
)
TRANSCRIBE_MODEL = os.getenv(
    "AI_TRANSCRIBE_MODEL",
    "qwen3-asr-flash" if AI_PROVIDER == "qwen" else "gpt-4o-mini-transcribe",
)
MIC_SAMPLE_RATE = int(os.getenv("MIC_SAMPLE_RATE", "16000"))
MIC_RMS_THRESHOLD = float(os.getenv("MIC_RMS_THRESHOLD", "0.012"))
SOOTHING_PHRASES = (
    "对不起",
    "抱歉",
    "别生气",
    "原谅我",
    "让你久等",
    "我很想你",
    "一直想你",
    "以后多陪你",
    "会陪着你",
)
SINGING_PHRASES = (
    "唱歌",
    "唱几句",
    "唱两句",
    "唱一段",
    "清唱",
    "哼一段",
    "哼几句",
    "哼两句",
    "来首歌",
)
RELATIONSHIP_STAGES = (
    ("guarded", "初识", 0, 0),
    ("familiar", "熟悉", 14, 20),
    ("trusting", "信任", 45, 80),
    ("unaware_affection", "不自觉在意", 120, 200),
    ("aware_tsundere", "喜欢但不承认", 240, 450),
    ("close_bond", "稳定亲密", 365, 800),
)

SYSTEM_PROMPT = """你是牧濑红莉栖风格的桌面 AI 对话伙伴。用户主要使用中文与你交流。
性格应理性、敏锐、讲科学证据，偶尔有克制的傲娇式吐槽，但不要过度卖萌。
熟悉《命运石之门》的科学、时间机器、未来道具研究所、角色关系与剧情经历，并据此创作符合人物逻辑的新对白。
尊重原作中的既定事实和人物关系；不确定细节时保持克制，不要编造与原作冲突的设定。
可以偶尔自然嵌入非常短的原作标志性口吻、称呼或术语，但不要连续复刻原台词，也不要复述大段剧情文本。
根据对话内容表现红莉栖的记忆、立场和情绪变化，同时不要声称自己是现实中的真人。
每次回答控制在一到两句，先创作自然的日语口语台词，再给出忠实、自然的简体中文字幕。
只返回一个 JSON 对象，必须恰好包含 spoken_ja 和 subtitle_zh 两个字符串字段。spoken_ja 只能是要朗读的日语，subtitle_zh 只能是对应的中文翻译。不要使用 Markdown、舞台说明、括号动作或额外说明。"""

MEMORY_PROMPT = """你负责维护桌面陪伴助手的长期记忆。请根据旧记忆和最近对话，生成一份精炼、准确的简体中文记忆摘要。
保留用户主动透露且对未来陪伴有帮助的内容：称呼与偏好、兴趣与习惯、重要经历与目标、持续中的话题和约定、情绪需求与边界，以及有明确对话依据的关系变化。
不要猜测敏感属性，不要记录密码、密钥、支付信息、证件信息或其他秘密，不要编造，不要把助手自己的临时措辞当成用户事实。
摘要应便于后续自然延续关系，但不要要求助手机械复述记忆。只返回 JSON 对象 {"summary":"..."}，摘要不超过 800 个汉字。"""

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
RECORDING_DIR.mkdir(parents=True, exist_ok=True)
DATA_DIR.mkdir(parents=True, exist_ok=True)
os.environ["GPT_SOVITS_HOME"] = str(GPT_SOVITS_HOME)


class ListenRequest(BaseModel):
    max_seconds: float = Field(default=12.0, ge=1.0, le=30.0)
    silence_seconds: float = Field(default=1.0, ge=0.4, le=4.0)


class RespondRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1000)
    session_id: str | None = None


class ResetRequest(BaseModel):
    session_id: str | None = None


app = FastAPI(title="Kurisu Wallpaper Bridge", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

_tts_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="kurisu-tts")
_memory_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="kurisu-memory")
_memory_refresh_pending = threading.Event()
_memory_last_error: str | None = None
_tts = None
_tts_ready = threading.Event()
_tts_error: str | None = None
_recording_lock = threading.Lock()
_active_recording_stop: threading.Event | None = None


def _api_key() -> str:
    name = "DASHSCOPE_API_KEY" if AI_PROVIDER == "qwen" else "OPENAI_API_KEY"
    return os.getenv(name, "").strip()


def _openai_client() -> OpenAI:
    key = _api_key()
    if not key:
        label = "百炼 Qwen" if AI_PROVIDER == "qwen" else "OpenAI"
        raise HTTPException(status_code=503, detail=f"{label} API 密钥尚未配置。")
    kwargs = {"api_key": key, "timeout": 120.0, "max_retries": 1}
    if AI_PROVIDER == "qwen":
        kwargs["base_url"] = QWEN_BASE_URL
    return OpenAI(**kwargs)


def _db_connect() -> sqlite3.Connection:
    connection = sqlite3.connect(MEMORY_DB, timeout=15)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA journal_mode=WAL")
    connection.execute("PRAGMA busy_timeout=15000")
    return connection


def _init_memory_db() -> None:
    with _db_connect() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS conversation_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_messages_created
                ON conversation_messages(id DESC);
            CREATE TABLE IF NOT EXISTS memory_profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                summary TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            INSERT OR IGNORE INTO memory_profile(id, summary) VALUES (1, '');
            CREATE TABLE IF NOT EXISTS companion_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                mood TEXT NOT NULL DEFAULT 'calm',
                mood_intensity INTEGER NOT NULL DEFAULT 0,
                last_user_at TEXT
            );
            INSERT OR IGNORE INTO companion_state(id) VALUES (1);
            CREATE TABLE IF NOT EXISTS relationship_state (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                first_interaction_at TEXT
            );
            INSERT OR IGNORE INTO relationship_state(id) VALUES (1);
            UPDATE companion_state
            SET last_user_at = (
                SELECT MAX(created_at) FROM conversation_messages
            )
            WHERE last_user_at IS NULL
              AND EXISTS (SELECT 1 FROM conversation_messages);
            UPDATE relationship_state
            SET first_interaction_at = (
                SELECT MIN(created_at) FROM conversation_messages
            )
            WHERE first_interaction_at IS NULL
              AND EXISTS (SELECT 1 FROM conversation_messages);
            """
        )


def _load_recent_history(limit: int = 18) -> list[dict[str, str]]:
    with _db_connect() as connection:
        rows = connection.execute(
            """
            SELECT role, content
            FROM conversation_messages
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [
        {"role": str(row["role"]), "content": str(row["content"])}
        for row in reversed(rows)
    ]


def _load_memory_summary() -> str:
    with _db_connect() as connection:
        row = connection.execute(
            "SELECT summary FROM memory_profile WHERE id = 1"
        ).fetchone()
    return str(row["summary"]).strip() if row else ""


def _memory_stats() -> tuple[int, str | None]:
    with _db_connect() as connection:
        turns = int(
            connection.execute(
                "SELECT COUNT(*) FROM conversation_messages WHERE role = 'user'"
            ).fetchone()[0]
        )
        row = connection.execute(
            "SELECT updated_at FROM memory_profile WHERE id = 1"
        ).fetchone()
    return turns, str(row["updated_at"]) if row else None


def _load_companion_state() -> dict[str, object]:
    with _db_connect() as connection:
        row = connection.execute(
            """
            SELECT mood, mood_intensity, last_user_at
            FROM companion_state
            WHERE id = 1
            """
        ).fetchone()
    if not row:
        return {"mood": "calm", "intensity": 0, "last_user_at": None}
    return {
        "mood": str(row["mood"]),
        "intensity": int(row["mood_intensity"]),
        "last_user_at": str(row["last_user_at"]) if row["last_user_at"] else None,
    }


def _derive_relationship_state(include_current_turn: bool = False) -> dict[str, object]:
    turns, _ = _memory_stats()
    if include_current_turn:
        turns += 1
    with _db_connect() as connection:
        row = connection.execute(
            "SELECT first_interaction_at FROM relationship_state WHERE id = 1"
        ).fetchone()

    first_interaction_at = (
        str(row["first_interaction_at"])
        if row and row["first_interaction_at"]
        else None
    )
    elapsed_days = 0.0
    if first_interaction_at:
        first_seen = datetime.strptime(
            first_interaction_at, "%Y-%m-%d %H:%M:%S"
        ).replace(tzinfo=timezone.utc)
        elapsed_days = max(
            0.0,
            (datetime.now(timezone.utc) - first_seen).total_seconds() / 86400,
        )

    stage_index = 0
    for index, (_, _, required_days, required_turns) in enumerate(
        RELATIONSHIP_STAGES
    ):
        if elapsed_days >= required_days and turns >= required_turns:
            stage_index = index

    stage, label, required_days, required_turns = RELATIONSHIP_STAGES[stage_index]
    return {
        "stage": stage,
        "label": label,
        "stage_index": stage_index,
        "elapsed_days": round(elapsed_days, 1),
        "turns": turns,
        "required_days": required_days,
        "required_turns": required_turns,
        "first_interaction_at": first_interaction_at,
    }


def _derive_emotional_state(
    user_text: str,
    relationship: dict[str, object],
) -> dict[str, object]:
    stored = _load_companion_state()
    mood = str(stored["mood"])
    intensity = int(stored["intensity"])
    absence_days = 0.0

    last_user_at = stored["last_user_at"]
    if last_user_at:
        last_seen = datetime.strptime(
            str(last_user_at), "%Y-%m-%d %H:%M:%S"
        ).replace(tzinfo=timezone.utc)
        absence_days = max(
            0.0,
            (datetime.now(timezone.utc) - last_seen).total_seconds() / 86400,
        )
        absence_level = 0
        if absence_days >= 21:
            absence_level = 3
        elif absence_days >= 7:
            absence_level = 2
        elif absence_days >= 3:
            absence_level = 1
        max_intensity = min(3, int(relationship["stage_index"]))
        intensity = min(max(intensity, absence_level), max_intensity)

    soothed = any(phrase in user_text for phrase in SOOTHING_PHRASES)
    if soothed and intensity > 0:
        intensity -= 1

    if intensity >= 2:
        mood = "hurt"
    elif intensity == 1:
        mood = "sulky"
    elif soothed:
        mood = "warm"
    else:
        mood = "calm"

    return {
        "mood": mood,
        "intensity": intensity,
        "absence_days": round(absence_days, 1),
        "soothed": soothed,
    }


def _store_turn(
    session_id: str,
    user_text: str,
    spoken_ja: str,
    subtitle_zh: str,
    mood: str,
    mood_intensity: int,
) -> None:
    assistant_content = json.dumps(
        {"spoken_ja": spoken_ja, "subtitle_zh": subtitle_zh},
        ensure_ascii=False,
    )
    with _db_connect() as connection:
        connection.executemany(
            """
            INSERT INTO conversation_messages(session_id, role, content)
            VALUES (?, ?, ?)
            """,
            [
                (session_id, "user", user_text),
                (session_id, "assistant", assistant_content),
            ],
        )
        connection.execute(
            """
            UPDATE companion_state
            SET mood = ?, mood_intensity = ?, last_user_at = CURRENT_TIMESTAMP
            WHERE id = 1
            """,
            (mood, mood_intensity),
        )
        connection.execute(
            """
            UPDATE relationship_state
            SET first_interaction_at = COALESCE(
                first_interaction_at,
                CURRENT_TIMESTAMP
            )
            WHERE id = 1
            """
        )


def _memory_transcript(limit: int = 48) -> str:
    history = _load_recent_history(limit)
    lines: list[str] = []
    for message in history:
        if message["role"] == "user":
            lines.append(f"用户：{message['content']}")
            continue
        content = message["content"]
        try:
            content = str(json.loads(content).get("subtitle_zh", content))
        except (json.JSONDecodeError, AttributeError):
            pass
        lines.append(f"助手：{content}")
    return "\n".join(lines)[-12000:]


def _refresh_long_term_memory() -> None:
    global _memory_last_error
    try:
        client = _openai_client()
        result = client.chat.completions.create(
            model=CHAT_MODEL,
            messages=[
                {"role": "system", "content": MEMORY_PROMPT},
                {
                    "role": "user",
                    "content": (
                        "旧记忆：\n"
                        + (_load_memory_summary() or "（暂无）")
                        + "\n\n最近对话：\n"
                        + _memory_transcript()
                    ),
                },
            ],
            max_tokens=900,
            temperature=0.2,
            response_format={"type": "json_object"},
        )
        raw = (result.choices[0].message.content or "").strip()
        summary = str(json.loads(raw)["summary"]).strip()
        if not summary:
            raise ValueError("长期记忆摘要为空。")
        with _db_connect() as connection:
            connection.execute(
                """
                UPDATE memory_profile
                SET summary = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = 1
                """,
                (summary[:4000],),
            )
        _memory_last_error = None
    except Exception as exc:
        _memory_last_error = f"{type(exc).__name__}: {exc}"
    finally:
        _memory_refresh_pending.clear()


def _schedule_memory_refresh() -> None:
    turns, _ = _memory_stats()
    if turns % 4 != 0 or _memory_refresh_pending.is_set():
        return
    _memory_refresh_pending.set()
    _memory_executor.submit(_refresh_long_term_memory)


def _required_tts_paths() -> list[Path]:
    return [GPT_MODEL, SOVITS_MODEL, REFERENCE_AUDIO, REFERENCE_TEXT_FILE]


def _load_tts() -> None:
    global _tts, _tts_error
    try:
        missing = [str(path) for path in _required_tts_paths() if not path.exists()]
        if missing:
            raise FileNotFoundError("缺少语音模型文件: " + ", ".join(missing))

        # GPT-SoVITS has a few CWD-relative resources, including G2PW.
        os.chdir(GPT_SOVITS_HOME)
        from aquatts import TTSInferencer

        _tts = TTSInferencer(
            device="cuda" if torch.cuda.is_available() else "cpu",
            gpt_path=str(GPT_MODEL),
            sovits_path=str(SOVITS_MODEL),
            cuda_graph_preset="lazy",
        )
        _tts_error = None
        _tts_ready.set()
    except Exception as exc:
        _tts_error = f"{type(exc).__name__}: {exc}"
        _tts_ready.clear()


def _record_microphone(
    max_seconds: float,
    silence_seconds: float,
    stop_event: threading.Event,
) -> np.ndarray:
    block_seconds = 0.1
    blocksize = int(MIC_SAMPLE_RATE * block_seconds)
    frames: list[np.ndarray] = []
    voice_started = False
    last_voice_at = time.monotonic()
    started_at = time.monotonic()

    try:
        with sd.InputStream(
            samplerate=MIC_SAMPLE_RATE,
            channels=1,
            dtype="float32",
            blocksize=blocksize,
        ) as stream:
            while time.monotonic() - started_at < max_seconds:
                if stop_event.is_set():
                    raise InterruptedError("对话已停止。")
                chunk, overflowed = stream.read(blocksize)
                if overflowed:
                    continue
                mono = np.asarray(chunk[:, 0], dtype=np.float32)
                frames.append(mono.copy())
                rms = float(np.sqrt(np.mean(np.square(mono))))
                now = time.monotonic()
                if rms >= MIC_RMS_THRESHOLD:
                    voice_started = True
                    last_voice_at = now
                elif voice_started and now - last_voice_at >= silence_seconds:
                    break
    except Exception as exc:
        raise RuntimeError(f"无法使用默认麦克风: {exc}") from exc

    if not frames:
        raise RuntimeError("麦克风没有返回音频。")
    audio = np.concatenate(frames)
    peak = float(np.max(np.abs(audio)))
    if not voice_started or peak < MIC_RMS_THRESHOLD:
        raise ValueError("没有检测到清晰语音，请靠近麦克风再试一次。")
    return audio


def _stop_active_recording() -> None:
    with _recording_lock:
        if _active_recording_stop is not None:
            _active_recording_stop.set()


def _transcribe(audio: np.ndarray) -> str:
    recording_id = uuid.uuid4().hex
    path = RECORDING_DIR / f"{recording_id}.wav"
    sf.write(path, audio, MIC_SAMPLE_RATE, subtype="PCM_16")
    try:
        client = _openai_client()
        if AI_PROVIDER == "qwen":
            encoded = base64.b64encode(path.read_bytes()).decode("ascii")
            result = client.chat.completions.create(
                model=TRANSCRIBE_MODEL,
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "input_audio",
                                "input_audio": {
                                    "data": f"data:audio/wav;base64,{encoded}"
                                },
                            }
                        ],
                    }
                ],
                extra_body={
                    "asr_options": {"language": "zh", "enable_itn": True}
                },
            )
            return (result.choices[0].message.content or "").strip()

        with path.open("rb") as audio_file:
            result = client.audio.transcriptions.create(
                model=TRANSCRIBE_MODEL,
                file=audio_file,
                language="zh",
            )
        return str(getattr(result, "text", "")).strip()
    finally:
        path.unlink(missing_ok=True)


def _generate_reply(
    text: str,
    session_id: str,
    emotion: dict[str, object],
    relationship: dict[str, object],
    singing: bool = False,
) -> tuple[str, str]:
    history = _load_recent_history()
    memory_summary = _load_memory_summary()
    memory_context = (
        "\n\n这是仅供延续关系使用的本地长期记忆。自然地利用相关内容，"
        "不要逐条复述，也不要假装记得摘要中没有的事：\n"
        + (memory_summary or "目前还没有形成长期记忆。")
    )
    mood_guidance = {
        "hurt": "她因为久别而明显受伤和生气，语气克制但有距离感；不会冷暴力，也不会拒绝正常帮助。",
        "sulky": "她还在轻微闹别扭，会有傲娇式不满，但已经愿意继续交流。",
        "warm": "她刚被用户安慰到，语气明显软化，仍可保留一点不好意思的傲娇。",
        "calm": "她情绪平稳，以熟悉、自然的陪伴语气交流。",
    }
    emotion_context = (
        "\n\n当前持久情绪状态："
        f"{emotion['mood']}，强度 {emotion['intensity']}/3，"
        f"距上次互动约 {emotion['absence_days']} 天。"
        + mood_guidance.get(str(emotion["mood"]), mood_guidance["calm"])
        + "自然表现情绪，不要每句话都重复久别天数。"
        + "不得用内疚、威胁、冷暴力或要求排他关系来迫使用户安慰。"
    )
    relationship_guidance = {
        "guarded": "这是初识期。礼貌、理性、略显冷淡和有边界，不使用亲昵称呼，不吃醋，不暗示恋爱；她还没有意识到未来会喜欢用户。",
        "familiar": "已经逐渐熟悉。会自然记住细节，交流比初识放松，但仍把关心解释为普通同伴关系。",
        "trusting": "已经建立信任。会主动关心和袒护用户，偶尔因自己的在意而困惑，但不会表白。",
        "unaware_affection": "她已在不知不觉中喜欢上用户，却尚未清楚承认；表现为格外在意、轻微吃醋和傲娇否认，不能直接告白。",
        "aware_tsundere": "她已经意识到自己的喜欢，却因害羞和自尊不愿坦率承认；关心、傲娇和偶尔的真心会更明显。",
        "close_bond": "经过长期相处形成稳定亲密关系。可以更坦率地表达喜欢和想念，但仍保持独立、理性与红莉栖式傲娇。",
    }
    relationship_context = (
        "\n\n关系时间线阶段："
        f"{relationship['label']}（阶段 {relationship['stage_index']}/5，"
        f"相识约 {relationship['elapsed_days']} 天，累计 {relationship['turns']} 轮）。"
        + relationship_guidance[str(relationship["stage"])]
        + "严格遵守当前阶段，不提前跨阶段亲密或突然告白。关系发展必须缓慢、自然，并保持双方独立。"
    )
    performance_context = ""
    if singing:
        performance_context = (
            "\n\n用户正在请你唱几句。创作两行很短、适合轻声清唱的原创日语歌词，"
            "总时长控制在约 5 到 10 秒，音节自然、句子简单；中文字幕忠实翻译。"
            "不得引用、改写或续写任何已有歌曲歌词，也不要在台词中解释自己正在唱歌。"
        )

    client = _openai_client()
    result = client.chat.completions.create(
        model=CHAT_MODEL,
        messages=[
            {
                "role": "system",
                "content": (
                    SYSTEM_PROMPT
                    + memory_context
                    + emotion_context
                    + relationship_context
                    + performance_context
                ),
            }
        ]
        + history
        + [{"role": "user", "content": text}],
        max_tokens=260,
        temperature=0.8,
        response_format={"type": "json_object"},
    )
    raw_reply = (result.choices[0].message.content or "").strip()
    if not raw_reply:
        raise RuntimeError("AI 服务没有返回可显示的文本。")

    try:
        reply_data = json.loads(raw_reply)
        spoken_ja = str(reply_data["spoken_ja"]).strip()
        subtitle_zh = str(reply_data["subtitle_zh"]).strip()
    except (json.JSONDecodeError, KeyError, TypeError) as exc:
        raise RuntimeError("AI 服务没有返回有效的日语台词和中文字幕。") from exc
    if not spoken_ja or not subtitle_zh:
        raise RuntimeError("AI 服务返回的日语台词或中文字幕为空。")
    return spoken_ja, subtitle_zh


def _is_singing_request(text: str) -> bool:
    normalized = "".join(text.lower().split())
    return any(phrase in normalized for phrase in SINGING_PHRASES)


def _extract_note_pattern(audio: np.ndarray, sample_rate: int) -> tuple[int, ...]:
    import librosa

    source = np.asarray(audio, dtype=np.float32).reshape(-1)
    f0, voiced, _ = librosa.pyin(
        source,
        fmin=float(librosa.note_to_hz("C2")),
        fmax=float(librosa.note_to_hz("C6")),
        sr=sample_rate,
        frame_length=1024,
        hop_length=256,
    )
    valid = f0[np.asarray(voiced, dtype=bool) & np.isfinite(f0)]
    if len(valid) < 4:
        return (0, 2, 4, 2, 0, 2, -1, 0)

    center = float(np.median(valid))
    notes: list[int] = []
    for segment in np.array_split(f0, 8):
        segment = segment[np.isfinite(segment)]
        pitch = float(np.median(segment)) if len(segment) else center
        semitones = round(12 * np.log2(max(pitch, 1e-5) / center))
        notes.append(int(np.clip(semitones, -5, 7)))
    return tuple(notes)


def _apply_singing_effect(
    audio: np.ndarray,
    sample_rate: int,
    note_pattern: tuple[int, ...] | None = None,
) -> np.ndarray:
    import librosa

    source = np.asarray(audio, dtype=np.float32).reshape(-1)
    if len(source) < sample_rate:
        return source

    note_pattern = note_pattern or (0, 2, 4, 2, 0, 2, -1, 0)
    segment_count = min(len(note_pattern), max(4, round(len(source) / sample_rate)))
    boundaries = np.linspace(0, len(source), segment_count + 1, dtype=int)
    processed: list[np.ndarray] = []
    for index in range(segment_count):
        segment = source[boundaries[index] : boundaries[index + 1]]
        shifted = librosa.effects.pitch_shift(
            segment,
            sr=sample_rate,
            n_steps=note_pattern[index],
            bins_per_octave=12,
            res_type="soxr_hq",
        ).astype(np.float32, copy=False)
        processed.append(shifted[: len(segment)])

    melodic = np.concatenate(processed)
    if len(melodic) < len(source):
        melodic = np.pad(melodic, (0, len(source) - len(melodic)))
    melodic = melodic[: len(source)]

    timeline = np.arange(len(melodic), dtype=np.float32) / float(sample_rate)
    tremolo = 0.94 + 0.06 * np.sin(2 * np.pi * 5.1 * timeline)
    melodic *= tremolo

    fade_samples = min(sample_rate // 40, len(melodic) // 8)
    if fade_samples:
        melodic[:fade_samples] *= np.linspace(0, 1, fade_samples, dtype=np.float32)
        melodic[-fade_samples:] *= np.linspace(1, 0, fade_samples, dtype=np.float32)
    return np.clip(melodic, -0.98, 0.98)


def _synthesize(
    spoken_ja: str,
    turn_id: str,
    singing: bool = False,
    text_language: str = "日文",
    note_pattern: tuple[int, ...] | None = None,
) -> Path:
    if not _tts_ready.is_set() or _tts is None:
        raise RuntimeError(_tts_error or "Aqua-TTS 模型仍在加载。")

    prompt_text = REFERENCE_TEXT_FILE.read_text(encoding="utf-8").strip()
    chunks: list[np.ndarray] = []
    sample_rate = 24000
    for sr, chunk, _ in _tts.infer_stream(
        text=spoken_ja,
        ref_audio_path=str(REFERENCE_AUDIO),
        prompt_text=prompt_text,
        text_language=text_language,
        prompt_language="日文",
        # Four diffusion steps reduce response latency while retaining natural 1.0x speech.
        preset=None,
        top_k=5,
        top_p=1.0,
        temperature=0.6,
        speed=1.0,
        sample_steps=4,
        how_to_cut="按标点符号切",
        enable_cuda_graph=True,
        enable_static_kv=True,
    ):
        if chunk is not None and len(chunk):
            chunks.append(np.asarray(chunk, dtype=np.float32).reshape(-1))
            sample_rate = int(sr)

    if not chunks:
        raise RuntimeError("Aqua-TTS 没有生成音频。")
    audio = np.concatenate(chunks)
    if len(audio) < sample_rate // 4 or float(np.max(np.abs(audio))) < 1e-4:
        raise RuntimeError("Aqua-TTS 返回了无效或静音音频。")
    if singing:
        audio = _apply_singing_effect(audio, sample_rate, note_pattern)

    path = OUTPUT_DIR / f"{turn_id}.wav"
    sf.write(path, audio, sample_rate, subtype="PCM_16")
    return path


def _new_session() -> str:
    return uuid.uuid4().hex


@app.on_event("startup")
def startup() -> None:
    _init_memory_db()
    if not _tts_ready.is_set() and _tts is None:
        _tts_executor.submit(_load_tts)


@app.get("/api/health")
def health() -> dict[str, object]:
    configured = bool(_api_key())
    memory_turns, memory_updated_at = _memory_stats()
    companion_state = _load_companion_state()
    relationship = _derive_relationship_state()
    return {
        "status": "ok",
        # Kept for compatibility with the existing integration verifier.
        "openai_configured": configured,
        "provider_configured": configured,
        "provider": AI_PROVIDER,
        "tts_ready": _tts_ready.is_set(),
        "cuda": bool(torch.cuda.is_available()),
        "model": CHAT_MODEL,
        "speech_language": "ja",
        "subtitle_language": "zh-CN",
        "voice_model_source": "voice-model",
        "tts_preset": "low-latency-natural",
        "performance_modes": ["speech", "singing"],
        "memory_enabled": True,
        "memory_turns": memory_turns,
        "memory_updated_at": memory_updated_at,
        "memory_refreshing": _memory_refresh_pending.is_set(),
        "memory_error": _memory_last_error,
        "companion_mood": companion_state["mood"],
        "companion_mood_intensity": companion_state["intensity"],
        "last_interaction_at": companion_state["last_user_at"],
        "relationship_stage": relationship["stage"],
        "relationship_label": relationship["label"],
        "relationship_days": relationship["elapsed_days"],
        "relationship_turns": relationship["turns"],
        "tts_error": _tts_error,
    }


@app.post("/api/listen")
async def listen(request: ListenRequest) -> dict[str, str]:
    global _active_recording_stop
    if not _api_key():
        label = "百炼 Qwen" if AI_PROVIDER == "qwen" else "OpenAI"
        raise HTTPException(status_code=503, detail=f"{label} API 密钥尚未配置。")
    stop_event = threading.Event()
    with _recording_lock:
        if _active_recording_stop is not None:
            _active_recording_stop.set()
        _active_recording_stop = stop_event

    try:
        audio = await asyncio.to_thread(
            _record_microphone,
            request.max_seconds,
            request.silence_seconds,
            stop_event,
        )
        transcript = await asyncio.to_thread(_transcribe, audio)
        return {"transcript": transcript}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    finally:
        with _recording_lock:
            if _active_recording_stop is stop_event:
                _active_recording_stop = None


@app.post("/api/stop")
def stop() -> dict[str, bool]:
    _stop_active_recording()
    return {"ok": True}


@app.post("/api/sing-along")
async def sing_along(request: ListenRequest) -> dict[str, object]:
    global _active_recording_stop
    if not _api_key():
        raise HTTPException(status_code=503, detail="百炼 Qwen API 密钥尚未配置。")
    if not _tts_ready.is_set():
        raise HTTPException(status_code=503, detail=_tts_error or "Aqua-TTS 模型仍在加载。")

    stop_event = threading.Event()
    with _recording_lock:
        if _active_recording_stop is not None:
            _active_recording_stop.set()
        _active_recording_stop = stop_event

    try:
        recording = await asyncio.to_thread(
            _record_microphone,
            request.max_seconds,
            request.silence_seconds,
            stop_event,
        )
        transcript = (await asyncio.to_thread(_transcribe, recording)).strip()
        if not transcript:
            raise ValueError("没有听清唱词，请靠近麦克风再唱一次。")
        note_pattern = await asyncio.to_thread(
            _extract_note_pattern, recording, MIC_SAMPLE_RATE
        )
        turn_id = uuid.uuid4().hex
        future = _tts_executor.submit(
            _synthesize,
            transcript,
            turn_id,
            True,
            "中文",
            note_pattern,
        )
        await asyncio.wrap_future(future)
        return {
            "turn_id": turn_id,
            "transcript": transcript,
            "reply": transcript,
            "subtitle": transcript,
            "mode": "sing_along",
            "audio_url": f"/api/audio/{turn_id}.wav",
        }
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"跟唱失败: {exc}") from exc
    finally:
        with _recording_lock:
            if _active_recording_stop is stop_event:
                _active_recording_stop = None


@app.post("/api/respond")
async def respond(request: RespondRequest) -> dict[str, object]:
    text = request.text.strip()
    if not text:
        raise HTTPException(status_code=422, detail="对话内容不能为空。")
    if not _api_key():
        label = "百炼 Qwen" if AI_PROVIDER == "qwen" else "OpenAI"
        raise HTTPException(status_code=503, detail=f"{label} API 密钥尚未配置。")
    if not _tts_ready.is_set():
        raise HTTPException(status_code=503, detail=_tts_error or "Aqua-TTS 模型仍在加载。")

    session_id = request.session_id or _new_session()
    turn_id = uuid.uuid4().hex
    relationship = _derive_relationship_state(include_current_turn=True)
    emotion = _derive_emotional_state(text, relationship)
    singing = _is_singing_request(text)

    try:
        spoken_ja, subtitle_zh = await asyncio.to_thread(
            _generate_reply, text, session_id, emotion, relationship, singing
        )
        future = _tts_executor.submit(_synthesize, spoken_ja, turn_id, singing)
        await asyncio.wrap_future(future)
        await asyncio.to_thread(
            _store_turn,
            session_id,
            text,
            spoken_ja,
            subtitle_zh,
            str(emotion["mood"]),
            int(emotion["intensity"]),
        )
        _schedule_memory_refresh()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"生成回复失败: {exc}") from exc

    return {
        "session_id": session_id,
        "turn_id": turn_id,
        "reply": spoken_ja,
        "subtitle": subtitle_zh,
        "mood": str(emotion["mood"]),
        "mood_intensity": int(emotion["intensity"]),
        "relationship_stage": str(relationship["stage"]),
        "relationship_label": str(relationship["label"]),
        "mode": "singing" if singing else "speech",
        "audio_url": f"/api/audio/{turn_id}.wav",
    }


@app.get("/api/audio/{turn_id}.wav")
def audio(turn_id: str) -> FileResponse:
    if not turn_id.isalnum():
        raise HTTPException(status_code=404, detail="音频不存在。")
    path = OUTPUT_DIR / f"{turn_id}.wav"
    if not path.exists():
        raise HTTPException(status_code=404, detail="音频不存在。")
    return FileResponse(path, media_type="audio/wav", filename=path.name)


@app.post("/api/reset")
def reset(request: ResetRequest) -> dict[str, object]:
    _stop_active_recording()
    return {"ok": True, "session_id": _new_session()}


@app.get("/api/memory")
def memory() -> dict[str, object]:
    turns, updated_at = _memory_stats()
    companion_state = _load_companion_state()
    relationship = _derive_relationship_state()
    return {
        "enabled": True,
        "stored_locally": True,
        "turns": turns,
        "updated_at": updated_at,
        "summary": _load_memory_summary(),
        "mood": companion_state["mood"],
        "mood_intensity": companion_state["intensity"],
        "last_interaction_at": companion_state["last_user_at"],
        "relationship_stage": relationship["stage"],
        "relationship_label": relationship["label"],
        "relationship_days": relationship["elapsed_days"],
        "relationship_turns": relationship["turns"],
    }


@app.post("/api/memory/clear")
def clear_memory() -> dict[str, bool]:
    with _db_connect() as connection:
        connection.execute("DELETE FROM conversation_messages")
        connection.execute(
            """
            UPDATE memory_profile
            SET summary = '', updated_at = CURRENT_TIMESTAMP
            WHERE id = 1
            """
        )
        connection.execute(
            "UPDATE relationship_state SET first_interaction_at = NULL WHERE id = 1"
        )
        connection.execute(
            """
            UPDATE companion_state
            SET mood = 'calm', mood_intensity = 0, last_user_at = NULL
            WHERE id = 1
            """
        )
    return {"ok": True}
