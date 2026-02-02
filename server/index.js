const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const Anthropic = require('@anthropic-ai/sdk');
const axios = require('axios');

// Initialize Express and middleware
const app = express();
app.use(cors());
app.use(express.json());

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

// Store conversation history in memory (session-based)
let conversationHistory = [];
let systemPrompt = loadSystemPrompt();

// Reload system prompt periodically (allows for live editing)
setInterval(() => {
  systemPrompt = loadSystemPrompt();
}, 5000);

/**
 * POST /api/chat
 * Send a user message and get an AI response
 */
app.post('/api/chat', async (req, res) => {
  try {
    const { message } = req.body;

    if (!message || message.trim() === '') {
      return res.status(400).json({ error: 'Message cannot be empty' });
    }

    if (!process.env.CLAUDE_API_KEY) {
      return res.status(500).json({ error: 'CLAUDE_API_KEY not configured' });
    }

    // Add user message to history
    conversationHistory.push({
      role: 'user',
      content: message,
    });

    // Call Claude API
    const response = await anthropic.messages.create({
      model: 'claude-3-5-sonnet-20241022',
      max_tokens: 1024,
      system: systemPrompt,
      messages: conversationHistory,
    });

    const assistantMessage = response.content[0].text;

    // Add assistant response to history
    conversationHistory.push({
      role: 'assistant',
      content: assistantMessage,
    });

    // Return response
    res.json({
      id: `msg-${Date.now()}`,
      content: assistantMessage,
      timestamp: Date.now(),
    });
  } catch (error) {
    console.error('Error calling Claude API:', error);
    res.status(500).json({
      error: 'Failed to get response from AI',
      details: error.message,
    });
  }
});

/**
 * POST /api/avatar
 * Generate a LiveAvatar video for the given text
 */
app.post('/api/avatar', async (req, res) => {
  try {
    const { text } = req.body;

    if (!text || text.trim() === '') {
      return res.status(400).json({ error: 'Text cannot be empty' });
    }

    if (!process.env.LIVEAVATAR_API_KEY) {
      // Return mock response for testing
      console.log('LIVEAVATAR_API_KEY not configured, returning mock response');
      return res.json({
        videoUrl: 'https://example.com/mock-avatar-video.mp4',
        duration: 5.2,
        isMock: true,
        message: 'This is a mock response. Configure LIVEAVATAR_API_KEY to use real API.',
      });
    }

    const avatarId = process.env.LIVEAVATAR_AVATAR_ID || 'default-avatar';

    // Call LiveAvatar API (adjust endpoint based on actual API)
    const response = await axios.post(
      'https://api.liveavatar.com/v1/generate',
      {
        avatar_id: avatarId,
        text: text,
        voice: 'default',
      },
      {
        headers: {
          'Authorization': `Bearer ${process.env.LIVEAVATAR_API_KEY}`,
          'Content-Type': 'application/json',
        },
      }
    );

    res.json({
      videoUrl: response.data.video_url,
      duration: response.data.duration,
      isMock: false,
    });
  } catch (error) {
    console.error('Error calling LiveAvatar API:', error);

    // Return graceful mock response on error
    res.json({
      videoUrl: 'https://example.com/mock-avatar-video.mp4',
      duration: 5.2,
      isMock: true,
      message: 'Avatar generation unavailable, showing mock response.',
      error: error.message,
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
    conversationLength: conversationHistory.length,
  });
});

/**
 * POST /api/reset
 * Reset conversation history
 */
app.post('/api/reset', (req, res) => {
  conversationHistory = [];
  systemPrompt = loadSystemPrompt();
  res.json({ message: 'Conversation reset' });
});

// Start server
app.listen(PORT, () => {
  console.log(`LiveAvatar Chat Server running on port ${PORT}`);
  console.log(`System prompt loaded from prompt.md`);
  console.log(`Claude API configured: ${!!process.env.CLAUDE_API_KEY}`);
  console.log(`LiveAvatar API configured: ${!!process.env.LIVEAVATAR_API_KEY}`);
});

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('Server shutting down...');
  process.exit(0);
});
