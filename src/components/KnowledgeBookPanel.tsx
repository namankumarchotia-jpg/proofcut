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
  { id: 'meme_template', label: 'Meme Templates' },
  { id: 'bgm_music_sfx', label: 'BGM & SFX' },
  { id: 'video_clip_source', label: 'Clip Sites & Stack' },
  { id: 'repurposing_prompt', label: '6-Prompt Repurposing' },
];

function formatTypeBadge(t: KnowledgeEntryType): string {
  switch (t) {
    case 'meme_template':
      return 'MEME';
    case 'bgm_music_sfx':
      return 'BGM / SFX';
    case 'video_clip_source':
      return 'CLIP SOURCE';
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

  const matches = useMemo<KnowledgeBookEntry[]>(() => {
    return searchKnowledgeBook(query, typeFilter);
  }, [query, typeFilter]);

  const displayed = query.trim() || typeFilter !== 'all' ? matches : matches.slice(0, 8);

  return (
    <section
      aria-label="Creator Knowledge Book"
      className="border border-[#26262e] bg-[#111114] p-4 space-y-3 text-xs text-[#f3f2ee]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#26262e] pb-2">
        <div>
          <h3 className="text-sm font-semibold text-[#f3f2ee] inline-flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#d9a441]" />
            Knowledge Book ({KNOWLEDGE_BOOK_ENTRIES.length} curated entries · @__dead_deeds__ saved posts)
          </h3>
          <p className="text-[11px] text-[#a8a69e] mt-0.5">
            Search 18 caption animations, 6-prompt repurposing, meme templates, BGM/SFX references, dialogue clip sites (Yarn.co, Clipcafe, Playphrase.me), viral script rules &amp; motion repos by name, type, or keyword.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowLookupOrder((v) => !v)}
          className="px-2.5 py-1 text-[11px] font-mono border border-[#343440] bg-[#16161b] text-[#d9a441] hover:border-[#d9a441] shrink-0 cursor-pointer"
        >
          {showLookupOrder ? 'Hide Lookup Order' : 'Show Pipeline Lookup Order'}
        </button>
      </div>

      {showLookupOrder && (
        <div className="border border-[#26262e] bg-[#0e0e12] p-3 space-y-2 text-[11px] font-mono">
          <p className="font-semibold text-[#d9a441]">
            Documented Pipeline Lookup Order (Primary Live Search -&gt; Curated Book Fallback):
          </p>
          {(Object.entries(LOOKUP_ORDER) as Array<[KnowledgeEntryType, (typeof LOOKUP_ORDER)[KnowledgeEntryType]]>).map(
            ([kind, rule]) => (
              <div key={kind} className="border-t border-[#1e1e26] pt-1.5 space-y-0.5">
                <p className="text-[#f3f2ee] font-semibold uppercase">{kind.replace(/_/g, ' ')}</p>
                <p className="text-[#b5b3aa]">Primary: {rule.primary}</p>
                <p className="text-[#a8a69e]">Fallback: {rule.fallback}</p>
              </div>
            )
          )}
        </div>
      )}

      {/* Search Bar & Category Filter */}
      <div className="flex flex-col md:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#8f8d85] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search Knowledge Book"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, type, keyword, @handle, or reel ID (e.g. typewriter, yarn.co, aura farming, DgoQJnxt4pA)..."
            className="w-full pl-8 pr-3 py-1.5 border border-[#2e2e38] bg-[#0e0e12] text-[#f3f2ee] text-xs placeholder-[#6f6d66] focus:outline-none focus:border-[#d9a441]"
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
                    ? 'border-[#d9a441] bg-[#1c180e] text-[#d9a441] font-semibold'
                    : 'border-[#2e2e38] bg-[#0e0e12] text-[#a8a69e] hover:border-[#d9a441] hover:text-[#f3f2ee]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-[11px] font-mono text-[#8f8d85]">
        <span>
          Showing {displayed.length} of {matches.length} matching entries
          {!query.trim() && typeFilter === 'all' ? ' (type or pick a filter to view all)' : ''}
        </span>
        {(query || typeFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setTypeFilter('all');
            }}
            className="underline text-[#d9a441] cursor-pointer"
          >
            Reset search
          </button>
        )}
      </div>

      {displayed.length === 0 ? (
        <div className="border border-[#26262e] bg-[#0e0e12] p-4 text-center font-mono text-[#8f8d85]">
          No Knowledge Book entries matched &quot;{query}&quot;. Try keywords like <strong className="text-[#f3f2ee]">split flap</strong>,{' '}
          <strong className="text-[#f3f2ee]">yarn</strong>, <strong className="text-[#f3f2ee]">anupama</strong>, or{' '}
          <strong className="text-[#f3f2ee]">librosa</strong>.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-96 overflow-y-auto pr-1">
          {displayed.map((entry) => (
            <article
              key={entry.id}
              className="border border-[#26262e] bg-[#0e0e12] p-3 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-semibold text-[#f3f2ee] text-xs">
                    {entry.name}
                    {entry.artist ? (
                      <span className="font-normal text-[#a8a69e]"> — by {entry.artist}</span>
                    ) : null}
                  </h4>
                  <p className="text-[11px] font-mono text-[#8f8d85]">{entry.category}</p>
                </div>
                <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 border border-[#d9a441] text-[#d9a441] shrink-0">
                  {formatTypeBadge(entry.entryType)}
                </span>
              </div>

              <p className="text-[11px] text-[#e2e0d8] leading-relaxed">{entry.whatItDoes}</p>

              <p className="text-[11px] text-[#b5b3aa]">
                <strong className="text-[#f3f2ee]">When to use:</strong> {entry.whenToUseIt}
              </p>

              {entry.slangTerms && entry.slangTerms.length > 0 && (
                <p className="text-[11px] font-mono text-[#d9a441]">
                  Slang: {entry.slangTerms.map((s) => `"${s}"`).join(' · ')}
                </p>
              )}

              {entry.patternRules && entry.patternRules.length > 0 && (
                <p className="text-[11px] font-mono text-[#a8a69e]">
                  Rules: {entry.patternRules.join(' · ')}
                </p>
              )}

              <div className="pt-1 border-t border-[#1e1e26] text-[10px] font-mono text-[#8f8d85] flex flex-wrap items-center justify-between gap-1">
                <span>
                  Source: <span className="text-[#e2e0d8]">{entry.whereItComesFrom}</span> · Licence:{' '}
                  <span className="text-[#d9a441]">{entry.licence}</span>
                </span>
                {entry.sourceUrl && (
                  <a
                    href={entry.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline text-[#d9a441] hover:text-[#e5b354]"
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
