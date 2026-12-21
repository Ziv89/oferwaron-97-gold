// ============================================
// InAppPdf.jsx - shows a PDF inside the Android app
//
// The app used to hand PDFs to the phone's own viewer, and some viewers ask
// things we can't control (such as a document language we don't have). Here
// the pages are drawn in the app, exactly as they are in the file.
//
//   const { openPdf, pdfViewer } = useInAppPdf({ title, fileName, bundledUrl });
//   openPdf('view' | 'download', remoteUrl);   and render {pdfViewer}
// ============================================
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CoinLoader from './CoinLoader';
import { loadPdfInApp, useBackClose } from '../utils/nativeApp';

const ZOOMS = [1, 1.5, 2, 3];

// pdf.js is big, so it is only loaded when a PDF is opened. Both files are
// shipped as they are (not bundled): webpack warns about code inside pdf.js,
// and on Vercel a warning fails the build.
const PDFJS_URL = new URL('pdfjs-dist/legacy/build/pdf.min.mjs', import.meta.url).href;
const PDFJS_WORKER_URL = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

const readPdf = async (data) => {
  const pdfjs = await import(/* webpackIgnore: true */ PDFJS_URL);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
  return pdfjs.getDocument({ data }).promise;
};

const Page = ({ pdf, number, zoom, width }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    let task;
    let cancelled = false;
    pdf.getPage(number).then((page) => {
      const canvas = canvasRef.current;
      if (cancelled || !canvas) return undefined;
      const cssWidth = width * zoom;
      const sharpness = Math.min(window.devicePixelRatio || 1, 2);
      const scale = (cssWidth * sharpness) / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale });
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = `${cssWidth}px`;
      task = page.render({ canvasContext: canvas.getContext('2d'), viewport });
      return task.promise;
    }).catch((err) => {
      if (!cancelled) console.error('Could not draw PDF page', number, err);
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, number, zoom, width]);

  return <canvas ref={canvasRef} role="img" aria-label={`Page ${number}`} />;
};

export function PdfViewer({ title, data, note, failed, onClose }) {
  const [pdf, setPdf] = useState(null);
  const [broken, setBroken] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [width, setWidth] = useState(0);
  const pagesRef = useRef(null);

  useBackClose(true, onClose);

  useEffect(() => {
    const measure = () => setWidth(pagesRef.current.clientWidth - 20);
    measure();
    window.addEventListener('resize', measure);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('resize', measure);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (!data) return undefined;
    let cancelled = false;
    let opened;
    readPdf(data)
      .then((doc) => {
        opened = doc;
        if (cancelled) doc.destroy();
        else setPdf(doc);
      })
      .catch((err) => {
        console.error('Could not read the PDF', err);
        if (!cancelled) setBroken(true);
      });
    return () => {
      cancelled = true;
      opened?.destroy();
    };
  }, [data]);

  return createPortal(
    <div className="pdf-viewer" role="dialog" aria-modal="true" aria-label={title}>
      <div className="pdf-viewer-bar">
        <strong>{title}</strong>
        <button type="button" onClick={() => setZoom(zoom - 1)} disabled={!pdf || zoom === 0} aria-label="Smaller">−</button>
        <button type="button" onClick={() => setZoom(zoom + 1)} disabled={!pdf || zoom === ZOOMS.length - 1} aria-label="Larger">+</button>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      {note && <p className="pdf-viewer-note" role="status">{note}</p>}
      <div className="pdf-viewer-pages" ref={pagesRef}>
        {failed || broken ? (
          <p className="pdf-viewer-message">Could not open the document. Please check your connection and try again.</p>
        ) : !pdf ? (
          <div className="pdf-viewer-message"><CoinLoader label="Opening document…" /></div>
        ) : (
          Array.from({ length: pdf.numPages }, (_, i) => (
            <Page key={i} pdf={pdf} number={i + 1} zoom={ZOOMS[zoom]} width={width} />
          ))
        )}
      </div>
    </div>,
    document.body
  );
}

export function useInAppPdf({ title, fileName, bundledUrl }) {
  const [state, setState] = useState(null); // null = closed
  const requestRef = useRef(0);

  const close = useCallback(() => {
    requestRef.current += 1;
    setState(null);
  }, []);

  const openPdf = async (mode, remoteUrl) => {
    requestRef.current += 1;
    const request = requestRef.current;
    const update = (next) => {
      if (request === requestRef.current) setState(next);
    };
    setState({});
    try {
      const { data, saved } = await loadPdfInApp({ remoteUrl, bundledUrl, fileName, mode });
      update({ data, note: saved ? `Saved to the Documents folder on your phone: ${fileName}` : '' });
    } catch (err) {
      console.error(`Could not open ${fileName}`, err);
      update({ failed: true });
    }
  };

  return { openPdf, pdfViewer: state && <PdfViewer title={title} onClose={close} {...state} /> };
}
