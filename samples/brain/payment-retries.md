# Payment retries

Retry the same checkout operation with the same `order.merchantId`, `order.id`, and `order.revision`. Import `orderKey` from `./pay-client.mjs` and pass `orderKey(order)` as the `orderKey` option to `payClient.charge`. Generating a new key for each attempt can create a duplicate charge.

See [[stripe-idempotency]] and [[webhook-dedupe]] for the charge and event boundaries.
