# Akhil Remote Commit Audit (Phase 1)

**Date:** 2026-12-18  
**Local Branch / HEAD:** `feat/android-native-ai-and-sqlite-repair` @ `bc2f304`  
**Remote `origin/main`:** `3aca53d` (merges `origin/eval-ready` @ `548f8f8`)

---

## 1. Akhil Commits Identified in `HEAD..origin/main`

| Commit | Date | Author | Summary | Integration Decision |
| :--- | :--- | :--- | :--- | :--- |
| `1b051fc` | 2026-12-17 | Akhil `<214011809+akhile01@users.noreply.github.com>` | `fix(voice)`: Vosk final result, language picker, Telugu `raktam` mapping | **Superseded / Do NOT overwrite:** Local `HEAD` (`ea00be0`, `4422c72`, `421d214`) + uncommitted `OfflineVoicePlugin.java`, `VoiceNoteControl.tsx`, `AIAssistantPage.tsx`, `multilingual.py` already implement the newer Auto/Hindi/English voice pipeline and user-requested UI. |
| `c454bdb` | 2026-12-17 | Akhil `<214011809+akhile01@users.noreply.github.com>` | Consolidate canonical Python AI FastAPI service under `api.main` (`ai_app.py`, `ai_routes.py`, `main.py`, `openapi.json`, `test_api_ai.py`, `test_ai_api.py`) | **Safe to integrate selectively:** No local uncommitted conflicts on `ai_app.py`, `ai_routes.py`, `main.py`. |
| `548f8f8` | 2026-12-18 | Akhil `<214011809+akhile01@users.noreply.github.com>` | `Prepare eval-ready branch`: type annotations across `ai/`, `api/`, `scripts/`, test portability (`pytest.mark.skipif`), `.gitignore` (`data/`), `README.md` disclosures, and `docs/`->`FULL_CODE/docs/` cleanup | **Safe to integrate selectively:** Merge non-conflicting Python/test/doc improvements; carefully merge `glossary.py`, `scope.py`, `multilingual.py`, `domain.ts`, and `README.md` while preserving all local uncommitted work. |
| `3aca53d` | 2026-12-18 | `akhile01` `<akhiledubilli14@gmail.com>` | Merge PR #14 (`eval-ready` -> `main`) | Merge commit for `548f8f8`. |

---

## 2. Risks & Conflict Analysis
- **Overlapping Uncommitted Files with `548f8f8`:** `FULL_CODE/ai/glossary.py`, `FULL_CODE/ai/scope.py`, `FULL_CODE/api/multilingual.py`, `FULL_CODE/frontend/src/types/domain.ts`, `README.md`.
- **Strategy (Phase 2):** Preserve `feat/android-native-ai-and-sqlite-repair` and all uncommitted local changes; selectively apply Akhil's `c454bdb` (`api/ai_app.py`, `api/ai_routes.py`, `api/main.py`, `tests/test_api_ai.py`, `tests/test_ai_api.py`) and `548f8f8` type annotations, test portability guards, and `.gitignore` / `README.md` compliance additions without clobbering local AI/voice/map/V2 work.
