export async function checkout(payClient, order) {
  return payClient.charge(order, { "Idempotency-Key": order.id });
}
