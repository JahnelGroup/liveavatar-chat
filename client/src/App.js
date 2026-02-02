import React from 'react';
import Chat from './Chat';
import './App.css';

function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>LiveAvatar Chat</h1>
        <p>Chat with your AI life coach</p>
      </header>
      <main className="app-main">
        <Chat />
      </main>
    </div>
  );
}

export default App;
