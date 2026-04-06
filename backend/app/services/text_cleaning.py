import re
import unicodedata


EMOJI_RE = re.compile(
    "["
    "\U0001F300-\U0001FAFF"
    "\U00002700-\U000027BF"
    "\U000024C2-\U0001F251"
    "]+",
    flags=re.UNICODE,
)

IMPORTANT_BRACKET_HINTS = {
    "important",
    "note",
    "warning",
    "caution",
    "remember",
}


def _normalize_unicode(text: str) -> str:
    return unicodedata.normalize("NFKC", text or "")


def _remove_markdown(text: str) -> str:
    cleaned = text
    # Remove fenced code blocks and inline code markers.
    cleaned = re.sub(r"```.*?```", " ", cleaned, flags=re.DOTALL)
    cleaned = cleaned.replace("`", "")

    # Remove heading and list markers while keeping content.
    cleaned = re.sub(r"^\s{0,3}#{1,6}\s*", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^\s{0,3}>+\s*", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^\s*[-*+]\s+", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^\s*\d+\.\s+", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^\s*[A-Za-z]\.[ \t]+", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^\s*(?:[ivxlcdm]+)\.[ \t]+", "", cleaned, flags=re.MULTILINE | re.IGNORECASE)

    # Drop inline section labels after punctuation, e.g. ": A. Autotrophic".
    cleaned = re.sub(r"([:;])\s*[A-Za-z]\.[ \t]+(?=[A-Z])", r"\1 ", cleaned)
    cleaned = re.sub(r"([:;])\s*(?:[ivxlcdm]+)\.[ \t]+(?=[A-Z])", r"\1 ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\b(and|or)\s+[A-Za-z]\.[ \t]+(?=[A-Z])", r"\1 ", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s(?:[ivxlcdm]+)\.[ \t]+(?=[A-Z])", " ", cleaned, flags=re.IGNORECASE)

    # Strip emphasis markers and horizontal rules.
    cleaned = cleaned.replace("**", "")
    cleaned = cleaned.replace("__", "")
    cleaned = cleaned.replace("*", "")
    cleaned = cleaned.replace("_", "")
    cleaned = cleaned.replace(" > ", " ")
    cleaned = cleaned.replace(">", " ")
    cleaned = cleaned.replace("->", " ")
    cleaned = re.sub(r"^\s*-{3,}\s*$", " ", cleaned, flags=re.MULTILINE)

    return cleaned


def _normalize_examples(text: str) -> str:
    cleaned = text
    # e.g., eg., e.g and eg should be spoken as "example".
    cleaned = re.sub(r"\b(e\.g\.|e\.g|eg\.|eg)\b", "example", cleaned, flags=re.IGNORECASE)
    return cleaned


def _strip_nonessential_brackets_for_tts(text: str) -> str:
    def repl(match):
        inner = (match.group(1) or "").strip()
        if not inner:
            return " "

        lowered = inner.lower()
        if any(keyword in lowered for keyword in IMPORTANT_BRACKET_HINTS):
            return f" {inner} "

        return " "

    cleaned = re.sub(r"\(([^)]*)\)", repl, text)
    cleaned = re.sub(r"\[([^\]]*)\]", repl, cleaned)
    return cleaned


def _replace_spoken_symbols(text: str) -> str:
    output = text
    output = output.replace("✅", " ")

    return output


def _cleanup_spacing(text: str) -> str:
    cleaned = text
    # Drop emojis and control characters that produce awkward speech.
    cleaned = EMOJI_RE.sub(" ", cleaned)
    cleaned = "".join(ch if unicodedata.category(ch)[0] != "C" else " " for ch in cleaned)

    # Limit punctuation bursts.
    cleaned = re.sub(r"([!?.,]){2,}", r"\1", cleaned)
    cleaned = re.sub(r"\s*[:;]\s*", ": ", cleaned)

    # Normalize whitespace.
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned.strip()


def clean_text_for_storage(text: str) -> str:
    cleaned = _normalize_unicode(text)
    cleaned = _remove_markdown(cleaned)
    cleaned = _normalize_examples(cleaned)
    cleaned = _cleanup_spacing(cleaned)
    return cleaned


def clean_text_for_tts(text: str) -> str:
    cleaned = _normalize_unicode(text)
    cleaned = _remove_markdown(cleaned)
    cleaned = _normalize_examples(cleaned)
    cleaned = _strip_nonessential_brackets_for_tts(cleaned)
    cleaned = _replace_spoken_symbols(cleaned)
    cleaned = _cleanup_spacing(cleaned)
    return cleaned
