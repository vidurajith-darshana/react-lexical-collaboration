# WebSocket Proxy Server

A simple WebSocket proxy server that acts as a middleware between the frontend and y-websocket server.

## Purpose

This proxy server forwards WebSocket messages between:
- **Frontend** (React app) → **Proxy Server** (port 1000) → **Y-WebSocket** (port 1234)

## Architecture

```
Frontend (localhost:5173)
    ↓ WebSocket
Proxy Server (localhost:1000)
    ↓ WebSocket
Y-WebSocket Server (localhost:1234)
```

## Usage

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the proxy server:
   ```bash
   npm start
   ```

3. For development with auto-restart:
   ```bash
   npm run dev
   ```

## Configuration

- **Proxy Port**: 1000 (configurable in `index.js`)
- **Y-WebSocket Port**: 1234 (configurable in `index.js`)

## Features

- Bidirectional message forwarding
- Connection management
- Error handling
- Logging for debugging
- Graceful shutdown 