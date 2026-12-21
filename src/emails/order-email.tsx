import { Body, Button, Column, Container, Head, Heading, Hr, Html, Link, Preview, Row, Section, Text } from "@react-email/components";
import type { AdminOrder } from "@/lib/catalog";
import { formatDate, formatPrice } from "@/lib/utils";

export type OrderEmailKind = "confirmation" | "shipped" | "delivered" | "refunded" | "payment_issue";

const COPY: Record<OrderEmailKind, { subject: string; heading: string; intro: string }> = {
  confirmation: {
    subject: "Таны захиалга баталгаажлаа",
    heading: "Захиалга өгсөнд баярлалаа",
    intro: "Таны захиалгыг хүлээн авч, бэлтгэж эхэллээ. Хүргэлтэд гарахад дахин имэйл илгээнэ.",
  },
  shipped: {
    subject: "Таны захиалга замдаа гарлаа",
    heading: "Захиалга хүргэлтэд гарлаа",
    intro: "Сайхан мэдээ: таны захиалга манай агуулахаас гарч, тан руу явж байна.",
  },
  delivered: {
    subject: "Таны захиалга хүргэгдлээ",
    heading: "Захиалга тань хүрч ирлээ",
    intro: "Танд таалагдана гэж найдаж байна. Ямар нэг асуудал гарвал бидэнд мэдэгдээрэй, шийдэж өгнө.",
  },
  refunded: {
    subject: "Таны төлбөрийн буцаалт илгээгдлээ",
    heading: "Төлбөрийг буцаан шилжүүллээ",
    intro: "Таны өгсөн дансанд төлбөрийг банкны шилжүүлгээр буцаан илгээлээ. Ихэнх банкинд 1–3 ажлын өдөрт харагдана.",
  },
  payment_issue: {
    subject: "Таны төлбөрийн талаар",
    heading: "Төлбөр бараа дууссаны дараа орж ирсэн байна",
    intro: "Таны QPay төлбөр барааг захиалгад хадгалах хугацаа дууссаны дараа орж ирсэн бөгөөд бараа дууссан байна. Бид төлбөрийг бүтнээр нь банкны шилжүүлгээр буцаана; дансны мэдээллийг авахаар утас эсвэл имэйлээр холбогдоно.",
  },
};

// Carriers here are our own drivers / bus cargo, so there is no public tracking page to link to.
const TRACKING: Record<string, string> = {};

export const orderEmailSubject = (kind: OrderEmailKind, order: AdminOrder) => `${COPY[kind].subject} · ${order.number}`;

/** All order emails share one layout; `kind` swaps the copy and the extra block. */
export function OrderEmail({ kind, order, orderUrl, refundMnt }: { kind: OrderEmailKind; order: AdminOrder; orderUrl: string; refundMnt?: number }) {
  const copy = COPY[kind];
  const first = order.shippingAddress?.name?.split(" ")[0];
  const a = order.shippingAddress;
  const totals = [
    ["Барааны дүн", formatPrice(order.subtotalMnt)],
    ["Хүргэлт", order.shippingMnt ? formatPrice(order.shippingMnt) : "Үнэгүй"],
    ...(order.discountMnt ? [["Хөнгөлөлт", `−${formatPrice(order.discountMnt)}`]] : []),
    ...(order.taxMnt ? [["НӨАТ", formatPrice(order.taxMnt)]] : []),
  ];

  return (
    <Html lang="mn">
      <Head />
      <Preview>{`${copy.heading} · ${order.number}`}</Preview>
      <Body style={{ margin: 0, backgroundColor: c.bg, fontFamily: sans, color: c.fg }}>
        <Container style={{ maxWidth: 560, margin: "0 auto", padding: "40px 24px" }}>
          <Text style={{ fontFamily: serif, fontSize: 24, margin: "0 0 32px", letterSpacing: "-0.01em" }}>Maison</Text>

          <Section style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: 16, padding: "32px 28px" }}>
            <Heading style={{ fontFamily: serif, fontWeight: 400, fontSize: 30, lineHeight: "36px", margin: "0 0 12px" }}>{copy.heading}</Heading>
            <Text style={{ ...p, margin: "0 0 24px" }}>
              {first ? `Сайн байна уу, ${first}. ` : "Сайн байна уу. "}
              {copy.intro}
            </Text>

            {kind === "shipped" && order.trackingNumber && (
              <Section style={{ backgroundColor: c.muted, borderRadius: 12, padding: "16px 20px", marginBottom: 24 }}>
                <Text style={label}>Хүргэлтийн мэдээлэл</Text>
                <Text style={{ ...p, margin: "4px 0 0" }}>
                  {order.carrier} · <span style={{ fontFamily: "Menlo, monospace", fontSize: 13 }}>{order.trackingNumber}</span>
                </Text>
                {order.carrier && TRACKING[order.carrier] && (
                  <Link href={TRACKING[order.carrier] + encodeURIComponent(order.trackingNumber)} style={{ ...p, color: c.fg, textDecoration: "underline" }}>
                    Илгээмжээ хянах
                  </Link>
                )}
              </Section>
            )}

            {kind === "refunded" && refundMnt !== undefined && (
              <Section style={{ backgroundColor: c.muted, borderRadius: 12, padding: "16px 20px", marginBottom: 24 }}>
                <Text style={label}>Буцаалт</Text>
                <Text style={{ ...p, margin: "4px 0 0" }}>
                  {formatPrice(refundMnt)}, банкны шилжүүлгээр
                </Text>
                {order.refundedMnt < order.totalMnt && (
                  <Text style={{ ...small, margin: "4px 0 0" }}>
                    Нийт {formatPrice(order.totalMnt)}-өөс {formatPrice(order.refundedMnt)} буцаагдсан
                  </Text>
                )}
              </Section>
            )}

            <Button href={orderUrl} style={{ backgroundColor: c.primary, color: c.card, borderRadius: 999, padding: "12px 24px", fontSize: 14 }}>
              Захиалгаа харах
            </Button>

            <Hr style={{ borderColor: c.border, margin: "32px 0 20px" }} />
            <Text style={label}>
              Захиалга {order.number} · {formatDate(order.date)}
            </Text>
            {order.items.map((it) => (
              <Row key={`${it.slug}-${it.options}`} style={{ marginTop: 12 }}>
                <Column>
                  <Text style={{ ...p, margin: 0 }}>
                    {it.qty} × {it.name}
                  </Text>
                  {it.options && <Text style={{ ...small, margin: 0 }}>{it.options}</Text>}
                </Column>
                <Column align="right" style={{ verticalAlign: "top" }}>
                  <Text style={{ ...p, margin: 0 }}>{formatPrice(it.unitPriceMnt * it.qty)}</Text>
                </Column>
              </Row>
            ))}

            <Hr style={{ borderColor: c.border, margin: "20px 0 12px" }} />
            {totals.map(([k, v]) => (
              <Row key={k}>
                <Column>
                  <Text style={{ ...small, margin: "4px 0" }}>{k}</Text>
                </Column>
                <Column align="right">
                  <Text style={{ ...small, margin: "4px 0" }}>{v}</Text>
                </Column>
              </Row>
            ))}
            <Row>
              <Column>
                <Text style={{ ...p, fontWeight: 600, margin: "8px 0 0" }}>Нийт</Text>
              </Column>
              <Column align="right">
                <Text style={{ ...p, fontWeight: 600, margin: "8px 0 0" }}>{formatPrice(order.totalMnt)}</Text>
              </Column>
            </Row>

            {kind === "confirmation" && a && (
              <>
                <Hr style={{ borderColor: c.border, margin: "20px 0" }} />
                <Text style={label}>Хүргэх хаяг</Text>
                <Text style={{ ...p, margin: "4px 0 0" }}>
                  {a.name}
                  <br />
                  {a.phone}
                  <br />
                  {a.line1}
                  <br />
                  {[a.khoroo, a.district, a.city].filter(Boolean).join(", ")}
                </Text>
              </>
            )}
          </Section>

          <Text style={{ ...small, textAlign: "center", margin: "24px 0 0" }}>Maison · Тавилга, шавар эдлэл, нэхмэл, сүлжмэл — өдөр тутмын амьдралд зориулав.</Text>
        </Container>
      </Body>
    </Html>
  );
}

// Brand palette as hex: email clients don't support oklch.
const c = { bg: "#faf6f1", card: "#fefcf9", fg: "#271d17", primary: "#31231b", muted: "#f2ece4", mutedFg: "#6e6058", border: "#e5dcd3" };
const serif = "'Source Serif 4', Georgia, 'Times New Roman', serif";
const sans = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const p = { fontSize: 15, lineHeight: "24px" };
const small = { fontSize: 13, lineHeight: "20px", color: c.mutedFg };
const label = { ...small, margin: 0, fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase" as const };
