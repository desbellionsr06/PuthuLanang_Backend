# Puthu Lanang REST API Reference

Base URL: `/api`

## Authentication

Protected endpoints use `Authorization: Bearer <JWT>`. Legacy customer endpoints also accept the compatibility token `server-token-<no_whatsapp>` with a valid `user_id` query or body field.

## Health

- `GET /` — service metadata and endpoint summary.
- `GET /api/health` — database and provider configuration health. Database credentials and hostnames are not returned.

## Authentication endpoints

- `POST /api/auth/user-login` — customer login.
- `POST /api/auth/user-register` — customer registration.
- `POST /api/auth/send-otp` — send OTP through the configured WhatsApp provider.
- `POST /api/auth/verify-otp` — verify OTP and optionally register a customer.
- `POST /api/auth/forgot-password` — reset password using OTP.
- `POST /api/auth/manager-token` — issue a staff JWT.
- `GET /api/auth/me` — authenticated customer profile.
- `PATCH /api/auth/profile` — update name.
- `PATCH /api/auth/change-password` — change password.
- `PATCH /api/auth/fcm-token` — update device push token.
- `POST /api/auth/verify-session` — verify a current session.

Common validation errors use HTTP 400 with:

```json
{"status":"error","success":false,"code":"VALIDATION_ERROR","message":"...","errors":[{"field":"...","detail":"..."}]}
```

## Menu

- `GET /api/menu` — public menu list.
- Admin routes under `/api/admin/menu` require owner, cashier, or manager authorization.
- `POST /api/admin/menu` — create menu item.
- `PATCH /api/admin/menu/:id` — update menu item.
- `DELETE /api/admin/menu/:id` — delete menu item.
- `PATCH /api/admin/menu/:id/image` — multipart image upload using field `image`.

Menu create fields support `name`/`nama`, `price`/`harga`, `category`/`kategori`, `description`/`deskripsi`, `stock`, `estimasi_waktu_kukus`, `takaran_porsi`, and `image`/`gambar`.

## Orders

- `POST /api/orders` — create order. Supported payment methods: `cash`, `qris`, `transfer`.
- `GET /api/orders` — current user's order history. Optional `status` query parameter.
- `GET /api/orders/:id` — invoice/detail lookup.
- `GET /api/orders/invoice/:order_id` — invoice/detail lookup.
- `PATCH /api/orders/:id/complete` — mark an eligible order complete.

Order items support `id`, `quantity` or `qty`, `nama` or `name`, and `harga` or `price`. Quantities must be integers from 1 to 99.

Numeric order IDs and `ORD-<id>` identifiers are accepted where ID parameters are documented.

## Admin orders and users

- `GET /api/admin/orders` — list orders; optional `status` filter.
- `PATCH /api/admin/orders/:id/status` — update status. Supported statuses:
  `Menunggu Pembayaran`, `Baru`, `Diproses`, `Sedang Dikukus`, `Selesai`, `Dibatalkan`.
- `GET /api/admin/users` — list users.
- `GET /api/admin/users/:id/orders` — list a user's orders.
- `GET /api/admin/stats` — dashboard totals.
- `GET /api/admin/sales-chart?days=7` — sales chart data.

## AI

- `POST /api/ai/queue-estimator` — estimate queue conditions.
- `POST /api/ai/recommendation` — obtain menu recommendations.
- `GET /api/ai/verified-latest` — latest verified AI output.
- `GET /api/ai/logs` — AI logs for authorized staff.
- `PATCH /api/ai/logs/:id/verify` — verify or reject AI output.

## Payments

- `POST /api/payment/create-charge` — create a Midtrans-compatible Snap charge request.
  Supported fields: `gross_amount`, `customer_name`, `customer_phone`, and `payment_method`.

## Notifications

- `GET /api/notifications/me` — authenticated user's notification history.
- `PATCH /api/notifications/read-all` — mark all notifications read.

## Standard errors

- `400` — malformed request or validation failure.
- `401` — missing, invalid, or expired authentication.
- `403` — insufficient role or access.
- `404` — endpoint or resource not found.
- `500` — unexpected internal error; production responses do not expose stack traces or raw database details.
