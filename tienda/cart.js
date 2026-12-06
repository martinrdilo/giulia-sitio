/**
 * Lógica pura del carrito de la tienda. No toca el DOM ni el almacenamiento:
 * la misma implementación la importan los tests y la página (copiada a
 * web/dist/tienda/cart.js por `npm run sitio`).
 *
 * El carrito guarda solo `{ id, qty }` por producto y la entrega elegida.
 * Los precios siempre salen del catálogo, nunca de lo que quedó guardado.
 */

export const CART_STORAGE_KEY = "giulia.tienda.carrito.v1";
export const MIN_QTY = 1;
export const MAX_QTY = 99;
export const DEFAULT_ENTREGA = "retiro";

const pesos = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/** 12500 → "$ 12.500" */
export function formatPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) ? `$ ${pesos.format(n)}` : "";
}

export function emptyCart() {
  return { items: [], entrega: DEFAULT_ENTREGA };
}

export function findProducto(catalog, id) {
  const productos = Array.isArray(catalog?.productos) ? catalog.productos : [];
  return productos.find((producto) => producto?.id === id) ?? null;
}

function clampQty(qty) {
  const n = Math.trunc(Number(qty));
  if (!Number.isFinite(n)) return MIN_QTY;
  return Math.min(MAX_QTY, Math.max(MIN_QTY, n));
}

export function addItem(cart, id, qty = 1) {
  if (!id) return cart;
  const items = cart.items.map((item) => ({ ...item }));
  const existing = items.find((item) => item.id === id);
  if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + clampQty(qty));
  else items.push({ id, qty: clampQty(qty) });
  return { ...cart, items };
}

export function removeItem(cart, id) {
  return { ...cart, items: cart.items.filter((item) => item.id !== id) };
}

export function setQty(cart, id, qty) {
  if (!cart.items.some((item) => item.id === id)) return cart;
  return {
    ...cart,
    items: cart.items.map((item) => (item.id === id ? { ...item, qty: clampQty(qty) } : item)),
  };
}

export function setEntrega(cart, entrega) {
  return { ...cart, entrega: entrega === "envio" ? "envio" : DEFAULT_ENTREGA };
}

export function lineTotal(item, catalog) {
  const producto = findProducto(catalog, item?.id);
  return producto && Number.isFinite(producto.precio) ? producto.precio * item.qty : 0;
}

export function subtotal(cart, catalog) {
  return cart.items.reduce((sum, item) => sum + lineTotal(item, catalog), 0);
}

/** Costo de envío en pesos: 0 en retiro, el configurado en envío, null si se coordina. */
export function shippingCost(cart, catalog) {
  if (cart.entrega !== "envio") return 0;
  const costo = catalog?.entrega?.envioMdp?.costo;
  return typeof costo === "number" && Number.isFinite(costo) && costo >= 0 ? costo : null;
}

export function total(cart, catalog) {
  return subtotal(cart, catalog) + (shippingCost(cart, catalog) ?? 0);
}

export function itemCount(cart) {
  return cart.items.reduce((sum, item) => sum + item.qty, 0);
}

export function serialize(cart) {
  return JSON.stringify({
    entrega: cart.entrega,
    items: cart.items.map(({ id, qty }) => ({ id, qty })),
  });
}

function parse(raw) {
  try {
    const data = typeof raw === "string" ? JSON.parse(raw) : raw;
    return data && typeof data === "object" && Array.isArray(data.items) ? data : null;
  } catch {
    return null;
  }
}

/**
 * Reconstruye el carrito contra el catálogo actual: descarta ids que ya no
 * existen, recorta cantidades y vuelve a preciar. Nunca confía en lo guardado.
 */
export function deserialize(raw, catalog) {
  const cart = emptyCart();
  const data = parse(raw);
  if (!data) return cart;

  const quantities = new Map();
  for (const item of data.items) {
    if (!item || typeof item.id !== "string" || !findProducto(catalog, item.id)) continue;
    const qty = clampQty(item.qty);
    quantities.set(item.id, Math.min(MAX_QTY, (quantities.get(item.id) ?? 0) + qty));
  }

  return {
    entrega: data.entrega === "envio" ? "envio" : DEFAULT_ENTREGA,
    items: [...quantities.entries()].map(([id, qty]) => ({ id, qty })),
  };
}

/** Cantidad total guardada, sin catálogo: la usa el badge del encabezado. */
export function storedItemCount(raw) {
  const data = parse(raw);
  if (!data) return 0;
  return data.items.reduce((sum, item) => {
    const qty = Number(item?.qty);
    return Number.isFinite(qty) && qty > 0 ? sum + Math.min(MAX_QTY, Math.trunc(qty)) : sum;
  }, 0);
}
