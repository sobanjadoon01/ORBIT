import { ArrowRight, ChevronDown, WandSparkles } from 'lucide-react';

export default function FormatSelector({ category, format, onFormat, preset, onPreset, formats, onConvert, disabled }) {
  if (!category) return null;
  return (
    <div className="format-bar">
      <div className="format-choice">
        <span className="format-label">{category === 'compress' ? 'COMPRESSION' : 'OUTPUT FORMAT'}</span>
        {category === 'compress' ? (
          <div className="select-wrap">
            <select value={preset} onChange={(event) => onPreset(event.target.value)} aria-label="Compression preset">
              <option value="balanced">Balanced · 75%</option>
              <option value="high">High compression · 45%</option>
            </select><ChevronDown size={14} />
          </div>
        ) : (
          <div className="select-wrap">
            <select value={format} onChange={(event) => onFormat(event.target.value)} aria-label="Output format">
              {formats.map((item) => <option value={item} key={item}>{item === 'clean-image' ? 'STRIP METADATA' : item === 'split-pdf' ? 'SPLIT PDF' : item.toUpperCase()}</option>)}
            </select><ChevronDown size={14} />
          </div>
        )}
      </div>
      <button className="convert-button" onClick={onConvert} disabled={disabled}>
        <WandSparkles size={15} /> Convert Now <ArrowRight size={15} />
      </button>
    </div>
  );
}
