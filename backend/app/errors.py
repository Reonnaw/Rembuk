from app.i18n import DEFAULT_LANGUAGE, Language, t

STATUS = {
    "unauthorized": 401,
    "not_found": 404,
    "invalid_request": 422,
    "request_too_large": 413,
    "run_in_progress": 409,
    "proposal_changed": 409,
    "not_approved": 409,
    "price_missing": 409,
    "contact_missing": 409,
    "listing_exists": 409,
    "image_changed": 409,
    "image_unavailable": 502,
    "preview_not_removed": 502,
    "storage_unavailable": 503,
    "llm_unavailable": 503,
    "invalid_output": 502,
    "run_timeout": 504,
    "internal_error": 500,
}

RETRYABLE = {
    "run_in_progress",
    "run_timeout",
    "llm_unavailable",
    "invalid_output",
    "image_unavailable",
    "storage_unavailable",
    "preview_not_removed",
    "internal_error",
}


class ApiError(Exception):
    """An error the artist may see. `code` selects the text and the HTTP status."""

    def __init__(
        self, code: str, language: Language | None = None, retry_after_s: int | None = None
    ):
        super().__init__(code)
        self.code = code
        self.language: Language | None = language
        self.retry_after_s = retry_after_s

    @property
    def status(self) -> int:
        return STATUS[self.code]

    @property
    def retryable(self) -> bool:
        return self.code in RETRYABLE

    def detail(self, language: Language | None = None) -> str:
        return t(self.code, self.language or language or DEFAULT_LANGUAGE)
