import Fastify from 'fastify';
import jwt from 'jsonwebtoken';
import 'dotenv/config'

const PROXY_PORT = process.env.PROXY_PORT;
const Y_WEBSOCKET_PORT = process.env.Y_WEBSOCKET_PORT;
const Y_WEBSOCKET_URL = `ws://localhost:${Y_WEBSOCKET_PORT}`;
const JWT_SECRET = process.env.JWT_SECRET;

// Create Fastify instance
const fastify = Fastify({
  logger: true
});

// Register WebSocket plugin
await fastify.register(import('@fastify/websocket'));

console.log(`WebSocket Proxy Server starting on port ${PROXY_PORT}`);
console.log(`Proxying to y-websocket at ${Y_WEBSOCKET_URL}`);

// Store active connections
const connections = new Map();

// Health check endpoint
fastify.get('/', async (request, reply) => {
  reply.header('Content-Type', 'text/plain');
  return 'WebSocket Proxy Server Running';
});

// WebSocket endpoint - keeping ALL the same logic
fastify.register(async function (fastify) {
  fastify.get('/*', { websocket: true }, (connection, req) => {
    const connectionId = Date.now() + Math.random();
    const userAgent = req.headers['user-agent'] || 'Unknown';
    console.log(`New client connected: ${connectionId}`);
    console.log(`User-Agent: ${userAgent}`);
    console.log(`Request URL: ${req.url}`);
    
    // Extract token from query parameters - KEEPING EXACT SAME LOGIC
    const url = new URL(req.url, `http://${req.headers.host}`);
    const tokenParam = url.searchParams.get('token')
    
    // Validate token - KEEPING EXACT SAME LOGIC
    if (!tokenParam) {
      connection.socket.send(JSON.stringify({ type: 'error', code: 'TOKEN_MISSING' }));
      connection.socket.close(1008, 'No token');
      return;
    }

    const token = tokenParam.split("/")[0];
    
    try {
      console.log(token)
      jwt.verify(token, JWT_SECRET);
      console.log(`[${connectionId}] Token validated`);
    } catch (error) {
      const code = error.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID';
      connection.socket.send(JSON.stringify({ type: 'error', code }));
      connection.socket.close(1008, 'Invalid token');
      return;
    }
    
    // Try to extract document ID from the URL - KEEPING EXACT SAME LOGIC
    let documentId = null;
    if (req.url) {
      const urlParts = req.url.split('/');
      if (urlParts.length > 1) {
        documentId = urlParts[urlParts.length - 1];
        console.log(`[${connectionId}] Extracted document ID from URL: ${documentId}`);
      }
    }
    
    // Store the connection pair - KEEPING EXACT SAME LOGIC
    connections.set(connectionId, {
      client: connection.socket,
      yWebsocket: null, // Will be created when we know the document ID
      userAgent: userAgent,
      documentId: documentId
    });

    // Handle messages from client to y-websocket - KEEPING EXACT SAME LOGIC
    connection.socket.on('message', (data) => {
      try {
        const connectionInfo = connections.get(connectionId);
        const documentId = connectionInfo.documentId;
        
        if (documentId) {
          // Check if we need to create a new y-websocket connection for this document
          if (!connectionInfo.yWebsocket) {
            console.log(`[${connectionId}] Creating new y-websocket connection for document: ${documentId}`);
            
            // Create new connection to y-websocket with document ID in the URL
            const yWebsocketUrl = `${Y_WEBSOCKET_URL}/${documentId}`;
            console.log(`[${connectionId}] Connecting to y-websocket at: ${yWebsocketUrl}`);
            
            // Import WebSocket dynamically for Node.js compatibility
            import('ws').then(({ WebSocket }) => {
              const yWebsocketConnection = new WebSocket(yWebsocketUrl);
              
              // Update connection info
              connectionInfo.yWebsocket = yWebsocketConnection;
              
              // Set up message forwarding for this specific connection
              yWebsocketConnection.on('message', (yData) => {
                try {
                  const yMessageStr = yData.toString();
                  console.log(`[${connectionId}] Y-WebSocket -> Client (${userAgent}) [${documentId}]:`, yMessageStr.substring(0, 100) + '...');
                  connection.socket.send(yData);
                } catch (error) {
                  console.error(`[${connectionId}] Error forwarding y-websocket message:`, error);
                }
              });
              
              yWebsocketConnection.on('close', () => {
                console.log(`[${connectionId}] Y-WebSocket disconnected for document: ${documentId}`);
              });
              
              yWebsocketConnection.on('error', (error) => {
                console.error(`[${connectionId}] Y-WebSocket error for document ${documentId}:`, error);
                connection.socket.send(JSON.stringify({ type: 'error', code: 'CONNECTION_FAILED' }));
              });
              
              yWebsocketConnection.on('open', () => {
                console.log(`[${connectionId}] Connected to y-websocket for document: ${documentId}`);
              });
            });
          }
          
          // Forward the message
          console.log(`[${connectionId}] Client -> Y-WebSocket (${userAgent}) [${documentId}]:`, data.length, 'bytes');
          
          // Check if the y-websocket connection is ready
          if (connectionInfo.yWebsocket.readyState === 1) { // WebSocket.OPEN
            connectionInfo.yWebsocket.send(data);
          } else {
            console.log(`[${connectionId}] Y-WebSocket not ready, state: ${connectionInfo.yWebsocket.readyState}`);
            // Queue the message or wait for connection
            connectionInfo.yWebsocket.once('open', () => {
              console.log(`[${connectionId}] Y-WebSocket now open, sending queued message`);
              connectionInfo.yWebsocket.send(data);
            });
          }
        } else {
          console.log(`[${connectionId}] No document ID available for message`);
        }
      } catch (error) {
        console.error(`[${connectionId}] Error forwarding client message:`, error);
      }
    });

    // Handle client disconnection - KEEPING EXACT SAME LOGIC
    connection.socket.on('close', () => {
      console.log(`Client disconnected: ${connectionId} (${userAgent})`);
      const connectionInfo = connections.get(connectionId);
      if (connectionInfo) {
        if (connectionInfo.yWebsocket) {
          connectionInfo.yWebsocket.close();
        }
        connections.delete(connectionId);
      }
    });

    // Handle errors - KEEPING EXACT SAME LOGIC
    connection.socket.on('error', (error) => {
      console.error(`[${connectionId}] Client WebSocket error (${userAgent}):`, error);
    });
  });
});

// Start the server
try {
  await fastify.listen({ port: PROXY_PORT, host: '0.0.0.0' });
  console.log(`WebSocket Proxy Server is running on port ${PROXY_PORT}`);
  console.log(`Make sure y-websocket is running on port ${Y_WEBSOCKET_PORT}`);
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nShutting down proxy server...');
  await fastify.close();
  console.log('Proxy server stopped');
  process.exit(0);
}); 