import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Product, SavingsGoal, WishlistItem } from "@finwish/database";
import { resolvePrice, toWishlistItemView } from "./wishlist.mapper";

const product = (over: Partial<Product> = {}): Product => ({
  id: "p1", url: "https://tienda.com/x", urlHash: "h".repeat(64), storeName: null, title: null, imageUrl: null, gtin: null, model: null,
  currentPrice: null, currency: null, scrapeStatus: "NEEDS_MANUAL_INPUT", lastScrapedAt: null, createdAt: null, updatedAt: null,
  ...over,
});
const item = (over: Partial<WishlistItem> = {}): WishlistItem => ({
  id: "i1", userId: "u1", productId: "p1", savingsGoalId: null, desiredPrice: null, priority: "MEDIUM", status: "SAVING",
  targetDate: null, notes: null, manualTitle: null, manualPrice: null, manualCurrency: null, createdAt: null, updatedAt: null,
  ...over,
});
const totals = (saved: string | null) => ({ saved, recent: saved, contributions: saved ? 1 : 0, ageDays: 0 });
const goal = { id: "g1", userId: "u1", name: "Meta", targetAmount: "100.00", targetDate: null, status: "ACTIVE" } as unknown as SavingsGoal;

describe("resolvePrice", () => {
  it("el precio que obtuvo el scraper SIEMPRE gana sobre el manual", () => {
    const r = resolvePrice(product({ currentPrice: "50.00", currency: "USD", scrapeStatus: "COMPLETED" }), item({ manualPrice: "999.00", manualCurrency: "ARS" }), "ARS");
    assert.deepEqual(r, { price: "50.00", currency: "USD", source: "SCRAPED" });
  });
  it("sin precio del scraper usa el manual, con su moneda", () => {
    const r = resolvePrice(product(), item({ manualPrice: "25624.00", manualCurrency: "ARS" }), "USD");
    assert.deepEqual(r, { price: "25624.00", currency: "ARS", source: "MANUAL" });
  });
  it("sin ninguno de los dos no hay precio", () => {
    assert.equal(resolvePrice(product(), item(), "ARS").source, null);
    assert.equal(resolvePrice(product(), item(), "ARS").price, null);
  });
  it("un precio 0 del scraper no cuenta como precio", () => {
    assert.equal(resolvePrice(product({ currentPrice: "0.00" }), item({ manualPrice: "10.00", manualCurrency: "USD" }), "USD").source, "MANUAL");
  });
});

describe("toWishlistItemView con datos manuales", () => {
  it("el semáforo se calcula con el precio manual (ahorrado 80 de 100 -> amarillo)", () => {
    const view = toWishlistItemView(
      { item: item({ savingsGoalId: "g1", manualPrice: "100.00", manualCurrency: "USD", manualTitle: "Mi producto" }), product: product(), goal, totals: totals("80.00"), savedPrice: null },
      "USD",
      null,
    );
    assert.equal(view.trafficLight, "YELLOW");
    assert.equal(view.priceSource, "MANUAL");
    assert.equal(view.priceInBaseCurrency, "100.00");
    assert.deepEqual(view.manual, { title: "Mi producto", price: "100.00", currency: "USD" });
    assert.equal(view.needsManualInput, true);
  });
  it("convierte el precio manual a la moneda del usuario con las tasas", () => {
    const rates = { base: "USD", rates: { USD: 1, ARS: 1000 } } as never;
    const view = toWishlistItemView({ item: item({ manualPrice: "50000.00", manualCurrency: "ARS" }), product: product(), goal: null, totals: totals(null), savedPrice: null }, "USD", rates);
    assert.equal(view.priceInBaseCurrency, "50.00");
  });
  it("sin datos manuales ni del scraper: needsManualInput true, sin precio ni semáforo", () => {
    const view = toWishlistItemView({ item: item({ savingsGoalId: "g1" }), product: product(), goal, totals: totals("10.00"), savedPrice: null }, "USD", null);
    assert.equal(view.needsManualInput, true);
    assert.equal(view.priceInBaseCurrency, null);
    assert.equal(view.trafficLight, null);
    assert.equal(view.manual, null);
  });
  it("producto con datos reales: needsManualInput false y los manuales no se usan", () => {
    const view = toWishlistItemView(
      { item: item({ manualPrice: "1.00", manualCurrency: "USD" }), product: product({ currentPrice: "40.00", currency: "USD", scrapeStatus: "COMPLETED" }), goal: null, totals: totals(null), savedPrice: null },
      "USD",
      null,
    );
    assert.equal(view.needsManualInput, false);
    assert.equal(view.priceSource, "SCRAPED");
    assert.equal(view.priceInBaseCurrency, "40.00");
  });
  it("no filtra userId ni las columnas manual* sueltas", () => {
    const view = toWishlistItemView({ item: item({ manualPrice: "5.00", manualCurrency: "USD", manualTitle: "x" }), product: product(), goal: null, totals: totals(null), savedPrice: null }, "USD", null);
    for (const key of ["userId", "manualTitle", "manualPrice", "manualCurrency"]) assert.equal(key in view, false, key);
    assert.equal("urlHash" in view.product, false);
  });
});
