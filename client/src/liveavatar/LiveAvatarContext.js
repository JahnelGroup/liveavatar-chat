import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import {
  LiveAvatarSession,
  SessionState,
  SessionEvent,
  ConnectionQuality,
  AgentEventsEnum,
} from '@heygen/liveavatar-web-sdk';

const LiveAvatarContext = createContext(null);

/**
 * LiveAvatar Context Provider
 * Manages the LiveAvatar session lifecycle
 */
export function LiveAvatarProvider({ children, sessionToken, apiUrl }) {
  const sessionRef = useRef(null);
  const [session, setSession] = useState(null);
  const [sessionState, setSessionState] = useState(SessionState.INACTIVE);
  const [connectionQuality, setConnectionQuality] = useState(ConnectionQuality.UNKNOWN);
  const [isStreamReady, setIsStreamReady] = useState(false);
  const [isAvatarTalking, setIsAvatarTalking] = useState(false);

  // Initialize session when token is provided
  useEffect(() => {
    if (!sessionToken) return;
    
    console.log('Creating LiveAvatarSession with token');
    const config = {
      voiceChat: false,
      apiUrl: apiUrl || 'https://api.liveavatar.com',
    };
    
    const newSession = new LiveAvatarSession(sessionToken, config);
    sessionRef.current = newSession;
    setSession(newSession);

    // Set up event listeners
    const handleStateChange = (state) => {
      console.log('Session state changed:', state);
      setSessionState(state);
      if (state === SessionState.DISCONNECTED) {
        setIsStreamReady(false);
      }
    };

    const handleStreamReady = () => {
      console.log('Stream is ready!');
      setIsStreamReady(true);
    };

    const handleQualityChange = (quality) => {
      console.log('Connection quality:', quality);
      setConnectionQuality(quality);
    };

    const handleAvatarStart = () => {
      console.log('Avatar started speaking');
      setIsAvatarTalking(true);
    };

    const handleAvatarEnd = () => {
      console.log('Avatar stopped speaking');
      setIsAvatarTalking(false);
    };

    newSession.on(SessionEvent.SESSION_STATE_CHANGED, handleStateChange);
    newSession.on(SessionEvent.SESSION_STREAM_READY, handleStreamReady);
    newSession.on(SessionEvent.SESSION_CONNECTION_QUALITY_CHANGED, handleQualityChange);
    newSession.on(AgentEventsEnum.AVATAR_SPEAK_STARTED, handleAvatarStart);
    newSession.on(AgentEventsEnum.AVATAR_SPEAK_ENDED, handleAvatarEnd);

    // Cleanup
    return () => {
      console.log('Cleaning up session');
      newSession.off(SessionEvent.SESSION_STATE_CHANGED, handleStateChange);
      newSession.off(SessionEvent.SESSION_STREAM_READY, handleStreamReady);
      newSession.off(SessionEvent.SESSION_CONNECTION_QUALITY_CHANGED, handleQualityChange);
      newSession.off(AgentEventsEnum.AVATAR_SPEAK_STARTED, handleAvatarStart);
      newSession.off(AgentEventsEnum.AVATAR_SPEAK_ENDED, handleAvatarEnd);
      newSession.stop().catch(() => {});
      sessionRef.current = null;
      setSession(null);
    };
  }, [sessionToken, apiUrl]);

  // Session control methods
  const startSession = useCallback(async () => {
    if (!session) {
      console.error('Cannot start: session not initialized');
      return;
    }
    console.log('Starting session...');
    return await session.start();
  }, [session]);

  const stopSession = useCallback(async () => {
    if (!session) return;
    console.log('Stopping session...');
    return await session.stop();
  }, [session]);

  const attachElement = useCallback((element) => {
    if (!session) {
      console.error('Cannot attach: session not initialized');
      return;
    }
    console.log('Attaching video element');
    return session.attach(element);
  }, [session]);

  // speakText uses repeat() - only works in FULL mode (not CUSTOM)
  const speakText = useCallback(async (text) => {
    if (!session) {
      console.error('Cannot speak: session not initialized');
      return;
    }
    console.log('Making avatar speak (text):', text.substring(0, 50) + '...');
    return session.repeat(text);
  }, [session]);

  // speakAudio uses repeatAudio() - required for CUSTOM mode
  // Audio must be base64 PCM at 24kHz (from ElevenLabs or similar TTS)
  const speakAudio = useCallback((audio) => {
    if (!session) {
      console.error('Cannot speak audio: session not initialized');
      return;
    }
    console.log('Making avatar speak (audio):', audio.length, 'bytes');
    return session.repeatAudio(audio);
  }, [session]);

  const interrupt = useCallback(async () => {
    if (!session) return;
    return await session.interrupt();
  }, [session]);

  const keepAlive = useCallback(async () => {
    if (!session) return;
    return await session.keepAlive();
  }, [session]);

  const value = {
    session,
    sessionState,
    isStreamReady,
    connectionQuality,
    isAvatarTalking,
    startSession,
    stopSession,
    attachElement,
    speakText,
    speakAudio,
    interrupt,
    keepAlive,
  };

  return (
    <LiveAvatarContext.Provider value={value}>
      {children}
    </LiveAvatarContext.Provider>
  );
}

/**
 * Hook to access LiveAvatar context
 */
export function useLiveAvatarContext() {
  const context = useContext(LiveAvatarContext);
  if (!context) {
    throw new Error('useLiveAvatarContext must be used within a LiveAvatarProvider');
  }
  return context;
}

export { SessionState, ConnectionQuality };
