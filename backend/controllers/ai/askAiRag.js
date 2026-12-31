/**
 * askAiRag.js
 *
 * POST /api/ai/ask
 * Body: { question, documentId?, history?, model?, topK? }
 *
 * Steps 5 & 6 of the RAG pipeline:
 *  1. Embed the user's question (`RETRIEVAL_QUERY`).
 *  2. Retrieve the top-K most relevant chunks via MongoDB Atlas Vector Search.
 *  3. Inject the retrieved chunks (+ short chat history) into a grounded prompt.
 *  4. Send to Gemini LLM and return `{ answer, sources, mode, model }`.
 *
 * If no `documentId` is supplied and the user has no matching indexed chunks,
 * falls back cleanly to general Gemini Q&A (mode: "general").
 */

import mongoose from 'mongoose';
import { GoogleGenAI } from '@google/genai';
import 'dotenv/config';
import AiDocument from '../../models/aidocumentmodel.js';
import DocumentChunk from '../../models/documentchunkmodel.js';
import { generateEmbedding } from '../../util/rag/embeddings.js';
import {
  ATLAS_VECTOR_INDEX_NAME,
  retrieveRelevantChunks,
} from '../../util/rag/vectorRetriever.js';

const DEFAULT_GEMINI_MODEL =
  process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

let _aiClient = null;
function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing in backend/.env');
  }
  if (!_aiClient) {
    _aiClient = new GoogleGenAI({ apiKey });
  }
  return _aiClient;
}

function formatHistory(history = []) {
  if (!Array.isArray(history) || history.length === 0) return '';

  // Keep only the last 6 messages to stay concise and focused
  const recent = history
    .slice(-6)
    .filter((m) => m && typeof m.content === 'string' && m.content.trim());

  if (recent.length === 0) return '';

  return recent
    .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.content.trim()}`)
    .join('\n');
}

function buildRagPrompt({ question, chunks, history }) {
  const contextBlock = chunks
    .map(
      (chunk, idx) =>
        `[Source ${idx + 1} | File: ${chunk.fileName} | Page: ${chunk.pageNumber} | Score: ${(
          chunk.score || 0
        ).toFixed(3)}]\n${chunk.text}`
    )
    .join('\n\n---\n\n');

  const historyBlock = formatHistory(history);

  return [
    'You are a helpful, accurate document Q&A assistant.',
    'Answer the user question using ONLY the context sources provided below.',
    'Rules:',
    '- If the answer is not present in the provided context, say clearly that you could not find that information in the uploaded document(s). Do not invent facts.',
    '- Cite supporting sources inline using the format [Source N] (for example: [Source 1]).',
    '- Be concise, clear, and well-structured.',
    '',
    'CONTEXT:',
    contextBlock,
    historyBlock ? `\nRECENT CONVERSATION:\n${historyBlock}` : '',
    `\nUSER QUESTION:\n${question.trim()}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildGeneralPrompt({ question, history }) {
  const historyBlock = formatHistory(history);
  if (!historyBlock) return question.trim();
  return [
    'You are a helpful AI assistant. Respond clearly and concisely.',
    '',
    'RECENT CONVERSATION:',
    historyBlock,
    '',
    `USER QUESTION:\n${question.trim()}`,
  ].join('\n');
}

export const askAiRag = async (req, res) => {
  try {
    const userId = req.user.id;
    const { question, documentId, history, topK = 5 } = req.body || {};

    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid question.',
      });
    }

    const cleanQuestion = question.trim();
    let validDocumentId = null;

    // If a specific document is selected, verify ownership & readiness
    if (documentId) {
      if (!mongoose.Types.ObjectId.isValid(documentId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid documentId.',
        });
      }

      const doc = await AiDocument.findOne({ _id: documentId, userId })
        .select('fileName status errorMessage')
        .lean();

      if (!doc) {
        return res.status(404).json({
          success: false,
          message: 'Selected document was not found.',
        });
      }

      if (doc.status !== 'ready') {
        return res.status(400).json({
          success: false,
          message:
            doc.status === 'error'
              ? `Document "${doc.fileName}" failed processing: ${doc.errorMessage || 'Unknown error'}`
              : `Document "${doc.fileName}" is not indexed yet (status: ${doc.status}). Please run processing first.`,
        });
      }

      const embeddedCount = await DocumentChunk.countDocuments({
        documentId: doc._id,
        userId,
        embedding: { $exists: true, $ne: [] },
      });

      if (embeddedCount === 0) {
        return res.status(400).json({
          success: false,
          message: `Document "${doc.fileName}" has chunks without embeddings. Re-process it via POST /api/ai/documents/${doc._id}/process to generate vectors.`,
        });
      }

      validDocumentId = String(doc._id);
    }

    // Check whether this user has any embedded chunks to search at all
    const hasEmbeddedDocs = validDocumentId
      ? true
      : (await DocumentChunk.countDocuments({
          userId,
          embedding: { $exists: true, $ne: [] },
        })) > 0;

    let retrievedChunks = [];
    let mode = 'general';

    if (hasEmbeddedDocs) {
      // Step 5a: Embed the question with RETRIEVAL_QUERY taskType
      const queryVector = await generateEmbedding(cleanQuestion, {
        taskType: 'RETRIEVAL_QUERY',
      });

      // Step 5b: Search MongoDB Atlas Vector Search
      try {
        retrievedChunks = await retrieveRelevantChunks({
          queryVector,
          userId,
          documentId: validDocumentId,
          topK,
        });
      } catch (searchErr) {
        console.error('[RAG] Atlas Vector Search error:', searchErr.message);
        const isCustomIndexDiag =
          searchErr.codeName === 'SearchIndexMissing' ||
          searchErr.codeName === 'SearchIndexNotReady';
        const isIndexMissing =
          !isCustomIndexDiag &&
          (searchErr.message?.toLowerCase().includes('index') ||
            searchErr.codeName === 'SearchNotEnabled');
        return res.status(500).json({
          success: false,
          message: isCustomIndexDiag
            ? searchErr.message
            : isIndexMissing
            ? `MongoDB Atlas Vector Search index "${ATLAS_VECTOR_INDEX_NAME}" is missing or not ready on the "documentchunks" collection.`
            : `Vector search failed: ${searchErr.message}`,
        });
      }

      if (retrievedChunks.length > 0) {
        mode = 'rag';
      }
    }

    // If user explicitly targeted a doc but vector search returned 0 hits
    if (validDocumentId && retrievedChunks.length === 0) {
      return res.status(200).json({
        success: true,
        mode: 'rag',
        model: DEFAULT_GEMINI_MODEL,
        answer:
          'I could not find any relevant passages in the selected document for that question.',
        sources: [],
      });
    }

    // Step 6: Build prompt (grounded RAG or general fallback) & call Gemini
    const prompt =
      mode === 'rag'
        ? buildRagPrompt({ question: cleanQuestion, chunks: retrievedChunks, history })
        : buildGeneralPrompt({ question: cleanQuestion, history });

    const ai = getAiClient();
    const llmResponse = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: prompt,
    });

    const answer = llmResponse?.text || 'No answer was generated.';

    const sources = retrievedChunks.map((chunk, idx) => ({
      sourceNumber: idx + 1,
      documentId: chunk.documentId,
      fileName: chunk.fileName,
      pageNumber: chunk.pageNumber,
      chunkIndex: chunk.chunkIndex,
      score: Number((chunk.score || 0).toFixed(4)),
      snippet:
        chunk.text.length > 260 ? `${chunk.text.slice(0, 260).trim()}...` : chunk.text,
    }));

    return res.status(200).json({
      success: true,
      mode,
      model: DEFAULT_GEMINI_MODEL,
      answer,
      sources,
    });
  } catch (error) {
    console.error('[RAG] askAiRag error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Unable to generate an answer.',
    });
  }
};
