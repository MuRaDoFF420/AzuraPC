import { categories } from "@/features/catalog/categories";
import type { HardwareCategory } from "@/features/catalog/specifications";
import type { Build } from "./model";
import { productIdentity, selectedItems, selectedProduct } from "./model";

const slots = [
  { id: "motherboard", x: 15, y: 13, w: 49, h: 10 },
  { id: "cpu", x: 27, y: 29, w: 15, h: 14 },
  { id: "ram", x: 47, y: 24, w: 12, h: 30 },
  { id: "gpu", x: 18, y: 58, w: 56, h: 13 },
  { id: "psu", x: 15, y: 78, w: 34, h: 14 },
  { id: "storage", x: 62, y: 79, w: 18, h: 12 },
  { id: "cooling", x: 72, y: 23, w: 18, h: 30 },
] as const;

export function Assembly({
  build,
  active,
  onActivate,
}: {
  build: Build;
  active: HardwareCategory;
  onActivate: (category: HardwareCategory) => void;
}) {
  return (
    <section className="assembly-panel" aria-labelledby="assembly-title">
      <div className="assembly-heading">
        <h2 id="assembly-title">Yığımın görünüşü</h2>
        <span>2D sxem</span>
      </div>
      <div className="assembly-case" data-case-selected={!!build.case}>
        <svg viewBox="0 0 400 440" aria-hidden="true" className="case-drawing">
          <path d="M34 18H344L378 48V410H34Z" fill="var(--chassis)" stroke="var(--chassis-line)" strokeWidth="2" />
          <path d="M344 18V380L378 410M34 380H344M344 48H378" fill="none" stroke="var(--chassis-edge)" />
          <rect x="47" y="52" width="281" height="270" rx="5" fill="var(--chassis-panel)" stroke="var(--chassis-line)" />
          <path
            d="M80 342H300M80 350H300M80 358H300M350 75H367M350 85H367M350 95H367M58 412V425H92V412M316 412V425H350V412"
            fill="none"
            stroke="var(--chassis-line)"
            strokeWidth="3"
          />
          <circle cx="360" cy="58" r="4" fill="var(--edge)" />
        </svg>
        {slots.map((slot) => {
          const category = categories.find((item) => item.id === slot.id)!;
          const short = slot.id === "storage" ? "Disk" : slot.id === "cooling" ? "Fan" : category.short;
          const product = selectedProduct(build, slot.id);
          const quantity = selectedItems(build, slot.id).reduce((sum, item) => sum + item.quantity, 0);
          const mark = product ? `✓${quantity > 1 ? ` ×${quantity}` : ""}` : "+";
          return (
            <button
              key={slot.id}
              type="button"
              className={`assembly-slot slot-${slot.id}`}
              data-selected={!!product}
              aria-pressed={active === slot.id}
              style={{ left: `${slot.x}%`, top: `${slot.y}%`, width: `${slot.w}%`, height: `${slot.h}%` }}
              onClick={() => onActivate(slot.id)}
              aria-label={`${short} ${mark} · ${category.name}: ${product ? `${productIdentity(product)}, ${quantity} ədəd` : "Seçilməyib"}. Bölməni aç`}
            >
              {slot.id === "cooling" ? (
                <svg viewBox="0 0 60 100" aria-hidden="true">
                  <circle cx="30" cy="28" r="22" />
                  <circle cx="30" cy="74" r="22" />
                  <path d="M30 8V48M10 28H50M30 54V94M10 74H50" />
                </svg>
              ) : null}
              <span>{short}</span>
              <small aria-hidden="true" title={product ? productIdentity(product) : undefined}>
                {mark}
              </small>
            </button>
          );
        })}
      </div>
      <div className="assembly-extras" aria-label="Korpus və aksesuarlar">
        {(["case", "accessory"] as const).map((id) => {
          const products = selectedItems(build, id);
          const product = products[0]?.product;
          const quantity = products.reduce((sum, item) => sum + item.quantity, 0);
          const category = categories.find((item) => item.id === id)!;
          return (
            <button
              key={id}
              type="button"
              className="assembly-extra-slot"
              data-selected={!!product}
              aria-pressed={active === id}
              onClick={() => onActivate(id)}
              aria-controls="product-panel"
            >
              <span className="assembly-extra-title">
                <strong>{category.name}</strong>
                <span>{product ? `${quantity} hissə seçilib` : "Seçilməyib"}</span>
              </span>
              {product ? (
                <span className="assembly-extra-items">
                  {products
                    .map((item) => `${productIdentity(item.product)}${item.quantity > 1 ? ` x${item.quantity}` : ""}`)
                    .join(", ")}
                </span>
              ) : null}
              {id === "accessory" ? (
                <span className="assembly-extra-note">
                  Aksesuar sahəsi — dəqiq quraşdırma yeri təsdiqlənməyib.
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <p className="assembly-caption">
        Sxematik görünüşdür; ölçüləri və fiziki yerləşməni təsdiqləmir. Kəsik xətlər seçilməmiş hissələri göstərir.
      </p>
    </section>
  );
}
