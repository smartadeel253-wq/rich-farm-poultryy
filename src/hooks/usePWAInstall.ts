import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __pwaDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

// Keep a module-level reference so beforeinstallprompt is never lost across mounts/modals.
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(available: boolean) => void>();
let globalListenersBound = false;

function readInitialPrompt(): BeforeInstallPromptEvent | null {
  if (cachedDeferredPrompt) return cachedDeferredPrompt;
  if (typeof window !== 'undefined' && window.__pwaDeferredPrompt) {
    cachedDeferredPrompt = window.__pwaDeferredPrompt;
    return cachedDeferredPrompt;
  }
  return null;
}

function bindGlobalPWAListeners() {
  if (globalListenersBound || typeof window === 'undefined') return;
  globalListenersBound = true;

  // Pick up any event captured early by the head script in index.html.
  if (window.__pwaDeferredPrompt && !cachedDeferredPrompt) {
    cachedDeferredPrompt = window.__pwaDeferredPrompt;
  }

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    const bip = event as BeforeInstallPromptEvent;
    cachedDeferredPrompt = bip;
    window.__pwaDeferredPrompt = bip;
    promptListeners.forEach((cb) => cb(true));
  });

  window.addEventListener('appinstalled', () => {
    cachedDeferredPrompt = null;
    window.__pwaDeferredPrompt = null;
    promptListeners.forEach((cb) => cb(false));
  });
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone) ||
    (typeof document !== 'undefined' && document.referrer.startsWith('android-app://'))
  );
}

function detectInAppBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|TikTok|wv\)/i.test(ua);
}

function detectInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

if (typeof window !== 'undefined') {
  bindGlobalPWAListeners();
}

export function usePWAInstall() {
  const [isInstallable, setIsInstallable] = useState<boolean>(() => Boolean(readInitialPrompt()));
  const [isInstalled, setIsInstalled] = useState<boolean>(() => detectStandalone());
  const [isIOS, setIsIOS] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);

  useEffect(() => {
    bindGlobalPWAListeners();

    const standalone = detectStandalone();
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent;
    const iosDetected =
      /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
    setIsIOS(iosDetected);
    setIsInAppBrowser(detectInAppBrowser());
    setIsInIframe(detectInIframe());

    setIsInstallable(Boolean(readInitialPrompt()));

    const handleAvailability = (available: boolean) => {
      setIsInstallable(available);
      if (!available && detectStandalone()) {
        setIsInstalled(true);
      }
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
    };

    const mq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => {
      if (detectStandalone()) setIsInstalled(true);
    };

    promptListeners.add(handleAvailability);
    window.addEventListener('appinstalled', handleInstalled);
    if (mq.addEventListener) {
      mq.addEventListener('change', handleDisplayChange);
    }

    return () => {
      promptListeners.delete(handleAvailability);
      window.removeEventListener('appinstalled', handleInstalled);
      if (mq.removeEventListener) {
        mq.removeEventListener('change', handleDisplayChange);
      }
    };
  }, []);

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = readInitialPrompt();
    if (!promptEvent) return 'unavailable';
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    cachedDeferredPrompt = null;
    window.__pwaDeferredPrompt = null;
    setIsInstallable(false);
    promptListeners.forEach((cb) => cb(false));
    if (outcome === 'accepted') {
      setIsInstalled(true);
    }
    return outcome;
  };

  return {
    isInstallable,
    isInstalled,
    isIOS,
    isInAppBrowser,
    isInIframe,
    promptInstall,
  };
}
