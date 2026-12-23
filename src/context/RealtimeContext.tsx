/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Shared Realtime WebSocket Context
 * Guarantees a single WebSocket connection shared across all executive views and modals.
 */

import React, { createContext, useContext } from 'react';
import { RealtimeHandle, useRealtimeStream } from '../hooks/useRealtimeStream';

const RealtimeContext = createContext<RealtimeHandle | null>(null);

export const RealtimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const handle = useRealtimeStream();
  return <RealtimeContext.Provider value={handle}>{children}</RealtimeContext.Provider>;
};

export function useRealtime(): RealtimeHandle {
  const ctx = useContext(RealtimeContext);
  if (!ctx) {
    throw new Error('useRealtime must be used inside a RealtimeProvider');
  }
  return ctx;
}
