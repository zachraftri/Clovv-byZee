import { HttpError } from "../utils/httpError.js";
import { nonNegativeInteger, positiveInteger } from "../utils/validation.js";

function optionInteger(options, key, fallback, max = 1000) {
  if (options?.[key] === undefined) return fallback;
  return positiveInteger(options[key], `options.${key}`, max);
}

function roundPercent(value, percent) {
  return Number((BigInt(value) * BigInt(percent) + 50n) / 100n);
}

export function resolvePackageSelection(productId, packageName, options) {
  let name = packageName.trim();
  let designer = false;
  let slides = optionInteger(options, "slides", 1);
  let designCount = optionInteger(options, "designCount", 1);
  const names = options?.names === undefined ? 0 : Number(options.names);

  if (!Number.isSafeInteger(names) || names < 0 || names > 1000) {
    throw new HttpError(422, "Data tidak valid.", { "options.names": ["Jumlah nama harus berupa bilangan bulat 0-1000."] });
  }

  if (productId === "canva") {
    const suffix = " · Akun Designer";
    designer = name.endsWith(suffix);
    if (designer) name = name.slice(0, -suffix.length);
  }

  if (productId === "design") {
    const slideSuffix = name.match(/ · (\d+) slide$/u);
    if (slideSuffix) {
      const suffixSlides = positiveInteger(Number(slideSuffix[1]), "package", 1000);
      if (options?.slides !== undefined && slides !== suffixSlides) {
        throw new HttpError(422, "Jumlah slide pada paket tidak sesuai.");
      }
      slides = suffixSlides;
      name = name.slice(0, -slideSuffix[0].length);
    }
  }

  return { name, designer, slides, designCount, names };
}

export function calculateUnitAmounts({
  productId,
  categorySlug,
  basePriceValue,
  costPriceValue,
  selection,
  rush,
}) {
  const basePrice = nonNegativeInteger(basePriceValue);
  const baseCost = nonNegativeInteger(costPriceValue);
  let multiplier = 1;
  let surcharge = 0;

  if (productId === "canva" && selection.designer) surcharge += 2000;
  if (productId === "design" && selection.name === "Carousel Media Sosial") {
    multiplier = selection.slides;
  }
  if (productId === "design" && selection.name === "Sertifikat / E-Sertifikat") {
    multiplier = selection.designCount;
    if (selection.names > 0) surcharge += selection.names > 20 ? selection.names * 4000 : 7000;
  }

  const packageTotal = Number(BigInt(basePrice) * BigInt(multiplier)) + surcharge;
  const unitPrice = ["design", "video"].includes(categorySlug) && rush
    ? roundPercent(packageTotal, 110)
    : packageTotal;
  const unitCost = Number(BigInt(baseCost) * BigInt(multiplier));
  if (![unitPrice, unitCost].every(Number.isSafeInteger)) {
    throw new HttpError(422, "Nominal pesanan terlalu besar.");
  }
  return {
    unitPrice,
    unitCost,
    dpPercent: ["design", "video"].includes(categorySlug) ? 50 : 0,
  };
}

export function unitPriceForCart({
  productId,
  categorySlug,
  basePriceValue,
  costPriceValue,
  packageName,
  options,
}) {
  const selection = resolvePackageSelection(productId, packageName, options || {});
  return calculateUnitAmounts({
    productId,
    categorySlug,
    basePriceValue,
    costPriceValue,
    selection,
    rush: false,
  }).unitPrice;
}
