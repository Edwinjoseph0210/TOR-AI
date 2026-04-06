from gtts import gTTS
import os
import uuid

from app.services.text_cleaning import clean_text_for_tts

AUDIO_DIR = "audio"
os.makedirs(AUDIO_DIR, exist_ok=True)


def text_to_speech(text: str) -> str:
    filename = f"{uuid.uuid4()}.mp3"
    file_path = os.path.join(AUDIO_DIR, filename)
    speech_text = clean_text_for_tts(text)

    if not speech_text:
        speech_text = "No readable content is available for audio."

    tts = gTTS(text=speech_text, lang="en")
    tts.save(file_path)

    return file_path