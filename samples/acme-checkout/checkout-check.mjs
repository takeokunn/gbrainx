import { test } from "node:test";
import assert from "node:assert/strict";
import { checkout } from "./checkout.mjs";
import { createPayClient } from "./pay-client.mjs";

const order = { merchantId: "merchant-a", id: "order-1", revision: 1, amount: 500 };

test("charges a new order", async () => {
  const payClient = createPayClient();
  const payment = await checkout(payClient, order);
  assert.equal(payment.amount, 500);
  assert.equal(payClient.payments.length, 1);
});

test("does not charge a retried order twice", async () => {
  const payClient = createPayClient();
  const first = await checkout(payClient, order);
  const retry = await checkout(payClient, order);
  assert.equal(retry.id, first.id);
  assert.equal(payClient.payments.length, 1);
});

test("charges separate order revisions separately", async () => {
  const payClient = createPayClient();
  const revised = { ...order, revision: 2 };
  const first = await checkout(payClient, order);
  const second = await checkout(payClient, revised);
  assert.notEqual(second.id, first.id);
  assert.equal(payClient.payments.length, 2);
});
