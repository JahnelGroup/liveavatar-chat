const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Load .env from project root (parent of server directory)
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const Anthropic = require('@anthropic-ai/sdk');
const axios = require('axios');

// Initialize Express and middleware
const app = express();

// CORS configuration - restrict to allowed origins
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://localhost:5000').split(',').map(o => o.trim());
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (same-origin requests, mobile apps, curl, etc.)
    if (!origin) {
      return callback(null, true);
    }
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    // In development, be more permissive
    if (process.env.NODE_ENV !== 'production') {
      return callback(null, true);
    }
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));

app.use(express.json({ limit: '10kb' })); // Limit request body size

// Simple in-memory rate limiting
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 20; // 20 requests per minute

function rateLimit(req, res, next) {
  const ip = req.ip || req.connection.remoteAddress;
  const now = Date.now();
  
  if (!rateLimitMap.has(ip)) {
    rateLimitMap.set(ip, { count: 1, windowStart: now });
    return next();
  }
  
  const record = rateLimitMap.get(ip);
  if (now - record.windowStart > RATE_LIMIT_WINDOW_MS) {
    // Reset window
    record.count = 1;
    record.windowStart = now;
    return next();
  }
  
  record.count++;
  if (record.count > RATE_LIMIT_MAX_REQUESTS) {
    return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  }
  
  next();
}

// Clean up rate limit map periodically
setInterval(() => {
  const now = Date.now();
  for (const [ip, record] of rateLimitMap) {
    if (now - record.windowStart > RATE_LIMIT_WINDOW_MS * 2) {
      rateLimitMap.delete(ip);
    }
  }
}, RATE_LIMIT_WINDOW_MS);

// Load system prompt from prompt.md
function loadSystemPrompt() {
  try {
    // Try to load from parent directory (Docker mounts it there)
    const promptPath = path.join(__dirname, '..', 'prompt.md');
    if (fs.existsSync(promptPath)) {
      return fs.readFileSync(promptPath, 'utf-8');
    }
    // Fallback
    return 'You are a helpful, thoughtful life coach and personal advisor.';
  } catch (err) {
    console.error('Error loading prompt.md:', err);
    return 'You are a helpful, thoughtful life coach and personal advisor.';
  }
}

// Initialize Anthropic client
const anthropic = new Anthropic({
  apiKey: process.env.CLAUDE_API_KEY,
});

const PORT = process.env.PORT || 5000;
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514';
const MAX_MESSAGE_LENGTH = parseInt(process.env.MAX_MESSAGE_LENGTH, 10) || 4000;

// Session-based conversation storage (isolates users)
const sessions = new Map();
const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour

function getOrCreateSession(sessionId) {
  if (!sessionId || !sessions.has(sessionId)) {
    const newSessionId = sessionId || crypto.randomUUID();
    sessions.set(newSessionId, {
      history: [],
      createdAt: Date.now(),
      lastActivity: Date.now(),
    });
    return { sessionId: newSessionId, session: sessions.get(newSessionId) };
  }
  const session = sessions.get(sessionId);
  session.lastActivity = Date.now();
  return { sessionId, session };
}

// Clean up expired sessions periodically
const sessionCleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (now - session.lastActivity > SESSION_TTL_MS) {
      sessions.delete(id);
    }
  }
}, SESSION_TTL_MS / 2);

let systemPrompt = loadSystemPrompt();

// Reload system prompt periodically (allows for live editing)
const promptReloadInterval = setInterval(() => {
  systemPrompt = loadSystemPrompt();
}, 5000);

/**
 * POST /api/chat
 * Send a user message and get an AI response
 */
app.post('/api/chat', rateLimit, async (req, res) => {
  try {
    const { message, sessionId: clientSessionId } = req.body;

    if (!message || typeof message !== 'string' || message.trim() === '') {
      return res.status(400).json({ error: 'Message cannot be empty' });
    }

    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ 
        error: `Message too long. Maximum ${MAX_MESSAGE_LENGTH} characters allowed.` 
      });
    }

    if (!process.env.CLAUDE_API_KEY) {
      return res.status(500).json({ error: 'AI service not configured' });
    }

    // Get or create session for this user
    const { sessionId, session } = getOrCreateSession(clientSessionId);

    // Add user message to session history
    session.history.push({
      role: 'user',
      content: message.trim(),
    });

    // Call Claude API with timeout
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000); // 30 second timeout

    try {
      const response = await anthropic.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: 1024,
        system: systemPrompt,
        messages: session.history,
      });

      clearTimeout(timeout);

      // Safely extract the response text
      const assistantMessage = response.content?.[0]?.text 
        ?? (response.content?.length > 0 ? JSON.stringify(response.content[0]) : 'No response generated');

      // Add assistant response to session history
      session.history.push({
        role: 'assistant',
        content: assistantMessage,
      });

      // Return response with session ID for client to track
      res.json({
        id: `msg-${Date.now()}`,
        content: assistantMessage,
        timestamp: Date.now(),
        sessionId,
      });
    } catch (apiError) {
      clearTimeout(timeout);
      // Remove the user message we added since we failed
      session.history.pop();
      throw apiError;
    }
  } catch (error) {
    console.error('Error calling Claude API:', error.name, error.message);
    
    if (error.name === 'AbortError') {
      return res.status(504).json({ error: 'Request timed out. Please try again.' });
    }
    
    // Don't leak internal error details in production
    const errorMessage = process.env.NODE_ENV === 'production' 
      ? 'Failed to get response from AI' 
      : `Failed to get response: ${error.message}`;
    
    res.status(500).json({ error: errorMessage });
  }
});

/**
 * POST /api/liveavatar/session
 * Get a LiveAvatar session token for real-time streaming
 * Uses CUSTOM mode so we can use Claude for AI responses
 */
app.post('/api/liveavatar/session', rateLimit, async (req, res) => {
  try {
    if (!process.env.LIVEAVATAR_API_KEY) {
      return res.status(500).json({ 
        error: 'LiveAvatar API key not configured. Set LIVEAVATAR_API_KEY in .env' 
      });
    }

    const avatarId = process.env.LIVEAVATAR_AVATAR_ID;
    if (!avatarId) {
      return res.status(500).json({ 
        error: 'LiveAvatar avatar ID not configured. Set LIVEAVATAR_AVATAR_ID in .env' 
      });
    }

    const apiUrl = process.env.LIVEAVATAR_API_URL || 'https://api.liveavatar.com';
    const isSandbox = process.env.LIVEAVATAR_SANDBOX === 'true';

    // Request session token from LiveAvatar API
    const response = await axios.post(
      `${apiUrl}/v1/sessions/token`,
      {
        mode: 'CUSTOM', // CUSTOM mode allows us to use Claude for AI
        avatar_id: avatarId,
        is_sandbox: isSandbox,
      },
      {
        headers: {
          'X-API-KEY': process.env.LIVEAVATAR_API_KEY,
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      }
    );

    const { session_token, session_id } = response.data.data || response.data;

    if (!session_token) {
      throw new Error('No session token received from LiveAvatar API');
    }

    res.json({
      session_token,
      session_id,
      api_url: apiUrl,
    });
  } catch (error) {
    console.error('Error getting LiveAvatar session:', error.message);
    console.error('Full error response:', JSON.stringify(error.response?.data, null, 2));
    
    // Extract error message from response if available
    let errorMessage = 'Failed to start avatar session';
    if (error.response?.data) {
      const data = error.response.data;
      console.error('LiveAvatar API response:', data);
      errorMessage = data.message || data.error || data.data?.[0]?.message || JSON.stringify(data);
    } else if (error.message) {
      errorMessage = `${errorMessage}: ${error.message}`;
    }

    const statusCode = error.response?.status || 500;
    res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
      error: errorMessage,
    });
  }
});

/**
 * POST /api/liveavatar/keep-alive
 * Keep the LiveAvatar session alive
 */
app.post('/api/liveavatar/keep-alive', rateLimit, async (req, res) => {
  // This is handled client-side by the SDK, but we provide an endpoint
  // in case the client needs server-side keep-alive
  res.json({ status: 'ok' });
});

/**
 * POST /api/tts
 * Convert text to speech using ElevenLabs API
 * Returns base64 PCM audio at 24kHz for LiveAvatar's repeatAudio()
 */
app.post('/api/tts', rateLimit, async (req, res) => {
  try {
    const { text } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'text is required' });
    }

    if (!process.env.ELEVENLABS_API_KEY) {
      return res.status(500).json({ 
        error: 'ElevenLabs API key not configured. Set ELEVENLABS_API_KEY in .env' 
      });
    }

    // Use configured voice ID or default to "Rachel"
    const voiceId = process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';

    console.log(`TTS request: ${text.length} characters`);

    // Call ElevenLabs API with PCM 24kHz output format
    const response = await axios.post(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps?output_format=pcm_24000`,
      { text },
      {
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': process.env.ELEVENLABS_API_KEY,
        },
        timeout: 30000,
      }
    );

    const audio = response.data.audio_base64;

    if (!audio) {
      throw new Error('No audio received from ElevenLabs');
    }

    console.log('TTS successful, audio generated');
    res.json({ audio });
  } catch (error) {
    console.error('TTS error:', error.message);
    
    let errorMessage = 'Failed to generate speech';
    if (error.response?.data) {
      console.error('ElevenLabs API response:', error.response.data);
      errorMessage = error.response.data.detail?.message || error.response.data.error || errorMessage;
    }

    const statusCode = error.response?.status || 500;
    res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
      error: errorMessage,
    });
  }
});

/**
 * GET /api/health
 * Health check endpoint
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    hasClaudeKey: !!process.env.CLAUDE_API_KEY,
    hasAvatarKey: !!process.env.LIVEAVATAR_API_KEY,
    activeSessions: sessions.size,
    model: CLAUDE_MODEL,
  });
});

/**
 * POST /api/reset
 * Reset conversation history for a session
 */
app.post('/api/reset', (req, res) => {
  const { sessionId } = req.body;
  
  if (sessionId && sessions.has(sessionId)) {
    sessions.delete(sessionId);
  }
  
  systemPrompt = loadSystemPrompt();
  res.json({ message: 'Conversation reset' });
});

// Serve static files from React build (works in both dev and production if build exists)
const clientBuildPath = path.join(__dirname, '..', 'client', 'build');
if (fs.existsSync(clientBuildPath) && fs.existsSync(path.join(clientBuildPath, 'index.html'))) {
  app.use(express.static(clientBuildPath));
  app.get('*', (req, res) => {
    // Don't serve index.html for API routes
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found' });
    }
    res.sendFile(path.join(clientBuildPath, 'index.html'));
  });
  console.log('Serving static files from:', clientBuildPath);
}

// Start server
const server = app.listen(PORT, () => {
  console.log(`LiveAvatar Chat Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`Model: ${CLAUDE_MODEL}`);
  console.log(`Claude API configured: ${!!process.env.CLAUDE_API_KEY}`);
  console.log(`LiveAvatar API configured: ${!!process.env.LIVEAVATAR_API_KEY}`);
});

// Handle graceful shutdown
function gracefulShutdown(signal) {
  console.log(`\n${signal} received. Shutting down gracefully...`);
  
  // Clear all intervals
  clearInterval(promptReloadInterval);
  clearInterval(sessionCleanupInterval);
  
  // Close server
  server.close(() => {
    console.log('HTTP server closed.');
    process.exit(0);
  });
  
  // Force exit after 10 seconds
  setTimeout(() => {
    console.error('Forced shutdown after timeout.');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
