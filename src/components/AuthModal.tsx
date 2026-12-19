import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X, AlertCircle } from 'lucide-react';
import {
  fetchGithubAuthUrl,
  fetchMetaAuthUrl,
  fetchSession,
  fetchSupabaseProviderStatus,
  getSupabaseOAuthUrl,
  loginWithEmail,
  registerWithEmail,
  triggerOAuthProvider,
} from '../lib/api.ts';
import type { UserProfile } from '../types.ts';

type SocialProvider = 'google' | 'microsoft' | 'meta' | 'github';

interface AuthModalProps {
  isOpen: boolean;
  supabaseConfigured: boolean;
  metaConfigured: boolean;
  githubConfigured: boolean;
  externalError?: string;
  onClearExternalError?: () => void;
  onClose: () => void;
  onSuccess: (user: UserProfile) => void;
}

const AVATAR_EMOJIS = ['🛍️', '🧑‍💼', '🎨', '🌿', '🏺', '⚡', '🧵', '📚'];

const PROVIDER_LABELS: Record<SocialProvider, string> = {
  google: 'Google',
  microsoft: 'Microsoft',
  meta: 'Meta',
  github: 'GitHub',
};

export function AuthModal({
  isOpen,
  supabaseConfigured,
  metaConfigured,
  githubConfigured,
  externalError,
  onClearExternalError,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState('🛍️');
  const [error, setError] = useState('');
  const [providerMessage, setProviderMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [connectingProvider, setConnectingProvider] = useState<SocialProvider | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        setProviderMessage('');
        setError('');
        void fetchSession()
          .then((session) => {
            if (session.user) {
              onSuccess(session.user);
            } else {
              setProviderMessage('Sign-in completed, please refresh if your account does not appear.');
            }
          })
          .catch(() => {
            setError('Could not load your signed-in session. Please try again.');
          });
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnectingProvider(null);
        setProviderMessage(
          typeof event.data?.error === 'string' && event.data.error
            ? event.data.error
            : 'Sign-in could not be completed.',
        );
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onSuccess]);

  useEffect(() => {
    if (externalError) {
      setProviderMessage(externalError);
    }
  }, [externalError]);

  if (!isOpen) return null;

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setProviderMessage('');
    setLoading(true);
    try {
      if (mode === 'signin') {
        const res = await loginWithEmail(email, password);
        onSuccess(res.user);
      } else {
        const res = await registerWithEmail({
          email,
          password,
          displayName,
          avatarEmoji,
        });
        onSuccess(res.user);
      }
      setEmail('');
      setPassword('');
      setDisplayName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const openOAuthPopup = (provider: SocialProvider, url: string) => {
    const label = PROVIDER_LABELS[provider];
    const width = 600;
    const height = 700;
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
    const popup = window.open(
      url,
      `${provider}_oauth_popup`,
      `width=${width},height=${height},left=${left},top=${top}`,
    );

    if (!popup) {
      // Only fall back to same-tab navigation when top-level; iframes cannot render OAuth consent screens.
      if (window.self === window.top) {
        window.location.assign(url);
        return;
      }
      setConnectingProvider(null);
      setProviderMessage(`Please allow popups in your browser to sign in with ${label}.`);
      return;
    }

    popupRef.current = popup;
    stopPolling();
    pollTimerRef.current = window.setInterval(async () => {
      let isClosed = false;
      try {
        isClosed = popup.closed;
      } catch {
        // Cross-origin OAuth pages (e.g. Google/Microsoft) enforce COOP; stop polling and wait for postMessage.
        stopPolling();
        return;
      }
      if (!isClosed) return;
      stopPolling();
      popupRef.current = null;
      setConnectingProvider(null);
      try {
        const session = await fetchSession();
        if (session.user) {
          onSuccess(session.user);
        }
      } catch {
        // ignore transient error when popup closes manually
      }
    }, 500);
  };

  const handleCancelConnecting = () => {
    stopPolling();
    popupRef.current = null;
    setConnectingProvider(null);
  };

  const handleCloseModal = () => {
    handleCancelConnecting();
    onClose();
  };

  const startDirectPopupOAuth = async (provider: 'meta' | 'github') => {
    const label = PROVIDER_LABELS[provider];
    setConnectingProvider(provider);
    try {
      const data = provider === 'meta' ? await fetchMetaAuthUrl() : await fetchGithubAuthUrl();
      if (!data.enabled || !data.url) {
        setConnectingProvider(null);
        setProviderMessage(
          data.message || `${label} sign-in is currently unavailable. Please try another sign-in option.`,
        );
        return;
      }
      openOAuthPopup(provider, data.url);
    } catch (err) {
      setConnectingProvider(null);
      setProviderMessage(
        err instanceof Error ? err.message : `${label} sign-in could not be started.`,
      );
    }
  };

  const startSupabasePopupOAuth = async (provider: SocialProvider) => {
    const label = PROVIDER_LABELS[provider];
    setConnectingProvider(provider);
    try {
      const status = await fetchSupabaseProviderStatus().catch(() => null);
      if (status?.providers && !status.providers[provider]) {
        setConnectingProvider(null);
        setProviderMessage(
          `${label} sign-in is not enabled in your Supabase project yet. Enable ${label} in Authentication > Providers, or sign in with Google, Microsoft, or Email.`,
        );
        return;
      }

      const oauthUrl = await getSupabaseOAuthUrl(provider);
      if (!oauthUrl) {
        setConnectingProvider(null);
        await triggerOAuthProvider(provider);
        return;
      }
      openOAuthPopup(provider, oauthUrl);
    } catch (err) {
      setConnectingProvider(null);
      setProviderMessage(
        err instanceof Error ? err.message : `${label} sign-in could not be started.`,
      );
    }
  };

  const handleProvider = async (provider: SocialProvider) => {
    setError('');
    setProviderMessage('');
    onClearExternalError?.();

    if (provider === 'meta' && (metaConfigured || !supabaseConfigured)) {
      await startDirectPopupOAuth('meta');
      return;
    }
    if (provider === 'github' && (githubConfigured || !supabaseConfigured)) {
      await startDirectPopupOAuth('github');
      return;
    }
    if (supabaseConfigured) {
      await startSupabasePopupOAuth(provider);
      return;
    }

    try {
      await triggerOAuthProvider(provider);
    } catch (err) {
      setProviderMessage(
        err instanceof Error
          ? err.message
          : 'This sign-in provider is currently unavailable.',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-white border border-[#E3DFD7] rounded-xl shadow-lg">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E3DFD7] bg-[#FAF9F6]">
          <div>
            <h2 id="auth-modal-title" className="font-display text-xl font-semibold text-[#18181B]">
              {mode === 'signin' ? 'Sign in to Aliet Mart' : 'Create your account'}
            </h2>
            <p className="text-xs text-[#52525B] mt-0.5">
              Supabase Authentication Providers · Email &amp; Password
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Close sign in dialog"
            className="p-2 text-[#52525B] hover:text-[#18181B] rounded-lg hover:bg-[#EFECE6] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1.15fr_1fr]">
          {/* Left Column: Segmented Switch + Email & Password Form */}
          <div className="p-6 space-y-4 md:border-r border-b md:border-b-0 border-[#E3DFD7]">
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFECE6] rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError('');
                  setProviderMessage('');
                }}
                className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError('');
                  setProviderMessage('');
                }}
                className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white text-[#18181B] shadow-xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <>
                  <div>
                    <label htmlFor="auth-display-name" className="block text-sm font-medium text-[#18181B] mb-1">
                      Full Name
                    </label>
                    <input
                      id="auth-display-name"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Mercer"
                      className="w-full px-3.5 py-2 text-sm bg-white border border-[#D4CFC4] rounded-lg focus:outline-none focus:border-[#14532D]"
                    />
                  </div>

                  <div>
                    <span className="block text-sm font-medium text-[#18181B] mb-1.5">
                      Choose Emoji Avatar
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {AVATAR_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => setAvatarEmoji(emoji)}
                          aria-label={`Select ${emoji} avatar`}
                          className={`w-9 h-9 text-base flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            avatarEmoji === emoji
                              ? 'bg-[#14532D] border-[#14532D]'
                              : 'bg-[#FAF9F6] border-[#E3DFD7] hover:bg-[#EFECE6]'
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-[#18181B] mb-1">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CFC4] rounded-lg focus:outline-none focus:border-[#14532D]"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-[#18181B] mb-1">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4CFC4] rounded-lg focus:outline-none focus:border-[#14532D]"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 bg-[#FEE2E2] border border-[#DC2626]/30 rounded-lg text-xs text-[#991B1B] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#14532D] rounded-lg hover:bg-[#0F3F22] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'signin'
                    ? 'Sign In with Email'
                    : 'Create Account'}
              </button>
            </form>
          </div>

          {/* Right Column: OAuth Providers */}
          <div className="p-6 bg-[#FAF9F6] flex flex-col justify-center space-y-3">
            <p className="text-xs font-medium text-[#52525B] text-center">
              Or continue with a provider
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={connectingProvider !== null}
                onClick={() => handleProvider('google')}
                className="w-full flex items-center justify-center gap-3 px-4 py-2.5 text-sm font-medium text-[#18181B] bg-white border border-[#E3DFD7] rounded-lg hover:bg-[#EFECE6]/50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{connectingProvider === 'google' ? 'Connecting to Google...' : 'Continue with Google'}</span>
              </button>

              <button
                type="button"
                disabled={connectingProvider !== null}
                onClick={() => handleProvider('microsoft')}
                className="w-full flex items-center justify-center gap-3 px-4 py-2.5 text-sm font-medium text-[#18181B] bg-white border border-[#E3DFD7] rounded-lg hover:bg-[#EFECE6]/50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
                  <rect x="1" y="1" width="9" height="9" fill="#F25022" />
                  <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
                  <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
                  <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
                </svg>
                <span>{connectingProvider === 'microsoft' ? 'Connecting to Microsoft...' : 'Continue with Microsoft'}</span>
              </button>

              <button
                type="button"
                disabled={connectingProvider !== null}
                onClick={() => handleProvider('meta')}
                className="w-full flex items-center justify-center gap-3 px-4 py-2.5 text-sm font-medium text-[#18181B] bg-white border border-[#E3DFD7] rounded-lg hover:bg-[#EFECE6]/50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#0866FF"
                    d="M24 12.073c0-6.627-5.373-12-12-12S0 5.446 0 12.073c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073Z"
                  />
                </svg>
                <span>{connectingProvider === 'meta' ? 'Connecting to Meta...' : 'Continue with Meta'}</span>
              </button>

              <button
                type="button"
                disabled={connectingProvider !== null}
                onClick={() => handleProvider('github')}
                className="w-full flex items-center justify-center gap-3 px-4 py-2.5 text-sm font-medium text-[#18181B] bg-white border border-[#E3DFD7] rounded-lg hover:bg-[#EFECE6]/50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#18181B"
                    d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
                  />
                </svg>
                <span>{connectingProvider === 'github' ? 'Connecting to GitHub...' : 'Continue with GitHub'}</span>
              </button>
            </div>

            {connectingProvider && (
              <button
                type="button"
                onClick={handleCancelConnecting}
                className="text-xs text-[#52525B] hover:text-[#18181B] underline mx-auto cursor-pointer"
              >
                Cancel sign-in
              </button>
            )}

            {providerMessage && (
              <div
                role="status"
                className="p-3 bg-[#FEF3C7] border border-[#F59E0B]/40 rounded-lg text-xs text-[#92400E] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{providerMessage}</span>
              </div>
            )}

            <p className="text-[11px] text-[#71717A] text-center pt-1">
              By continuing, you agree to our{' '}
              <a
                href="/terms"
                className="text-[#14532D] hover:underline"
              >
                Terms
              </a>{' '}
              and{' '}
              <a
                href="/privacy"
                className="text-[#14532D] hover:underline"
              >
                Privacy Policy
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
