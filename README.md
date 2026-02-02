# LiveAvatar Chat Application

A chat interface powered by Claude AI with on-demand LiveAvatar video generation.

## Features

- **Chat with Claude** — Real-time conversation with a configurable AI assistant
- **On-Demand Avatar Generation** — Click a button to generate a LiveAvatar video response
- **Session-Based Memory** — Chat history persists during the session, resets on page reload
- **Minimal UI** — Clean, functional interface focused on the conversation
- **Docker Ready** — Fully containerized for easy deployment

## Architecture

- **Frontend:** React (port 3000)
- **Backend:** Node.js + Express (port 5000)
- **AI:** Claude API (Anthropic)
- **Avatar:** LiveAvatar API

## Quick Start

### Local Development

1. **Clone and setup:**
   ```bash
   cd liveavatar-chat
   cp .env.example .env
   npm run install-all
   ```

2. **Add your API keys to `.env`:**
   ```
   CLAUDE_API_KEY=sk-ant-...
   LIVEAVATAR_API_KEY=your-api-key
   LIVEAVATAR_AVATAR_ID=your-avatar-id
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```

4. **Open in browser:**
   ```
   http://localhost:3000
   ```

### Docker

1. **Build and run:**
   ```bash
   docker-compose up --build
   ```

2. **Open in browser:**
   ```
   http://localhost:3000
   ```

## Configuration

### System Prompt

Edit `prompt.md` to customize the AI assistant's behavior. The app reads this file on startup.

Default prompt is a general life coach assistant. You can change it to anything you want.

### Environment Variables

- `CLAUDE_API_KEY` — Your Anthropic API key
- `LIVEAVATAR_API_KEY` — Your LiveAvatar API key
- `LIVEAVATAR_AVATAR_ID` — Avatar ID to use (default: "default-avatar")
- `PORT` — Backend server port (default: 5000)
- `REACT_APP_API_URL` — Frontend API URL (default: http://localhost:5000)

## API Endpoints

### `POST /api/chat`

Send a message and get a response from Claude.

**Request:**
```json
{
  "message": "Hello, how are you?"
}
```

**Response:**
```json
{
  "id": "msg-123",
  "content": "I'm doing well, thanks for asking! How can I help you today?",
  "timestamp": 1704067200000
}
```

### `POST /api/avatar`

Generate a LiveAvatar video for a given text response.

**Request:**
```json
{
  "text": "I'm doing well, thanks for asking! How can I help you today?"
}
```

**Response:**
```json
{
  "videoUrl": "https://liveavatar.example.com/video-123.mp4",
  "duration": 5.2
}
```

(Currently mocked — will return a placeholder until real LiveAvatar API key is configured)

## Project Structure

```
liveavatar-chat/
├── server/                  # Node.js/Express backend
│   ├── index.js            # Main server file
│   └── package.json
├── client/                  # React frontend
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── App.js          # Main app component
│   │   ├── Chat.js         # Chat UI component
│   │   └── index.js        # React entry point
│   └── package.json
├── prompt.md               # System prompt for Claude
├── .env.example            # Environment variables template
├── docker-compose.yml      # Docker compose setup
├── Dockerfile              # Docker image definition
├── package.json            # Root package.json (for scripts)
└── README.md               # This file
```

## Development Notes

- Chat history is stored in React state (session-only)
- Avatar generation is on-demand via button click
- Spinner shows while waiting for Claude response
- Page refresh clears chat history
- No database or persistent storage currently

## Next Steps for Polish

- Add error handling UI for API failures
- Add loading states for avatar generation
- Persist conversation to localStorage (optional)
- Add message edit/delete (optional)
- Add copy-to-clipboard for responses
- UI refinements (better styling, animations)
- Avatar preview/selection UI

## Notes for Next Developer

The foundation is solid. Here's what you'll need to do to complete this:

1. **Get real API keys** from Claude and LiveAvatar
2. **Test the avatar generation flow** with actual LiveAvatar API
3. **Add error handling** for API failures
4. **Polish the UI** if needed (currently minimal/functional)
5. **Test edge cases** — long messages, network failures, etc.
6. **Consider persistence** — localStorage or database for chat history (currently session-only)

Everything else is ready to go.
