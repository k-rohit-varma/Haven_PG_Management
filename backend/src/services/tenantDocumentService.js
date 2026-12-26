import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import mongoose from 'mongoose';
import cloudinary from 'cloudinary';
import { AppError } from '../errors/AppError.js';
import { Hostel } from '../models/Hostel.js';
import { Stay } from '../models/Stay.js';
import { User } from '../models/User.js';
import { logger } from '../utils/logger.js';

const MAX_SIZE = 2 * 1024 * 1024;
const allowed = {
  '.pdf': { mime: 'application/pdf', resourceType: 'raw', signature: (b) => b.subarray(0, 5).toString() === '%PDF-' },
  '.jpg': { mime: 'image/jpeg', resourceType: 'image', signature: (b) => b[0] === 0xff && b[1] === 0xd8 && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9 },
  '.jpeg': { mime: 'image/jpeg', resourceType: 'image', signature: (b) => b[0] === 0xff && b[1] === 0xd8 && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9 },
  '.png': { mime: 'image/png', resourceType: 'image', signature: (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  '.webp': { mime: 'image/webp', resourceType: 'image', signature: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
};

const safeName = (value) => value.replace(/[\\/\r\n\0]/g, '_').slice(0, 180);
const extension = (filename) => filename.slice(filename.lastIndexOf('.')).toLowerCase();
const cloud = cloudinary.v2;

function ensureCloudinaryConfig() {
  const config = cloud.config(true);
  if (!config.cloud_name || !config.api_key || !config.api_secret) throw new AppError(503, 'Cloudinary storage is not configured. Check CLOUDINARY_URL on the backend.', 'CLOUDINARY_NOT_CONFIGURED');
}

async function requireTenantAccess(user, tenantId) {
  if (!mongoose.isValidObjectId(tenantId)) throw new AppError(422, 'Invalid tenant ID.', 'INVALID_TENANT_ID');
  const tenant = await User.findOne({ _id: tenantId, role: 'TENANT', isDeleted: false }).select('_id');
  if (!tenant) throw new AppError(404, 'Tenant not found.', 'TENANT_NOT_FOUND');
  if (user.role === 'OWNER') {
    const hostels = await Hostel.find({ $or: [{ ownerId: user._id }, { ownerIds: user._id }], isDeleted: false, isBlocked: { $ne: true } }).select('_id').lean();
    if (!await Stay.exists({ tenantId, hostelId: { $in: hostels.map((hostel) => hostel._id) } })) throw new AppError(404, 'Tenant not found.', 'TENANT_NOT_FOUND');
  }
}

function toResponse(tenant) {
  const doc = tenant.tenantDocument;
  return doc ? { _id: doc.publicId, tenantId: String(tenant._id), filename: doc.filename, contentType: doc.contentType, size: doc.size, uploadedBy: String(doc.uploadedBy), uploadDate: doc.uploadDate } : null;
}

async function uploadToCloudinary(buffer, filename, type) {
  ensureCloudinaryConfig();
  const publicId = `tenant-documents/${randomUUID()}${type.resourceType === 'raw' ? extension(filename) : ''}`;
  return new Promise((resolve, reject) => {
    const stream = cloud.uploader.upload_stream({
      public_id: publicId,
      resource_type: type.resourceType,
      type: 'authenticated',
      access_mode: 'authenticated',
      overwrite: false,
      use_filename: false,
      unique_filename: false,
    }, (error, result) => error ? reject(error) : resolve(result));
    Readable.from([buffer]).pipe(stream);
  });
}

async function deleteCloudAsset(doc) {
  if (!doc?.publicId) return;
  ensureCloudinaryConfig();
  const result = await cloud.uploader.destroy(doc.publicId, { resource_type: doc.resourceType, type: 'authenticated', invalidate: true });
  if (result.result !== 'ok' && result.result !== 'not found') throw new Error(`Cloudinary delete returned ${result.result}`);
}

async function migrateLegacyGridFs(tenant) {
  if (tenant.tenantDocument || !mongoose.connection.db) return tenant;
  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'tenantDocuments' });
  const [legacy] = await bucket.find({ 'metadata.tenantId': tenant._id }).limit(1).toArray();
  if (!legacy) return tenant;
  const chunks = [];
  await new Promise((resolve, reject) => {
    const stream = bucket.openDownloadStream(legacy._id);
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.once('error', reject);
    stream.once('end', resolve);
  });
  const buffer = Buffer.concat(chunks);
  const filename = safeName(legacy.metadata?.originalFilename || legacy.filename);
  const type = allowed[extension(filename)];
  if (!type || !type.signature(buffer)) throw new AppError(422, 'The existing tenant document is invalid and could not be migrated.', 'LEGACY_DOCUMENT_INVALID');
  const uploaded = await uploadToCloudinary(buffer, filename, type);
  const migrated = { publicId: uploaded.public_id, resourceType: type.resourceType, filename, contentType: type.mime, size: uploaded.bytes, uploadedBy: legacy.metadata?.uploadedBy || tenant._id, uploadDate: legacy.uploadDate || new Date() };
  const result = await User.updateOne({ _id: tenant._id, tenantDocument: { $exists: false } }, { $set: { tenantDocument: migrated } });
  if (!result.modifiedCount) await deleteCloudAsset(migrated);
  else await bucket.delete(legacy._id);
  return User.findById(tenant._id).select('+tenantDocument').lean();
}

async function getTenantWithDocument(tenantId) {
  let tenant = await User.findOne({ _id: tenantId, role: 'TENANT', isDeleted: false }).select('+tenantDocument').lean();
  if (!tenant) throw new AppError(404, 'Tenant not found.', 'TENANT_NOT_FOUND');
  if (!tenant.tenantDocument) tenant = await migrateLegacyGridFs(tenant);
  return tenant;
}

export async function getDocument(user, tenantId) {
  await requireTenantAccess(user, tenantId);
  const tenant = await getTenantWithDocument(tenantId);
  if (!tenant.tenantDocument) throw new AppError(404, 'No document is uploaded for this tenant.', 'DOCUMENT_NOT_FOUND');
  return toResponse(tenant);
}

export async function uploadDocument(user, tenantId, file, requestId = '') {
  await requireTenantAccess(user, tenantId);
  if (!file?.buffer?.length) throw new AppError(422, 'Choose a non-empty document to upload.', 'DOCUMENT_REQUIRED');
  if (file.size > MAX_SIZE) throw new AppError(413, 'The document must be 2 MB or smaller.', 'DOCUMENT_TOO_LARGE');
  const filename = safeName(file.originalname);
  const type = allowed[extension(filename)];
  if (!type || !type.signature(file.buffer)) throw new AppError(422, 'Use a valid PDF, JPG, JPEG, PNG, or WEBP file.', 'INVALID_DOCUMENT_TYPE');
  const tenant = await getTenantWithDocument(tenantId);
  if (tenant.tenantDocument) throw new AppError(409, 'This tenant already has a document. Delete it before uploading another.', 'DOCUMENT_ALREADY_EXISTS');
  let uploaded;
  try {
    uploaded = await uploadToCloudinary(file.buffer, filename, type);
    const doc = { publicId: uploaded.public_id, resourceType: type.resourceType, filename, contentType: type.mime, size: uploaded.bytes, uploadedBy: user._id, uploadDate: uploaded.created_at ? new Date(uploaded.created_at) : new Date() };
    const result = await User.updateOne({ _id: tenantId, role: 'TENANT', tenantDocument: { $exists: false } }, { $set: { tenantDocument: doc } });
    if (!result.modifiedCount) {
      await deleteCloudAsset(doc);
      throw new AppError(409, 'This tenant already has a document. Delete it before uploading another.', 'DOCUMENT_ALREADY_EXISTS');
    }
    return { _id: doc.publicId, tenantId: String(tenantId), filename: doc.filename, contentType: doc.contentType, size: doc.size, uploadedBy: String(doc.uploadedBy), uploadDate: doc.uploadDate };
  } catch (error) {
    if (uploaded) await deleteCloudAsset({ publicId: uploaded.public_id, resourceType: type.resourceType }).catch(() => {});
    if (error instanceof AppError) throw error;
    const providerMessage = error.message || error.error?.message || 'No provider message';
    logger.error({ event: 'tenant_document_cloudinary_failed', requestId, tenantId: String(tenantId), cloudinaryCode: error.http_code || error.code || error.name || 'UNKNOWN', cloudinaryMessage: providerMessage });
    const message = process.env.NODE_ENV === 'development' ? `Cloudinary upload failed: ${providerMessage}` : 'The document could not be stored in Cloudinary. Please try again.';
    throw new AppError(502, message, 'CLOUDINARY_UPLOAD_FAILED');
  }
}

export async function getDocumentUrl(user, tenantId, attachment = false) {
  ensureCloudinaryConfig();
  await requireTenantAccess(user, tenantId);
  const tenant = await getTenantWithDocument(tenantId);
  const doc = tenant.tenantDocument;
  if (!doc) throw new AppError(404, 'No document is uploaded for this tenant.', 'DOCUMENT_NOT_FOUND');
  return cloud.utils.private_download_url(doc.publicId, extension(doc.filename).slice(1), {
    resource_type: doc.resourceType,
    type: 'authenticated',
    attachment,
    expires_at: Math.floor(Date.now() / 1000) + 5 * 60,
  });
}

export async function deleteDocument(user, tenantId) {
  await requireTenantAccess(user, tenantId);
  const tenant = await getTenantWithDocument(tenantId);
  if (!tenant.tenantDocument) throw new AppError(404, 'No document is uploaded for this tenant.', 'DOCUMENT_NOT_FOUND');
  await deleteCloudAsset(tenant.tenantDocument);
  await User.updateOne({ _id: tenantId }, { $unset: { tenantDocument: '' } });
  return { deleted: true };
}
