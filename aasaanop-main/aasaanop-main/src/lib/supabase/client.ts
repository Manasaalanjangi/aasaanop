import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl) {
  throw new Error("VITE_SUPABASE_URL is missing. Application cannot initialize without a backend endpoint.");
}

if (!import.meta.env.VITE_SUPABASE_URL) {
  console.warn("VITE_SUPABASE_URL not found in env, using hardcoded fallback: https://api.aasaanop.com");
}

export const supabase = createClient<Database>(
  supabaseUrl,
  supabaseAnonKey || '',
  {
    auth: {
      storage: localStorage,
      persistSession: true,
      autoRefreshToken: true,
    },
    global: {
      fetch: async (url, options) => {
        let finalUrl = url.toString();

        // FORCIBLY REWRITE DOMAIN if it contains supabase.co
        if (finalUrl.includes('djpihxmlawigeyqrojgq.supabase.co')) {
          finalUrl = finalUrl.replace('djpihxmlawigeyqrojgq.supabase.co', 'api.aasaanop.com');
        }

        const isAuthRequest = finalUrl.includes('/auth/v1/');
        const isAasaanopApi = finalUrl.includes('api.aasaanop.com');

        // Only process requests directed at our Supabase infrastructure
        if (!isAasaanopApi) return fetch(url, options);

        let token = null;
        // Do NOT manually inject tokens for Auth service calls (SDK handles these better)
        if (typeof window !== 'undefined' && !isAuthRequest) {
          const path = window.location.pathname;

          const extractJsonToken = (key: string) => {
            try {
              const str = localStorage.getItem(key);
              if (str) {
                const parsed = JSON.parse(str);
                const t = parsed?.access_token || parsed?.token || null;
                if (t && t.split('.').length === 3) return t;
              }
            } catch {
              return null;
            }
            return null;
          };

          // Priority: Local over global to handle specialized dashboards
          if (path.startsWith('/doctor')) token = extractJsonToken('doctor_token');
          else if (path.startsWith('/hospital')) token = extractJsonToken('hospital_token');
          else if (path.startsWith('/clinic')) token = extractJsonToken('clinic_token');
          else if (path.startsWith('/admin')) token = extractJsonToken('admin_token');

          if (!token) {
            token = localStorage.getItem('auth_token');
            if (token && token.split('.').length !== 3) token = null;
          }

          if (!token) {
            const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
            if (projectId) token = extractJsonToken(`sb-${projectId}-auth-token`);
          }

          // FINAL FALLBACK: Search all localStorage keys for anything that looks like an auth token
          if (!token) {
            for (let i = 0; i < localStorage.length; i++) {
              const key = localStorage.key(i) || "";
              if (key.includes("-auth-token") || key.includes("_token")) {
                const possibleToken = extractJsonToken(key);
                if (possibleToken) {
                  token = possibleToken;
                  break;
                }
              }
            }
          }
        }

        const modifiedOptions = { ...options };
        const headers = new Headers(modifiedOptions.headers);

        // ALWAYS inject apikey if we have it, and it's missing from headers
        if (!headers.has('apikey') && supabaseAnonKey) {
          headers.set('apikey', supabaseAnonKey);
        }

        // Always use role token when found — overrides SDK's anon fallback
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        } else if (!headers.has('Authorization')) {
          if (supabaseAnonKey && supabaseAnonKey.length > 10) {
            headers.set('Authorization', `Bearer ${supabaseAnonKey}`);
          }
        }

        modifiedOptions.headers = headers;
        
        // DEBUG: Log failing RPC requests
        if (finalUrl.includes('/rpc/')) {
          const originalFetch = fetch;
          return originalFetch(finalUrl, modifiedOptions).then(response => {
            if (!response.ok && response.status === 400 && import.meta.env.DEV) {
              console.error(`[Supabase 400 Error] URL: ${finalUrl}`, {
                headers: Object.fromEntries(headers.entries()),
                status: response.status
              });
              // Try to read body for more info
              response.clone().json().then(body => {
                console.error(`[Supabase 400 Body]`, body);
              }).catch(() => {});
            }
            return response;
          });
        }

        return fetch(finalUrl, modifiedOptions);
      }
    }
  }
);
