/**
 * AI Assistant Service (UI Preview Stub)
 * --------------------------------------
 * When you are ready to connect a real AI / RAG backend, replace the mock
 * implementation inside `askAiAssistant` with an API call using `axiosInstance`,
 * for example:
 *
 *   const res = await axiosInstance.post('/ai/ask', {
 *     question,
 *     model,
 *     documentName: activeDocument?.name,
 *     history,
 *   });
 *   return res.data.answer;
 *
 * And replace `uploadAiDocument` with a multipart FormData upload to your
 * backend (which parses PDF/DOCX/TXT, chunks it, generates embeddings, etc.).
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

/**
 * Placeholder response generator for UI prototyping.
 * Replace this body with your real backend call once built.
 */
export async function askAiAssistant({ question, model, activeDocument }) {
  await new Promise((resolve) => setTimeout(resolve, 650));

  const modelLabel = AI_MODELS.find((m) => m.id === model)?.label || 'AI';
  const docContextLine = activeDocument
    ? `\n\nAttached document detected: "${activeDocument.name}" (${getFileExtension(activeDocument.name)}, ${formatFileSize(activeDocument.size)}). Once your backend extracts and indexes this file, answers will cite passages directly from it.`
    : '\n\nTip: Upload a PDF, TXT, MD, CSV, or image using the paperclip button or the Documents panel to preview side-by-side Document Q&A.';

  return `[UI Preview — ${modelLabel} not connected yet]\n\nYou asked: "${question.trim()}"${docContextLine}\n\nTo make this live, replace askAiAssistant() inside src/Services/ai/aiService.js with a call to your backend AI / RAG endpoint.`;
}
