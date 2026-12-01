#!/usr/bin/env python3
"""Sonia warm voice files for Beep Beep English.

Historically this lived beside the v10 voice pipeline. New English lines use
en-GB-SoniaNeural, about 8% slower, pitch +5Hz. Files are named with the same
FNV-1a hash as voHash() in index.html, then saved as 22050 Hz mono MP3.
Existing files are left as they are so an exact line is reused.

Usage:
  python3 v10/gen_voice.py --file lines.txt
  python3 v10/gen_voice.py "Number 1 is white."
"""
import asyncio
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

VOICE = "en-GB-SoniaNeural"
RATE = "-8%"
PITCH = "+5Hz"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "sounds" / "voice" / "en"
INDEX = ROOT / "index.html"


def vo_hash(s: str) -> str:
    h = 0x811C9DC5
    for ch in s:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


async def synth(text: str, dest: Path) -> None:
    import edge_tts
    tmp = dest.with_suffix(".edge.mp3")
    comm = edge_tts.Communicate(text, voice=VOICE, rate=RATE, pitch=PITCH)
    await comm.save(str(tmp))
    subprocess.check_call([
        "ffmpeg", "-y", "-i", str(tmp),
        "-ac", "1", "-ar", "22050", "-b:a", "32k",
        str(dest),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    tmp.unlink(missing_ok=True)


def add_manifest(hashes) -> None:
    text = INDEX.read_text()
    m = re.search(r'const VO_MAN = (\{.*?\});', text)
    if not m:
        raise SystemExit("VO_MAN not found")
    man = json.loads(m.group(1))
    have = set(man["en"].split())
    for h in hashes:
        if h not in have:
            man["en"] += " " + h
            have.add(h)
    blob = json.dumps(man, ensure_ascii=False, separators=(",", ":"))
    # keep the original spacing style: {"en":"..."} is already compact from dumps
    INDEX.write_text(text[:m.start(1)] + blob + text[m.end(1):])


async def main(lines) -> None:
    if shutil.which("ffmpeg") is None:
        raise SystemExit("ffmpeg is required")
    OUT.mkdir(parents=True, exist_ok=True)
    made = []
    for line in lines:
        seg = " ".join(line.split())
        h = vo_hash(seg)
        dest = OUT / f"{h}.mp3"
        if dest.exists() and dest.stat().st_size > 500:
            print("reuse", h, seg)
            continue
        print("speak", h, seg)
        await synth(seg, dest)
        made.append(h)
    if made:
        add_manifest(made)
        print("manifest", len(made))


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["--file"]:
        lines = Path(args[1]).read_text().splitlines()
        lines = [ln.strip() for ln in lines if ln.strip()]
    else:
        lines = args
    asyncio.run(main(lines))
