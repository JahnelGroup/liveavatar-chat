import React, { useState, useRef, useEffect, useCallback } from 'react';
import { LiveAvatarProvider, useSession } from './liveavatar';
import { SessionState } from '@heygen/liveavatar-web-sdk';
import './Chat.css';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';
const MAX_MESSAGE_LENGTH = 4000;

/**
 * Avatar Video Component
 * Displays the real-time streaming avatar video
 */
function AvatarVideo() {
  const videoRef = useRef(null);
  const { 
    isStreamReady, 
    attachElement, 
    sessionState,
    connectionQuality,
    isAvatarTalking,
  } = useSession();

  useEffect(() => {
    if (isStreamReady && videoRef.current) {
      attachElement(videoRef.current);
    }
  }, [isStreamReady, attachElement]);

  const isConnecting = sessionState === SessionState.CONNECTING;
  const isConnected = sessionState === SessionState.CONNECTED;

  return (
    <div className="avatar-container">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className={`avatar-video ${isStreamReady ? 'ready' : ''}`}
      />
      {!isStreamReady && (
        <div className="avatar-placeholder">
          {isConnecting ? (
            <>
              <span className="spinner large"></span>
              <p>Connecting to avatar...</p>
            </>
          ) : (
            <p>Avatar video will appear here</p>
          )}
        </div>
      )}
      {isConnected && (
        <div className="avatar-status">
          <span className={`status-dot ${isAvatarTalking ? 'talking' : ''}`}></span>
          <span className="status-text">
            {isAvatarTalking ? 'Speaking...' : 'Listening'}
          </span>
          <span className="quality-badge">{connectionQuality}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Chat Messages Component
 */
function ChatMessages({ messages, isLoading }) {
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <div className="chat-messages">
      {messages.length === 0 ? (
        <div className="chat-empty">
          <p>Start a conversation with your AI life coach</p>
          <p className="chat-hint">Start an avatar session to see your coach speak!</p>
        </div>
      ) : (
        messages.map((message) => (
          <div key={message.id} className={`message ${message.role}`}>
            <div className="message-content">
              <div className={`message-text ${message.isError ? 'error' : ''}`}>
                {message.content}
              </div>
            </div>
          </div>
        ))
      )}

      {isLoading && (
        <div className="message assistant">
          <div className="message-content">
            <div className="message-loading">
              <span className="spinner"></span>
              Thinking...
            </div>
          </div>
        </div>
      )}

      <div ref={messagesEndRef} />
    </div>
  );
}

/**
 * Chat Input Component
 */
function ChatInput({ onSend, disabled }) {
  const [inputValue, setInputValue] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const message = inputValue.trim();
    if (message && !disabled) {
      onSend(message);
      setInputValue('');
    }
  };

  return (
    <form className="chat-input-form" onSubmit={handleSubmit}>
      <div className="chat-input-wrapper">
        <input
          type="text"
          className="chat-input"
          placeholder="Type your message..."
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          disabled={disabled}
          maxLength={MAX_MESSAGE_LENGTH}
          autoFocus
        />
        {inputValue.length > MAX_MESSAGE_LENGTH * 0.8 && (
          <span className={`char-counter ${inputValue.length >= MAX_MESSAGE_LENGTH ? 'at-limit' : ''}`}>
            {inputValue.length}/{MAX_MESSAGE_LENGTH}
          </span>
        )}
      </div>
      <button
        type="submit"
        className="chat-send-button"
        disabled={disabled || !inputValue.trim()}
      >
        Send
      </button>
    </form>
  );
}

/**
 * Chat content when avatar session is active
 */
function ChatWithAvatarContent({ messages, isLoading, onSendMessage, onSessionEnd }) {
  const { session, sessionState, startSession, stopSession, speakAudio, isAvatarTalking } = useSession();
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Start the avatar stream when session is ready
  useEffect(() => {
    if (session && sessionState === SessionState.INACTIVE) {
      console.log('Starting avatar session...');
      startSession().catch((err) => console.error('Failed to start session:', err));
    }
  }, [session, sessionState, startSession]);

  const handleSend = async (messageText) => {
    const responseContent = await onSendMessage(messageText);
    
    // Make avatar speak the response using TTS
    if (responseContent && sessionState === SessionState.CONNECTED) {
      setIsSpeaking(true);
      try {
        // Convert text to audio using ElevenLabs TTS
        console.log('Converting response to speech...');
        const ttsResponse = await fetch(`${API_URL}/api/tts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: responseContent }),
        });

        if (!ttsResponse.ok) {
          const errorData = await ttsResponse.json();
          throw new Error(errorData.error || 'TTS failed');
        }

        const { audio } = await ttsResponse.json();
        
        // Make avatar speak the audio
        console.log('Making avatar speak audio...');
        speakAudio(audio);
      } catch (err) {
        console.error('Avatar speak error:', err);
      } finally {
        setIsSpeaking(false);
      }
    }
  };

  const handleEndSession = async () => {
    await stopSession();
    onSessionEnd();
  };

  const isConnected = sessionState === SessionState.CONNECTED;

  return (
    <div className="chat-container with-avatar">
      <AvatarVideo />
      <ChatMessages messages={messages} isLoading={isLoading} />
      <ChatInput 
        onSend={handleSend} 
        disabled={isLoading || isSpeaking || isAvatarTalking} 
      />
      <div className="session-controls">
        {isConnected && (
          <button 
            className="session-button stop"
            onClick={handleEndSession}
          >
            End Session
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Main Chat Component
 * Handles session token fetching and provides LiveAvatar context
 */
function Chat() {
  const [sessionToken, setSessionToken] = useState(null);
  const [apiUrl, setApiUrl] = useState(null);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [chatSessionId, setChatSessionId] = useState(null);

  const handleStartSession = async () => {
    setIsStarting(true);
    setError(null);

    try {
      const response = await fetch(`${API_URL}/api/liveavatar/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to start avatar session');
      }

      setSessionToken(data.session_token);
      setApiUrl(data.api_url);
    } catch (err) {
      console.error('Error starting session:', err);
      setError(err.message);
    } finally {
      setIsStarting(false);
    }
  };

  const handleSessionEnd = () => {
    setSessionToken(null);
    setApiUrl(null);
  };

  const handleSendMessage = useCallback(async (messageText) => {
    if (messageText.length > MAX_MESSAGE_LENGTH) {
      setMessages((prev) => [...prev, {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: `Message too long. Maximum ${MAX_MESSAGE_LENGTH} characters allowed.`,
        timestamp: Date.now(),
        isError: true,
      }]);
      return null;
    }

    const userMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: messageText,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 35000);

      const response = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          message: messageText,
          sessionId: chatSessionId,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `API error: ${response.status}`);
      }

      if (data.sessionId && !chatSessionId) {
        setChatSessionId(data.sessionId);
      }

      setMessages((prev) => [...prev, {
        id: data.id,
        role: 'assistant',
        content: data.content,
        timestamp: data.timestamp,
      }]);

      // Return the response content so the avatar wrapper can speak it
      return data.content;
    } catch (error) {
      console.error('Error sending message:', error);
      
      let errorText = 'Failed to get response.';
      if (error.name === 'AbortError') {
        errorText = 'Request timed out. Please try again.';
      } else if (error.message) {
        errorText = error.message;
      }

      setMessages((prev) => [...prev, {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: `Error: ${errorText}`,
        timestamp: Date.now(),
        isError: true,
      }]);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [chatSessionId]);

  // If we have a session token, render the avatar chat
  if (sessionToken) {
    return (
      <LiveAvatarProvider sessionToken={sessionToken} apiUrl={apiUrl}>
        <ChatWithAvatarContent
          messages={messages}
          isLoading={isLoading}
          onSendMessage={handleSendMessage}
          onSessionEnd={handleSessionEnd}
        />
      </LiveAvatarProvider>
    );
  }

  // Otherwise, render the session start UI with basic chat
  return (
    <div className="chat-container">
      <div className="avatar-container inactive">
        <div className="avatar-placeholder">
          <p>Click "Start Avatar Session" to begin</p>
          {error && <p className="error-text">{error}</p>}
        </div>
      </div>

      <ChatMessages messages={messages} isLoading={isLoading} />
      <ChatInput onSend={handleSendMessage} disabled={isLoading} />

      <div className="session-controls">
        <button 
          className="session-button start"
          onClick={handleStartSession}
          disabled={isStarting}
        >
          {isStarting ? (
            <>
              <span className="spinner"></span>
              Starting...
            </>
          ) : (
            'Start Avatar Session'
          )}
        </button>
      </div>
    </div>
  );
}

export default Chat;
