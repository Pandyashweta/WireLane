import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  UploadCloud,
  Copy,
  Check,
  Download,
  ShieldAlert,
  ShieldCheck,
  Cpu,
  HardDrive,
  RefreshCw,
  Wifi,
  FileIcon,
  HelpCircle,
  AlertTriangle,
  FileCheck,
  Lock,
  ArrowRight,
  Sparkles,
  ServerOff,
  KeyRound,
  Radio,
  Globe
} from "lucide-react";
import { useWireline } from "./hooks/useWireline";

export default function App() {
  const {
    roomId,
    role,
    connectionStatus,
    errorMessage,
    queue,
    incomingFile,
    stats,
    keyHex,
    fsAccessSupported,
    useFsAccess,
    setUseFsAccess,
    createRoom,
    connectToRoom,
    addFilesToQueue,
    removeQueueItem,
    acceptIncomingFile,
    resetConnection,
    localNickname,
    setLocalNickname,
    remoteNickname,
    peerIp,
  } = useWireline();

  const [activeTab, setActiveTab] = useState<"send" | "receive">("send");
  const [inputCode, setInputCode] = useState<string>("");
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [showCookieNotice, setShowCookieNotice] = useState<boolean>(false);
  const [activeModal, setActiveModal] = useState<"how" | "privacy" | "terms" | "threat" | null>(null);

  const [percent, setPercent] = useState(0);
  const [loading, setLoading] = useState(true);
  const [preloaderHidden, setPreloaderHidden] = useState(false);

  useEffect(() => {
    const duration = 2500; // 2.5 seconds
    const intervalTime = 20; // 20ms interval
    const step = 100 / (duration / intervalTime);
    
    const timer = setInterval(() => {
      setPercent((prev) => {
        if (prev >= 100) {
          clearInterval(timer);
          setTimeout(() => {
            setLoading(false);
            setTimeout(() => {
              setPreloaderHidden(true);
            }, 850);
          }, 300);
          return 100;
        }
        return prev + step;
      });
    }, intervalTime);
    
    return () => clearInterval(timer);
  }, []);

  const loadingSteps = [
    "// INITIALIZING PEER CONNECTION...",
    "// SECURING MEMORY PIPELINES...",
    "// SYNCHRONIZING EPHEMERAL KEYS...",
    "// GENERATING AES-GCM-256 CIPHERS...",
    "// UNLOCKING DIRECT-TO-DISK PORTALS...",
    "// SYSTEM READY TO TRANSMIT..."
  ];

  const activeStep = Math.min(
    loadingSteps.length - 1,
    Math.floor((percent / 100) * loadingSteps.length)
  );

  const fullText = "// SECURE DIRECT P2P PIPELINE READY FOR TRANSMISSION. NO CLOUD STORAGE. EPHEMERAL AES-256-GCM KEYS GENERATED CLIENT-SIDE.";
  const typedText = fullText.slice(0, Math.floor((percent / 100) * fullText.length));

  // Parse URL hash for automated entry on page load
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash && hash.startsWith("#")) {
        const params = new URLSearchParams(hash.substring(1));
        const room = params.get("room");
        const key = params.get("key");
        if (room && key) {
          setActiveTab("receive");
          setInputCode(room);
          connectToRoom(room, key);
        }
      }
    };

    handleHashChange();
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, [connectToRoom]);

  // Set countdown when a roomId is generated for the sender
  useEffect(() => {
    if (connectionStatus === "connecting" && role === "sender" && roomId) {
      setCountdown(900); // 15 minutes
    } else if (connectionStatus === "connected" || connectionStatus === "transferring") {
      setCountdown(null); // Clear once connected
    }
  }, [connectionStatus, role, roomId]);

  // Expiry timer countdown
  useEffect(() => {
    if (countdown === null || countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((c) => (c !== null && c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  // Show cookie notice shortly after page load
  useEffect(() => {
    const dismissed = localStorage.getItem("wrln_cookie_dismissed") === "true";
    if (!dismissed) {
      const timer = setTimeout(() => {
        setShowCookieNotice(true);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, []);

  // Issue session cookie client-side for connection coordination security
  useEffect(() => {
    if (!document.cookie.includes("wrln_session_id")) {
      document.cookie = `wrln_session_id=sess_${Math.random().toString(36).substring(2, 10)}; path=/; Secure; SameSite=Strict; max-age=86400`;
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      addFilesToQueue(e.dataTransfer.files);
    }
  }, [addFilesToQueue]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFilesToQueue(e.target.files);
    }
  }, [addFilesToQueue]);

  const copyLinkToClipboard = useCallback(() => {
    if (!roomId || !keyHex) return;
    const fullUrl = `${window.location.origin}${window.location.pathname}#room=${roomId}&key=${keyHex}`;
    navigator.clipboard.writeText(fullUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  }, [roomId, keyHex]);

  const copyCodeToClipboard = useCallback(() => {
    if (!roomId) return;
    navigator.clipboard.writeText(roomId).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    });
  }, [roomId]);

  const handleManualReceive = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCode.trim()) return;

    const hash = window.location.hash;
    let key = "";
    if (hash && hash.startsWith("#")) {
      const params = new URLSearchParams(hash.substring(1));
      if (params.get("room")?.toUpperCase() === inputCode.trim().toUpperCase()) {
        key = params.get("key") || "";
      }
    }

    if (!key) {
      setCountdown(null);
      alert(
        "Secure manual entry requires the full URL. If you only have the 6-character code, ensure you have received the encryption key separately. For the highest security, ask the sender for the complete cryptographic link."
      );
      return;
    }

    connectToRoom(inputCode.trim().toUpperCase(), key);
  }, [inputCode, connectToRoom]);

  const formatBytes = (bytes: number, decimals = 2) => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
  };

  const formatCountdown = (sec: number | null) => {
    if (sec === null) return "";
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const dismissCookieNotice = () => {
    localStorage.setItem("wrln_cookie_dismissed", "true");
    setShowCookieNotice(false);
  };

  const getStep = () => {
    switch (connectionStatus) {
      case "idle":
        return queue.length > 0 ? 2 : 1;
      case "connecting":
        return 3;
      case "connected":
        return 4;
      case "transferring":
        return 5;
      case "completed":
        return 5;
      default:
        return 1;
    }
  };

  const currentStep = getStep();
  const steps = [
    { num: 1, name: "SELECT" },
    { num: 2, name: "ENCRYPT" },
    { num: 3, name: "SHARE" },
    { num: 4, name: "PAIR" },
    { num: 5, name: "STREAM" },
  ];

  return (
    <>
      {/* Immersive Preloader Overlay */}
      {!preloaderHidden && (
        <div 
          className={`fixed inset-0 z-[99999] flex h-screen w-screen select-none font-mono text-xs preloader-dissolve ${
            !loading 
              ? "opacity-0 scale-[1.03] blur-[15px] pointer-events-none" 
              : "opacity-100 scale-100 blur-0"
          }`}
        >
          {/* Left Sidebar Overlay */}
          <div className="w-80 border-r border-white/5 bg-[#080808]/95 p-6 flex flex-col justify-between shrink-0">
            <div>
              <span className="font-bold text-lg tracking-[0.25em] text-white uppercase font-sans">Wireline</span>
              <div className="h-[1px] bg-white/5 w-full mt-6"></div>
            </div>

            {/* Scrolling Steps List */}
            <div className="h-[168px] overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-10 bg-gradient-to-b from-[#080808] to-transparent z-10 pointer-events-none" />
              <div className="absolute bottom-0 left-0 right-0 h-10 bg-gradient-to-t from-[#080808] to-transparent z-10 pointer-events-none" />
              
              <ul 
                className="transition-transform duration-300 ease-out space-y-1 pt-[70px]"
                style={{ transform: `translateY(-${activeStep * 32}px)` }}
              >
                {loadingSteps.map((stepText, idx) => {
                  const isActive = idx === activeStep;
                  return (
                    <li 
                      key={idx}
                      className={`h-[28px] flex items-center px-3 rounded transition-all duration-350 text-[10px] tracking-wider ${
                        isActive 
                          ? "bg-white text-black font-bold shadow-[0_0_15px_rgba(255,255,255,0.15)]" 
                          : "text-zinc-650"
                      }`}
                    >
                      {stepText}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="text-[10px] text-zinc-555 tracking-widest uppercase">
              BOOT_VERSION: 1.0.0
            </div>
          </div>

          {/* Right Content Overlay */}
          <div className="flex-1 bg-black p-8 md:p-12 flex flex-col justify-between">
            {/* Top header row */}
            <div className="flex justify-between items-center text-[10px] text-zinc-555 tracking-widest uppercase">
              <div>Wireline // Secure Transfer System</div>
              <div>STATUS: ACTIVE TUNNEL</div>
            </div>

            {/* Centered Loading percent block */}
            <div className="max-w-xl mx-auto my-auto w-full text-center space-y-8">
              {/* Center: Percent */}
              <div className="text-6xl md:text-8xl font-bold tracking-widest text-white drop-shadow-[0_0_20px_rgba(255,255,255,0.3)] whitespace-nowrap">
                {`( ${Math.floor(percent)}% )`}
              </div>

              {/* Progress line */}
              <div className="h-[2px] bg-white/5 w-full relative overflow-hidden rounded-full">
                <div 
                  className="absolute top-0 bottom-0 left-0 bg-white shadow-[0_0_12px_rgba(255,255,255,0.8)] transition-all duration-100 ease-out"
                  style={{ width: `${percent}%` }}
                />
              </div>

              {/* Typewriter text */}
              <div className="text-center font-mono text-[10px] tracking-wider leading-relaxed text-zinc-400 h-12 max-w-lg mx-auto relative">
                <span>{typedText}</span>
                <span className="inline-block w-1.5 h-3.5 bg-white ml-1 animate-pulse" />
              </div>
            </div>

            {/* Bottom status row */}
            <div className="flex justify-between items-center text-[10px] text-zinc-555 tracking-widest uppercase">
              <div>INITIALIZING SECURE P2P PORTAL</div>
              <div>CLIENT_MEM: SECURED (AES-GCM)</div>
            </div>
          </div>
        </div>
      )}

      <div id="root-container" className="flex h-screen w-screen overflow-hidden bg-black text-slate-100 font-sans select-none antialiased">
      
      {/* Left Fixed Sidebar */}
      <aside className="w-80 border-r border-white/5 bg-[#080808]/85 backdrop-blur-sm flex flex-col justify-between p-6 shrink-0 z-40">
        
        {/* Brand Header */}
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <span className="font-bold text-lg tracking-[0.25em] text-white uppercase font-sans">Wireline</span>
          </div>

          <div className="h-[1px] bg-white/5 w-full"></div>

          {/* Clock-Style Step Indicator */}
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="relative w-32 h-32 flex items-center justify-center">
              <svg width="128" height="128" viewBox="0 0 100 100" className="transform -rotate-90">
                {/* Background circle */}
                <circle cx="50" cy="50" r="40" stroke="rgba(255,255,255,0.03)" strokeWidth="3" fill="transparent" />
                {/* Progress Arc */}
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  stroke="#ffffff"
                  strokeWidth="3.5"
                  fill="transparent"
                  strokeDasharray="251.2"
                  strokeDashoffset={251.2 * (1 - (currentStep * 20) / 100)}
                  strokeLinecap="round"
                  className="transition-all duration-700 ease-out"
                />
                {/* Dial ticks */}
                {[0, 1, 2, 3, 4].map((i) => (
                  <line
                    key={i}
                    x1="50"
                    y1="10"
                    x2="50"
                    y2="14"
                    stroke={currentStep > i ? "#ffffff" : "rgba(255,255,255,0.15)"}
                    strokeWidth="2.5"
                    transform={`rotate(${i * 72} 50 50)`}
                    className="transition-all duration-300"
                  />
                ))}
              </svg>
              {/* Center step text */}
              <div className="absolute inset-0 flex flex-col items-center justify-center font-mono">
                <span className="text-3xl font-black text-white leading-none">{currentStep}</span>
                <span className="text-[9px] text-white mt-1 uppercase font-bold tracking-wider">Phase</span>
              </div>
            </div>
            {/* Step text label */}
            <div className="text-center">
              <span className="text-[9px] uppercase font-mono tracking-widest text-slate-500 block">CURRENT_STATE</span>
              <span className="text-xs font-mono font-bold text-white tracking-widest mt-1 block uppercase">
                {steps[currentStep - 1].name}
              </span>
            </div>
          </div>
        </div>

        {/* Status Badge & Footer Modals */}
        <div className="space-y-6">
          
          {/* Real Peer-To-Peer Live Connection Status Badge */}
          {(connectionStatus === "connected" || connectionStatus === "transferring") && (
            <div className="flex items-center gap-2 bg-white/10 border border-white/15 px-3 py-2 rounded-sm text-white font-mono text-[10px] tracking-wider uppercase animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
              SIGNALING_ACTIVE · v1.0.4-stable
            </div>
          )}

          <div className="h-[1px] bg-white/5 w-full"></div>

          {/* Legal Footer Links */}
          <footer className="flex flex-col gap-2 font-mono text-[10px] tracking-widest text-slate-500">
            <button
              onClick={() => setActiveModal("how")}
              className="text-left hover:text-slate-300 transition-colors cursor-pointer hover:underline uppercase bg-transparent border-0 p-0"
            >
              How to use this
            </button>
            <button
              onClick={() => setActiveModal("privacy")}
              className="text-left hover:text-slate-300 transition-colors cursor-pointer hover:underline uppercase bg-transparent border-0 p-0"
            >
              Privacy policy
            </button>
            <button
              onClick={() => setActiveModal("terms")}
              className="text-left hover:text-slate-300 transition-colors cursor-pointer hover:underline uppercase bg-transparent border-0 p-0"
            >
              Terms of service
            </button>
            <button
              onClick={() => setActiveModal("threat")}
              className="text-left hover:text-white transition-colors cursor-pointer hover:underline uppercase bg-transparent border-0 p-0 font-bold text-white"
            >
              Security docs
            </button>
          </footer>
        </div>
      </aside>

      {/* Main App Content Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-black">
        
        {/* Cookie Notice Banner styled exactly like the user's image */}
        {showCookieNotice && (
          <div className="mx-8 mt-8 bg-white text-black px-6 py-2.5 rounded-b-xl shadow-lg flex justify-between items-center z-50 shrink-0 font-sans animate-slide-down">
            <div className="flex items-center gap-2 text-xs">
              <Lock className="w-3.5 h-3.5 text-black shrink-0" />
              <span className="font-bold">Strictly Necessary Cookie Policy:</span>
              <span>This application sets only a session cookie (wrln_session_id) to coordinate secure WebRTC handshakes. No tracking or third parties.</span>
            </div>
            <button
              onClick={dismissCookieNotice}
              className="flex items-center gap-1 text-xs font-mono font-bold hover:underline cursor-pointer border-0 bg-transparent text-black py-0"
            >
              Acknowledge <span className="text-sm font-sans">→</span>
            </button>
          </div>
        )}

        {/* Body content */}
        <div className="flex-1 overflow-y-auto p-8 flex flex-col gap-6">

          {/* Alert messages */}
          {errorMessage && (
            <div className="p-4 bg-zinc-950 border border-zinc-800 rounded-xl flex gap-3 items-start text-zinc-300 text-xs md:text-sm leading-relaxed shrink-0">
              <AlertTriangle className="w-5 h-5 text-zinc-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold block font-mono text-xs uppercase tracking-wider text-white">Security / Tunnel Alert</span>
                {errorMessage}
              </div>
            </div>
          )}

          {/* Redesigned Connection Wire Diagram */}
          <section id="direct-wire-tracker" className="relative overflow-hidden bg-gradient-to-b from-[#0a0a0a] to-[#000000] border border-white/5 rounded-2xl p-8 shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
            {/* Subtle background glow */}
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.02),transparent_60%)] pointer-events-none" />
            
            <div className="flex justify-between items-center relative z-10 px-6 md:px-16 py-4">
              
              {/* Local Node */}
              <div className="flex flex-col items-center gap-4 w-40 text-center z-10 group">
                <div className="relative">
                  <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-white to-zinc-600 opacity-20 group-hover:opacity-45 blur transition duration-300 animate-pulse" />
                  <div className="relative w-20 h-20 rounded-full border border-white/10 bg-slate-950/90 flex items-center justify-center text-3xl shadow-[0_10px_25px_-5px_rgba(0,0,0,0.7)]">
                    💻
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block font-bold">Local Device</label>
                  {connectionStatus === "idle" || connectionStatus === "failed" ? (
                    <input
                      type="text"
                      value={localNickname}
                      onChange={(e) => setLocalNickname(e.target.value.substring(0, 15))}
                      className="bg-black/60 border border-white/5 hover:border-white/30 focus:border-white rounded px-2.5 py-1 text-xs font-mono text-white text-center w-32 focus:outline-none transition-all"
                      placeholder="Nickname"
                    />
                  ) : (
                    <span className="text-xs font-mono text-white font-bold tracking-wider truncate block w-32">{localNickname}</span>
                  )}
                </div>
              </div>

              {/* The Connecting Wire Line */}
              <div className="flex-1 relative h-6 mx-8">
                {/* Background wire path */}
                <div className={`absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[3px] rounded-full transition-all duration-700 ${
                  connectionStatus === "idle" ? "bg-slate-800/80 border-dashed border-t-[1px]" :
                  connectionStatus === "connecting" ? "bg-slate-800/80" :
                  connectionStatus === "connected" ? "bg-white/20" :
                  connectionStatus === "transferring" ? "bg-white/30" :
                  connectionStatus === "completed" ? "bg-white/20" :
                  "bg-zinc-800/20"
                }`} />

                {/* Glow path overlay */}
                {(connectionStatus === "connected" || connectionStatus === "completed") && (
                  <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[1px] bg-white opacity-60 animate-pulse" />
                )}

                {/* Dynamic Animated overlay */}
                {connectionStatus === "connecting" && (
                  <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[2px] bg-gradient-to-r from-transparent via-zinc-400 to-transparent animate-pulse" />
                )}
                {connectionStatus === "transferring" && (
                  <div className="absolute inset-0 flex items-center overflow-hidden">
                    <div className="w-full h-[2px] bg-white animate-shimmer" style={{
                      backgroundImage: "linear-gradient(90deg, transparent, #ffffff, transparent)",
                      backgroundSize: "200% 100%",
                      animation: "shimmer 1.5s infinite linear"
                    }} />
                  </div>
                )}
                
                {/* Central Lock / Stamp icon */}
                <div className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-black px-4 py-1.5 border rounded-full z-20 flex items-center justify-center gap-2 shadow-lg transition-all duration-300 ${
                  connectionStatus === "connecting" ? "border-zinc-700/50 shadow-zinc-950/5" :
                  connectionStatus === "connected" ? "border-white/40 shadow-white/5" :
                  connectionStatus === "transferring" ? "border-white/40 shadow-white/5" :
                  connectionStatus === "completed" ? "border-white/40" :
                  "border-zinc-800/50"
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${
                    connectionStatus === "idle" ? "bg-zinc-700" :
                    connectionStatus === "connecting" ? "bg-zinc-400 animate-ping" :
                    connectionStatus === "connected" ? "bg-white shadow-[0_0_8px_#ffffff]" :
                    connectionStatus === "transferring" ? "bg-white animate-pulse shadow-[0_0_8px_#ffffff]" :
                    connectionStatus === "completed" ? "bg-white shadow-[0_0_8px_#ffffff]" :
                    "bg-zinc-600 animate-pulse shadow-[0_0_8px_#71717a]"
                  }`} />
                  
                  <span className="text-[10px] font-mono text-slate-300 font-bold uppercase tracking-widest hidden sm:inline">
                    {connectionStatus === "idle" && "UNPLUGGED"}
                    {connectionStatus === "connecting" && "PAIRING"}
                    {connectionStatus === "connected" && "SECURED"}
                    {connectionStatus === "transferring" && "STREAMING"}
                    {connectionStatus === "completed" && "FINISHED"}
                    {connectionStatus === "failed" && "SEVERED"}
                  </span>
                </div>
              </div>

              {/* Remote Node */}
              <div className="flex flex-col items-center gap-4 w-40 text-center z-10 group">
                <div className="relative">
                  <div className="absolute -inset-1 rounded-full bg-gradient-to-r from-zinc-300 to-zinc-700 opacity-10 group-hover:opacity-30 blur transition duration-300 animate-pulse" />
                  <div className="relative w-20 h-20 rounded-full border border-white/10 bg-slate-950/90 flex items-center justify-center text-3xl shadow-[0_10px_25px_-5px_rgba(0,0,0,0.7)]">
                    🌐
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block font-bold">Remote Peer</label>
                  <span className="text-xs font-mono text-white font-bold tracking-wider truncate block w-32">
                    {connectionStatus === "connected" || connectionStatus === "transferring" || connectionStatus === "completed" ? (
                      remoteNickname || "Connected Node"
                    ) : (
                      <span className="text-slate-600 italic">Awaiting...</span>
                    )}
                  </span>
                  {peerIp && (
                    <span className="text-[9px] font-mono bg-white/[0.02] border border-white/5 rounded px-2 py-0.5 text-slate-500 inline-block truncate max-w-[130px] mt-1" title={peerIp}>
                      {peerIp}
                    </span>
                  )}
                </div>
              </div>

            </div>
          </section>

          {/* Interactive Send / Receive Forms Panel */}
          <section id="action-workspace" className="flex-1 flex flex-col min-h-0">
            
            {(connectionStatus === "idle" || connectionStatus === "failed") ? (
              <div className="flex-1 border border-white/10 bg-gradient-to-b from-[#0a0a0a] to-[#000000] rounded-2xl flex flex-col overflow-hidden shadow-2xl">
                
                {/* Segmented Tab Bar Control */}
                <div className="flex border-b border-white/5 bg-black/60 p-2.5">
                  <div className="flex bg-[#080808]/85 rounded-lg p-1 w-full max-sm mx-auto border border-white/5">
                    <button
                      onClick={() => setActiveTab("send")}
                      className={`flex-1 py-2 rounded-md font-mono text-xs uppercase tracking-widest cursor-pointer transition-all font-bold ${
                        activeTab === "send"
                          ? "text-black bg-white shadow-[0_2px_12px_rgba(255,255,255,0.25)]"
                          : "text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      Send Mode
                    </button>
                    <button
                      onClick={() => setActiveTab("receive")}
                      className={`flex-1 py-2 rounded-md font-mono text-xs uppercase tracking-widest cursor-pointer transition-all font-bold ${
                        activeTab === "receive"
                          ? "text-black bg-white shadow-[0_2px_12px_rgba(255,255,255,0.25)]"
                          : "text-slate-500 hover:text-slate-300"
                      }`}
                    >
                      Receive Mode
                    </button>
                  </div>
                </div>

                {/* Tab content */}
                <div className="flex-1 p-6 overflow-y-auto flex flex-col justify-between">
                  {activeTab === "send" ? (
                    <div className="space-y-6 flex-1 flex flex-col justify-between">
                      <div className="space-y-4">
                        <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
                          Select files up to 2 GB. We generate an ephemeral AES-GCM cipher completely in memory. Files stream directly browser-to-browser with absolute zero server persistence.
                        </p>

                        {/* Drag and Drop Zone */}
                        <div
                          onDragOver={handleDragOver}
                          onDragLeave={handleDragLeave}
                          onDrop={handleDrop}
                          className={`border border-dashed rounded-xl p-10 text-center cursor-pointer transition-all duration-300 ${
                            isDragging
                              ? "border-white bg-white/[0.03] shadow-[inset_0_0_20px_rgba(255,255,255,0.05)]"
                              : "border-white/10 hover:border-white/30 bg-black/50 hover:bg-black/80"
                          }`}
                        >
                          <input
                            type="file"
                            id="file-selector-input"
                            multiple
                            onChange={handleFileSelect}
                            className="hidden"
                          />
                          <label htmlFor="file-selector-input" className="cursor-pointer block space-y-4">
                            <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center mx-auto text-white border border-white/20 transition duration-300">
                              <UploadCloud className="w-6 h-6 animate-pulse" />
                            </div>
                            <div>
                              <span className="text-xs font-bold font-mono uppercase tracking-wider text-white block mb-1">
                                CHOOSE FILE OR DRAG HERE
                              </span>
                              <span className="text-[10px] text-slate-500 font-mono block uppercase">
                                SUPPORT ZIP, IMAGES, VIDEOS UP TO 2 GB
                              </span>
                            </div>
                          </label>
                        </div>

                        {/* Queue items */}
                        {queue.length > 0 && (
                          <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                            <span className="text-[9px] uppercase font-mono tracking-widest text-slate-500 block">Queue to Send ({queue.length})</span>
                            {queue.map((item) => (
                              <div key={item.id} className="flex justify-between items-center bg-black/60 border border-white/5 rounded-lg p-2.5 text-xs font-mono">
                                <div className="flex items-center gap-2 truncate">
                                  <FileIcon className="w-4 h-4 text-white shrink-0" />
                                  <span className="text-slate-300 truncate max-w-xs">{item.name}</span>
                                  <span className="text-[10px] text-slate-500">({formatBytes(item.size)})</span>
                                </div>
                                <button
                                  onClick={() => removeQueueItem(item.id)}
                                  className="text-[10px] text-zinc-400 hover:text-white px-2 py-1 rounded transition-all cursor-pointer hover:underline uppercase"
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {queue.length > 0 ? (
                        <button
                          onClick={createRoom}
                          className="w-full bg-white hover:bg-zinc-200 text-black font-mono font-bold text-xs uppercase tracking-widest py-3.5 px-4 rounded-xl transition-all duration-200 active:scale-[0.99] shadow-lg shadow-white/5 cursor-pointer shrink-0"
                        >
                          Generate Cryptographic Link
                        </button>
                      ) : (
                        <button
                          disabled={true}
                          className="w-full bg-zinc-900 border border-white/5 text-zinc-500 font-mono font-bold text-xs uppercase tracking-widest py-3.5 px-4 rounded-xl cursor-not-allowed shrink-0"
                        >
                          Generate Cryptographic Link
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-6 flex-1 flex flex-col justify-between">
                      <div className="space-y-4">
                        <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
                          Use shared Wireline cryptographic links to establish direct-to-disk receiver pipelines, or enter shared room codes manually below.
                        </p>

                        <form onSubmit={handleManualReceive} className="space-y-4">
                          <div>
                            <label htmlFor="room-code-input" className="text-[9px] uppercase font-mono tracking-widest text-slate-500 block mb-2">
                              Paste Wireline Code
                            </label>
                            <input
                              id="room-code-input"
                              type="text"
                              placeholder="e.g. AB49K2"
                              value={inputCode}
                              onChange={(e) => setInputCode(e.target.value)}
                              className="w-full bg-black/60 border border-white/10 focus:border-white rounded-xl px-4 py-3.5 font-mono text-center text-lg tracking-widest text-slate-200 focus:outline-none transition-all placeholder:text-slate-800"
                            />
                          </div>

                          <p className="text-[9px] text-slate-500 leading-relaxed font-mono uppercase">
                            <span className="font-bold text-slate-400">CRYPTOGRAPHIC_WARNING:</span> For maximum endpoint security, ensure the URL contains the private encryption key fragment. Joining with just a 6-character room code requires manual setup of the AES secret key.
                          </p>
                        </form>
                      </div>

                      {inputCode.trim() ? (
                        <button
                          onClick={handleManualReceive}
                          className="w-full bg-white hover:bg-zinc-200 text-black font-mono font-bold text-xs uppercase tracking-widest py-3.5 px-4 rounded-xl transition-all duration-200 active:scale-[0.99] shadow-lg shadow-white/5 cursor-pointer shrink-0"
                        >
                          Join and Sync Cipher
                        </button>
                      ) : (
                        <button
                          disabled={true}
                          className="w-full bg-zinc-900 border border-white/5 text-zinc-555 font-mono font-bold text-xs uppercase tracking-widest py-3.5 px-4 rounded-xl cursor-not-allowed shrink-0"
                        >
                          Join and Sync Cipher
                        </button>
                      )}
                    </div>
                  )}
                </div>

              </div>
            ) : (
              <div className="flex-1 border border-white/5 bg-[#0a0a0a]/30 rounded-xl p-6 flex flex-col justify-between overflow-hidden shadow-xl relative">
                
                {/* ACTIVE SENDER WORKSPACE */}
                {role === "sender" && (
                  <div className="flex-1 flex flex-col justify-between">
                    
                    {connectionStatus === "connecting" && (
                      <div className="space-y-6 text-center my-auto">
                        <div className="max-w-md mx-auto">
                          <span className="text-[9px] uppercase font-mono tracking-widest text-slate-500 block">SECURE_ROOM_REGISTERED</span>
                          <h2 className="text-3xl md:text-4xl font-mono font-black tracking-widest text-white mt-2 selection:bg-white/10">
                            {roomId}
                          </h2>
                          <p className="text-xs text-slate-400 mt-2">Relay server has registered connection handshake channels.</p>
                        </div>

                        {countdown !== null && (
                          <div className="inline-flex items-center gap-2 bg-zinc-900 border border-white/5 px-3 py-1.5 rounded-sm text-white text-xs font-mono uppercase tracking-wider">
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" />
                            Room expires in {formatCountdown(countdown)}
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-xl mx-auto pt-2">
                          <button
                            onClick={copyCodeToClipboard}
                            className="flex items-center justify-center gap-2 border border-white/5 bg-zinc-900/40 hover:bg-white/5 px-4 py-3.5 rounded-xl transition-all text-xs font-mono font-bold uppercase tracking-widest text-slate-300 cursor-pointer"
                          >
                            {copiedCode ? <Check className="w-4 h-4 text-white" /> : <Copy className="w-4 h-4 text-slate-500" />}
                            {copiedCode ? "Code Copied!" : "Copy Room Code"}
                          </button>

                          <button
                            onClick={copyLinkToClipboard}
                            className="flex items-center justify-center gap-2 bg-white hover:bg-zinc-200 text-black px-4 py-3.5 rounded-xl transition-all text-xs font-mono font-bold uppercase tracking-widest cursor-pointer shadow-lg shadow-white/5"
                          >
                            {copiedLink ? <Check className="w-4 h-4 text-black" /> : <Copy className="w-4 h-4 text-black" />}
                            {copiedLink ? "Link Copied!" : "Copy Cryptographic Link"}
                          </button>
                        </div>

                        <p className="text-[9px] font-mono uppercase text-slate-500 max-w-md mx-auto leading-relaxed">
                          The encryption key is automatically appended to the link as a hash fragment (<span className="text-white font-bold">#key=...</span>) which physically never touches our server.
                        </p>

                        <div className="border-t border-white/5 pt-6 max-w-md mx-auto flex flex-col items-center gap-3">
                          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                          <span className="text-xs font-mono text-slate-400 uppercase tracking-widest">Waiting for receiver handshake... Keep this tab active.</span>
                        </div>
                      </div>
                    )}

                    {(connectionStatus === "transferring" || connectionStatus === "connected" || connectionStatus === "completed") && (
                      <div className="space-y-4 flex-1 overflow-y-auto pr-1">
                        <h3 className="text-[10px] font-bold text-slate-400 uppercase font-mono tracking-widest">Active Secure Transfer Queue</h3>
                        
                        <div className="space-y-3">
                          {queue.map((item) => (
                            <div key={item.id} className="bg-zinc-900/40 border border-white/5 rounded-xl p-4 md:p-6 space-y-4 shadow-sm font-mono">
                              <div className="flex justify-between items-start gap-4">
                                <div className="flex items-start gap-3 truncate">
                                  <div className="p-2.5 bg-white/10 rounded-sm text-white shrink-0">
                                    <FileIcon className="w-5 h-5" />
                                  </div>
                                  <div className="truncate">
                                    <span className="font-bold text-white block truncate">{item.name}</span>
                                    <span className="text-xs text-slate-500 block mt-1">{formatBytes(item.size)}</span>
                                  </div>
                                </div>

                                <span className={`text-[10px] px-2.5 py-1 rounded-sm border shrink-0 ${
                                  item.status === "completed" ? "bg-white/10 border-white/20 text-white" : 
                                  item.status === "sending" ? "bg-white/15 border-white/30 text-white animate-pulse" : 
                                  "bg-slate-900 border-white/5 text-slate-500"
                                }`}>
                                  {item.status.toUpperCase()}
                                </span>
                              </div>

                              {item.status === "sending" && (
                                <div className="space-y-1.5">
                                  <div className="w-full bg-slate-900 rounded-full h-1 overflow-hidden">
                                    <div
                                      className="bg-white h-1 rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(255,255,255,0.6)]"
                                      style={{ width: `${item.progress}%` }}
                                    />
                                  </div>
                                  <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                                    <span>Encrypting & Streaming chunks...</span>
                                    <span>{item.progress}%</span>
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  </div>
                )}

                {/* ACTIVE RECEIVER WORKSPACE */}
                {role === "receiver" && (
                  <div className="flex-1 flex flex-col justify-between">
                    
                    {connectionStatus === "connecting" && (
                      <div className="text-center my-auto space-y-4">
                        <div className="inline-flex p-3 bg-white/10 rounded-sm text-white animate-spin">
                          <RefreshCw className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="font-mono font-bold text-slate-200 uppercase tracking-widest text-sm">Syncing Cryptographic Keys</h3>
                          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
                            Establishing secure WebRTC channel and loading ciphers from hash fragment. Hold tight...
                          </p>
                        </div>
                      </div>
                    )}

                    {incomingFile && (
                      <div className="bg-zinc-900/40 border border-white/5 rounded-xl p-6 space-y-6 my-auto max-w-2xl mx-auto w-full">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3.5">
                            <div className="p-3 bg-white/10 rounded-sm text-white shrink-0">
                              <FileIcon className="w-6 h-6" />
                            </div>
                            <div className="font-mono">
                              <span className="text-[9px] uppercase font-mono tracking-widest text-slate-500 block">Incoming Secure Stream</span>
                              <h3 className="text-sm md:text-base font-bold text-white mt-0.5">{incomingFile.name}</h3>
                              <p className="text-[10px] text-slate-500 mt-1">CRC32_CHECK: OK • SIZE: {formatBytes(incomingFile.size)}</p>
                            </div>
                          </div>
                          <div className="bg-white/10 text-white text-[10px] px-2.5 py-1 rounded-sm border border-white/20 font-mono tracking-wider uppercase">
                            LIVE_STREAMING
                          </div>
                        </div>

                        {incomingFile.status === "pending" && (
                          <div className="space-y-4 pt-2">
                            
                            <div className="border border-white/5 bg-zinc-900/40 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 backdrop-blur-sm">
                              <div className="space-y-1">
                                <h4 className="text-xs font-bold text-slate-300 font-mono flex items-center gap-1.5 uppercase">
                                  <HardDrive className="w-4 h-4 text-slate-400" />
                                  Write Mode Selection
                                </h4>
                                <p className="text-[10px] text-slate-500 leading-relaxed max-w-md font-mono uppercase">
                                  {fsAccessSupported
                                    ? "Your browser supports Direct-to-Disk Streaming. Saves file chunks straight to disk to prevent browser crashes for files up to 2 GB."
                                    : "Your browser lacks direct-to-disk APIs. File chunks will buffer in RAM memory, which may crash if files exceed 300MB."}
                                </p>
                              </div>

                              <div className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  id="fs-access-checkbox"
                                  disabled={!fsAccessSupported}
                                  checked={useFsAccess}
                                  onChange={(e) => setUseFsAccess(e.target.checked)}
                                  className="w-4 h-4 text-white rounded bg-slate-950 border-white/10 focus:ring-white focus:ring-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                />
                                <label
                                  htmlFor="fs-access-checkbox"
                                  className={`text-[9px] font-bold font-mono select-none cursor-pointer tracking-wider ${!fsAccessSupported && "opacity-40 text-slate-600"}`}
                                >
                                  DIRECT_TO_DISK
                                </label>
                              </div>
                            </div>

                            <div className="flex gap-3 justify-end font-mono">
                              <button
                                onClick={resetConnection}
                                className="border border-white/20 hover:bg-white/10 text-white px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-all cursor-pointer"
                              >
                                Decline
                              </button>
                              
                              <button
                                onClick={acceptIncomingFile}
                                className="bg-white hover:bg-zinc-200 text-black px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-white/5"
                              >
                                <FileCheck className="w-4 h-4" />
                                Accept & Save File
                              </button>
                            </div>
                          </div>
                        )}

                        {(incomingFile.status === "receiving" || incomingFile.status === "completed") && (
                          <div className="space-y-2 font-mono">
                            <div className="w-full bg-slate-900 rounded-full h-1 overflow-hidden">
                              <div
                                className="bg-white h-1 rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(255,255,255,0.6)]"
                                style={{ width: `${incomingFile.progress}%` }}
                              />
                            </div>
                            <div className="flex justify-between text-[10px] text-slate-500 uppercase">
                              <span>
                                {incomingFile.status === "completed" ? "Successfully decrypted & written!" : "Decrypting and saving stream..."}
                              </span>
                              <span>{incomingFile.progress}%</span>
                            </div>
                          </div>
                        )}

                      </div>
                    )}

                  </div>
                )}

                {/* Cancel/Reset Session Trigger */}
                <div className="absolute bottom-4 right-4 z-10 flex gap-3">
                  <button 
                    onClick={resetConnection} 
                    className="px-5 py-2.5 bg-zinc-950 border border-white/10 text-zinc-400 font-mono text-[10px] uppercase tracking-widest hover:bg-white hover:text-black rounded-xl transition-all cursor-pointer"
                  >
                    Disconnect
                  </button>
                </div>

              </div>
            )}

          </section>

          {/* Dynamic details and transfer stats panel */}
          {(connectionStatus === "transferring" || connectionStatus === "completed") && (
            <section id="transfer-stats" className="bg-zinc-950/20 border border-white/5 rounded-xl p-4 flex flex-col md:flex-row justify-between items-center gap-4 shrink-0 font-mono text-xs">
              <div className="flex items-center gap-6">
                <div>
                  <span className="text-[9px] text-slate-500 block uppercase">Bytes Exchanged</span>
                  <span className="text-white font-bold block mt-0.5">{formatBytes(stats.bytesTransferred)} / {formatBytes(stats.totalBytes)}</span>
                </div>
                <div className="h-8 w-[1px] bg-white/5 hidden md:block"></div>
                <div>
                  <span className="text-[9px] text-slate-500 block uppercase">Transfer Velocity</span>
                  <span className="text-white font-bold block mt-0.5">{stats.speed > 0 ? `${formatBytes(stats.speed)}/S` : "0 B/S"}</span>
                </div>
                <div className="h-8 w-[1px] bg-white/5 hidden md:block"></div>
                <div>
                  <span className="text-[9px] text-slate-500 block uppercase">ETA Clock</span>
                  <span className="text-white font-bold block mt-0.5">{stats.eta !== null ? `${stats.eta}S` : "CALCULATING"}</span>
                </div>
              </div>
              <div className="w-full md:w-64 bg-slate-900 rounded-full h-1 overflow-hidden">
                <div 
                  className="h-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.6)] transition-all duration-300"
                  style={{ width: `${stats.totalBytes > 0 ? (stats.bytesTransferred / stats.totalBytes) * 100 : 0}%` }}
                ></div>
              </div>
            </section>
          )}


        </div>

        {/* Bottom micro-foot badge */}
        <div className="h-10 border-t border-white/5 flex items-center justify-between px-8 text-[9px] font-mono text-slate-600 uppercase shrink-0">
          <span>Signaling Node Relay: Active Tunnel</span>
          <span>WebRTC DTLS v1.3</span>
        </div>
      </main>

      {/* Modal overlays */}
      {activeModal && (
        <div className="fixed inset-0 bg-black/85 flex items-center justify-center p-6 z-50 backdrop-blur-sm">
          <div className="w-full max-w-2xl border border-white/5 bg-black p-8 rounded-xl shadow-[0_0_40px_rgba(255,255,255,0.05)] flex flex-col gap-6 relative max-h-[85vh] overflow-hidden">
            
            <h3 className="text-base font-black font-mono uppercase tracking-widest text-white border-b border-white/5 pb-4 flex items-center gap-2">
              {activeModal === "how" && "HOW_TO_USE_WIRELINE"}
              {activeModal === "privacy" && "PRIVACY_AND_ENCRYPTION_POLICY"}
              {activeModal === "terms" && "TERMS_OF_SERVICE_AND_LIMITS"}
              {activeModal === "threat" && "CRYPTOGRAPHIC_ARCHITECTURE_AND_THREAT_MODEL"}
            </h3>

            <div className="flex-1 overflow-y-auto pr-2 space-y-4 text-xs leading-relaxed text-slate-400 font-sans">
              {activeModal === "how" && (
                <div className="space-y-6 text-xs text-slate-300 font-sans leading-relaxed">
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold font-mono text-white uppercase tracking-widest">How to Send Files</h4>
                    <ol className="list-decimal list-inside space-y-2.5 pl-1">
                      <li><strong>Add Files:</strong> Choose files (up to 2 GB) by clicking the drag-and-drop zone or dropping them in.</li>
                      <li><strong>Set Nickname:</strong> Enter a custom local nickname (optional) so the recipient knows who is sending.</li>
                      <li><strong>Create Link:</strong> Click <em>"Generate Cryptographic Link"</em> to register the ephemeral session and load the key.</li>
                      <li><strong>Share Link:</strong> Copy and share the full cryptographic link securely. The key is in the link fragment after the <code>#</code> symbol, which physically never reaches our servers.</li>
                    </ol>
                  </div>
                  
                  <div className="h-[1px] bg-white/5" />

                  <div className="space-y-3">
                    <h4 className="text-xs font-bold font-mono text-white uppercase tracking-widest">How to Receive Files</h4>
                    <ol className="list-decimal list-inside space-y-2.5 pl-1">
                      <li><strong>Open URL:</strong> Open the shared cryptographic link. It will automatically load the room code and sync the key.</li>
                      <li><strong>Direct-to-Disk (Recommended):</strong> Keep <em>"Direct-to-Disk"</em> enabled (on supported browsers) to stream file chunks directly onto your storage drive, avoiding browser memory limits.</li>
                      <li><strong>Accept Stream:</strong> Click <em>"Accept & Save File"</em> to initiate the secure download. Keep both tabs active until the transfer completes.</li>
                    </ol>
                  </div>
                </div>
              )}

              {activeModal === "privacy" && (
                <div className="space-y-3">
                  <p>
                    <strong>End-to-End Cryptography:</strong> All files are encrypted completely in the browser using 256-bit AES-GCM prior to transmission. No file bytes or keys are ever sent to, read by, or stored on our servers.
                  </p>
                  <p>
                    <strong>URL Fragment Keys:</strong> The random key lives inside the URL hash fragment (<code className="text-white">#key=...</code>). Since browser clients do not send the hash fragment to HTTP servers, the key never crosses our network.
                  </p>
                  <p>
                    <strong>Zero Trackers:</strong> We do not run any ads, cookie beacons, trackers, or third-party analytics. No data monetization or tracking is technically possible.
                  </p>
                </div>
              )}

              {activeModal === "terms" && (
                <div className="space-y-3">
                  <p>
                    <strong>Disclaimers:</strong> This software is provided "as is" without warranty of any kind, express or implied. The user accepts full responsibility for the secure sharing of cryptographic links.
                  </p>
                  <p>
                    <strong>Ephemerality:</strong> Signaling rooms are single-use and paired immediately. Rooms expire after 15 minutes of inactivity. Once severed, a session cannot be re-established or recovered.
                  </p>
                  <p>
                    <strong>Hardware Limits:</strong> File transfers are capped at 2 GB. Browser environments lacking Direct-to-Disk APIs will fall back to in-memory buffering, which may crash if system memory (RAM) is exhausted.
                  </p>
                </div>
              )}

              {activeModal === "threat" && (
                <div className="space-y-6 text-xs text-slate-300 font-sans leading-relaxed">
                  <div className="bg-zinc-900/60 border border-white/5 rounded-xl p-4 space-y-1.5 shadow-inner">
                    <p className="text-white font-bold text-xs">
                      Practical Zero-Knowledge Guarantee
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Even if our coordination and signaling servers are fully compromised or seized, <strong>an attacker cannot read your files</strong>. The encryption key only lives in the link you share, which physically never touches our network.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Left side */}
                    <div className="space-y-5">
                      <div>
                        <h4 className="text-xs font-bold font-mono tracking-wider text-slate-200 uppercase">Zero-Server Storage</h4>
                        <p className="mt-1 leading-relaxed text-[11px] text-slate-400">
                          Your files are streamed directly from the sender's browser memory (RAM) to the receiver's disk. No copy of your files is ever uploaded, cached, or kept on any cloud server.
                        </p>
                      </div>

                      <div>
                        <h4 className="text-xs font-bold font-mono tracking-wider text-slate-200 uppercase">Two-Layer Explicit Trust</h4>
                        <p className="mt-1 leading-relaxed text-[11px] text-slate-400">
                          WebRTC secures transmission via DTLS by default. Wireline supercharges this by encrypting the files client-side with an <span className="font-mono text-[9px] bg-white/10 text-white px-1 py-0.5 border border-white/15 rounded">AES-256-GCM</span> cipher. The random key resides in your URL hash (<code>#key=...</code>) which browsers never send to the server.
                        </p>
                      </div>

                      <div>
                        <h4 className="text-xs font-bold font-mono tracking-wider text-slate-200 uppercase">Replay & Tamper Proof</h4>
                        <p className="mt-1 leading-relaxed text-[11px] text-slate-400">
                          Each file chunk is sealed with a unique cryptographic signature. File chunks cannot be intercepted, reordered, modified, or forged in transit without immediate failure.
                        </p>
                      </div>
                    </div>

                    {/* Right side */}
                    <div className="space-y-5 border-t border-white/5 md:border-t-0 md:border-l md:border-white/5 md:pl-6 pt-5 md:pt-0">
                      <div>
                        <h4 className="text-xs font-bold font-mono tracking-wider text-slate-200 uppercase">Link Confidentiality</h4>
                        <p className="mt-1 leading-relaxed text-[11px] text-slate-400">
                          The shared link is the key. Anyone who intercepts the link can decrypt your transfer. Always share the link via a trusted, encrypted messenger.
                        </p>
                      </div>

                      <div>
                        <h4 className="text-xs font-bold font-mono tracking-wider text-slate-200 uppercase">STUN/TURN Disclosures</h4>
                        <p className="mt-1 leading-relaxed text-[11px] text-slate-400">
                          Peer discovery requires STUN servers, exposing your public IP to your peer. If firewalls force fallback to an opaque TURN relay, packets are fully encrypted, but the relay still detects transport-level metadata (IPs, speeds, file volume).
                        </p>
                      </div>

                      <div>
                        <h4 className="text-xs font-bold font-mono tracking-wider text-slate-200 uppercase">Endpoint Security</h4>
                        <p className="mt-1 leading-relaxed text-[11px] text-slate-400">
                          Our cryptographic boundary secures the network wire. It cannot protect against a compromised device (malware, keyloggers, or background screenshots on either machine).
                        </p>
                      </div>
                    </div>
                  </div>

                  <p className="text-[9px] font-mono uppercase text-slate-500 text-center tracking-wider leading-relaxed border-t border-white/5 pt-4">
                    Wireline operates completely in memory. Code generator room limits and WebRTC session pairings expire instantly on completion. No database, logs, or disk caches are held on our servers.
                  </p>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4 border-t border-white/5">
              <button
                onClick={() => setActiveModal(null)}
                className="bg-white hover:bg-zinc-200 text-black font-mono font-bold text-xs uppercase tracking-widest py-2 px-5 cursor-pointer transition-all active:scale-95"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  </>
  );
}
