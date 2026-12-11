import React, { useEffect, useRef } from 'react';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      'error-callback': () => void;
      'expired-callback': () => void;
      theme: 'light';
    }
  ) => string;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

interface TurnstileFieldProps {
  siteKey: string;
  resetKey: number;
  onToken: (token: string) => void;
  onError: () => void;
}

export const TurnstileField: React.FC<TurnstileFieldProps> = ({
  siteKey,
  resetKey,
  onToken,
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!siteKey || !containerRef.current) return undefined;
    let active = true;
    let widgetId: string | undefined;
    let scriptElement: HTMLScriptElement | null = null;
    const renderChallenge = () => {
      if (!active || !containerRef.current || !window.turnstile) return;
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: onToken,
        'error-callback': onError,
        'expired-callback': () => onToken(''),
        theme: 'light',
      });
    };
    const handleLoad = () => {
      if (scriptElement) scriptElement.dataset.loaded = 'true';
      renderChallenge();
    };
    const handleError = () => {
      if (scriptElement) scriptElement.dataset.failed = 'true';
      onError();
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile]');
    scriptElement = existing;
    if (window.turnstile) {
      renderChallenge();
    } else if (existing) {
      if (existing.dataset.failed === 'true') {
        onError();
      } else if (existing.dataset.loaded === 'true') {
        renderChallenge();
      } else {
        existing.addEventListener('load', handleLoad, { once: true });
        existing.addEventListener('error', handleError, { once: true });
      }
    } else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.turnstile = 'true';
      scriptElement = script;
      script.addEventListener('load', handleLoad, { once: true });
      script.addEventListener('error', handleError, { once: true });
      document.head.append(script);
    }

    return () => {
      active = false;
      if (scriptElement) {
        scriptElement.removeEventListener('load', handleLoad);
        scriptElement.removeEventListener('error', handleError);
      }
      if (widgetId) window.turnstile?.remove(widgetId);
    };
  }, [onError, onToken, resetKey, siteKey]);

  if (!siteKey) return null;
  return (
    <div className="space-y-1">
      <div ref={containerRef} role="group" aria-label="Anti-abuse verification challenge" />
      <p className="text-xs text-slate-700">Protected by Cloudflare Turnstile when enabled by the school server.</p>
    </div>
  );
};
