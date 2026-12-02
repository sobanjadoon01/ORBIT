import { motion } from 'framer-motion';
import { Archive, AudioLines, Braces, FileSpreadsheet, FileText, Image, ScanLine } from 'lucide-react';

const segments = [
  { id: 'pdf', label: 'PDF', icon: FileText },
  { id: 'word', label: 'Word', icon: FileText },
  { id: 'excel', label: 'Excel', icon: FileSpreadsheet },
  { id: 'image', label: 'Image', icon: Image },
  { id: 'data', label: 'Code', icon: Braces },
  { id: 'media', label: 'Media', icon: AudioLines },
  { id: 'compress', label: 'Compress', icon: ScanLine },
  { id: 'tools', label: 'More', icon: Archive },
];

const polar = (radius, degrees) => {
  const radians = (degrees - 90) * Math.PI / 180;
  return [100 + radius * Math.cos(radians), 100 + radius * Math.sin(radians)];
};

function slicePath(index) {
  const start = index * 45 - 22.5;
  const end = start + 45;
  const [x1, y1] = polar(96, start);
  const [x2, y2] = polar(96, end);
  return `M 100 100 L ${x1} ${y1} A 92 92 0 0 1 ${x2} ${y2} Z`;
}

export default function RadialWheel({ selected, compatible = [], onSelect }) {
  return (
    <div className="wheel-wrap" aria-label="Choose a conversion category">
      <svg className="wheel-svg" viewBox="0 0 200 200" role="group">
        <defs>
          <linearGradient id="active-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ff9d00" />
            <stop offset="100%" stopColor="#ff007a" />
          </linearGradient>
          <linearGradient id="rim-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#32DDF4" />
            <stop offset="52%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#FFB547" />
          </linearGradient>
          <linearGradient id="glass-sheen" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity=".12" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity=".04" />
          </linearGradient>
          <filter id="wheel-glow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <circle cx="100" cy="100" r="97" fill="none" stroke="url(#rim-gradient)" strokeWidth=".7" opacity=".5" filter="url(#wheel-glow)" />
        {segments.map((segment, index) => {
          const Icon = segment.icon;
          const [x, y] = polar(68, index * 45);
          const isSelected = selected === segment.id;
          const isCompatible = compatible.includes(segment.id);
          return (
            <g key={segment.id} className="wheel-sector" onClick={() => onSelect(segment.id)} role="button" tabIndex="0"
              aria-label={segment.label} aria-pressed={isSelected}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelect(segment.id);
                }
              }}>
              <motion.path
                d={slicePath(index)}
                fill={isSelected ? 'url(#active-gradient)' : isCompatible ? 'rgba(32, 219, 255, .16)' : 'rgba(18, 22, 30, .95)'}
                stroke={isSelected ? '#ff4b78' : isCompatible ? '#33d9ff' : 'rgba(255,255,255,.09)'}
                strokeWidth={isSelected || isCompatible ? 1.8 : 1}
                filter={isSelected ? 'url(#wheel-glow)' : undefined}
                className={`wheel-sector-path ${isSelected ? 'is-selected' : ''} ${isCompatible ? 'is-compatible' : ''}`}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              />
              <path d={slicePath(index)} fill="url(#glass-sheen)" className="wheel-glass-sheen" pointerEvents="none" />
              <foreignObject x={x - 26} y={y - 23} width="52" height="46" pointerEvents="none">
                <div className={`wheel-label ${isSelected ? 'selected-label' : ''} ${isCompatible ? 'compatible-label' : ''}`}>
                  <Icon size={17} strokeWidth={1.8} />
                  <span>{segment.label}</span>
                </div>
              </foreignObject>
            </g>
          );
        })}
        <circle cx="100" cy="100" r="30" fill="#080a0f" stroke="rgba(255,255,255,.12)" />
      </svg>
    </div>
  );
}
