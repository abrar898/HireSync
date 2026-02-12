import { create } from 'zustand';
import type { SessionState as SessionStatus, Participant, FileState, RunResult } from '@/types';

interface SessionState {
  // Session metadata
  sessionId: string | null;
  status: SessionStatus;
  language: string;
  participants: Participant[];
  isHost: boolean;

  // Editor state
  files: FileState[];
  activeFileIndex: number;

  // Run state
  isRunning: boolean;
  runResult: RunResult | null;

  // WebRTC state
  localStream: MediaStream | null;
  remoteStreams: Map<string, MediaStream>;
  isMicEnabled: boolean;
  isCameraEnabled: boolean;
  isScreenSharing: boolean;

  // Recording
  isRecording: boolean;
  recordingStartTime: number | null;

  // Actions
  setSession: (sessionId: string, isHost: boolean, language: string) => void;
  setStatus: (status: SessionStatus) => void;
  setParticipants: (participants: Participant[]) => void;
  addParticipant: (participant: Participant) => void;
  removeParticipant: (participantId: string) => void;

  setFiles: (files: FileState[]) => void;
  setActiveFileIndex: (index: number) => void;
  updateFileContent: (index: number, content: string) => void;
  addFile: (file: FileState) => void;

  setRunning: (isRunning: boolean) => void;
  setRunResult: (result: RunResult | null) => void;

  setLocalStream: (stream: MediaStream | null) => void;
  addRemoteStream: (participantId: string, stream: MediaStream) => void;
  removeRemoteStream: (participantId: string) => void;
  toggleMic: () => void;
  toggleCamera: () => void;
  setScreenSharing: (isSharing: boolean) => void;

  setRecording: (isRecording: boolean, startTime?: number) => void;

  resetSession: () => void;
}

const initialState = {
  sessionId: null,
  status: 'scheduled' as SessionStatus,
  language: 'javascript',
  participants: [],
  isHost: false,
  files: [{ path: 'main.js', content: '// Start coding here\n', language: 'javascript' }],
  activeFileIndex: 0,
  isRunning: false,
  runResult: null,
  localStream: null,
  remoteStreams: new Map<string, MediaStream>(),
  isMicEnabled: true,
  isCameraEnabled: true,
  isScreenSharing: false,
  isRecording: false,
  recordingStartTime: null,
};

export const useSessionStore = create<SessionState>()((set, get) => ({
  ...initialState,

  setSession: (sessionId, isHost, language) => {
    const ext = getFileExtension(language);
    set({
      sessionId,
      isHost,
      language,
      files: [{ path: `main.${ext}`, content: getStarterCode(language), language }],
    });
  },

  setStatus: (status) => set({ status }),

  setParticipants: (participants) => set({ participants }),

  addParticipant: (participant) =>
    set((state) => ({
      participants: [...state.participants, participant],
    })),

  removeParticipant: (participantId) =>
    set((state) => ({
      participants: state.participants.filter((p) => p.id !== participantId),
    })),

  setFiles: (files) => set({ files }),

  setActiveFileIndex: (index) => set({ activeFileIndex: index }),

  updateFileContent: (index, content) =>
    set((state) => ({
      files: state.files.map((f, i) => (i === index ? { ...f, content } : f)),
    })),

  addFile: (file) =>
    set((state) => ({
      files: [...state.files, file],
    })),

  setRunning: (isRunning) => set({ isRunning }),

  setRunResult: (result) => set({ runResult: result }),

  setLocalStream: (stream) => set({ localStream: stream }),

  addRemoteStream: (participantId, stream) =>
    set((state) => {
      const streams = new Map(state.remoteStreams);
      streams.set(participantId, stream);
      return { remoteStreams: streams };
    }),

  removeRemoteStream: (participantId) =>
    set((state) => {
      const streams = new Map(state.remoteStreams);
      streams.delete(participantId);
      return { remoteStreams: streams };
    }),

  toggleMic: () => {
    const { localStream, isMicEnabled } = get();
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = !isMicEnabled;
      });
    }
    set({ isMicEnabled: !isMicEnabled });
  },

  toggleCamera: () => {
    const { localStream, isCameraEnabled } = get();
    if (localStream) {
      localStream.getVideoTracks().forEach((track) => {
        track.enabled = !isCameraEnabled;
      });
    }
    set({ isCameraEnabled: !isCameraEnabled });
  },

  setScreenSharing: (isSharing) => set({ isScreenSharing: isSharing }),

  setRecording: (isRecording, startTime) =>
    set({
      isRecording,
      recordingStartTime: isRecording ? startTime ?? Date.now() : null,
    }),

  resetSession: () => set(initialState),
}));

function getFileExtension(language: string): string {
  const extensions: Record<string, string> = {
    javascript: 'js',
    typescript: 'ts',
    python: 'py',
    java: 'java',
    cpp: 'cpp',
    c: 'c',
    go: 'go',
    rust: 'rs',
    ruby: 'rb',
    php: 'php',
    swift: 'swift',
    kotlin: 'kt',
  };
  return extensions[language] || 'txt';
}

function getStarterCode(language: string): string {
  const starters: Record<string, string> = {
    javascript: '// Write your solution here\n\nfunction solution() {\n  \n}\n',
    typescript: '// Write your solution here\n\nfunction solution(): void {\n  \n}\n',
    python: '# Write your solution here\n\ndef solution():\n    pass\n',
    java: '// Write your solution here\n\npublic class Solution {\n    public static void main(String[] args) {\n        \n    }\n}\n',
    cpp: '// Write your solution here\n\n#include <iostream>\nusing namespace std;\n\nint main() {\n    \n    return 0;\n}\n',
    go: '// Write your solution here\n\npackage main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello")\n}\n',
    rust: '// Write your solution here\n\nfn main() {\n    \n}\n',
  };
  return starters[language] || '// Write your solution here\n';
}
