import { useEffect, useState, useCallback } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    if (typeof window !== 'undefined' && (window as unknown as { __deferredPWAInstallPrompt?: BeforeInstallPromptEvent }).__deferredPWAInstallPrompt) {
      return (window as unknown as { __deferredPWAInstallPrompt: BeforeInstallPromptEvent }).__deferredPWAInstallPrompt;
    }
    return null;
  });

  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      (window as unknown as { __pwaIsInstalled?: boolean }).__pwaIsInstalled === true;
    return !!isStandalone;
  });

  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    const checkStandalone = () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
        (window as unknown as { __pwaIsInstalled?: boolean }).__pwaIsInstalled === true;
      setIsInstalled(!!standalone);
    };

    checkStandalone();

    // Check if early capture in index.html already caught the event
    const globalPrompt = (window as unknown as { __deferredPWAInstallPrompt?: BeforeInstallPromptEvent }).__deferredPWAInstallPrompt;
    if (globalPrompt && !deferredPrompt) {
      setDeferredPrompt(globalPrompt);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      (window as unknown as { __deferredPWAInstallPrompt?: BeforeInstallPromptEvent }).__deferredPWAInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handlePromptReady = () => {
      const prompt = (window as unknown as { __deferredPWAInstallPrompt?: BeforeInstallPromptEvent }).__deferredPWAInstallPrompt;
      if (prompt) {
        setDeferredPrompt(prompt);
      }
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      (window as unknown as { __deferredPWAInstallPrompt?: null }).__deferredPWAInstallPrompt = null;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('pwa-prompt-ready', handlePromptReady);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('pwa-installed', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('pwa-prompt-ready', handlePromptReady);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('pwa-installed', handleAppInstalled);
    };
  }, [deferredPrompt]);

  const triggerInstall = useCallback(async (): Promise<{ success: boolean; promptShown: boolean }> => {
    const prompt = deferredPrompt || (typeof window !== 'undefined' && (window as unknown as { __deferredPWAInstallPrompt?: BeforeInstallPromptEvent }).__deferredPWAInstallPrompt);
    if (!prompt) {
      return { success: false, promptShown: false };
    }

    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        if (typeof window !== 'undefined') {
          (window as unknown as { __deferredPWAInstallPrompt?: null }).__deferredPWAInstallPrompt = null;
        }
        return { success: true, promptShown: true };
      }
      return { success: false, promptShown: true };
    } catch (err) {
      console.warn('PWA install prompt error:', err);
      return { success: false, promptShown: false };
    }
  }, [deferredPrompt]);

  return {
    isInstallable: !!deferredPrompt || (typeof window !== 'undefined' && !!(window as unknown as { __deferredPWAInstallPrompt?: unknown }).__deferredPWAInstallPrompt),
    canPromptDirectly: !!deferredPrompt || (typeof window !== 'undefined' && !!(window as unknown as { __deferredPWAInstallPrompt?: unknown }).__deferredPWAInstallPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    triggerInstall,
  };
}

