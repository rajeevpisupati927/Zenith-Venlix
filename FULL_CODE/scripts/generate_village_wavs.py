"""Generate the six offline prerecorded village emergency WAV files using Windows offline SAPI.

Usage (from FULL_CODE/):
    python -m scripts.generate_village_wavs
"""

from __future__ import annotations

import subprocess
import wave
from pathlib import Path

VILLAGE_WAV_MESSAGES: dict[str, tuple[str, str]] = {
    "amrapur": (
        "Amrapur",
        "It's an emergency in Amrapur village. Immediate assistance is required.",
    ),
    "belwadi_tola": (
        "Belwadi Tola",
        "It's an emergency in Belwadi Tola village. Immediate assistance is required.",
    ),
    "kesarganj": (
        "Kesarganj",
        "It's an emergency in Kesarganj village. Immediate assistance is required.",
    ),
    "dhanpura": (
        "Dhanpura",
        "It's an emergency in Dhanpura village. Immediate assistance is required.",
    ),
    "navagaon_khurd": (
        "Navagaon Khurd",
        "It's an emergency in Navagaon Khurd village. Immediate assistance is required.",
    ),
    "sitapahari": (
        "Sitapahari",
        "It's an emergency in Sitapahari village. Immediate assistance is required.",
    ),
}

OUT_DIR = Path(__file__).resolve().parents[1] / "api" / "audio" / "villages"


def generate_all(out_dir: Path = OUT_DIR) -> list[dict]:
    out_dir.mkdir(parents=True, exist_ok=True)
    ps_lines = [
        "Add-Type -AssemblyName System.Speech;",
        "$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer;",
        "$synth.Rate = -1;",
    ]
    for slug, (_name, msg) in VILLAGE_WAV_MESSAGES.items():
        wav_path = (out_dir / f"{slug}.wav").resolve()
        safe_msg = msg.replace("'", "''")
        safe_path = str(wav_path).replace("'", "''")
        ps_lines.append(f"$synth.SetOutputToWaveFile('{safe_path}');")
        ps_lines.append(f"$synth.Speak('{safe_msg}');")
        ps_lines.append("$synth.SetOutputToNull();")
    ps_lines.append("$synth.Dispose();")

    subprocess.run(
        ["powershell", "-NoProfile", "-Command", " ".join(ps_lines)],
        check=True,
    )

    summary = []
    for slug, (name, _msg) in VILLAGE_WAV_MESSAGES.items():
        wav_path = out_dir / f"{slug}.wav"
        with wave.open(str(wav_path), "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate()
            dur = round(frames / float(rate), 2) if rate else 0.0
        summary.append(
            {
                "slug": slug,
                "village": name,
                "path": str(wav_path),
                "bytes": wav_path.stat().st_size,
                "duration_sec": dur,
            }
        )
    return summary


if __name__ == "__main__":
    for row in generate_all():
        print(row)
