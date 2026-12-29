/**
 * getAiDocumentChunks.js
 *
 * GET /api/ai/documents/:id/chunks?page=1&limit=20
 * Lets you inspect extracted & split chunks (with pageNumber and charCount)
 * directly in Postman while building and tuning your RAG pipeline.
 */

import mongoose from 'mongoose';
import AiDocument from '../../models/aidocumentmodel.js';
import DocumentChunk from '../../models/documentchunkmodel.js';

export const getAiDocumentChunks = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid document ID.' });
    }

    const doc = await AiDocument.findOne({ _id: id, userId })
      .select('fileName fileType status s3Key errorMessage uploadedAt')
      .lean();

    if (!doc) {
      return res.status(404).json({ message: 'Document not found.' });
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const [totalChunks, chunks] = await Promise.all([
      DocumentChunk.countDocuments({ documentId: doc._id, userId }),
      DocumentChunk.find({ documentId: doc._id, userId })
        .sort({ chunkIndex: 1 })
        .skip(skip)
        .limit(limit)
        .select('pageNumber chunkIndex text charCount createdAt')
        .lean(),
    ]);

    return res.status(200).json({
      document: doc,
      pagination: {
        page,
        limit,
        totalChunks,
        totalPages: Math.ceil(totalChunks / limit) || 1,
      },
      chunks,
    });
  } catch (error) {
    console.error('[RAG] getAiDocumentChunks error:', error);
    return res.status(500).json({ message: 'Could not fetch document chunks.' });
  }
};
