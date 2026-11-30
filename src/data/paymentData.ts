export type PaymentMethodId = 'cash' | 'transfer' | 'card' | 'kushki';

export interface PaymentMethod {
  id: PaymentMethodId;
  name: string;
  description: string;
  icon: string;
}

export const PAYMENT_METHODS: PaymentMethod[] = [
  {
    id: 'cash',
    name: 'Efectivo / WhatsApp',
    description: 'Pagas al recibir tu pedido o en el local',
    icon: '💵',
  },
  {
    id: 'transfer',
    name: 'Transferencia',
    description: 'Transfiere y envíanos el comprobante',
    icon: '🏦',
  },
  {
    id: 'card',
    name: 'Mercado Pago',
    description: 'Débito o crédito vía Mercado Pago',
    icon: '💳',
  },
  {
    id: 'kushki',
    name: 'Tarjeta (Kushki)',
    description: 'Débito o crédito con cobro seguro',
    icon: '💠',
  },
];

/**
 * Datos bancarios del local.
 * Se configuran en Vercel (Settings → Environment Variables) sin tocar código:
 *   NEXT_PUBLIC_BANK_NAME, NEXT_PUBLIC_BANK_ACCOUNT_TYPE,
 *   NEXT_PUBLIC_BANK_ACCOUNT_NUMBER, NEXT_PUBLIC_BANK_HOLDER, NEXT_PUBLIC_BANK_ID
 * Si no hay número de cuenta, el checkout pide los datos por WhatsApp.
 */
const bankAccountNumber = (process.env.NEXT_PUBLIC_BANK_ACCOUNT_NUMBER || '').trim();

export const BANK_ACCOUNT = {
  bank: process.env.NEXT_PUBLIC_BANK_NAME || 'Banco Pichincha',
  accountType: process.env.NEXT_PUBLIC_BANK_ACCOUNT_TYPE || 'Cuenta de Ahorros',
  accountNumber: bankAccountNumber,
  holder: process.env.NEXT_PUBLIC_BANK_HOLDER || "Moro's Comidas Rápidas",
  idNumber: process.env.NEXT_PUBLIC_BANK_ID || '',
};

/** true solo cuando el dueño configuró una cuenta bancaria real. */
export const BANK_CONFIGURED = bankAccountNumber.length > 0;

/**
 * Link de pago fijo de Mercado Pago (opcional, alternativo rápido).
 * Se configura en Vercel como NEXT_PUBLIC_MERCADOPAGO_LINK.
 * Si está vacío, el pago con tarjeta usa la API interna (/api/pagos).
 */
export const MERCADOPAGO_LINK =
  process.env.NEXT_PUBLIC_MERCADOPAGO_LINK || '';

/**
 * KUSHKI — procesador de tarjetas (Ecuador).
 * Consigue tus credenciales en https://www.kushkipagos.com
 *   - Usa las de PRUEBA primero, luego las productivas.
 *
 * Modo 1 (rápido): pega tu link de cobro/Cajita en NEXT_PUBLIC_KUSHKI_PAYMENT_LINK
 *   y el botón abre ese link. Sin código extra.
 * Modo 2 (integrado): define NEXT_PUBLIC_KUSHKI_PUBLIC_KEY (frontend)
 *   + KUSHKI_PRIVATE_KEY (servidor) y la web cobra la tarjeta aquí mismo.
 */
export const KUSHKI_PAYMENT_LINK =
  process.env.NEXT_PUBLIC_KUSHKI_PAYMENT_LINK || '';
export const KUSHKI_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_KUSHKI_PUBLIC_KEY || '';
export const KUSHKI_ENV =
  process.env.NEXT_PUBLIC_KUSHKI_ENV === 'production' ? 'production' : 'test';
