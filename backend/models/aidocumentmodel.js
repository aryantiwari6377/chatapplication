import mongoose from 'mongoose';

/**
 * AiDocument
 * Stores metadata for documents uploaded to S3 for use with the AI Assistant.
 *
 * S3 key format:  ai-docs/<userId>/<uuid>.<ext>
 * This prefix ("ai-docs/") distinguishes AI documents from chat attachments
 * ("chat-uploads/") in the same bucket so they can be managed independently
 * (e.g. separate lifecycle rules, IAM policies, or vector-search pipelines).
 */
const aiDocumentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'useraccounts',
    required: true,
    index: true,
  },

  // Original file name as the user uploaded it
  fileName: { type: String, required: true },

  // MIME type — e.g. 'application/pdf', 'text/plain'
  fileType: { type: String, required: true },

  // File size in bytes
  fileSize: { type: Number, required: true },

  // S3 object key — used to generate fresh presigned GET URLs or delete the file
  s3Key: { type: String, required: true, unique: true },

  // Public (or presigned) URL — set at upload time, used for preview
  publicUrl: { type: String, required: true },

  // Processing status — updated as the RAG pipeline runs
  // 'uploaded'   → file is in S3, metadata saved, nothing else done yet
  // 'processing' → text extraction / chunking in progress
  // 'ready'      → embeddings stored, document is queryable
  // 'error'      → pipeline failed
  status: {
    type: String,
    enum: ['uploaded', 'processing', 'ready', 'error'],
    default: 'uploaded',
  },

  // Optional: extracted plain text (populated by your RAG pipeline — Phase 2+)
  extractedText: { type: String, default: null },

  // Optional: error message if status === 'error'
  errorMessage: { type: String, default: null },

  uploadedAt: { type: Date, default: Date.now },
});

export default mongoose.model('AiDocument', aiDocumentSchema);
