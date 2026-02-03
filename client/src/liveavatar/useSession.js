import { useLiveAvatarContext } from './LiveAvatarContext';

/**
 * Hook for managing LiveAvatar session operations
 * Now just re-exports from context since all methods are there
 */
export function useSession() {
  const context = useLiveAvatarContext();
  
  return {
    session: context.session,
    sessionState: context.sessionState,
    isStreamReady: context.isStreamReady,
    connectionQuality: context.connectionQuality,
    isAvatarTalking: context.isAvatarTalking,
    startSession: context.startSession,
    stopSession: context.stopSession,
    attachElement: context.attachElement,
    speakText: context.speakText,
    speakAudio: context.speakAudio,
    interrupt: context.interrupt,
    keepAlive: context.keepAlive,
  };
}
