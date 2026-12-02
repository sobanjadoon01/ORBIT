import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Clock3, Download, Trash2, X } from 'lucide-react';

const readableSize = (size) => {
  if (!Number.isFinite(size) || size < 0) return '—';
  return size < 1024 * 1024 ? `${(size / 1024).toFixed(1)} KB` : `${(size / 1024 / 1024).toFixed(2)} MB`;
};

function savedLabel(entry) {
  if (!Number.isFinite(entry.originalSize) || !Number.isFinite(entry.convertedSize) || entry.originalSize <= 0) {
    return 'Size details unavailable';
  }
  const saved = Math.round((1 - entry.convertedSize / entry.originalSize) * 100);
  return saved >= 0 ? `Saved ${saved}%` : `${Math.abs(saved)}% larger`;
}

export default function HistoryModal({ open, entries, onClose, onDownload, onDelete, onClear }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="history-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.section
            className="history-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="history-title"
            initial={{ opacity: 0, y: 16, scale: .98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: .98 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="history-header">
              <div className="history-heading">
                <span className="history-icon"><Clock3 size={17} /></span>
                <div>
                  <h2 id="history-title">Conversion history</h2>
                  <p>Saved on this device</p>
                </div>
              </div>
              <div className="history-actions">
                <button className="clear-history-button" onClick={onClear} disabled={!entries.length}>Clear all history</button>
                <button className="history-close" onClick={onClose} aria-label="Close history"><X size={18} /></button>
              </div>
            </header>

            <div className="history-list">
              {entries.length === 0 ? (
                <p className="history-empty">Your conversions will appear here.</p>
              ) : entries.map((entry, index) => {
                const originalName = entry.originalName || entry.filename || 'Converted file';
                const outputName = entry.outputName || entry.filename || 'Converted file';
                const canDownload = Boolean(entry.id);
                const timestamp = Number.isFinite(entry.timestamp) ? entry.timestamp : 0;
                return (
                  <article className="history-item" key={entry.id || `${entry.timestamp}-${index}`}>
                    <div className="history-item-details">
                      <strong className="history-filename" title={originalName}>{originalName}</strong>
                      <span className="history-formats">{entry.source || 'FILE'} <b>→</b> {entry.target || 'FILE'}</span>
                      <span className="history-sizes">
                        {readableSize(entry.originalSize)} → {readableSize(entry.convertedSize)}
                        <b className={entry.originalSize > 0 && entry.convertedSize > entry.originalSize ? 'history-larger' : ''}>{savedLabel(entry)}</b>
                      </span>
                      <time dateTime={new Date(timestamp).toISOString()}>
                        {new Date(timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                      </time>
                    </div>
                    <div className="history-item-actions">
                      <button
                        className="history-download"
                        onClick={() => onDownload(entry)}
                        disabled={!canDownload}
                        aria-label={`Download again ${outputName}`}
                        title={canDownload ? 'Download again' : 'This older conversion has no saved file'}
                      >
                        <Download size={15} /><span>Download again</span>
                      </button>
                      <button className="history-delete" onClick={() => onDelete(entry)} aria-label={`Delete ${originalName}`} title="Delete conversion">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
