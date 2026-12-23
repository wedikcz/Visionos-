/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * VisionOS Prime - Frontier OCR & Document Intelligence Panel
 * Features:
 *  - Full text view with Preserve / Clean / Single-Line formatter & live search
 *  - Click-to-copy OCR blocks with multi-select "Copy Selected" & image hover sync
 *  - Auto-extracted entities (URLs, emails, dates, amounts, codes) with 1-click copy
 *  - Structured tables with Markdown copy & CSV download
 *  - Export full OCR result as TXT, MD, or JSON
 */

import React, { useMemo, useState } from 'react';
import {
  Copy,
  Check,
  Download,
  FileText,
  Table2,
  Search,
  Sparkles,
  CheckSquare,
  Square,
  Layers,
  Pencil,
  Wand2,
  Languages,
  Database,
} from 'lucide-react';
import {
  buildOcrMarkdownExport,
  convertTableToCsv,
  convertTableToMarkdown,
  extractOcrEntities,
  formatOcrText,
} from '../../utils/vlmHelpers';
import { cleanupOcrArtifacts } from '../../utils/memoryHelpers';
import type { OcrResult, OcrTable } from '../../utils/vlmHelpers';

type OcrSubTab = 'text' | 'blocks' | 'entities' | 'tables';
type TextFormatMode = 'preserve' | 'clean' | 'single_line';

interface OcrResultsPanelProps {
  ocrResult: OcrResult;
  activeBlockIndex?: number | null;
  onHoverBlockIndex?: (idx: number | null) => void;
  onUpdateText?: (nextText: string) => void;
  onTranslateText?: (text: string, targetLang: string) => Promise<void>;
  onSaveToMemory?: (text: string, metadata: { language?: string; blockCount: number; entities: string[] }) => void;
}

export const OcrResultsPanel: React.FC<OcrResultsPanelProps> = ({
  ocrResult,
  activeBlockIndex = null,
  onHoverBlockIndex,
  onUpdateText,
  onTranslateText,
  onSaveToMemory,
}) => {
  const [subTab, setSubTab] = useState<OcrSubTab>('text');
  const [formatMode, setFormatMode] = useState<TextFormatMode>('clean');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedBlocks, setSelectedBlocks] = useState<Set<number>>(new Set());
  const [isEditing, setIsEditing] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [savedMem, setSavedMem] = useState(false);

  const blocks = ocrResult.blocks ?? [];
  const entities = useMemo(() => extractOcrEntities(ocrResult.fullText), [ocrResult.fullText]);
  const entityCount =
    entities.urls.length +
    entities.emails.length +
    entities.dates.length +
    entities.amounts.length +
    entities.codes.length;

  const formattedText = useMemo(
    () => formatOcrText(ocrResult.fullText, formatMode),
    [ocrResult.fullText, formatMode]
  );

  const stats = useMemo(() => {
    const trimmed = ocrResult.fullText.trim();
    const lines = trimmed ? trimmed.split(/\r?\n/).length : 0;
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    return { lines, words, chars: trimmed.length };
  }, [ocrResult.fullText]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return 0;
    const text = formattedText.toLowerCase();
    let count = 0;
    let pos = 0;
    while ((pos = text.indexOf(q, pos)) !== -1) {
      count += 1;
      pos += q.length;
    }
    return count;
  }, [formattedText, searchQuery]);

  const filteredBlocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return blocks
      .map((block, idx) => ({ block, idx }))
      .filter(({ block }) => !q || block.text.toLowerCase().includes(q));
  }, [blocks, searchQuery]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // Clipboard API unavailable in non-secure context
    }
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadCsv = (table: OcrTable, idx: number) => {
    const slug = (table.title || `ocr-table-${idx + 1}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    triggerDownload(`${slug}.csv`, convertTableToCsv(table), 'text/csv;charset=utf-8;');
  };

  const toggleBlockSelection = (idx: number) => {
    setSelectedBlocks((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const copySelectedBlocks = () => {
    const ordered = blocks
      .filter((_, idx) => selectedBlocks.has(idx))
      .map((b) => b.text)
      .join('\n');
    if (ordered) {
      handleCopy('selected-blocks', ordered);
    }
  };

  const renderHighlightedText = () => {
    const q = searchQuery.trim();
    if (!q) return formattedText;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');
    const parts = formattedText.split(regex);
    return parts.map((part, idx) =>
      part.toLowerCase() === q.toLowerCase() ? (
        <mark key={idx} className="bg-amber-400/40 text-amber-100 rounded px-0.5">
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  };

  const entityGroups: Array<{ label: string; items: string[]; color: string }> = [
    { label: 'URLs', items: entities.urls, color: 'text-cyan-300 border-cyan-800/70 bg-cyan-950/30' },
    { label: 'Emails', items: entities.emails, color: 'text-indigo-300 border-indigo-800/70 bg-indigo-950/30' },
    { label: 'Amounts', items: entities.amounts, color: 'text-emerald-300 border-emerald-800/70 bg-emerald-950/30' },
    { label: 'Dates', items: entities.dates, color: 'text-amber-300 border-amber-800/70 bg-amber-950/30' },
    { label: 'Codes / Metrics', items: entities.codes, color: 'text-violet-300 border-violet-800/70 bg-violet-950/30' },
  ];

  return (
    <div className="space-y-3 shrink-0 p-3 rounded-xl bg-slate-950 border border-slate-800">
      {/* Header & Global Copy/Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2">
          <span className="text-[11px] font-bold text-cyan-300 flex items-center space-x-1.5 uppercase">
            <FileText className="w-3.5 h-3.5" />
            <span>OCR Suite {ocrResult.language ? `(${ocrResult.language})` : ''}</span>
          </span>
          <span className="text-[10px] text-slate-500">
            {stats.words}w • {stats.lines}l • {stats.chars}c
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => handleCopy('text', formattedText)}
            className="px-2 py-0.5 rounded bg-cyan-700 hover:bg-cyan-600 text-[10px] text-white font-bold flex items-center space-x-1 cursor-pointer"
          >
            {copiedKey === 'text' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copiedKey === 'text' ? 'Copied' : 'Copy Text'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleCopy('md', buildOcrMarkdownExport(ocrResult))}
            className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 flex items-center space-x-1 cursor-pointer"
          >
            {copiedKey === 'md' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>MD</span>
          </button>
          <button
            type="button"
            onClick={() => handleCopy('json', JSON.stringify(ocrResult, null, 2))}
            className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 flex items-center space-x-1 cursor-pointer"
          >
            {copiedKey === 'json' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(`visionos-ocr-${Date.now()}.txt`, formattedText, 'text/plain;charset=utf-8;')
            }
            className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-emerald-300 flex items-center space-x-0.5 cursor-pointer"
            title="Download TXT"
          >
            <Download className="w-3 h-3" />
            <span>TXT</span>
          </button>
          {onSaveToMemory && (
            <button
              type="button"
              onClick={() => {
                const flatEntities = [
                  ...entities.urls,
                  ...entities.emails,
                  ...entities.amounts,
                  ...entities.dates,
                  ...entities.codes,
                ];
                onSaveToMemory(formattedText, {
                  language: ocrResult.language,
                  blockCount: blocks.length,
                  entities: flatEntities,
                });
                setSavedMem(true);
                window.setTimeout(() => setSavedMem(false), 1800);
              }}
              className="px-2 py-0.5 rounded bg-indigo-700 hover:bg-indigo-600 text-[10px] text-white font-bold flex items-center space-x-1 cursor-pointer"
              title="Save OCR text to 7-Tier Memory Fabric"
            >
              {savedMem ? <Check className="w-3 h-3" /> : <Database className="w-3 h-3" />}
              <span>{savedMem ? 'Saved' : 'Save'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div className="flex items-center space-x-1 text-[10px]">
          {(
            [
              { id: 'text', label: 'Text', icon: FileText },
              { id: 'blocks', label: `Blocks (${blocks.length})`, icon: Layers },
              { id: 'entities', label: `Entities (${entityCount})`, icon: Sparkles },
              { id: 'tables', label: `Tables (${ocrResult.tables.length})`, icon: Table2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-2 py-1 rounded flex items-center space-x-1 cursor-pointer font-bold ${
                  subTab === t.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {(subTab === 'text' || subTab === 'blocks') && (
          <div className="relative flex items-center">
            <Search className="w-3 h-3 text-slate-500 absolute left-2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find text..."
              className="w-32 sm:w-36 pl-6 pr-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] text-slate-200 focus:outline-none focus:border-cyan-500"
            />
            {searchQuery.trim() && subTab === 'text' && (
              <span className="ml-1.5 text-[10px] text-amber-300 font-bold">{searchMatches}</span>
            )}
          </div>
        )}
      </div>

      {/* TEXT TAB */}
      {subTab === 'text' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <div className="flex items-center space-x-1">
              <span className="text-slate-500 mr-0.5">Format:</span>
              {(
                [
                  { id: 'clean', label: 'Clean' },
                  { id: 'preserve', label: 'Layout' },
                  { id: 'single_line', label: 'Single' },
                ] as const
              ).map((fm) => (
                <button
                  key={fm.id}
                  type="button"
                  onClick={() => setFormatMode(fm.id)}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    formatMode === fm.id
                      ? 'bg-slate-800 text-cyan-300 border border-cyan-700/60 font-bold'
                      : 'bg-slate-900/60 text-slate-400 border border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {fm.label}
                </button>
              ))}
            </div>

            <div className="flex items-center space-x-1">
              {onUpdateText && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const cleaned = cleanupOcrArtifacts(ocrResult.fullText);
                      onUpdateText(cleaned);
                    }}
                    className="px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 flex items-center space-x-0.5 cursor-pointer"
                    title="Rejoin broken line wraps and normalize spaces"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>Fix</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditing((prev) => !prev)}
                    className={`px-1.5 py-0.5 rounded border flex items-center space-x-0.5 cursor-pointer ${
                      isEditing
                        ? 'bg-emerald-700 border-emerald-500 text-white font-bold'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    <Pencil className="w-3 h-3" />
                    <span>{isEditing ? 'Done' : 'Edit'}</span>
                  </button>
                </>
              )}

              {onTranslateText && (
                <div className="flex items-center space-x-0.5 pl-1 border-l border-slate-800">
                  <Languages className="w-3 h-3 text-indigo-400" />
                  {(['EN', 'CS', 'DE'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      disabled={isTranslating}
                      onClick={async () => {
                        setIsTranslating(true);
                        try {
                          await onTranslateText(
                            ocrResult.fullText,
                            lang === 'EN' ? 'English' : lang === 'CS' ? 'Czech' : 'German'
                          );
                        } finally {
                          setIsTranslating(false);
                        }
                      }}
                      className="px-1 py-0.5 rounded bg-slate-900 hover:bg-indigo-900/60 border border-slate-700 text-[9px] text-indigo-200 cursor-pointer disabled:opacity-50"
                      title={`Translate OCR text to ${lang}`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {isEditing && onUpdateText ? (
            <textarea
              value={ocrResult.fullText}
              onChange={(e) => onUpdateText(e.target.value)}
              rows={6}
              className="w-full p-2.5 rounded-lg bg-slate-900 border border-cyan-600/70 text-[11px] text-slate-100 font-mono leading-relaxed focus:outline-none"
              aria-label="Editable OCR Text"
            />
          ) : (
            <pre className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 text-[11px] text-slate-100 whitespace-pre-wrap break-words max-h-52 overflow-y-auto font-mono leading-relaxed select-text">
              {renderHighlightedText()}
            </pre>
          )}
        </div>
      )}

      {/* BLOCKS TAB (per-block copy + multi-select + image hover sync) */}
      {subTab === 'blocks' && (
        <div className="space-y-2">
          {selectedBlocks.size > 0 && (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-indigo-950/50 border border-indigo-700/60 text-[10px]">
              <span className="text-indigo-200 font-bold">{selectedBlocks.size} block(s) selected</span>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={copySelectedBlocks}
                  className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-bold flex items-center space-x-1 cursor-pointer"
                >
                  {copiedKey === 'selected-blocks' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'selected-blocks' ? 'Copied' : 'Copy Selected'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedBlocks(new Set())}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {filteredBlocks.length === 0 ? (
            <p className="text-[11px] text-slate-500 py-3 text-center">
              {blocks.length === 0
                ? 'No localized text blocks returned. Re-run OCR to extract click-to-copy block regions.'
                : 'No blocks match your search filter.'}
            </p>
          ) : (
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {filteredBlocks.map(({ block, idx }) => {
                const isSelected = selectedBlocks.has(idx);
                const isHovered = activeBlockIndex === idx;
                return (
                  <div
                    key={`${block.text.slice(0, 12)}-${idx}`}
                    onMouseEnter={() => onHoverBlockIndex?.(idx)}
                    onMouseLeave={() => onHoverBlockIndex?.(null)}
                    className={`p-2 rounded-lg border flex items-start justify-between gap-2 transition-colors ${
                      isHovered
                        ? 'bg-amber-950/30 border-amber-500/70'
                        : isSelected
                          ? 'bg-indigo-950/40 border-indigo-600/60'
                          : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleBlockSelection(idx)}
                      className="text-slate-400 hover:text-cyan-300 mt-0.5 cursor-pointer shrink-0"
                      aria-label={`Select block ${idx + 1}`}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-3.5 h-3.5 text-cyan-400" />
                      ) : (
                        <Square className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] text-slate-100 break-words select-text font-sans">
                        {block.text}
                      </div>
                      <div className="text-[9px] text-slate-500 mt-0.5">
                        {block.blockType || 'text'}
                        {block.confidence !== undefined
                          ? ` • ${(block.confidence * 100).toFixed(0)}%`
                          : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(`blk-${idx}`, block.text)}
                      className="px-2 py-0.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[10px] text-cyan-300 flex items-center space-x-1 cursor-pointer shrink-0"
                      title="Copy block text"
                    >
                      {copiedKey === `blk-${idx}` ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === `blk-${idx}` ? 'OK' : 'Copy'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ENTITIES TAB (auto-detected URLs, emails, dates, amounts, codes) */}
      {subTab === 'entities' && (
        <div className="space-y-2.5 max-h-56 overflow-y-auto">
          {entityCount === 0 ? (
            <p className="text-[11px] text-slate-500 py-3 text-center">
              No URLs, emails, currency amounts, dates, or ID codes detected in this text.
            </p>
          ) : (
            entityGroups
              .filter((g) => g.items.length > 0)
              .map((group) => (
                <div key={group.label} className="space-y-1">
                  <div className="text-[10px] uppercase font-bold text-slate-400">{group.label}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.map((item) => {
                      const key = `ent-${group.label}-${item}`;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleCopy(key, item)}
                          className={`px-2 py-1 rounded border text-[10px] flex items-center space-x-1.5 cursor-pointer hover:brightness-125 ${group.color}`}
                          title="Click to copy"
                        >
                          <span className="max-w-[240px] truncate">{item}</span>
                          {copiedKey === key ? (
                            <Check className="w-3 h-3 text-emerald-300 shrink-0" />
                          ) : (
                            <Copy className="w-3 h-3 opacity-75 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
          )}
        </div>
      )}

      {/* TABLES TAB */}
      {subTab === 'tables' && (
        <div className="space-y-3 max-h-60 overflow-y-auto">
          {ocrResult.tables.length === 0 ? (
            <p className="text-[11px] text-slate-500 py-3 text-center">
              No structured tables detected in this image.
            </p>
          ) : (
            ocrResult.tables.map((table, idx) => (
              <div
                key={`${table.title || 'table'}-${idx}`}
                className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-indigo-300 flex items-center space-x-1.5 truncate">
                    <Table2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{table.title || `Table ${idx + 1}`}</span>
                  </span>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(`md-${idx}`, convertTableToMarkdown(table))}
                      className="px-2 py-0.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[10px] text-slate-300 flex items-center space-x-1 cursor-pointer"
                    >
                      {copiedKey === `md-${idx}` ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>MD</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadCsv(table, idx)}
                      className="px-2 py-0.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-[10px] text-emerald-300 flex items-center space-x-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>CSV</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] border-collapse">
                    {table.headers.length > 0 && (
                      <thead>
                        <tr className="border-b border-slate-700 text-slate-300">
                          {table.headers.map((header, hIdx) => (
                            <th key={hIdx} className="py-1 px-2 font-bold whitespace-nowrap bg-slate-950/70">
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                    )}
                    <tbody className="divide-y divide-slate-800/70">
                      {table.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-950/40">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="py-1 px-2 text-slate-200 whitespace-nowrap select-text">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
