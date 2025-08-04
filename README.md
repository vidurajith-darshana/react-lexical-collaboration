# React.js Collaborative Lexical Example

A simplified collaborative text editor using Lexical and WebSocket (Y-WebSocket) for real-time collaboration.

## Features

- Real-time collaborative text editing
- User presence with colored cursors
- WebSocket-based synchronization
- Simple, clean interface without iframes

## Setup

1. Install dependencies:
   ```bash
   npm install
   cd server && npm install
   ```

2. Start the y-websocket server (in one terminal):
   ```bash
   npm run server:ws
   ```

3. Start the WebSocket proxy server (in another terminal):
   ```bash
   npm run server:proxy
   ```

4. Start the development server (in a third terminal):
   ```bash
   npm run dev
   ```

5. Open your browser to `http://localhost:5173`

## Usage

- The editor will connect to the WebSocket proxy server running on `localhost:1000`
- The proxy server forwards messages to y-websocket on `localhost:1234`
- Multiple browser tabs/windows can collaborate in real-time
- Each user gets a unique color and name
- Use the Connect/Disconnect button to control the connection

## Architecture

- **Frontend**: React + Lexical editor (localhost:5173)
- **Proxy Server**: WebSocket middleware (localhost:1000)
- **Backend**: Y-WebSocket server for real-time synchronization (localhost:1234)
- **Protocol**: WebSocket (WSS) only - no WebRTC dependencies
