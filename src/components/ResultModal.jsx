import { AnimatePresence, motion } from 'framer-motion';
import { Check, Download, RefreshCw, X } from 'lucide-react';

const readableSize = (size) => size < 1024 * 1024 ? `${(size / 1024).toFixed(1)} KB` : `${(size / 1024 / 1024).toFixed(2)} MB`;

export default function ResultModal({ result, onClose, onAnother }) {
  return (
    <AnimatePresence>
      {result && (
        <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.section className="result-modal" role="dialog" aria-modal="true" aria-labelledby="result-title"
            initial={{ opacity: 0, y: 18, scale: .96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: .98 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }} onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={onClose} aria-label="Close dialog"><X size={17} /></button>
            <div className="success-mark"><Check size={26} strokeWidth={2.6} /></div>
            <h2 id="result-title">Conversion complete</h2>
            <div className="file-comparison">
              <div><small>ORIGINAL</small><strong title={result.originalName}>{result.originalName}</strong><span>{readableSize(result.originalSize)}</span></div>
              <div className="comparison-arrow"><RefreshCw size={15} /></div>
              <div><small>CONVERTED</small><strong title={result.fileName}>{result.fileName}</strong><span>{readableSize(result.blob.size)}</span></div>
            </div>
            {result.originalSize > 0 && <div className={`saved-badge ${result.blob.size <= result.originalSize ? '' : 'not-smaller'}`}>
              <span>{readableSize(result.originalSize)} → {readableSize(result.blob.size)}</span>
              <span>{result.blob.size <= result.originalSize ? `Saved ${Math.round((1 - result.blob.size / result.originalSize) * 100)}%` : `${Math.round((result.blob.size / result.originalSize - 1) * 100)}% larger`}</span>
            </div>}
            <a className="download-button" href={result.url} download={result.fileName}><Download size={17} /> Download file</a>
            <button className="another-button" onClick={onAnother}>Convert another format</button>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
