// ============================================
// nativeApp.js - Android app (Capacitor) helpers. Everything here is a no-op
// or falls back to the website behaviour in a normal browser.
//
//   exitApp()              - "Exit" in the app menu
//   initBackButton()       - Android back button: closes full screen / pop-ups
//                            first, then goes back a page, then minimises
//   useBackClose(on, fn)   - register a pop-up / full-screen view with it
//   loadPdfInApp(...)      - "View PDF" / "Download PDF" inside the app, where
//                            window.open and <a download> do nothing
// ============================================
import { useEffect, useRef } from 'react';
import { isNativeApp } from './apiUrl';

// ---- exit ---------------------------------------------------------
export const exitApp = async () => {
  if (!isNativeApp()) return;
  const { App } = await import('@capacitor/app');
  App.exitApp();
};

// ---- back button ---------------------------------------------------
// Open pop-ups / full-screen views, newest last. Back closes the newest.
const backHandlers = [];

export function useBackClose(active, onClose) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return undefined;
    const handler = () => closeRef.current();
    backHandlers.push(handler);
    return () => {
      const i = backHandlers.lastIndexOf(handler);
      if (i !== -1) backHandlers.splice(i, 1);
    };
  }, [active]);
}

let backButtonReady = false;

export const initBackButton = async () => {
  if (backButtonReady || !isNativeApp()) return;
  backButtonReady = true;
  const { App } = await import('@capacitor/app');

  App.addListener('backButton', ({ canGoBack }) => {
    if (backHandlers.length) {
      backHandlers[backHandlers.length - 1]();
      return;
    }
    // A video or page element left in browser full screen
    const fsElement = document.fullscreenElement || document.webkitFullscreenElement;
    if (fsElement) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
      return;
    }
    if (canGoBack && window.location.pathname !== '/') {
      window.history.back();
      return;
    }
    // Home page: keep the app running in the background, like other apps
    App.minimizeApp();
  });
};

// ---- PDFs ----------------------------------------------------------
const blobToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

// Gets the PDF onto the phone and returns its file:// uri.
//   remoteUrl  - https download URL (Firebase Storage) - fetched natively, no CORS
//   bundledUrl - the copy built into the app, used when remoteUrl is missing / fails
async function savePdf({ remoteUrl, bundledUrl, fileName, directory }) {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const dir = Directory[directory];

  if (remoteUrl) {
    try {
      const { path } = await Filesystem.downloadFile({ url: remoteUrl, path: fileName, directory: dir, recursive: true });
      if (path) return path.startsWith('file:') ? path : `file://${path}`;
    } catch (err) {
      console.warn('PDF download failed, using the copy in the app', err);
    }
  }
  if (!bundledUrl) throw new Error('PDF not available');
  const blob = await (await fetch(bundledUrl)).blob();
  const { uri } = await Filesystem.writeFile({
    path: fileName,
    data: await blobToBase64(blob),
    directory: dir,
    recursive: true,
  });
  return uri;
}

const base64ToBytes = (base64) => Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));

// The PDF's bytes, for the app's own viewer (components/InAppPdf.jsx)
// mode 'view'     -> { data, saved: false }
// mode 'download' -> also saves it to Documents: { data, saved: true }. If the
//                    phone doesn't allow that, the share sheet lets the member
//                    save it (Files, Drive, WhatsApp, ...)
export async function loadPdfInApp({ remoteUrl, bundledUrl, fileName, mode }) {
  const { Filesystem } = await import('@capacitor/filesystem');
  const read = async (uri) => base64ToBytes((await Filesystem.readFile({ path: uri })).data);

  if (mode === 'download') {
    try {
      const uri = await savePdf({ remoteUrl, bundledUrl, fileName, directory: 'Documents' });
      return { data: await read(uri), saved: true };
    } catch (err) {
      console.warn('Saving to Documents failed, opening the share sheet', err);
    }
  }

  const uri = await savePdf({ remoteUrl, bundledUrl, fileName, directory: 'Cache' });
  if (mode === 'download') {
    const { Share } = await import('@capacitor/share');
    // Closing the share sheet rejects - the document is still shown
    await Share.share({ title: fileName, files: [uri], dialogTitle: 'Save PDF' }).catch(() => {});
  }
  return { data: await read(uri), saved: false };
}
