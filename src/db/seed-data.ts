// Seed data for scripts/seed.ts (the storefront's original fake catalog, now loaded into Postgres).
// Plain data, no imports: plain Node runs this file.

type Color = { name: string; hex: string; image?: string };
type SeedProduct = {
  slug: string;
  name: string;
  category: string;
  priceMnt: number;
  compareAtMnt?: number;
  rating: number;
  reviewCount: number;
  image: string;
  gallery: string[];
  video?: string;
  colors?: Color[];
  sizes?: string[];
  soldOutSizes?: string[];
  stock: number;
  isNew?: boolean;
  description: string;
  highlights: string[];
  specs: [string, string][];
};
type Status = "pending" | "paid" | "processing" | "shipped" | "delivered" | "cancelled" | "refunded" | "partially_refunded";
type SeedOrder = {
  id: string;
  number: string;
  date: string;
  status: Status;
  items: { slug: string; name: string; image: string; options?: string; unitPriceMnt: number; qty: number }[];
  subtotalMnt: number;
  shippingMnt: number;
  taxMnt: number;
  discountMnt: number;
  totalMnt: number;
  refundedMnt: number;
  carrier?: string;
  trackingNumber?: string;
  events: { status: Status; at: string; note?: string }[];
};

// Product videos live in ImageKit (uploaded there; played via adaptive streaming).
const VIDEOS = `${process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT}/maison/products`;

export const categories = [
  { slug: "living", name: "Зочны өрөө", image: "/images/cat-living.jpg", blurb: "Өдөр бүр амьдардаг өрөөндөө зориулсан зөөлөн хэлбэртэй тавилга." },
  { slug: "lighting", name: "Гэрэлтүүлэг", image: "/images/cat-lighting.jpg", blurb: "Маалинга, чулуу, цаасан бүрхүүлтэй дулаан, намуухан гэрэл." },
  { slug: "ceramics", name: "Керамик", image: "/images/cat-ceramics.jpg", blurb: "Ширээ, тавиурт зориулсан гар аргаар хийсэн шавар эдлэл." },
  { slug: "textiles", name: "Нэхмэл эдлэл", image: "/images/cat-textiles.jpg", blurb: "Өрөө бүрийг зөөлрүүлэх ноос, маалинга, хөвөн даавуун эдлэл." },
  { slug: "knitwear", name: "Сүлжмэл", image: "/images/cat-knitwear.jpg", blurb: "Олон жил өмсөх мериносын ноос, ноолуур, ноосон сүлжмэл." },
  { slug: "accessories", name: "Дагалдах хэрэгсэл", image: "/images/cat-accessories.jpg", blurb: "Өдөр тутамд зориулсан чанартай, энгийн эд зүйлс." },
];


const SHIPPING_SPEC: [string, string] = ["Хүргэлт", "₮300,000-аас дээш бол Улаанбаатарт үнэгүй · 1–2 хоног"];

export const products: SeedProduct[] = [
  {
    slug: "arc-walnut-side-table",
    name: "Arc хушган модон хажуу ширээ",
    category: "living",
    priceMnt: 1190000,
    compareAtMnt: 1470000,
    rating: 4.8,
    reviewCount: 64,
    image: "/images/p-arc-side-table.jpg",
    gallery: ["/images/p-arc-side-table.jpg", "/images/l-arc-walnut-side-table.jpg"],
    video: `${VIDEOS}/arc-walnut-side-table.mp4`,
    stock: 14,
    description:
      "Америк хушга модны нэг хэсгээс эргүүлж хийсэн Arc хажуу ширээ нь элсэн цаг хэлбэрийн зөөлөн хөлтэй, аль ч талаас нь харсан гоё харагдана. Буйдан эсвэл ном унших сандлын хажууд тавихад тохирох хэмжээтэй, гэрэл, ном, халуун ундаа тавих зайтай.",
    highlights: ["Америк хушга модоор эргүүлж хийсэн", "Гараар түрхсэн байгалийн тосон өнгөлгөө", "Бүрэн угсарсан байдлаар хүргэнэ"],
    specs: [
      ["Материал", "Америк хушга, байгалийн тосон өнгөлгөө"],
      ["Хэмжээ", "Ø 45 × Ө 52 см"],
      ["Жин", "9.5 кг"],
      ["Арчилгаа", "Зөөлөн, хуурай даавуугаар арчина. Жил бүр тос түрхэнэ."],
      ["Үйлдвэрлэсэн", "Португалд хийсэн"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "pleated-linen-table-lamp",
    name: "Хуниастай маалинган ширээний гэрэл",
    category: "lighting",
    priceMnt: 522000,
    rating: 4.9,
    reviewCount: 112,
    image: "/images/p-pleated-lamp.jpg",
    gallery: ["/images/p-pleated-lamp.jpg", "/images/l-pleated-linen-table-lamp.jpg"],
    video: `${VIDEOS}/pleated-linen-table-lamp.mp4`,
    stock: 4,
    description:
      "Гараар хуниасласан зааны ясан өнгийн маалинган бүрхүүл, судалтай шавар суурьтай. Асаахад маалинга нь зөөлөн хув шиг гэрэлтэж, дулаан гэрэл цацруулна. Оффист бус, орой тухлахад зориулсан.",
    highlights: ["Гараар хуниасласан Бельги маалинган бүрхүүл", "Гараар паалантсан судалтай шавар суурь", "Гэрэл тохируулах боломжтой, 2700K дулаан чийдэн дагалдана"],
    specs: [
      ["Материал", "Шавар суурь, маалинган бүрхүүл"],
      ["Хэмжээ", "Ø 36 × Ө 54 см"],
      ["Чийдэн", "E26, 8W LED, 2700K (дагалдана)"],
      ["Утас", "Гэрэл тохируулагчтай 2 м даавуун утас"],
      ["Үйлдвэрлэсэн", "Португалд хийсэн"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "dune-stoneware-vase",
    name: "Dune шавран ваар",
    category: "ceramics",
    priceMnt: 238000,
    rating: 4.7,
    reviewCount: 88,
    image: "/images/p-dune-vase.jpg",
    gallery: ["/images/p-dune-vase.jpg", "/images/l-dune-stoneware-vase.jpg"],
    video: `${VIDEOS}/dune-stoneware-vase.mp4`,
    stock: 32,
    description:
      "Зөөлөн цэгтэй, элсэн өнгийн царцсан паалантай өндөр, нарийхан ваар. Дангаараа ч гоё, ганц хатаасан цэцэгтэй бол бүр ч гоё.",
    highlights: ["Ваарны дугуй дээр хийсэн тул нэг бүр нь өвөрмөц", "Цэгтэй царцсан элсэн паалан", "Дотор тал нь ус алддаггүй паалантай"],
    specs: [
      ["Материал", "Шавар эдлэл"],
      ["Хэмжээ", "Ø 9 × Ө 34 см"],
      ["Арчилгаа", "Зөвхөн гараар угаана"],
      ["Үйлдвэрлэсэн", "Португалд хийсэн"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "merino-crew-sweater",
    name: "Мериносын дугуй захтай цамц",
    category: "knitwear",
    priceMnt: 343000,
    compareAtMnt: 448000,
    rating: 4.9,
    reviewCount: 203,
    image: "/images/p-merino-crew.jpg",
    gallery: ["/images/p-merino-crew.jpg", "/images/l-merino-crew-sweater.jpg"],
    video: `${VIDEOS}/merino-crew-sweater.mp4`,
    colors: [
      { name: "Овъёос", hex: "#d8ccbb", image: "/images/p-merino-crew.jpg" },
      { name: "Нүүрсэн саарал", hex: "#4a4744", image: "/images/p-merino-crew-charcoal.jpg" },
    ],
    sizes: ["XS", "S", "M", "L", "XL"],
    soldOutSizes: ["XL"],
    stock: 41,
    description:
      "Нарийн мериносын ноосон өдөр тутмын дугуй захтай цамц: давхарлаж өмсөхөд хөнгөн, дангаар өмсөхөд дулаан. Сул загвартай, ханцуй ба энгэр нь нямбай судалтай.",
    highlights: ["100% нарийн мериносын ноос, 17.5 микрон", "Сул загвар: нягт таарахыг хүсвэл нэг размер бага авна", "Угаалгын машинд ноосны горимоор угааж болно"],
    specs: [
      ["Материал", "100% нарийн мериносын ноос"],
      ["Загвар", "Сул. Загвар өмсөгч 178 см, S хэмжээ өмссөн."],
      ["Арчилгаа", "Хүйтэн усаар, ноосны горимоор угаана. Дэлгэж хатаана."],
      ["Үйлдвэрлэсэн", "Италид сүлжсэн"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "cove-boucle-lounge-chair",
    name: "Cove буклэ амралтын сандал",
    category: "living",
    priceMnt: 4515000,
    rating: 4.8,
    reviewCount: 37,
    image: "/images/cat-living.jpg",
    gallery: ["/images/cat-living.jpg", "/images/l-cove-boucle-lounge-chair.jpg"],
    stock: 6,
    isNew: true,
    description:
      "Цөцгий өнгийн буклэ бүрээстэй, царс модон хөлтэй гүн, тухтай амралтын сандал. Дугуй түшлэг нь том түшлэгтэй сандал шиг овор ихгүйгээр таныг тэврэн тухлуулна.",
    highlights: ["Ноос холимог буклэ бүрээс", "Царс модон хөл", "Суудаггүй, уян хөөсөн суудал"],
    specs: [
      ["Материал", "Ноос холимог буклэ, царс мод, уян хөөс"],
      ["Хэмжээ", "Ө 78 × Г 80 × Өн 74 см · Суудал 42 см"],
      ["Арчилгаа", "Зөөлөн тоос сорогчоор цэвэрлэнэ. Толбыг зөөлөн савангаар арилгана."],
      ["Үйлдвэрлэсэн", "Португалд хийсэн"],
      ["Хүргэлт", "2–3 долоо хоногт угсралттай хүргэнэ"],
    ],
  },
  {
    slug: "travertine-dome-lamp",
    name: "Травертин бөмбөгөр гэрэл",
    category: "lighting",
    priceMnt: 1012000,
    rating: 4.6,
    reviewCount: 45,
    image: "/images/cat-lighting.jpg",
    gallery: ["/images/cat-lighting.jpg", "/images/l-travertine-dome-lamp.jpg"],
    stock: 9,
    isNew: true,
    description:
      "Өнгөлсөн травертин чулуун багана, зөөлөн маалинган бөмбөгөр бүрхүүлтэй. Суурь бүрийг нэг чулуунаас зүсдэг тул хээ нь давтагдашгүй.",
    highlights: ["Өнгөлсөн Итали травертин суурь", "Маалинган бөмбөгөр бүрхүүл", "Гэрэл тохируулах боломжтой, 2700K дулаан чийдэн дагалдана"],
    specs: [
      ["Материал", "Травертин, маалинга, гууль эд анги"],
      ["Хэмжээ", "Ø 38 × Ө 48 см"],
      ["Чийдэн", "E26, 8W LED, 2700K (дагалдана)"],
      ["Үйлдвэрлэсэн", "Италид хийсэн"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "terra-vase-trio",
    name: "Terra ваарны гурвал",
    category: "ceramics",
    priceMnt: 434000,
    rating: 4.8,
    reviewCount: 59,
    image: "/images/cat-ceramics.jpg",
    gallery: ["/images/cat-ceramics.jpg", "/images/l-terra-vase-trio.jpg"],
    stock: 18,
    description:
      "Цөцгий, цэгтэй элсэн, терракота өнгийн гараар хийсэн гурван ваар. Хамт байрлуулах эсвэл тавиурт тусад нь тавьж болно.",
    highlights: ["Гурван өөр өндөртэй гурвал", "Царцсан ба торгомсог паалан", "Дотор тал нь ус алддаггүй паалантай"],
    specs: [
      ["Материал", "Шавар эдлэл"],
      ["Хэмжээ", "Өндөр 16, 24, 30 см"],
      ["Арчилгаа", "Зөвхөн гараар угаана"],
      ["Үйлдвэрлэсэн", "Португалд хийсэн"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "waffle-wool-throw",
    name: "Вафли хээтэй ноосон нөмрөг",
    category: "textiles",
    priceMnt: 336000,
    rating: 4.9,
    reviewCount: 140,
    image: "/images/cat-textiles.jpg",
    gallery: ["/images/cat-textiles.jpg", "/images/l-waffle-wool-throw.jpg"],
    colors: [{ name: "Цайвар шаргал", hex: "#d9cdb9" }],
    stock: 27,
    description:
      "Зөөлөн хурганы ноосон, гүн вафли нэхээстэй нөмрөг. Буйдан дээр хоёр хүнд хүрэлцэхүйц том, орны хөлд тавихад хөнгөн.",
    highlights: ["100% хурганы ноос", "130 × 180 см, хоёр хүнд хүрэлцэнэ", "Португалын гэр бүлийн нэхмэлийн үйлдвэрт нэхсэн"],
    specs: [
      ["Материал", "100% хурганы ноос"],
      ["Хэмжээ", "130 × 180 см"],
      ["Арчилгаа", "Хими цэвэрлэгээ эсвэл хүйтэн усаар гараар угаана"],
      ["Үйлдвэрлэсэн", "Португалд нэхсэн"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "cable-knit-cardigan",
    name: "Гөрмөл хээтэй кардиган",
    category: "knitwear",
    priceMnt: 588000,
    rating: 4.7,
    reviewCount: 76,
    image: "/images/cat-knitwear.jpg",
    gallery: ["/images/cat-knitwear.jpg", "/images/l-cable-knit-cardigan.jpg"],
    colors: [{ name: "Тэмээн шар", hex: "#a8784b" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    soldOutSizes: ["XS"],
    stock: 22,
    isNew: true,
    description:
      "Жинхэнэ эвэр товчтой, дулаан тэмээн шар өнгийн бүдүүн гөрмөл хээтэй ноосон кардиган. Бага зэрэг том загвартай тул юун дээр ч давхарлан өмсөж болно.",
    highlights: ["80% ноос, 20% альпака", "Жинхэнэ эвэр товч", "Том загвар: ердийн хэмжээгээ авна"],
    specs: [
      ["Материал", "80% ноос, 20% альпака"],
      ["Загвар", "Том загвар"],
      ["Арчилгаа", "Хүйтэн усаар гараар угааж, дэлгэж хатаана."],
      ["Үйлдвэрлэсэн", "Португалд сүлжсэн"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "everyday-leather-tote",
    name: "Өдөр тутмын арьсан цүнх",
    category: "accessories",
    priceMnt: 858000,
    rating: 4.8,
    reviewCount: 91,
    image: "/images/cat-accessories.jpg",
    gallery: ["/images/cat-accessories.jpg", "/images/l-everyday-leather-tote.jpg"],
    colors: [{ name: "Шаргал бор", hex: "#b07a4a" }],
    stock: 3,
    description:
      "Ургамлын аргаар боловсруулсан арьсан, хэлбэрээ барьдаг цүнх. Өдөр бүр үүрэх тусам өнгө нь гүнзгийрч, зөөлөрнө. 15 инчийн зөөврийн компьютер болон бусад зүйлс багтана.",
    highlights: ["Ургамлын аргаар боловсруулсан бүтэн арьс", "15 инчийн зөөврийн компьютер багтана", "Дотор цахилгаантай халаас"],
    specs: [
      ["Материал", "Ургамлын аргаар боловсруулсан бүтэн арьс"],
      ["Хэмжээ", "Ө 40 × Өн 34 × Г 14 см · Бариулын урт 24 см"],
      ["Арчилгаа", "Хэдэн сар тутам арьсны тос түрхэнэ"],
      ["Үйлдвэрлэсэн", "Испанид хийсэн"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "speckled-mug-set",
    name: "Цэгэн паалантай аяга, 2 ширхэг",
    category: "ceramics",
    priceMnt: 147000,
    rating: 4.9,
    reviewCount: 154,
    image: "/images/p-speckled-mug-set.jpg",
    gallery: ["/images/p-speckled-mug-set.jpg", "/images/l-speckled-mug-set.jpg"],
    video: `${VIDEOS}/speckled-mug-set.mp4`,
    stock: 60,
    isNew: true,
    description:
      "Цэгтэй цөцгий паалантай, ёроолдоо түүхий шавраа үлдээсэн хоёр том шавар аяга. Сайн аяга ёсоороо гарт хүндэвтэр.",
    highlights: ["Хоёр ширхэг, тус бүр 350 мл", "Аяга угаагч, богино долгионы зууханд тохиромжтой", "Түүхий шавар ёроол"],
    specs: [
      ["Материал", "Шавар эдлэл"],
      ["Багтаамж", "Тус бүр 350 мл"],
      ["Арчилгаа", "Аяга угаагч, богино долгионы зууханд тохиромжтой"],
      ["Үйлдвэрлэсэн", "Португалд хийсэн"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "cashmere-rib-beanie",
    name: "Ноолууран сүлжмэл малгай",
    category: "accessories",
    priceMnt: 203000,
    rating: 4.8,
    reviewCount: 67,
    image: "/images/p-cashmere-rib-beanie.jpg",
    gallery: ["/images/p-cashmere-rib-beanie.jpg", "/images/l-cashmere-rib-beanie.jpg"],
    colors: [{ name: "Цайвар шаргал", hex: "#d6c9b5" }],
    stock: 35,
    description: "Цэвэр ноолууран, гүн эргүүлгэтэй зөөлөн сүлжмэл малгай. Өвөл бүр гараа сунгах жижиг тансаглал.",
    highlights: ["100% A зэрэглэлийн ноолуур", "Гүн эргүүлэгтэй", "Нэг хэмжээ"],
    specs: [
      ["Материал", "100% ноолуур"],
      ["Хэмжээ", "Нэг хэмжээ"],
      ["Арчилгаа", "Хүйтэн усаар гараар угааж, дэлгэж хатаана."],
      ["Үйлдвэрлэсэн", "Шотландад сүлжсэн"],
      SHIPPING_SPEC,
    ],
  },
];


export const reviewTemplates = [
  {
    id: "r1",
    name: "Ханнаа В.",
    rating: 5,
    date: "2026-11-28",
    title: "Зурган дээрхтэйгээ яг адилхан",
    body: "Хайрцгаа задлангуут чанар нь шууд мэдэгдэнэ. Манай зочны өрөөнд зурагнаасаа ч илүү гоё харагдаж байна, сав баглаа нь хуванцаргүй байсан.",
  },
  {
    id: "r2",
    name: "Даниел К.",
    rating: 5,
    date: "2026-11-12",
    title: "Хүлээсний хэрэг гарлаа",
    body: "Амласнаас хоёр хоногийн өмнө ирсэн. Бат бөх, гоё өнгөлгөөтэй, угаасаа энд байсан юм шиг санагдаж байна.",
  },
  {
    id: "r3",
    name: "Софи Л.",
    rating: 4,
    date: "2026-10-30",
    title: "Гоё, бодсоноос арай жижиг",
    body: "Үнэхээр гоё. Хэмжээг нь сайн хараарай: бодсоноос арай жижиг байсан ч өрөөндөө яг таарсан.",
  },
  {
    id: "r4",
    name: "Жонон П.",
    rating: 5,
    date: "2026-10-04",
    title: "Хоёр дахь удаагаа авлаа",
    body: "Өөрийнхөө авсныг нэг сар хэрэглээд найздаа бас авч өглөө. Харилцагчийн үйлчилгээ асуултад минь нэг цагийн дотор хариулсан.",
  },
];


export const myOrders: SeedOrder[] = [
  {
    id: "1048",
    number: "ORD-1048",
    date: "2026-12-06",
    status: "shipped",
    items: [
      { slug: "merino-crew-sweater", name: "Мериносын дугуй захтай цамц", image: "/images/p-merino-crew.jpg", options: "Овъёос · M", unitPriceMnt: 343000, qty: 1 },
      { slug: "dune-stoneware-vase", name: "Dune шавран ваар", image: "/images/p-dune-vase.jpg", unitPriceMnt: 238000, qty: 1 },
    ],
    subtotalMnt: 16600,
    shippingMnt: 0,
    taxMnt: 1473,
    discountMnt: 0,
    totalMnt: 18073,
    refundedMnt: 0,
    carrier: "Өөрийн жолооч",
    trackingNumber: "Жолооч: Бат-Эрдэнэ · 9911 2233",
    events: [
      { status: "paid", at: "2026-12-06T10:14:00Z" },
      { status: "processing", at: "2026-12-06T15:30:00Z", note: "Улаанбаатар дахь агуулахад савласан" },
      { status: "shipped", at: "2026-12-07T09:02:00Z", note: "Өөрийн жолооч · 12-р сарын 8-нд хүргэхээр төлөвлөсөн" },
    ],
  },
  {
    id: "1031",
    number: "ORD-1031",
    date: "2026-11-18",
    status: "delivered",
    items: [
      { slug: "pleated-linen-table-lamp", name: "Хуниастай маалинган ширээний гэрэл", image: "/images/p-pleated-lamp.jpg", unitPriceMnt: 522000, qty: 1 },
      { slug: "speckled-mug-set", name: "Цэгэн паалантай аяга, 2 ширхэг", image: "/images/p-speckled-mug-set.jpg", unitPriceMnt: 147000, qty: 1 },
    ],
    subtotalMnt: 19100,
    shippingMnt: 0,
    taxMnt: 1695,
    discountMnt: 0,
    totalMnt: 18885,
    refundedMnt: 0,
    carrier: "Өөрийн жолооч",
    trackingNumber: "Жолооч: Бат-Эрдэнэ · 9911 2233",
    events: [
      { status: "paid", at: "2026-11-18T19:41:00Z" },
      { status: "processing", at: "2026-11-19T08:10:00Z" },
      { status: "shipped", at: "2026-11-19T16:45:00Z", note: "Өөрийн жолооч" },
      { status: "delivered", at: "2026-11-21T13:20:00Z" },
    ],
  },
  {
    id: "1017",
    number: "ORD-1017",
    date: "2026-10-29",
    status: "delivered",
    items: [{ slug: "waffle-wool-throw", name: "Вафли хээтэй ноосон нөмрөг", image: "/images/cat-textiles.jpg", options: "Цайвар шаргал", unitPriceMnt: 336000, qty: 1 }],
    subtotalMnt: 9600,
    shippingMnt: 0,
    taxMnt: 852,
    discountMnt: 0,
    totalMnt: 10452,
    refundedMnt: 0,
    carrier: "Өөрийн жолооч",
    trackingNumber: "Жолооч: Бат-Эрдэнэ · 9911 2233",
    events: [
      { status: "paid", at: "2026-10-29T12:02:00Z" },
      { status: "processing", at: "2026-10-29T17:00:00Z" },
      { status: "shipped", at: "2026-10-30T10:30:00Z" },
      { status: "delivered", at: "2026-11-02T15:12:00Z" },
    ],
  },
  {
    id: "0996",
    number: "ORD-0996",
    date: "2026-09-30",
    status: "refunded",
    items: [{ slug: "everyday-leather-tote", name: "Өдөр тутмын арьсан цүнх", image: "/images/cat-accessories.jpg", options: "Шаргал бор", unitPriceMnt: 858000, qty: 1 }],
    subtotalMnt: 24500,
    shippingMnt: 0,
    taxMnt: 2174,
    discountMnt: 0,
    totalMnt: 26674,
    refundedMnt: 26674,
    events: [
      { status: "paid", at: "2026-09-30T09:15:00Z" },
      { status: "processing", at: "2026-09-30T14:00:00Z" },
      { status: "refunded", at: "2026-10-02T11:30:00Z", note: "Үйлчлүүлэгчийн хүсэлтээр илгээхээс өмнө цуцалсан" },
    ],
  },
];


/** The seeded admin's own address (their 4 orders ship here). */
export const ownerAddress = { phone: "99112233", city: "Улаанбаатар", district: "Сүхбаатар", khoroo: "1-р хороо", line1: "Сөүлийн гудамж 21, 4-р байр, 2-р орц, 35 тоот" };

type LineSpec = [slug: string, qty: number, options?: string];
type OtherOrder = [at: string, status: Status, name: string, email: string, phone: string, line1: string, district: string, city: string, lines: LineSpec[], opts?: { discountMnt?: number; refundedMnt?: number; carrier?: string; trackingNumber?: string; payment?: string }];

/** Detailed recent orders from other customers (were the admin demo data). */
export const otherOrders: OtherOrder[] = [
  ["2026-12-09T08:12:00Z", "cancelled", "Номин Батбаяр", "nomin.b@example.com", "88114455", "12-р байр, 41 тоот", "Хан-Уул", "Улаанбаатар", [["travertine-dome-lamp", 1]]],
  ["2026-12-08T21:40:00Z", "paid", "Тэмүүлэн Ганболд", "temuulen.g@example.com", "99015566", "Зайсан, Хилл Таун 3-17", "Хан-Уул", "Улаанбаатар", [["cable-knit-cardigan", 1, "Тэмээн шар · M"], ["cashmere-rib-beanie", 1, "Цайвар шаргал"]]],
  ["2026-12-08T14:05:00Z", "processing", "Ану Эрдэнэбат", "anu.e@example.com", "95127788", "Энхтайвны өргөн чөлөө 44, 8 тоот", "Баянзүрх", "Улаанбаатар", [["cove-boucle-lounge-chair", 1]]],
  ["2026-12-07T19:22:00Z", "processing", "Билгүүн Цэнд", "bilguun@example.com", "88990011", "3-р байр, 102 тоот", "Дархан сум", "Дархан-Уул", [["speckled-mug-set", 2], ["dune-stoneware-vase", 1]]],
  ["2026-12-06T16:48:00Z", "shipped", "Саруул Отгон", "saruul.o@example.com", "99887766", "Олимпийн гудамж 9, 15 тоот", "Сүхбаатар", "Улаанбаатар", [["waffle-wool-throw", 1, "Цайвар шаргал"], ["pleated-linen-table-lamp", 1]], { carrier: "Өөрийн жолооч", trackingNumber: "Жолооч: Ганзориг · 9900 1122" }],
  ["2026-12-04T11:30:00Z", "delivered", "Хулан Дорж", "khulan.dorj@example.com", "91234567", "Ривер Гарден 7-1203", "Хан-Уул", "Улаанбаатар", [["arc-walnut-side-table", 1]], { carrier: "Өөрийн жолооч", trackingNumber: "Жолооч: Ганзориг · 9900 1122" }],
  ["2026-11-30T10:02:00Z", "partially_refunded", "Энхжин Пүрэв", "enkhjin.p@example.com", "86001234", "5-р байр, 77 тоот", "Баян-Өндөр сум", "Орхон", [["merino-crew-sweater", 2, "Нүүрсэн саарал · S"], ["cashmere-rib-beanie", 1, "Цайвар шаргал"]], { carrier: "Автобусны карго", trackingNumber: "Драгон төв · тасалбар 448812", refundedMnt: 343000 }],
  ["2026-11-27T07:55:00Z", "delivered", "Мөнх-Оргил Болд", "munkh.bold@example.com", "99443322", "20-р байр, 64 тоот", "Чингэлтэй", "Улаанбаатар", [["everyday-leather-tote", 1, "Tan"], ["speckled-mug-set", 1]], { carrier: "Өөрийн жолооч", trackingNumber: "Жолооч: Бат-Эрдэнэ · 9911 2233" }],
  ["2026-11-24T13:15:00Z", "cancelled", "Солонго Ариун", "solongo.a@example.com", "88776655", "1-р байр, 9 тоот", "Баянгол", "Улаанбаатар", [["terra-vase-trio", 1]]],
];

/** Names + places for the generated order history behind the dashboard charts. */
export const customers: [name: string, city: string, district: string, khoroo: string][] = [
  ["Оюун Бат", "Улаанбаатар", "Сүхбаатар", "8-р хороо"], ["Түгүлдүр Энх", "Улаанбаатар", "Хан-Уул", "11-р хороо"], ["Наранцэцэг Д.", "Улаанбаатар", "Баянзүрх", "26-р хороо"],
  ["Батзориг М.", "Улаанбаатар", "Чингэлтэй", "3-р хороо"], ["Маралмаа С.", "Улаанбаатар", "Баянгол", "20-р хороо"], ["Гэрэлт-Од Б.", "Улаанбаатар", "Сонгинохайрхан", "32-р хороо"],
  ["Золзаяа Т.", "Улаанбаатар", "Хан-Уул", "15-р хороо"], ["Эрдэнэ А.", "Дархан-Уул", "Дархан сум", "4-р баг"], ["Ундрал Г.", "Орхон", "Баян-Өндөр сум", "Наран баг"],
  ["Содбилэг Ч.", "Улаанбаатар", "Сүхбаатар", "1-р хороо"], ["Уянга Н.", "Улаанбаатар", "Баянзүрх", "13-р хороо"], ["Алтангэрэл П.", "Улаанбаатар", "Хан-Уул", "3-р хороо"],
];

/** Extra review voices so every product gets a handful of reviews. */
export const reviewAuthors = ["Ханнаа В.", "Даниел К.", "Софи Л.", "Жонон П.", "Анужин Р.", "Мөнх Т.", "Пүрэв С.", "Гэрэл Х.", "Отгон М.", "Лхам В."];
