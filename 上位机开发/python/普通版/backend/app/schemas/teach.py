"""HTTP 请求字段与基础约束，运动约束由共享模型再次验证。"""

from pydantic import BaseModel, ConfigDict, Field
from typing import Literal


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class PointBody(StrictModel):
    joints_deg: list[float] = Field(min_length=6, max_length=6)
    hand_action: Literal["none", "open", "close", "percent"] = "none"
    hand_percent: float = Field(default=0, ge=0, le=100)
    speed: float = Field(default=5, gt=0, le=100)
    dwell_ms: int = Field(default=0, ge=0, le=3600000, strict=True)
    time_ms: int = Field(default=0, ge=0, le=4294967295, strict=True)
    kind: Literal["manual", "edit"] = "manual"
    note: str = Field(default="", max_length=1000)


class ProgramBody(StrictModel):
    name: str = Field(min_length=1, max_length=100)
    note: str = Field(default="", max_length=2000)
    program_speed: float = Field(default=0, ge=0, le=100)
    points: list[PointBody] = Field(default_factory=list, max_length=1000)
    expected_revision: int | None = Field(default=None, ge=1)


class RunBody(StrictModel):
    loops: int = Field(default=1, ge=1, le=999, strict=True)
    speed_scale: float = Field(default=1.0, ge=0.1, le=3)
    start_index: int = Field(default=0, ge=0, strict=True)
    program_speed: float | None = Field(default=None, ge=0, le=100)


class ControlBody(StrictModel):
    command: Literal["pause", "resume", "stop", "cancel"]


class TeachBody(StrictModel):
    enabled: bool = Field(strict=True)
    mode: Literal["DRAG", "EDIT", "OFF"] | None = None
    supported_by_operator: bool = Field(default=False, strict=True)
