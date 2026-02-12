import { getSocket, emitSessionEvent, onSessionEvent } from './socket';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  // Add TURN server from env if available
  ...(import.meta.env.VITE_TURN_URL
    ? [
        {
          urls: import.meta.env.VITE_TURN_URL,
          username: import.meta.env.VITE_TURN_USERNAME,
          credential: import.meta.env.VITE_TURN_PASSWORD,
        },
      ]
    : []),
];

export interface WebRTCManager {
  localStream: MediaStream | null;
  peerConnections: Map<string, RTCPeerConnection>;
  sessionId: string;

  initialize: (sessionId: string) => Promise<MediaStream>;
  createOffer: (targetUserId: string) => Promise<void>;
  handleRemoteOffer: (userId: string, offer: RTCSessionDescriptionInit) => Promise<void>;
  handleRemoteAnswer: (userId: string, answer: RTCSessionDescriptionInit) => Promise<void>;
  handleRemoteIceCandidate: (userId: string, candidate: RTCIceCandidate) => Promise<void>;
  toggleAudio: (enabled: boolean) => void;
  toggleVideo: (enabled: boolean) => void;
  startScreenShare: () => Promise<MediaStream>;
  stopScreenShare: () => void;
  cleanup: () => void;
}

export function createWebRTCManager(
  onRemoteStream: (userId: string, stream: MediaStream) => void,
  onRemoteStreamRemoved: (userId: string) => void
): WebRTCManager {
  let localStream: MediaStream | null = null;
  let screenStream: MediaStream | null = null;
  const peerConnections = new Map<string, RTCPeerConnection>();
  let sessionId = '';

  const cleanupListeners: Array<() => void> = [];

  function createPeerConnection(userId: string): RTCPeerConnection {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    // Add local tracks
    if (localStream) {
      localStream.getTracks().forEach((track) => {
        pc.addTrack(track, localStream!);
      });
    }

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        emitSessionEvent('webrtc:ice-candidate', {
          sessionId,
          targetUserId: userId,
          candidate: event.candidate,
        });
      }
    };

    // Handle remote tracks
    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        onRemoteStream(userId, stream);
      }
    };

    // Handle connection state changes
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        onRemoteStreamRemoved(userId);
        peerConnections.delete(userId);
      }
    };

    peerConnections.set(userId, pc);
    return pc;
  }

  async function initialize(sid: string): Promise<MediaStream> {
    sessionId = sid;

    // Get user media
    localStream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: 'user',
      },
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    // Set up socket listeners
    cleanupListeners.push(
      onSessionEvent('webrtc:remote-offer', async ({ userId, offer }) => {
        await handleRemoteOffer(userId, offer);
      })
    );

    cleanupListeners.push(
      onSessionEvent('webrtc:remote-answer', async ({ userId, answer }) => {
        await handleRemoteAnswer(userId, answer);
      })
    );

    cleanupListeners.push(
      onSessionEvent('webrtc:remote-ice-candidate', async ({ userId, candidate }) => {
        await handleRemoteIceCandidate(userId, candidate);
      })
    );

    return localStream;
  }

  async function createOffer(targetUserId: string): Promise<void> {
    const pc = createPeerConnection(targetUserId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    emitSessionEvent('webrtc:offer', {
      sessionId,
      targetUserId,
      offer,
    });
  }

  async function handleRemoteOffer(
    userId: string,
    offer: RTCSessionDescriptionInit
  ): Promise<void> {
    const pc = createPeerConnection(userId);
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    emitSessionEvent('webrtc:answer', {
      sessionId,
      targetUserId: userId,
      answer,
    });
  }

  async function handleRemoteAnswer(
    userId: string,
    answer: RTCSessionDescriptionInit
  ): Promise<void> {
    const pc = peerConnections.get(userId);
    if (pc) {
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
    }
  }

  async function handleRemoteIceCandidate(
    userId: string,
    candidate: RTCIceCandidate
  ): Promise<void> {
    const pc = peerConnections.get(userId);
    if (pc) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }

  function toggleAudio(enabled: boolean): void {
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = enabled;
      });
    }
  }

  function toggleVideo(enabled: boolean): void {
    if (localStream) {
      localStream.getVideoTracks().forEach((track) => {
        track.enabled = enabled;
      });
    }
  }

  async function startScreenShare(): Promise<MediaStream> {
    screenStream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        cursor: 'always',
      } as MediaTrackConstraints,
      audio: false,
    });

    // Replace video track in all peer connections
    const videoTrack = screenStream.getVideoTracks()[0];
    peerConnections.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender) {
        sender.replaceTrack(videoTrack);
      }
    });

    // Handle screen share stop
    videoTrack.onended = () => {
      stopScreenShare();
    };

    return screenStream;
  }

  function stopScreenShare(): void {
    if (screenStream) {
      screenStream.getTracks().forEach((track) => track.stop());
      screenStream = null;

      // Restore camera track
      if (localStream) {
        const videoTrack = localStream.getVideoTracks()[0];
        peerConnections.forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender && videoTrack) {
            sender.replaceTrack(videoTrack);
          }
        });
      }
    }
  }

  function cleanup(): void {
    // Stop all tracks
    localStream?.getTracks().forEach((track) => track.stop());
    screenStream?.getTracks().forEach((track) => track.stop());

    // Close all peer connections
    peerConnections.forEach((pc) => pc.close());
    peerConnections.clear();

    // Remove listeners
    cleanupListeners.forEach((cleanup) => cleanup());
    cleanupListeners.length = 0;

    localStream = null;
    screenStream = null;
  }

  return {
    get localStream() {
      return localStream;
    },
    peerConnections,
    get sessionId() {
      return sessionId;
    },
    initialize,
    createOffer,
    handleRemoteOffer,
    handleRemoteAnswer,
    handleRemoteIceCandidate,
    toggleAudio,
    toggleVideo,
    startScreenShare,
    stopScreenShare,
    cleanup,
  };
}
