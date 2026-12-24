import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { categories } from "@/features/catalog/categories";
import { ProductVisual } from "@/features/catalog/product-visual";
import { PLACEHOLDER_VISUAL_NOTICE } from "@/features/media/placeholder-notice";

const demo = {
  id: "fixture", manufacturer: "Fixture", model: "Example", width: 240, height: 180,
  visualState: "placeholder", commercialProvenance: "demonstration",
} as const;

test("each demonstration category has a distinct decorative drawing and the existing notice", () => {
  const figures = categories.map(({ id }) => {
    const html = renderToStaticMarkup(<ProductVisual {...demo} category={id} />);
    expect(html).toContain('data-media="demo"');
    expect(html).toContain('<svg aria-hidden="true"');
    expect(html).toContain(`<figcaption>${PLACEHOLDER_VISUAL_NOTICE}</figcaption>`);
    expect(html).not.toMatch(/<img|<animate|<image|<text|href=|<title|Fixture/);
    return html;
  });
  expect(new Set(figures).size).toBe(categories.length);
  expect(renderToStaticMarkup(<ProductVisual {...demo} category="cpu" compact />))
    .toContain("<figcaption>Nümayiş vizualı</figcaption>");
});

test("non-demo, missing, unknown and admin states keep the neutral fallback", () => {
  for (const props of [
    {commercialProvenance: "commercial"}, {commercialProvenance: null},
    {visualState: "unavailable"}, {visualState: null}, {adminVersion: "1"},
    {visualState: "product_image"},
  ] as const) {
    expect(renderToStaticMarkup(<ProductVisual {...demo} {...props} category="cpu" />))
      .toBe(renderToStaticMarkup(<ProductVisual {...demo} {...props} />));
  }
  for (const category of ["", "unrecognized", "constructor"]) {
    expect(renderToStaticMarkup(<ProductVisual {...demo} category={category} />))
      .toBe(renderToStaticMarkup(<ProductVisual {...demo} />));
  }
  expect(renderToStaticMarkup(<ProductVisual {...demo} visualState="unavailable" />))
    .toContain("Şəkil əlavə edilməyib.");
  expect(renderToStaticMarkup(<ProductVisual {...demo} visualState="product_image" />))
    .toContain('src="/api/products/fixture/image"');
});
