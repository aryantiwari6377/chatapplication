import React, { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faWandMagicSparkles,
  faFileLines,
  faBars,
  faXmark,
  faEye,
  faEyeSlash,
} from '@fortawesome/free-solid-svg-icons';
import Navbar from '../Components/Navbar';
import AiSidebar from '../Components/ai/AiSidebar';
import AiDocumentPane from '../Components/ai/AiDocumentPane';
import AiChatPane from '../Components/ai/AiChatPane';
import {
  AI_MODELS,
  askAiAssistant,
  isImageFile,
  isPdfFile,
  isTextReadableFile,
} from '../Services/ai/aiService';
import {
  fetchAiDocuments,
  isExtractableDocument,
  processAiDocument,
  uploadAiDocument,
} from '../Services/ai/uploadAiDocument';

const STORAGE_KEY = 'ai_assistant_conversations_v1';
const MAX_TEXT_PREVIEW_LENGTH = 50000;

const createId = (prefix) =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

const createEmptyConversation = () => {
  const now = Date.now();
  return {
    id: createId('conv'),
    title: 'New Conversation',
    createdAt: now,
    updatedAt: now,
    document: null,
    messages: [],
  };
};

function loadInitialConversations() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createEmptyConversation()];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createEmptyConversation()];
    }
    return parsed;
  } catch {
    return [createEmptyConversation()];
  }
}

function serializeConversations(conversations) {
  return conversations.map((conv) => ({
    ...conv,
    document: conv.document
      ? {
          id: conv.document.id,
          name: conv.document.name,
          size: conv.document.size,
          type: conv.document.type,
          textContent: conv.document.textContent || null,
          isTruncated: Boolean(conv.document.isTruncated),
          // blob: URLs cannot persist across page refreshes, but S3 publicUrl can
          previewUrl: conv.document.publicUrl || null,
          s3Key: conv.document.s3Key || null,
          publicUrl: conv.document.publicUrl || null,
          status: conv.document.status || null,
          requiresReupload:
            !conv.document.publicUrl &&
            (isPdfFile(conv.document) || isImageFile(conv.document)),
        }
      : null,
  }));
}

function AiAssistantPage() {
  const userAvatar = useSelector((state) => state.profile.profileUrl);

  const initialConversationsRef = useRef(null);
  if (initialConversationsRef.current === null) {
    initialConversationsRef.current = loadInitialConversations();
  }

  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [conversations, setConversations] = useState(() => initialConversationsRef.current);
  const [activeConversationId, setActiveConversationId] = useState(
    () => initialConversationsRef.current[0]?.id
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedModel, setSelectedModel] = useState('gemini');
  const [showDocPane, setShowDocPane] = useState(false);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [stagedFile, setStagedFile] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  // Documents previously uploaded to S3+MongoDB — persistent across sessions
  const [dbDocuments, setDbDocuments] = useState([]);

  // Load saved documents from MongoDB on first render
  useEffect(() => {
    fetchAiDocuments()
      .then((docs) => setDbDocuments(docs))
      .catch((err) => console.warn('[AI] Could not load saved documents:', err.message));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(serializeConversations(conversations))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [conversations]);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) || conversations[0];

  // Build unique document library:
  // 1. Documents attached to any conversation this session (local/blob)
  // 2. Documents loaded from MongoDB (persistent S3 uploads)
  const documentLibrary = [];
  const seenDocKeys = new Set();

  // Session documents first
  conversations.forEach((conv) => {
    if (!conv.document) return;
    const key = conv.document.s3Key || `${conv.document.name}_${conv.document.size}`;
    if (!seenDocKeys.has(key)) {
      seenDocKeys.add(key);
      documentLibrary.push(conv.document);
    }
  });

  // Then MongoDB-persisted documents (not already listed above)
  dbDocuments.forEach((doc) => {
    const key = doc.s3Key || `${doc.fileName}_${doc.fileSize}`;
    if (!seenDocKeys.has(key)) {
      seenDocKeys.add(key);
      // Normalize DB shape to match the pane's expected shape
      documentLibrary.push({
        id:          doc.id || doc._id,
        name:        doc.fileName || doc.name,
        size:        doc.fileSize ?? doc.size,
        type:        doc.fileType || doc.type,
        previewUrl:  doc.publicUrl,
        textContent: null,
        isTruncated: false,
        requiresReupload: false,
        s3Key:       doc.s3Key,
        publicUrl:   doc.publicUrl,
        status:      doc.status,
      });
    }
  });

  const attachDocumentToActive = async (fileOrRecord, openPane = true) => {
    // AiDocumentPane passes a pre-built record after S3 upload.
    // If it's a raw File (from chat pane paperclip / drag-drop), upload to S3 + MongoDB first.
    const isPreBuilt =
      fileOrRecord && typeof fileOrRecord === 'object' && 'publicUrl' in fileOrRecord;

    let docRecord;
    if (isPreBuilt) {
      docRecord = fileOrRecord;
    } else {
      const savedDoc = await uploadAiDocument(fileOrRecord);
      let finalStatus = savedDoc.status;

      if (isExtractableDocument(fileOrRecord)) {
        const processed = await processAiDocument(savedDoc.id);
        finalStatus = processed?.document?.status || 'ready';
      }

      let textContent = null;
      let isTruncated = false;
      if (isTextReadableFile(fileOrRecord)) {
        try {
          const text = await fileOrRecord.text();
          if (text.length > MAX_TEXT_PREVIEW_LENGTH) {
            textContent = text.slice(0, MAX_TEXT_PREVIEW_LENGTH);
            isTruncated = true;
          } else {
            textContent = text;
          }
        } catch {
          textContent = null;
        }
      }
      docRecord = {
        id: savedDoc.id,
        name: savedDoc.fileName,
        size: savedDoc.fileSize,
        type: savedDoc.fileType,
        previewUrl: savedDoc.publicUrl,
        textContent,
        isTruncated,
        requiresReupload: false,
        s3Key: savedDoc.s3Key,
        publicUrl: savedDoc.publicUrl,
        status: finalStatus,
      };
    }

    // Add uploaded S3 doc to the persistent library (normalized to DB shape)
    setDbDocuments((prev) => {
      const alreadyIn = prev.some((d) => d.s3Key === docRecord.s3Key);
      if (alreadyIn) return prev;
      return [
        {
          id: docRecord.id,
          fileName: docRecord.name,
          fileSize: docRecord.size,
          fileType: docRecord.type,
          s3Key: docRecord.s3Key,
          publicUrl: docRecord.publicUrl,
          status: docRecord.status,
        },
        ...prev,
      ];
    });

    setConversations((prev) =>
      prev.map((conv) => {
        if (conv.id !== activeConversation?.id) return conv;
        const shouldRename = conv.title === 'New Conversation' && conv.messages.length === 0;
        return {
          ...conv,
          title: shouldRename ? docRecord.name.replace(/\.[^/.]+$/, '') : conv.title,
          updatedAt: Date.now(),
          document: docRecord,
        };
      })
    );

    if (openPane) setShowDocPane(true);
    return docRecord;
  };

  const handleSelectExistingDocument = (doc) => {
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === activeConversation?.id
          ? { ...conv, document: doc, updatedAt: Date.now() }
          : conv
      )
    );
    setShowDocPane(true);
  };

  const handleRemoveDocument = (docId) => {
    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === activeConversation?.id && conv.document?.id === docId
          ? { ...conv, document: null, updatedAt: Date.now() }
          : conv
      )
    );
  };

  const handleNewConversation = () => {
    const fresh = createEmptyConversation();
    setConversations((prev) => [fresh, ...prev]);
    setActiveConversationId(fresh.id);
    setStagedFile(null);
    setShowMobileHistory(false);
  };

  const handleSelectConversation = (id) => {
    setActiveConversationId(id);
    setStagedFile(null);
    setShowMobileHistory(false);
  };

  const handleDeleteConversation = (id) => {
    const remaining = conversations.filter((c) => c.id !== id);
    if (remaining.length === 0) {
      const fresh = createEmptyConversation();
      setConversations([fresh]);
      setActiveConversationId(fresh.id);
      return;
    }
    setConversations(remaining);
    if (activeConversationId === id) {
      setActiveConversationId(remaining[0].id);
    }
  };

  const handleSendMessage = async (questionText) => {
    if (!activeConversation || isGenerating) return;
    const convId = activeConversation.id;

    let docForTurn = activeConversation.document;
    let attachmentMeta = null;

    if (stagedFile) {
      const fileToAttach = stagedFile;
      setStagedFile(null);
      try {
        docForTurn = await attachDocumentToActive(fileToAttach, true);
        attachmentMeta = {
          name: docForTurn.name,
          size: docForTurn.size,
          type: docForTurn.type,
        };
      } catch (err) {
        const msg =
          err?.response?.data?.message ||
          err.message ||
          'Failed to upload document to S3. Please try again.';
        setStagedFile(fileToAttach);
        setConversations((prev) =>
          prev.map((conv) =>
            conv.id === convId
              ? {
                  ...conv,
                  updatedAt: Date.now(),
                  messages: [
                    ...conv.messages,
                    {
                      id: createId('msg'),
                      role: 'assistant',
                      content: `Upload failed: ${msg}`,
                      timestamp: Date.now(),
                    },
                  ],
                }
              : conv
          )
        );
        return;
      }
    }

    const userMessage = {
      id: createId('msg'),
      role: 'user',
      content: questionText,
      timestamp: Date.now(),
      attachment: attachmentMeta,
    };

    const nextTitle =
      activeConversation.messages.length === 0 &&
      activeConversation.title === 'New Conversation'
        ? questionText.slice(0, 38) + (questionText.length > 38 ? '...' : '')
        : activeConversation.title;

    setConversations((prev) =>
      prev.map((conv) =>
        conv.id === convId
          ? {
              ...conv,
              title: nextTitle,
              updatedAt: Date.now(),
              messages: [...conv.messages, userMessage],
            }
          : conv
      )
    );

    setIsGenerating(true);
    try {
      const result = await askAiAssistant({
        question: questionText,
        model: selectedModel,
        activeDocument: docForTurn,
        history: [...activeConversation.messages, userMessage],
      });

      const assistantMessage = {
        id: createId('msg'),
        role: 'assistant',
        content: result.answer,
        sources: result.sources || [],
        mode: result.mode || 'general',
        timestamp: Date.now(),
      };

      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === convId
            ? {
                ...conv,
                updatedAt: Date.now(),
                messages: [...conv.messages, assistantMessage],
              }
            : conv
        )
      );
    } catch (err) {
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        'Something went wrong while generating an answer. Please try again.';
      const errorMessage = {
        id: createId('msg'),
        role: 'assistant',
        content: errMsg,
        timestamp: Date.now(),
      };

      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === convId
            ? {
                ...conv,
                updatedAt: Date.now(),
                messages: [...conv.messages, errorMessage],
              }
            : conv
        )
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="bg-[rgba(27,32,38,255)] text-white text-sm h-screen overflow-hidden flex md:flex-row text-left">
      {/* ── App Sidebar Container ── */}
      <div
        className={`relative flex-shrink-0 transition-all duration-200 ${
          isSidebarExpanded ? 'md:w-[220px]' : 'md:w-[72px]'
        }`}
      >
        <Navbar
          isSidebarExpanded={isSidebarExpanded}
          setisSidebarExpanded={setIsSidebarExpanded}
        />
      </div>

      {/* ── AI Workspace Main Container ── */}
      <div className="flex-1 min-w-0 h-screen flex md:border-l-2 md:border-[rgb(85,95,94)] relative overflow-hidden">
        {/* Desktop AI Conversation History Column */}
        <div className="hidden lg:block w-[250px] xl:w-[270px] flex-shrink-0 h-full">
          <AiSidebar
            conversations={conversations}
            activeConversationId={activeConversation?.id}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onSelectConversation={handleSelectConversation}
            onNewConversation={handleNewConversation}
            onDeleteConversation={handleDeleteConversation}
          />
        </div>

        {/* Mobile / Tablet Slide-over AI History Drawer */}
        {showMobileHistory && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/60"
              onClick={() => setShowMobileHistory(false)}
            />
            <div className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-2xl">
              <AiSidebar
                conversations={conversations}
                activeConversationId={activeConversation?.id}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onSelectConversation={handleSelectConversation}
                onNewConversation={handleNewConversation}
                onDeleteConversation={handleDeleteConversation}
                onCloseMobile={() => setShowMobileHistory(false)}
              />
            </div>
          </div>
        )}

        {/* Right Side: Header + Context Banner + Split Body */}
        <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
          {/* Top Bar */}
          <header className="flex items-center justify-between gap-2 px-3 sm:px-5 py-3 bg-[rgba(41,45,54,255)] border-b border-gray-700/60 flex-shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowMobileHistory(true)}
                className="lg:hidden w-8 h-8 rounded-lg bg-[rgb(56,59,68)] hover:bg-[rgba(192,52,48,255)] flex items-center justify-center text-white flex-shrink-0 transition"
                aria-label="Open conversations"
              >
                <FontAwesomeIcon icon={faBars} className="text-xs" />
              </button>

              <div className="w-9 h-9 rounded-full bg-[rgba(192,52,48,255)] flex items-center justify-center flex-shrink-0 shadow">
                <FontAwesomeIcon icon={faWandMagicSparkles} className="text-white text-sm" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-bold text-white truncate">
                    AI Assistant
                  </h1>
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-green-500/15 border border-green-500/30 text-[10px] font-semibold text-green-300">
                    RAG Live
                  </span>
                </div>
                <p className="text-[11px] text-green-400 truncate">
                  {activeConversation?.document
                    ? 'Document mode ready'
                    : 'Ask anything or attach a doc'}
                </p>
              </div>
            </div>

            {/* Model Selector Pills (like reference image) */}
            <div className="hidden xl:flex items-center gap-1 bg-[rgba(27,32,38,255)] p-1 rounded-xl border border-gray-700/70">
              {AI_MODELS.map((model) => {
                const isSelected = selectedModel === model.id;
                return (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => setSelectedModel(model.id)}
                    title={model.subtitle}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                      isSelected
                        ? 'bg-[rgb(56,59,68)] text-white shadow'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    {model.label}
                  </button>
                );
              })}
            </div>

            {/* Right Toggle: Documents */}
            <button
              type="button"
              onClick={() => setShowDocPane((prev) => !prev)}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition flex-shrink-0 ${
                showDocPane
                  ? 'bg-[rgba(192,52,48,255)] border-[rgba(192,52,48,255)] text-white shadow'
                  : 'bg-[rgb(56,59,68)] hover:bg-[rgb(70,74,85)] border-gray-600/70 text-gray-100'
              }`}
              title={showDocPane ? 'Hide documents panel' : 'Open documents panel'}
            >
              <FontAwesomeIcon
                icon={showDocPane ? faXmark : faFileLines}
                className="text-xs"
              />
              <span className="hidden sm:inline">Documents</span>
              {activeConversation?.document && !showDocPane && (
                <span className="w-2 h-2 rounded-full bg-[rgba(192,52,48,255)]" />
              )}
            </button>
          </header>

          {/* Compact model switcher row for smaller screens */}
          <div className="xl:hidden flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[rgba(33,37,45,255)] border-b border-gray-700/50 flex-shrink-0">
            {AI_MODELS.map((model) => {
              const isSelected = selectedModel === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => setSelectedModel(model.id)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-medium transition ${
                    isSelected
                      ? 'bg-[rgb(56,59,68)] text-white shadow'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {model.label}
                </button>
              );
            })}
          </div>

          {/* Slim Context Banner when a document is attached */}
          {activeConversation?.document && (
            <div className="flex items-center justify-center gap-2 px-4 py-1.5 bg-[rgba(56,59,68,0.55)] border-b border-gray-700/50 text-xs flex-shrink-0">
              <FontAwesomeIcon
                icon={faFileLines}
                className="text-[rgba(192,52,48,255)] text-[11px]"
              />
              <span className="text-gray-200 truncate max-w-[60vw]">
                Ask me about{' '}
                <strong className="text-white">{activeConversation.document.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => setShowDocPane((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[rgba(255,120,115,1)] hover:text-white font-semibold underline underline-offset-2 transition flex-shrink-0"
              >
                <FontAwesomeIcon
                  icon={showDocPane ? faEyeSlash : faEye}
                  className="text-[10px]"
                />
                <span>{showDocPane ? 'Hide Doc' : 'View Doc'}</span>
              </button>
            </div>
          )}

          {/* Split Body: Document Viewer + Chat */}
          <div className="flex-1 min-h-0 flex relative overflow-hidden">
            {/* Document Preview / Library Pane */}
            {showDocPane && (
              <div className="w-full md:w-[46%] lg:w-[45%] xl:w-[48%] h-full flex-shrink-0 z-10 md:z-0">
                <AiDocumentPane
                  activeDocument={activeConversation?.document}
                  documents={documentLibrary}
                  onUploadFile={(file) => attachDocumentToActive(file, true)}
                  onSelectDocument={handleSelectExistingDocument}
                  onRemoveDocument={handleRemoveDocument}
                  onQuickAction={(prompt) => handleSendMessage(prompt)}
                  onClose={() => setShowDocPane(false)}
                />
              </div>
            )}

            {/* Chat Pane (hidden on narrow mobile when doc pane is open to avoid cramping) */}
            <div
              className={`${
                showDocPane ? 'hidden md:flex' : 'flex'
              } flex-1 min-w-0 h-full`}
            >
              <AiChatPane
                messages={activeConversation?.messages || []}
                activeDocument={activeConversation?.document}
                stagedFile={stagedFile}
                isGenerating={isGenerating}
                userAvatar={userAvatar}
                onSendMessage={handleSendMessage}
                onStageFile={(file) => setStagedFile(file)}
                onClearStagedFile={() => setStagedFile(null)}
                onOpenDocuments={() => setShowDocPane(true)}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AiAssistantPage;
