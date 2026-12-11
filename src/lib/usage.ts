import { createHash } from "node:crypto";
import type { Client } from "@libsql/client";

// Cupo diario de la demo, para no quemar la cuota gratis de Gemini:
// 20 facturas por persona (IP) y 300 entre todos, por día (hora de Uruguay).
// Se cuenta ANTES de llamar a la IA. Si Google está saturado (la IA no contestó),
// se le devuelve el lugar a la persona con refund; el global no se devuelve, así
// una caída de Google no se convierte en reintentos sin tope.
// Un archivo inválido no llega acá, así que no cuenta.

export const LIMITS = { perIp: 20, global: 300 };
export type QuotaResult = "ok" | "ip" | "global";
export type Quota = {
  take: (ipKey: string, day: string) => Promise<QuotaResult>;
  refund: (ipKey: string, day: string) => Promise<void>;
};

const KEEP_DAYS = 7;

export function createQuota(db: Client, limits = LIMITS): Quota {
  let ready: Promise<unknown> | null = null;
  // Se crea la tabla una vez por instancia; si falla, el próximo pedido lo vuelve a intentar.
  const setup = () =>
    (ready ??= db
      .execute("CREATE TABLE IF NOT EXISTS usage (key TEXT NOT NULL, day TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (key, day))")
      .catch((error) => {
        ready = null;
        throw error;
      }));

  const take = async (ipKey: string, day: string): Promise<QuotaResult> => {
    await setup();
    // Todo en una transacción: si el global no da, se deshace lo de la IP.
    const tx = await db.transaction("write");
    try {
      // Suma 1 solo si no llegó al tope; si llegó, no devuelve fila.
      const bump = async (key: string, max: number) =>
        (
          await tx.execute({
            sql: `INSERT INTO usage (key, day, count) VALUES (?, ?, 1)
                  ON CONFLICT (key, day) DO UPDATE SET count = count + 1 WHERE count < ?
                  RETURNING count`,
            args: [key, day, max],
          })
        ).rows.length > 0;

      if (!(await bump(`ip:${ipKey}`, limits.perIp))) {
        await tx.rollback();
        return "ip";
      }
      if (!(await bump("global", limits.global))) {
        await tx.rollback();
        return "global";
      }
      await tx.execute({ sql: "DELETE FROM usage WHERE day < ?", args: [daysBefore(day, KEEP_DAYS)] });
      await tx.commit();
      return "ok";
    } catch (error) {
      await tx.rollback().catch(() => {});
      throw error;
    } finally {
      tx.close();
    }
  };

  const refund = async (ipKey: string, day: string) => {
    await setup();
    await db.execute({ sql: "UPDATE usage SET count = count - 1 WHERE key = ? AND day = ? AND count > 0", args: [`ip:${ipKey}`, day] });
  };

  return { take, refund };
}

function daysBefore(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
}

// IP de quien llama. En Vercel, x-forwarded-for la pone Vercel (no la puede inventar el cliente).
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0].trim() || headers.get("x-real-ip") || "desconocida";
}

// No se guarda la IP: solo un resumen con sal (no se puede volver atrás).
export function hashIp(ip: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}
