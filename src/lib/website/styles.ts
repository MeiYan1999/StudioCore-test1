export const STYLE_IDS = [
  "editorial-noir",
  "tinh-te",
  "lang-man",
  "mua-thu-da-lat",
  "vuon-xanh-botanical",
  "hoa-dao-han-quoc",
  "nang-bien-phu-quoc",
  "ao-dai-co-dien",
  "suong-som-thong-xanh",
  "trang-su-porcelain",
  "tap-chi-vogue",
  "hoang-gia-den-vang",
  "ngoc-trai-atelier",
  "paris-atelier",
  "vogue-noir",
  "champagne-silk",
  "milan-editorial",
  "velvet-burgundy",
  "dien-anh-cinema",
  "dem-sai-gon",
  "phong-su-den-trang",
  "su-kien-gala",
  "concert-neon",
  "golden-hour-film",
  "toi-gian-thuy-si",
  "kyoto-zen",
  "nordic-bac-au",
  "be-tong-kien-truc",
  "bao-tang-nghe-thuat",
  "muc-den-monochrome",
  "fashion-lookbook",
  "concept-studio",
  "kodak-portra-400",
  "fuji-classic-chrome",
  "dat-nung-terracotta",
  "baby-gia-dinh",
  "ky-yeu-nang-dong",
  "thuong-mai-agency",
  "rental-house-pro",
  "am-thuc-fb",
] as const;

export type WebsiteStyleId = (typeof STYLE_IDS)[number];

export const STYLE_GROUPS = [
  { id: "all", label: "Tất cả", count: 40 },
  { id: "wedding", label: "Cưới & Pre-wedding", count: 10 },
  { id: "editorial", label: "Tạp chí & Cao cấp", count: 8 },
  { id: "cinema", label: "Điện ảnh & Sự kiện", count: 6 },
  { id: "minimal", label: "Tối giản & Kiến trúc", count: 6 },
  { id: "film", label: "Film & Lookbook", count: 5 },
  { id: "family", label: "Gia đình, Kỷ yếu & Rental", count: 5 },
] as const;

export type WebsiteStyleGroupId = Exclude<
  (typeof STYLE_GROUPS)[number]["id"],
  "all"
>;

export type WebsiteHeroLayout =
  | "fullscreen"
  | "centered"
  | "split"
  | "exhibition"
  | "magazine"
  | "sidebar";

export type WebsiteFontName =
  | "Playfair Display"
  | "Cormorant Garamond"
  | "Be Vietnam Pro"
  | "DM Sans"
  | "Noto Serif";

export type WebsiteStyle = {
  id: WebsiteStyleId;
  name: string;
  tagline: string;
  group: WebsiteStyleGroupId;
  mode: "light" | "dark";
  heroLayout: WebsiteHeroLayout;
  palette: {
    bg: string;
    surface: string;
    fg: string;
    muted: string;
    accent: string;
  };
  fontPair: {
    heading: WebsiteFontName;
    body: WebsiteFontName;
  };
};

const editorial = {
  heading: "Playfair Display",
  body: "Be Vietnam Pro",
} as const;
const modern = {
  heading: "Be Vietnam Pro",
  body: "DM Sans",
} as const;
const classic = {
  heading: "Cormorant Garamond",
  body: "Be Vietnam Pro",
} as const;
const refined = {
  heading: "Noto Serif",
  body: "DM Sans",
} as const;

export const WEBSITE_STYLES = [
  {
    id: "editorial-noir",
    name: "Editorial Noir",
    tagline: "Than ấm & Đất nung · chuẩn tạp chí cưới cao cấp",
    group: "wedding",
    mode: "dark",
    heroLayout: "fullscreen",
    palette: { bg: "#181614", surface: "#25211e", fg: "#f5eee7", muted: "#c0b4aa", accent: "#b85d48" },
    fontPair: editorial,
  },
  {
    id: "tinh-te",
    name: "Tinh tế",
    tagline: "Kem ấm thanh lịch · hợp mọi studio cưới",
    group: "wedding",
    mode: "light",
    heroLayout: "fullscreen",
    palette: { bg: "#f8f4ed", surface: "#fffdf9", fg: "#302820", muted: "#847a70", accent: "#a65442" },
    fontPair: refined,
  },
  {
    id: "lang-man",
    name: "Lãng mạn",
    tagline: "Hồng phấn pastel · Hero căn giữa mơ mộng",
    group: "wedding",
    mode: "light",
    heroLayout: "centered",
    palette: { bg: "#fff6f5", surface: "#fffdfc", fg: "#49343a", muted: "#9a777f", accent: "#c77f91" },
    fontPair: classic,
  },
  {
    id: "mua-thu-da-lat",
    name: "Mùa thu Đà Lạt",
    tagline: "Tông cát film Kodak · Hero chia đôi 2 cột",
    group: "wedding",
    mode: "light",
    heroLayout: "split",
    palette: { bg: "#f5eee3", surface: "#fffaf2", fg: "#392d22", muted: "#897866", accent: "#ad7048" },
    fontPair: editorial,
  },
  {
    id: "vuon-xanh-botanical",
    name: "Vườn xanh Botanical",
    tagline: "Xanh lá dịu mắt · hợp tiệc cưới ngoài trời",
    group: "wedding",
    mode: "light",
    heroLayout: "exhibition",
    palette: { bg: "#f0f3eb", surface: "#fbfcf8", fg: "#26352c", muted: "#748275", accent: "#587b61" },
    fontPair: classic,
  },
  {
    id: "hoa-dao-han-quoc",
    name: "Hoa Đào Hàn Quốc",
    tagline: "Hồng đào trong trẻo · hợp Studio cưới phong cách Hàn",
    group: "wedding",
    mode: "light",
    heroLayout: "magazine",
    palette: { bg: "#fff7f6", surface: "#fffdfc", fg: "#4a3538", muted: "#9d7e7d", accent: "#d68d96" },
    fontPair: refined,
  },
  {
    id: "nang-bien-phu-quoc",
    name: "Nắng Biển Phú Quốc",
    tagline: "Xanh biển & Cát trắng · Destination Wedding Resort",
    group: "wedding",
    mode: "light",
    heroLayout: "fullscreen",
    palette: { bg: "#eef6f4", surface: "#fbfffd", fg: "#193c42", muted: "#678388", accent: "#327e8b" },
    fontPair: editorial,
  },
  {
    id: "ao-dai-co-dien",
    name: "Áo Dài Cổ Điển",
    tagline: "Đỏ son & Giấy dó · lễ Gia tiên, ăn hỏi truyền thống",
    group: "wedding",
    mode: "light",
    heroLayout: "exhibition",
    palette: { bg: "#f3e9d7", surface: "#fff8e8", fg: "#4a241d", muted: "#967a67", accent: "#a62e2a" },
    fontPair: classic,
  },
  {
    id: "suong-som-thong-xanh",
    name: "Sương Sớm Thông Xanh",
    tagline: "Xanh rêu trầm & Kem mây · Pre-wedding lãng đãng",
    group: "wedding",
    mode: "light",
    heroLayout: "sidebar",
    palette: { bg: "#e9eee8", surface: "#f8f8f1", fg: "#26372f", muted: "#708075", accent: "#456858" },
    fontPair: editorial,
  },
  {
    id: "trang-su-porcelain",
    name: "Trắng Sứ Porcelain",
    tagline: "Trắng sứ tinh khôi · Khung tạp chí 2 ảnh sang sạch",
    group: "wedding",
    mode: "light",
    heroLayout: "magazine",
    palette: { bg: "#f4f5f4", surface: "#ffffff", fg: "#222625", muted: "#858b88", accent: "#738985" },
    fontPair: refined,
  },
  {
    id: "tap-chi-vogue",
    name: "Tạp chí Vogue",
    tagline: "Góc vuông sắc nét · Hero tạp chí 2 ảnh song song",
    group: "editorial",
    mode: "light",
    heroLayout: "magazine",
    palette: { bg: "#f3f2ef", surface: "#ffffff", fg: "#1a1a19", muted: "#77756f", accent: "#9f292d" },
    fontPair: editorial,
  },
  {
    id: "hoang-gia-den-vang",
    name: "Hoàng gia Đen Vàng",
    tagline: "Đen nhung & vàng champagne · Wedding Luxury",
    group: "editorial",
    mode: "dark",
    heroLayout: "centered",
    palette: { bg: "#11100f", surface: "#1d1a17", fg: "#f6eddb", muted: "#b5a98f", accent: "#c5a35b" },
    fontPair: classic,
  },
  {
    id: "ngoc-trai-atelier",
    name: "Ngọc trai Atelier",
    tagline: "Trắng ngà · Menu dọc trái kiểu phòng triển lãm",
    group: "editorial",
    mode: "light",
    heroLayout: "sidebar",
    palette: { bg: "#f5f1e9", surface: "#fffcf6", fg: "#302e2a", muted: "#898477", accent: "#aa9470" },
    fontPair: classic,
  },
  {
    id: "paris-atelier",
    name: "Paris Atelier",
    tagline: "Be Pháp & Nâu Espresso · Khung triển lãm tinh xảo",
    group: "editorial",
    mode: "light",
    heroLayout: "exhibition",
    palette: { bg: "#eee6da", surface: "#fffaf3", fg: "#392d26", muted: "#83766a", accent: "#78533f" },
    fontPair: editorial,
  },
  {
    id: "vogue-noir",
    name: "Vogue Noir",
    tagline: "Đen tuyền tương phản cao · Chữ in hoa sắc lẹm",
    group: "editorial",
    mode: "dark",
    heroLayout: "sidebar",
    palette: { bg: "#090909", surface: "#171717", fg: "#f7f7f7", muted: "#aaa9a6", accent: "#e0d2b4" },
    fontPair: modern,
  },
  {
    id: "champagne-silk",
    name: "Champagne Silk",
    tagline: "Vàng sâm panh sáng nhẹ · hợp Bridal & Áo cưới",
    group: "editorial",
    mode: "light",
    heroLayout: "centered",
    palette: { bg: "#faf4e6", surface: "#fffdf7", fg: "#41362a", muted: "#94836e", accent: "#b4945d" },
    fontPair: classic,
  },
  {
    id: "milan-editorial",
    name: "Milan Editorial",
    tagline: "Xám đá & Đen mực · Tạp chí thời trang Ý",
    group: "editorial",
    mode: "light",
    heroLayout: "split",
    palette: { bg: "#ececea", surface: "#fbfbfa", fg: "#202120", muted: "#777a79", accent: "#4d5558" },
    fontPair: modern,
  },
  {
    id: "velvet-burgundy",
    name: "Velvet Burgundy",
    tagline: "Đỏ nhung rượu vang · Sang trọng cho Tiệc tối & Bridal",
    group: "editorial",
    mode: "dark",
    heroLayout: "exhibition",
    palette: { bg: "#211317", surface: "#301b22", fg: "#f7ece9", muted: "#c0a5a4", accent: "#a44d5d" },
    fontPair: editorial,
  },
  {
    id: "dien-anh-cinema",
    name: "Điện ảnh Cinema",
    tagline: "Nền đen kịch tính · khung hình 16:10 chuẩn phim",
    group: "cinema",
    mode: "dark",
    heroLayout: "fullscreen",
    palette: { bg: "#101111", surface: "#1d1f1e", fg: "#f2f1ec", muted: "#a4a6a2", accent: "#c28a42" },
    fontPair: modern,
  },
  {
    id: "dem-sai-gon",
    name: "Đêm Sài Gòn",
    tagline: "Xanh đêm sâu · hợp sự kiện, tiệc tối & quay phim",
    group: "cinema",
    mode: "dark",
    heroLayout: "fullscreen",
    palette: { bg: "#101926", surface: "#182536", fg: "#edf3f9", muted: "#9aabba", accent: "#50a6bb" },
    fontPair: modern,
  },
  {
    id: "phong-su-den-trang",
    name: "Phóng sự Đen Trắng",
    tagline: "Đen than sắc cạnh · Menu dọc tôn cảm xúc ảnh",
    group: "cinema",
    mode: "dark",
    heroLayout: "sidebar",
    palette: { bg: "#151515", surface: "#222222", fg: "#f1f1ef", muted: "#a6a6a2", accent: "#d5d5d0" },
    fontPair: editorial,
  },
  {
    id: "su-kien-gala",
    name: "Sự kiện & Gala",
    tagline: "Đỏ rượu & Đen sâu · hợp Hội nghị, Gala & Media",
    group: "cinema",
    mode: "dark",
    heroLayout: "fullscreen",
    palette: { bg: "#1a1012", surface: "#28191d", fg: "#f7eded", muted: "#b7a3a4", accent: "#a43d4b" },
    fontPair: modern,
  },
  {
    id: "concert-neon",
    name: "Concert & Neon",
    tagline: "Đen sâu & Tím điện · hợp Show diễn, DJ & Event trẻ",
    group: "cinema",
    mode: "dark",
    heroLayout: "centered",
    palette: { bg: "#11101a", surface: "#1d1a2b", fg: "#f6f1ff", muted: "#aca4c3", accent: "#a96aff" },
    fontPair: modern,
  },
  {
    id: "golden-hour-film",
    name: "Golden Hour Film",
    tagline: "Hổ phách & Đen ấm · hợp Quay phim cưới & MV",
    group: "cinema",
    mode: "dark",
    heroLayout: "centered",
    palette: { bg: "#211812", surface: "#302219", fg: "#fff1df", muted: "#c5a98a", accent: "#d68d41" },
    fontPair: editorial,
  },
  {
    id: "toi-gian-thuy-si",
    name: "Tối giản Thụy Sĩ",
    tagline: "Trắng tinh · lưới vuông gọn cho Lookbook & sản phẩm",
    group: "minimal",
    mode: "light",
    heroLayout: "fullscreen",
    palette: { bg: "#ffffff", surface: "#f6f6f4", fg: "#111111", muted: "#737373", accent: "#e5383b" },
    fontPair: modern,
  },
  {
    id: "kyoto-zen",
    name: "Kyoto Zen",
    tagline: "Giấy Washi & Xanh trà · Tối giản kiểu Nhật tĩnh lặng",
    group: "minimal",
    mode: "light",
    heroLayout: "sidebar",
    palette: { bg: "#f2efe5", surface: "#fbf8ef", fg: "#31372e", muted: "#7d8274", accent: "#667c55" },
    fontPair: refined,
  },
  {
    id: "nordic-bac-au",
    name: "Nordic Bắc Âu",
    tagline: "Xanh xám sương lạnh · Sạch sẽ cho Kiến trúc & Nội thất",
    group: "minimal",
    mode: "light",
    heroLayout: "split",
    palette: { bg: "#eef2f2", surface: "#fbfcfc", fg: "#283638", muted: "#7d8d90", accent: "#63838a" },
    fontPair: modern,
  },
  {
    id: "be-tong-kien-truc",
    name: "Bê tông Kiến trúc",
    tagline: "Xám xi măng & Góc vuông · Chuyên chụp Công trình & Villa",
    group: "minimal",
    mode: "light",
    heroLayout: "fullscreen",
    palette: { bg: "#e9e9e7", surface: "#f7f7f5", fg: "#292a29", muted: "#777a77", accent: "#585c5a" },
    fontPair: modern,
  },
  {
    id: "bao-tang-nghe-thuat",
    name: "Bảo tàng Nghệ thuật",
    tagline: "Nền trắng phòng tranh · Menu dọc trái trưng bày tác phẩm",
    group: "minimal",
    mode: "light",
    heroLayout: "sidebar",
    palette: { bg: "#f5f4f1", surface: "#ffffff", fg: "#252421", muted: "#817e76", accent: "#83744e" },
    fontPair: editorial,
  },
  {
    id: "muc-den-monochrome",
    name: "Mực Đen Monochrome",
    tagline: "Trắng đen tuyệt đối · Tập trung 100% vào ánh sáng ảnh",
    group: "minimal",
    mode: "dark",
    heroLayout: "split",
    palette: { bg: "#090909", surface: "#181818", fg: "#f6f6f5", muted: "#a4a4a2", accent: "#d6d6d2" },
    fontPair: modern,
  },
  {
    id: "fashion-lookbook",
    name: "Fashion Lookbook",
    tagline: "Xám lạnh cao cấp · góc vuông chuẩn thời trang",
    group: "film",
    mode: "light",
    heroLayout: "centered",
    palette: { bg: "#eceeef", surface: "#fafbfc", fg: "#22272b", muted: "#768087", accent: "#415768" },
    fontPair: editorial,
  },
  {
    id: "concept-studio",
    name: "Concept Studio",
    tagline: "Tím khói nghệ thuật · hợp Phim trường & Chụp chân dung",
    group: "film",
    mode: "light",
    heroLayout: "sidebar",
    palette: { bg: "#f1edf4", surface: "#fcfaff", fg: "#352e3d", muted: "#84788f", accent: "#80628e" },
    fontPair: classic,
  },
  {
    id: "kodak-portra-400",
    name: "Kodak Portra 400",
    tagline: "Màu film ấm hoài cổ · hợp Chụp film & Chân dung nghệ thuật",
    group: "film",
    mode: "light",
    heroLayout: "magazine",
    palette: { bg: "#f4eadb", surface: "#fff8ec", fg: "#3d2d21", muted: "#8c7460", accent: "#b86e43" },
    fontPair: classic,
  },
  {
    id: "fuji-classic-chrome",
    name: "Fuji Classic Chrome",
    tagline: "Xanh teal trầm & Kem xám · Chất ảnh đường phố & Lifestyle",
    group: "film",
    mode: "light",
    heroLayout: "exhibition",
    palette: { bg: "#e9efed", surface: "#f9fbf8", fg: "#283b3c", muted: "#718582", accent: "#467b78" },
    fontPair: modern,
  },
  {
    id: "dat-nung-terracotta",
    name: "Đất Nung Terracotta",
    tagline: "Cam đất Địa Trung Hải · hợp Local Brand, Gốm & Boho",
    group: "film",
    mode: "light",
    heroLayout: "centered",
    palette: { bg: "#f5e9df", surface: "#fff8f1", fg: "#482d24", muted: "#967366", accent: "#bc6747" },
    fontPair: editorial,
  },
  {
    id: "baby-gia-dinh",
    name: "Baby & Gia đình",
    tagline: "Kem sữa ấm áp · dịu dàng cho Newborn & Family",
    group: "family",
    mode: "light",
    heroLayout: "split",
    palette: { bg: "#f9f2e8", surface: "#fffdf7", fg: "#44372e", muted: "#928273", accent: "#c18a66" },
    fontPair: classic,
  },
  {
    id: "ky-yeu-nang-dong",
    name: "Kỷ yếu Năng động",
    tagline: "Xanh dương tươi sáng · hợp chụp Kỷ yếu & Sinh viên",
    group: "family",
    mode: "light",
    heroLayout: "split",
    palette: { bg: "#edf5fc", surface: "#ffffff", fg: "#18344b", muted: "#678299", accent: "#347ab2" },
    fontPair: modern,
  },
  {
    id: "thuong-mai-agency",
    name: "Thương mại & Agency",
    tagline: "Mạnh mẽ hiện đại · hợp Production House & Chụp sản phẩm",
    group: "family",
    mode: "light",
    heroLayout: "split",
    palette: { bg: "#f1f2f1", surface: "#ffffff", fg: "#252929", muted: "#727978", accent: "#3e6863" },
    fontPair: modern,
  },
  {
    id: "rental-house-pro",
    name: "Rental House Pro",
    tagline: "Đen Carbon & Cam · chuyên nghiệp cho Tiệm cho thuê máy",
    group: "family",
    mode: "dark",
    heroLayout: "magazine",
    palette: { bg: "#17191b", surface: "#232629", fg: "#f4f2ed", muted: "#a4a7a8", accent: "#ef8139" },
    fontPair: modern,
  },
  {
    id: "am-thuc-fb",
    name: "Ẩm thực & F&B",
    tagline: "Nâu Espresso & Vàng mật ong · Chụp Món ăn, Quán cà phê",
    group: "family",
    mode: "dark",
    heroLayout: "magazine",
    palette: { bg: "#211813", surface: "#30231a", fg: "#fff2df", muted: "#c2a989", accent: "#d3983f" },
    fontPair: editorial,
  },
] as const satisfies readonly WebsiteStyle[];

export function getWebsiteStyle(styleId: string): WebsiteStyle {
  return (
    WEBSITE_STYLES.find((style) => style.id === styleId) ??
    WEBSITE_STYLES.find((style) => style.id === "tinh-te")!
  );
}
