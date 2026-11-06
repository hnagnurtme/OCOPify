from fastapi import APIRouter, Depends

from app.core.security import verify_hmac_signature
from app.schemas.assistant import AssistantSynthesizeRequest, AssistantSynthesizeResponse
from app.services.assistant_engine import synthesize_response

router = APIRouter()


@router.post(
    "/synthesize",
    response_model=AssistantSynthesizeResponse,
    dependencies=[Depends(verify_hmac_signature)],
)
async def synthesize_assistant_response(
    request: AssistantSynthesizeRequest,
) -> AssistantSynthesizeResponse:
    """Synthesize multi-role assistant responses with strict grounding and HMAC authentication."""
    return await synthesize_response(request)
