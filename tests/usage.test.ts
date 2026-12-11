import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { createClient } from "@libsql/client";
import { clientIp, createQuota, hashIp } from "../src/lib/usage.ts";

// Base temporal en un archivo (nunca local.db ni Turso).
const dir = mkdtempSync(join(tmpdir(), "facturas-usage-"));
after(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
const freshDb = () => createClient({ url: `file:${join(dir, `t${n++}.db`)}` });
const count = async (db: ReturnType<typeof freshDb>, key: string, day: string) =>
  (await db.execute({ sql: "SELECT count FROM usage WHERE key = ? AND day = ?", args: [key, day] })).rows[0]?.count ?? 0;

const DAY = "2026-12-11";

describe("cupo diario", () => {
  test("por persona: corta en el tope y no toca el global al rechazar", async () => {
    const db = freshDb();
    const quota = createQuota(db, { perIp: 3, global: 100 });
    for (let i = 0; i < 3; i++) assert.equal(await quota.take("A", DAY), "ok");
    assert.equal(await quota.take("A", DAY), "ip");
    assert.equal(await quota.take("A", DAY), "ip");
    assert.equal(await count(db, "ip:A", DAY), 3);
    assert.equal(await count(db, "global", DAY), 3);
  });

  test("global: corta entre todos y deshace lo de la persona", async () => {
    const db = freshDb();
    const quota = createQuota(db, { perIp: 10, global: 4 });
    for (let i = 0; i < 3; i++) assert.equal(await quota.take("A", DAY), "ok");
    assert.equal(await quota.take("B", DAY), "ok");
    assert.equal(await quota.take("B", DAY), "global");
    assert.equal(await count(db, "global", DAY), 4);
    assert.equal(await count(db, "ip:B", DAY), 1); // el rechazo no le sumó
  });

  test("al día siguiente arranca de cero y se borran los días viejos", async () => {
    const db = freshDb();
    const quota = createQuota(db, { perIp: 1, global: 100 });
    assert.equal(await quota.take("A", "2026-12-01"), "ok");
    assert.equal(await quota.take("A", "2026-12-01"), "ip");
    assert.equal(await quota.take("A", "2026-12-02"), "ok");
    assert.equal(await quota.take("A", "2026-12-11"), "ok");
    // Quedan solo los últimos 7 días.
    const days = (await db.execute("SELECT DISTINCT day FROM usage ORDER BY day")).rows.map((r) => r.day);
    assert.deepEqual(days, ["2026-12-11"]);
  });

  test("refund devuelve el lugar de la persona, no el global, y nunca baja de 0", async () => {
    const db = freshDb();
    const quota = createQuota(db, { perIp: 2, global: 100 });
    await quota.take("A", DAY);
    await quota.take("A", DAY);
    assert.equal(await quota.take("A", DAY), "ip");
    await quota.refund("A", DAY);
    assert.equal(await quota.take("A", DAY), "ok");
    assert.equal(await count(db, "global", DAY), 3);
    await quota.refund("B", DAY); // nunca pidió: no queda negativo ni crea filas
    assert.equal(await count(db, "ip:B", DAY), 0);
  });

  test("muchos pedidos seguidos no pasan el tope", async () => {
    const db = freshDb();
    const quota = createQuota(db, { perIp: 5, global: 100 });
    const results = [];
    for (let i = 0; i < 8; i++) results.push(await quota.take("A", DAY));
    assert.equal(results.filter((r) => r === "ok").length, 5);
  });
});

test("si crear la tabla falla una vez, el próximo pedido lo reintenta", async () => {
  const db = freshDb();
  let failNext = true;
  // Envuelve la base: el primer CREATE TABLE falla como si Turso no respondiera.
  const flaky = new Proxy(db, {
    get(target, prop, receiver) {
      if (prop === "execute") {
        return (stmt: Parameters<typeof db.execute>[0]) => {
          if (failNext && String(stmt).startsWith("CREATE TABLE")) {
            failNext = false;
            return Promise.reject(new Error("Turso no responde"));
          }
          return target.execute(stmt);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const quota = createQuota(flaky, { perIp: 5, global: 100 });
  await assert.rejects(quota.take("A", DAY), /no responde/);
  assert.equal(await quota.take("A", DAY), "ok");
});

describe("IP", () => {
  test("toma la primera de x-forwarded-for, o x-real-ip", () => {
    assert.equal(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" })), "1.2.3.4");
    assert.equal(clientIp(new Headers({ "x-real-ip": "5.6.7.8" })), "5.6.7.8");
    assert.equal(clientIp(new Headers()), "desconocida");
  });

  test("se guarda un resumen con sal, no la IP", () => {
    const h = hashIp("1.2.3.4", "sal");
    assert.match(h, /^[0-9a-f]{32}$/);
    assert.notEqual(h, hashIp("1.2.3.4", "otra"));
    assert.ok(!h.includes("1.2.3.4"));
  });
});
