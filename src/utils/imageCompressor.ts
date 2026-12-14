/**
 * Pure helper to compute scaled dimensions maintaining aspect ratio.
 */
export function calculateTargetDimensions(
  origWidth: number,
  origHeight: number,
  maxDimension = 768
): { width: number; height: number; scaled: boolean } {
  if (origWidth <= 0 || origHeight <= 0) {
    return { width: Math.max(1, origWidth), height: Math.max(1, origHeight), scaled: false };
  }

  const maxOriginal = Math.max(origWidth, origHeight);
  if (maxOriginal <= maxDimension) {
    return { width: Math.round(origWidth), height: Math.round(origHeight), scaled: false };
  }

  const ratio = maxDimension / maxOriginal;
  return {
    width: Math.max(1, Math.round(origWidth * ratio)),
    height: Math.max(1, Math.round(origHeight * ratio)),
    scaled: true,
  };
}

/**
 * Compresses an image (base64 data URL or File) to a maximum dimension
 * (default 768px) and JPEG quality (default 0.82) using an offscreen canvas.
 * Reduces raw 5-15MB smartphone photos down to ~80-160KB for instant transmission.
 */
export async function compressImageForScan(
  input: string | File | Blob,
  maxDimension = 768,
  quality = 0.82
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  let sourceUrl = '';
  let shouldRevoke = false;

  if (typeof input === 'string') {
    sourceUrl = input;
  } else if (input instanceof Blob) {
    sourceUrl = URL.createObjectURL(input);
    shouldRevoke = true;
  } else {
    throw new Error('Unsupported image input type for compression.');
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to load image for compression.'));
      image.src = sourceUrl;
    });

    const origWidth = img.naturalWidth || img.width || 800;
    const origHeight = img.naturalHeight || img.height || 600;

    const { width, height } = calculateTargetDimensions(origWidth, origHeight, maxDimension);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not get 2D canvas context for image compression.');
    }

    // High quality downscaling
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;

    return {
      dataUrl,
      base64,
      mimeType: 'image/jpeg',
    };
  } finally {
    if (shouldRevoke && sourceUrl) {
      URL.revokeObjectURL(sourceUrl);
    }
  }
}
