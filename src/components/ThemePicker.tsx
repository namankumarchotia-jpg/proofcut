import React, { useEffect, useState } from 'react';
import { THEME_LIST, THEME_PACKS, type CustomThemeInput, type ThemeId, type ThemePack } from '../lib/themeSystem';

interface ThemePickerProps {
  selectedThemeId?: ThemeId | 'custom' | null;
  customTheme?: CustomThemeInput;
  onThemeSelected: (themeId: ThemeId | 'custom', custom?: CustomThemeInput) => void;
  onConfirmTheme: () => void;
  isConfirmed: boolean;
  autoThemeAccepted?: boolean;
}

export function ThemePicker({
  selectedThemeId,
  customTheme,
  onThemeSelected,
  onConfirmTheme,
  isConfirmed,
  autoThemeAccepted = false,
}: ThemePickerProps) {
  const [isCustomMode, setIsCustomMode] = useState<boolean>(selectedThemeId === 'custom');
  const [customName, setCustomName] = useState(customTheme?.name || 'Custom Theme');
  const [primaryColor, setPrimaryColor] = useState(customTheme?.primaryColor || '#3b82f6');
  const [accentColor, setAccentColor] = useState(customTheme?.accentColor || '#1d4ed8');
  const [bgHex, setBgHex] = useState(customTheme?.bgHex || '#0a0f18');
  const [musicMood, setMusicMood] = useState(customTheme?.musicMood || 'Custom ambient groove');
  const [pacing, setPacing] = useState(customTheme?.pacingSecondsPerScene || 3.5);

  useEffect(() => {
    setIsCustomMode(selectedThemeId === 'custom');
  }, [selectedThemeId]);

  function handleSelectPack(id: ThemeId) {
    setIsCustomMode(false);
    onThemeSelected(id);
  }

  function handleCustomChange() {
    setIsCustomMode(true);
    const custom: CustomThemeInput = {
      name: customName,
      primaryColor,
      accentColor,
      bgHex,
      musicMood,
      pacingSecondsPerScene: pacing,
    };
    onThemeSelected('custom', custom);
  }

  return (
    <div className="border border-[#26262e] bg-[#111114] p-5 space-y-4 text-xs text-[#f3f2ee]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#26262e] pb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#f3f2ee]">
            Required Theme Selection <span className="text-[#d9a441] font-mono">(Must Choose Before Generating)</span>
          </h3>
          <p className="text-[11px] text-[#a8a69e] mt-0.5">
            No silent default exists. Pick one of 11 distinct professional theme packs or configure a custom theme to govern visual style, hook tone, caption pacing, and music.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {autoThemeAccepted && (
            <span className="font-mono text-[11px] text-[#e2e0d8] px-2 py-1 border border-[#343440] bg-[#16161b]">
              [AUTO THEME APPLIED]
            </span>
          )}
          {isConfirmed ? (
            <span className="font-mono text-xs text-[#d9a441] font-semibold px-2.5 py-1 border border-[#d9a441] bg-[#1c180e]">
              [THEME LOCKED]
            </span>
          ) : (
            <span className="font-mono text-xs text-[#d9a441] px-2.5 py-1 border border-[#d9a441] bg-[#1c180e]">
              [REQUIRED]
            </span>
          )}
        </div>
      </div>

      {/* 11 Theme Packs Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {THEME_LIST.map((pack: ThemePack) => {
          const isSelected = selectedThemeId === pack.id;
          return (
            <button
              key={pack.id}
              type="button"
              onClick={() => handleSelectPack(pack.id)}
              className={`text-left p-3 border transition-colors cursor-pointer space-y-1.5 ${
                isSelected
                  ? 'border-[#d9a441] bg-[#1c180e]'
                  : 'border-[#2e2e38] bg-[#0e0e12] hover:border-[#52525e]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#f3f2ee]">{pack.name}</span>
                <span
                  className="w-3 h-3 border border-[#343440]"
                  style={{ backgroundColor: pack.primaryColor }}
                />
              </div>
              <p className="text-[11px] text-[#a8a69e] line-clamp-2">{pack.tagline}</p>
              <div className="text-[10px] font-mono text-[#8f8d85] pt-1 border-t border-[#1e1e26]">
                Pacing: {pack.pacingSecondsPerScene}s · {pack.defaultCaptionStyle}
              </div>
            </button>
          );
        })}

        {/* Custom Theme Card */}
        <button
          type="button"
          onClick={handleCustomChange}
          className={`text-left p-3 border transition-colors cursor-pointer space-y-1.5 ${
            isCustomMode
              ? 'border-[#d9a441] bg-[#1c180e]'
              : 'border-[#2e2e38] bg-[#0e0e12] hover:border-[#52525e]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#f3f2ee]">Custom Theme</span>
            <span className="w-3 h-3 bg-[#3b82f6] border border-[#343440]" />
          </div>
          <p className="text-[11px] text-[#a8a69e]">Tailor mood, pacing, and color palette manually.</p>
          <div className="text-[10px] font-mono text-[#8f8d85] pt-1 border-t border-[#1e1e26]">
            Fully adjustable
          </div>
        </button>
      </div>

      {/* Custom Theme Config Drawer */}
      {isCustomMode && (
        <div className="border border-[#343440] bg-[#0e0e12] p-4 space-y-3">
          <h4 className="text-xs font-semibold text-[#f3f2ee] uppercase tracking-wider">Custom Theme Parameters</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label htmlFor="custom-theme-name" className="block text-[11px] text-[#a8a69e] mb-1">Theme Name</label>
              <input
                id="custom-theme-name"
                type="text"
                value={customName}
                onChange={(e) => {
                  setCustomName(e.target.value);
                  handleCustomChange();
                }}
                className="w-full px-2.5 py-1.5 border border-[#2e2e38] bg-[#141419] text-[#f3f2ee]"
              />
            </div>
            <div>
              <label htmlFor="custom-primary-color" className="block text-[11px] text-[#a8a69e] mb-1">Primary Color</label>
              <input
                id="custom-primary-color"
                type="color"
                value={primaryColor}
                onChange={(e) => {
                  setPrimaryColor(e.target.value);
                  handleCustomChange();
                }}
                className="w-full h-8 px-1 py-0.5 border border-[#2e2e38] bg-[#141419] cursor-pointer"
              />
            </div>
            <div>
              <label htmlFor="custom-music-mood" className="block text-[11px] text-[#a8a69e] mb-1">Music Mood</label>
              <input
                id="custom-music-mood"
                type="text"
                value={musicMood}
                onChange={(e) => {
                  setMusicMood(e.target.value);
                  handleCustomChange();
                }}
                className="w-full px-2.5 py-1.5 border border-[#2e2e38] bg-[#141419] text-[#f3f2ee]"
              />
            </div>
            <div>
              <label htmlFor="custom-pacing-sec" className="block text-[11px] text-[#a8a69e] mb-1">Pacing ({pacing}s/scene)</label>
              <input
                id="custom-pacing-sec"
                type="range"
                min="2.0"
                max="6.0"
                step="0.5"
                value={pacing}
                onChange={(e) => {
                  setPacing(parseFloat(e.target.value));
                  handleCustomChange();
                }}
                className="w-full mt-2 accent-[#d9a441]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Action */}
      <div className="flex items-center justify-between pt-2 border-t border-[#26262e]">
        <span className="font-mono text-[11px] text-[#a8a69e]">
          {selectedThemeId
            ? `Selected: ${isCustomMode ? customName : THEME_PACKS[selectedThemeId as ThemeId]?.name}`
            : 'No theme selected yet (generation blocked until chosen).'}
        </span>
        <button
          type="button"
          onClick={onConfirmTheme}
          disabled={!selectedThemeId}
          className="px-4 py-2 font-semibold bg-[#d9a441] text-[#0a0a0b] border border-[#d9a441] hover:bg-[#e5b354] disabled:opacity-40 cursor-pointer"
        >
          {isConfirmed ? 'Update Theme Selection' : 'Confirm Theme & Enable Pipeline'}
        </button>
      </div>
    </div>
  );
}
