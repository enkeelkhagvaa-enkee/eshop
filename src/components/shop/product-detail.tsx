"use client";

import Image from "next/image";
import { useState } from "react";
import { MinusIcon, PlayIcon, PlusIcon, RotateCcwIcon, SparklesIcon, TruckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { LOW_STOCK, type Product } from "@/lib/catalog";
import { cn, formatPrice } from "@/lib/utils";
import { HlsVideo } from "./hls-video";
import { CompareToggle, WishlistButton } from "./product-actions";
import { Stars } from "./product-card";
import { useStore } from "./store";

type Media = { type: "image" | "video"; src: string };

function Gallery({ product, media }: { product: Product; media: Media[] }) {
  const [index, setIndex] = useState(0);
  const current = media[Math.min(index, media.length - 1)];

  return (
    <div className="flex flex-col-reverse gap-3 md:flex-row md:gap-4 lg:sticky lg:top-24 lg:self-start">
      <div className="flex gap-3 overflow-x-auto md:flex-col" role="tablist" aria-label="Бүтээгдэхүүний зураг, видео">
        {media.map((m, i) => (
          <button
            key={m.src}
            type="button"
            role="tab"
            aria-selected={m === current}
            aria-label={m.type === "video" ? "Видео тоглуулах" : `Зураг ${i + 1}`}
            onClick={() => setIndex(i)}
            className="relative h-24 w-19 shrink-0 overflow-hidden rounded-lg bg-muted ring-offset-2 ring-offset-background transition-opacity aria-selected:ring-2 aria-selected:ring-foreground not-aria-selected:opacity-70 hover:opacity-100"
          >
            {m.type === "image" ? (
              <Image src={m.src} alt="" fill sizes="80px" className="object-cover" />
            ) : (
              <>
                <Image src={product.image} alt="" fill sizes="80px" className="object-cover brightness-75" />
                <PlayIcon className="absolute inset-0 m-auto size-5 fill-background text-background" />
              </>
            )}
          </button>
        ))}
      </div>
      <div className="relative aspect-4/5 flex-1 overflow-hidden rounded-2xl bg-muted">
        {current.type === "image" ? (
          <Image key={current.src} src={current.src} alt={product.name} fill preload sizes="(min-width: 1024px) 45vw, 100vw" className="animate-in object-cover duration-500 fade-in" />
        ) : (
          <HlsVideo key={current.src} src={current.src} autoPlay muted loop playsInline className="size-full object-cover" aria-label={`${product.name} видео`} />
        )}
        {product.isNew && <span className="absolute top-4 left-4 rounded-full bg-background/90 px-3 py-1 text-xs tracking-wider uppercase">Шинэ</span>}
      </div>
    </div>
  );
}

/** Gallery + buy box. Shares state so picking a color swaps the gallery's lead image. */
export function ProductHero({ product }: { product: Product }) {
  const { addToCart, setChatOpen } = useStore();
  const [color, setColor] = useState(product.colors?.[0]);
  const [size, setSize] = useState<string>();
  const [qty, setQty] = useState(1);
  const [sizeError, setSizeError] = useState(false);

  const media: Media[] = [
    { type: "image", src: color?.image ?? product.gallery[0] },
    ...product.gallery.slice(1).map((src) => ({ type: "image" as const, src })),
    ...(product.video ? [{ type: "video" as const, src: product.video }] : []),
  ];
  const savePct = product.compareAtMnt && Math.round((1 - product.priceMnt / product.compareAtMnt) * 100);

  const add = () => {
    if (product.sizes && !size) return setSizeError(true);
    addToCart({ slug: product.slug, color: color?.name, size, qty });
  };

  return (
    <div className="grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
      <Gallery product={product} media={media} />

      <div>
        <p className="text-xs tracking-[0.25em] text-muted-foreground uppercase">{product.categoryName}</p>
        <h1 className="mt-3 font-heading text-4xl leading-tight tracking-tight sm:text-5xl">{product.name}</h1>
        <a href="#reviews" className="mt-4 flex w-fit items-center gap-2 text-sm">
          <Stars rating={product.rating} />
          <span className="font-medium">{product.rating}</span>
          <span className="text-muted-foreground underline-offset-4 hover:underline">{product.reviewCount} сэтгэгдэл</span>
        </a>

        <p className="mt-6 flex items-baseline gap-3">
          <span className="text-2xl font-semibold">{formatPrice(product.priceMnt)}</span>
          {product.compareAtMnt && (
            <>
              <s className="text-muted-foreground">{formatPrice(product.compareAtMnt)}</s>
              <span className="rounded-full bg-caramel/15 px-2.5 py-0.5 text-xs font-medium text-caramel">{savePct}% хямдарсан</span>
            </>
          )}
        </p>
        <p className="mt-5 leading-relaxed text-muted-foreground">{product.description}</p>

        {product.colors && (
          <fieldset className="mt-8">
            <legend className="text-sm">
              Өнгө: <span className="text-muted-foreground">{color?.name}</span>
            </legend>
            <div className="mt-3 flex gap-3">
              {product.colors.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  aria-label={c.name}
                  aria-pressed={c.name === color?.name}
                  onClick={() => setColor(c)}
                  className="size-9 rounded-full ring-1 ring-border ring-offset-2 ring-offset-background transition-shadow aria-pressed:ring-2 aria-pressed:ring-foreground"
                  style={{ background: c.hex }}
                />
              ))}
            </div>
          </fieldset>
        )}

        {product.sizes && (
          <fieldset className="mt-7">
            <legend className="flex w-full justify-between text-sm">
              <span>
                Хэмжээ: <span className={cn("text-muted-foreground", sizeError && "text-destructive")}>{size ?? (sizeError ? "Хэмжээгээ сонгоно уу" : "Сонгох")}</span>
              </span>
            </legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {product.sizes.map((s) => {
                const soldOut = product.soldOutSizes?.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={soldOut}
                    aria-pressed={s === size}
                    aria-label={soldOut ? `${s}, дууссан` : s}
                    onClick={() => {
                      setSize(s);
                      setSizeError(false);
                    }}
                    className={cn(
                      "h-11 min-w-14 rounded-full border px-4 text-sm transition-colors hover:border-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background disabled:cursor-not-allowed disabled:text-muted-foreground disabled:line-through disabled:hover:border-border",
                      sizeError && "border-destructive/50",
                    )}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Хэмжээ стандартын дагуу. Загвар өмсөгч 175 см өндөр, S хэмжээ өмссөн.</p>
          </fieldset>
        )}

        <div className="mt-8 flex gap-3">
          <div className="flex h-12 items-center rounded-full border">
            <Button variant="ghost" size="icon" className="ml-1 rounded-full" aria-label="Тоо хасах" disabled={qty <= 1} onClick={() => setQty(qty - 1)}>
              <MinusIcon />
            </Button>
            <span className="w-8 text-center tabular-nums" aria-live="polite">
              {qty}
            </span>
            <Button variant="ghost" size="icon" className="mr-1 rounded-full" aria-label="Тоо нэмэх" disabled={qty >= product.stock} onClick={() => setQty(qty + 1)}>
              <PlusIcon />
            </Button>
          </div>
          <Button size="lg" className="h-12 flex-1 rounded-full text-base" onClick={add} disabled={product.stock === 0}>
            {product.stock === 0 ? "Дууссан" : `Сагсанд нэмэх · ${formatPrice(product.priceMnt * qty)}`}
          </Button>
          <WishlistButton slug={product.slug} className="size-12 border bg-transparent" />
        </div>

        <p className="mt-4 flex items-center gap-2 text-sm">
          <span className={cn("size-2 rounded-full", product.stock <= LOW_STOCK ? "bg-caramel" : "bg-emerald-600")} />
          {product.stock === 0 ? "Дууссан" : product.stock <= LOW_STOCK ? `Ердөө ${product.stock} үлдсэн, яараарай` : "Бэлэн байгаа, 1–2 ажлын өдөрт илгээнэ"}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <CompareToggle slug={product.slug} className="h-9 border px-3.5 text-sm" />
          <button type="button" onClick={() => setChatOpen(true)} className="flex items-center gap-1.5 text-sm underline-offset-4 hover:underline">
            <SparklesIcon className="size-4 text-caramel" /> Энэ барааны талаар AI зөвлөхөөс асуух
          </button>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border text-sm">
          <p className="flex items-center gap-2.5 bg-card p-4">
            <TruckIcon className="size-4 shrink-0 text-caramel" /> ₮300,000-аас дээш бол Улаанбаатарт үнэгүй хүргэнэ
          </p>
          <p className="flex items-center gap-2.5 bg-card p-4">
            <RotateCcwIcon className="size-4 shrink-0 text-caramel" /> 14 хоногийн дотор буцаах боломжтой
          </p>
        </div>

        <Accordion defaultValue={["details"]} className="mt-8">
          <AccordionItem value="details">
            <AccordionTrigger className="text-base">Дэлгэрэнгүй</AccordionTrigger>
            <AccordionContent>
              <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
                {product.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="specs">
            <AccordionTrigger className="text-base">Үзүүлэлт</AccordionTrigger>
            <AccordionContent>
              <dl className="divide-y">
                {product.specs.map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[8rem_1fr] gap-4 py-2.5">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="shipping">
            <AccordionTrigger className="text-base">Хүргэлт ба буцаалт</AccordionTrigger>
            <AccordionContent className="space-y-2 text-muted-foreground">
              <p>Улаанбаатарт ₮300,000-аас дээш захиалгыг энгийн хүргэлтээр үнэгүй, бусад тохиолдолд ₮7,000. Улаанбаатарт тухайн өдрийн хүргэлт ₮15,000; орон нутгийн карго ₮15,000 (3–7 хоног).</p>
              <p>Бодлоо өөрчилсөн үү? Хэрэглээгүй барааг хүргэгдсэнээс хойш 14 хоногийн дотор буцааж, мөнгөө дансаараа авах боломжтой.</p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </div>
  );
}
