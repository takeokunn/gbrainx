# Webhook deduplication

Use the webhook event ID to detect duplicate deliveries before applying the event's effects. Record the ID only when processing succeeds, so a failed delivery can be retried.

See [[stripe-idempotency]] for checkout keys and [[payment-retries]] for retries.
