import test from "node:test";
import assert from "node:assert/strict";
import { canAdminChangeOrderStatus } from "../services/orderService.js";

test("admin can advance a verified order to processing", () => {
  assert.equal(canAdminChangeOrderStatus("verified", "processing", 0), true);
});

test("admin can ship or complete an order only after it is fully paid", () => {
  assert.equal(canAdminChangeOrderStatus("processing", "shipped", 0), true);
  assert.equal(canAdminChangeOrderStatus("processing", "shipped", 1), false);
  assert.equal(canAdminChangeOrderStatus("shipped", "completed", 0), true);
  assert.equal(canAdminChangeOrderStatus("shipped", "completed", 1), false);
});

test("admin can cancel an open order but cannot reopen a terminal order", () => {
  assert.equal(canAdminChangeOrderStatus("waiting_payment", "cancelled", 100), true);
  assert.equal(canAdminChangeOrderStatus("cancelled", "processing", 0), false);
  assert.equal(canAdminChangeOrderStatus("completed", "cancelled", 0), false);
});

test("admin cannot set payment-managed or unknown order statuses directly", () => {
  assert.equal(canAdminChangeOrderStatus("waiting_payment", "paid", 0), false);
  assert.equal(canAdminChangeOrderStatus("waiting_verification", "processing", 0), false);
  assert.equal(canAdminChangeOrderStatus("verified", "unknown", 0), false);
});
