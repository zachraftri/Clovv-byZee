import test from "node:test";
import assert from "node:assert/strict";
import { calculateUnitAmounts, resolvePackageSelection } from "../services/pricing.js";

test("Canva designer surcharge is derived from the selected package, not the client price", () => {
  const selection = resolvePackageSelection("canva", "1 Hari · Akun Designer", { designer: true });
  const amounts = calculateUnitAmounts({
    productId: "canva",
    categorySlug: "app",
    basePriceValue: 3000,
    costPriceValue: 9500,
    selection,
    rush: false,
  });

  assert.equal(selection.name, "1 Hari");
  assert.equal(amounts.unitPrice, 5000);
  assert.equal(amounts.dpPercent, 0);
});

test("design package pricing applies slide count, rush charge, and service DP", () => {
  const selection = resolvePackageSelection("design", "Carousel Media Sosial · 3 slide", { slides: 3 });
  const amounts = calculateUnitAmounts({
    productId: "design",
    categorySlug: "design",
    basePriceValue: 40000,
    costPriceValue: 10000,
    selection,
    rush: true,
  });

  assert.equal(selection.name, "Carousel Media Sosial");
  assert.equal(amounts.unitPrice, 132000);
  assert.equal(amounts.unitCost, 30000);
  assert.equal(amounts.dpPercent, 50);
});
