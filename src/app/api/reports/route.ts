import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db, messages, groupMembers } from "@/db";
import { getAuthenticatedUser } from "@/lib/auth";
import { requireAdmin, FORBIDDEN } from "@/lib/admin";

async function ensureTable() {
  await db.execute(sql`create table if not exists message_reports (
    message_id text primary key, reporter_id text, sender_id text, content text,
    created_at timestamptz default now())`);
}

// User-ku fariin uu arki karo ayuu soo sheegaa
export async function POST(req: NextRequest) {
  const me = await getAuthenticatedUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { messageId } = await req.json();
  const [msg] = await db.select().from(messages).where(eq(messages.id, String(messageId))).limit(1);
  let allowed = !!msg && msg.recipientId === me.id;
  if (msg?.groupId) {
    const [m] = await db.select().from(groupMembers)
      .where(and(eq(groupMembers.groupId, msg.groupId), eq(groupMembers.userId, me.id)))
      .limit(1);
    allowed = !!m;
  }
  if (!msg || !allowed) return NextResponse.json(FORBIDDEN, { status: 403 });
  await ensureTable();
  await db.execute(sql`insert into message_reports (message_id, reporter_id, sender_id, content)
    values (${msg.id}, ${me.id}, ${msg.senderId}, ${msg.content})
    on conflict (message_id) do nothing`);
  return NextResponse.json({ ok: true });
}

// Admin-ku wuxuu arkaa fariimaha la soo sheegay oo keliya
export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json(FORBIDDEN, { status: 403 });
  await ensureTable();
  const res = await db.execute(sql`select r.message_id, r.content, r.created_at,
    s.username as sender, p.username as reporter
    from message_reports r
    left join users s on s.id = r.sender_id
    left join users p on p.id = r.reporter_id
    order by r.created_at desc limit 100`);
  return NextResponse.json({ reports: res.rows });
}

export async function DELETE(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json(FORBIDDEN, { status: 403 });
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (req.nextUrl.searchParams.get("message") === "1") {
    await db.update(messages).set({ deletedAt: new Date() }).where(eq(messages.id, id));
  }
  await ensureTable();
  await db.execute(sql`delete from message_reports where message_id = ${id}`);
  return NextResponse.json({ ok: true });
}
