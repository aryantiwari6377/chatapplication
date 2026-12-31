import mongoose from 'mongoose';

/**
 * DocumentChunk
 * Stores extracted, cleaned, and split text chunks for an AiDocument.
 *
 * Why a separate collection instead of an array inside AiDocument?
 *  - Avoids MongoDB's 16 MB document size limit on large PDFs
 *  - Keeps AiDocument list queries fast and lightweight
 *  - Lets Phase 3 attach `embedding: [Number]` per chunk for vector search
 */
const documentChunkSchema = new mongoose.Schema({
  documentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AiDocument',
    required: true,
    index: true,
  },

  // Stored on every chunk so multi-tenant queries can always filter by user
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'useraccounts',
    required: true,
    index: true,
  },

  fileName: { type: String, required: true },

  // 1-based page number from the source PDF (used for citations in RAG answers)
  pageNumber: { type: Number, required: true },

  // 0-based sequential index across the entire document
  chunkIndex: { type: Number, required: true },

  text: { type: String, required: true },

  charCount: { type: Number, required: true },

  // Phase 3: Vector embedding stored for MongoDB Atlas Vector Search
  embedding: { type: [Number], default: undefined },
  embeddingModel: { type: String, default: undefined },
  embeddingDimensions: { type: Number, default: undefined },

  createdAt: { type: Date, default: Date.now },
});

// Guarantees no duplicate chunk indexes for the same document
documentChunkSchema.index({ documentId: 1, chunkIndex: 1 }, { unique: true });

export default mongoose.model('DocumentChunk', documentChunkSchema);
