import { onChildAdded, push, ref, remove } from 'firebase/database';
import { rtdb } from './firebaseRtdb';
import { MatchOptionalWebRtc, MatchPlayerPose, MatchStateSnapshot, UnsubscribeFn } from './matchNet';

interface SignalPayload {
  from: string;
  type: 'offer' | 'answer' | 'ice';
  sdp?: string;
  candidate?: string;
  ts: number;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/**
 * Optional Step 3 WebRTC P2P fast-path upgrade layered ON TOP of the working RTDB baseline.
 * `InMatchNet` switches to `'webrtc'` ONLY after receiving a real decoded packet on this channel,
 * and falls back automatically to RTDB if no packet arrives for 2000ms.
 */
export function createMatchWebRtcUpgrade(opts: {
  code: string;
  myUid: string;
  hostUid: string;
  peerUids: string[];
  onPacket: (
    payload: { kind: 'pose'; pose: MatchPlayerPose } | { kind: 'state'; state: MatchStateSnapshot },
  ) => void;
  onError: (err: unknown, path: string) => void;
}): MatchOptionalWebRtc {
  const isHost = opts.myUid === opts.hostUid;
  const pcs = new Map<string, RTCPeerConnection>();
  const dcs = new Map<string, RTCDataChannel>();
  let signalUnsub: UnsubscribeFn | null = null;
  let stopped = false;

  const sendSignal = (toUid: string, payload: SignalPayload) => {
    const path = `lobbies/${opts.code}/signals/${toUid}`;
    void push(ref(rtdb, path), payload).catch((err) => opts.onError(err, path));
  };

  const ensurePeer = (remoteUid: string): RTCPeerConnection => {
    const existing = pcs.get(remoteUid);
    if (existing) return existing;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcs.set(remoteUid, pc);

    pc.onicecandidate = (ev) => {
      if (!ev.candidate || stopped) return;
      sendSignal(remoteUid, {
        from: opts.myUid,
        type: 'ice',
        candidate: JSON.stringify(ev.candidate.toJSON()),
        ts: Date.now(),
      });
    };

    const bindDc = (dc: RTCDataChannel) => {
      dcs.set(remoteUid, dc);
      dc.onmessage = (ev) => {
        if (stopped || typeof ev.data !== 'string') return;
        try {
          const parsed = JSON.parse(ev.data) as
            | { kind: 'pose'; pose: MatchPlayerPose }
            | { kind: 'state'; state: MatchStateSnapshot };
          if (parsed && (parsed.kind === 'pose' || parsed.kind === 'state')) {
            opts.onPacket(parsed);
          }
        } catch {
          // ignore malformed payload
        }
      };
    };

    if (isHost) {
      bindDc(pc.createDataChannel('match-fast', { ordered: false, maxRetransmits: 0 }));
      void pc
        .createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => {
          if (stopped) return;
          sendSignal(remoteUid, { from: opts.myUid, type: 'offer', sdp: offer.sdp, ts: Date.now() });
        })
        .catch(() => {});
    } else {
      pc.ondatachannel = (ev) => bindDc(ev.channel);
    }

    return pc;
  };

  return {
    start() {
      stopped = false;
      const inboxPath = `lobbies/${opts.code}/signals/${opts.myUid}`;
      signalUnsub = onChildAdded(
        ref(rtdb, inboxPath),
        (snap) => {
          if (stopped) return;
          const sig = snap.val() as SignalPayload | null;
          void remove(snap.ref).catch(() => {});
          if (!sig || !sig.from || sig.from === opts.myUid) return;
          const pc = ensurePeer(sig.from);
          void (async () => {
            try {
              if (sig.type === 'offer' && sig.sdp) {
                await pc.setRemoteDescription({ type: 'offer', sdp: sig.sdp });
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                sendSignal(sig.from, { from: opts.myUid, type: 'answer', sdp: answer.sdp, ts: Date.now() });
              } else if (sig.type === 'answer' && sig.sdp) {
                await pc.setRemoteDescription({ type: 'answer', sdp: sig.sdp });
              } else if (sig.type === 'ice' && sig.candidate) {
                await pc.addIceCandidate(JSON.parse(sig.candidate) as RTCIceCandidateInit);
              }
            } catch {
              // RTDB baseline continues unaffected
            }
          })();
        },
        (err) => opts.onError(err, inboxPath),
      );

      if (isHost) {
        for (const uid of opts.peerUids) {
          if (uid !== opts.myUid) ensurePeer(uid);
        }
      }
    },
    stop() {
      stopped = true;
      if (signalUnsub) {
        try { signalUnsub(); } catch {}
        signalUnsub = null;
      }
      for (const dc of dcs.values()) {
        try { dc.close(); } catch {}
      }
      dcs.clear();
      for (const pc of pcs.values()) {
        try { pc.close(); } catch {}
      }
      pcs.clear();
    },
    sendFast(payload) {
      let sentAny = false;
      const encoded = JSON.stringify(payload);
      for (const dc of dcs.values()) {
        if (dc.readyState === 'open') {
          try {
            dc.send(encoded);
            sentAny = true;
          } catch {
            // ignore, RTDB fallback handles it
          }
        }
      }
      return sentAny;
    },
  };
}
