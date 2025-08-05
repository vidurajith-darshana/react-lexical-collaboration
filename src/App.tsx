/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 *
 */
import type {Provider} from '@lexical/yjs';

import {CollaborationPlugin} from '@lexical/react/LexicalCollaborationPlugin';
import {LexicalComposer} from '@lexical/react/LexicalComposer';
import {Fragment, useCallback, useEffect, useRef, useState} from 'react';
import * as Y from 'yjs';
import { Toaster } from 'react-hot-toast';

import Editor from './Editor';
import ExampleTheme from './ExampleTheme';
import {getRandomUserProfile, UserProfile} from './getRandomUserProfile';
import {createWebsocketProvider} from './providers';
import { ImageNode } from './nodes/ImageNode';
import { VideoNode } from './nodes/VideoNode';

interface ActiveUserProfile extends UserProfile {
  userId: number;
}

const createEditorConfig = (documentId: string) => ({
  // NOTE: This is critical for collaboration plugin to set editor state to null. It
  // would indicate that the editor should not try to set any default state
  // (not even empty one), and let collaboration plugin do it instead
  editorState: null,
  namespace: `React.js Collab Demo - ${documentId}`,
  nodes: [ImageNode, VideoNode],
  // Handling of errors during update
  onError(error: Error) {
    throw error;
  },
  // The editor theme
  theme: ExampleTheme,
});

export default function App() {
  const [userProfile, setUserProfile] = useState(() => getRandomUserProfile());
  const [documentId, setDocumentId] = useState('');
  const [currentDocumentId, setCurrentDocumentId] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [yjsProvider, setYjsProvider] = useState<null | Provider>(null);
  const [connected, setConnected] = useState(false);
  const [activeUsers, setActiveUsers] = useState<ActiveUserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Fallback timeout to hide loader if sync takes too long
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (isLoading) {
        console.log('Fallback: Hiding loader after timeout');
        setIsLoading(false);
      }
    }, 5000); // 5 second timeout

    return () => clearTimeout(timeout);
  }, [isLoading]);

  const handleAwarenessUpdate = useCallback(() => {
    const awareness = yjsProvider!.awareness!;
    setActiveUsers(
      Array.from(awareness.getStates().entries()).map(
        ([userId, {color, name}]) => ({
          color,
          name,
          userId,
        }),
      ),
    );
  }, [yjsProvider]);

  const handleConnectionToggle = () => {
    if (yjsProvider == null) {
      return;
    }
    if (connected) {
      yjsProvider.disconnect();
    } else {
      yjsProvider.connect();
    }
  };

  const handleLoadDocument = () => {
    if (!documentId.trim()) {
      alert('Please enter a document ID');
      return;
    }
    
    const newDocId = documentId.trim();
    console.log('Loading document:', newDocId);
    
    // Disconnect current provider if exists
    if (yjsProvider) {
      console.log('Disconnecting current provider');
      yjsProvider.disconnect();
      setYjsProvider(null);
    }
    
    // Reset all states and force a complete re-render
    setCurrentDocumentId(''); // Clear first to force unmount
    setIsLoading(true);
    setConnected(false);
    setActiveUsers([]);
    
    // Force a longer delay to ensure complete cleanup
    setTimeout(() => {
      console.log('Setting new document ID after cleanup:', newDocId);
      setCurrentDocumentId(newDocId); // Set new ID to force remount
    }, 500);
  };

  const handleCreateNewDocument = () => {
    const newId = 'doc_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    console.log('Creating new document:', newId);
    
    // Disconnect current provider if exists
    if (yjsProvider) {
      console.log('Disconnecting current provider');
      yjsProvider.disconnect();
      setYjsProvider(null);
    }
    
    // Reset all states and force a complete re-render
    setDocumentId(newId);
    setCurrentDocumentId(''); // Clear first to force unmount
    setIsLoading(true);
    setConnected(false);
    setActiveUsers([]);
    
    // Force a longer delay to ensure complete cleanup
    setTimeout(() => {
      console.log('Setting new document ID after cleanup:', newId);
      setCurrentDocumentId(newId); // Set new ID to force remount
    }, 500);
  };

  useEffect(() => {
    if (yjsProvider == null) {
      return;
    }

    yjsProvider.awareness.on('update', handleAwarenessUpdate);

    return () => yjsProvider.awareness.off('update', handleAwarenessUpdate);
  }, [yjsProvider, handleAwarenessUpdate]);

  const providerFactory = useCallback(
    (id: string, yjsDocMap: Map<string, Y.Doc>) => {
      // Always use the current document ID, not the passed id
      const docId = currentDocumentId || id;
      console.log('Creating provider for document ID:', docId);
      
      // Clear ALL existing documents from the map to ensure complete isolation
      console.log('Clearing all documents from YJS map before creating new one');
      yjsDocMap.forEach((doc, key) => {
        console.log('Destroying document:', key);
        doc.destroy();
      });
      yjsDocMap.clear();
      
      const provider = createWebsocketProvider(docId, yjsDocMap);
      
      provider.on('status', (event) => {
        setConnected(event.status === 'connected');
        console.log('Provider status for', docId, ':', event.status);
      });

      // Listen for document sync events
      provider.on('sync', (isSynced: boolean) => {
        console.log('Document sync status for', docId, ':', isSynced);
        if (isSynced) {
          setIsLoading(false);
        }
      });

      // Listen for awareness updates
      provider.awareness.on('update', () => {
        console.log('Awareness update for', docId);
      });

      // Listen for document updates
      provider.on('update', () => {
        console.log('Document update for', docId);
      });

      // This is a hack to get reference to provider with standard CollaborationPlugin.
      // To be fixed in future versions of Lexical.
      setTimeout(() => {
        setYjsProvider(provider);
        // Manually connect the provider after a short delay
        setTimeout(() => {
          console.log('Manually connecting provider for document:', docId);
          provider.connect();
        }, 100);
      }, 0);

      return provider;
    },
    [currentDocumentId],
  );

  return (
    <div ref={containerRef}>
      <Toaster position="top-right" />
      
      {/* Document ID Input Section */}
      <div style={{
        padding: '20px',
        backgroundColor: '#f8f9fa',
        borderBottom: '1px solid #dee2e6',
        marginBottom: '20px'
      }}>
        <h3 style={{ margin: '0 0 15px 0', color: '#495057' }}>Collaborative Document</h3>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: '200px' }}>
            <label style={{ fontSize: '14px', marginBottom: '5px', color: '#495057' }}>
              Document ID:
            </label>
            <input
              type="text"
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
              placeholder="Enter document ID to load or create"
              style={{
                padding: '8px 12px',
                border: '1px solid #ced4da',
                borderRadius: '4px',
                fontSize: '14px'
              }}
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  handleLoadDocument();
                }
              }}
            />
          </div>
          <button
            onClick={handleLoadDocument}
            disabled={!documentId.trim()}
            style={{
              padding: '8px 16px',
              backgroundColor: '#007bff',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: documentId.trim() ? 'pointer' : 'not-allowed',
              opacity: documentId.trim() ? 1 : 0.6
            }}
          >
            Load Document
          </button>
          <button
            onClick={handleCreateNewDocument}
            style={{
              padding: '8px 16px',
              backgroundColor: '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            Create New
          </button>
        </div>
        {currentDocumentId && (
          <div style={{ marginTop: '10px', fontSize: '14px', color: '#6c757d' }}>
            <strong>Current Document:</strong> {currentDocumentId}
          </div>
        )}
      </div>

      {/* Connection Status */}
      <div style={{ padding: '0 20px', marginBottom: '20px' }}>
        <p style={{ margin: '10px 0' }}>
          <b>Provider:</b> WebSocket Proxy (localhost:1000)
          <br />
          <button 
            onClick={handleConnectionToggle}
            disabled={!currentDocumentId}
            style={{
              padding: '6px 12px',
              backgroundColor: connected ? '#dc3545' : '#007bff',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: currentDocumentId ? 'pointer' : 'not-allowed',
              opacity: currentDocumentId ? 1 : 0.6
            }}
          >
            {connected ? 'Disconnect' : 'Connect'}
          </button>
        </p>
        <p>
          <b>My Name:</b>{' '}
          <input
            type="text"
            value={userProfile.name}
            onChange={(e) =>
              setUserProfile((profile) => ({...profile, name: e.target.value}))
            }
          />{' '}
          <input
            type="color"
            value={userProfile.color}
            onChange={(e) =>
              setUserProfile((profile) => ({...profile, color: e.target.value}))
            }
          />
        </p>
        <p>
          <b>Active users:</b>{' '}
          {activeUsers.map(({name, color, userId}, idx) => (
            <Fragment key={userId}>
              <span style={{color}}>{name}</span>
              {idx === activeUsers.length - 1 ? '' : ', '}
            </Fragment>
          ))}
        </p>
      </div>
      
      {isLoading && (
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '20px',
          fontSize: '16px',
          color: '#666'
        }}>
          <div style={{
            display: 'inline-block',
            width: '20px',
            height: '20px',
            border: '3px solid #f3f3f3',
            borderTop: '3px solid #3498db',
            borderRadius: '50%',
            animation: 'spin 1s linear infinite',
            marginRight: '10px'
          }}></div>
          {connected ? 'Loading document content...' : 'Connecting to server...'}
        </div>
      )}
      
      {currentDocumentId ? (
        <LexicalComposer key={currentDocumentId} initialConfig={createEditorConfig(currentDocumentId)}>
          {/* With CollaborationPlugin - we MUST NOT use @lexical/react/LexicalHistoryPlugin */}
          <CollaborationPlugin
            id={currentDocumentId}
            providerFactory={providerFactory}
            // Unless you have a way to avoid race condition between 2+ users trying to do bootstrap simultaneously
            // you should never try to bootstrap on client. It's better to perform bootstrap within Yjs server.
            shouldBootstrap={false}
            username={userProfile.name}
            cursorColor={userProfile.color}
            cursorsContainerRef={containerRef}
          />
          <Editor />
        </LexicalComposer>
      ) : (
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '100px 20px',
          fontSize: '18px',
          color: '#6c757d',
          textAlign: 'center'
        }}>
          <div>
            <h3>Welcome to Collaborative Editor</h3>
            <p>Enter a document ID above to load an existing document or create a new one to start collaborating.</p>
          </div>
        </div>
      )}
    </div>
  );
}
