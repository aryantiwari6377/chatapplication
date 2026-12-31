/**
 * vectorRetriever.js
 *
 * Step 5 of the RAG pipeline: Retrieve the most relevant chunks from
 * MongoDB Atlas Vector Search (`$vectorSearch`).
 *
 * Required MongoDB Atlas Search Index (create once in Atlas UI):
 *   Database:   chatapplication
 *   Collection: documentchunks
 *   Index name: vector_index  (or set ATLAS_VECTOR_INDEX_NAME in .env)
 *   Definition:
 *   {
 *     "fields": [
 *       {
 *         "type": "vector",
 *         "path": "embedding",
 *         "numDimensions": 768,
 *         "similarity": "cosine"
 *       },
 *       { "type": "filter", "path": "userId" },
 *       { "type": "filter", "path": "documentId" }
 *     ]
 *   }
 */

import mongoose from 'mongoose';
import DocumentChunk from '../../models/documentchunkmodel.js';

export const ATLAS_VECTOR_INDEX_NAME =
  process.env.ATLAS_VECTOR_INDEX_NAME || 'vector_index';

/**
 * Runs a cosine-similarity vector search filtered strictly to the current user
 * (and optionally a single active document).
 *
 * @param {object} params
 * @param {number[]} params.queryVector
 * @param {string} params.userId
 * @param {string} [params.documentId]
 * @param {number} [params.topK=5]
 * @param {number} [params.minScore=0]
 * @returns {Promise<Array<object>>}
 */
export async function retrieveRelevantChunks({
  queryVector,
  userId,
  documentId,
  topK = 5,
  minScore = 0,
}) {
  if (!Array.isArray(queryVector) || queryVector.length === 0) {
    throw new Error('queryVector must be a non-empty number array.');
  }

  const limit = Math.min(15, Math.max(1, Number(topK) || 5));

  // Pre-filter inside $vectorSearch for security (user isolation) and speed
  const filter = {
    userId: new mongoose.Types.ObjectId(userId),
  };

  if (documentId && mongoose.Types.ObjectId.isValid(documentId)) {
    filter.documentId = new mongoose.Types.ObjectId(documentId);
  }

  const pipeline = [
    {
      $vectorSearch: {
        index: ATLAS_VECTOR_INDEX_NAME,
        path: 'embedding',
        queryVector,
        numCandidates: Math.max(limit * 10, 50),
        limit,
        filter,
      },
    },
    {
      $project: {
        _id: 1,
        documentId: 1,
        fileName: 1,
        pageNumber: 1,
        chunkIndex: 1,
        text: 1,
        charCount: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ];

  const results = await DocumentChunk.aggregate(pipeline);

  if (results.length === 0) {
    // Log diagnostics so missing/building/mismatched Atlas Vector Search indexes
    // are immediately obvious instead of silently returning 0 chunks.
    try {
      const indexes = await DocumentChunk.collection.listSearchIndexes().toArray();
      const target = indexes.find((idx) => idx.name === ATLAS_VECTOR_INDEX_NAME);
      const dbName = DocumentChunk.db.name;
      const colName = DocumentChunk.collection.name;

      console.warn('[RAG] $vectorSearch returned 0 results:', {
        dbName,
        colName,
        expectedIndex: ATLAS_VECTOR_INDEX_NAME,
        queryVectorLength: queryVector.length,
        filter: {
          userId: String(filter.userId),
          documentId: filter.documentId ? String(filter.documentId) : undefined,
        },
        availableSearchIndexes: indexes.map((i) => ({
          name: i.name,
          type: i.type,
          status: i.status,
          queryable: i.queryable,
        })),
      });

      if (!target) {
        const err = new Error(
          `Atlas Vector Search index "${ATLAS_VECTOR_INDEX_NAME}" was not found on ${dbName}.${colName}. Found indexes: ${
            indexes.map((i) => `${i.name}(${i.status})`).join(', ') || 'none'
          }.`
        );
        err.codeName = 'SearchIndexMissing';
        throw err;
      }

      if (target.status !== 'READY' && !target.queryable) {
        const err = new Error(
          `Atlas Vector Search index "${ATLAS_VECTOR_INDEX_NAME}" is currently "${target.status}". Wait until it is READY and try again.`
        );
        err.codeName = 'SearchIndexNotReady';
        throw err;
      }
    } catch (diagErr) {
      if (diagErr.codeName === 'SearchIndexMissing' || diagErr.codeName === 'SearchIndexNotReady') {
        throw diagErr;
      }
      console.warn('[RAG] Could not inspect search indexes:', diagErr.message);
    }
  }

  if (minScore > 0) {
    return results.filter((chunk) => (chunk.score || 0) >= minScore);
  }

  return results;
}
