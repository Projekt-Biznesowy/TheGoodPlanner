INVALID_PDF = "invalid-pdf"
NO_TEXT_LAYER = "pdf-no-text-layer"
UNKNOWN_LAYOUT = "pdf-unknown-layout"
INTERNAL = "reader-internal-error"


class ReaderError(Exception):
    def __init__(self, code, file, detail):
        super().__init__(f"{code}: {file}: {detail}")
        self.code = code
        self.file = file
        self.detail = detail
