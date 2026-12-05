import type { Pack } from './index';

export const doubleChargeSeed: Pack = {
  "id": "stripe-double-charge-prevention",
  "title": "Stripe Double-Charge Prevention",
  "version": "v1",
  "domain": "payments",
  "errorSignatures": [
    "double charge",
    "charged twice",
    "idempotency",
    "orderKey",
    "stripe double charge retry idempotency key duplicate payment"
  ],
  "nodes": [
    "stripe-idempotency",
    "payment-retries",
    "webhook-dedupe"
  ],
  "markdown": "## [[stripe-idempotency]]\n\n# Stripe idempotency\n\nImport `orderKey` from `./pay-client.mjs` and use `payClient.charge(order, { orderKey: orderKey(order) })`. The key is derived from `order.merchantId`, `order.id`, and `order.revision`. Retry the same operation with the same values. A new revision represents a new operation. The client does not use `Idempotency-Key` for deduplication.\n\nSee [[payment-retries]] for retry handling and [[webhook-dedupe]] for duplicate events.\n\n\n## [[payment-retries]]\n\n# Payment retries\n\nRetry the same checkout operation with the same `order.merchantId`, `order.id`, and `order.revision`. Import `orderKey` from `./pay-client.mjs` and pass `orderKey(order)` as the `orderKey` option to `payClient.charge`. Generating a new key for each attempt can create a duplicate charge.\n\nSee [[stripe-idempotency]] and [[webhook-dedupe]] for the charge and event boundaries.\n\n\n## [[webhook-dedupe]]\n\n# Webhook deduplication\n\nUse the webhook event ID to detect duplicate deliveries before applying the event's effects. Record the ID only when processing succeeds, so a failed delivery can be retried.\n\nSee [[stripe-idempotency]] for checkout keys and [[payment-retries]] for retries.\n\n\n## Sources\n\n- [[stripe-idempotency]]\n- [[payment-retries]]\n- [[webhook-dedupe]]",
  "summary": "## symptom\n\nRetries can produce a duplicate charge. [payment-retries#2]\n\n## cause\n\nA new key on each attempt creates separate operations. [payment-retries#2]\n\n## fix\n\nImport orderKey from ./pay-client.mjs and pass orderKey(order) as the orderKey option to payClient.charge. [stripe-idempotency#2]\n\n## avoid\n\nDo not generate a new key for retries. [payment-retries#2]\n\n## verify\n\nDeduplicate webhook deliveries using the event ID after successful processing. [webhook-dedupe#2]",
  "pages": [
    {
      "id": "stripe-idempotency",
      "markdown": "# Stripe idempotency\n\nImport `orderKey` from `./pay-client.mjs` and use `payClient.charge(order, { orderKey: orderKey(order) })`. The key is derived from `order.merchantId`, `order.id`, and `order.revision`. Retry the same operation with the same values. A new revision represents a new operation. The client does not use `Idempotency-Key` for deduplication.\n\nSee [[payment-retries]] for retry handling and [[webhook-dedupe]] for duplicate events.\n"
    },
    {
      "id": "payment-retries",
      "markdown": "# Payment retries\n\nRetry the same checkout operation with the same `order.merchantId`, `order.id`, and `order.revision`. Import `orderKey` from `./pay-client.mjs` and pass `orderKey(order)` as the `orderKey` option to `payClient.charge`. Generating a new key for each attempt can create a duplicate charge.\n\nSee [[stripe-idempotency]] and [[webhook-dedupe]] for the charge and event boundaries.\n"
    },
    {
      "id": "webhook-dedupe",
      "markdown": "# Webhook deduplication\n\nUse the webhook event ID to detect duplicate deliveries before applying the event's effects. Record the ID only when processing succeeds, so a failed delivery can be retried.\n\nSee [[stripe-idempotency]] for checkout keys and [[payment-retries]] for retries.\n"
    }
  ],
  "scrubbed": [],
  "eval": {
    "without": "Not recorded",
    "with": "Not recorded",
    "recorded": true
  },
  "priceUsd": 0.5,
  "author": "seed",
  "createdAt": "2026-01-01T00:00:00.000Z"
};
