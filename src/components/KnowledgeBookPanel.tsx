import { useMemo, useState } from 'react';
import { BookOpen, ExternalLink, Search } from 'lucide-react';
import {
  KNOWLEDGE_BOOK_ENTRIES,
  LOOKUP_ORDER,
  searchKnowledgeBook,
  type KnowledgeBookEntry,
  type KnowledgeEntryType,
} from '../data/knowledgeBook';

const TYPE_FILTERS: Array<{ id: KnowledgeEntryType | 'all'; label: string }> = [
  { id: 'all', label: 'All Entries' },
  { id: 'editing_method', label: 'Animations, Script & Repos' },
  { id: 'repurposing_prompt', label: '6-Prompt Repurposing' },
];

function formatTypeBadge(t: KnowledgeEntryType): string {
  switch (t) {
    case 'editing_method':
      return 'EDIT / MOTION';
    case 'repurposing_prompt':
      return 'REPURPOSE';
  }
}

export function KnowledgeBookPanel() {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<KnowledgeEntryType | 'all'>('all');
  const [showLookupOrder, setShowLookupOrder] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const matches = useMemo<KnowledgeBookEntry[]>(() => {
    return searchKnowledgeBook(query, typeFilter);
  }, [query, typeFilter]);

  const displayed = showAll || query.trim() || typeFilter !== 'all' ? matches : matches.slice(0, 8);

  return (
    <section
      aria-label="Creator Knowledge Book"
      className="border border-[#E5E7EB] bg-[#FFFFFF] p-4 space-y-3 text-xs text-[#111827]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E7EB] pb-2">
        <div>
          <h3 className="text-sm font-semibold text-[#111827] inline-flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#4F46E5]" />
            Knowledge Book ({KNOWLEDGE_BOOK_ENTRIES.length} curated entries · @__dead_deeds__ saved posts)
          </h3>
          <p className="text-[11px] text-[#4B5563] mt-0.5">
            Search 18 caption animations, 6-prompt repurposing, viral script rules &amp; motion repos by name, type, or keyword.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowLookupOrder((v) => !v)}
          className="px-2.5 py-1 text-[11px] font-mono border border-[#D1D5DB] bg-[#F1F1F4] text-[#4F46E5] hover:border-[#4F46E5] shrink-0 cursor-pointer"
        >
          {showLookupOrder ? 'Hide Lookup Order' : 'Show Pipeline Lookup Order'}
        </button>
      </div>

      {showLookupOrder && (
        <div className="border border-[#E5E7EB] bg-[#F7F7F8] p-3 space-y-2 text-[11px] font-mono">
          <p className="font-semibold text-[#4F46E5]">
            Documented Pipeline Lookup Order (Primary Live Search -&gt; Curated Book Fallback):
          </p>
          {(Object.entries(LOOKUP_ORDER) as Array<[KnowledgeEntryType, (typeof LOOKUP_ORDER)[KnowledgeEntryType]]>).map(
            ([kind, rule]) => (
              <div key={kind} className="border-t border-[#1e1e26] pt-1.5 space-y-0.5">
                <p className="text-[#111827] font-semibold uppercase">{kind.replace(/_/g, ' ')}</p>
                <p className="text-[#4B5563]">Primary: {rule.primary}</p>
                <p className="text-[#4B5563]">Fallback: {rule.fallback}</p>
              </div>
            )
          )}
        </div>
      )}

      {/* Search Bar & Category Filter */}
      <div className="flex flex-col md:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search Knowledge Book"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, type, keyword, @handle, or reel ID (e.g. typewriter, yarn.co, aura farming, DgoQJnxt4pA)..."
            className="w-full pl-8 pr-3 py-1.5 border border-[#D1D5DB] bg-[#F7F7F8] text-[#111827] text-xs placeholder-[#6B7280] focus:outline-none focus:border-[#4F46E5]"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {TYPE_FILTERS.map((f) => {
            const active = typeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`px-2.5 py-1.5 font-mono text-[11px] border cursor-pointer ${
                  active
                    ? 'border-[#4F46E5] bg-[#FFFBEB] text-[#4F46E5] font-semibold'
                    : 'border-[#D1D5DB] bg-[#F7F7F8] text-[#4B5563] hover:border-[#4F46E5] hover:text-[#111827]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-[11px] font-mono text-[#6B7280]">
        <span>
          Showing {displayed.length} of {matches.length} matching entries
          {!showAll && !query.trim() && typeFilter === 'all' && matches.length > displayed.length ? (
            <>
              {' '}— first {displayed.length} shown.{' '}
              <button type="button" onClick={() => setShowAll(true)} className="underline text-[#4F46E5] cursor-pointer">
                Show all {matches.length}
              </button>
            </>
          ) : null}
          {showAll && matches.length > 8 ? (
            <>
              {' '}
              <button type="button" onClick={() => setShowAll(false)} className="underline text-[#4F46E5] cursor-pointer">
                Show fewer
              </button>
            </>
          ) : null}
        </span>
        {(query || typeFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setTypeFilter('all');
            }}
            className="underline text-[#4F46E5] cursor-pointer"
          >
            Reset search
          </button>
        )}
      </div>

      {displayed.length === 0 ? (
        <div className="border border-[#E5E7EB] bg-[#F7F7F8] p-4 text-center font-mono text-[#6B7280]">
          No Knowledge Book entries matched &quot;{query}&quot;. Try keywords like <strong className="text-[#111827]">split flap</strong>,{' '}
          <strong className="text-[#111827]">yarn</strong>, <strong className="text-[#111827]">anupama</strong>, or{' '}
          <strong className="text-[#111827]">librosa</strong>.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-96 overflow-y-auto pr-1">
          {displayed.map((entry) => (
            <article
              key={entry.id}
              className="border border-[#E5E7EB] bg-[#F7F7F8] p-3 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-semibold text-[#111827] text-xs">
                    {entry.name}
                    {entry.artist ? (
                      <span className="font-normal text-[#4B5563]"> — by {entry.artist}</span>
                    ) : null}
                  </h4>
                  <p className="text-[11px] font-mono text-[#6B7280]">{entry.category}</p>
                </div>
                <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 border border-[#4F46E5] text-[#4F46E5] shrink-0">
                  {formatTypeBadge(entry.entryType)}
                </span>
              </div>

              <p className="text-[11px] text-[#1F2937] leading-relaxed">{entry.whatItDoes}</p>

              <p className="text-[11px] text-[#4B5563]">
                <strong className="text-[#111827]">When to use:</strong> {entry.whenToUseIt}
              </p>

              {entry.slangTerms && entry.slangTerms.length > 0 && (
                <p className="text-[11px] font-mono text-[#4F46E5]">
                  Slang: {entry.slangTerms.map((s) => `"${s}"`).join(' · ')}
                </p>
              )}

              {entry.patternRules && entry.patternRules.length > 0 && (
                <p className="text-[11px] font-mono text-[#4B5563]">
                  Rules: {entry.patternRules.join(' · ')}
                </p>
              )}

              <div className="pt-1 border-t border-[#1e1e26] text-[10px] font-mono text-[#6B7280] flex flex-wrap items-center justify-between gap-1">
                <span>
                  Source: <span className="text-[#1F2937]">{entry.whereItComesFrom}</span> · Licence:{' '}
                  <span className="text-[#4F46E5]">{entry.licence}</span>
                </span>
                {entry.sourceUrl && (
                  <a
                    href={entry.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline text-[#4F46E5] hover:text-[#4338CA]"
                  >
                    Source <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
