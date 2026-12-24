import React, { useRef, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { VENUE_CONFIG } from '../config/venueConfig';

type StudioTab = 'docs' | 'search';
type DocMode = 'summary' | 'extract' | 'qa';

interface SearchSource {
  url: string;
  title?: string;
}

interface StudioDrawerProps {
  open: boolean;
  onClose: () => void;
}

const ACCEPTED_EXTENSIONS = '.pdf,.docx,.xlsx,.pptx';

const QUICK_SEARCHES = VENUE_CONFIG.quickSearches;

function renderSafeMarkdownBlocks(text: string): React.ReactNode[] {
  const lines = text.split('\n');
  const nodes: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    nodes.push(
      <ul key={`${keyPrefix}-ul`} className="list-disc pl-4 space-y-1.5 text-stone-300">
        {listItems.map((item, idx) => (
          <li key={`${keyPrefix}-li-${idx}`} className="text-xs leading-relaxed">
            {renderInlineBold(item)}
          </li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`l-${index}`);
      return;
    }

    if (/^#{1,3}\s+/.test(line)) {
      flushList(`h-${index}`);
      const heading = line.replace(/^#{1,3}\s+/, '');
      nodes.push(
        <h3
          key={`h-${index}`}
          className="text-xs font-semibold uppercase tracking-[0.12em] text-[#e8c67e] pt-2"
        >
          {heading}
        </h3>,
      );
      return;
    }

    if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ''));
      return;
    }

    flushList(`p-${index}`);
    nodes.push(
      <p key={`p-${index}`} className="text-xs leading-relaxed text-stone-300">
        {renderInlineBold(line)}
      </p>,
    );
  });

  flushList('end');
  return nodes;
}

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#f5f1ea]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function StudioDrawer({ open, onClose }: StudioDrawerProps) {
  const [tab, setTab] = useState<StudioTab>('docs');

  // Docs state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docMode, setDocMode] = useState<DocMode>('summary');
  const [docQuestion, setDocQuestion] = useState('');
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docResult, setDocResult] = useState<{
    filename: string;
    mode: string;
    text: string;
  } | null>(null);
  const [dragActive, setDragActive] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<{
    query: string;
    text: string;
    sources: SearchSource[];
  } | null>(null);

  if (!open) return null;

  const handleFilePick = (file: File | null) => {
    setDocError(null);
    setDocResult(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    const okExt =
      lower.endsWith('.pdf') ||
      lower.endsWith('.docx') ||
      lower.endsWith('.xlsx') ||
      lower.endsWith('.pptx');
    if (!okExt) {
      setDocError('Upload a .pdf, .docx, .xlsx, or .pptx document.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setDocError('File exceeds the 15 MB limit.');
      return;
    }
    setSelectedFile(file);
  };

  const handleAnalyzeDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setDocError('Choose a document first.');
      return;
    }
    if (docMode === 'qa' && docQuestion.trim().length < 2) {
      setDocError('Enter a question to ask about your document.');
      return;
    }

    setDocLoading(true);
    setDocError(null);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('mode', docMode);
      formData.append('question', docQuestion.trim());

      const response = await fetch('/api/docs/analyze', {
        method: 'POST',
        body: formData,
      });
      const payload = (await response.json()) as {
        text?: string;
        filename?: string;
        mode?: string;
        error?: string;
      };

      if (!response.ok || !payload.text) {
        setDocError(payload.error || 'Could not analyze this document.');
        return;
      }

      setDocResult({
        filename: payload.filename || selectedFile.name,
        mode: payload.mode || docMode,
        text: payload.text,
      });
    } catch {
      setDocError('Network error while analyzing document. Please try again.');
    } finally {
      setDocLoading(false);
    }
  };

  const runSearch = async (queryText: string) => {
    const clean = queryText.trim();
    if (clean.length < 2) {
      setSearchError('Enter at least 2 characters to search.');
      return;
    }

    setSearchLoading(true);
    setSearchError(null);
    try {
      const response = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: clean }),
      });
      const payload = (await response.json()) as {
        text?: string;
        sources?: SearchSource[];
        query?: string;
        error?: string;
      };

      if (!response.ok || !payload.text) {
        setSearchError(payload.error || 'Live search request failed.');
        return;
      }

      setSearchResult({
        query: payload.query || clean,
        text: payload.text,
        sources: Array.isArray(payload.sources) ? payload.sources : [],
      });
    } catch {
      setSearchError('Network error during live search. Please try again.');
    } finally {
      setSearchLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(searchQuery);
  };

  return (
    <aside
      aria-label="Halcyon Studio"
      className="fixed top-0 right-0 bottom-0 z-30 w-full max-w-[420px] border-l border-white/[0.1] bg-[#080a10] flex flex-col shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#e8c67e]">
            Halcyon Guide
          </p>
          <h2 className="font-serif text-2xl font-medium text-[#f5f1ea] leading-tight mt-0.5">
            Docs &amp; Live Search
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close studio panel"
          className="p-2 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/[0.06] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Studio tools"
        className="grid grid-cols-2 border-b border-white/[0.08] px-6 pt-3 gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'docs'}
          onClick={() => setTab('docs')}
          className={`flex items-center justify-center gap-2 pb-3 text-xs font-medium tracking-wide border-b-2 transition-colors ${
            tab === 'docs'
              ? 'border-[#e8c67e] text-[#f5f1ea]'
              : 'border-transparent text-stone-400 hover:text-stone-200'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Docs
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'search'}
          onClick={() => setTab('search')}
          className={`flex items-center justify-center gap-2 pb-3 text-xs font-medium tracking-wide border-b-2 transition-colors ${
            tab === 'search'
              ? 'border-[#e8c67e] text-[#f5f1ea]'
              : 'border-transparent text-stone-400 hover:text-stone-200'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          Search
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {tab === 'docs' ? (
          <>
            <form onSubmit={handleAnalyzeDocument} className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  handleFilePick(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`rounded-xl border border-dashed px-4 py-6 text-center cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-[#e8c67e] bg-[#e8c67e]/[0.06]'
                    : 'border-white/[0.16] bg-white/[0.02] hover:border-white/30'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_EXTENSIONS}
                  className="hidden"
                  onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
                />
                <Upload className="w-5 h-5 mx-auto text-[#e8c67e]" />
                {selectedFile ? (
                  <div className="mt-2.5">
                    <p className="text-xs font-medium text-[#f5f1ea] truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-stone-400 mt-0.5 tabular-nums">
                      {formatFileSize(selectedFile.size)} · Click to replace
                    </p>
                  </div>
                ) : (
                  <div className="mt-2.5">
                    <p className="text-xs text-[#f5f1ea]">
                      Drop a seating guide, itinerary, or contract
                    </p>
                    <p className="text-[11px] text-stone-500 mt-1">
                      PDF, DOCX, XLSX, or PPTX · up to 15 MB
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'summary', label: 'Summary' },
                    { id: 'extract', label: 'Extract' },
                    { id: 'qa', label: 'Ask' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDocMode(item.id)}
                    className={`py-2 text-[11px] font-medium rounded-lg border transition-colors ${
                      docMode === item.id
                        ? 'border-[#e8c67e] bg-[#e8c67e]/15 text-[#f2d699]'
                        : 'border-white/[0.1] text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div>
                <label
                  htmlFor="doc-question"
                  className="block text-[11px] font-medium text-stone-300 mb-1.5"
                >
                  {docMode === 'qa'
                    ? 'Your question'
                    : 'Optional focus or instruction'}
                </label>
                <textarea
                  id="doc-question"
                  rows={2}
                  value={docQuestion}
                  onChange={(e) => setDocQuestion(e.target.value)}
                  placeholder={
                    docMode === 'qa'
                      ? 'Which sections have the clearest stage sightlines?'
                      : 'e.g. Highlight doors time, pricing, or VIP entry rules'
                  }
                  className="w-full rounded-lg border border-white/[0.14] bg-[#0b0e16] px-3 py-2 text-xs text-stone-100 placeholder:text-stone-600 focus:border-[#e8c67e] focus:outline-none resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={docLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#e8c67e] text-stone-950 text-xs font-semibold hover:bg-[#f2d699] disabled:opacity-60 transition-colors"
              >
                {docLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Analyzing document...
                  </>
                ) : (
                  'Analyze document'
                )}
              </button>
            </form>

            {docError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200"
              >
                {docError}
              </div>
            )}

            {docResult && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
                  <span className="text-[11px] font-medium text-[#f5f1ea] truncate">
                    {docResult.filename}
                  </span>
                  <span className="text-[10px] uppercase tracking-[0.14em] text-[#e8c67e] shrink-0">
                    {docResult.mode}
                  </span>
                </div>
                <div className="space-y-2">
                  {renderSafeMarkdownBlocks(docResult.text)}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <form onSubmit={handleSearchSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="live-search-input"
                  className="block text-[11px] font-medium text-stone-300 mb-1.5"
                >
                  Search live concert, weather &amp; venue info
                </label>
                <div className="flex gap-2">
                  <input
                    id="live-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ask anything happening right now..."
                    className="flex-1 min-w-0 rounded-lg border border-white/[0.14] bg-[#0b0e16] px-3 py-2 text-xs text-stone-100 placeholder:text-stone-600 focus:border-[#e8c67e] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={searchLoading}
                    aria-label="Run live web search"
                    className="flex items-center justify-center px-3.5 py-2 rounded-lg bg-[#e8c67e] text-stone-950 hover:bg-[#f2d699] disabled:opacity-60 transition-colors shrink-0"
                  >
                    {searchLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_SEARCHES.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setSearchQuery(q);
                      void runSearch(q);
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-md border border-white/[0.1] text-stone-400 hover:text-[#f2d699] hover:border-[#e8c67e]/40 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </form>

            {searchError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200"
              >
                {searchError}
              </div>
            )}

            {searchResult && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-3">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#e8c67e]">
                  Grounded answer
                </p>
                <div className="space-y-2">
                  {renderSafeMarkdownBlocks(searchResult.text)}
                </div>

                {searchResult.sources.length > 0 && (
                  <div className="pt-3 border-t border-white/[0.08] space-y-2">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-stone-400">
                      Sources ({searchResult.sources.length})
                    </p>
                    <ul className="space-y-1.5">
                      {searchResult.sources.map((src) => (
                        <li key={src.url}>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-[#0b0e16] px-3 py-2 text-[11px] text-stone-200 hover:border-[#e8c67e]/50 hover:text-[#f2d699] transition-colors"
                          >
                            <span className="truncate">
                              {src.title || src.url.replace(/^https?:\/\//, '')}
                            </span>
                            <ExternalLink className="w-3 h-3 shrink-0 text-stone-500" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
