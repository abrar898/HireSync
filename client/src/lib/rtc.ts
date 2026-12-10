/**
 * Small WebRTC mesh for an interview room (usually two people).
 *
 * Uses the "perfect negotiation" pattern, so either side may (re)negotiate
 * without glare: the peer with the smaller user id is "polite" and yields.
 * Each connection gets one audio and one video transceiver up front, and local
 * tracks are swapped in with replaceTrack, so turning the camera or mic on/off
 * never needs renegotiation. Media is only requested when the user asks.
 */
import type { Socket } from 'socket.io-client';

type Kind = 'audio' | 'video';

interface Peer {
  pc: RTCPeerConnection;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  stream: MediaStream;
}

export interface MeshEvents {
  onStream: (userId: string, stream: MediaStream) => void;
  onPeerState: (userId: string, state: RTCPeerConnectionState) => void;
}

function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  const url = import.meta.env.VITE_TURN_URL;
  if (url) {
    servers.push({ urls: url, username: import.meta.env.VITE_TURN_USERNAME, credential: import.meta.env.VITE_TURN_PASSWORD });
  }
  return servers;
}

export class Mesh {
  private peers = new Map<string, Peer>();
  private tracks: Record<Kind, MediaStreamTrack | null> = { audio: null, video: null };
  private offs: Array<() => void> = [];

  constructor(private socket: Socket, private selfId: string, private events: MeshEvents) {
    const on = (event: string, fn: (data: any) => void) => {
      socket.on(event, fn);
      this.offs.push(() => socket.off(event, fn));
    };
    on('rtc:offer', (d) => void this.onDescription(d.fromUserId, d.description));
    on('rtc:answer', (d) => void this.onDescription(d.fromUserId, d.description));
    on('rtc:ice-candidate', (d) => void this.onCandidate(d.fromUserId, d.candidate));
  }

  /** Start a connection to someone who was already in the room. */
  connect(userId: string): void {
    if (userId === this.selfId || this.peers.has(userId)) return;
    const peer = this.createPeer(userId);
    (['audio', 'video'] as Kind[]).forEach((kind) => {
      peer.pc.addTransceiver(kind, { direction: 'sendrecv' }).sender.replaceTrack(this.tracks[kind]);
    });
  }

  disconnect(userId: string): void {
    const peer = this.peers.get(userId);
    if (!peer) return;
    peer.pc.close();
    this.peers.delete(userId);
    this.events.onPeerState(userId, 'closed');
  }

  /** Swap a local track in or out on every connection. Pass null to stop sending. */
  setTrack(kind: Kind, track: MediaStreamTrack | null): void {
    this.tracks[kind] = track;
    for (const { pc } of this.peers.values()) {
      for (const t of pc.getTransceivers()) {
        if (t.receiver.track.kind === kind && t.currentDirection !== 'stopped') {
          void t.sender.replaceTrack(track);
        }
      }
    }
  }

  destroy(): void {
    this.offs.forEach((off) => off());
    for (const id of [...this.peers.keys()]) this.disconnect(id);
  }

  private createPeer(userId: string): Peer {
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    const peer: Peer = { pc, polite: this.selfId < userId, makingOffer: false, ignoreOffer: false, stream: new MediaStream() };
    this.peers.set(userId, peer);

    pc.onnegotiationneeded = async () => {
      try {
        peer.makingOffer = true;
        await pc.setLocalDescription();
        this.socket.emit('rtc:offer', { targetUserId: userId, description: pc.localDescription });
      } catch (error) {
        console.warn('Negotiation failed', error);
      } finally {
        peer.makingOffer = false;
      }
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.socket.emit('rtc:ice-candidate', { targetUserId: userId, candidate });
    };
    pc.ontrack = ({ track }) => {
      peer.stream.getTracks().filter((t) => t.kind === track.kind).forEach((t) => peer.stream.removeTrack(t));
      peer.stream.addTrack(track);
      this.events.onStream(userId, peer.stream);
    };
    pc.onconnectionstatechange = () => {
      this.events.onPeerState(userId, pc.connectionState);
      if (pc.connectionState === 'failed') pc.restartIce();
    };
    return peer;
  }

  private async onDescription(userId: string, description: RTCSessionDescriptionInit): Promise<void> {
    if (!userId || !description) return;
    const peer = this.peers.get(userId) ?? this.createPeer(userId);
    const { pc } = peer;
    const collision = description.type === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable');
    peer.ignoreOffer = !peer.polite && collision;
    if (peer.ignoreOffer) return;

    try {
      await pc.setRemoteDescription(description);
      if (description.type === 'offer') {
        // Send our media back on the transceivers the offer created.
        for (const t of pc.getTransceivers()) {
          const kind = t.receiver.track.kind as Kind;
          if (t.currentDirection === 'stopped') continue;
          t.direction = 'sendrecv';
          await t.sender.replaceTrack(this.tracks[kind]);
        }
        await pc.setLocalDescription();
        this.socket.emit('rtc:answer', { targetUserId: userId, description: pc.localDescription });
      }
    } catch (error) {
      console.warn('Failed to apply remote description', error);
    }
  }

  private async onCandidate(userId: string, candidate: RTCIceCandidateInit): Promise<void> {
    const peer = this.peers.get(userId);
    if (!peer || !candidate) return;
    try {
      await peer.pc.addIceCandidate(candidate);
    } catch (error) {
      if (!peer.ignoreOffer) console.warn('Failed to add ICE candidate', error);
    }
  }
}

/** Ask for one device. Returns null (with a reason) instead of throwing. */
export async function getTrack(kind: Kind): Promise<{ track: MediaStreamTrack | null; error?: string }> {
  if (!navigator.mediaDevices?.getUserMedia) {
    return { track: null, error: 'This browser does not support camera or microphone access.' };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia(
      kind === 'audio'
        ? { audio: { echoCancellation: true, noiseSuppression: true } }
        : { video: { width: { ideal: 640 }, height: { ideal: 360 }, facingMode: 'user' } }
    );
    return { track: stream.getTracks()[0] ?? null };
  } catch (error) {
    const name = (error as DOMException)?.name;
    const device = kind === 'audio' ? 'microphone' : 'camera';
    if (name === 'NotAllowedError') return { track: null, error: `Permission to use your ${device} was denied.` };
    if (name === 'NotFoundError') return { track: null, error: `No ${device} was found.` };
    return { track: null, error: `Could not start your ${device}.` };
  }
}
