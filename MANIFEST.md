# AI Companion Wallpaper Voice Stable Snapshot

Created: 2026-08-03T20:31:55+08:00

Source project: `D:\codex_project\List\AI-Companion-Wallpaper`

Snapshot directory: `D:\codex_project\List\AI-Companion-Wallpaper-voice-stable-20260803`

## Scope

This lightweight snapshot contains the production frontend, backend source and
configuration scripts, animation runtime files, production character images,
the expression asset specification, and a consistent SQLite backup of the
companion memory database.

It intentionally excludes generated WAV files, microphone recordings, logs,
Python caches, downloaded source-image candidates, the Python environment,
GPT-SoVITS source/runtime files, and the 2.85 GiB voice-model directory.

API keys are not stored in this snapshot. `DASHSCOPE_API_KEY` and
`OPENAI_API_KEY` remain in the Windows user environment.

## Direct Voice Runtime Files

These four files are referenced directly by `backend\app.py` and are required
to preserve the current Kurisu voice.

| Absolute path | Bytes | SHA-256 |
| --- | ---: | --- |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\GPT_weights_v3\xxx-e15.ckpt` | 155312438 | `5B0D0D9C4453DDFC76D6D39CEB9284D61B8FECE4467A5D7ACE4391283A93BA36` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\SoVITS_weights_v3\xxx_e2_s174_l32.pth` | 75549565 | `8F979CFE86F8193BA03C767BB8905B44B3B78858BF3225B71C03C56E69B31916` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\reference audio\kurisu_reference.wav` | 1333070 | `4157BC810D4A3C3300CFB225852924E72890C8F8F186A4FDA5ED98031FFBDB91` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\reference audio\reference_text.txt` | 128 | `AB650AFD963F8D32571D7154EDB5B95E2E2FB445DE82B24D4C7E70D8A43D1AE0` |

## Complete External Voice-Model Inventory

The source voice-model directory contains 24 files and 3,062,767,492 bytes.
All files are indexed here even though none are copied into this snapshot.

| Absolute path | Bytes | SHA-256 |
| --- | ---: | --- |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\.gitkeep` | 1 | `01BA4719C80B6FE911B091A7C05124B64EEECE964E09C058EF8F9805DACA546B` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\GPT_weights_v3\xxx-e15.ckpt` | 155312438 | `5B0D0D9C4453DDFC76D6D39CEB9284D61B8FECE4467A5D7ACE4391283A93BA36` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\.gitignore` | 13 | `5C89A8A9C5AF258D02D0BFD3582C75963BEA53BAA1F5F5132662B80020A63452` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\chinese-hubert-base\config.json` | 1449 | `C3E5060A1277E0F078CC6BE9DA4528A605DBA6ECE93018981FE2C820E5C7B103` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\chinese-hubert-base\preprocessor_config.json` | 212 | `DCD684124D06722947939D41EA6AE58DBF10968C60A11A29F23DDC602C64A29B` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\chinese-hubert-base\pytorch_model.bin` | 188811417 | `24164F129C66499D1346E2AA55F183250C223161EC2770C0DA3D3B08CF432D3C` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\chinese-roberta-wwm-ext-large\config.json` | 963 | `3D57DE2FD7E80D0E5C8FF194F0BBB6BAA10DF7E43FC262A0CC71298A78B0A3E5` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\chinese-roberta-wwm-ext-large\pytorch_model.bin` | 651225145 | `E53A693ACC59ACE251D143D068096AE0D7B79E4B1B503FA84C9DCF576448C1D8` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\chinese-roberta-wwm-ext-large\tokenizer.json` | 268962 | `173796956820EA27BD14F76BF28162607FF4254807E2948253EB5B46F5BB643B` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\fast_langdetect\lid.176.bin` | 131266198 | `7E69EC5451BC261CC7844E49E4792A85D7F09C06789EC800FC4A44AEC362764E` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\gsv-v2final-pretrained\s1bert25hz-5kh-longer-epoch=12-step=369668.ckpt` | 155315150 | `732F94E63B148066E24C7F9D2637F3374083E637635F07FBDB695DEE20DDBE1F` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\gsv-v2final-pretrained\s2D2333k.pth` | 93534164 | `8AE7FE8DD8C8F2E718DE359E00EDAC88B0C71AB2FD10B07AD4CC45070EB8A836` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\gsv-v2final-pretrained\s2G2333k.pth` | 106035259 | `924FDCCAA3C574BF139C25C9759AA1ED3B3F99E19A7C529EE996C2BC17663695` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\models--nvidia--bigvgan_v2_24khz_100band_256x\bigvgan_generator.pt` | 225179685 | `EE5E2F9CD60B51DB75E1806F4FE7621733757586C541C78CB3DD369D5BA24476` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\models--nvidia--bigvgan_v2_24khz_100band_256x\config.json` | 1402 | `D77E2C96583CA2296AC112A56EC7CC6BD5DA4BF7681CEFF18448BEDC4FCF6512` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\s1bert25hz-2kh-longer-epoch=68e-step=50232.ckpt` | 155093966 | `B1C1E17E9C99547A89388F72048CD6E1B41B5A18B170E86A46DFDE0324D63EB1` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\s1v3.ckpt` | 155284856 | `87133414860EA14FF6620C483A3DB5ED07B44BE42E2C3FCDAD65523A729A745A` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\s2D488k.pth` | 93533667 | `FC579C1DB3C1E21B721001CF99D7A584214280DF19B002E200B630A34FA06EB8` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\s2G488k.pth` | 105973721 | `020A014E1E01E550E510F2F61FAE5E5F5B6AAB40F15C22F1F12F724DF507E835` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\pretrained_models\pretrained_models\s2Gv3.pth` | 769035145 | `F33ABB1920076D988E1711D5F41B5C9C6D7F92575B4ACF0AD4FAE6A4EBF0CF19` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\README.md` | 10916 | `4CBDC7E17CE624866EAF7F13AA3BA34DDDD402CA2DE65B7473BF22BA20F27C19` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\reference audio\kurisu_reference.wav` | 1333070 | `4157BC810D4A3C3300CFB225852924E72890C8F8F186A4FDA5ED98031FFBDB91` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\reference audio\reference_text.txt` | 128 | `AB650AFD963F8D32571D7154EDB5B95E2E2FB445DE82B24D4C7E70D8A43D1AE0` |
| `D:\codex_project\List\AI-Companion-Wallpaper\voice-model\SoVITS_weights_v3\xxx_e2_s174_l32.pth` | 75549565 | `8F979CFE86F8193BA03C767BB8905B44B3B78858BF3225B71C03C56E69B31916` |

## Restore

1. Keep or restore the external voice-model directory at the exact path shown
   above. Verify the four direct runtime files first, then the full inventory.
2. Keep or restore GPT-SoVITS at
   `D:\codex_project\List\GPT-SoVITS` and the Python environment at
   `D:\codex_project\List\.venv-aqua`.
3. Copy the snapshot contents back into
   `D:\codex_project\List\AI-Companion-Wallpaper`, preserving the directory
   layout. Do not replace a newer memory database unless rollback is intended.
4. Ensure the Windows user environment contains `DASHSCOPE_API_KEY` (preferred)
   or `OPENAI_API_KEY`. The keys are intentionally absent from this snapshot.
5. Start `backend\start_bridge.ps1`, then verify `GET /api/health` on
   `http://127.0.0.1:8765` before opening the wallpaper preview.

The SQLite snapshot is located at
`backend\data\companion_memory.db` inside this snapshot and was created with
SQLite's online backup API.
