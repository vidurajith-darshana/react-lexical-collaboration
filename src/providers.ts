/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */

import {Provider} from '@lexical/yjs';
import {WebsocketProvider} from 'y-websocket';
import * as Y from 'yjs';

export function createWebsocketProvider(
  id: string,
  yjsDocMap: Map<string, Y.Doc>,
): Provider {
  const doc = getDocFromMap(id, yjsDocMap);

  console.log('Creating WebsocketProvider for document:', id);
  
  // Get token from localStorage
  const token = localStorage.getItem('authToken');
  const wsUrl = `ws://localhost:1000/${id}?token=${token}`;
  
  // @ts-expect-error TODO: FIXME
  const provider = new WebsocketProvider(wsUrl, id, doc, {
    connect: false,
    resyncInterval: 2000,
    maxBackoffTime: 2000,
  });
  
  // Handle authentication errors from server
  provider.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      if (data.type === 'error') {
        // Disconnect provider to prevent reconnection loop
        provider.disconnect();
        
        import('react-hot-toast').then(({ toast }) => {
          switch (data.code) {
            case 'TOKEN_MISSING':
              toast.error('Authentication token is missing. Please log in again.');
              break;
            case 'TOKEN_INVALID':
              toast.error('Authentication token is invalid. Please log in again.');
              break;
            case 'TOKEN_EXPIRED':
              toast.error('Authentication token has expired. Please log in again.');
              break;
            case 'CONNECTION_FAILED':
              toast.error('Failed to connect to collaboration server.');
              break;
            default:
              toast.error('Authentication error occurred.');
          }
        });
      }
    } catch (e) {
      // Not a JSON error message, ignore
    }
  });
  
  // Handle connection status changes
  provider.on('status', (event) => {
    console.log('Provider status:', event.status);
    
    if (event.status === 'disconnected') {
      // Disconnect to prevent reconnection attempts
      provider.disconnect();
      
      import('react-hot-toast').then(({ toast }) => {
        toast.error('Connection failed. Please check your authentication and try again.');
      });
    }
  });
  
  console.log('WebsocketProvider created for document:', id);
  return provider;
}

function getDocFromMap(id: string, yjsDocMap: Map<string, Y.Doc>): Y.Doc {
  let doc = yjsDocMap.get(id);

  if (doc === undefined) {
    // Create a completely new document for this ID
    doc = new Y.Doc();
    yjsDocMap.set(id, doc);
    console.log('Created new YJS document for ID:', id);
  } else {
    // Load existing document
    doc.load();
    console.log('Loaded existing YJS document for ID:', id);
  }

  // Log the current document map state
  console.log('Current YJS document map keys:', Array.from(yjsDocMap.keys()));
  console.log('Document map size:', yjsDocMap.size);

  return doc;
}
