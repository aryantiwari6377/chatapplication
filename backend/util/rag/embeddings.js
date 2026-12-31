/**
 * embeddings.js
 *
 * Step 3 of the RAG pipeline: Generate vector embeddings with Gemini.
 *
 * Uses the same GEMINI_API_KEY you already have in backend/.env.
 * Default model: `gemini-embedding-001` at 768 dimensions (compact, fast,
 * and well suited for MongoDB Atlas Vector Search).
 *
 * Important:
 *  - Document chunks use taskType: "RETRIEVAL_DOCUMENT"
 *  - User questions  use taskType: "RETRIEVAL_QUERY"
 *  - BOTH must use the exact same model and `outputDimensionality`, and that
 *    number must match `numDimensions` in your MongoDB Atlas Vector Search index.
 */

import { GoogleGenAI } from '@google/genai';
import 'dotenv/config';

export const EMBEDDING_MODEL =
  process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001';

export const EMBEDDING_DIMENSIONS =
  Number(process.env.EMBEDDING_DIMENSIONS) || 768;

let _client = null;
function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing in backend/.env');
  }
  if (!_client) {
    _client = new GoogleGenAI({ apiKey });
  }
  return _client;
}

/**
 * Generates an embedding vector for a single text string (e.g. a user question).
 *
 * @param {string} text
 * @param {object} [options]
 * @param {'RETRIEVAL_QUERY'|'RETRIEVAL_DOCUMENT'} [options.taskType='RETRIEVAL_QUERY']
 * @returns {Promise<number[]>}
 */
export async function generateEmbedding(text, { taskType = 'RETRIEVAL_QUERY' } = {}) {
  const cleanText = String(text || '').trim();
  if (!cleanText) {
    throw new Error('Cannot generate embedding for empty text.');
  }

  const ai = getClient();
  const response = await ai.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: cleanText,
    config: {
      taskType,
      outputDimensionality: EMBEDDING_DIMENSIONS,
    },
  });

  const values = response?.embeddings?.[0]?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('Gemini returned an empty embedding vector.');
  }

  return values;
}

/**
 * Generates embeddings for many document chunks in batches.
 *
 * @param {string[]} texts
 * @param {object} [options]
 * @param {'RETRIEVAL_DOCUMENT'|'RETRIEVAL_QUERY'} [options.taskType='RETRIEVAL_DOCUMENT']
 * @param {number} [options.batchSize=20]
 * @param {string} [options.title]
 * @returns {Promise<number[][]>}
 */
export async function generateEmbeddingsBatch(
  texts,
  { taskType = 'RETRIEVAL_DOCUMENT', batchSize = 20, title } = {}
) {
  if (!Array.isArray(texts) || texts.length === 0) return [];

  const ai = getClient();
  const allVectors = [];

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize).map((t) => String(t || '').trim());

    const config = {
      taskType,
      outputDimensionality: EMBEDDING_DIMENSIONS,
    };
    if (taskType === 'RETRIEVAL_DOCUMENT' && title) {
      config.title = title;
    }

    const response = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: batch,
      config,
    });

    const embeddings = response?.embeddings;
    if (!Array.isArray(embeddings) || embeddings.length !== batch.length) {
      throw new Error(
        `Embedding count mismatch for batch starting at index ${i} (expected ${batch.length}, got ${embeddings?.length || 0}).`
      );
    }

    for (const item of embeddings) {
      if (!Array.isArray(item?.values) || item.values.length === 0) {
        throw new Error(`Received empty embedding vector in batch starting at index ${i}.`);
      }
      allVectors.push(item.values);
    }
  }

  return allVectors;
}
