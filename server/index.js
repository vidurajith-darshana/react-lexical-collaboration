import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import { WebSocket } from 'ws';
import jwt from 'jsonwebtoken';
import 'dotenv/config'

const PROXY_PORT = process.env.PROXY_PORT;
const Y_WEBSOCKET_PORT = process.env.Y_WEBSOCKET_PORT;
const Y_WEBSOCKET_URL = `ws://localhost:${Y_WEBSOCKET_PORT}`;
const JWT_SECRET = process.env.JWT_SECRET;

// Create HTTP server
const server = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('WebSocket Proxy Server Running');
});

// Create WebSocket server
const wss = new WebSocketServer({ server });

console.log(`WebSocket Proxy Server starting on port ${PROXY_PORT}`);
console.log(`Proxying to y-websocket at ${Y_WEBSOCKET_URL}`);

// Store active connections
const connections = new Map();

wss.on('connection', (ws, req) => {
  const connectionId = Date.now() + Math.random();
  const userAgent = req.headers['user-agent'] || 'Unknown';
  console.log(`New client connected: ${connectionId}`);
  console.log(`User-Agent: ${userAgent}`);
  console.log(`Request URL: ${req.url}`);
  
  // Extract token from query parameters
  const url = new URL(req.url, `http://${req.headers.host}`);
  const tokenParam = url.searchParams.get('token')
  
  // Validate token
  if (!tokenParam) {
    ws.send(JSON.stringify({ type: 'error', code: 'TOKEN_MISSING' }));
    ws.close(1008, 'No token');
    return;
  }

  const token = tokenParam.split("/")[0];
  
  try {
    console.log(token)
    jwt.verify(token, JWT_SECRET);
    console.log(`[${connectionId}] Token validated`);
  } catch (error) {
    const code = error.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID';
    ws.send(JSON.stringify({ type: 'error', code }));
    ws.close(1008, 'Invalid token');
    return;
  }
  
  // Try to extract document ID from the URL
  let documentId = null;
  if (req.url) {
    const urlParts = req.url.split('/');
    if (urlParts.length > 1) {
      documentId = urlParts[urlParts.length - 1];
      console.log(`[${connectionId}] Extracted document ID from URL: ${documentId}`);
    }
  }
  
  // Store the connection pair
  connections.set(connectionId, {
    client: ws,
    yWebsocket: null, // Will be created when we know the document ID
    userAgent: userAgent,
    documentId: documentId
  });

    // Handle messages from client to y-websocket
  ws.on('message', (data) => {
    try {
      const connection = connections.get(connectionId);
      const documentId = connection.documentId;
      
      if (documentId) {
        // Check if we need to create a new y-websocket connection for this document
        if (!connection.yWebsocket) {
          console.log(`[${connectionId}] Creating new y-websocket connection for document: ${documentId}`);
          
          // Create new connection to y-websocket with document ID in the URL
          const yWebsocketUrl = `${Y_WEBSOCKET_URL}/${documentId}`;
          console.log(`[${connectionId}] Connecting to y-websocket at: ${yWebsocketUrl}`);
          const yWebsocketConnection = new WebSocket(yWebsocketUrl);
          
          // Update connection info
          connection.yWebsocket = yWebsocketConnection;
          
          // Set up message forwarding for this specific connection
          yWebsocketConnection.on('message', (yData) => {
            try {
              const yMessageStr = yData.toString();
              console.log(`[${connectionId}] Y-WebSocket -> Client (${userAgent}) [${documentId}]:`, yMessageStr.substring(0, 100) + '...');
              ws.send(yData);
            } catch (error) {
              console.error(`[${connectionId}] Error forwarding y-websocket message:`, error);
            }
          });
          
          yWebsocketConnection.on('close', () => {
            console.log(`[${connectionId}] Y-WebSocket disconnected for document: ${documentId}`);
          });
          
          yWebsocketConnection.on('error', (error) => {
            console.error(`[${connectionId}] Y-WebSocket error for document ${documentId}:`, error);
            ws.send(JSON.stringify({ type: 'error', code: 'CONNECTION_FAILED' }));
          });
          
          yWebsocketConnection.on('open', () => {
            console.log(`[${connectionId}] Connected to y-websocket for document: ${documentId}`);
          });
        }
        
        // Forward the message
        console.log(`[${connectionId}] Client -> Y-WebSocket (${userAgent}) [${documentId}]:`, data.length, 'bytes');
        
        // Check if the y-websocket connection is ready
        if (connection.yWebsocket.readyState === WebSocket.OPEN) {
          connection.yWebsocket.send(data);
        } else {
          console.log(`[${connectionId}] Y-WebSocket not ready, state: ${connection.yWebsocket.readyState}`);
          // Queue the message or wait for connection
          connection.yWebsocket.once('open', () => {
            console.log(`[${connectionId}] Y-WebSocket now open, sending queued message`);
            connection.yWebsocket.send(data);
          });
        }
      } else {
        console.log(`[${connectionId}] No document ID available for message`);
      }
    } catch (error) {
      console.error(`[${connectionId}] Error forwarding client message:`, error);
    }
  });

  // Handle client disconnection
  ws.on('close', () => {
    console.log(`Client disconnected: ${connectionId} (${userAgent})`);
    const connection = connections.get(connectionId);
    if (connection) {
      if (connection.yWebsocket) {
        connection.yWebsocket.close();
      }
      connections.delete(connectionId);
    }
  });

  // Handle errors
  ws.on('error', (error) => {
    console.error(`[${connectionId}] Client WebSocket error (${userAgent}):`, error);
  });
});

// Handle server errors
server.on('error', (error) => {
  console.error('Server error:', error);
});

// Start the server
server.listen(PROXY_PORT, () => {
  console.log(`WebSocket Proxy Server is running on port ${PROXY_PORT}`);
  console.log(`Make sure y-websocket is running on port ${Y_WEBSOCKET_PORT}`);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\nShutting down proxy server...');
  wss.close(() => {
    server.close(() => {
      console.log('Proxy server stopped');
      process.exit(0);
    });
  });
}); 