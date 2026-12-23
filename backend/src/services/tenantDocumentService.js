import mongoose from 'mongoose';
import { Readable } from 'node:stream';
import { AppError } from '../errors/AppError.js';
import { Hostel } from '../models/Hostel.js';
import { Stay } from '../models/Stay.js';
import { User } from '../models/User.js';

const BUCKET_NAME = 'tenantDocuments';
const MAX_SIZE = 2 * 1024 * 1024;
const allowed = {
  '.pdf': { mime: 'application/pdf', signature: (b) => b.subarray(0, 5).toString() === '%PDF-' },
  '.jpg': { mime: 'image/jpeg', signature: (b) => b[0] === 0xff && b[1] === 0xd8 && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9 },
  '.jpeg': { mime: 'image/jpeg', signature: (b) => b[0] === 0xff && b[1] === 0xd8 && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9 },
  '.png': { mime: 'image/png', signature: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  '.webp': { mime: 'image/webp', signature: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
};
let bucket;
let indexesReady;
function getBucket() {
  if (!mongoose.connection.db) throw new AppError(503, 'Document storage is unavailable.', 'DOCUMENT_STORAGE_UNAVAILABLE');
  bucket ||= new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET_NAME });
  indexesReady ||= mongoose.connection.db.collection(`${BUCKET_NAME}.files`).createIndex({ 'metadata.tenantId': 1 }, { unique: true, partialFilterExpression: { 'metadata.tenantId': { $exists: true } }, name: 'one_document_per_tenant' });
  return indexesReady.then(() => bucket);
}
const metadata = (file) => ({ _id: file._id, tenantId: String(file.metadata.tenantId), filename: file.metadata.originalFilename, contentType: file.metadata.contentType, size: file.length, uploadDate: file.uploadDate, uploadedBy: String(file.metadata.uploadedBy) });

async function requireTenantAccess(user, tenantId) {
  if (!mongoose.isValidObjectId(tenantId)) throw new AppError(422, 'Invalid tenant ID.', 'INVALID_TENANT_ID');
  const tenant = await User.findOne({ _id: tenantId, role: 'TENANT', isDeleted: false }).select('_id');
  if (!tenant) throw new AppError(404, 'Tenant not found.', 'TENANT_NOT_FOUND');
  if (user.role === 'OWNER') {
    const hostels = await Hostel.find({ ownerId: user._id, isDeleted: false, isBlocked: { $ne: true } }).select('_id').lean();
    if (!await Stay.exists({ tenantId, hostelId: { $in: hostels.map((hostel) => hostel._id) } })) throw new AppError(404, 'Tenant not found.', 'TENANT_NOT_FOUND');
  }
}
async function findFile(tenantId) {
  const dbBucket = await getBucket();
  const [file] = await dbBucket.find({ 'metadata.tenantId': new mongoose.Types.ObjectId(tenantId) }).limit(1).toArray();
  if (!file) throw new AppError(404, 'No document is uploaded for this tenant.', 'DOCUMENT_NOT_FOUND');
  return { bucket: dbBucket, file };
}
export async function getDocument(user, tenantId) {
  await requireTenantAccess(user, tenantId);
  const { file } = await findFile(tenantId);
  return metadata(file);
}
export async function uploadDocument(user, tenantId, file) {
  await requireTenantAccess(user, tenantId);
  if (!file || !file.buffer?.length) throw new AppError(422, 'Choose a non-empty document to upload.', 'DOCUMENT_REQUIRED');
  if (file.size > MAX_SIZE) throw new AppError(413, 'The document must be 2 MB or smaller.', 'DOCUMENT_TOO_LARGE');
  const extension = file.originalname.slice(file.originalname.lastIndexOf('.')).toLowerCase();
  const type = allowed[extension];
  // Browsers and operating systems may report different MIME values for the
  // same valid image. Validate the bytes against the extension and store the
  // canonical MIME type from our allowlist instead.
  if (!type || !type.signature(file.buffer)) throw new AppError(422, 'Use a valid PDF, JPG, JPEG, PNG, or WEBP file.', 'INVALID_DOCUMENT_TYPE');
  const dbBucket = await getBucket();
  if (await dbBucket.find({ 'metadata.tenantId': new mongoose.Types.ObjectId(tenantId) }).hasNext()) throw new AppError(409, 'This tenant already has a document. Delete it before uploading another.', 'DOCUMENT_ALREADY_EXISTS');
  const safeName = file.originalname.replace(/[\\/\r\n\0]/g, '_').slice(0, 180);
  const upload = dbBucket.openUploadStream(safeName, { contentType: type.mime, metadata: { tenantId: new mongoose.Types.ObjectId(tenantId), originalFilename: safeName, contentType: type.mime, uploadedBy: user._id } });
  try {
    await new Promise((resolve, reject) => { upload.once('error', reject); upload.once('finish', resolve); Readable.from([file.buffer]).pipe(upload); });
    const [saved] = await dbBucket.find({ _id: upload.id }).limit(1).toArray();
    return metadata(saved);
  } catch (error) {
    try { await dbBucket.delete(upload.id); } catch { /* upload may not have created a file record */ }
    if (error.code === 11000) throw new AppError(409, 'This tenant already has a document. Delete it before uploading another.', 'DOCUMENT_ALREADY_EXISTS');
    throw error;
  }
}
export async function streamDocument(user, tenantId, res, disposition) {
  await requireTenantAccess(user, tenantId);
  const { bucket: dbBucket, file } = await findFile(tenantId);
  const name = file.metadata.originalFilename.replace(/["\\\r\n]/g, '_');
  res.set({ 'Content-Type': file.metadata.contentType, 'Content-Length': String(file.length), 'Content-Disposition': `${disposition}; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
  await new Promise((resolve, reject) => {
    const stream = dbBucket.openDownloadStream(file._id);
    stream.once('error', (error) => { if (res.headersSent) res.destroy(error); else reject(error); }); res.once('finish', resolve); stream.pipe(res);
  });
}
export async function deleteDocument(user, tenantId) {
  await requireTenantAccess(user, tenantId);
  const { bucket: dbBucket, file } = await findFile(tenantId);
  await dbBucket.delete(file._id);
  return { deleted: true };
}
