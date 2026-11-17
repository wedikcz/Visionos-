/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * VisionOS Prime - Live Telemetry & Health View
 * Real-time performance monitors, circuit breaker failover controls,
 * and high-resolution streaming telemetry terminal.
 */

import React from 'react';
import { LiveTelemetryConsole } from '../telemetry/LiveTelemetryConsole';

export const SystemHealthView: React.FC = () => {
  return (
    <div className="h-full w-full flex flex-col overflow-hidden">
      <LiveTelemetryConsole />
    </div>
  );
};
