/**
 * processAiDocument.js
 *
 * POST /api/ai/documents/:id/process
 * Optional JSON body: { chunkSize?: 1000, chunkOverlap?: 150 }
 *
 * Runs Step 1 (Extract text from S3 PDF) + Step 2 (Split into overlapping chunks)
 * and persists the chunks in the `documentchunks` collection.
 * No embeddings yet — this prepares clean, cited chunks ready for Phase 3.
 */

import mongoose from 'mongoose';
import AiDocument from '../../models/aidocumentmodel.js';
import DocumentChunk from '../../models/documentchunkmodel.js';
import { extractDocumentPagesFromS3 } from '../../util/rag/pdfExtractor.js';
import { chunkPages } from '../../util/rag/textChunker.js';
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  generateEmbeddingsBatch,
} from '../../util/rag/embeddings.js';

const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 150;
const MAX_EXTRACTED_TEXT_CHARS = 2_000_000; // stay well below MongoDB's 16 MB doc limit

export const processAiDocument = async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: 'Invalid document ID.' });
  }

  let doc;
  try {
    doc = await AiDocument.findOne({ _id: id, userId });
    if (!doc) {
      return res.status(404).json({ message: 'Document not found.' });
    }

    // Parse & clamp optional chunk settings so you can experiment in Postman
    const rawSize = Number(req.body?.chunkSize);
    const rawOverlap = Number(req.body?.chunkOverlap);
    const chunkSize =
      Number.isFinite(rawSize) && rawSize > 0
        ? Math.min(4000, Math.max(100, Math.floor(rawSize)))
        : DEFAULT_CHUNK_SIZE;
    const chunkOverlap =
      Number.isFinite(rawOverlap) && rawOverlap >= 0
        ? Math.min(chunkSize - 1, Math.floor(rawOverlap))
        : Math.min(DEFAULT_CHUNK_OVERLAP, Math.floor(chunkSize * 0.2));

    // Mark document as processing
    doc.status = 'processing';
    doc.errorMessage = null;
    await doc.save();

    // ── Step 1: Download from S3 & extract cleaned text page-by-page ─────────
    const { totalPages, pages } = await extractDocumentPagesFromS3({
      s3Key: doc.s3Key,
      fileType: doc.fileType,
      fileName: doc.fileName,
    });

    const fullText = pages
      .map((p) => p.text)
      .filter(Boolean)
      .join('\n\n');

    if (fullText.trim().length < 20) {
      const err = new Error(
        'No selectable text found in this document (if it is a scanned PDF, OCR is required).'
      );
      err.statusCode = 400;
      throw err;
    }

    // ── Step 2: Split page text into overlapping chunks ──────────────────────
    const chunks = chunkPages(pages, { chunkSize, chunkOverlap });

    if (chunks.length === 0) {
      const err = new Error('Document produced zero text chunks.');
      err.statusCode = 400;
      throw err;
    }

    // ── Step 3: Generate vector embeddings for every chunk ───────────────────
    const chunkTexts = chunks.map((chunk) => chunk.text);
    const vectors = await generateEmbeddingsBatch(chunkTexts, {
      taskType: 'RETRIEVAL_DOCUMENT',
      title: doc.fileName,
    });

    // ── Step 4: Save chunks + vectors idempotently (safe to re-process) ──────
    await DocumentChunk.deleteMany({ documentId: doc._id, userId });

    const chunkDocs = chunks.map((chunk, idx) => ({
      documentId: doc._id,
      userId,
      fileName: doc.fileName,
      pageNumber: chunk.pageNumber,
      chunkIndex: chunk.chunkIndex,
      text: chunk.text,
      charCount: chunk.charCount,
      embedding: vectors[idx],
      embeddingModel: EMBEDDING_MODEL,
      embeddingDimensions: vectors[idx].length,
    }));

    await DocumentChunk.insertMany(chunkDocs);

    // Update parent AiDocument metadata
    doc.status = 'ready';
    doc.extractedText = fullText.slice(0, MAX_EXTRACTED_TEXT_CHARS);
    doc.errorMessage = null;
    await doc.save();

    console.log(
      `[RAG] Processed "${doc.fileName}" → ${totalPages} page(s), ${chunks.length} chunk(s), ${vectors.length} embedding(s) (${EMBEDDING_MODEL}, dim=${EMBEDDING_DIMENSIONS})`
    );

    return res.status(200).json({
      message: 'Document extracted, chunked, and embedded successfully.',
      document: {
        id: doc._id,
        fileName: doc.fileName,
        fileType: doc.fileType,
        s3Key: doc.s3Key,
        status: doc.status,
        totalPages,
        totalChars: fullText.length,
        totalChunks: chunks.length,
        embeddedChunks: vectors.length,
        embeddingModel: EMBEDDING_MODEL,
        embeddingDimensions: vectors[0]?.length || EMBEDDING_DIMENSIONS,
        chunkSize,
        chunkOverlap,
      },
      previewChunks: chunks.slice(0, 3).map((c, idx) => ({
        ...c,
        embeddingDimensions: vectors[idx]?.length || 0,
      })),
    });
  } catch (error) {
    console.error('[RAG] processAiDocument error:', error);

    if (doc) {
      doc.status = 'error';
      doc.errorMessage = error.message || 'Failed to process document.';
      await doc.save().catch(() => {});
    }

    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      message: error.message || 'Could not process document.',
    });
  }
};
