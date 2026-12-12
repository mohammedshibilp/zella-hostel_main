import zellaReceiptLogo from '../assets/zella_receipt_logo.png';

const loadToCanvas = () => import('html-to-image').then((m) => m.toCanvas);
const loadJsPdf = () => import('jspdf').then((m) => m.default);
const loadHtml2Canvas = () => import('html2canvas').then((m) => m.default);

export interface ReceiptPdfMetrics {
  totalMs: number;
  assetsMs: number;
  captureMs: number;
  pdfMs: number;
  fromCache: boolean;
  sizeKB: number;
}

export interface GeneratedReceiptPdf {
  receiptKey: string;
  signature: string;
  blob: Blob;
  filename: string;
  metrics: ReceiptPdfMetrics;
}

interface CachedReceiptPdfEntry extends GeneratedReceiptPdf {
  createdAt: number;
}

const RECEIPT_FONT_FILES: Array<{ weight: number; url: string }> = [
  { weight: 400, url: '/fonts/montserrat/Montserrat-Regular.ttf' },
  { weight: 500, url: '/fonts/montserrat/Montserrat-Medium.ttf' },
  { weight: 600, url: '/fonts/montserrat/Montserrat-SemiBold.ttf' },
  { weight: 700, url: '/fonts/montserrat/Montserrat-Bold.ttf' },
  { weight: 800, url: '/fonts/montserrat/Montserrat-ExtraBold.ttf' },
];

const MAX_CACHED_PDFS = 8;

const pdfCache = new Map<string, CachedReceiptPdfEntry>();
const inFlightPdfMap = new Map<string, Promise<GeneratedReceiptPdf>>();
const activeObjectUrls = new Set<string>();

let cacheEpoch = 0;
let cachedLogoDataUrl: string | null = zellaReceiptLogo.startsWith('data:') ? zellaReceiptLogo : null;
let logoDataUrlPromise: Promise<string> | null = null;
let decodedLogoImg: HTMLImageElement | null = null;
let decodedLogoPromise: Promise<HTMLImageElement> | null = null;
let cachedFontEmbedCSS: string | null = null;
let fontEmbedCssPromise: Promise<string> | null = null;
let fontsWarmed = false;

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to convert blob to data URL'));
      }
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });

/**
 * Loads the official receipt logo as a persistent Base64 data URL once per session.
 */
export const loadEmbeddedLogoDataUrl = (): Promise<string> => {
  if (cachedLogoDataUrl) {
    return Promise.resolve(cachedLogoDataUrl);
  }
  if (!logoDataUrlPromise) {
    logoDataUrlPromise = fetch(zellaReceiptLogo, { cache: 'force-cache' })
      .then((res) => {
        if (!res.ok) throw new Error('Logo fetch failed');
        return res.blob();
      })
      .then(blobToDataUrl)
      .then((dataUrl) => {
        cachedLogoDataUrl = dataUrl;
        return dataUrl;
      })
      .catch(() => {
        logoDataUrlPromise = null;
        return zellaReceiptLogo;
      });
  }
  return logoDataUrlPromise;
};

const loadDecodedLogoImage = async (src: string): Promise<HTMLImageElement | null> => {
  if (decodedLogoImg && decodedLogoImg.complete && decodedLogoImg.naturalWidth > 0) {
    return decodedLogoImg;
  }
  if (!decodedLogoPromise) {
    decodedLogoPromise = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = async () => {
        try {
          if (typeof img.decode === 'function') {
            await img.decode();
          }
        } catch {
          // Image already loaded
        }
        decodedLogoImg = img;
        resolve(img);
      };
      img.onerror = () => {
        decodedLogoPromise = null;
        reject(new Error('Failed to load logo image'));
      };
      img.src = src;
    });
  }
  return decodedLogoPromise.catch(() => null);
};

/**
 * Builds and caches an inline @font-face CSS bundle containing ONLY the 5 normal
 * Montserrat weights rendered inside #printable-receipt. Passing this via `fontEmbedCSS`
 * prevents html-to-image from traversing document.styleSheets, making 30+ Google Fonts
 * requests, and fetching/encoding all 18 local TTF files (~4.5MB) on every PDF export.
 */
export const loadReceiptFontEmbedCSS = (): Promise<string> => {
  if (cachedFontEmbedCSS !== null) {
    return Promise.resolve(cachedFontEmbedCSS);
  }
  if (!fontEmbedCssPromise) {
    fontEmbedCssPromise = Promise.all(
      RECEIPT_FONT_FILES.map(async ({ weight, url }) => {
        try {
          const res = await fetch(url, { cache: 'force-cache' });
          if (!res.ok) return '';
          const blob = await res.blob();
          const dataUrl = await blobToDataUrl(blob);
          return `@font-face { font-family: 'Montserrat'; font-style: normal; font-weight: ${weight}; src: url("${dataUrl}") format('truetype'); }`;
        } catch {
          return '';
        }
      })
    )
      .then((rules) => {
        const css = rules.filter(Boolean).join('\n');
        cachedFontEmbedCSS = css;
        return css;
      })
      .catch(() => {
        fontEmbedCssPromise = null;
        return '';
      });
  }
  return fontEmbedCssPromise;
};

const warmDocumentFontsOnce = async (): Promise<void> => {
  if (fontsWarmed) return;
  if (document.fonts?.load) {
    await Promise.all([
      document.fonts.load('400 12px Montserrat'),
      document.fonts.load('500 12px Montserrat'),
      document.fonts.load('600 12px Montserrat'),
      document.fonts.load('700 12px Montserrat'),
      document.fonts.load('800 12px Montserrat'),
    ]).catch(() => {});
  }
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  fontsWarmed = true;
};

/**
 * Preloads the receipt logo, Montserrat font CSS, and PDF modules in the background.
 * When eager=false (initial page mount), defers heavy font Base64 encoding and PDF chunk
 * prefetching until browser idle so first paint and table hydration stay fast.
 */
export const preloadReceiptAssets = (eager: boolean = false): void => {
  const runPreload = () => {
    void loadEmbeddedLogoDataUrl().then((src) => loadDecodedLogoImage(src));
    if (eager) {
      void loadReceiptFontEmbedCSS();
      void warmDocumentFontsOnce();
      void loadToCanvas();
      void loadJsPdf();
    }
  };

  if (eager) {
    runPreload();
    return;
  }

  if (typeof window === 'undefined') return;
  if ('requestIdleCallback' in window) {
    (window as any).requestIdleCallback(runPreload, { timeout: 1500 });
  } else {
    setTimeout(runPreload, 800);
  }
};

/**
 * Ensures the official header logo is painted onto the captured canvas if the browser's
 * SVG foreignObject rasterizer omitted it (e.g. mobile WebKit/PWA quirks), without
 * allocating a second full-page canvas or re-decoding a full-page PNG string.
 */
const ensureLogoPaintedOnCanvas = (
  canvas: HTMLCanvasElement,
  logoImg: HTMLImageElement | null
): void => {
  if (!logoImg || logoImg.naturalWidth === 0 || logoImg.naturalHeight === 0) return;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) return;

  const scaleX = canvas.width / 688;
  const scaleY = canvas.height / 758;
  const boxX = Math.max(0, Math.floor(56 * scaleX));
  const boxY = Math.max(0, Math.floor(42 * scaleY));
  const boxW = Math.max(1, Math.floor(160 * scaleX));
  const boxH = Math.max(1, Math.floor(73 * scaleY));

  const region = ctx.getImageData(boxX, boxY, boxW, boxH).data;
  let nonWhitePixels = 0;
  for (let i = 0; i < region.length; i += 24) {
    if (region[i] < 235 || region[i + 1] < 235 || region[i + 2] < 235) {
      nonWhitePixels++;
      if (nonWhitePixels > 20) return;
    }
  }

  const drawX = (56 - 53.5) * scaleX;
  const drawY = (42 - 40.2) * scaleY;
  const drawW = 318 * scaleX;
  const drawH = drawW * (logoImg.naturalHeight / logoImg.naturalWidth);

  ctx.save();
  ctx.beginPath();
  ctx.rect(56 * scaleX, 42 * scaleY, 160 * scaleX, 73 * scaleY);
  ctx.clip();
  ctx.drawImage(logoImg, drawX, drawY, drawW, drawH);
  ctx.restore();
};

/**
 * Synchronous O(1) lookup for a valid cached PDF matching the current receipt version.
 */
export const getCachedReceiptPdf = (
  receiptKey: string,
  signature: string
): GeneratedReceiptPdf | null => {
  const entry = pdfCache.get(receiptKey);
  if (!entry || entry.signature !== signature) return null;

  // Refresh LRU recency
  pdfCache.delete(receiptKey);
  pdfCache.set(receiptKey, entry);

  return {
    receiptKey: entry.receiptKey,
    signature: entry.signature,
    blob: entry.blob,
    filename: entry.filename,
    metrics: {
      ...entry.metrics,
      totalMs: 0,
      fromCache: true,
    },
  };
};

/**
 * Removes cached PDF entries for a specific receipt (or all entries if omitted).
 */
export const invalidateReceiptPdfCache = (receiptKey?: string): void => {
  if (receiptKey) {
    pdfCache.delete(receiptKey);
  } else {
    pdfCache.clear();
  }
};

/**
 * Clears all cached resident receipt PDFs and revokes active temporary object URLs.
 * Must be invoked on user logout to avoid leaving sensitive receipt files in memory.
 */
export const clearReceiptPdfCache = (): void => {
  cacheEpoch += 1;
  pdfCache.clear();
  inFlightPdfMap.clear();
  activeObjectUrls.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore already-revoked URLs
    }
  });
  activeObjectUrls.clear();
};

/**
 * Safely triggers a browser file download from an existing PDF Blob and revokes
 * the temporary object URL after the download handoff.
 */
export const downloadReceiptPdfBlob = (blob: Blob, filename: string): void => {
  const url = URL.createObjectURL(blob);
  activeObjectUrls.add(url);

  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  } finally {
    window.setTimeout(() => {
      if (activeObjectUrls.has(url)) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore revoke failure
        }
        activeObjectUrls.delete(url);
      }
    }, 2000);
  }
};

export interface GenerateReceiptPdfParams {
  receiptKey: string;
  signature: string;
  receiptNo: string;
  printElement: HTMLElement;
  scaleWrapper: HTMLElement | null;
}

/**
 * Returns a cached PDF Blob for this exact receipt version or generates it once
 * using preloaded fonts/logo, single-pass canvas capture, and immediate buffer release.
 * Deduplicates concurrent requests for the same receipt version.
 */
export const getOrGenerateReceiptPdf = async ({
  receiptKey,
  signature,
  receiptNo,
  printElement,
  scaleWrapper,
}: GenerateReceiptPdfParams): Promise<GeneratedReceiptPdf> => {
  const cached = getCachedReceiptPdf(receiptKey, signature);
  if (cached) {
    return cached;
  }

  const inflightKey = `${receiptKey}::${signature}`;
  const existingFlight = inFlightPdfMap.get(inflightKey);
  if (existingFlight) {
    return existingFlight;
  }

  const startEpoch = cacheEpoch;

  const task = (async (): Promise<GeneratedReceiptPdf> => {
    const tTotalStart = performance.now();

    // 1. Preloaded fonts, Base64 logo, and lazy PDF engines (cached in memory after first call)
    const tAssetsStart = performance.now();
    const [logoDataUrl, fontEmbedCSS, , toCanvasFn, JsPDFCtor] = await Promise.all([
      loadEmbeddedLogoDataUrl(),
      loadReceiptFontEmbedCSS(),
      warmDocumentFontsOnce(),
      loadToCanvas(),
      loadJsPdf(),
    ]);
    const logoImgPromise = loadDecodedLogoImage(logoDataUrl);

    const imgs = Array.from(printElement.querySelectorAll('img'));
    await Promise.all(
      imgs.map(async (img) => {
        if (logoDataUrl && img.getAttribute('alt') === 'Zella Ladies Hostel' && img.src !== logoDataUrl) {
          img.src = logoDataUrl;
        }
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
          });
        }
        if (typeof img.decode === 'function') {
          await img.decode().catch(() => {});
        }
      })
    );
    const assetsMs = Math.round(performance.now() - tAssetsStart);

    // 2. Temporarily clear mobile CSS transform only when previewScale < 1
    const prevTransform = scaleWrapper ? scaleWrapper.style.transform : '';
    const needsTransformReset = Boolean(scaleWrapper && prevTransform && prevTransform !== 'none');
    if (scaleWrapper && needsTransformReset) {
      scaleWrapper.style.transform = 'none';
      await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    }

    // 3. Single-pass DOM -> Canvas capture using cached Montserrat fontEmbedCSS
    const tCaptureStart = performance.now();
    let canvas: HTMLCanvasElement;
    try {
      canvas = await toCanvasFn(printElement, {
        quality: 1.0,
        pixelRatio: 3,
        backgroundColor: '#ffffff',
        cacheBust: false,
        fontEmbedCSS: fontEmbedCSS || undefined,
        skipFonts: !fontEmbedCSS,
      });
    } catch (err) {
      console.warn('toCanvas fallback to html2canvas:', err);
      const html2canvasFn = await loadHtml2Canvas();
      canvas = await html2canvasFn(printElement, {
        scale: 3,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        scrollX: 0,
        scrollY: 0,
      });
    } finally {
      if (scaleWrapper && needsTransformReset) {
        scaleWrapper.style.transform = prevTransform;
      }
    }

    const logoImg = await logoImgPromise;
    ensureLogoPaintedOnCanvas(canvas, logoImg);
    const captureMs = Math.round(performance.now() - tCaptureStart);

    // 4. Native JPEG encode + fast jsPDF stream wrap, then immediately release canvas RAM
    const tPdfStart = performance.now();
    let blob: Blob;
    const filename = `Receipt_${receiptNo || 'Receipt'}.pdf`;

    try {
      const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.96);
      const pdf = new JsPDFCtor({
        orientation: 'portrait',
        unit: 'pt',
        format: [516.64, 568.11],
      });
      pdf.addImage(jpegDataUrl, 'JPEG', 0, 0, 516.64, 568.11, undefined, 'FAST');
      blob = pdf.output('blob');
    } finally {
      // Explicitly drop backing store to keep memory footprint minimal on low-end Android
      canvas.width = 0;
      canvas.height = 0;
    }

    const pdfMs = Math.round(performance.now() - tPdfStart);
    const totalMs = Math.round(performance.now() - tTotalStart);
    const metrics: ReceiptPdfMetrics = {
      totalMs,
      assetsMs,
      captureMs,
      pdfMs,
      fromCache: false,
      sizeKB: Math.round(blob.size / 1024),
    };

    const result: GeneratedReceiptPdf = {
      receiptKey,
      signature,
      blob,
      filename,
      metrics,
    };

    // Guard against caching after logout occurred mid-generation
    if (cacheEpoch === startEpoch) {
      if (pdfCache.size >= MAX_CACHED_PDFS) {
        const oldestKey = pdfCache.keys().next().value;
        if (oldestKey) pdfCache.delete(oldestKey);
      }
      pdfCache.set(receiptKey, {
        ...result,
        createdAt: Date.now(),
      });
    }

    return result;
  })();

  inFlightPdfMap.set(inflightKey, task);
  try {
    return await task;
  } finally {
    inFlightPdfMap.delete(inflightKey);
  }
};
