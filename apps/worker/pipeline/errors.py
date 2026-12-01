"""Typed pipeline errors. `code` matches ErrorCode in packages/shared."""


class PipelineError(Exception):
    code = "UNKNOWN"

    def __init__(self, message: str, *, stage: str | None = None) -> None:
        super().__init__(message)
        self.stage = stage

    @property
    def user_message(self) -> str:
        return str(self)


class InvalidAudio(PipelineError):
    code = "INVALID_AUDIO"

    @property
    def user_message(self) -> str:
        return "That file isn't audio we can read. Try MP3, WAV or FLAC."


class TooLong(PipelineError):
    code = "TOO_LONG"


class ModelError(PipelineError):
    code = "MODEL_FAILED"

    @property
    def user_message(self) -> str:
        return "The separation model hit a problem on this track. Try again, or try another file."


class StageTimeout(PipelineError):
    code = "TIMEOUT"

    @property
    def user_message(self) -> str:
        return "This track took too long to process and was stopped. Try a shorter track or lighter options."
