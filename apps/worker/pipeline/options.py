"""Job options. Mirrors JobOptions in packages/shared/src/job.ts — keep in sync."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, model_validator

MAX_DURATION_S = 15 * 60


class JobOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: Literal["vocals", "instrumental", "both"] = "both"
    polish: Literal["off", "light", "studio"] = "off"
    split_lead: bool = False
    split_drums: bool = False
    stems: Literal[2, 4, 6] = 2
    quality: Literal["standard", "max"] = "standard"

    @model_validator(mode="after")
    def _drums_need_a_drum_stem(self) -> "JobOptions":
        if self.split_drums and self.stems == 2:
            raise ValueError("Splitting drums needs 4 or 6 stems.")
        return self
