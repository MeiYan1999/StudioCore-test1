import {
  defaultWebsiteConfig,
  type WebsiteConfig,
} from "./config";
import {
  completePageBlocks,
  isCustomBlock,
  MAX_CUSTOM_BLOCKS,
  type DefaultBlockType,
  type PageBlock,
} from "./page-blocks";
import type { WebsiteStyleId } from "./styles";

export const TEMPLATE_CATEGORIES = [
  { id: "wedding", label: "Ảnh cưới, Áo dài & Bridal" },
  { id: "school-family", label: "Kỷ yếu & Gia đình" },
  { id: "creative-commerce", label: "Lookbook, F&B & Kiến trúc" },
  { id: "events-rental", label: "Sự kiện, Concert & Rental" },
] as const;

export type TemplateCategoryId = (typeof TEMPLATE_CATEGORIES)[number]["id"];

export type WebsiteTemplate = {
  id: string;
  name: string;
  industry: string;
  category: TemplateCategoryId;
  badge: string;
  description: string;
  styleId: WebsiteStyleId;
  blockCount: number;
  pageBlocks: PageBlock[];
  general: WebsiteConfig["general"];
  hero: WebsiteConfig["hero"];
  about: WebsiteConfig["about"];
  reviews: WebsiteConfig["reviews"];
  faq: WebsiteConfig["faq"];
  seo: WebsiteConfig["seo"];
  pricing: { packages: WebsiteConfig["pricing"]["packages"] };
};

type TemplateInput = Omit<WebsiteTemplate, "pageBlocks" | "blockCount" | "general"> & {
  pageBlocks: (DefaultBlockType | PageBlock)[];
};

function createTemplate(input: TemplateInput): WebsiteTemplate {
  const pageBlocks = input.pageBlocks.map((block) =>
    typeof block === "string"
      ? { id: block, type: block, enabled: true }
      : { ...block, id: `preset-${input.id}-${block.id}` },
  );
  return {
    ...input,
    pageBlocks,
    general: {
      studioName: input.name,
      slogan: input.hero.subtitle,
      city: "",
      announcement: { enabled: false, text: "" },
      floatingContact: true,
      logoUrl: "",
      customDomain: "",
    },
    blockCount: pageBlocks.length,
  };
}

function packages(
  names: [string, string, string],
  prices: [number, number, number],
  focus: string,
): WebsiteConfig["pricing"]["packages"] {
  return names.map((name, index) => ({
    name,
    price: prices[index],
    description: `${focus} phù hợp với nhu cầu của bạn.`,
    features: [
      `Thời lượng ${index === 0 ? "cơ bản" : index === 1 ? "linh hoạt" : "trọn buổi"}`,
      "Tư vấn concept trước ngày chụp",
      `Bàn giao bộ ảnh ${index === 2 ? "đầy đủ" : "đã chọn lọc"}`,
    ],
  }));
}

export const WEBSITE_TEMPLATES: WebsiteTemplate[] = [
  createTemplate({
    id: "wedding-classic",
    name: "Studio Ảnh Cưới Tinh Tế",
    industry: "ẢNH CƯỚI & PHÓNG SỰ",
    category: "wedding",
    badge: "Phổ biến nhất",
    description:
      "Lưu giữ khoảnh khắc chân thật bằng ánh sáng tự nhiên & cảm xúc điện ảnh.",
    styleId: "tinh-te",
    pageBlocks: [
      "hero",
      {
        id: "kit-stats", type: "custom_stats", enabled: true,
        data: {
          items: [
            { title: "01", subtitle: "Buổi trao đổi trước khi chụp" },
            { title: "02", subtitle: "Góc nhìn: chân dung & phóng sự" },
            { title: "Online", subtitle: "Album để cả hai cùng chọn ảnh" },
            { title: "Riêng tư", subtitle: "Chia sẻ với người thân qua link" },
          ],
        },
      },
      "portfolio",
      "pricing",
      "schedule",
      "testimonials",
      "about",
      "faq",
    ],
    hero: {
      title: "Lưu giữ những khoảnh khắc chân thật",
      subtitle:
        "Ánh sáng tự nhiên, cảm xúc điện ảnh và câu chuyện tình yêu mang dấu ấn riêng của hai bạn.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Studio đồng hành cùng hai bạn từ buổi trò chuyện đầu tiên đến khi hoàn thiện album. Chúng tôi ưu tiên sự thoải mái, những khoảnh khắc tự nhiên và cách kể chuyện chân thật.",
    },
    reviews: {
      items: [
        { name: "Minh Anh & Hoàng Nam", content: "Ekip rất tinh tế, bộ ảnh kể đúng câu chuyện của hai đứa và khiến gia đình mình xúc động.", rating: 5 },
        { name: "Thu Hà & Đức Anh", content: "Buổi chụp nhẹ nhàng, hướng dẫn tự nhiên và ảnh nhận được rất chỉn chu.", rating: 5 },
      ],
    },
    faq: {
      items: [
        { question: "Nên đặt lịch chụp trước ngày cưới bao lâu?", answer: "Bạn nên liên hệ trước 1–3 tháng để có thời gian chọn concept, địa điểm và lịch phù hợp." },
        { question: "Studio có hỗ trợ chọn địa điểm không?", answer: "Có. Ekip sẽ tư vấn địa điểm dựa trên phong cách, thời gian và câu chuyện của hai bạn." },
      ],
    },
    seo: { title: "Ảnh cưới & phóng sự tự nhiên", description: "Khám phá dịch vụ ảnh cưới và phóng sự cưới kể chuyện bằng cảm xúc chân thật." },
    pricing: { packages: packages(["Gói Thân Mật", "Gói Trọn Vẹn", "Gói Phóng Sự"], [8900000, 15900000, 23900000], "Chụp ảnh cưới") },
  }),
  createTemplate({
    id: "wedding-luxury",
    name: "Wedding Luxury Đen Vàng",
    industry: "CƯỚI CAO CẤP & DESTINATION",
    category: "wedding",
    badge: "Cao cấp",
    description:
      "Nghệ thuật kể chuyện tình yêu đẳng cấp tạp chí cho những lễ cưới riêng tư.",
    styleId: "hoang-gia",
    pageBlocks: [
      "hero",
      "portfolio",
      "videos",
      {
        id: "kit-cta", type: "custom_cta", enabled: true,
        data: {
          eyebrow: "Lên kế hoạch",
          heading: "Cùng chuẩn bị cho ngày cưới",
          body: "Chia sẻ địa điểm, ngày tổ chức và phong cách hai bạn yêu thích.",
          buttonLabel: "Trao đổi với đội ngũ",
          buttonHref: "#dat-lich",
        },
      },
      "pricing",
      "schedule",
      "testimonials",
      "about",
    ],
    hero: {
      title: "Một lễ cưới, một câu chuyện vượt thời gian",
      subtitle:
        "Nghệ thuật kể chuyện tinh tế dành cho những lễ cưới riêng tư và hành trình destination đáng nhớ.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Chúng tôi chăm chút từ ánh sáng, nhịp kể đến từng khung hình nhỏ để lưu lại vẻ đẹp của một ngày trọng đại. Mỗi bộ ảnh được thiết kế riêng, kín đáo và chỉn chu.",
    },
    reviews: {
      items: [
        { name: "Bảo Ngọc & Tuấn Kiệt", content: "Từng chi tiết của buổi lễ được ghi lại tinh tế, bộ ảnh đẹp như một tạp chí riêng.", rating: 5 },
        { name: "Linh Chi & Minh Quân", content: "Ekip làm việc chuyên nghiệp và kín đáo, gia đình rất hài lòng.", rating: 5 },
      ],
    },
    faq: {
      items: [
        { question: "Studio có nhận chụp destination wedding không?", answer: "Có. Ekip sẽ lên lịch trình, nhân sự và phương án di chuyển theo địa điểm tổ chức." },
        { question: "Có thể yêu cầu giữ kín hình ảnh không?", answer: "Bạn có thể trao đổi về quyền riêng tư và phạm vi sử dụng hình ảnh ngay khi đặt lịch." },
      ],
    },
    seo: { title: "Wedding Luxury & Destination", description: "Dịch vụ ảnh cưới cao cấp, phóng sự tinh tế và destination wedding riêng tư." },
    pricing: { packages: packages(["Private Ceremony", "Destination Story", "Signature Wedding"], [18900000, 32900000, 48900000], "Ảnh cưới cao cấp") },
  }),
  createTemplate({
    id: "prewedding-film",
    name: "Pre-wedding Film Đà Lạt",
    industry: "PRE-WEDDING & NGOẠI CẢNH",
    category: "wedding",
    badge: "Màu Film",
    description:
      "Chuyến đi thanh xuân hai người — ghi lại bằng tông màu film ấm áp vượt thời gian.",
    styleId: "mua-thu",
    pageBlocks: [
      "hero",
      "portfolio",
      {
        id: "kit-steps", type: "custom_steps", enabled: true,
        data: {
          heading: "Từ ý tưởng đến album",
          items: [
            { title: "Chọn câu chuyện", subtitle: "Xác định địa điểm, khung giờ và trang phục." },
            { title: "Chụp ngoại cảnh", subtitle: "Dành thời gian cho từng bối cảnh và ánh sáng." },
            { title: "Hoàn thiện", subtitle: "Chọn khung hình yêu thích để chỉnh màu." },
          ],
        },
      },
      "pricing",
      "schedule",
      "testimonials",
      "about",
      "faq",
    ],
    hero: {
      title: "Một chuyến đi, một thước phim của riêng hai người",
      subtitle:
        "Tông màu film ấm áp và những khoảnh khắc tự nhiên giữa thành phố sương mờ.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Mỗi chuyến chụp ngoại cảnh là một hành trình nhỏ. Ekip cùng hai bạn chọn bối cảnh, nhịp điệu và ánh sáng để tạo nên thước phim gần gũi, không gượng ép.",
    },
    reviews: {
      items: [
        { name: "Thảo Vy & Duy Khang", content: "Bộ ảnh có màu film rất đẹp, xem lại như được sống lại chuyến đi Đà Lạt của hai đứa.", rating: 5 },
        { name: "Trâm & Huy", content: "Ekip nhiệt tình, lịch trình vừa phải và bắt được nhiều khoảnh khắc tự nhiên.", rating: 5 },
      ],
    },
    faq: {
      items: [
        { question: "Thời tiết thay đổi có ảnh hưởng lịch chụp không?", answer: "Studio sẽ trao đổi phương án dự phòng và linh hoạt điều chỉnh lịch theo điều kiện thời tiết." },
        { question: "Gói chụp có bao gồm di chuyển không?", answer: "Chi phí di chuyển tùy địa điểm và sẽ được thống nhất rõ trong báo giá." },
      ],
    },
    seo: { title: "Pre-wedding film Đà Lạt", description: "Ảnh cưới ngoại cảnh và phim pre-wedding tông film ấm áp tại Đà Lạt." },
    pricing: { packages: packages(["Dạo Phố Sương", "Một Ngày Thanh Xuân", "Film Trọn Chuyến"], [9900000, 17900000, 26900000], "Pre-wedding ngoại cảnh") },
  }),
  createTemplate({
    id: "yearbook",
    name: "Chụp Kỷ Yếu Năng Động",
    industry: "KỶ YẾU LỚP & SINH VIÊN",
    category: "school-family",
    badge: "Nhận mặt AI",
    description:
      "Trọn thanh xuân rực rỡ — trả ảnh siêu tốc, tự tìm ảnh của mình bằng AI khuôn mặt!",
    styleId: "ky-yeu",
    pageBlocks: [
      "hero",
      {
        id: "kit-stats", type: "custom_stats", enabled: true,
        data: {
          items: [
            { title: "Cả lớp", subtitle: "Khung hình chung" },
            { title: "Nhóm bạn", subtitle: "Bộ ảnh theo nhóm" },
            { title: "Cá nhân", subtitle: "Chân dung riêng" },
            { title: "Online", subtitle: "Album chia sẻ cùng lớp" },
          ],
        },
      },
      "portfolio",
      "pricing",
      "schedule",
      "testimonials",
      "faq",
      "about",
    ],
    hero: {
      title: "Thanh xuân rực rỡ, lớp mình cùng lưu giữ",
      subtitle:
        "Buổi chụp nhiều tiếng cười, trả ảnh nhanh và giúp từng thành viên tìm lại khoảnh khắc của mình.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Ekip hỗ trợ lớp lên concept, chia nhóm, sắp xếp lịch trình và hướng dẫn tạo dáng để ai cũng có ảnh đẹp. Chúng tôi ưu tiên trải nghiệm vui vẻ và phối hợp rõ ràng với ban cán sự.",
    },
    reviews: {
      items: [
        { name: "Tập thể 12A1", content: "Quản lý lớp rất tốt, ảnh trả nhanh và cả lớp có nhiều khoảnh khắc vui.", rating: 5 },
        { name: "Lớp 12C3", content: "Concept đúng ý, ekip năng động và album nhận được rất chỉn chu.", rating: 5 },
      ],
    },
    faq: {
      items: [
        { question: "Lớp nên đặt lịch trước bao lâu?", answer: "Bạn nên đặt trước 3–4 tuần, đặc biệt vào mùa kỷ yếu để chọn được ngày phù hợp." },
        { question: "Studio có thể chụp lớp đông người không?", answer: "Có. Ekip sẽ trao đổi sĩ số và chuẩn bị lịch trình, nhân sự tương ứng." },
      ],
    },
    seo: { title: "Chụp ảnh kỷ yếu lớp và sinh viên", description: "Dịch vụ chụp kỷ yếu năng động, phối hợp lớp đông và bàn giao ảnh nhanh." },
    pricing: { packages: packages(["Gói Lớp Mình", "Gói Thanh Xuân", "Gói Kỷ Yếu Trọn Bộ"], [4500000, 6900000, 9900000], "Chụp ảnh kỷ yếu") },
  }),
  createTemplate({
    id: "baby-family",
    name: "Chụp Bé, Newborn & Gia Đình",
    industry: "BABY & FAMILY STUDIO",
    category: "school-family",
    badge: "Ấm áp",
    description:
      "Ghi lại từng năm tháng lớn khôn của bé trong không gian studio ấm áp, an toàn.",
    styleId: "baby-family",
    pageBlocks: ["hero", "portfolio", "pricing", "schedule", "testimonials", "faq", "about"],
    hero: {
      title: "Những năm tháng lớn khôn thật đáng nhớ",
      subtitle:
        "Không gian ấm áp, nhịp chụp nhẹ nhàng để bé được là chính mình bên gia đình.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Chúng tôi tôn trọng nhịp nghỉ và cảm xúc của bé. Ekip chuẩn bị không gian an toàn, hướng dẫn gia đình tương tác tự nhiên và ghi lại những khoảnh khắc thân thương.",
    },
    reviews: {
      items: [
        { name: "Gia đình bé Bông", content: "Bé vui vẻ suốt buổi chụp, ảnh rất tự nhiên và ông bà thích bộ album lắm.", rating: 5 },
        { name: "Gia đình chị Phương", content: "Ekip kiên nhẫn với các con và giúp cả nhà có một buổi chụp thật thoải mái.", rating: 5 },
      ],
    },
    faq: {
      items: [
        { question: "Bé sơ sinh có thể chụp vào thời điểm nào?", answer: "Gia đình nên trao đổi trước với studio để chọn thời điểm phù hợp với sức khỏe và lịch sinh hoạt của bé." },
        { question: "Studio có chuẩn bị đạo cụ không?", answer: "Ekip sẽ tư vấn đạo cụ và trang phục phù hợp theo độ tuổi, concept và nhu cầu của gia đình." },
      ],
    },
    seo: { title: "Chụp ảnh bé, newborn và gia đình", description: "Lưu lại những cột mốc đáng yêu của bé trong không gian chụp an toàn, ấm áp." },
    pricing: { packages: packages(["Bé Xinh", "Cả Nhà Bên Nhau", "Dấu Mốc Đầu Đời"], [1900000, 3200000, 4900000], "Ảnh bé và gia đình") },
  }),
  createTemplate({
    id: "fashion-lookbook",
    name: "Fashion Lookbook Editorial",
    industry: "THỜI TRANG & LOCAL BRAND",
    category: "creative-commerce",
    badge: "Menu dọc",
    description:
      "Visual sắc nét & ánh sáng chuẩn tạp chí giúp BST thời trang bán cháy hàng.",
    styleId: "fashion-lookbook",
    pageBlocks: ["hero", "portfolio", "pricing", "testimonials", "about"],
    hero: {
      title: "Đưa bộ sưu tập của bạn lên trang bìa",
      subtitle:
        "Hình ảnh thời trang sắc nét, ánh sáng có chủ đích và bố cục đậm chất editorial.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Studio đồng hành với local brand từ khâu moodboard, lựa chọn bối cảnh đến bộ ảnh bàn giao. Mỗi buổi chụp được thiết kế theo tinh thần của bộ sưu tập.",
    },
    reviews: {
      items: [{ name: "Linh · Local brand", content: "Ảnh lên màu chuẩn, đúng tinh thần bộ sưu tập và có thể dùng ngay cho chiến dịch.", rating: 5 }],
    },
    faq: {
      items: [{ question: "Studio có hỗ trợ stylist không?", answer: "Bạn có thể trao đổi nhu cầu stylist, người mẫu và bối cảnh để studio đề xuất ekip phù hợp." }],
    },
    seo: { title: "Chụp ảnh Fashion Lookbook", description: "Dịch vụ chụp lookbook editorial cho thời trang và local brand." },
    pricing: { packages: packages(["Lookbook Cơ Bản", "BST Editorial", "Campaign Trọn Gói"], [5900000, 10900000, 18900000], "Chụp lookbook") },
  }),
  createTemplate({
    id: "commercial-product",
    name: "Chụp Sản Phẩm, F&B & Doanh Nghiệp",
    industry: "COMMERCIAL & PRODUCT",
    category: "creative-commerce",
    badge: "Tối giản",
    description:
      "Hình ảnh thương mại chuẩn xác, nâng tầm giá trị sản phẩm & thương hiệu.",
    styleId: "toi-gian",
    pageBlocks: [
      "hero",
      "portfolio",
      {
        id: "kit-steps", type: "custom_steps", enabled: true,
        data: {
          heading: "Quy trình sản xuất hình ảnh",
          items: [
            { title: "Nhận brief", subtitle: "Xác định kênh sử dụng và danh sách sản phẩm." },
            { title: "Duyệt bố cục", subtitle: "Thống nhất ánh sáng, phông nền và đạo cụ." },
            { title: "Bàn giao", subtitle: "Xuất bộ ảnh theo kích thước đã thống nhất." },
          ],
        },
      },
      "pricing",
      "about",
      "faq",
    ],
    hero: {
      title: "Hình ảnh thương hiệu bắt đầu từ chi tiết",
      subtitle:
        "Sản phẩm được thể hiện rõ ràng, nhất quán và sẵn sàng cho nhiều kênh truyền thông.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Chúng tôi xây dựng quy trình chụp thương mại theo mục tiêu sử dụng, số lượng sản phẩm và nhận diện thương hiệu. Hình ảnh được kiểm tra kỹ trước khi bàn giao.",
    },
    reviews: {
      items: [{ name: "Thương hiệu Mộc", content: "Bộ ảnh gọn gàng, đúng màu sản phẩm và dễ ứng dụng trên các kênh bán hàng.", rating: 5 }],
    },
    faq: {
      items: [{ question: "Có thể chụp số lượng sản phẩm lớn không?", answer: "Có. Studio sẽ thống nhất danh sách, quy cách ánh sáng và tiến độ theo từng nhóm sản phẩm." }],
    },
    seo: { title: "Chụp ảnh sản phẩm và thương mại", description: "Ảnh sản phẩm chuyên nghiệp cho doanh nghiệp, thương hiệu và kênh bán hàng." },
    pricing: { packages: packages(["Sản Phẩm Cơ Bản", "Bộ Sưu Tập", "Thương Hiệu Trọn Gói"], [3900000, 7900000, 14900000], "Chụp ảnh thương mại") },
  }),
  createTemplate({
    id: "event-cinema",
    name: "Quay Chụp Sự Kiện & Gala",
    industry: "EVENT & MEDIA TEAM",
    category: "events-rental",
    badge: "Đêm & Gala",
    description:
      "Ghi hình sự kiện chuyên nghiệp — trả ảnh nóng PR ngay trong buổi lễ.",
    styleId: "event-gala",
    pageBlocks: ["hero", "videos", "portfolio", "pricing", "schedule", "about"],
    hero: {
      title: "Bắt trọn những khoảnh khắc quan trọng",
      subtitle:
        "Ekip ảnh và video sự kiện phối hợp nhịp nhàng, bàn giao nội dung kịp thời cho truyền thông.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Từ hội nghị, gala đến lễ ra mắt sản phẩm, ekip chuẩn bị shot list và phương án nhân sự rõ ràng để không bỏ lỡ những khoảnh khắc đáng nhớ.",
    },
    reviews: {
      items: [{ name: "Ban tổ chức Gala", content: "Ekip tác nghiệp chuyên nghiệp, ảnh sự kiện được gửi nhanh để truyền thông ngay trong đêm.", rating: 5 }],
    },
    faq: {
      items: [{ question: "Có thể nhận ảnh nhanh trong sự kiện không?", answer: "Có thể thống nhất trước số lượng ảnh chọn nhanh và thời điểm bàn giao phù hợp." }],
    },
    seo: { title: "Quay chụp sự kiện và gala", description: "Ekip media chuyên nghiệp cho sự kiện, hội nghị, gala và truyền thông doanh nghiệp." },
    pricing: { packages: packages(["Sự Kiện Gọn", "Gala Đầy Đủ", "Media Trọn Gói"], [4900000, 8900000, 15900000], "Quay chụp sự kiện") },
  }),
  createTemplate({
    id: "studio-space",
    name: "Cho Thuê Studio & Phim Trường",
    industry: "STUDIO SPACE & CONCEPT",
    category: "creative-commerce",
    badge: "Không gian",
    description:
      "Không gian ánh sáng tự nhiên & 6 góc concept thay đổi liên tục theo mùa.",
    styleId: "studio-concept",
    pageBlocks: ["hero", "portfolio", "pricing", "schedule", "faq", "about"],
    hero: {
      title: "Một không gian, nhiều câu chuyện sáng tạo",
      subtitle:
        "Khám phá các góc concept thay đổi theo mùa, ánh sáng tự nhiên và lịch đặt rõ ràng.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Studio được sắp xếp để ekip và khách hàng dễ dàng sử dụng, với thông tin từng góc chụp, tiện ích đi kèm và thời lượng thuê minh bạch.",
    },
    reviews: {
      items: [{ name: "Ekip Mây", content: "Không gian đẹp, ánh sáng dễ chụp và đội ngũ hỗ trợ nhanh khi cần đổi concept.", rating: 5 }],
    },
    faq: {
      items: [
        { question: "Có thể thuê theo giờ không?", answer: "Bạn có thể chọn khung giờ trống và trao đổi thời lượng phù hợp với lịch chụp." },
        { question: "Studio có hỗ trợ set up concept không?", answer: "Thông tin set up và tiện ích từng góc sẽ được tư vấn trước khi xác nhận lịch." },
      ],
    },
    seo: { title: "Cho thuê studio và phim trường", description: "Không gian chụp ảnh nhiều concept, ánh sáng tự nhiên và lịch thuê linh hoạt." },
    pricing: { packages: packages(["Góc Nắng Sớm", "Studio Nửa Ngày", "Phim Trường Trọn Buổi"], [500000, 1800000, 3200000], "Thuê studio") },
  }),
  createTemplate({
    id: "rental-house",
    name: "Rental House — Cho Thuê Thiết Bị",
    industry: "KHO MÁY ẢNH, LENS & ĐÈN",
    category: "events-rental",
    badge: "Đặt kiểu GrabFood",
    description:
      "Cho thuê Sony Cinema, Lens GM, Gimbal & Đèn quay — kiểm kho online, giao Grab 30 phút.",
    styleId: "rental-pro",
    pageBlocks: [
      "hero",
      {
        id: "kit-cta", type: "custom_cta", enabled: true,
        data: {
          heading: "Kiểm tra thiết bị cho ngày quay",
          body: "Cho chúng tôi biết lịch, máy đang dùng và phụ kiện bạn cần.",
          buttonLabel: "Gửi danh sách thiết bị",
          buttonHref: "#dat-lich",
        },
      },
      {
        id: "kit-stats", type: "custom_stats", enabled: true,
        data: {
          items: [
            { title: "Thân máy", subtitle: "Máy ảnh và máy quay" },
            { title: "Ống kính", subtitle: "Chọn tiêu cự theo cảnh quay" },
            { title: "Ánh sáng", subtitle: "Đèn và phụ kiện kiểm soát sáng" },
            { title: "Bộ kit", subtitle: "Thiết bị kết hợp theo dự án" },
          ],
        },
      },
      "pricing",
      "testimonials",
      "faq",
      "about",
    ],
    hero: {
      title: "Thiết bị sẵn sàng cho buổi quay tiếp theo",
      subtitle:
        "Tra cứu danh mục, kiểm tra ngày nhận thiết bị và gửi yêu cầu thuê ngay trên website.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Rental House chuẩn bị thiết bị được kiểm tra trước mỗi lượt thuê. Ekip hỗ trợ tư vấn combo máy, lens, đèn và phụ kiện theo dự án.",
    },
    reviews: {
      items: [{ name: "Production House 198", content: "Thiết bị sạch, đủ phụ kiện và nhận hàng đúng giờ cho lịch quay gấp.", rating: 5 }],
    },
    faq: {
      items: [
        { question: "Cần đặt cọc khi thuê thiết bị không?", answer: "Mức cọc và giấy tờ xác nhận sẽ được thông báo theo loại thiết bị trước khi bàn giao." },
        { question: "Có hỗ trợ giao nhận không?", answer: "Bạn có thể trao đổi địa điểm và thời gian giao nhận để studio kiểm tra khả năng hỗ trợ." },
      ],
    },
    seo: { title: "Rental House cho thuê máy ảnh và thiết bị", description: "Thuê máy ảnh, lens, gimbal, đèn quay và thiết bị sản xuất nội dung." },
    pricing: { packages: packages(["Combo Creator", "Combo Cinema", "Bộ Quay Trọn Gói"], [900000, 1900000, 3500000], "Thuê thiết bị") },
  }),
  createTemplate({
    id: "editorial-noir-wedding",
    name: "Phóng sự Editorial Noir",
    industry: "CƯỚI CAO CẤP & TẠP CHÍ",
    category: "wedding",
    badge: "Mới nhất",
    description:
      "Kể chuyện tình yêu bằng ánh sáng sâu, bố cục tạp chí và cảm xúc chân thực nhất.",
    styleId: "editorial-noir",
    pageBlocks: ["hero", "featured", "portfolio", "videos", "pricing", "schedule", "testimonials", "about", "faq"],
    hero: {
      title: "Những câu chuyện có chiều sâu và ánh sáng riêng",
      subtitle:
        "Bố cục tạp chí, ánh sáng giàu cảm xúc và tinh thần phóng sự chân thực.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Editorial Noir theo đuổi cách kể chuyện giàu chiều sâu, cân bằng giữa khoảnh khắc tự nhiên và ngôn ngữ hình ảnh có chủ đích. Mỗi album được hoàn thiện như một ấn phẩm riêng.",
    },
    reviews: {
      items: [{ name: "Yến Nhi & Quang Vũ", content: "Bộ ảnh có chiều sâu, cảm xúc chân thật và cách kể chuyện rất khác biệt.", rating: 5 }],
    },
    faq: {
      items: [
        { question: "Phong cách Editorial Noir phù hợp với lễ cưới nào?", answer: "Phong cách phù hợp với lễ cưới riêng tư, không gian có ánh sáng đặc trưng và cặp đôi yêu hình ảnh tạp chí." },
        { question: "Có thể điều chỉnh tông màu không?", answer: "Ekip sẽ trao đổi bảng màu và cách xử lý hình ảnh theo tinh thần buổi lễ." },
      ],
    },
    seo: { title: "Phóng sự cưới Editorial Noir", description: "Kể chuyện cưới bằng ánh sáng sâu, bố cục tạp chí và cảm xúc chân thực." },
    pricing: { packages: packages(["Noir Moments", "Editorial Story", "Signature Noir"], [12900000, 21900000, 32900000], "Phóng sự cưới") },
  }),
  createTemplate({
    id: "bridal-makeup",
    name: "Bridal & Áo Cưới Atelier",
    industry: "VÁY CƯỚI & MAKEUP CÔ DÂU",
    category: "wedding",
    badge: "Đẹp tinh tế",
    description:
      "Tôn vinh vẻ đẹp thanh lịch của cô dâu với những thiết kế váy cưới và layout trang điểm trong trẻo.",
    styleId: "pastel-hoa-dao",
    pageBlocks: ["hero", "featured", "portfolio", "pricing", "schedule", "testimonials", "about", "faq"],
    hero: {
      title: "Vẻ đẹp cô dâu trong ngày đáng nhớ",
      subtitle:
        "Váy cưới tinh tế, layout trang điểm trong trẻo và trải nghiệm được chăm chút riêng.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Atelier giúp cô dâu tìm được thiết kế và phong cách làm đẹp phù hợp với cá tính. Ekip tư vấn nhẹ nhàng, thử trang phục theo lịch hẹn và chăm chút từng chi tiết.",
    },
    reviews: {
      items: [{ name: "Cô dâu Ngọc Anh", content: "Váy vừa vặn, makeup trong trẻo và ekip luôn lắng nghe mong muốn của mình.", rating: 5 }],
    },
    faq: {
      items: [
        { question: "Có cần đặt lịch thử váy trước không?", answer: "Bạn nên đặt lịch để atelier chuẩn bị các thiết kế và khung giờ tư vấn phù hợp." },
        { question: "Có thể kết hợp makeup và chụp ảnh không?", answer: "Bạn có thể gửi nhu cầu để studio tư vấn các dịch vụ phù hợp trong cùng lịch trình." },
      ],
    },
    seo: { title: "Bridal Atelier, váy cưới và makeup cô dâu", description: "Thiết kế váy cưới, trang điểm cô dâu và tư vấn phong cách thanh lịch." },
    pricing: { packages: packages(["Cô Dâu Trong Trẻo", "Bridal Atelier", "Ngày Cưới Trọn Vẹn"], [3500000, 6900000, 11900000], "Dịch vụ cô dâu") },
  }),
  createTemplate({
    id: "food-fnb",
    name: "Food & Beverage Studio",
    industry: "CHỤP ẨM THỰC, NHÀ HÀNG & CAFE",
    category: "creative-commerce",
    badge: "F&B",
    description:
      "Biến từng món ăn và thức uống thành hình ảnh đánh thức vị giác ngay từ cái nhìn đầu tiên.",
    styleId: "fnb-culinary",
    pageBlocks: ["hero", "featured", "portfolio", "pricing", "testimonials", "about", "faq"],
    hero: {
      title: "Đánh thức vị giác qua từng khung hình",
      subtitle:
        "Ánh sáng, chất liệu và màu sắc giúp món ăn kể câu chuyện hấp dẫn hơn.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Studio xây dựng concept theo thực đơn, không gian và tinh thần thương hiệu. Từ ảnh món chủ đạo đến nội dung mạng xã hội, mỗi khung hình đều có mục đích sử dụng rõ ràng.",
    },
    reviews: {
      items: [{ name: "Tiệm Cà phê Mộc", content: "Ảnh món ăn rất thật, màu sắc đúng nhận diện và nội dung đăng mạng xã hội hiệu quả.", rating: 5 }],
    },
    faq: {
      items: [{ question: "Studio có chụp tại nhà hàng không?", answer: "Có. Ekip sẽ khảo sát không gian, ánh sáng và sắp xếp lịch chụp phù hợp với hoạt động kinh doanh." }],
    },
    seo: { title: "Chụp ảnh ẩm thực, nhà hàng và cafe", description: "Ảnh món ăn, thức uống và không gian F&B giàu cảm xúc, đúng nhận diện thương hiệu." },
    pricing: { packages: packages(["Menu Mới", "Hương Vị Thương Hiệu", "F&B Campaign"], [3900000, 7900000, 14900000], "Chụp ảnh ẩm thực") },
  }),
  createTemplate({
    id: "architecture-interior",
    name: "Kiến Trúc & Nội Thất",
    industry: "BẤT ĐỘNG SẢN, VILLA & HOMESTAY",
    category: "creative-commerce",
    badge: "Kiến trúc",
    description:
      "Ghi lại tỷ lệ không gian, vật liệu và ánh sáng kiến trúc chuẩn tạp chí quốc tế.",
    styleId: "betong-kien-truc",
    pageBlocks: ["hero", "featured", "portfolio", "pricing", "testimonials", "about"],
    hero: {
      title: "Không gian được kể bằng ánh sáng và tỷ lệ",
      subtitle:
        "Hình ảnh kiến trúc chỉn chu, thể hiện vật liệu, công năng và cảm xúc của nơi chốn.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Chúng tôi lên kế hoạch chụp theo hướng sáng, thời điểm trong ngày và mục tiêu truyền thông của dự án. Từng đường nét được xử lý cân đối để công trình giữ đúng tinh thần thiết kế.",
    },
    reviews: {
      items: [{ name: "Kiến trúc sư Thành", content: "Ảnh giữ được đúng tỷ lệ không gian, ánh sáng đẹp và vật liệu lên màu rất chuẩn.", rating: 5 }],
    },
    faq: {
      items: [{ question: "Có chụp villa và homestay đang vận hành không?", answer: "Có. Studio sẽ trao đổi lịch khảo sát và khung giờ ít ảnh hưởng đến khách lưu trú." }],
    },
    seo: { title: "Chụp ảnh kiến trúc và nội thất", description: "Ảnh công trình, villa và homestay thể hiện chính xác vật liệu, ánh sáng và không gian." },
    pricing: { packages: packages(["Căn Hộ Mẫu", "Villa & Homestay", "Dự Án Kiến Trúc"], [4500000, 8900000, 16900000], "Chụp kiến trúc") },
  }),
  createTemplate({
    id: "traditional-aodai",
    name: "Áo Dài & Lễ Gia Tiên",
    industry: "ÁO DÀI, ĂN HỎI & TRUYỀN THỐNG",
    category: "wedding",
    badge: "Truyền thống",
    description:
      "Gìn giữ nét đẹp trang trọng, ấm cúng và tinh hoa truyền thống Việt trong từng khung hình.",
    styleId: "ao-dai-co-dien",
    pageBlocks: ["hero", "featured", "portfolio", "pricing", "schedule", "testimonials", "about"],
    hero: {
      title: "Nét đẹp truyền thống trong ngày sum vầy",
      subtitle:
        "Áo dài, nghi lễ và những khoảnh khắc gia đình được lưu giữ trang trọng, gần gũi.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Ekip trân trọng từng nghi thức và không khí thân mật của ngày gia tiên, ăn hỏi. Chúng tôi chuẩn bị trước lịch trình để ghi lại đầy đủ mà vẫn giữ sự tự nhiên cho gia đình.",
    },
    reviews: {
      items: [{ name: "Gia đình chị Hạnh", content: "Ảnh rất ấm áp, ekip hiểu nghi lễ và không làm gián đoạn khoảnh khắc của gia đình.", rating: 5 }],
    },
    faq: {
      items: [
        { question: "Studio có chụp lễ gia tiên tại nhà không?", answer: "Có. Bạn có thể gửi lịch trình và địa chỉ để ekip chuẩn bị thời gian tác nghiệp." },
        { question: "Có hỗ trợ chụp áo dài ngoại cảnh?", answer: "Ekip có thể tư vấn địa điểm và thời gian phù hợp với bộ áo dài của bạn." },
      ],
    },
    seo: { title: "Ảnh áo dài, lễ gia tiên và ăn hỏi", description: "Ghi lại vẻ đẹp áo dài và nghi lễ gia đình Việt bằng hình ảnh trang trọng, tự nhiên." },
    pricing: { packages: packages(["Áo Dài Thân Thương", "Lễ Gia Tiên", "Trọn Ngày Sum Vầy"], [4900000, 8900000, 14900000], "Ảnh áo dài và lễ gia tiên") },
  }),
  createTemplate({
    id: "concert-music",
    name: "Concert & Show Media",
    industry: "ÂM NHẠC, BIỂU DIỄN & NIGHTLIFE",
    category: "events-rental",
    badge: "Sân khấu",
    description:
      "Bắt trọn năng lượng bùng nổ của ánh sáng sân khấu, nghệ sĩ và hàng nghìn khán giả.",
    styleId: "neon-stage",
    pageBlocks: ["hero", "featured", "portfolio", "videos", "pricing", "testimonials", "about"],
    hero: {
      title: "Năng lượng sân khấu trong từng khoảnh khắc",
      subtitle:
        "Ánh sáng, nghệ sĩ và khán giả cùng tạo nên những khung hình không thể lặp lại.",
      coverImageUrl: "",
    },
    about: {
      content:
        "Đội ngũ media chuẩn bị phương án vị trí, thiết bị và luồng tác nghiệp trước chương trình. Chúng tôi phối hợp với ban tổ chức để ghi lại cao trào mà vẫn đảm bảo an toàn sân khấu.",
    },
    reviews: {
      items: [{ name: "Ban tổ chức Live Night", content: "Ekip bắt khoảnh khắc sân khấu rất tốt, hình ảnh giàu năng lượng và bàn giao đúng hẹn.", rating: 5 }],
    },
    faq: {
      items: [
        { question: "Có thể quay nhiều góc sân khấu không?", answer: "Có. Số lượng máy quay và vị trí sẽ được đề xuất dựa trên quy mô chương trình." },
        { question: "Studio có bàn giao nội dung nhanh không?", answer: "Bạn có thể thống nhất ảnh chọn nhanh hoặc video ngắn để phục vụ truyền thông trong sự kiện." },
      ],
    },
    seo: { title: "Quay chụp concert và chương trình biểu diễn", description: "Ekip media ghi lại concert, show diễn và sự kiện âm nhạc nhiều năng lượng." },
    pricing: { packages: packages(["Live Session", "Concert Highlights", "Show Media Trọn Gói"], [6900000, 12900000, 22900000], "Quay chụp sân khấu") },
  }),
];

const legacyTemplateIds: Readonly<Record<string, string>> = {
  "wedding-photojournalism": "wedding-classic",
  "prewedding-dalat": "prewedding-film",
  "yearbook-ai": "yearbook",
  "baby-family-studio": "baby-family",
  "event-gala": "event-cinema",
  "concept-studio": "studio-space",
  "bridal-atelier": "bridal-makeup",
  "food-beverage": "food-fnb",
  "ao-dai-tradition": "traditional-aodai",
  "concert-show": "concert-music",
};

export function getWebsiteTemplate(templateId: string) {
  const id = Object.hasOwn(legacyTemplateIds, templateId)
    ? legacyTemplateIds[templateId]
    : templateId;
  return WEBSITE_TEMPLATES.find((item) => item.id === id);
}

export function applyWebsiteTemplate(
  current: WebsiteConfig,
  templateId: string,
  selectedTemplateId?: string | null,
): WebsiteConfig {
  const template = getWebsiteTemplate(templateId);
  if (!template || selectedTemplateId === template.id) {
    return current;
  }

  const customBlocks = current.pageBlocks.filter((block) => isCustomBlock(block.type));
  const remainingBlocks = new Map(customBlocks.map((block) => [block.id, block]));
  let remainingCustomSlots = MAX_CUSTOM_BLOCKS - customBlocks.length;
  const templateBlocks = template.pageBlocks.flatMap((block) => {
    if (!isCustomBlock(block.type)) return [block];
    const existing = remainingBlocks.get(block.id);
    if (existing) {
      remainingBlocks.delete(block.id);
      return [existing];
    }
    if (remainingCustomSlots <= 0) return [];
    remainingCustomSlots--;
    return [block];
  });

  const defaults = defaultWebsiteConfig();
  return {
    ...defaults,
    pageBlocks: completePageBlocks(structuredClone([...templateBlocks, ...remainingBlocks.values()])),
    general: {
      ...template.general,
      studioName: current.general.studioName || template.general.studioName,
      city: current.general.city,
      announcement: { ...current.general.announcement },
      floatingContact: current.general.floatingContact,
      logoUrl: current.general.logoUrl,
      customDomain: current.general.customDomain,
    },
    hero: { ...template.hero },
    about: { ...template.about },
    featuredAlbumIds: [...current.featuredAlbumIds],
    videos: { ...defaults.videos, items: [...defaults.videos.items] },
    pricing: {
      serviceIds: [...current.pricing.serviceIds],
      packages: template.pricing.packages.map((item) => ({
        ...item,
        features: [...item.features],
      })),
    },
    reviews: { items: template.reviews.items.map((item) => ({ ...item })) },
    contact: { ...current.contact, branches: current.contact.branches.map((item) => ({ ...item })) },
    schedule: { ...current.schedule, busyDates: [...current.schedule.busyDates] },
    vouchers: current.vouchers.map((item) => ({ ...item })),
    faq: { items: template.faq.items.map((item) => ({ ...item })) },
    blogPosts: [...current.blogPosts],
    seo: { ...template.seo },
    theme: {
      styleId: template.styleId,
      background: current.theme.background,
      menuLayout: current.theme.menuLayout,
    },
  };
}
