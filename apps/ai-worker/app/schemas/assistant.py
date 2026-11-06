from typing import Any, Literal

from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    role: Literal["user", "assistant", "system"]
    content: str


class AssistantSynthesizeRequest(BaseModel):
    role: Literal[
        "PUBLIC",
        "CUSTOMER",
        "VENDOR_ADMIN",
        "VENDOR_STAFF",
        "PLATFORM_ADMIN",
    ] = Field(..., description="Role of the caller")
    persona: Literal[
        "CUSTOMER_CONCIERGE",
        "VENDOR_STRATEGIST",
        "ADMIN_COPILOT",
    ] = Field(..., description="System persona context")
    user_message: str = Field(..., description="User prompt or question")
    conversation_history: list[ChatMessage] = Field(
        default_factory=list, description="Prior conversation messages"
    )
    tool_data: dict[str, Any] = Field(
        default_factory=dict,
        description="Grounded facts and metrics retrieved from PostgreSQL under RLS",
    )


class AssistantCard(BaseModel):
    type: Literal["PRODUCT_CARD", "KPI_CARD", "INSIGHT_CARD", "APPLICATION_CARD"]
    title: str
    data: dict[str, Any]


class AssistantSynthesizeResponse(BaseModel):
    answer_markdown: str
    suggested_prompts: list[str] = Field(default_factory=list)
    cards: list[AssistantCard] = Field(default_factory=list)
    citations: list[str] = Field(default_factory=list)
    model_used: str
    is_fallback: bool = False
