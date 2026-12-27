"use client";

import { useCallback, useEffect, useState } from "react";
import "@/lib/api";

type Report = {
  message_id: string;
  content: string;
  sender: string | null;
  reporter: string | null;
  created_at: string;
};

export default function ReportsPage() {
  const [list, setList] = useState<Report[]>([]);
  const [note, setNote] = useState("Waa la soo rarayaa...");

  const load = useCallback(async () => {
    const res = await fetch("/api/reports", { cache: "no-store" });
    if (!res.ok) return setNote("Admin access required.");
    const data = await res.json();
    setList(data.reports);
    setNote(data.reports.length ? "" : "Wax report ah ma jiraan.");
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (id: string, message: boolean) => {
    if (!confirm(message ? "Fariinta ma tirtiraa?" : "Report-ka ma iska dhaaftaa?")) return;
    await fetch(`/api/reports?id=${encodeURIComponent(id)}${message ? "&message=1" : ""}`, {
      method: "DELETE",
    });
    load();
  };

  return (
    <main className="min-h-screen bg-[#08111F] text-white p-4 space-y-3">
      <div className="flex justify-between">
        <h1 className="text-xl font-bold">Reports</h1>
        <a href="/admin" className="underline">Admin</a>
      </div>
      {note && <p>{note}</p>}
      {list.map((r) => (
        <div key={r.message_id} className="rounded-xl bg-[#0D1B30] p-3 space-y-2">
          <p className="text-xs text-white/60">
            Diray: {r.sender ?? "?"} · Soo sheegay: {r.reporter ?? "?"} ·{" "}
            {new Date(r.created_at).toLocaleString()}
          </p>
          <p className="break-words">{r.content || "(sawir ama location)"}</p>
          <div className="flex gap-2">
            <button type="button" className="rounded-lg bg-red-500 px-3 py-2 text-sm" onClick={() => remove(r.message_id, true)}>
              Tirtir fariinta
            </button>
            <button type="button" className="rounded-lg bg-[#132642] px-3 py-2 text-sm" onClick={() => remove(r.message_id, false)}>
              Iska dhaaf
            </button>
          </div>
        </div>
      ))}
    </main>
  );
}
