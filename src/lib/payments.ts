import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Movimientos de inventario al confirmar o rechazar un pago en línea.
 * Se usan tanto en el cobro con Kushki como en el webhook de Mercado Pago.
 */

const now = () => new Date().toISOString();

interface OrderRow {
  id: string;
  status: string | null;
  stock_state: string | null;
  payment_status: string | null;
  coupon_code?: string | null;
  user_id?: string | null;
  total?: number | null;
}

/**
 * Devuelve el uso de un cupón cuando el pedido se cancela o el pago se rechaza.
 * Así un cupón con límite de usos no se gasta con pedidos que nunca se pagaron.
 */
export async function rollbackCouponUse(svc: SupabaseClient, code?: string | null): Promise<void> {
  const couponCode = String(code || '').trim();
  if (!couponCode) return;

  const { data: coupon } = await svc
    .from('coupons')
    .select('id,used_count')
    .ilike('code', couponCode)
    .maybeSingle();

  if (!coupon) return;

  await svc
    .from('coupons')
    .update({ used_count: Math.max(0, (Number(coupon.used_count) || 0) - 1) })
    .eq('id', coupon.id);
}

/**
 * Revierte el sello y los totales del Club cuando un pedido se cancela.
 * No toca perfiles de invitados ni club con sello automático desactivado.
 */
export async function rollbackOrderRewards(
  svc: SupabaseClient,
  order: Pick<OrderRow, 'user_id' | 'total'>
): Promise<void> {
  if (!order.user_id) return;

  const { data: prof } = await svc
    .from('profiles')
    .select('stamps,total_orders,total_spent')
    .eq('id', order.user_id)
    .maybeSingle();

  if (!prof) return;

  const { data: club } = await svc
    .from('club_settings')
    .select('auto_stamp')
    .eq('id', 1)
    .maybeSingle();

  const autoStamp = (club as { auto_stamp?: boolean } | null)?.auto_stamp !== false;
  const patch: Record<string, unknown> = {
    total_orders: Math.max(0, (Number(prof.total_orders) || 0) - 1),
    total_spent: Math.max(0, Math.round(((Number(prof.total_spent) || 0) - (Number(order.total) || 0)) * 100) / 100),
  };

  if (autoStamp) patch.stamps = Math.max(0, (Number(prof.stamps) || 0) - 1);

  await svc.from('profiles').update(patch).eq('id', order.user_id);
}


interface OrderItem {
  variantId?: string;
  components?: { variantId: string; qty: number }[];
  qty?: number;
}

/**
 * Descuenta el stock de un pedido que se pagó después de que su reserva
 * caducara. Solo toca variantes que manejan inventario.
 */
async function consumeOrderStock(svc: SupabaseClient, orderId: string): Promise<void> {
  const { data: order } = await svc.from('orders').select('items').eq('id', orderId).maybeSingle();
  const items = (Array.isArray(order?.items) ? order.items : []) as OrderItem[];

  const wanted = new Map<string, number>();
  for (const item of items) {
    if (item.components?.length) {
      for (const c of item.components) {
        if (!c.variantId) continue;
        wanted.set(c.variantId, (wanted.get(c.variantId) || 0) + (Number(c.qty) || 1));
      }
    } else if (item.variantId) {
      wanted.set(item.variantId, (wanted.get(item.variantId) || 0) + (Number(item.qty) || 1));
    }
  }
  if (!wanted.size) return;

  const { data: variants } = await svc
    .from('product_variants')
    .select('id,manage_stock')
    .in('id', [...wanted.keys()]);
  const managed = new Set((variants || []).filter((v) => v.manage_stock).map((v) => v.id));

  for (const [variantId, qty] of wanted) {
    if (!managed.has(variantId)) continue;
    await svc.rpc('adjust_stock', { p_variant: variantId, p_delta: -qty, p_reason: 'sale' });
  }
}

/**
 * Pago aprobado: convierte la reserva en salida real de stock y
 * deja el pedido como pagado y confirmado.
 */
export async function markOrderPaid(svc: SupabaseClient, orderId: string): Promise<boolean> {
  const { data: order } = await svc
    .from('orders')
    .select('id,status,stock_state,payment_status')
    .eq('id', orderId)
    .maybeSingle<OrderRow>();

  if (!order) return false;

  const stockState = order.stock_state || 'reserved';
  const patch: Record<string, unknown> = {
    payment_status: 'paid',
    paid_at: now(),
    updated_at: now(),
  };

  if (!order.status || order.status === 'pending' || order.status === 'cancelled') {
    patch.status = 'confirmed';
  }

  if (stockState === 'reserved') {
    const { data: reservations } = await svc
      .from('stock_reservations')
      .select('id')
      .eq('order_id', orderId)
      .eq('released', false);

    for (const r of reservations || []) {
      await svc.rpc('commit_reservation', { p_reservation: r.id });
    }
    patch.stock_state = 'committed';
  } else if (stockState === 'released') {
    // La reserva caducó antes del pago: descontamos el stock ahora.
    await consumeOrderStock(svc, orderId);
    patch.stock_state = 'committed';
  }

  const { error } = await svc.from('orders').update(patch).eq('id', orderId);
  return !error;
}

/**
 * Pago rechazado: cancela el pedido y libera el stock reservado.
 * Nunca toca un pedido que ya está pagado.
 */
export async function releaseOrderAfterDecline(svc: SupabaseClient, orderId: string): Promise<void> {
  const { data: order } = await svc
    .from('orders')
    .select('id,status,stock_state,payment_status,coupon_code,user_id,total')
    .eq('id', orderId)
    .maybeSingle<OrderRow>();

  if (!order || order.payment_status === 'paid') return;

  const alreadyCancelled = order.status === 'cancelled';

  if ((order.stock_state || 'reserved') === 'reserved') {
    const { data: reservations } = await svc
      .from('stock_reservations')
      .select('id')
      .eq('order_id', orderId)
      .eq('released', false);

    for (const r of reservations || []) {
      await svc.rpc('release_reservation', { p_reservation: r.id });
    }
  }

  await svc
    .from('orders')
    .update({
      status: 'cancelled',
      payment_status: 'failed',
      stock_state: 'released',
      updated_at: now(),
    })
    .eq('id', orderId);

  // Solo la primera cancelación devuelve cupón y sellos (idempotente).
  if (!alreadyCancelled) {
    await rollbackCouponUse(svc, order.coupon_code);
    await rollbackOrderRewards(svc, order);
  }
}
