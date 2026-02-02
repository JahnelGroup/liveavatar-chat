import React, { useState, useRef, useEffect } from 'react';
import './Chat.css';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

function Chat() {
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [avatarLoading, setAvatarLoading] = useState({});
  const [avatarVideos, setAvatarVideos] = useState({});
  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (e) => {
    e.preventDefault();

    if (!inputValue.trim()) {
      return;
    }

    // Add user message to UI
    const userMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: inputValue,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setIsLoading(true);

    try {
      // Send to backend
      const response = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: inputValue }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const data = await response.json();

      // Add AI response to UI
      const aiMessage = {
        id: data.id,
        role: 'assistant',
        content: data.content,
        timestamp: data.timestamp,
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (error) {
      console.error('Error sending message:', error);
      const errorMessage = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: `Error: Failed to get response. ${error.message}`,
        timestamp: Date.now(),
        isError: true,
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateAvatar = async (messageId, content) => {
    setAvatarLoading((prev) => ({ ...prev, [messageId]: true }));

    try {
      const response = await fetch(`${API_URL}/api/avatar`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text: content }),
      });

      if (!response.ok) {
        throw new Error(`Avatar API error: ${response.status}`);
      }

      const data = await response.json();

      setAvatarVideos((prev) => ({
        ...prev,
        [messageId]: data.videoUrl,
      }));
    } catch (error) {
      console.error('Error generating avatar:', error);
      alert(`Failed to generate avatar: ${error.message}`);
    } finally {
      setAvatarLoading((prev) => ({ ...prev, [messageId]: false }));
    }
  };

  return (
    <div className="chat-container">
      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <p>Start a conversation with your AI life coach</p>
          </div>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={`message ${message.role}`}>
              <div className="message-content">
                <div className={`message-text ${message.isError ? 'error' : ''}`}>
                  {message.content}
                </div>

                {/* Avatar video section for AI messages */}
                {message.role === 'assistant' && (
                  <div className="message-actions">
                    <button
                      className="avatar-button"
                      onClick={() => handleGenerateAvatar(message.id, message.content)}
                      disabled={avatarLoading[message.id]}
                    >
                      {avatarLoading[message.id] ? (
                        <>
                          <span className="spinner"></span>
                          Generating...
                        </>
                      ) : (
                        'Generate Avatar'
                      )}
                    </button>
                  </div>
                )}

                {/* Avatar video display */}
                {avatarVideos[message.id] && (
                  <div className="avatar-video">
                    <video
                      src={avatarVideos[message.id]}
                      controls
                      width="100%"
                      style={{ maxWidth: '400px', borderRadius: '4px' }}
                    />
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {/* Loading spinner while waiting for response */}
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

      {/* Input area */}
      <form className="chat-input-form" onSubmit={handleSendMessage}>
        <input
          type="text"
          className="chat-input"
          placeholder="Type your message..."
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          disabled={isLoading}
          autoFocus
        />
        <button
          type="submit"
          className="chat-send-button"
          disabled={isLoading || !inputValue.trim()}
        >
          Send
        </button>
      </form>
    </div>
  );
}

export default Chat;
