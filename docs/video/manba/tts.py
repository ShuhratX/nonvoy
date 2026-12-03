import asyncio, os, sys
import edge_tts
from scenes import SCENES
B = os.path.join(os.path.dirname(os.path.abspath(__file__)), "build"); os.makedirs(B, exist_ok=True)
VOICE = sys.argv[1] if len(sys.argv) > 1 else "uz-UZ-SardorNeural"

async def main():
    for sc in SCENES:
        p = os.path.join(B, f"a{sc['id']}.mp3")
        if os.path.exists(p) and os.path.getsize(p) > 1000: continue
        await edge_tts.Communicate(sc["text"], VOICE, rate="-4%").save(p)
        print("ok", sc["id"], os.path.getsize(p), flush=True)
asyncio.run(main())
