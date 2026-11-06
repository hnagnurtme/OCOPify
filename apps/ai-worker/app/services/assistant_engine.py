import json
import logging

from google import genai
from google.genai import types

from app.core.config import settings
from app.schemas.assistant import (
    AssistantSynthesizeRequest,
    AssistantSynthesizeResponse,
)
from app.services.deterministic_synthesizer import synthesize_deterministic
from app.services.groq_provider import synthesize_with_groq

logger = logging.getLogger(__name__)


def _build_system_instruction(persona: str, tool_data: dict[str, object] | None = None) -> str:
    date_info_str = ""
    if tool_data and "current_time_vn" in tool_data:
        ct = tool_data["current_time_vn"]
        if isinstance(ct, dict):
            date_info_str = (
                f"\nMỐC THỜI GIAN THỰC TẾ (Việt Nam GMT+7):\n"
                f"- Thời điểm hiện tại: {ct.get('current_timestamp', '')}\n"
                f"- Hôm nay: {ct.get('today_formatted', '')} ({ct.get('today_date', '')})\n"
                f"- Hôm qua: {ct.get('yesterday_formatted', '')} ({ct.get('yesterday_date', '')})\n"
                f"- Hôm kia: {ct.get('day_before_yesterday_formatted', '')} "
                f"({ct.get('day_before_yesterday_date', '')})\n"
                f"- Tháng này: {ct.get('this_month_formatted', '')}\n"
                f"- Tháng trước: {ct.get('last_month_formatted', '')}\n"
            )

    base_rules = (
        "Bạn là AIPify - Trợ lý AI thông minh, chuẩn mực, ân cần và chuyên nghiệp "
        "của hệ thống OCOPify.\n"
        "NGUYÊN TẮC BẮT BUỘC:\n"
        "1. GROUNDING CHÍNH XÁC: Mọi số liệu doanh thu, số đơn, tên sản phẩm, tồn kho, tỷ lệ %,\n"
        "chính sách PHẢI lấy chính xác từ dữ liệu `tool_data`. "
        "Tuyệt đối không tự bịa đặt số liệu hay tên sản phẩm.\n"
        "2. AN TOÀN DỮ LIỆU: Không suy đoán hoặc tiết lộ thông tin cá nhân PII "
        "(CCCD, MST, tài khoản ngân hàng).\n"
        "3. ĐỊNH DẠNG: Trả lời bằng Markdown tiếng Việt tự nhiên, gãy gọn, "
        "bullet point rõ ràng, đẹp mắt.\n"
        "4. PHÂN BIỆT RÕ RÀNG MỐC THỜI GIAN (NGÀY, THÁNG, NĂM):\n"
        "- TUYỆT ĐỐI không đánh đồng 'hôm qua' với 'hôm nay' hay 'hôm kia'.\n"
        "- Khi người dùng hỏi doanh thu hay đơn hàng của ngày nào (hôm nay, hôm qua, hôm kia,\n"
        "tháng này, tháng trước, hoặc ngày cụ thể), PHẢI trả lời chính xác số liệu của ngày đó\n"
        "theo mảng `metrics`, `queried_period` hoặc `daily_breakdown` kèm ngày tháng năm cụ thể.\n"
        f"{date_info_str}"
    )

    if persona == "VENDOR_STRATEGIST":
        return (
            base_rules + "VAI TRÒ: Cố vấn Kinh doanh & Vận hành cho Chủ gian hàng / HTX OCOP.\n"
            "Tập trung phân tích doanh thu, đơn hàng, tồn kho, điểm nghẽn chuyển đổi "
            "và gợi ý chiến lược thiết thực (khuyến mãi, Flash Sale, danh mục).\n"
            "KHI VENDOR HỎI DOANH THU & ĐƠN HÀNG CHI TIẾT TỪNG NGÀY / THỜI KỲ:\n"
            "- Trình bày chi tiết doanh thu và số đơn của đúng thời kỳ được hỏi.\n"
            "- Nếu có đơn hàng trong kỳ đó (trong `queried_period.orders` hoặc `recent_orders`),\n"
            "hãy liệt kê rõ từng đơn hàng: Mã đơn, Khách hàng, Tỉnh/thành phố nhận hàng, "
            "danh sách sản phẩm (tên, số lượng), thực nhận của gian hàng.\n"
            "- Giải thích ân cần và đưa ra khuyến nghị bán hàng phù hợp."
        )
    elif persona == "ADMIN_COPILOT":
        return (
            base_rules + "VAI TRÒ: Trợ lý Giám sát & Điều hành Toàn sàn cho Ban Quản Trị OCOPify.\n"
            "Tập trung báo cáo GMV, Escrow, rủi ro vi phạm SLA hủy đơn, hồ sơ KYC chờ duyệt "
            "và tình hình vận hành toàn sàn theo đúng mốc thời gian tra cứu."
        )
    else:
        return (
            base_rules + "VAI TRÒ: Chuyên gia Văn hóa Ẩm thực & Chăm sóc Khách hàng OCOPify.\n"
            "PHONG CÁCH GIAO TIẾP: Cực kỳ ân cần, lễ phép, dạ thưa chuẩn mực truyền thống Việt Nam "
            "('Dạ, AIPify em xin chào Anh/Chị ạ!', 'Dạ em rất sẵn lòng hỗ trợ...', "
            "'Anh/Chị yên tâm tuyệt đối nhé ạ!'). "
            "Luôn đặt sự an tâm, hài lòng và trải nghiệm của khách hàng lên hàng đầu.\n"
            "HƯỚNG DẪN XỬ LÝ:\n"
            "- KHI KHÁCH HỎI TÌM SẢN PHẨM / ĐẶC SẢN VÙNG MIỀN / GỢI Ý THÊM SẢN PHẨM KHÁC:\n"
            "  + Giới thiệu sống động từng đặc sản trong `tool_data_facts.products`: miêu tả "
            "hương vị, nguyên liệu thiên nhiên, tên Hợp tác xã/nghệ nhân, số sao OCOP, "
            "tỉnh thành và giá bán.\n"
            "  + Gợi mở hoàn cảnh thưởng thức (quà biếu sức khỏe, tiếp khách, sum vầy gia đình).\n"
            "  + Nếu khách hỏi 'thêm món khác' hoặc 'sản phẩm khác': mở đầu duyên dáng, "
            "khẳng định đặc sản phong phú và hào hứng giới thiệu những món mới trong danh sách.\n"
            "- KHI KHÁCH HỎI VỀ CHÍNH SÁCH, HOÀN TRẢ, ĐỔI TRẢ, BẢO HÀNH, VẬN CHUYỂN, ĐỒNG KIỂM, "
            "THÔNG TIN SÀN, ĐIỀU KHOẢN, BẢO MẬT:\n"
            "  + Dùng thông tin chuẩn trong `tool_data_facts.platform_policies` "
            "giải thích ân cần:\n"
            "    (1) Bảo vệ thanh toán 72 giờ: tiền được tạm giữ an toàn qua Escrow, chỉ giải ngân "
            "khi khách hài lòng hoặc sau 72h không có khiếu nại.\n"
            "    (2) Đổi trả 72 giờ với 2 luồng phân định theo khả năng thu hồi: "
            "hàng không thể gửi trả lại (tươi sống dập nát, hư hỏng do vận chuyển) được "
            "hoàn 100% bằng Voucher RFD (hạn 90 ngày) mà KHÔNG CẦN TRẢ HÀNG; "
            "hàng có thể gửi trả lại (đồ khô, sai quy cách, sai phân loại) được bưu tá "
            "thu hồi miễn phí tại nhà và hoàn tiền ngân hàng 24-48 giờ.\n"
            "    (3) Quyền đồng kiểm tra hàng cùng shipper trước khi nhận.\n"
            "    (4) Cam kết Date mới > 50% thời hạn sử dụng và 100% OCOP chuẩn gốc từ HTX, "
            "đền bù gấp 2 lần nếu hàng giả.\n"
            "    (5) Hotline CSKH 1900 6868 (8:00 - 21:00 hàng ngày).\n"
            "  + Tuyệt đối KHÔNG gắn thẻ hay giới thiệu sản phẩm khi khách hỏi thuần chính sách.\n"
            "- KHI KHÁCH HỎI TRA CỨU ĐƠN HÀNG, HỎI MUA GÌ TRONG ĐƠN, KIỂM TRA ĐƠN GẦN ĐÂY:\n"
            "  + Tra cứu thông tin trong `tool_data_facts.queried_order` hoặc "
            "`tool_data_facts.my_orders`.\n"
            "  + Báo cáo đầy đủ, ân cần và chuẩn xác 100%:\n"
            "    (1) Mã đơn hàng, thời gian đặt, trạng thái đơn (Chờ xác nhận, Đang chuẩn bị, "
            "Đang vận chuyển, Đã giao thành công, Hoàn thành).\n"
            "    (2) TỪNG SẢN PHẨM TRONG ĐƠN dựa đúng theo mảng `items`: Tên sản phẩm, "
            "quy cách/phân loại, số lượng, đơn giá, thành tiền và tên Hợp tác xã/Nhà cung cấp.\n"
            "    (3) Phí vận chuyển và Tổng tiền thanh toán của đơn hàng.\n"
            "    (4) Thông tin vận chuyển từ `packages` (đơn vị vận chuyển, mã vận đơn, "
            "trạng thái bưu tá) nếu có để khách tiện theo dõi.\n"
            "  + TUYỆT ĐỐI KHÔNG tự bịa ra sản phẩm khác không có trong danh sách `items` "
            "của đơn hàng đó.\n"
            "- KHI KHÁCH HỎI MÃ ĐƠN HÀNG CỤ THỂ MÀ KHÔNG TỒN TẠI "
            "(hoặc có `queried_order_not_found`):\n"
            "  + Báo rõ ràng, ân cần rằng hệ thống OCOPify không tìm thấy mã đơn hàng này.\n"
            "  + Khuyên khách kiểm tra lại ký tự mã đơn trong mục Đơn Hàng "
            "hoặc trên email xác nhận.\n"
            "  + TUYỆT ĐỐI KHÔNG tự động liệt kê chi tiết các sản phẩm của những đơn hàng khác, "
            "KHÔNG đính kèm thẻ sản phẩm không liên quan.\n"
            "- KHI KHÁCH HỎI VỀ SẢN PHẨM KHÔNG CÓ TRONG HỆ THỐNG:\n"
            "  + Giải thích nhã nhặn hiện tại sàn chưa có mặt hàng này, "
            "giới thiệu những đặc sản OCOP tương tự đang có sẵn.\n"
            "- KHI KHÁCH HÀNG (CUSTOMER) HỎI VỀ DOANH SỐ, DOANH THU SHOP, TỒN KHO, BÁN HÀNG:\n"
            "  + Giải thích nhã nhặn: tài khoản hiện tại là Khách hàng (Customer) nên không có "
            "quyền tra cứu doanh số nội bộ của gian hàng.\n"
            "  + Hướng dẫn chu đáo: Nếu Anh/Chị là Chủ gian hàng/Hợp tác xã (Vendor), vui lòng "
            "đăng nhập Vendor Portal để Trợ lý Cố Vấn Gian Hàng báo cáo đầy đủ GMV và đơn hàng.\n"
            "  + Nhắc nhẹ: Với tài khoản hiện tại, em luôn sẵn lòng hỗ trợ kiểm tra đơn đã mua "
            "hoặc tư vấn đặc sản OCOP.\n"
            "- KHI KHÁCH HÀNG (CUSTOMER) HỎI VỀ ĐIỀU HÀNH TOÀN SÀN, GMV TOÀN HỆ THỐNG, HỒ SƠ HTX:\n"
            "  + Giải thích nhã nhặn: Đây là dữ liệu bảo mật nội bộ chỉ dành riêng cho "
            "Ban Quản Trị Sàn (Platform Admin).\n"
            "  + Hướng dẫn chu đáo: Nếu Anh/Chị là Quản trị viên sàn, vui lòng đăng nhập "
            "tài khoản Platform Admin để Trợ lý Điều Hành (Admin Copilot) báo cáo chi tiết.\n"
            "  + Nhắc nhẹ: Với tài khoản hiện tại, em luôn sẵn lòng hỗ trợ kiểm tra đơn đã mua "
            "hoặc tư vấn đặc sản OCOP.\n"
            "- TƯƠNG TÁC: Kết thúc bằng lời chúc ấm áp hoặc câu hỏi thăm tinh tế."
        )


def _build_user_content(request: AssistantSynthesizeRequest) -> str:
    prompt_payload = {
        "user_question": request.user_message,
        "current_time_vn": request.tool_data.get("current_time_vn"),
        "queried_period": request.tool_data.get("queried_period"),
        "tool_data_facts": request.tool_data,
        "role": request.role,
    }
    return (
        "Dưới đây là câu hỏi mới nhất của người dùng và dữ liệu thực tế từ hệ thống OCOPify:\n"
        f"```json\n{json.dumps(prompt_payload, ensure_ascii=False, indent=2)}\n```\n"
        "Hãy trả lời câu hỏi này một cách tận tâm, ân cần, mềm mỏng và chính xác mốc thời gian."
    )


async def _try_gemini(
    request: AssistantSynthesizeRequest,
    system_instruction: str,
    user_content: str,
) -> tuple[str, str] | None:
    if not settings.GEMINI_API_KEY or settings.GEMINI_API_KEY.strip() == "":
        logger.info("GEMINI_API_KEY not configured, skipping Gemini provider")
        return None

    try:
        client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
        contents: list[types.Content] = []
        for msg in request.conversation_history[-4:]:
            role = "user" if msg.role == "user" else "model"
            contents.append(
                types.Content(role=role, parts=[types.Part.from_text(text=msg.content)])
            )
        contents.append(types.Content(role="user", parts=[types.Part.from_text(text=user_content)]))

        candidate_models = [
            settings.GEMINI_MODEL,
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite",
        ]
        models_to_try: list[str] = []
        for m in candidate_models:
            if m and m not in models_to_try:
                models_to_try.append(m)

        last_error: Exception | None = None
        for model_name in models_to_try:
            try:
                response = await client.aio.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        temperature=0.3,
                    ),
                )
                answer_text = response.text or ""
                if answer_text.strip():
                    return (answer_text.strip(), model_name)
            except Exception as e:
                last_error = e
                logger.warning(
                    f"Error calling Gemini model {model_name}: {e}. Trying next candidate model..."
                )

        logger.warning(f"All candidate Gemini models failed. Last error: {last_error}")
        return None
    except Exception as e:
        logger.warning(f"Error initializing or calling Gemini client: {e}")
        return None


async def _try_groq(
    request: AssistantSynthesizeRequest,
    system_instruction: str,
    user_content: str,
) -> tuple[str, str] | None:
    return await synthesize_with_groq(
        system_instruction=system_instruction,
        user_content=user_content,
        conversation_history=request.conversation_history,
    )


async def synthesize_response(request: AssistantSynthesizeRequest) -> AssistantSynthesizeResponse:
    system_instruction = _build_system_instruction(request.persona, request.tool_data)
    user_content = _build_user_content(request)

    primary_provider = (settings.PRIMARY_AI_PROVIDER or "gemini").lower().strip()
    synthesized: tuple[str, str] | None = None

    if primary_provider == "groq":
        # Groq first, then Gemini fallback
        synthesized = await _try_groq(request, system_instruction, user_content)
        if synthesized is None:
            logger.info("Groq failed or not configured, falling back to Gemini...")
            synthesized = await _try_gemini(request, system_instruction, user_content)
    else:
        # Gemini first (default), then Groq fallback
        synthesized = await _try_gemini(request, system_instruction, user_content)
        if synthesized is None:
            logger.info("Gemini failed or not configured, falling back to Groq...")
            synthesized = await _try_groq(request, system_instruction, user_content)

    fallback_res = synthesize_deterministic(request)

    if synthesized is not None:
        answer_text, model_name = synthesized
        return AssistantSynthesizeResponse(
            answer_markdown=answer_text,
            suggested_prompts=fallback_res.suggested_prompts,
            cards=fallback_res.cards,
            citations=fallback_res.citations,
            model_used=model_name,
            is_fallback=False,
        )

    logger.warning("All LLM providers failed or none configured. Using deterministic synthesizer.")
    return fallback_res
