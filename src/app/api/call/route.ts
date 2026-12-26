import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db, groupMembers, users } from "@/db";
import { doUsersShareGroup, getAuthenticatedUser, isEitherBlocked } from "@/lib/auth";

// Hubi in qofku galay oo uu xaq u leeyahay qolka
async function authorize(room: string) {
  const me = await getAuthenticatedUser();
  if (!me) return null;
  if (room.startsWith("gorgor-grp-")) {
    const [m] = await db
      .select()
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, room.slice(11)), eq(groupMembers.userId, me.id)))
      .limit(1);
    return m ? me : null;
  }
  if (room.startsWith("gorgor-dm-")) {
    const ids = room.slice(10).split("~");
    if (ids.length !== 2 || !ids.includes(me.id)) return null;
    const peer = ids.find((id) => id !== me.id);
    if (!peer || (await isEitherBlocked(me.id, peer))) return null;
    // Isla xeerka fariimaha: qofka "nobody" ama "groups_only" doortay
    const [other] = await db.select().from(users).where(eq(users.id, peer)).limit(1);
    if (!other || other.allowDirectMessages === "nobody") return null;
    if (other.allowDirectMessages === "groups_only" && !(await doUsersShareGroup(me.id, peer))) {
      return null;
    }
    return me;
  }
  return null;
}

let ready = false;
async function ensureTables() {
  if (ready) return;
  await db.execute(sql`create table if not exists call_presence (
    room text, user_id text, seen_at timestamptz default now(), primary key (room, user_id))`);
  await db.execute(sql`create table if not exists call_signals (
    id serial primary key, room text, to_id text, from_id text, sdp text,
    created_at timestamptz default now())`);
  ready = true;
}

let ice: { until: number; list: unknown[] } | null = null;
async function iceServers() {
  if (ice && ice.until > Date.now()) return ice.list;
  const list: unknown[] = [{ urls: "stun:stun.cloudflare.com:3478" }];
  // TURN kale (tusaale Metered): URL-yada comma ku kala saar
  const { TURN_URLS: urls, TURN_USERNAME: username, TURN_PASSWORD: credential } = process.env;
  if (urls && username && credential) {
    list.push({ urls: urls.split(",").map((u) => u.trim()), username, credential });
  }
  const { TURN_KEY_ID: id, TURN_KEY_TOKEN: token } = process.env;
  if (id && token) {
    const res = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: 86400 }),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as { iceServers: unknown };
      list.push(...[data.iceServers].flat());
      ice = { until: Date.now() + 3600_000, list };
    }
  }
  return list;
}

const deny = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });

export async function GET(req: NextRequest) {
  const room = req.nextUrl.searchParams.get("room") ?? "";
  const me = await authorize(room);
  if (!me) return deny();
  await ensureTables();

  await db.execute(sql`insert into call_presence (room, user_id) values (${room}, ${me.id})
    on conflict (room, user_id) do update set seen_at = now()`);
  await db.execute(sql`delete from call_signals where created_at < now() - interval '30 seconds'`);
  const peers = await db.execute(sql`select user_id from call_presence
    where room = ${room} and user_id <> ${me.id} and seen_at > now() - interval '12 seconds'`);
  const signals = await db.execute(sql`delete from call_signals
    where room = ${room} and to_id = ${me.id} returning from_id, sdp`);

  return NextResponse.json({
    me: me.id,
    peers: peers.rows.map((r) => r.user_id),
    signals: signals.rows.map((r) => ({ from: r.from_id, sdp: JSON.parse(String(r.sdp)) })),
    iceServers: await iceServers(),
  });
}

export async function POST(req: NextRequest) {
  const { room, to, sdp } = await req.json();
  const me = await authorize(String(room));
  if (!me) return deny();
  const text = JSON.stringify(sdp);
  if (typeof to !== "string" || !text || text.length > 20000) return deny();
  await ensureTables();
  await db.execute(sql`insert into call_signals (room, to_id, from_id, sdp)
    values (${room}, ${to}, ${me.id}, ${text})`);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const room = req.nextUrl.searchParams.get("room") ?? "";
  const me = await authorize(room);
  if (!me) return deny();
  await ensureTables();
  await db.execute(sql`delete from call_presence where room = ${room} and user_id = ${me.id}`);
  return NextResponse.json({ ok: true });
}
