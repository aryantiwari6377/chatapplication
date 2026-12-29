/**
 * saveAiDocument.js
 *
 * Called by the frontend AFTER the S3 PUT succeeds.
 * Saves the document metadata to MongoDB so the user's document
 * library persists across sessions and is ready for the RAG pipeline.
 */

import AiDocument from '../../models/aidocumentmodel.js';

export const saveAiDocument = async (req, res) => {
  try {
    const { fileName, fileType, fileSize, s3Key, publicUrl } = req.body;
    const userId = req.user.id;

    if (!fileName || !fileType || fileSize === undefined || fileSize === null || !s3Key || !publicUrl)
      return res.status(400).json({ message: 'Missing required fields.' });

    const doc = new AiDocument({
      userId,
      fileName,
      fileType,
      fileSize,
      s3Key,
      publicUrl,
      status: 'uploaded',
    });

    await doc.save();

    console.log(`[AI] Document saved: ${fileName} (${s3Key}) for user ${userId}`);

    return res.status(201).json({
      message: 'Document saved.',
      document: {
        id: doc._id,
        fileName: doc.fileName,
        fileType: doc.fileType,
        fileSize: doc.fileSize,
        s3Key: doc.s3Key,
        publicUrl: doc.publicUrl,
        status: doc.status,
        uploadedAt: doc.uploadedAt,
      },
    });
  } catch (error) {
    console.error('[AI] saveAiDocument error:', error);
    return res.status(500).json({ message: 'Could not save document metadata.' });
  }
};
