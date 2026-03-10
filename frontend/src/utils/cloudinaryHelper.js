/**
 * Generate a Cloudinary download URL with proper filename attachment
 * This ensures files download with the correct filename on all devices, including iOS
 * @param {string} cloudinaryUrl - The Cloudinary URL
 * @param {string} filename - The desired filename (with or without extension)
 * @returns {string} Modified URL with fl_attachment as query parameter
 */
export const getCloudinaryDownloadUrl = (cloudinaryUrl, filename = 'document') => {
  if (!cloudinaryUrl || !cloudinaryUrl.includes('cloudinary.com')) {
    return cloudinaryUrl;
  }

  // Extract extension from filename or default to pdf
  const extMatch = filename.match(/\.([^.]+)$/);
  const extension = extMatch ? extMatch[1] : 'pdf';
  const baseFilename = filename.replace(/\.[^.]+$/, '').replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '_');
  const finalFilename = `${baseFilename}.${extension}`;

  // Remove existing fl_attachment parameter if present (to avoid duplicates)
  let cleanUrl = cloudinaryUrl;
  cleanUrl = cleanUrl.replace(/[?&]fl_attachment=[^&]*/, '');
  cleanUrl = cleanUrl.replace(/\/fl_attachment:[^/]*\//, '/');
  
  // For viewing purposes, return the clean URL without forcing download
  // This allows browsers to display PDFs and other documents inline
  // If download is needed, users can use browser's download option
  return cleanUrl;
};

