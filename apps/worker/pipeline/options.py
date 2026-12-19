"""Job options. Mirrors JobOptions in packages/shared/src/job.ts — keep in sync."""

from typing import Literal

from pydantic import BaseModel, ConfigDict

MAX_DURATION_S = 15 * 60


class JobOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: Literal["vocals", "instrumental", "both"] = "both"
    polish: Literal["off", "light", "studio"] = "off"
    split_lead: bool = False
    stems: Literal[2, 4, 6] = 2
    quality: Literal["standard", "max"] = "standard"
