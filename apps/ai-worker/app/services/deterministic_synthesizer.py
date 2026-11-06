from app.schemas.assistant import (
    AssistantCard,
    AssistantSynthesizeRequest,
    AssistantSynthesizeResponse,
)


def _format_vnd(amount_minor: object) -> str:
    if amount_minor is None:
        return "0 ₫"
    try:
        val = int(float(str(amount_minor)))
        return f"{val:,} ₫".replace(",", ".")
    except (ValueError, TypeError):
        return "0 ₫"


def _safe_int(val: object, default: int = 0) -> int:
    if val is None:
        return default
    try:
        return int(float(str(val)))
    except (ValueError, TypeError):
        return default


def synthesize_deterministic(request: AssistantSynthesizeRequest) -> AssistantSynthesizeResponse:
    persona = request.persona
    tool_data = request.tool_data
    cards: list[AssistantCard] = []
    citations: list[str] = []
    suggested_prompts: list[str] = []
    lines: list[str] = []

    if persona == "VENDOR_STRATEGIST":
        metrics = tool_data.get("metrics", {})
        queried_period = tool_data.get("queried_period", {})
        top_products = tool_data.get("top_products", [])
        bottlenecks = tool_data.get("bottlenecks", [])
        market_trends = tool_data.get("market_trends", {})
        inventory_alerts = tool_data.get("inventory_alerts", [])
        recent_orders = tool_data.get("recent_orders", [])

        rev_today = metrics.get("today_net_revenue", 0)
        rev_7d = metrics.get("seven_days_net_revenue", 0)
        orders_today = metrics.get("today_orders_count", 0)
        cancellation_rate = metrics.get("cancellation_rate_pct", 0)

        is_period_detected = queried_period.get("detected", False)
        period_type = queried_period.get("type", "TODAY")
        period_label = queried_period.get("label", "Hôm nay")

        if is_period_detected and period_type != "GENERAL":
            period_rev = queried_period.get("net_revenue", 0)
            period_orders = queried_period.get("orders_count", 0)
            period_matching_orders = queried_period.get("orders", [])

            if period_type == "TODAY":
                rev_label = "Doanh thu hôm nay"
                orders_label = "Số đơn hôm nay"
            elif period_type == "YESTERDAY":
                rev_label = "Doanh thu hôm qua"
                orders_label = "Số đơn hôm qua"
            elif period_type == "DAY_BEFORE_YESTERDAY":
                rev_label = "Doanh thu hôm kia"
                orders_label = "Số đơn hôm kia"
            elif period_type in ("THIS_MONTH", "LAST_MONTH"):
                rev_label = f"Doanh thu {period_label}"
                orders_label = f"Số đơn {period_label}"
            elif period_type == "SPECIFIC_DATE":
                rev_label = f"Doanh thu {period_label}"
                orders_label = f"Số đơn {period_label}"
            else:
                rev_label = f"Doanh thu ({period_label})"
                orders_label = f"Số đơn ({period_label})"
        else:
            period_rev = rev_today
            period_orders = orders_today
            period_matching_orders = [
                o for o in recent_orders if o.get("relative_day") == "Hôm nay"
            ]
            rev_label = "Doanh thu hôm nay"
            orders_label = "Số đơn hôm nay"

        sla_note = (
            "⚠️ *(Cảnh báo: sát ngưỡng SLA 10%)*" if cancellation_rate >= 8 else "✅ *(An toàn)*"
        )
        lines = [
            f"### 📊 Báo Cáo Doanh Thu {period_label}\n",
            f"- **{rev_label}:** **{_format_vnd(period_rev)}** ({period_orders} đơn hàng)",
            f"- **Doanh thu 7 ngày qua:** **{_format_vnd(rev_7d)}**",
            f"- **Tỷ lệ hủy đơn:** **{cancellation_rate}%** {sla_note}",
        ]

        if period_matching_orders:
            lines.append(f"\n#### 📦 Đơn hàng trong kỳ ({len(period_matching_orders)} đơn):")
            for ord_item in period_matching_orders[:3]:
                code = ord_item.get("order_code") or ord_item.get("sub_order_code")
                cust = ord_item.get("recipient_name") or "Khách hàng OCOPify"
                prov = ord_item.get("recipient_province") or "Toàn quốc"
                items_str = ", ".join(
                    f"{it.get('quantity')}x {it.get('name')}" for it in ord_item.get("items", [])
                )
                net = _format_vnd(ord_item.get("net_revenue"))
                time_str = ord_item.get("order_time_vn") or ""
                lines.append(
                    f"- **Đơn #{code}** ({time_str} - {cust}, {prov}): "
                    f"{items_str} — Thực nhận: **{net}**"
                )

        cards.append(
            AssistantCard(
                type="KPI_CARD",
                title=f"Chỉ số hiệu quả - {period_label}",
                data={
                    "periodRevenueLabel": rev_label,
                    "periodRevenue": _format_vnd(period_rev),
                    "periodOrdersLabel": orders_label,
                    "periodOrders": period_orders,
                    "secondaryRevenueLabel": "Doanh thu 7 ngày",
                    "secondaryRevenue": _format_vnd(rev_7d),
                    "todayRevenue": _format_vnd(rev_today),
                    "todayOrders": orders_today,
                    "sevenDaysRevenue": _format_vnd(rev_7d),
                    "cancellationRate": f"{cancellation_rate}%",
                },
            )
        )

        if top_products:
            lines.append("\n#### 🏆 Sản phẩm bán chạy nhất:")
            for p in top_products[:3]:
                name = p.get("name", "Sản phẩm")
                sold = p.get("sold_count", 0)
                lines.append(f"- **{name}**: đã bán {sold} lượt")

        if bottlenecks:
            lines.append("\n#### 🔍 Điểm nghẽn chuyển đổi (Nhiều lượt xem nhưng ít đơn):")
            for b in bottlenecks[:2]:
                name = b.get("name", "Sản phẩm")
                views = b.get("views", 0)
                orders = b.get("orders", 0)
                lines.append(
                    f"- **{name}**: {views} lượt xem nhưng chỉ có {orders} đơn hàng."
                    " Gợi ý: Tạo mã giảm giá riêng (Voucher) để kích cầu."
                )

        if inventory_alerts:
            lines.append("\n#### ⚠️ Cảnh báo tồn kho sắp hết:")
            for item in inventory_alerts[:3]:
                lines.append(
                    f"- **{item.get('product_name')}** ({item.get('variant_name')}): "
                    f"còn lại **{item.get('stock')}** sản phẩm."
                )

        if market_trends:
            category_growth = market_trends.get("hot_category", "Nông sản chế biến OCOP")
            lines.append(
                f"\n#### 💡 Đề xuất chiến lược tuần tới:\n"
                f"1. Ngành hàng **{category_growth}** đang có lượng tìm kiếm tăng cao trên sàn. "
                "HTX nên đóng gói combo quà tặng hoặc đăng ký tham gia Flash Sale sắp tới.\n"
                "2. Duy trì xác nhận đơn hàng trong vòng 24h để bảo đảm điểm uy tín gian hàng."
            )

        citations.append("sub_orders, product_variants, product_interactions")
        suggested_prompts = [
            "Chi tiết các sản phẩm bán chạy nhất",
            "Xem danh sách đơn hàng chờ xác nhận hôm nay",
            "Tư vấn tạo mã giảm giá cho sản phẩm tồn kho",
        ]
        answer_markdown = "\n".join(lines)

    elif persona == "ADMIN_COPILOT":
        platform_metrics = tool_data.get("platform_metrics", {})
        queried_period = tool_data.get("queried_period", {})
        sla_risks = tool_data.get("sla_risks", [])
        pending_kyc = tool_data.get("pending_kyc", [])

        gmv_today = platform_metrics.get("today_gmv", 0)
        escrow_holding = platform_metrics.get("escrow_holding_total", 0)
        total_orders = platform_metrics.get("today_orders_count", 0)

        is_period_detected = queried_period.get("detected", False)
        period_label = queried_period.get("label", "Hôm nay")

        if is_period_detected and queried_period.get("type") != "GENERAL":
            period_type = queried_period.get("type")
            period_gmv = queried_period.get("gmv", 0)
            period_orders = queried_period.get("orders_count", 0)
            if period_type == "TODAY":
                gmv_label = "Tổng GMV hôm nay"
                orders_label = "Số đơn hôm nay"
            elif period_type == "YESTERDAY":
                gmv_label = "Tổng GMV hôm qua"
                orders_label = "Số đơn hôm qua"
            elif period_type == "DAY_BEFORE_YESTERDAY":
                gmv_label = "Tổng GMV hôm kia"
                orders_label = "Số đơn hôm kia"
            else:
                gmv_label = f"Tổng GMV sàn {period_label}"
                orders_label = f"Số đơn toàn sàn ({period_label})"
        else:
            period_gmv = gmv_today
            period_orders = total_orders
            gmv_label = "Tổng GMV hôm nay"
            orders_label = "Số đơn hôm nay"

        lines = [
            f"### 🏛️ Báo Cáo Điều Hành Sàn OCOPify - {period_label}\n",
            f"- **{gmv_label}:** **{_format_vnd(period_gmv)}** ({period_orders} đơn toàn sàn)",
            f"- **Quỹ Escrow đang giữ (72h):** **{_format_vnd(escrow_holding)}**",
            f"- **Hồ sơ HTX chờ thẩm duyệt:** **{len(pending_kyc)}** hồ sơ",
            f"- **Gian hàng có nguy cơ vi phạm SLA hủy (>10%):** **{len(sla_risks)}** gian hàng",
        ]

        cards.append(
            AssistantCard(
                type="KPI_CARD",
                title=f"Tổng quan sàn - {period_label}",
                data={
                    "periodGmvLabel": gmv_label,
                    "periodGmv": _format_vnd(period_gmv),
                    "periodOrdersLabel": orders_label,
                    "periodOrders": period_orders,
                    "todayGmv": _format_vnd(gmv_today),
                    "escrowHolding": _format_vnd(escrow_holding),
                    "pendingKycCount": len(pending_kyc),
                    "slaRisksCount": len(sla_risks),
                },
            )
        )

        if pending_kyc:
            lines.append("\n#### 📋 Hồ sơ đăng ký HTX cần duyệt gấp:")
            for app in pending_kyc[:3]:
                name = app.get("legal_name")
                prov = app.get("province")
                sub_at = app.get("submitted_at")
                lines.append(f"- **{name}** ({prov}) - Nộp lúc: {sub_at}")
                cards.append(
                    AssistantCard(
                        type="APPLICATION_CARD",
                        title=f"Duyệt hồ sơ: {name}",
                        data=app,
                    )
                )

        if sla_risks:
            lines.append("\n#### 🚨 Cảnh báo gian hàng vi phạm tỷ lệ hủy đơn:")
            for risk in sla_risks[:3]:
                v_name = risk.get("vendor_name")
                c_rate = risk.get("cancellation_rate")
                c_cnt = risk.get("cancelled_count")
                t_ord = risk.get("total_orders")
                lines.append(f"- **{v_name}**: tỷ lệ hủy **{c_rate}%** ({c_cnt}/{t_ord} đơn).")

        citations.append("orders, vendor_applications, sub_orders, financial_ledger_entries")
        suggested_prompts = [
            "Xem danh sách hồ sơ HTX chờ duyệt",
            "Kiểm tra danh sách gian hàng vi phạm SLA",
            "Báo cáo dòng tiền hoa hồng sàn tuần này",
        ]
        answer_markdown = "\n".join(lines)

    else:
        # CUSTOMER_CONCIERGE (Customer / Public)
        policies = tool_data.get("platform_policies")
        products = tool_data.get("products", [])
        my_orders = tool_data.get("my_orders", [])
        stories = tool_data.get("stories", [])
        searched_region = tool_data.get("searched_region")

        lines = []

        role_notice = tool_data.get("role_notice")
        if role_notice:
            target_role = (
                role_notice.get("target_role")
                if isinstance(role_notice, dict)
                else getattr(role_notice, "target_role", None)
            )
            if target_role == "PLATFORM_ADMIN":
                lines = [
                    "Dạ, AIPify em xin chào Anh/Chị ạ!\n",
                    "Em nhận thấy tài khoản hiện tại của Anh/Chị là tài khoản "
                    "**Khách hàng (Customer)** trên sàn OCOPify.\n",
                    "Các số liệu điều hành toàn sàn (như **Tổng GMV**, "
                    "**hồ sơ thẩm định KYC HTX**, "
                    "**cảnh báo vi phạm SLA**) là dữ liệu bảo mật nội bộ chỉ dành riêng cho "
                    "**Ban Quản Trị Sàn (Platform Admin)** ạ.\n",
                    "Nếu Anh/Chị là Quản trị viên sàn, Anh/Chị vui lòng đăng nhập bằng tài khoản "
                    "**Platform Admin** vào Cổng Quản Trị để Trợ lý Điều Hành (Admin Copilot) "
                    "báo cáo chi tiết và đầy đủ nhất nhé ạ!\n",
                    "Còn với tài khoản hiện tại, em luôn sẵn lòng hỗ trợ Anh/Chị theo dõi "
                    "đơn mua sắm hoặc giới thiệu những tinh hoa đặc sản OCOP tuyệt vời nhất ạ!",
                ]
                citations.append("auth_roles, admin_portal")
            else:
                lines = [
                    "Dạ, AIPify em xin chào Anh/Chị ạ!\n",
                    "Em nhận thấy tài khoản của Anh/Chị là tài khoản **Khách hàng (Customer)**, "
                    "do đó em chưa thể tra cứu số liệu kinh doanh nội bộ của gian hàng ạ.\n",
                    "Nếu Anh/Chị là **Chủ gian hàng / Hợp tác xã (Vendor)**, Anh/Chị vui lòng "
                    "đăng nhập vào **Cổng Quản Trị Gian Hàng (Vendor Portal)** để Trợ lý Cố Vấn "
                    "báo cáo đầy đủ doanh thu, đơn hàng và chiến lược 7 ngày qua nhé ạ!\n",
                    "Còn với tài khoản hiện tại, em luôn sẵn lòng hỗ trợ Anh/Chị theo dõi "
                    "đơn mua sắm hoặc giới thiệu những tinh hoa đặc sản OCOP tuyệt vời nhất ạ!",
                ]
                citations.append("auth_roles, vendor_portal")
            suggested_prompts = [
                "Kiểm tra đơn hàng tôi đã đặt mua",
                "Gợi ý đặc sản OCOP 5 sao miền Bắc",
                "Chính sách bảo hành và đổi trả OCOPify",
            ]
        elif policies:
            lines.append(
                "Dạ, AIPify em xin chào Anh/Chị ạ! Em rất vui được giải đáp chi tiết về "
                "chính sách bảo vệ quyền lợi khách hàng để Anh/Chị hoàn toàn yên tâm mua sắm:\n"
            )
            lines.append("### 🛡️ Chính sách Đổi trả & Bảo vệ Thanh toán (Bảo vệ bởi Escrow 72 Giờ)")
            lines.append(
                "- **Thời gian bảo vệ 72 giờ:** Toàn bộ tiền thanh toán của Anh/Chị được "
                "OCOPify tạm giữ an toàn qua Escrow trong suốt hành trình vận chuyển và trong "
                "trọn vẹn 72 giờ sau khi bưu tá giao hàng thành công."
            )
            lines.append(
                "- **2 Luồng Đổi trả & Hoàn tiền linh hoạt (theo khả năng thu hồi):**\n"
                "  + *Hàng không thể gửi trả lại (nông sản tươi sống dập nát, hỏng vận chuyển):* "
                "Cấp ngay Voucher giảm 100% (mã RFD-..., hạn 90 ngày) vào Kho Voucher, "
                "**không cần gửi trả hàng**.\n"
                "  + *Hàng có thể gửi trả lại (đặc sản khô đóng gói, sai quy cách, sai loại):* "
                "Bưu tá đến tận nhà lấy hàng miễn phí, hoàn tiền 100% vào tài khoản ngân hàng "
                "trong vòng 24–48 giờ."
            )
            lines.append("\n### 🚚 Vận chuyển & Quyền Kiểm tra hàng (Đồng kiểm)")
            lines.append(
                "- **Được kiểm tra hàng trước khi nhận:** Anh/Chị hoàn toàn có quyền đồng kiểm "
                "cùng bưu tá trước khi thanh toán hoặc ký nhận."
            )
            lines.append(
                "- **Đóng gói chuyên biệt nông sản:** Liên kết VNPost, GHTK, GHN "
                "với thùng chống sốc, bảo quản lạnh/hút chân không đạt chuẩn."
            )
            lines.append("\n### ⭐ Cam kết Nguồn gốc & Hạn sử dụng Nông sản OCOP")
            lines.append(
                "- **100% OCOP thật từ Hợp tác xã uy tín:** Tất cả sản phẩm đều có "
                "Giấy chứng nhận OCOP từ 3-5 sao còn hiệu lực do UBND cấp và chứng nhận ATVSTP."
            )
            lines.append(
                "- **Date mới > 50%:** Cam kết thời hạn sử dụng thực tế khi nhận còn lớn hơn "
                "50% tổng hạn sử dụng. Hoàn tiền 100% nếu nhận hàng cận date."
            )
            lines.append(
                "- **Cam kết đền bù:** Đền bù gấp 2 lần giá trị đơn hàng nếu phát hiện "
                "hàng giả, hàng nhái."
            )
            lines.append(
                "\n📞 **Hotline CSKH:** 1900 6868 (8:00 – 21:00 hàng ngày) luôn sẵn sàng hỗ trợ."
            )
            lines.append(
                "\nDạ, Anh/Chị có đang quan tâm đến dòng đặc sản vùng miền nào để em "
                "tận tình tư vấn thêm không ạ?"
            )
            citations.append("platform_policies, escrow_terms, consumer_protection")
            suggested_prompts = [
                "Gợi ý đặc sản OCOP 5 sao miền Bắc",
                "Tìm quà biếu sức khỏe cho người lớn tuổi",
                "Kiểm tra trạng thái đơn hàng của tôi",
            ]
        else:
            lines.append(
                "Dạ, AIPify em xin chào Anh/Chị ạ! Em rất hân hạnh được đồng hành và "
                "giới thiệu đến Anh/Chị những tinh hoa nông sản OCOP chất lượng nhất:\n"
            )

            status_map = {
                "PENDING_PAYMENT": "Chờ thanh toán",
                "PAID": "Đã thanh toán",
                "PROCESSING": "Đang chuẩn bị hàng",
                "CONFIRMED": "Đã xác nhận",
                "PACKING": "Đang đóng gói",
                "SHIPPING": "Đang vận chuyển",
                "SHIPPED": "Đang giao hàng",
                "DELIVERING": "Đang giao hàng",
                "DELIVERED": "Đã giao thành công",
                "COMPLETED": "Hoàn tất",
                "CANCELLED": "Đã hủy",
                "REFUNDED": "Đã hoàn tiền",
            }

            queried_order = tool_data.get("queried_order")
            queried_not_found = tool_data.get("queried_order_not_found")
            order_item_cards = tool_data.get("order_item_cards", [])

            if queried_order:
                code = queried_order.get("order_code") or queried_order.get("orderCode") or "N/A"
                raw_st = str(queried_order.get("status") or "COMPLETED")
                status = status_map.get(raw_st, raw_st)
                total_val = (
                    queried_order.get("total_minor")
                    or queried_order.get("totalMinor")
                    or queried_order.get("grand_total_minor")
                    or 0
                )
                total = _format_vnd(int(total_val))
                lines.append(f"#### 📦 Chi tiết đơn hàng **#{code}**:")
                lines.append(f"- **Trạng thái:** **{status}** | **Tổng thanh toán:** **{total}**")
                items = queried_order.get("items", [])
                if items:
                    lines.append("\n**Sản phẩm trong đơn hàng:**")
                    for it in items:
                        it_name = it.get("name", "Sản phẩm")
                        it_qty = it.get("quantity", 1)
                        it_price = _format_vnd(it.get("unit_price_minor", 0))
                        it_vendor = it.get("vendor_name", "")
                        v_info = f" (HTX: {it_vendor})" if it_vendor else ""
                        lines.append(f"- **{it_qty}x {it_name}**{v_info} - Đơn giá: **{it_price}**")
                packages = queried_order.get("packages", [])
                if packages:
                    for pkg in packages:
                        tr = pkg.get("tracking_code")
                        carrier = pkg.get("carrier") or "Bưu chính"
                        sh_st = pkg.get("shipping_status") or "Đang giao"
                        if tr:
                            lines.append(
                                f"- Vận chuyển: **{carrier}** (Mã: `{tr}`) - "
                                f"Trạng thái: **{sh_st}**"
                            )
                citations.append("orders, order_items, sub_orders, shipments")
            elif queried_not_found:
                lines.append(
                    f"Dạ, em đã kiểm tra kỹ trên hệ thống nhưng rất tiếc "
                    f"không tìm thấy thông tin đơn hàng mang mã **#{queried_not_found}** ạ.\n"
                    f"Anh/Chị vui lòng kiểm tra lại mã đơn trong mục Đơn Hàng giúp em nhé!"
                )
                citations.append("orders")
            elif my_orders:
                lines.append("#### 📦 Đơn hàng gần đây của Anh/Chị:")
                for o in my_orders[:3]:
                    code = o.get("order_code") or o.get("orderCode") or "N/A"
                    raw_st = str(o.get("status") or "")
                    status = status_map.get(raw_st, o.get("status_label") or raw_st)
                    total_val = o.get("total_minor") or o.get("totalMinor") or 0
                    total = _format_vnd(int(total_val))
                    items = o.get("items", [])
                    item_names = (
                        [f"{it.get('quantity', 1)}x {it.get('name')}" for it in items[:3]]
                        if items
                        else []
                    )
                    items_str = f" ({', '.join(item_names)})" if item_names else ""
                    lines.append(
                        f"- Đơn hàng **#{code}**: Trạng thái **{status}**, "
                        f"tổng tiền **{total}**{items_str}"
                    )
                citations.append("orders, sub_orders, order_items")

            if order_item_cards:
                for c in order_item_cards[:4]:
                    star = c.get("ocop_star_rating", 4)
                    price_val = c.get("min_price_minor", 0)
                    cards.append(
                        AssistantCard(
                            type="PRODUCT_CARD",
                            title=c.get("name", "Sản phẩm"),
                            data={
                                "id": c.get("id"),
                                "name": c.get("name"),
                                "slug": c.get("slug"),
                                "vendorName": c.get("vendor_name"),
                                "starRating": star,
                                "ocopStarRating": star,
                                "priceMinor": price_val,
                                "price": _format_vnd(price_val),
                                "province": c.get("province_name", "Việt Nam"),
                                "thumbnailUrl": c.get("thumbnail_url"),
                            },
                        )
                    )
            elif products:
                region_title = f" {searched_region}" if searched_region else ""
                lines.append(
                    f"#### 🌿 Đặc sản OCOP{region_title} thượng hạng dành riêng cho Anh/Chị:"
                )
                for p in products[:4]:
                    name = p.get("name", "Đặc sản")
                    star = p.get("ocop_star_rating", 4)
                    price = _format_vnd(p.get("min_price_minor", 0))
                    province = p.get("province_name", "Việt Nam")
                    vendor = p.get("vendor_name")
                    v_str = f" | HTX: {vendor}" if vendor else ""
                    lines.append(
                        f"- **{name}** (⭐ OCOP {star} Sao - {province}{v_str}): giá từ **{price}**"
                    )
                    cards.append(
                        AssistantCard(
                            type="PRODUCT_CARD",
                            title=name,
                            data={
                                "id": p.get("id"),
                                "name": name,
                                "slug": p.get("slug"),
                                "vendorName": vendor,
                                "starRating": star,
                                "ocopStarRating": star,
                                "priceMinor": p.get("min_price_minor", 0),
                                "price": price,
                                "province": province,
                                "thumbnailUrl": p.get("thumbnail_url"),
                            },
                        )
                    )
                citations.append("products, product_variants, provinces")

            if stories:
                lines.append("\n#### 📖 Câu chuyện văn hóa & làng nghề truyền thống:")
                for s in stories[:2]:
                    lines.append(f"- **{s.get('title')}**: {s.get('summary')}")
                citations.append("stories, vendors")

            if not products and not my_orders:
                lines.append(
                    "Dạ, Anh/Chị có thể hỏi em về đặc sản OCOP theo tỉnh thành (ví dụ: "
                    "*'Tìm trà Shan Tuyết Hà Giang'*), hoặc tra cứu đơn hàng của Anh/Chị nhé ạ!"
                )

            suggested_prompts = [
                "Gợi ý đặc sản OCOP 5 sao miền Bắc",
                "Tìm quà biếu sức khỏe cho người lớn tuổi",
                "Chính sách bảo hành và đổi trả OCOPify",
            ]

        answer_markdown = "\n".join(lines)

    return AssistantSynthesizeResponse(
        answer_markdown=answer_markdown,
        suggested_prompts=suggested_prompts,
        cards=cards,
        citations=citations,
        model_used="deterministic-grounded-synthesizer-v1",
        is_fallback=True,
    )
