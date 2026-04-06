import pdfplumber

try:
    from pypdf import PdfReader
except Exception:
    PdfReader = None

def extract_text_from_pdf(file_path: str) -> str:
    text = ""

    with pdfplumber.open(file_path) as pdf:
        for page in pdf.pages:
            text += page.extract_text() or ""

    # Fallback for PDFs where pdfplumber cannot read embedded text.
    if not text.strip() and PdfReader is not None:
        try:
            reader = PdfReader(file_path)
            text = "".join((page.extract_text() or "") for page in reader.pages)
        except Exception:
            pass

    return text