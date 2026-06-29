import { useState, useEffect, useRef, useCallback } from "react";
import {
  ConnectionStatus,
  QueueItem,
  IncomingFileItem,
  TransferStats,
  SignalingMessage,
} from "../types";
import {
  generateAESKey,
  exportKeyToHex,
  importKeyFromHex,
  encryptData,
  decryptData,
  encryptJSON,
  decryptJSON,
  hexToBuffer,
  bufferToHex,
} from "../crypto";

const CHUNK_SIZE = 256 * 1024; // 256 KB chunk size
const BACKPRESSURE_THRESHOLD = 512 * 1024; // 512 KB buffer cap before waiting

export function useWireline() {
  const [roomId, setRoomId] = useState<string>("");
  const [role, setRole] = useState<"sender" | "receiver" | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // File states
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [incomingFile, setIncomingFile] = useState<IncomingFileItem | null>(null);
  const [stats, setStats] = useState<TransferStats>({
    bytesTransferred: 0,
    totalBytes: 0,
    speed: 0,
    eta: null,
  });

  // Nickname and Connection IP states (P2P Handshake)
  const [localNickname, setLocalNickname] = useState<string>(
    () =>
      localStorage.getItem("wrln_nickname") ||
      "Node_" + Math.random().toString(36).substring(2, 6).toUpperCase()
  );
  const [remoteNickname, setRemoteNickname] = useState<string>("");
  const [peerIp, setPeerIp] = useState<string>("");

  // Client-side encryption keys
  const [cryptoKey, setCryptoKey] = useState<CryptoKey | null>(null);
  const [keyHex, setKeyHex] = useState<string>("");
  const saltRef = useRef<Uint8Array | null>(null);

  // Counter states for AES-GCM IV unique generation
  const sendCounterRef = useRef<number>(0);
  const receiveCounterRef = useRef<number>(0);

  // Connection-level references
  const wsRef = useRef<WebSocket | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const activeFileIdRef = useRef<string | null>(null);
  const isTransferringRef = useRef<boolean>(false);

  // File System Access API streaming handles
  const fileWritableStreamRef = useRef<FileSystemWritableFileStream | null>(null);
  const receivedChunksBufferRef = useRef<ArrayBuffer[]>([]); // Fallback for in-memory buffer
  const [fsAccessSupported] = useState<boolean>(() => "showSaveFilePicker" in (window as any));
  const [useFsAccess, setUseFsAccess] = useState<boolean>(() => "showSaveFilePicker" in (window as any));

  // Speed and ETA calculation trackers
  const statsTimerRef = useRef<NodeJS.Timeout | null>(null);
  const bytesAtLastCheckRef = useRef<number>(0);
  const lastCheckTimeRef = useRef<number>(0);

  // Sync state refs to avoid stale closures in callbacks
  const queueRef = useRef<QueueItem[]>(queue);
  const incomingFileRef = useRef<IncomingFileItem | null>(incomingFile);
  const localNicknameRef = useRef<string>(localNickname);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    incomingFileRef.current = incomingFile;
  }, [incomingFile]);

  useEffect(() => {
    localNicknameRef.current = localNickname;
    localStorage.setItem("wrln_nickname", localNickname);
  }, [localNickname]);

  // Reset core states on connection failure or closing
  const resetConnection = useCallback(() => {
    setConnectionStatus("idle");
    setRole(null);
    setRoomId("");
    setIncomingFile(null);
    setStats({ bytesTransferred: 0, totalBytes: 0, speed: 0, eta: null });
    setRemoteNickname("");
    setPeerIp("");
    
    if (statsTimerRef.current) {
      clearInterval(statsTimerRef.current);
      statsTimerRef.current = null;
    }

    if (dataChannelRef.current) {
      dataChannelRef.current.close();
      dataChannelRef.current = null;
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    saltRef.current = null;
    sendCounterRef.current = 0;
    receiveCounterRef.current = 0;
    activeFileIdRef.current = null;
    isTransferringRef.current = false;

    if (fileWritableStreamRef.current) {
      fileWritableStreamRef.current.close().catch(() => {});
      fileWritableStreamRef.current = null;
    }
    receivedChunksBufferRef.current = [];
  }, []);

  // Update speed and ETA statistics
  const startStatsMonitoring = useCallback((totalBytes: number) => {
    bytesAtLastCheckRef.current = 0;
    lastCheckTimeRef.current = Date.now();
    
    if (statsTimerRef.current) clearInterval(statsTimerRef.current);

    statsTimerRef.current = setInterval(() => {
      const now = Date.now();
      const elapsed = (now - lastCheckTimeRef.current) / 1000; // seconds
      if (elapsed <= 0) return;

      const bytesTransferred = bytesAtLastCheckRef.current;
      const speed = bytesTransferred / elapsed; // bytes per second
      const remainingBytes = Math.max(0, totalBytes - bytesTransferred);
      const eta = speed > 1000 ? Math.ceil(remainingBytes / speed) : null;

      setStats((prev) => ({
        ...prev,
        speed,
        eta,
      }));

      // Reset for next window
      bytesAtLastCheckRef.current = 0;
      lastCheckTimeRef.current = now;
    }, 1000);
  }, []);

  const stopStatsMonitoring = useCallback(() => {
    if (statsTimerRef.current) {
      clearInterval(statsTimerRef.current);
      statsTimerRef.current = null;
    }
  }, []);

  // Helper: send an encrypted control message over the data channel
  const sendEncryptedJSON = useCallback(async (channel: RTCDataChannel, obj: any) => {
    if (!cryptoKey || !saltRef.current) {
      throw new Error("Encryption key or session salt is uninitialized.");
    }
    const encrypted = await encryptJSON(cryptoKey, saltRef.current, sendCounterRef.current, obj);
    sendCounterRef.current++;
    channel.send(encrypted);
  }, [cryptoKey]);

  // File chunking and streaming loop
  const streamFile = useCallback(async (channel: RTCDataChannel, item: QueueItem) => {
    if (!cryptoKey || !saltRef.current) {
      setErrorMessage("Cryptographic parameters lost.");
      setConnectionStatus("failed");
      return;
    }

    const file = item.file;
    let offset = 0;
    isTransferringRef.current = true;
    setConnectionStatus("transferring");

    setStats({
      bytesTransferred: 0,
      totalBytes: file.size,
      speed: 0,
      eta: null,
    });
    startStatsMonitoring(file.size);

    const sendChunk = async () => {
      if (!isTransferringRef.current || channel.readyState !== "open") {
        return;
      }

      // Respect backpressure: pause if buffer exceeds threshold
      if (channel.bufferedAmount > BACKPRESSURE_THRESHOLD) {
        return;
      }

      if (offset >= file.size) {
        // File streaming complete
        stopStatsMonitoring();
        await sendEncryptedJSON(channel, { type: "file-end", id: item.id });
        return;
      }

      try {
        const slice = file.slice(offset, offset + CHUNK_SIZE);
        const arrayBuffer = await slice.arrayBuffer();

        // 1-byte control tag: 2 = File binary chunk
        const payload = new Uint8Array(1 + arrayBuffer.byteLength);
        payload[0] = 2; // file chunk type
        payload.set(new Uint8Array(arrayBuffer), 1);

        const encrypted = await encryptData(
          cryptoKey,
          saltRef.current!,
          sendCounterRef.current,
          payload.buffer
        );
        sendCounterRef.current++;
        channel.send(encrypted);

        const chunkLen = arrayBuffer.byteLength;
        offset += chunkLen;
        bytesAtLastCheckRef.current += chunkLen;

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, progress: Math.min(100, Math.round((offset / file.size) * 100)) }
              : q
          )
        );

        setStats((prev) => ({
          ...prev,
          bytesTransferred: offset,
        }));

        // Loop next chunk asynchronously
        setTimeout(sendChunk, 0);
      } catch (err: any) {
        console.error("Chunk read/encrypt failure:", err);
        setErrorMessage(`Failed encrypting chunks: ${err?.message || err}`);
        setConnectionStatus("failed");
      }
    };

    // Configure low buffer callback to resume streaming on drain
    channel.bufferedAmountLowThreshold = CHUNK_SIZE;
    channel.onbufferedamountlow = () => {
      if (isTransferringRef.current) {
        sendChunk();
      }
    };

    // Kick off chunk sending
    sendChunk();
  }, [cryptoKey, startStatsMonitoring, stopStatsMonitoring, sendEncryptedJSON]);

  // Processes next item in queue for sender
  const processNextQueueItem = useCallback(async (channel: RTCDataChannel) => {
    const nextItem = queueRef.current.find((q) => q.status === "pending");
    if (!nextItem) {
      setConnectionStatus("completed");
      isTransferringRef.current = false;
      return;
    }

    activeFileIdRef.current = nextItem.id;
    setQueue((prev) =>
      prev.map((q) => (q.id === nextItem.id ? { ...q, status: "sending" } : q))
    );

    // Send the encrypted metadata control packet
    try {
      await sendEncryptedJSON(channel, {
        type: "file-header",
        id: nextItem.id,
        name: nextItem.name,
        size: nextItem.size,
        fileType: nextItem.type,
      });
    } catch (err: any) {
      setErrorMessage(`Failed initiating transfer session: ${err?.message || err}`);
      setConnectionStatus("failed");
    }
  }, [sendEncryptedJSON]);

  // Set up the local peer connection and event hooks
  const setupPeerConnection = useCallback((ws: WebSocket, encryptionKey: CryptoKey, userRole: "sender" | "receiver", code: string) => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:stun2.l.google.com:19302" },
      ],
    });

    peerConnectionRef.current = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: "signal",
            data: { candidate: event.candidate },
          })
        );
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
        setErrorMessage("Direct peer connection dropped.");
        setConnectionStatus("failed");
      }
    };

    const configureDataChannel = (channel: RTCDataChannel) => {
      dataChannelRef.current = channel;
      channel.binaryType = "arraybuffer";

      channel.onopen = async () => {
        setConnectionStatus("connected");
        if (userRole === "sender") {
          // Generate session salt for AES IVs
          const salt = window.crypto.getRandomValues(new Uint8Array(8));
          saltRef.current = salt;
          sendCounterRef.current = 0;
          receiveCounterRef.current = 0;

          // Send salt in plaintext so receiver can decode IVs
          channel.send(JSON.stringify({ type: "session-init", salt: bufferToHex(salt), nickname: localNicknameRef.current }));

          // Process first queue item
          processNextQueueItem(channel);
        }
      };

      channel.onclose = () => {
        setConnectionStatus("idle");
      };

      channel.onerror = (err) => {
        console.error("Data channel error:", err);
        setErrorMessage("Data transfer channel failed.");
        setConnectionStatus("failed");
      };

      channel.onmessage = async (event) => {
        // Handle Plaintext Session initialization
        if (typeof event.data === "string") {
          try {
            const parsed = JSON.parse(event.data);
            if (parsed.type === "session-init") {
              saltRef.current = new Uint8Array(hexToBuffer(parsed.salt));
              sendCounterRef.current = 0;
              receiveCounterRef.current = 0;
              if (parsed.nickname) {
                setRemoteNickname(parsed.nickname);
              }
              // Send back our local nickname to the sender
              channel.send(JSON.stringify({ type: "peer-nickname", nickname: localNicknameRef.current }));
            } else if (parsed.type === "peer-nickname") {
              if (parsed.nickname) {
                setRemoteNickname(parsed.nickname);
              }
            }
          } catch (err) {
            console.error("Malformed plaintext packet:", err);
          }
          return;
        }

        // Handle Encrypted Binary Packets
        if (event.data instanceof ArrayBuffer) {
          if (!encryptionKey || !saltRef.current) {
            setErrorMessage("Incoming ciphertext detected but keys are not configured.");
            setConnectionStatus("failed");
            return;
          }

          try {
            // Decrypt the block using the current receive counter
            const decrypted = await decryptData(
              encryptionKey,
              saltRef.current,
              receiveCounterRef.current,
              event.data
            );
            receiveCounterRef.current++;

            const payload = new Uint8Array(decrypted);
            const tag = payload[0];

            if (tag === 1) {
              // 1. Control JSON message
              const jsonStr = new TextDecoder().decode(payload.subarray(1));
              const control = JSON.parse(jsonStr);

              if (control.type === "file-header") {
                setIncomingFile({
                  id: control.id,
                  name: control.name,
                  size: control.size,
                  type: control.fileType,
                  status: "pending",
                  progress: 0,
                });
                setStats({
                  bytesTransferred: 0,
                  totalBytes: control.size,
                  speed: 0,
                  eta: null,
                });
              } else if (control.type === "accept-file" && userRole === "sender") {
                // Receiver accepted. Begin streaming!
                const activeItem = queueRef.current.find((q) => q.id === activeFileIdRef.current);
                if (activeItem) {
                  streamFile(channel, activeItem);
                }
              } else if (control.type === "file-end") {
                // Sender finished sending file
                stopStatsMonitoring();
                setIncomingFile((prev) => (prev ? { ...prev, progress: 100, status: "completed" } : null));

                // Close stream if using File System Access
                if (fileWritableStreamRef.current) {
                  await fileWritableStreamRef.current.close();
                  fileWritableStreamRef.current = null;
                } else {
                  // Reassemble in-memory blob for fallback download
                  const activeItem = incomingFileRef.current;
                  if (activeItem && receivedChunksBufferRef.current.length > 0) {
                    const blob = new Blob(receivedChunksBufferRef.current, { type: activeItem.type });
                    const blobUrl = URL.createObjectURL(blob);
                    const link = document.createElement("a");
                    link.href = blobUrl;
                    link.download = activeItem.name;
                    link.click();
                    URL.revokeObjectURL(blobUrl);
                    receivedChunksBufferRef.current = [];
                  }
                }

                // Notify sender that write has completed
                await sendEncryptedJSON(channel, { type: "file-write-complete", id: control.id });
                setConnectionStatus("completed");
              } else if (control.type === "file-write-complete" && userRole === "sender") {
                // Update queue state and process next file
                setQueue((prev) =>
                  prev.map((q) => (q.id === control.id ? { ...q, status: "completed", progress: 100 } : q))
                );
                stopStatsMonitoring();
                processNextQueueItem(channel);
              }
            } else if (tag === 2) {
              // 2. Binary File chunk
              const chunk = payload.subarray(1);
              const chunkLen = chunk.byteLength;

              if (fileWritableStreamRef.current) {
                // Write segment straight to disk
                await fileWritableStreamRef.current.write(chunk);
              } else {
                // Buffer in memory fallback
                receivedChunksBufferRef.current.push(chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunkLen));
              }

              bytesAtLastCheckRef.current += chunkLen;

              setStats((prev) => {
                const updatedBytes = prev.bytesTransferred + chunkLen;
                setIncomingFile((inf) =>
                  inf
                    ? {
                        ...inf,
                        status: "receiving",
                        progress: Math.min(100, Math.round((updatedBytes / inf.size) * 100)),
                      }
                    : null
                );
                return {
                  ...prev,
                  bytesTransferred: updatedBytes,
                };
              });
            }
          } catch (err: any) {
            console.error("Decryption / Tamper warning failed:", err);
            setErrorMessage("Cryptographic authentication check failed. Session immediately aborted for safety.");
            setConnectionStatus("failed");
            resetConnection();
          }
        }
      };
    };

    if (userRole === "sender") {
      const channel = pc.createDataChannel("wireline-transfer", { ordered: true });
      configureDataChannel(channel);
    } else {
      pc.ondatachannel = (event) => {
        configureDataChannel(event.channel);
      };
    }

    return pc;
  }, [processNextQueueItem, streamFile, sendEncryptedJSON, resetConnection, startStatsMonitoring, stopStatsMonitoring]);

  // Connects to the room and coordinates the WebRTC Handshake
  const connectToRoom = useCallback(async (code: string, importedKeyHex?: string) => {
    setErrorMessage(null);
    setConnectionStatus("connecting");
    setRoomId(code.toUpperCase());

    let currentKey: CryptoKey;
    let finalKeyHex: string;

    try {
      if (importedKeyHex) {
        currentKey = await importKeyFromHex(importedKeyHex);
        finalKeyHex = importedKeyHex;
        setRole("receiver");
      } else {
        currentKey = await generateAESKey();
        finalKeyHex = await exportKeyToHex(currentKey);
        setRole("sender");
      }

      setCryptoKey(currentKey);
      setKeyHex(finalKeyHex);
    } catch (err) {
      setErrorMessage("Could not generate secure cryptographic context.");
      setConnectionStatus("failed");
      return;
    }

    // Determine secure ws/wss endpoints
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      // Connect to room on signaling server
      ws.send(JSON.stringify({ type: "join-room", roomId: code.toUpperCase() }));
    };

    ws.onmessage = async (evt) => {
      let msg: SignalingMessage;
      try {
        msg = JSON.parse(evt.data);
      } catch (e) {
        return;
      }

      if (msg.type === "error") {
        setErrorMessage(msg.message || "Failed connecting.");
        setConnectionStatus("failed");
        resetConnection();
        return;
      }

      if (msg.type === "waiting-for-peer") {
        setConnectionStatus("connecting");
      } else if (msg.type === "paired") {
        // Paired! Build peer connection
        const activeRole = msg.role!;
        setRole(activeRole);
        
        const pc = setupPeerConnection(ws, currentKey, activeRole, code);

        if (activeRole === "sender") {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            ws.send(
              JSON.stringify({
                type: "signal",
                data: { sdp: pc.localDescription },
              })
            );
          } catch (err) {
            setErrorMessage("Failed creating WebRTC handshakes.");
            setConnectionStatus("failed");
          }
        }
      } else if (msg.type === "signal") {
        const pc = peerConnectionRef.current;
        if (!pc) return;

        if (msg.data.sdp) {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.data.sdp));
            if (pc.remoteDescription?.type === "offer") {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              ws.send(
                JSON.stringify({
                  type: "signal",
                  data: { sdp: pc.localDescription },
                })
              );
            }
          } catch (err) {
            console.error("Signal sdp error:", err);
          }
        } else if (msg.data.candidate) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(msg.data.candidate));
          } catch (err) {
            console.error("Signal candidate error:", err);
          }
        }
      } else if (msg.type === "peer-disconnected") {
        setErrorMessage(msg.reason || "Your peer closed their browser or lost connection.");
        setConnectionStatus("failed");
        resetConnection();
      }
    };

    ws.onclose = () => {
      // If we are already connected over P2P, ws close doesn't mean failure, as WebRTC handles P2P!
      // But if we are still connecting, yes it's an issue.
    };

    ws.onerror = () => {
      if (connectionStatus === "connecting") {
        setErrorMessage("Could not connect to signaling servers.");
        setConnectionStatus("failed");
      }
    };
  }, [setupPeerConnection, resetConnection, connectionStatus]);

  // Creates a room via REST endpoint and then connects to WebSocket
  const createRoom = useCallback(async () => {
    setErrorMessage(null);
    setConnectionStatus("connecting");

    try {
      const response = await fetch("/api/rooms", { method: "POST" });
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "Room registration failed.");
      }
      const data = await response.json();
      connectToRoom(data.roomId);
    } catch (err: any) {
      setErrorMessage(err?.message || "Signaling server is unresponsive.");
      setConnectionStatus("failed");
    }
  }, [connectToRoom]);

  // Adds files into the send queue
  const addFilesToQueue = useCallback((files: FileList) => {
    const newItems: QueueItem[] = [];
    const maxBytes = 2 * 1024 * 1024 * 1024; // 2 GB

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > maxBytes) {
        setErrorMessage(`File "${file.name}" exceeds the 2 GB limit. Direct chunking is capped at 2 GB.`);
        continue;
      }

      newItems.push({
        id: Math.random().toString(36).substring(2, 11),
        file,
        name: file.name,
        size: file.size,
        type: file.type || "application/octet-stream",
        status: "pending",
        progress: 0,
      });
    }

    if (newItems.length > 0) {
      setQueue((prev) => [...prev, ...newItems]);
      // If we are already paired and idle, trigger sending immediately
      if (connectionStatus === "connected" && dataChannelRef.current?.readyState === "open") {
        processNextQueueItem(dataChannelRef.current);
      }
    }
  }, [connectionStatus, processNextQueueItem]);

  // Removes a pending file from the queue
  const removeQueueItem = useCallback((id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Accepts an incoming file from receiver flow
  const acceptIncomingFile = useCallback(async () => {
    if (!incomingFile || !dataChannelRef.current) return;

    try {
      if (useFsAccess && fsAccessSupported) {
        // Stream directly to disk
        const handle = await (window as any).showSaveFilePicker({
          suggestedName: incomingFile.name,
        });
        const writable = await handle.createWritable();
        fileWritableStreamRef.current = writable;
      } else {
        // Fallback in memory
        receivedChunksBufferRef.current = [];
      }

      setIncomingFile((prev) => (prev ? { ...prev, status: "receiving" } : null));
      setConnectionStatus("transferring");
      startStatsMonitoring(incomingFile.size);

      // Reply with accept control package
      await sendEncryptedJSON(dataChannelRef.current, { type: "accept-file", id: incomingFile.id });
    } catch (err) {
      console.error("Save picker cancelled / failed:", err);
      // Fallback to in-memory silently if permission denied or cancelled but retry
    }
  }, [incomingFile, useFsAccess, fsAccessSupported, sendEncryptedJSON, startStatsMonitoring]);

  // Poll WebRTC connection stats to read the active selected connection path IP
  useEffect(() => {
    if (connectionStatus !== "connected" && connectionStatus !== "transferring") {
      setPeerIp("");
      return;
    }

    const interval = setInterval(async () => {
      const pc = peerConnectionRef.current;
      if (!pc) return;

      try {
        const rtcStats = await pc.getStats();
        let activePair: any = null;

        rtcStats.forEach((report) => {
          if (report.type === "candidate-pair" && report.state === "succeeded" && report.nominated) {
            activePair = report;
          }
        });

        if (activePair) {
          const remoteCandidate = rtcStats.get(activePair.remoteCandidateId);
          if (remoteCandidate) {
            const ip = remoteCandidate.ip || remoteCandidate.address || remoteCandidate.ipAddress;
            const port = remoteCandidate.port;
            const type = remoteCandidate.candidateType || remoteCandidate.protocol;
            if (ip) {
              setPeerIp(`${ip}:${port} (${type?.toUpperCase()})`);
            }
          }
        }
      } catch (err) {
        console.error("Failed to query RTCPeerConnection stats:", err);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [connectionStatus]);

  // Automatically cleans up on unmount
  useEffect(() => {
    return () => {
      if (statsTimerRef.current) clearInterval(statsTimerRef.current);
    };
  }, []);

  return {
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
  };
}
