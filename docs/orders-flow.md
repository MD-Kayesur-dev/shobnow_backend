# Order and manual payment flow

All routes use the `/api/v1` prefix. Customer routes require a logged-in user token. Admin routes require an active `ADMIN` account.

## Configure payment destinations

Set only real Shop Now merchant/account details in the backend `.env`, then restart the backend:

```env
PAYMENT_BKASH_NUMBER=
PAYMENT_NAGAD_NUMBER=
PAYMENT_ROCKET_NUMBER=
PAYMENT_BANK_DETAILS=
```

`GET /api/v1/orders/payment-methods` returns only methods with a destination configured. `POST /api/v1/orders` also returns the selected destination and the order number to use as the payment reference. The API does not treat `SUPPORT_PHONE` as a payment account.

## Customer checkout

Create an order with active product IDs and quantities. If a product has variants, select a variant ID. The backend reads prices from the database and atomically reserves stock; clients cannot set their own prices.

```json
{
  "items": [{ "productId": "PRODUCT_UUID", "quantity": 2 }],
  "recipientName": "Customer Name",
  "recipientPhone": "01712345678",
  "addressLine": "House and road, area",
  "city": "Dhaka",
  "area": "Dhanmondi",
  "paymentMethod": "BKASH"
}
```

The response includes `id`, readable `orderNumber`, calculated `total`, and `paymentInstructions.destination`. Transfer the exact total to that configured account, using `orderNumber` as the reference.

After transferring, submit the provider transaction ID and payer phone:

```http
POST /api/v1/orders/{orderId}/payment
```

```json
{
  "transactionId": "PROVIDER_TRANSACTION_ID",
  "payerPhone": "01712345678",
  "amount": 250.00
}
```

The amount must match the order total. This is a manual payment flow: submitting a transaction ID does not prove that money arrived. An admin must verify it in the bKash/Nagad/Rocket/bank merchant account before confirming payment.

## Admin's two confirmations

1. Find orders awaiting review with `GET /api/v1/admin/orders?status=PAYMENT_REVIEW` and open one with `GET /api/v1/admin/orders/{orderId}`. The submitted payment's `id` is the `paymentId`.
2. After checking the real transaction in the payment provider, call `POST /api/v1/admin/orders/{orderId}/confirm-payment` with `{ "paymentId": "...", "note": "..." }`. If the transaction does not match, use `POST /api/v1/admin/orders/{orderId}/reject-payment` with the same body.
3. Once the paid order is ready to be handed over, separately call `POST /api/v1/admin/orders/{orderId}/confirm-delivery` with an optional note. This means Shop Now has confirmed delivery preparation; it does not create a Pathao shipment or claim live courier tracking.

Every transition is recorded in the order timeline. Customers can list their orders with `GET /api/v1/orders` and view one order and its timeline using `GET /api/v1/orders/{orderId}`. The customer can cancel an unpaid order with `POST /api/v1/orders/{orderId}/cancel`; reserved stock is restored transactionally.

## Current limits

- Delivery fee is currently `0 BDT` because no delivery pricing or zones were provided.
- Courier booking, Pathao shipment IDs, tracking events, and webhooks are not part of this manual payment flow. Add them only after confirming the official merchant API credentials and endpoint specification.
