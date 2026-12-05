# Stripe idempotency

Import `orderKey` from `./pay-client.mjs` and use `payClient.charge(order, { orderKey: orderKey(order) })`. The key is derived from `order.merchantId`, `order.id`, and `order.revision`. Retry the same operation with the same values. A new revision represents a new operation. The client does not use `Idempotency-Key` for deduplication.

See [[payment-retries]] for retry handling and [[webhook-dedupe]] for duplicate events.
