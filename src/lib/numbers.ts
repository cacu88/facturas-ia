// Montos escritos a mano en la tabla, como los escribe alguien en Uruguay/Argentina:
// "1220,50", "1.220,50", "1220.5", "1,220.50", "1.500" (mil quinientos), "-50".
// Devuelve el número, null si está vacío, o undefined si no se entiende.

export const MAX_AMOUNT = 1e12;

export function parseAmount(raw: string): number | null | undefined {
  const s = raw.replace(/\s/g, "");
  if (s === "") return null;

  let normalized: string;
  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    // El último separador es el decimal; el otro, de miles.
    const [decimal, thousands] = comma > dot ? [",", "."] : [".", ","];
    normalized = s.split(thousands).join("").replace(decimal, ".");
  } else if (comma >= 0) {
    normalized = s.replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    normalized = s.replaceAll(".", ""); // "1.500" = mil quinientos
  } else {
    normalized = s;
  }

  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return undefined;
  const n = Number(normalized);
  // Tope razonable: "9" × 400 daría Infinity y saldría así en la planilla.
  return Number.isFinite(n) && Math.abs(n) < MAX_AMOUNT ? n : undefined;
}
