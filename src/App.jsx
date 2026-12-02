import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';
import CenterDropZone from './components/CenterDropZone.jsx';
import FormatSelector from './components/FormatSelector.jsx';
import HistoryModal from './components/HistoryModal.jsx';
import OrbitMark from './components/OrbitMark.jsx';
import RadialWheel from './components/RadialWheel.jsx';
import ResultModal from './components/ResultModal.jsx';
import { convertFiles, getCompatibleCategories, getFormats } from './services/convert.js';
import { clearConversionBlobs, deleteConversionBlobs, getConversionBlob, saveConversionBlob } from './services/historyStore.js';

const HISTORY_KEY = 'orbit-converter-history';
const readHistory = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(stored) ? stored.slice(0, 10) : [];
  } catch {
    return [];
  }
};
const createHistoryId = () => window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function App() {
  const [files, setFiles] = useState([]);
  const fileInputRef = useRef(null);
  const [category, setCategory] = useState('');
  const [format, setFormat] = useState('');
  const [preset, setPreset] = useState('balanced');
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState(readHistory);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  const file = files[0] || null;
  const compatible = useMemo(() => getCompatibleCategories(file), [file]);
  const formats = useMemo(() => getFormats(category, file), [category, file]);

  useEffect(() => {
    if (formats.length && !formats.includes(format)) setFormat(formats[0]);
  }, [formats, format]);

  useEffect(() => {
    if (!error) return undefined;
    const timeout = window.setTimeout(() => setError(''), 6000);
    return () => window.clearTimeout(timeout);
  }, [error]);

  useEffect(() => () => {
    if (result?.url) URL.revokeObjectURL(result.url);
  }, [result]);

  const setSelectedFiles = (nextFiles) => {
    if (!nextFiles.length) return;
    setFiles(nextFiles);
    setError('');
    setCategory(getCompatibleCategories(nextFiles[0])[0] || '');
  };

  const runConversion = async () => {
    if (!files.length || !category || busy) return;
    setBusy(true);
    setProgress(3);
    setError('');
    try {
      const converted = await convertFiles({ files, category, format, preset, progress: setProgress });
      setProgress(100);
      const url = URL.createObjectURL(converted.blob);
      const imageInputs = ['png', 'jpg', 'jpeg', 'webp'].includes(file.name.split('.').pop()?.toLowerCase() || '');
      const convertsSelection = (category === 'tools' && (format === 'pdf' || format === 'zip'))
        || (imageInputs && ((category === 'pdf' || category === 'image') && format === 'pdf'));
      const convertedFiles = convertsSelection ? files : [file];
      const originalSize = convertedFiles.reduce((total, item) => total + item.size, 0);
      const nextResult = {
        ...converted,
        url,
        originalName: convertedFiles.length > 1 ? `${convertedFiles.length} files` : file.name,
        originalSize,
        compression: category === 'compress',
      };
      setResult(nextResult);
      const historyId = createHistoryId();
      const entry = {
        id: historyId,
        filename: converted.fileName,
        outputName: converted.fileName,
        originalName: convertedFiles.length > 1 ? `${convertedFiles[0].name} + ${convertedFiles.length - 1} more` : file.name,
        source: file.name.split('.').pop()?.toUpperCase() || 'FILE',
        target: converted.fileName.split('.').pop()?.toUpperCase() || 'FILE',
        originalSize,
        convertedSize: converted.blob.size,
        timestamp: Date.now(),
        saved: originalSize - converted.blob.size,
      };
      const nextHistory = [entry, ...history].slice(0, 10);
      try {
        await saveConversionBlob(historyId, converted.blob);
        localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
        setHistory(nextHistory);
      } catch (historyError) {
        await deleteConversionBlobs([historyId]).catch((cleanupError) => console.error('Could not clean up an unsaved conversion.', cleanupError));
        setError(`Conversion completed, but its file could not be saved to local history. ${historyError instanceof Error ? historyError.message : ''}`.trim());
        return;
      }
      const evictedIds = history.slice(9).map((item) => item.id).filter(Boolean);
      if (evictedIds.length) {
        try {
          await deleteConversionBlobs(evictedIds);
        } catch (cleanupError) {
          setError(`History was saved, but older stored files could not be removed. ${cleanupError instanceof Error ? cleanupError.message : ''}`.trim());
        }
      }
    } catch (conversionError) {
      setError(conversionError instanceof Error ? conversionError.message : 'Conversion failed. Please try another file.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const closeResult = () => {
    setResult(null);
    setFiles([]);
    setCategory('');
    setFormat('');
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };
  const convertAnother = () => closeResult();
  const clearSelection = () => {
    setFiles([]);
    setCategory('');
    setFormat('');
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };
  const downloadHistoryEntry = async (entry) => {
    try {
      const saved = await getConversionBlob(entry.id);
      if (!saved?.blob) throw new Error('The saved conversion file is no longer available in this browser.');
      const url = URL.createObjectURL(saved.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = entry.outputName || entry.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (historyError) {
      setError(historyError instanceof Error ? historyError.message : 'Could not download the saved conversion.');
    }
  };
  const deleteHistoryEntry = async (entry) => {
    const nextHistory = history.filter((item) => entry.id ? item.id !== entry.id : item !== entry);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
      setHistory(nextHistory);
    } catch (historyError) {
      setError(`Could not update conversion history. ${historyError instanceof Error ? historyError.message : ''}`.trim());
      return;
    }
    if (entry.id) {
      try {
        await deleteConversionBlobs([entry.id]);
      } catch (historyError) {
        setError(`History entry was removed, but its saved file could not be deleted. ${historyError instanceof Error ? historyError.message : ''}`.trim());
      }
    }
  };
  const clearHistory = async () => {
    try {
      localStorage.setItem(HISTORY_KEY, '[]');
      setHistory([]);
    } catch (historyError) {
      setError(`Could not clear conversion history. ${historyError instanceof Error ? historyError.message : ''}`.trim());
      return;
    }
    try {
      await clearConversionBlobs();
    } catch (historyError) {
      setError(`History was cleared, but saved files could not be removed from this browser. ${historyError instanceof Error ? historyError.message : ''}`.trim());
    }
  };

  return (
    <main className={`app-shell ${category ? 'has-format-sheet' : ''}`}
      onDragEnter={(event) => {
        if (event.dataTransfer.types.includes('Files')) setDragging(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (event.dataTransfer.types.includes('Files')) event.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={(event) => {
        if (event.target === event.currentTarget) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!busy && event.dataTransfer.files.length) setSelectedFiles(Array.from(event.dataTransfer.files));
      }}>
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      {dragging && <div className="drag-overlay" aria-hidden="true"><div><span>DROP FILES TO ADD</span></div></div>}
      <header className="topbar">
        <a className="brand" href="#" aria-label="Orbit home"><span className="brand-mark"><OrbitMark /></span><span className="brand-name">Orbit</span></a>
        <button className="history-nav-button" type="button" onClick={() => setHistoryOpen(true)} aria-label={`History, ${history.length} saved conversions`}>
          <span>History</span><span className="history-nav-separator" aria-hidden="true">·</span><span className="history-nav-count">{history.length}</span>
        </button>
      </header>

      <section className="workspace">
        <div className="intro">
          <h1>Convert any file.<br /><span>Instantly.</span></h1>
          <p className="intro-copy">Drop a file below or pick a format to begin.</p>
        </div>

        <div className="converter-stage">
          <div className="wheel-aura" />
          <RadialWheel selected={category} compatible={compatible} onSelect={(nextCategory) => {
            setCategory(nextCategory);
            setError('');
          }} />
          <CenterDropZone inputRef={fileInputRef} file={file} fileCount={files.length} onFiles={setSelectedFiles} onClear={clearSelection}
            progress={progress} busy={busy} />
        </div>

        <div className="trust-strip" aria-label="Product features">
          <div className="trust-pill"><Zap size={15} /><span>Local &amp; Private</span></div>
          <div className="trust-pill"><ShieldCheck size={15} /><span>Zero Uploads</span></div>
          <div className="trust-pill"><Sparkles size={15} /><span>Full Quality</span></div>
        </div>
        <div className="format-ticker" aria-label="Supported formats">
          {['PDF', 'DOCX', 'XLSX', 'PNG', 'WEBP', 'MP3', 'MP4', 'ZIP'].map((item) => <span className="format-ticker-pill" key={item}>{item}</span>)}
        </div>

        <FormatSelector category={category} format={format} onFormat={setFormat} preset={preset} onPreset={setPreset}
          formats={formats} onConvert={runConversion} disabled={!file || busy || (category === 'tools' && format === 'pdf' && files.length < 2)} />
        {category === 'tools' && format === 'pdf' && <p className="tool-hint">Select multiple PDFs by holding Ctrl / ⌘ while choosing files.</p>}
        {category === 'compress' && file?.name.toLowerCase().endsWith('.pdf') && <p className="tool-hint">PDF compression rasterizes pages, so text will no longer be selectable.</p>}
      </section>

      <AnimatePresence>
        {error && <motion.div className="error-message" role="alert" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
          <AlertCircle size={17} /><span>{error}</span><button type="button" onClick={() => setError('')} aria-label="Dismiss notification"><X size={15} /></button>
        </motion.div>}
      </AnimatePresence>
      <HistoryModal open={historyOpen} entries={history} onClose={() => setHistoryOpen(false)} onDownload={downloadHistoryEntry}
        onDelete={deleteHistoryEntry} onClear={clearHistory} />
      <ResultModal result={result} onClose={closeResult} onAnother={convertAnother} />
    </main>
  );
}
