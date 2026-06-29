import { ShieldAlert, ServerOff, KeyRound, Globe, Radio } from "lucide-react";

export default function InfoPanel() {
  return (
    <div id="info-panel" className="mt-12 max-w-4xl mx-auto border border-white/5 bg-slate-900/10 rounded-xl p-6 md:p-8 backdrop-blur-sm">
      <h2 id="info-heading" className="text-xl md:text-2xl font-mono font-bold text-white tracking-tight mb-6 flex items-center gap-2">
        <KeyRound className="w-6 h-6 text-cyan-500" />
        CRYPTOGRAPHIC_ARCHITECTURE_AND_THREAT_MODEL
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left Col: Core Strengths */}
        <div className="space-y-5">
          <div className="flex gap-3 items-start">
            <div className="p-2 bg-emerald-500/10 rounded-sm text-emerald-400 shrink-0 mt-1">
              <ServerOff className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold font-mono tracking-wider text-slate-300 uppercase">Zero-Server Storage</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Files are streamed in real-time, segment-by-segment, straight from your browser memory to the receiver. No intermediate copy is ever uploaded, stored, or cached on any server.
              </p>
            </div>
          </div>

          <div className="flex gap-3 items-start">
            <div className="p-2 bg-cyan-500/10 rounded-sm text-cyan-400 shrink-0 mt-1">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold font-mono tracking-wider text-slate-300 uppercase">Two-Layer Explicit Trust</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                WebRTC secures transmission via DTLS by default. Wireline supercharges this with a client-side <span className="font-mono text-[10px] bg-white/5 border border-white/5 text-cyan-400 px-1 py-0.5 rounded-sm">AES-256-GCM</span> cipher. The random key resides in your URL hash fragment (<span className="font-mono text-[10px] bg-white/5 border border-white/5 text-cyan-400 px-1 py-0.5 rounded-sm">#key=...</span>), which is never sent to our server.
              </p>
            </div>
          </div>

          <div className="flex gap-3 items-start">
            <div className="p-2 bg-cyan-500/10 rounded-sm text-cyan-400 shrink-0 mt-1">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold font-mono tracking-wider text-slate-300 uppercase">Replay & Tamper Proof</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Each file chunk is tagged with an authenticated tag, utilizing a single-use random 8-byte session salt combined with a 4-byte big-endian monotonic counter as the IV. Chunks cannot be reordered or falsified.
              </p>
            </div>
          </div>
        </div>

        {/* Right Col: Threat Model & Limits */}
        <div className="space-y-5 border-t border-white/5 md:border-t-0 md:border-l md:pl-6 pt-5 md:pt-0">
          <div className="flex gap-3 items-start">
            <div className="p-2 bg-yellow-500/10 rounded-sm text-yellow-400 shrink-0 mt-1">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold font-mono tracking-wider text-slate-300 uppercase">Link Security & Expiry</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                The encryption key is embedded in the link. Anyone with the link/code can decrypt the transfer if they intercept it. Share this link only through channels you already trust (e.g., encrypted messaging apps).
              </p>
            </div>
          </div>

          <div className="flex gap-3 items-start">
            <div className="p-2 bg-yellow-500/10 rounded-sm text-yellow-400 shrink-0 mt-1">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold font-mono tracking-wider text-slate-300 uppercase">STUN/TURN Disclosures</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Peer discovery requires Google STUN servers, exposing your public IP to your peer and the STUN provider. If firewalls force fallback to an opaque TURN relay, packets are fully encrypted, but the relay still detects transport-level metadata (IPs, speeds, file volume).
              </p>
            </div>
          </div>

          <div className="flex gap-3 items-start">
            <div className="p-2 bg-yellow-500/10 rounded-sm text-yellow-400 shrink-0 mt-1">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold font-mono tracking-wider text-slate-300 uppercase">Compromised Endpoints</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Our cryptographic boundary secures the wire. It cannot protect against a compromised device (malware, keyloggers, or background screenshots on either machine).
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 pt-6 border-t border-white/5 text-center">
        <p className="text-slate-500 text-[10px] font-mono leading-relaxed uppercase">
          Wireline operates completely in memory. Code generator room limits and WebRTC session pairings expire instantly on completion. No database, logs, or disk caches are held on our servers.
        </p>
      </div>
    </div>
  );
}
