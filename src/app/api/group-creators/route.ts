import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireAdmin, FORBIDDEN } from "@/lib/admin";

async function ensureTable() {
  await db.execute(sql`create table if not exists group_creators (user_id text primary key)`);
}

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json(FORBIDDEN, { status: 403 });
  await ensureTable();
  const res = await db.execute(sql`select u.id, u.username, u.email,
    (g.user_id is not null) as allowed
    from users u left join group_creators g on g.user_id = u.id
    order by u.username`);
  return NextResponse.json({ users: res.rows });
}

export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json(FORBIDDEN, { status: 403 });
  const { userId, allowed } = await req.json();
  await ensureTable();
  if (allowed) {
    await db.execute(sql`insert into group_creators (user_id) values (${String(userId)})
      on conflict (user_id) do nothing`);
  } else {
    await db.execute(sql`delete from group_creators where user_id = ${String(userId)}`);
  }
  return NextResponse.json({ ok: true });
}
