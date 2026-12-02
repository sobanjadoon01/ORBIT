import { motion } from 'framer-motion';
import { FileUp, LoaderCircle, X } from 'lucide-react';

export default function CenterDropZone({ inputRef, file, fileCount = 1, onFiles, onClear, progress = 0, busy = false }) {
  const acceptFile = (files) => {
    if (files?.length && !busy) onFiles(Array.from(files));
  };
  return (
    <div className="drop-zone-wrap">
      <motion.div
        className={`drop-zone ${file ? 'has-file' : ''} ${busy ? 'is-busy' : ''}`}
        style={{ transformOrigin: 'center' }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          acceptFile(event.dataTransfer.files);
        }}
        animate={{ scale: file ? 1.12 : 1 }}
        whileHover={file ? undefined : { scale: 1.05 }}
        whileTap={file ? undefined : { scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 360, damping: 22 }}
      >
        <input id="file-picker" ref={inputRef} type="file" multiple onChange={(event) => {
          acceptFile(event.target.files);
          event.currentTarget.value = '';
        }} />
        {busy && (
          <svg className="progress-ring" viewBox="0 0 100 100" aria-label={`Processing ${progress}%`}>
            <circle cx="50" cy="50" r="46" />
            <circle className="progress-value" cx="50" cy="50" r="46" style={{ strokeDashoffset: `${289 - (289 * progress) / 100}px` }} />
          </svg>
        )}
        {file && !busy && <button className="clear-file" onClick={(event) => { event.stopPropagation(); onClear(); }} aria-label="Remove file"><X size={14} /></button>}
        <label htmlFor="file-picker" className="drop-content">
          <span className="drop-icon">{busy ? <LoaderCircle className="spin" size={23} /> : <FileUp size={23} />}</span>
          <strong>{busy ? `${Math.round(progress)}%` : file ? (fileCount > 1 ? `${fileCount} files selected` : file.name) : <><span className="drop-copy-desktop">Drop a file</span><span className="drop-copy-mobile">Tap to upload</span></>}</strong>
          <span className="drop-detail">{busy ? 'Working locally in your browser' : file ? (fileCount > 1 ? 'PDF merge / ZIP batch' : `${file.size >= 1048576 ? `${(file.size / 1048576).toFixed(2)} MB` : `${(file.size / 1024).toFixed(1)} KB`} · ${(file.name.split('.').pop() || 'FILE').toUpperCase()}`) : 'or click to browse'}</span>
        </label>
      </motion.div>
    </div>
  );
}
