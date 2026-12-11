"""
Narração em português de Portugal com as vozes neurais da Microsoft (edge-tts).

Lê do stdin: {"voice": "pt-PT-RaquelNeural", "rate": "+10%", "items": [{"text": "...", "out": "/caminho.mp3"}]}
Escreve cada MP3 e, ao lado, um .json com a duração e o início e o fim de cada palavra
(em segundos), que servem para as legendas e para sincronizar a animação. Cada frase fica
guardada assim que é gerada: se o serviço falhar a meio, a execução seguinte continua daí.

Chamado por make.ts com: uv run --with edge-tts --with mutagen python -I tts.py
"""

import asyncio
import json
import sys

import edge_tts
from mutagen.mp3 import MP3


ATTEMPTS = 6


async def synth(text: str, voice: str, rate: str, out: str) -> None:
    communicate = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    words = []
    with open(out, "wb") as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 1e7
                end = start + chunk["duration"] / 1e7
                words.append({"text": chunk["text"], "start": round(start, 3), "end": round(end, 3)})
    meta = {"duration": MP3(out).info.length, "words": words}
    with open(out[: -len(".mp3")] + ".json", "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False)


async def main() -> None:
    job = json.load(sys.stdin)
    for item in job["items"]:
        for attempt in range(1, ATTEMPTS + 1):
            try:
                await synth(item["text"], job["voice"], job["rate"], item["out"])
                break
            except Exception as error:  # o serviço fecha a ligação de vez em quando: espera e tenta outra vez
                if attempt == ATTEMPTS:
                    raise
                wait = 2 * attempt
                print(f"  voz: o serviço falhou, nova tentativa em {wait} s ({type(error).__name__})", file=sys.stderr)
                await asyncio.sleep(wait)


try:
    asyncio.run(main())
except Exception as error:
    print(f"  voz: {type(error).__name__}: {error}", file=sys.stderr)
    sys.exit(1)
