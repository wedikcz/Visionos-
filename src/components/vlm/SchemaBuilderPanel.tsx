/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Custom JSON Schema Extraction Builder
 * Lets operators pick preset schemas or author custom JSON Schema contracts for VLM extraction.
 */

import React, { useState } from 'react';
import { Braces, Check, Copy, AlertTriangle, CheckCircle2, Download, Database } from 'lucide-react';
import { validateCustomJsonSchema } from '../../utils/vlmHelpers';

const SCHEMA_PRESETS: Array<{ label: string; schema: Record<string, unknown> }> = [
  {
    label: 'Summary',
    schema: {
      type: 'object',
      properties: {
        document_type: { type: 'string', description: 'Type of screen, chart, or document' },
        title: { type: 'string', description: 'Main visible heading or title' },
        key_entities: { type: 'array', items: { type: 'string' }, description: 'Important labels or items' },
        summary: { type: 'string', description: 'Concise factual summary' },
      },
      required: ['document_type', 'key_entities', 'summary'],
    },
  },
  {
    label: 'Invoice',
    schema: {
      type: 'object',
      properties: {
        vendor: { type: 'string' },
        invoice_number: { type: 'string' },
        date: { type: 'string' },
        currency: { type: 'string' },
        total_amount: { type: 'number' },
        line_items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              description: { type: 'string' },
              quantity: { type: 'number' },
              unit_price: { type: 'number' },
            },
          },
        },
      },
      required: ['vendor', 'total_amount'],
    },
  },
  {
    label: 'UI Audit',
    schema: {
      type: 'object',
      properties: {
        screen_name: { type: 'string' },
        components: { type: 'array', items: { type: 'string' } },
        accessibility_issues: { type: 'array', items: { type: 'string' } },
        contrast_rating: { type: 'string' },
      },
      required: ['screen_name', 'components'],
    },
  },
];

interface SchemaBuilderPanelProps {
  schemaText: string;
  onChangeSchemaText: (text: string) => void;
  lastSchemaOutput: unknown;
  onSaveToMemory?: (outputJson: string) => void;
}

export const SchemaBuilderPanel: React.FC<SchemaBuilderPanelProps> = ({
  schemaText,
  onChangeSchemaText,
  lastSchemaOutput,
  onSaveToMemory,
}) => {
  const [copied, setCopied] = useState(false);
  const [savedMem, setSavedMem] = useState(false);
  const validation = validateCustomJsonSchema(schemaText);

  const handleCopyOutput = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(lastSchemaOutput, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadOutput = () => {
    const blob = new Blob([JSON.stringify(lastSchemaOutput, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `visionos-schema-output-${Date.now()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3 shrink-0">
      <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-indigo-300 flex items-center space-x-1.5 uppercase">
            <Braces className="w-3.5 h-3.5" />
            <span>JSON Schema Contract</span>
          </span>
          <div className="flex items-center space-x-1">
            {SCHEMA_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChangeSchemaText(JSON.stringify(preset.schema, null, 2))}
                className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={schemaText}
          onChange={(e) => onChangeSchemaText(e.target.value)}
          rows={8}
          spellCheck={false}
          className="w-full p-2.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-cyan-200 font-mono focus:outline-none focus:border-indigo-500 leading-relaxed"
          aria-label="Custom JSON Schema Definition"
        />

        {validation.valid ? (
          <div className="flex items-center space-x-1.5 text-[10px] text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Valid JSON Schema — enforced on Gemini cloud & OpenAI/Ollama JSON mode.</span>
          </div>
        ) : (
          <div className="flex items-start space-x-1.5 text-[10px] text-rose-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{validation.error}</span>
          </div>
        )}
      </div>

      {lastSchemaOutput !== undefined && (
        <div className="p-3 rounded-xl bg-slate-950 border border-emerald-800/50 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-300 uppercase">Extracted JSON Result</span>
            <div className="flex items-center space-x-1.5">
              <button
                type="button"
                onClick={handleCopyOutput}
                className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 flex items-center space-x-1 cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadOutput}
                className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-emerald-300 flex items-center space-x-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>JSON</span>
              </button>
              {onSaveToMemory && (
                <button
                  type="button"
                  onClick={() => {
                    const serialized =
                      typeof lastSchemaOutput === 'string'
                        ? lastSchemaOutput
                        : JSON.stringify(lastSchemaOutput, null, 2);
                    onSaveToMemory(serialized);
                    setSavedMem(true);
                    window.setTimeout(() => setSavedMem(false), 1800);
                  }}
                  className="px-2 py-0.5 rounded bg-indigo-700 hover:bg-indigo-600 text-[10px] text-white font-bold flex items-center space-x-1 cursor-pointer"
                >
                  {savedMem ? <Check className="w-3 h-3" /> : <Database className="w-3 h-3" />}
                  <span>{savedMem ? 'Saved' : 'Save'}</span>
                </button>
              )}
            </div>
          </div>
          <pre className="text-[11px] text-emerald-200 whitespace-pre-wrap break-words max-h-52 overflow-y-auto font-mono leading-relaxed">
            {typeof lastSchemaOutput === 'string'
              ? lastSchemaOutput
              : JSON.stringify(lastSchemaOutput, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
};
