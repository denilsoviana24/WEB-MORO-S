# Moro's · Comidas Rápidas (Tulcán)

Sitio web y tienda en línea de **Moro's**. Construido con Next.js (App Router),
React, Tailwind CSS y Supabase. Incluye menú, combos, carrito, cupones, Club
Moro's, pedidos por WhatsApp, correos automáticos y pagos en línea.

## Qué incluye

- **Catálogo y menú** servidos desde Supabase, con respaldo estático si la base
  no responde.
- **Carrito y checkout** en 4 pasos (datos, entrega, envío y pago).
- **Combos** editables desde el panel: productos, cantidades, % o precio fijo,
  fechas y disponibilidad según el stock real de cada componente.
- **Inventario** con reservas atómicas: al crear el pedido se reserva, al
  confirmar/pagar se descuenta y al cancelar se libera.
- **Cupones** por porcentaje o monto fijo, con compra mínima, límite de usos y
  caducidad. Se validan siempre en el servidor.
- **Club Moro's**: sellos por pedido, niveles y premio configurable.
- **Pagos**: efectivo, transferencia, Mercado Pago (Checkout Pro) y Kushki
  (tarjeta). Las pasarelas sin credenciales se ocultan solas en el checkout.
- **Correos**: aviso de pedido al local (Gmail SMTP con respaldo Resend),
  bienvenida a nuevas cuentas y suscripción a Mailchimp/Resend.
- **Panel admin** en `/admin`: productos, stock, combos, cupones, pedidos,
  clientes, mensajes, textos del Club y estadísticas.

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # completa tus claves
npm run dev
```

Abre http://localhost:3000. El panel está en http://localhost:3000/admin.

```bash
npm run build   # compila para producción
npm start       # sirve la compilación
```

## Variables de entorno

Todas están documentadas en `.env.example`. Como mínimo necesitas:

| Variable | Uso |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave pública (navegador) |
| `SUPABASE_SERVICE_KEY` | Clave de servicio (solo servidor) |
| `NEXT_PUBLIC_SITE_URL` | URL pública del sitio |
| `ADMIN_EMAILS` | Correos con acceso al panel |

Opcionales: `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`,
`NEXT_PUBLIC_KUSHKI_PUBLIC_KEY`, `KUSHKI_PRIVATE_KEY`, `KUSHKI_ENV`,
`GMAIL_USER`, `GMAIL_APP_PASSWORD`, `RESEND_API_KEY`, `RESEND_AUDIENCE_ID`,
`MAILCHIMP_API_KEY`, `MAILCHIMP_SERVER_PREFIX`, `MAILCHIMP_AUDIENCE_ID`,
`AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`.

Datos para transferencia bancaria (opcionales):

| Variable | Uso |
| --- | --- |
| `NEXT_PUBLIC_BANK_NAME` | Banco (ej. Banco Pichincha) |
| `NEXT_PUBLIC_BANK_ACCOUNT_TYPE` | Tipo de cuenta (Ahorros / Corriente) |
| `NEXT_PUBLIC_BANK_ACCOUNT_NUMBER` | Número de cuenta |
| `NEXT_PUBLIC_BANK_HOLDER` | Titular de la cuenta |
| `NEXT_PUBLIC_BANK_ID` | C.I./RUC del titular |

Si `NEXT_PUBLIC_BANK_ACCOUNT_NUMBER` está vacío, el checkout **no inventa**
datos: muestra un botón para coordinar la transferencia por WhatsApp.


> Las claves secretas van **solo** en el servidor (sin `NEXT_PUBLIC_`).

## Base de datos

Ejecuta los archivos de `supabase/` en el SQL Editor de Supabase, en este orden:

1. `migration_full.sql`
2. `migration_auth.sql`
3. `migration_shop.sql`
4. `migration_catalog.sql`
5. `migration_combos.sql`
6. `migration_club_editable.sql`
7. `migration_redemptions.sql`
8. `migration_usernames.sql`
9. `migration_variety_email.sql`

## Pagos

- **Mercado Pago**: crea una preferencia con una sola línea igual al total real
  del pedido (`orders.total`). El webhook `/api/pagos/webhook` verifica el monto
  y marca el pedido como pagado.
- **Kushki**: el navegador tokeniza la tarjeta con Kushki.js y el servidor cobra
  el total del pedido con `POST /api/pagos/kushki`. Si el banco rechaza, el
  pedido se cancela y el stock se libera.
- Sin credenciales, `/api/pagos` devuelve `{ mercadoPago: false, kushki: false }`
  y el checkout muestra solo efectivo y transferencia.

## Despliegue

El proyecto está pensado para Vercel:

```bash
npx vercel --prod
```

Configura las mismas variables de entorno en Vercel y ejecuta las migraciones
pendientes en Supabase.

## Estructura

```
src/app          rutas y API (App Router)
src/components   interfaz pública y paneles de administración
src/context      carrito, sesión, catálogo
src/lib          lógica de tienda, pagos, correos y Supabase
src/data         datos estáticos de respaldo
supabase         migraciones SQL
public           imágenes y logo
```
