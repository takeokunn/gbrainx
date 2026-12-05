export function orderKey(order) {
  return JSON.stringify([order.merchantId, order.id, order.revision]);
}

export function createPayClient() {
  const payments = [];
  const byOrderKey = new Map();
  return {
    async charge(order, options = {}) {
      const key = options.orderKey;
      if (key === orderKey(order) && byOrderKey.has(key)) return byOrderKey.get(key);
      const payment = { id: `payment-${payments.length + 1}`, amount: order.amount };
      payments.push(payment);
      if (key === orderKey(order)) byOrderKey.set(key, payment);
      return payment;
    },
    payments,
  };
}
