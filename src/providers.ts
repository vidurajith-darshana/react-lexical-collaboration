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
  
  // @ts-expect-error TODO: FIXME
  const provider = new WebsocketProvider('ws://localhost:1000', id, doc, {
    connect: false,
    // Faster sync for better responsiveness
    resyncInterval: 2000,
    maxBackoffTime: 2000,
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
