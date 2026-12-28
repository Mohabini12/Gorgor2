"use client";

import { useCallback, useEffect, useState } from "react";
import "@/lib/api";

type Row = { id: string; username: string; email: string; allowed: boolean };

export default function GroupPermissionsPage() {
  const [users, setUsers] = useState<Row[]>([]);
  const [note, setNote] = useState("Waa la soo rarayaa...");

  const load = useCallback(async () => {
    const res = await fetch("/api/group-creators", { cache: "no-store" });
    if (!res.ok) return setNote("Admin access required.");
    const data = await res.json();
    setUsers(data.users);
    setNote("");
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (u: Row) => {
    const res = await fetch("/api/group-creators", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id, allowed: !u.allowed }),
    });
    if (!res.ok) return setNote("Lama keydin karin.");
    load();
  };

  return (
    <main className="min-h-screen bg-[#08111F] text-white p-4 space-y-3">
      <div className="flex justify-between">
        <h1 className="text-xl font-bold">Ogolaanshaha kooxaha</h1>
        <a href="/admin" className="underline">Admin</a>
      </div>
      {note && <p>{note}</p>}
      {users.map((u) => (
        <div key={u.id} className="flex items-center justify-between gap-2 rounded-xl bg-[#0D1B30] p-3">
          <div className="min-w-0">
            <p className="truncate font-semibold">{u.username}</p>
            <p className="truncate text-xs text-white/60">{u.email}</p>
          </div>
          <button
            type="button"
            onClick={() => toggle(u)}
            className={`shrink-0 rounded-lg px-3 py-2 text-sm ${u.allowed ? "bg-emerald-600" : "bg-[#132642]"}`}
          >
            {u.allowed ? "Waa loo oggol yahay ✓" : "Oggolow"}
          </button>
        </div>
      ))}
    </main>
  );
}
