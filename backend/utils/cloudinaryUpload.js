const cloudinary = require('../config/cloudinary');
const { Readable } = require('stream');

/**
 * Upload image to Cloudinary
 * @param {Buffer} fileBuffer - Image file buffer
 * @param {string} folder - Folder path in Cloudinary (e.g., 'alumni-profiles')
 * @param {string} publicId - Optional public ID for the image
 * @param {Object} options - Additional upload options
 * @returns {Promise<Object>} Upload result with URL and public_id
 */
const uploadImage = async (fileBuffer, folder = 'alumni-profiles', publicId = null, options = {}) => {
  return new Promise((resolve, reject) => {
    // Convert buffer to stream for Cloudinary
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: folder,
        public_id: publicId,
        resource_type: 'image',
        transformation: [
          {
            width: 800,
            height: 800,
            crop: 'limit',
            quality: 'auto',
            fetch_format: 'auto',
          },
        ],
        ...options,
      },
      (error, result) => {
        if (error) {
          reject(error);
        } else {
          resolve({
            url: result.secure_url,
            public_id: result.public_id,
            format: result.format,
            width: result.width,
            height: result.height,
            bytes: result.bytes,
          });
        }
      }
    );

    // Create readable stream from buffer
    const bufferStream = new Readable();
    bufferStream.push(fileBuffer);
    bufferStream.push(null);

    // Pipe buffer stream to Cloudinary upload stream
    bufferStream.pipe(uploadStream);
  });
};

/**
 * Delete image from Cloudinary
 * @param {string} publicId - Public ID of the image to delete (can be full URL or just public_id)
 * @returns {Promise<Object>} Deletion result
 */
const deleteImage = async (publicId) => {
  try {
    // Extract public_id from URL if full URL is provided
    let imagePublicId = publicId;
    
    // If it's a Cloudinary URL, extract the public_id
    if (publicId.includes('cloudinary.com')) {
      // Extract public_id from URL format: 
      // https://res.cloudinary.com/{cloud_name}/image/upload/v{version}/{public_id}.{format}
      // or: https://res.cloudinary.com/{cloud_name}/image/upload/{transformations}/{public_id}.{format}
      const urlParts = publicId.split('/');
      const uploadIndex = urlParts.findIndex(part => part === 'upload');
      
      if (uploadIndex !== -1 && uploadIndex < urlParts.length - 1) {
        // Get everything after 'upload/'
        const afterUpload = urlParts.slice(uploadIndex + 1);
        
        // Remove file extension from the last part
        const lastPart = afterUpload[afterUpload.length - 1];
        afterUpload[afterUpload.length - 1] = lastPart.split('.')[0];
        
        // Join the parts to get the public_id
        imagePublicId = afterUpload.join('/');
        
        // Remove version prefix if present (format: v1234567890)
        // Cloudinary destroy accepts public_id with or without version, but it's cleaner without
        if (imagePublicId.match(/^v\d+\//)) {
          imagePublicId = imagePublicId.replace(/^v\d+\//, '');
        }
      }
    }

    const result = await cloudinary.uploader.destroy(imagePublicId, {
      resource_type: 'image',
    });

    return {
      success: result.result === 'ok',
      result: result.result,
      public_id: imagePublicId,
    };
  } catch (error) {
    console.error('Error deleting image from Cloudinary:', error);
    throw error;
  }
};

/**
 * Generate optimized image URL with transformations
 * @param {string} publicId - Public ID of the image
 * @param {Object} transformations - Cloudinary transformation options
 * @returns {string} Optimized image URL
 */
const getOptimizedImageUrl = (publicId, transformations = {}) => {
  const defaultTransformations = {
    width: 400,
    height: 400,
    crop: 'fill',
    quality: 'auto',
    fetch_format: 'auto',
    ...transformations,
  };

  return cloudinary.url(publicId, defaultTransformations);
};

/**
 * Upload document to Cloudinary (PDF, DOC, DOCX, etc.)
 * @param {Buffer} fileBuffer - Document file buffer
 * @param {string} folder - Folder path in Cloudinary (e.g., 'document-requests')
 * @param {string} publicId - Optional public ID for the document (should include file extension)
 * @param {Object} options - Additional upload options (can include originalFilename)
 * @returns {Promise<Object>} Upload result with URL and public_id
 */
const uploadDocument = async (fileBuffer, folder = 'document-requests', publicId = null, options = {}) => {
  return new Promise((resolve, reject) => {
    // Extract file extension from originalFilename if provided, or from publicId
    let fileExtension = '';
    if (options.originalFilename) {
      const extMatch = options.originalFilename.match(/\.([^.]+)$/);
      if (extMatch) {
        fileExtension = extMatch[1].toLowerCase();
      }
    } else if (publicId) {
      const extMatch = publicId.match(/\.([^.]+)$/);
      if (extMatch) {
        fileExtension = extMatch[1].toLowerCase();
      }
    }

    // Ensure publicId has the file extension
    let finalPublicId = publicId;
    if (publicId && fileExtension && !publicId.endsWith(`.${fileExtension}`)) {
      finalPublicId = `${publicId}.${fileExtension}`;
    } else if (publicId && !fileExtension) {
      // If no extension found, default to pdf for better compatibility
      finalPublicId = `${publicId}.pdf`;
    }

    // Convert buffer to stream for Cloudinary
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: folder,
        public_id: finalPublicId,
        resource_type: 'raw', // Use 'raw' for documents (PDF, DOC, etc.)
        // Add filename for proper Content-Disposition header
        filename_override: options.originalFilename || (finalPublicId ? finalPublicId.split('/').pop() : 'document'),
        ...options,
      },
      (error, result) => {
        if (error) {
          reject(error);
        } else {
          resolve({
            url: result.secure_url,
            public_id: result.public_id,
            format: result.format,
            bytes: result.bytes,
            original_filename: options.originalFilename || null,
          });
        }
      }
    );

    // Create readable stream from buffer
    const bufferStream = new Readable();
    bufferStream.push(fileBuffer);
    bufferStream.push(null);

    // Pipe buffer stream to Cloudinary upload stream
    bufferStream.pipe(uploadStream);
  });
};

/**
 * Generate download URL for document with proper filename
 * @param {string} cloudinaryUrl - Cloudinary URL
 * @param {string} filename - Desired filename (with or without extension)
 * @returns {string} Download URL with proper filename
 */
const getDocumentDownloadUrl = (cloudinaryUrl, filename = 'document') => {
  if (!cloudinaryUrl) return cloudinaryUrl;
  
  // Extract extension from filename or default to pdf
  const extMatch = filename.match(/\.([^.]+)$/);
  const extension = extMatch ? extMatch[1] : 'pdf';
  const baseFilename = filename.replace(/\.[^.]+$/, '').replace(/\s+/g, '_');
  
  // Add fl_attachment transformation to force download with proper filename
  // Format: https://res.cloudinary.com/{cloud_name}/raw/upload/fl_attachment:{filename}/{public_id}
  if (cloudinaryUrl.includes('cloudinary.com')) {
    // Check if URL already has transformations
    if (cloudinaryUrl.includes('/upload/')) {
      const parts = cloudinaryUrl.split('/upload/');
      if (parts.length === 2) {
        // Insert fl_attachment transformation
        return `${parts[0]}/upload/fl_attachment:${baseFilename}.${extension}/${parts[1]}`;
      }
    }
  }
  
  return cloudinaryUrl;
};

module.exports = {
  uploadImage,
  deleteImage,
  getOptimizedImageUrl,
  uploadDocument,
  getDocumentDownloadUrl,
};

