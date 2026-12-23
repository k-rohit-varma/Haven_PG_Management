import multer from 'multer';
import { AppError } from '../errors/AppError.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 0 } }).single('document');

export function tenantDocumentUpload(req, res, next) {
  upload(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return next(new AppError(413, 'The document must be 2 MB or smaller.', 'DOCUMENT_TOO_LARGE'));
    if (error instanceof multer.MulterError) return next(new AppError(422, 'Choose one document using the document field.', 'INVALID_DOCUMENT_UPLOAD'));
    next(error);
  });
}
