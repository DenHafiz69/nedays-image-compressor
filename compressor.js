/**
 * 100% client-side image compression engine using the HTML5 Canvas API.
 * No files or bytes ever leave the user's browser.
 */
(function (global) {
  'use strict';

  function getOutputFilename(originalName, format) {
    const ext = format === 'image/webp' ? '.webp' : '.jpg';
    const dotIndex = originalName.lastIndexOf('.');
    const base = dotIndex > 0 ? originalName.slice(0, dotIndex) : originalName;
    const cleaned = base.trim() || 'image';
    return `${cleaned}${ext}`;
  }

  function isSvgFile(file) {
    return (
      file.type === 'image/svg+xml' ||
      /\.svg$/i.test(file.name || '')
    );
  }

  function isHeicFile(file) {
    return (
      file.type === 'image/heic' ||
      file.type === 'image/heif' ||
      /\.(heic|heif)$/i.test(file.name || '')
    );
  }

  async function loadImageElement(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.decoding = 'async';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode image.'));
        el.src = url;
      });
      return {
        source: img,
        width: img.naturalWidth || img.width || 1200,
        height: img.naturalHeight || img.height || 900,
        cleanup: () => URL.revokeObjectURL(url),
      };
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }

  async function decodeImage(file) {
    // SVGs decode more reliably via HTMLImageElement
    if (!isSvgFile(file) && typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file, {
          imageOrientation: 'from-image',
        });
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => bitmap.close(),
        };
      } catch (_bitmapErr) {
        // Fall back to HTMLImageElement below
      }
    }

    try {
      return await loadImageElement(file);
    } catch (_imgErr) {
      if (isHeicFile(file)) {
        throw new Error(
          'This browser cannot decode HEIC files directly. Try Safari, or convert the photo to JPEG/PNG first.'
        );
      }
      throw new Error(
        'Unsupported or corrupted image file. Try PNG, JPEG, WebP, GIF, BMP, AVIF, or SVG.'
      );
    }
  }

  function canvasToBlob(canvas, mimeType, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Failed to encode compressed image.'));
            return;
          }
          resolve(blob);
        },
        mimeType,
        quality
      );
    });
  }

  /**
   * Checks whether the current browser supports WebP encoding via Canvas.
   */
  function supportsWebpEncoding() {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 2;
      canvas.height = 2;
      return canvas.toDataURL('image/webp').startsWith('data:image/webp');
    } catch (_err) {
      return false;
    }
  }

  /**
   * Compresses a single image file locally in the browser.
   *
   * @param {File} file
   * @param {{ format: 'image/webp' | 'image/jpeg', quality: number, maxWidth: number, jpegBg: string }} options
   */
  async function compressImage(file, options) {
    const format = options.format === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    const quality = Math.min(1, Math.max(0.05, options.quality ?? 0.8));
    const maxWidth = Number(options.maxWidth) || 0;
    const jpegBg = options.jpegBg || '#ffffff';

    const decoded = await decodeImage(file);
    try {
      const originalWidth = decoded.width;
      const originalHeight = decoded.height;

      let targetWidth = originalWidth;
      let targetHeight = originalHeight;

      if (maxWidth > 0 && originalWidth > maxWidth) {
        const scale = maxWidth / originalWidth;
        targetWidth = Math.round(originalWidth * scale);
        targetHeight = Math.max(1, Math.round(originalHeight * scale));
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d', { alpha: format !== 'image/jpeg' });
      if (!ctx) {
        throw new Error('Canvas 2D context is not available in this browser.');
      }

      if (format === 'image/jpeg') {
        ctx.fillStyle = jpegBg;
        ctx.fillRect(0, 0, targetWidth, targetHeight);
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight);

      const blob = await canvasToBlob(canvas, format, quality);
      const outputName = getOutputFilename(file.name, format);

      return {
        blob,
        width: targetWidth,
        height: targetHeight,
        originalWidth,
        originalHeight,
        outputName,
        mimeType: blob.type || format,
      };
    } finally {
      decoded.cleanup();
    }
  }

  global.ImageCompressor = {
    compressImage,
    supportsWebpEncoding,
    getOutputFilename,
  };
})(window);
