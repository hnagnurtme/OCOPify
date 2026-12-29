/**
 * Simulated review texts for plan/17. Rules: at most two uses each, no health
 * claims, no photos. A text is only used for products of its group, so every
 * line must hold for the whole group. The shops carry the names of real
 * producers, so a poor review never alleges a food-safety fault.
 */
export type ReviewTier = 'good' | 'mixed' | 'bad';
export type ReviewPool = Readonly<Record<ReviewTier, readonly string[]>>;

export const PRODUCT_GROUPS: Readonly<Record<string, readonly string[]>> = {
  tea: [
    'che-shan-tuyet',
    'lien-hoa-tra',
    'mitri-tea-tra-sam-ngoc-linh',
    'tra-dinh-tan-cuong-tu-long',
    'tra-xanh-hop-100-gam',
  ],
  coffee: ['cafe-chon-kien-cuong'],
  honey: [
    'mat-ong-gung',
    'mat-ong-hoa-rung-tam-dao',
    'mat-ong-nhan-sam',
    'mat-ong-tam-dao-dac-biet',
  ],
  fishSauce: [
    'nuoc-mam-cot-ca-com-vi-thanh',
    'nuoc-mam-duy-trinh',
    'nuoc-mam-le-gia',
    'nuoc-mam-phu-quoc-khai-hoan-40-do-dam',
  ],
  shrimpPaste: ['mam-tep-le-gia', 'mam-tom-le-gia'],
  dairy: ['sua-chua-hieu-con-bo-vang', 'sua-chua-hoa-qua-hieu-con-bo-vang'],
  staples: ['gao-seng-cu-muong-vi', 'gao-st-25'],
  noodles: ['bun-sach-ong-nguyen', 'mien-dong-duong-kien'],
  cakes: [
    'banh-ca-tan-ky',
    'banh-cuon-jambon-vi-thit-nuong',
    'banh-la-ha-lai',
    'com-chay-co-do',
    'com-tuoi',
  ],
  spirits: ['ruou-mo-yen-tu-loc-xuan', 'ruou-my-nuong-tuu', 'ruou-phuc-hoi', 'ruou-mota-honey'],
  fruit: ['buoi-phuc-trach', 'oi-quang-le', 'long-nhan'],
  herbs: [
    'tinh-bot-nghe',
    'dong-trung-ha-thao-kho',
    'dong-trung-ha-thao-kho-phuong-thuy',
    'kho-qua-rung-say-kho',
    'nam-linh-chi-do-pln',
    'tao-xoan-nguyen-chat-say-lanh',
    'dong-trung-ha-thao-sua-ong-chua',
    'tacumin',
    'vien-khoi-tia',
    'vien-khop-ngai-cuu-viet-glucosamin-bromenamin-maiskin',
  ],
  cooking: [
    'dau-me-den-nguyen-chat-bao-tam',
    'duong-tinh-luyen-duong-an-khe',
    'duong-vang-duong-an-khe',
    'muoi-tinh-bac-lieu',
  ],
  savoury: ['ca-det-kho-da-nang', 'tau-hu-ca', 'gio-cha-kim-lan'],
  crafts: ['bo-dao-hoang-tung-da-sy', 'tranh-la-bo-de-van-hanh'],
};

export const GENERIC_POOL: ReviewPool = {
  good: [
    'Hàng đúng mô tả, đóng gói cẩn thận, mình rất ưng.',
    'Giao nhanh hơn dự kiến hai ngày. Sản phẩm còn mới, tem nhãn đầy đủ.',
    'Mua lần thứ hai rồi, chất lượng vẫn như lần đầu.',
    'Đặt cho bố mẹ ở quê, ông bà khen. Sẽ mua tiếp.',
    'Thông tin trên hộp khớp với trang sản phẩm nên mình yên tâm.',
    'Bọc chống sốc kỹ, hộp không móp. Shop làm ăn cẩn thận.',
    'Giá hợp lý so với chất lượng.',
    'Ổn áp, 5 sao.',
    'Mình mua thử một phần nhỏ, thấy được nên vừa đặt thêm.',
    'Shop trả lời tin nhắn nhanh, tư vấn đúng loại mình cần.',
    'Nhận hàng đúng hẹn, hạn sử dụng còn dài.',
    'Mua làm quà cho đồng nghiệp, ai cũng hỏi chỗ mua.',
    'Bao bì đẹp, chữ in rõ, nhìn là biết hàng làm kỹ.',
    'Hàng OCOP nên mình tin tưởng, dùng thực tế thấy xứng đáng.',
    'Đặt tối hôm trước, sáng hôm sau shop đã xác nhận.',
    'Tốt, đúng như hình.',
    'Lần đầu mua đặc sản qua mạng mà hài lòng vậy. Cảm ơn shop.',
    'Đủ số lượng, có kèm hướng dẫn bảo quản. Rất tiện.',
    'Chất lượng tốt, sẽ giới thiệu cho bạn bè.',
    'Đóng gói gọn, không dùng quá nhiều nhựa, điểm cộng cho shop.',
    'Mình ở xa mà hàng tới vẫn nguyên vẹn.',
    'Nhà dùng hết một phần trong tuần đầu, chắc phải đặt thường xuyên.',
    'Sản phẩm đúng quy cách đã chọn, cân lại thấy đủ.',
    'Anh giao hàng thân thiện, gọi trước khi tới. Hàng ổn.',
    'Trước mua ở hội chợ, giờ đặt được trên đây đỡ phải chờ.',
  ],
  mixed: [
    'Sản phẩm ổn, chỉ là giao hơi lâu.',
    'Dùng được, chưa có gì nổi bật so với loại mình hay mua.',
    'Hàng tốt nhưng phí ship hơi cao khi mua ít.',
    'Hộp bị móp một góc, bên trong không sao.',
    'Tạm được. Mong shop có thêm quy cách nhỏ để dùng thử.',
    'Chất lượng ổn, nhãn in hơi mờ nên khó đọc hạn dùng.',
    'Đúng hàng, nhưng shop xác nhận đơn hơi chậm.',
    'Khá ổn trong tầm giá, mình cho 4 sao vì chờ lâu.',
    'Mọi thứ được, chỉ thiếu tờ hướng dẫn sử dụng.',
    'Thực tế nhỏ hơn mình tưởng, nên xem kỹ khối lượng trước khi đặt.',
    'Nhìn chung hài lòng, nếu đóng gói đẹp hơn thì hợp làm quà.',
    'Hàng ổn nhưng giá cao hơn chỗ gần nhà mình một chút.',
  ],
  bad: [
    'Giao trễ gần một tuần, nhắn shop hôm sau mới trả lời.',
    'Hộp bị rách khi tới tay, mình phải thay bao bì khác.',
    'Không hợp với mình, hơi thất vọng so với mô tả.',
    'Hạn sử dụng còn ngắn hơn mình mong. Shop nên ghi rõ trước khi khách đặt.',
  ],
};

export const GROUP_POOLS: Readonly<Record<string, ReviewPool>> = {
  tea: {
    good: [
      'Nước trà xanh trong, chát nhẹ lúc đầu rồi ngọt hậu. Pha ba nước vẫn còn vị.',
      'Mở túi ra thơm liền. Mình pha nước khoảng 80 độ là vừa.',
      'Ba mình uống trà lâu năm mà khen loại này, nên mua thêm biếu ông.',
      'Uống buổi sáng rất hợp, vị dịu, không gắt.',
      'Hương thơm tự nhiên, không bị nồng như trà ướp hương liệu.',
      'Để văn phòng mời khách, ai uống cũng hỏi trà gì.',
      'Trà khô, sạch, ít vụn.',
      'Vị đậm vừa phải, hợp uống sau bữa ăn.',
    ],
    mixed: [
      'Trà thơm nhưng hơi nhạt với người quen uống đậm như mình.',
      'Vị ổn, đáy túi có hơi nhiều vụn.',
      'Uống được, nhưng nước thứ hai đã nhạt khá nhiều.',
    ],
    bad: ['Mình pha đúng hướng dẫn mà vị vẫn chát gắt, không hợp gu.'],
  },
  coffee: {
    good: [
      'Pha phin lên thơm cả nhà, vị đắng dịu, hậu dài.',
      'Mua làm quà cho sếp, hộp sang, người nhận rất thích.',
    ],
    mixed: ['Cà phê ngon nhưng giá khá cao, chỉ để dành dịp đặc biệt.'],
    bad: ['Vị chưa khác nhiều so với cà phê thường, trong khi giá cao.'],
  },
  honey: {
    good: [
      'Mật sánh, thơm mùi hoa, không bị ngọt gắt.',
      'Pha nước ấm uống buổi sáng thơm lắm, cả nhà đều thích.',
      'Nắp vặn kín, có lớp chống tràn nên đi xa không bị rỉ.',
      'Màu đẹp, vị ngọt thanh. Lọ này hết sẽ mua lọ lớn.',
      'Mình phết bánh mì ăn sáng, trẻ con trong nhà mê.',
      'Đặt lần hai, vị vẫn như lọ đầu tiên.',
      'Mùi thơm rõ, để tủ bếp cả tháng vẫn như lúc mới mở.',
    ],
    mixed: [
      'Vị ngon, nhưng miệng lọ hơi nhỏ nên khó múc.',
      'Mật loãng hơn loại mình hay dùng, mùi thì thơm.',
      'Ổn, nhưng gặp trời lạnh bị đóng đường dưới đáy.',
    ],
    bad: ['Nắp bị lỏng, rỉ một ít ra hộp nên dính hết bên ngoài.'],
  },
  fishSauce: {
    good: [
      'Mùi thơm cá cơm, vị mặn dịu, chấm rau luộc là ngon rồi.',
      'Nước mắm trong, màu cánh gián đẹp. Nấu ăn không cần nêm thêm bột ngọt.',
      'Chai thủy tinh bọc rất kỹ, đi từ xa vẫn nguyên.',
      'Kho thịt lên màu đẹp mà không bị mặn gắt.',
      'Nhà mình đổi hẳn sang loại này sau khi dùng thử một chai.',
      'Vị đậm đà, chấm trực tiếp vẫn ngon.',
      'Mẹ mình khó tính chuyện nước mắm mà cũng gật đầu.',
      'Pha nước chấm bún chả rất vừa miệng.',
    ],
    mixed: [
      'Vị ngon nhưng mặn hơn loại mình quen, phải nêm bớt lại.',
      'Nước mắm ổn, vòi rót hay bị nhỏ giọt ra ngoài chai.',
      'Mùi hơi nồng với người miền trong, nấu chín thì ổn.',
    ],
    bad: ['Mặn quá so với khẩu vị nhà mình, chỉ dùng để kho.'],
  },
  shrimpPaste: {
    good: [
      'Đánh với chanh đường lên bọt mịn, chấm bún đậu đúng bài.',
      'Mùi đặc trưng nhưng không gắt, người mới ăn cũng dễ chịu.',
      'Hũ kín, không bị rỉ mùi ra ngoài lúc giao.',
      'Chưng với thịt ba chỉ ăn hao cơm lắm.',
    ],
    mixed: ['Ngon nhưng hơi mặn, phải pha thêm đường.', 'Hũ nhỏ, nhà bốn người ăn vài bữa là hết.'],
    bad: ['Mùi nặng hơn mình nghĩ, cả nhà không quen.'],
  },
  dairy: {
    good: [
      'Sữa chua mịn, chua nhẹ, trẻ nhà mình ăn liền hai hộp.',
      'Giao có đá gel, tới nơi vẫn còn lạnh.',
      'Vị sữa rõ, không quá ngọt.',
      'Để ngăn mát ăn sau bữa tối rất hợp.',
    ],
    mixed: ['Ngon nhưng hơi ngọt với người lớn.', 'Tới nơi đã bớt lạnh, may là vẫn ăn được.'],
    bad: ['Giao chậm nên tới nơi không còn lạnh, mình không ưng.'],
  },
  staples: {
    good: [
      'Cơm dẻo, để nguội vẫn mềm. Hạt đều, ít gãy.',
      'Nấu lên thơm từ trong bếp ra, ăn không cần nhiều thức ăn.',
      'Vo gạo nước không quá đục, hạt sạch.',
      'Nấu ít nước hơn bình thường một chút là vừa ngon.',
      'Nhà ăn hết một túi trong hai tuần, vừa đặt túi thứ ba.',
    ],
    mixed: [
      'Gạo ngon nhưng phải canh nước, lần đầu mình nấu bị nhão.',
      'Cơm dẻo, mùi thơm nhẹ hơn mong đợi.',
    ],
    bad: ['Bao bì bị thủng một lỗ nhỏ, gạo rơi ra thùng.'],
  },
  noodles: {
    good: [
      'Sợi dai, nấu lâu không nát.',
      'Trụng nhanh, nước trong, ăn với canh gà rất hợp.',
      'Không có mùi lạ, sợi đều và sạch.',
      'Mua để dành những hôm bận, nấu mười phút là có bữa.',
    ],
    mixed: ['Sợi hơi ngắn, vị thì ổn.', 'Cần ngâm lâu hơn hướng dẫn một chút mới mềm.'],
    bad: ['Bị gãy vụn khá nhiều khi nhận hàng.'],
  },
  cakes: {
    good: [
      'Ăn một miếng là nhớ vị quê, làm rất vừa miệng.',
      'Mới, thơm, không bị khô.',
      'Mang lên cơ quan mời mọi người, hết trong buổi sáng.',
      'Ngọt vừa phải, không ngấy.',
      'Con mình thích lắm, ngày nào cũng đòi.',
      'Gói riêng từng phần nên tiện mang đi.',
      'Đúng vị truyền thống, bà ngoại mình khen.',
    ],
    mixed: [
      'Vị ngon nhưng bị vỡ vài cái do vận chuyển.',
      'Ngon, nhưng hạn dùng ngắn nên đừng mua nhiều một lúc.',
      'Hơi ngọt so với mình, người nhà thì thích.',
    ],
    bad: ['Nhận hàng đã hơi khô, chắc do đi đường lâu.'],
  },
  spirits: {
    good: [
      'Vị êm, thơm, uống không bị gắt cổ.',
      'Chai đẹp, bọc kỹ. Mua biếu dịp Tết rất hợp.',
      'Nhấp chút trong bữa cơm cuối tuần là vui.',
      'Hương thơm nhẹ, dễ uống kể cả với người ít uống.',
    ],
    mixed: ['Vị được, hơi ngọt so với mình.', 'Rượu ổn, hộp ngoài hơi mỏng nếu dùng làm quà.'],
    bad: ['Nút chai không khít, bị rỉ một ít lúc nhận.'],
  },
  fruit: {
    good: [
      'Trái tươi, ngọt, shop chọn đều tay.',
      'Bọc lưới từng phần nên không bị dập.',
      'Vị ngọt tự nhiên, ăn mát, cả nhà tranh nhau.',
      'Đúng đặc sản vùng, khác hẳn loại bán ngoài chợ gần nhà.',
    ],
    mixed: ['Đa số ngon, có một phần hơi nhạt.', 'Ngon nhưng kích cỡ không đều.'],
    bad: ['Có vài phần bị dập, phải bỏ đi.'],
  },
  herbs: {
    good: [
      'Đóng gói kín, bên trong khô ráo, không có mùi ẩm.',
      'Mua cho mẹ, mẹ bảo dễ dùng. Shop hướng dẫn cách dùng rõ ràng.',
      'Hàng sạch, màu tự nhiên, nhìn rất ưng mắt.',
      'Trang sản phẩm ghi rõ nguồn gốc nên mình đặt thử.',
      'Hũ kín, có gói hút ẩm. Dùng dần cả tháng vẫn khô.',
      'Mùi vị tự nhiên, không bị hắc.',
      'Tem niêm phong còn nguyên, số lô khớp với trên hộp.',
      'Mình hỏi kỹ cách bảo quản, shop trả lời đầy đủ.',
      'Hộp chắc chắn, chia phần sẵn nên dùng rất tiện.',
    ],
    mixed: [
      'Hàng đẹp, nhưng giá hơi cao nên mình mua phần nhỏ trước.',
      'Ổn, có điều vị hơi khó dùng lúc đầu.',
      'Đóng gói tốt, mong shop ghi rõ liều dùng hơn trên nhãn.',
    ],
    bad: ['Mình chưa thấy khác biệt gì, giá lại cao.'],
  },
  cooking: {
    good: [
      'Hạt khô, tơi, không bị vón.',
      'Dùng nấu ăn hằng ngày rất vừa, sẽ mua theo thùng.',
      'Sạch, không lẫn tạp chất, gói chắc tay.',
      'Gia vị nền mà chất lượng thế này là yên tâm.',
    ],
    mixed: [
      'Sản phẩm tốt, bao bì khó đóng lại sau khi mở.',
      'Bình thường, đúng công dụng, giá ổn.',
    ],
    bad: ['Túi bị bục mép, đổ ra thùng một ít.'],
  },
  savoury: {
    good: [
      'Đậm đà, ăn với cơm nóng rất đưa cơm.',
      'Hút chân không kỹ, để tủ lạnh dùng dần rất tiện.',
      'Không bị mặn quá, mùi thơm tự nhiên.',
      'Mở gói ăn thử là biết hàng làm kỹ, không độn.',
    ],
    mixed: ['Ngon nhưng phần hơi ít so với giá.', 'Vị ổn, hơi mặn với trẻ nhỏ.'],
    bad: ['Phần nhận được ít hơn mình hình dung, giá lại cao.'],
  },
  crafts: {
    good: [
      'Hoàn thiện tỉ mỉ, cầm chắc tay, đúng chất làng nghề.',
      'Nhìn ngoài đẹp hơn trong hình, đóng hộp cẩn thận.',
      'Mua tặng tân gia, gia chủ rất thích.',
    ],
    mixed: ['Đẹp, nhưng hộp đựng chưa tương xứng.'],
    bad: ['Có vết xước nhỏ, mình hơi tiếc.'],
  },
};

export const VENDOR_REPLIES: Readonly<Record<ReviewTier, readonly string[]>> = {
  good: [
    'Cảm ơn {name} đã ủng hộ. Hợp tác xã mong được phục vụ mình lần sau ạ.',
    'Dạ cảm ơn {name}. Nghe nhà mình thích là bà con vui lắm ạ.',
    'Cảm ơn {name} đã dành thời gian đánh giá. Chúc gia đình mình nhiều sức khoẻ.',
    'Shop cảm ơn {name}. Lần tới cần tư vấn quy cách, mình cứ nhắn shop nhé.',
  ],
  mixed: [
    'Cảm ơn {name} đã góp ý. Shop ghi nhận và sẽ cải thiện ở đợt hàng sau ạ.',
    'Dạ shop xin tiếp thu. Bên em đang làm việc lại với khâu đóng gói và giao hàng.',
    'Cảm ơn góp ý của {name}. Lần sau mình nhắn trước, shop sẽ lưu ý riêng cho đơn của mình.',
  ],
  bad: [
    'Shop xin lỗi {name} vì trải nghiệm chưa tốt. Mình nhắn shop mã đơn để bên em kiểm tra và hỗ trợ ạ.',
    'Rất xin lỗi {name}. Bên em đã báo lại xưởng đóng gói và mong được hỗ trợ mình qua tin nhắn.',
  ],
};
