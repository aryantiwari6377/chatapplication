import React, { useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCloudArrowUp,
  faFilePdf,
  faFileLines,
  faFileImage,
  faXmark,
  faRotate,
  faTrashCan,
  faWandMagicSparkles,
  faBookOpen,
  faPenNib,
  faCheckCircle,
} from '@fortawesome/free-solid-svg-icons';
import {
  ACCEPTED_FILE_TYPES,
  formatFileSize,
  getFileExtension,
  isImageFile,
  isPdfFile,
} from '../../Services/ai/aiService';
import {
  isExtractableDocument,
  processAiDocument,
  uploadAiDocument,
} from '../../Services/ai/uploadAiDocument';

function getFileIcon(doc) {
  if (isPdfFile(doc)) return faFilePdf;
  if (isImageFile(doc)) return faFileImage;
  return faFileLines;
}

function AiDocumentPane({
  activeDocument,
  documents,
  onUploadFile,
  onSelectDocument,
  onRemoveDocument,
  onQuickAction,
  onClose,
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  // S3 upload + RAG indexing state
  const [uploadProgress, setUploadProgress] = useState(null); // null = idle, 0-100 = uploading
  const [uploadStage, setUploadStage]       = useState('');   // status label during upload/index
  const [uploadError, setUploadError]       = useState('');
  const [uploadDone, setUploadDone]         = useState(false);

  // Wraps the parent's onUploadFile with S3 upload + progress tracking + RAG indexing
  const handleFiles = async (fileList) => {
    const file = fileList?.[0];
    if (!file) return;

    setUploadError('');
    setUploadDone(false);
    setUploadProgress(0);
    setUploadStage('Uploading to S3…');

    try {
      // Step 1: Upload to S3 and save metadata to MongoDB
      const savedDoc = await uploadAiDocument(file, (pct) => setUploadProgress(pct));

      let finalStatus = savedDoc.status;

      // Step 2: Automatically extract text, split into chunks, and generate embeddings
      if (isExtractableDocument(file)) {
        setUploadProgress(100);
        setUploadStage('Extracting text, chunking & generating embeddings…');
        try {
          const processed = await processAiDocument(savedDoc.id);
          finalStatus = processed?.document?.status || 'ready';
        } catch (procErr) {
          const procMsg =
            procErr?.response?.data?.message ||
            procErr.message ||
            'Uploaded to S3, but indexing failed.';
          setUploadError(procMsg);
          finalStatus = 'error';
        }
      }

      setUploadProgress(100);
      setUploadDone(true);
      setUploadStage(
        finalStatus === 'ready'
          ? 'Ready for RAG Q&A!'
          : finalStatus === 'error'
          ? 'Saved to S3 (indexing failed).'
          : 'Uploaded to S3.'
      );

      // Build a local document record for the AI pane preview
      const docRecord = {
        id:         savedDoc.id,
        name:       savedDoc.fileName,
        size:       savedDoc.fileSize,
        type:       savedDoc.fileType,
        previewUrl: savedDoc.publicUrl,
        textContent: null,
        isTruncated: false,
        requiresReupload: false,
        s3Key:      savedDoc.s3Key,
        publicUrl:  savedDoc.publicUrl,
        status:     finalStatus,
      };

      // Hand off to parent (AiAssistantPage) which attaches it to the conversation
      onUploadFile(docRecord);

      // Clear progress bar after a short pause
      setTimeout(() => {
        setUploadProgress(null);
        setUploadDone(false);
        setUploadStage('');
      }, 2500);
    } catch (err) {
      console.error('[AI Upload]', err);
      const msg = err?.response?.data?.message || err.message || 'Upload failed. Please try again.';
      setUploadError(msg);
      setUploadProgress(null);
      setUploadStage('');
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer?.files);
  };

  const isUploading = uploadProgress !== null && !uploadDone;

  return (
    <section className="flex flex-col h-full w-full bg-[rgba(29,34,41,255)] border-r border-gray-700/60 text-left overflow-hidden">
      {/* Pane Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-[rgba(41,45,54,255)] border-b border-gray-700/60 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <FontAwesomeIcon
            icon={activeDocument ? getFileIcon(activeDocument) : faFileLines}
            className="text-[rgba(192,52,48,255)] text-sm flex-shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {activeDocument ? activeDocument.name : 'Documents'}
            </p>
            <p className="text-[10px] text-gray-400 truncate">
              {activeDocument
                ? `${getFileExtension(activeDocument.name)} • ${formatFileSize(activeDocument.size)}`
                : 'Upload a file to preview & ask questions'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-[rgb(56,59,68)] hover:bg-[rgba(192,52,48,255)] text-[11px] font-medium text-white transition flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            title={activeDocument ? 'Upload another document' : 'Upload document'}
            disabled={isUploading}
          >
            <FontAwesomeIcon icon={activeDocument ? faRotate : faCloudArrowUp} className="text-[10px]" />
            <span className="hidden sm:inline">
              {isUploading ? `${uploadProgress}%` : activeDocument ? 'Replace' : 'Upload'}
            </span>
          </button>
          {activeDocument && (
            <button
              type="button"
              onClick={() => onRemoveDocument(activeDocument.id)}
              className="w-7 h-7 rounded-lg bg-[rgba(41,45,54,255)] hover:bg-red-600/30 border border-gray-700 text-gray-300 hover:text-red-400 transition flex items-center justify-center"
              title="Detach document from this conversation"
              aria-label="Detach document"
            >
              <FontAwesomeIcon icon={faTrashCan} className="text-[11px]" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-[rgba(41,45,54,255)] hover:bg-[rgb(56,59,68)] text-gray-300 hover:text-white transition flex items-center justify-center"
            title="Hide document viewer"
            aria-label="Hide document viewer"
          >
            <FontAwesomeIcon icon={faXmark} className="text-xs" />
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_FILE_TYPES}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>

      {/* ── Upload progress bar ───────────────────────────────────────── */}
      {uploadProgress !== null && (
        <div className="px-4 py-2 bg-[rgba(27,32,38,255)] border-b border-gray-700/60 flex-shrink-0">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-gray-300">
              {uploadStage || (uploadDone ? 'Upload complete!' : 'Uploading to S3…')}
            </span>
            <span className="text-[11px] text-gray-400">{uploadProgress}%</span>
          </div>
          <div className="w-full h-1.5 bg-gray-700 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-200 ${uploadDone ? 'bg-green-500' : 'bg-[rgba(192,52,48,255)]'}`}
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
          {uploadDone && (
            <p className="text-[10px] text-green-400 mt-1 flex items-center gap-1">
              <FontAwesomeIcon icon={faCheckCircle} />
              {uploadStage || 'Saved to S3 and MongoDB.'}
            </p>
          )}
        </div>
      )}

      {/* ── Upload error ─────────────────────────────────────────────── */}
      {uploadError && (
        <div className="px-4 py-2 bg-red-900/30 border-b border-red-700/50 flex-shrink-0 flex items-center justify-between gap-2">
          <p className="text-[11px] text-red-400 flex-1">{uploadError}</p>
          <button
            type="button"
            onClick={() => setUploadError('')}
            className="text-red-400 hover:text-white"
          >
            <FontAwesomeIcon icon={faXmark} className="text-xs" />
          </button>
        </div>
      )}

      {/* Body */}
      <div
        className="flex-1 relative overflow-hidden flex flex-col"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {isDragging && (
          <div className="absolute inset-0 z-20 bg-[rgba(27,32,38,0.92)] border-2 border-dashed border-[rgba(192,52,48,255)] rounded-lg m-3 flex flex-col items-center justify-center gap-2 pointer-events-none">
            <FontAwesomeIcon icon={faCloudArrowUp} className="text-3xl text-[rgba(192,52,48,255)]" />
            <p className="text-sm font-semibold text-white">Drop document to attach &amp; preview</p>
            <p className="text-xs text-gray-400">PDF, DOC, DOCX, TXT, MD, CSV, JSON, Images</p>
          </div>
        )}

        {activeDocument ? (
          <>
            {/* Live Document Preview */}
            <div className="flex-1 overflow-auto p-3 sm:p-4">
              {isPdfFile(activeDocument) && activeDocument.previewUrl ? (
                <iframe
                  src={activeDocument.previewUrl}
                  title={activeDocument.name}
                  className="w-full h-full min-h-[380px] rounded-xl border border-gray-700/70 bg-white"
                />
              ) : isImageFile(activeDocument) && activeDocument.previewUrl ? (
                <div className="w-full h-full flex items-center justify-center bg-[rgba(27,32,38,255)] rounded-xl border border-gray-700/70 p-4">
                  <img
                    src={activeDocument.previewUrl}
                    alt={activeDocument.name}
                    className="max-h-full max-w-full object-contain rounded-lg shadow-lg"
                  />
                </div>
              ) : activeDocument.textContent ? (
                <div className="w-full min-h-full bg-[rgba(41,45,54,255)] border border-gray-700/70 rounded-xl p-4 sm:p-5 shadow-inner">
                  <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-gray-200">
                    {activeDocument.textContent}
                  </pre>
                  {activeDocument.isTruncated && (
                    <p className="mt-4 pt-3 border-t border-gray-700 text-[11px] text-amber-400">
                      Preview trimmed for display. The full file will be processed once your AI backend is connected.
                    </p>
                  )}
                </div>
              ) : (
                <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center p-6 bg-[rgba(41,45,54,255)] border border-gray-700/70 rounded-xl">
                  <div className="w-16 h-16 rounded-2xl bg-[rgb(56,59,68)] flex items-center justify-center mb-4">
                    <FontAwesomeIcon
                      icon={getFileIcon(activeDocument)}
                      className="text-3xl text-[rgba(192,52,48,255)]"
                    />
                  </div>
                  <p className="text-sm font-semibold text-white max-w-xs break-all">
                    {activeDocument.name}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    {getFileExtension(activeDocument.name)} • {formatFileSize(activeDocument.size)}
                  </p>
                  <p className="text-xs text-gray-400 mt-4 max-w-xs leading-relaxed">
                    {activeDocument.requiresReupload
                      ? 'This file was saved from an earlier session. Re-upload it to restore the live preview.'
                      : 'Binary document attached! Inline preview for Word/Office files will work once your backend text extractor is connected.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="mt-5 px-4 py-2 rounded-full bg-[rgba(192,52,48,255)] hover:bg-[#a82c28] text-white text-xs font-semibold transition"
                  >
                    {activeDocument.requiresReupload ? 'Re-upload File' : 'Upload Another File'}
                  </button>
                </div>
              )}
            </div>

            {/* Floating Quick Action Chips (inspired by reference image) */}
            <div className="px-4 pt-3 pb-20 md:pb-3 bg-[rgba(41,45,54,255)] border-t border-gray-700/60 flex items-center justify-center gap-2 flex-wrap flex-shrink-0">
              <button
                type="button"
                onClick={() =>
                  onQuickAction(`Explain the main ideas in "${activeDocument.name}" in simple terms.`)
                }
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[rgb(56,59,68)] hover:bg-[rgba(192,52,48,255)] border border-gray-600/60 text-xs font-medium text-white shadow transition"
              >
                <FontAwesomeIcon icon={faBookOpen} className="text-[10px]" />
                <span>Explain</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onQuickAction(`Summarise "${activeDocument.name}" into key bullet points.`)
                }
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[rgb(56,59,68)] hover:bg-[rgba(192,52,48,255)] border border-gray-600/60 text-xs font-medium text-white shadow transition"
              >
                <FontAwesomeIcon icon={faWandMagicSparkles} className="text-[10px]" />
                <span>Summarise</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onQuickAction(`Rewrite the key section of "${activeDocument.name}" more clearly.`)
                }
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[rgb(56,59,68)] hover:bg-[rgba(192,52,48,255)] border border-gray-600/60 text-xs font-medium text-white shadow transition"
              >
                <FontAwesomeIcon icon={faPenNib} className="text-[10px]" />
                <span>Rewrite</span>
              </button>
            </div>
          </>
        ) : (
          /* Empty State: Dropzone + Session Document Library */
          <div className="flex-1 overflow-y-auto p-5 pb-24 md:pb-5 flex flex-col gap-5">
            <div
              onClick={() => !isUploading && inputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-center transition group ${
                isUploading
                  ? 'border-[rgba(192,52,48,0.5)] bg-[rgba(41,45,54,0.5)] cursor-not-allowed opacity-70'
                  : 'border-gray-600/80 hover:border-[rgba(192,52,48,0.85)] bg-[rgba(41,45,54,0.7)] hover:bg-[rgba(41,45,54,1)] cursor-pointer'
              }`}
            >
              <div className="w-14 h-14 rounded-2xl bg-[rgb(56,59,68)] group-hover:bg-[rgba(192,52,48,0.2)] flex items-center justify-center mb-4 transition">
                <FontAwesomeIcon
                  icon={isUploading ? faRotate : faCloudArrowUp}
                  className={`text-2xl text-[rgba(192,52,48,255)] ${isUploading ? 'animate-spin' : ''}`}
                />
              </div>
              <h3 className="text-sm font-bold text-white mb-1">
                {isUploading ? 'Uploading…' : 'Upload a document to chat with'}
              </h3>
              <p className="text-xs text-gray-400 max-w-xs mb-4 leading-relaxed">
                {isUploading
                  ? `${uploadProgress}% — uploading directly to S3`
                  : 'Drag & drop a file here, or click to browse. PDFs, text files, and images preview right here side-by-side.'}
              </p>
              {!isUploading && (
                <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[rgba(192,52,48,255)] text-white text-xs font-semibold shadow">
                  Choose File
                </span>
              )}
              <p className="text-[10px] text-gray-500 mt-3">
                Supports PDF, DOC, DOCX, TXT, MD, CSV, JSON • Max 50 MB
              </p>
            </div>

            {documents.length > 0 && (
              <div>
                <p className="text-[10px] font-bold tracking-widest text-gray-400 uppercase mb-2.5 px-1">
                  Uploaded Documents ({documents.length})
                </p>
                <div className="space-y-2">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      onClick={() => onSelectDocument(doc)}
                      className="flex items-center gap-3 p-3 rounded-xl bg-[rgba(41,45,54,255)] hover:bg-[rgb(56,59,68)] border border-gray-700/60 cursor-pointer transition"
                    >
                      <div className="w-9 h-9 rounded-lg bg-[rgba(27,32,38,255)] flex items-center justify-center flex-shrink-0">
                        <FontAwesomeIcon
                          icon={getFileIcon(doc)}
                          className="text-[rgba(192,52,48,255)] text-sm"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-white truncate">{doc.name}</p>
                        <p className="text-[10px] text-gray-400">
                          {getFileExtension(doc.name)} • {formatFileSize(doc.size)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default AiDocumentPane;
