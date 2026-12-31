import axiosInstance from '../axiosInstance';

/**
 * AI Assistant Service
 * --------------------
 * Calls POST /api/ai/ask which performs:
 *   1. Embed the user's question (Gemini)
 *   2. Retrieve top-K relevant chunks (MongoDB Atlas Vector Search)
 *   3. Send retrieved context + question + recent history to Gemini
 *   4. Return `{ answer, sources, mode, model }`
 */

export const AI_MODELS = [
  { id: 'gemini', label: 'Gemini', subtitle: 'Fast & multimodal' },
  { id: 'gpt-4', label: 'GPT-4', subtitle: 'General reasoning' },
  { id: 'claude', label: 'Claude', subtitle: 'Long documents' },
];

export const ACCEPTED_FILE_TYPES =
  '.pdf,.doc,.docx,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp';

export const formatFileSize = (bytes = 0) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const getFileExtension = (fileName = '') => {
  const parts = fileName.split('.');
  return parts.length > 1 ? parts.pop().toUpperCase() : 'FILE';
};

export const isTextReadableFile = (file) => {
  if (!file) return false;
  const ext = getFileExtension(file.name).toLowerCase();
  const textExts = ['txt', 'md', 'csv', 'json', 'js', 'py', 'html', 'css', 'xml', 'log'];
  return file.type?.startsWith('text/') || file.type === 'application/json' || textExts.includes(ext);
};

export const isPdfFile = (file) => {
  if (!file) return false;
  return file.type === 'application/pdf' || getFileExtension(file.name).toLowerCase() === 'pdf';
};

export const isImageFile = (file) => {
  if (!file) return false;
  return file.type?.startsWith('image/') || ['PNG', 'JPG', 'JPEG', 'WEBP'].includes(getFileExtension(file.name));
};

const isValidMongoId = (id) =>
  typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);

/**
 * Calls the backend RAG endpoint to answer a question using uploaded documents.
 *
 * @returns {Promise<{ answer: string, sources: object[], mode: string, model: string }>}
 */
export async function askAiAssistant({ question, model, activeDocument, history = [] }) {
  const payload = {
    question: question.trim(),
    model,
    history: history.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    })),
  };

  if (isValidMongoId(activeDocument?.id)) {
    payload.documentId = activeDocument.id;
  }

  const { data } = await axiosInstance.post('/ai/ask', payload);
  return {
    answer: data.answer || 'No answer was returned.',
    sources: Array.isArray(data.sources) ? data.sources : [],
    mode: data.mode || 'general',
    model: data.model || model,
  };
}
