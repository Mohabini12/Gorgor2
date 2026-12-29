"use client";

import { useEffect, useRef, useState } from "react";

type Poll = {
  me: string;
  peers: string[];
  signals: { from: string; sdp: RTCSessionDescriptionInit }[];
  iceServers: RTCIceServer[];
};

// Sug ilaa ICE la ururiyo (ugu badnaan 3 ilbiriqsi)
const gathered = (pc: RTCPeerConnection) =>
  new Promise<void>((done) => {
    if (pc.iceGatheringState === "complete") return done();
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") done();
    });
    setTimeout(done, 3000);
  });

export function VoiceCall({ room, onClose }: { room: string; onClose: () => void }) {
  const [status, setStatus] = useState("Waa la xiriirayaa...");
  const [muted, setMuted] = useState(false);
  const mic = useRef<MediaStream | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const conns = new Map<string, RTCPeerConnection>();
    const audios = new Map<string, HTMLAudioElement>();

    const drop = (id: string) => {
      conns.get(id)?.close();
      conns.delete(id);
      const a = audios.get(id);
      if (a) a.srcObject = null;
      audios.delete(id);
    };

    const send = (body: object) =>
      fetch("/api/call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room, ...body }),
      });

    const connect = (id: string, iceServers: RTCIceServer[]) => {
      drop(id);
      const pc = new RTCPeerConnection({ iceServers });
      mic.current!.getTracks().forEach((tr) => pc.addTrack(tr, mic.current!));
      pc.ontrack = (e) => {
        const a = new Audio();
        a.autoplay = true;
        a.srcObject = e.streams[0];
        a.play().catch(() => {});
        audios.set(id, a);
      };
      conns.set(id, pc);
      return pc;
    };

    const poll = async () => {
      try {
        const res = await fetch(`/api/call?room=${encodeURIComponent(room)}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error();
        const data: Poll = await res.json();
        if (stopped) return;

        for (const { from, sdp } of data.signals) {
          if (sdp.type === "offer") {
            const pc = connect(from, data.iceServers);
            await pc.setRemoteDescription(sdp);
            await pc.setLocalDescription(await pc.createAnswer());
            await gathered(pc);
            await send({ to: from, sdp: pc.localDescription });
          } else {
            const pc = conns.get(from);
            if (pc?.signalingState === "have-local-offer") {
              await pc.setRemoteDescription(sdp);
            }
          }
        }

        for (const id of data.peers) {
          const state = conns.get(id)?.connectionState;
          // Hal dhinac oo keliya ayaa bilaaba (offer)
          if (data.me < id && (!state || state === "failed")) {
            const pc = connect(id, data.iceServers);
            await pc.setLocalDescription(await pc.createOffer());
            await gathered(pc);
            await send({ to: id, sdp: pc.localDescription });
          }
        }
        [...conns.keys()].filter((id) => !data.peers.includes(id)).forEach(drop);
        const link = [...conns.values()].map((pc) => pc.connectionState).join(", ");
        const turn = data.iceServers.some((i) => String(i.urls).includes("turn"));
        setStatus(
          data.peers.length
            ? `${data.peers.length + 1} qof | xiriir: ${link || "sugaya"} | TURN: ${turn ? "haa" : "maya"}`
            : "Waa la sugayaa..."
        );
      } catch {
        if (!stopped) setStatus("Xiriirku wuu go'ay, waa la isku dayayaa...");
      }
      if (!stopped) timer = setTimeout(poll, 2000);
    };

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (stopped) return stream.getTracks().forEach((tr) => tr.stop());
        mic.current = stream;
        poll();
      })
      .catch(() => setStatus("Microphone-ka lama oggola"));

    return () => {
      stopped = true;
      clearTimeout(timer);
      [...conns.keys()].forEach(drop);
      mic.current?.getTracks().forEach((tr) => tr.stop());
      mic.current = null;
      fetch(`/api/call?room=${encodeURIComponent(room)}`, { method: "DELETE" }).catch(() => {});
    };
  }, [room]);

  const toggleMute = () => {
    mic.current?.getAudioTracks().forEach((tr) => (tr.enabled = muted));
    setMuted(!muted);
  };

  return (
    <div className="fixed inset-x-3 top-3 z-[60] rounded-2xl bg-[#0D1B30] border border-emerald-400/45 p-3 flex items-center justify-between gap-2">
      <span className="text-xs text-white">{status}</span>
      <div className="flex gap-2 shrink-0">
        <button type="button" onClick={toggleMute} className="min-h-[40px] px-3 rounded-xl bg-[#132642] text-xs text-white">
          {muted ? "Fur codka" : "Aamusi"}
        </button>
        <button type="button" onClick={onClose} className="min-h-[40px] px-3 rounded-xl bg-red-500 text-xs font-semibold text-white">
          Ka bax
        </button>
      </div>
    </div>
  );
}
