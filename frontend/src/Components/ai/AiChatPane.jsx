import React, { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faPaperclip,
  faPaperPlane,
  faWandMagicSparkles,
  faFileLines,
  faXmark,
  faCopy,
  faCheck,
  faCloudArrowUp,
  faFilePdf,
  faLightbulb,
} from '@fortawesome/free-solid-svg-icons';
import {
  faThumbsUp,
  faThumbsDown,
} from '@fortawesome/free-regular-svg-icons';
import {
  ACCEPTED_FILE_TYPES,
  formatFileSize,
  getFileExtension,
  isPdfFile,
} from '../../Services/ai/aiService';

const formatTime = (timestamp) => {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const GENERAL_STARTERS = [
  'Explain how RAG (Retrieval-Augmented Generation) works',
  'Summarize the key concepts from my notes',
  'Help me write a clean REST API prompt',
  'Quiz me on JavaScript closures & promises',
];

function AiChatPane({
  messages,
  activeDocument,
  stagedFile,
  isGenerating,
  userAvatar,
  onSendMessage,
  onStageFile,
  onClearStagedFile,
  onOpenDocuments,
}) {
  const [input, setInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [feedback, setFeedback] = useState({});
  const [expandedSource, setExpandedSource] = useState(null);
  const fileInputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isGenerating]);

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && !stagedFile) || isGenerating) return;

    onSendMessage(trimmed || `Please analyze the attached file "${stagedFile.name}".`);
    setInput('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleTextareaChange = (e) => {
    setInput(e.target.value);
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 130)}px`;
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const toggleFeedback = (id, value) => {
    setFeedback((prev) => ({
      ...prev,
      [id]: prev[id] === value ? null : value,
    }));
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) onStageFile(file);
  };

  const starters = activeDocument
    ? [
        `Summarise "${activeDocument.name}" in 5 bullet points`,
        `What are the key takeaways from "${activeDocument.name}"?`,
        `Explain any complex terms in "${activeDocument.name}"`,
        `Create 5 study questions from "${activeDocument.name}"`,
      ]
    : GENERAL_STARTERS;

  return (
    <section
      className="flex flex-col h-full w-full relative bg-[rgba(27,32,38,255)] text-left overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragging(false);
      }}
      onDrop={handleDrop}
    >
      {/* Drag-and-drop overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-30 bg-[rgba(27,32,38,0.92)] border-2 border-dashed border-[rgba(192,52,48,255)] m-3 rounded-2xl flex flex-col items-center justify-center gap-2 pointer-events-none">
          <FontAwesomeIcon icon={faCloudArrowUp} className="text-3xl text-[rgba(192,52,48,255)]" />
          <p className="text-sm font-semibold text-white">Drop file to ask AI about it</p>
          <p className="text-xs text-gray-400">PDF, DOC, DOCX, TXT, MD, CSV, JSON, Images</p>
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center max-w-xl mx-auto text-center py-6">
            <div className="w-14 h-14 rounded-2xl bg-[rgba(192,52,48,0.18)] border border-[rgba(192,52,48,0.4)] flex items-center justify-center mb-4 shadow-lg">
              <FontAwesomeIcon
                icon={faWandMagicSparkles}
                className="text-2xl text-[rgba(192,52,48,255)]"
              />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-white mb-2">
              {activeDocument ? `Ask about ${activeDocument.name}` : 'How can I help you today?'}
            </h3>
            <p className="text-xs sm:text-sm text-gray-400 mb-6 leading-relaxed max-w-md">
              Ask any question, or upload a PDF, Word doc, notes file, or image to explore document-based Q&amp;A.
            </p>

            {/* Quick Prompt Suggestions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full mb-5">
              {starters.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="text-left p-3.5 rounded-xl bg-[rgba(41,45,54,255)] hover:bg-[rgb(56,59,68)] border border-gray-700/70 hover:border-[rgba(192,52,48,0.6)] transition group"
                >
                  <div className="flex items-start gap-2">
                    <FontAwesomeIcon
                      icon={faLightbulb}
                      className="text-[11px] text-[rgba(192,52,48,255)] mt-0.5 flex-shrink-0"
                    />
                    <span className="text-xs text-gray-200 group-hover:text-white leading-snug">
                      {prompt}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {!activeDocument && (
              <button
                type="button"
                onClick={onOpenDocuments}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[rgb(56,59,68)] hover:bg-[rgba(192,52,48,255)] text-xs font-medium text-white transition"
              >
                <FontAwesomeIcon icon={faPaperclip} className="text-xs" />
                <span>Upload a Document to Chat With</span>
              </button>
            )}
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="w-8 h-8 rounded-full bg-[rgba(192,52,48,255)] flex items-center justify-center flex-shrink-0 mt-0.5 shadow">
                      <FontAwesomeIcon icon={faWandMagicSparkles} className="text-white text-xs" />
                    </div>
                  )}

                  <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} max-w-[85%] sm:max-w-[78%]`}>
                    {/* Attached doc badge on user message */}
                    {msg.attachment && (
                      <div className="mb-1.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[rgba(41,45,54,255)] border border-gray-700 text-xs text-gray-200">
                        <FontAwesomeIcon
                          icon={isPdfFile(msg.attachment) ? faFilePdf : faFileLines}
                          className="text-[rgba(192,52,48,255)]"
                        />
                        <span className="max-w-[200px] truncate">{msg.attachment.name}</span>
                        <span className="text-[10px] text-gray-400">
                          {formatFileSize(msg.attachment.size)}
                        </span>
                      </div>
                    )}

                    {/* Message Bubble */}
                    <div
                      className={`rounded-2xl px-4 py-3 text-[13px] leading-relaxed whitespace-pre-wrap break-words shadow-sm ${
                        isUser
                          ? 'bg-[rgba(192,52,48,255)] text-white rounded-tr-sm'
                          : 'bg-[rgba(41,45,54,255)] text-gray-100 border border-gray-700/60 rounded-tl-sm'
                      }`}
                    >
                      {msg.content}
                    </div>

                    {/* RAG Source Citations */}
                    {!isUser && Array.isArray(msg.sources) && msg.sources.length > 0 && (
                      <div className="mt-2 w-full">
                        <div className="flex flex-wrap gap-1.5">
                          {msg.sources.map((src) => {
                            const key = `${msg.id}_${src.sourceNumber}`;
                            const isOpen = expandedSource === key;
                            const pct =
                              typeof src.score === 'number'
                                ? `${Math.round(src.score * 100)}%`
                                : null;
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setExpandedSource(isOpen ? null : key)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium border transition ${
                                  isOpen
                                    ? 'bg-[rgba(192,52,48,0.2)] border-[rgba(192,52,48,0.7)] text-white'
                                    : 'bg-[rgba(41,45,54,255)] border-gray-700 text-gray-300 hover:border-gray-500 hover:text-white'
                                }`}
                                title="Click to preview retrieved passage"
                              >
                                <span className="font-semibold text-[rgba(255,120,115,1)]">
                                  [{src.sourceNumber}]
                                </span>
                                <span className="max-w-[140px] truncate">{src.fileName}</span>
                                <span className="text-gray-400">p.{src.pageNumber}</span>
                                {pct && <span className="text-green-400">{pct}</span>}
                              </button>
                            );
                          })}
                        </div>

                        {msg.sources.map((src) => {
                          const key = `${msg.id}_${src.sourceNumber}`;
                          if (expandedSource !== key) return null;
                          return (
                            <div
                              key={`${key}_preview`}
                              className="mt-1.5 p-2.5 rounded-xl bg-[rgba(29,34,41,255)] border border-gray-700/70 text-[11px] text-gray-300 leading-relaxed"
                            >
                              <p className="text-[10px] font-semibold text-gray-400 mb-1">
                                Source {src.sourceNumber} · {src.fileName} (Page {src.pageNumber}, Chunk #{src.chunkIndex})
                              </p>
                              <p className="whitespace-pre-wrap break-words">{src.snippet}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Meta + Action Bar */}
                    <div className="flex items-center gap-3 mt-1.5 px-1">
                      <span className="text-[10px] text-gray-500">{formatTime(msg.timestamp)}</span>
                      {!isUser && (
                        <div className="flex items-center gap-2 text-gray-400">
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            className="hover:text-white transition"
                            title="Copy response"
                            aria-label="Copy response"
                          >
                            <FontAwesomeIcon
                              icon={copiedId === msg.id ? faCheck : faCopy}
                              className={`text-[11px] ${copiedId === msg.id ? 'text-green-400' : ''}`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFeedback(msg.id, 'like')}
                            className={`hover:text-white transition ${
                              feedback[msg.id] === 'like' ? 'text-green-400' : ''
                            }`}
                            title="Helpful"
                            aria-label="Mark helpful"
                          >
                            <FontAwesomeIcon icon={faThumbsUp} className="text-[11px]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFeedback(msg.id, 'dislike')}
                            className={`hover:text-white transition ${
                              feedback[msg.id] === 'dislike' ? 'text-red-400' : ''
                            }`}
                            title="Not helpful"
                            aria-label="Mark not helpful"
                          >
                            <FontAwesomeIcon icon={faThumbsDown} className="text-[11px]" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {isUser && userAvatar && (
                    <img
                      src={userAvatar}
                      alt="You"
                      className="w-8 h-8 rounded-full object-cover flex-shrink-0 mt-0.5 border border-gray-600"
                    />
                  )}
                </div>
              );
            })}

            {isGenerating && (
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-[rgba(192,52,48,255)] flex items-center justify-center flex-shrink-0 shadow">
                  <FontAwesomeIcon icon={faWandMagicSparkles} className="text-white text-xs" />
                </div>
                <div className="bg-[rgba(41,45,54,255)] border border-gray-700/60 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:-0.3s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:-0.15s]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce" />
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Bottom Composer */}
      <div className="px-3 sm:px-6 pt-2 pb-16 md:pb-4 bg-[rgba(27,32,38,255)] border-t border-gray-700/50 flex-shrink-0">
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
          {/* Staged file preview chip */}
          {stagedFile && (
            <div className="mb-2 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[rgba(41,45,54,255)] border border-[rgba(192,52,48,0.5)]">
              <div className="flex items-center gap-2 min-w-0">
                <FontAwesomeIcon
                  icon={isPdfFile(stagedFile) ? faFilePdf : faFileLines}
                  className="text-[rgba(192,52,48,255)] text-sm flex-shrink-0"
                />
                <span className="text-xs font-medium text-white truncate">{stagedFile.name}</span>
                <span className="text-[10px] text-gray-400 flex-shrink-0">
                  {getFileExtension(stagedFile.name)} • {formatFileSize(stagedFile.size)}
                </span>
              </div>
              <button
                type="button"
                onClick={onClearStagedFile}
                className="text-gray-400 hover:text-white p-1 rounded transition flex-shrink-0"
                aria-label="Remove staged file"
              >
                <FontAwesomeIcon icon={faXmark} className="text-xs" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2 bg-[rgba(41,45,54,255)] border border-gray-700/80 focus-within:border-[rgba(192,52,48,0.85)] rounded-2xl p-2 shadow-lg transition">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-9 h-9 rounded-xl bg-[rgb(56,59,68)] hover:bg-[rgba(192,52,48,255)] text-gray-200 hover:text-white flex items-center justify-center flex-shrink-0 transition"
              title="Attach a document (PDF, DOC, TXT, MD, CSV, Image)"
              aria-label="Attach document"
            >
              <FontAwesomeIcon icon={faPaperclip} className="text-sm" />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_FILE_TYPES}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onStageFile(file);
                e.target.value = '';
              }}
              className="hidden"
            />

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={handleTextareaChange}
              onKeyDown={handleKeyDown}
              placeholder={
                activeDocument
                  ? `Ask a question about ${activeDocument.name}...`
                  : 'Ask anything, or attach a document...'
              }
              className="flex-1 bg-transparent text-sm text-white placeholder-gray-400 resize-none outline-none py-1.5 px-1 max-h-[130px] leading-snug"
            />

            <button
              type="submit"
              disabled={(!input.trim() && !stagedFile) || isGenerating}
              className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition ${
                (input.trim() || stagedFile) && !isGenerating
                  ? 'bg-[rgba(192,52,48,255)] hover:bg-[#a82c28] text-white shadow cursor-pointer'
                  : 'bg-[rgb(56,59,68)] text-gray-500 cursor-not-allowed'
              }`}
              title="Send message"
              aria-label="Send message"
            >
              <FontAwesomeIcon icon={faPaperPlane} className="text-xs" />
            </button>
          </div>
          <p className="text-[10px] text-gray-500 text-center mt-2">
            Answers are grounded in your uploaded documents via Gemini Embeddings + MongoDB Atlas Vector Search.
          </p>
        </form>
      </div>
    </section>
  );
}

export default AiChatPane;
