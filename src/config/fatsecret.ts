export const FATSECRET_CLIENT_ID = '90fc3f11be8742fabd4e551739454465';
export const FATSECRET_CLIENT_SECRET = 'c5e14c984a264607954fefd2317d4195';

export const FATSECRET_TOKEN_URL = 'https://oauth.fatsecret.com/connect/token';
export const FATSECRET_API_URL = 'https://platform.fatsecret.com/rest/server.api';

// Token cache (in-memory). For production, prefer secure storage and a backend proxy.
let cachedAccessToken: string | null = null;
let cachedExpiryEpochMs = 0;

export function getCachedToken(): string | null {
	return cachedAccessToken && Date.now() < cachedExpiryEpochMs - 60_000 ? cachedAccessToken : null;
}

export function setCachedToken(token: string, expiresInSeconds: number) {
	cachedAccessToken = token;
	cachedExpiryEpochMs = Date.now() + expiresInSeconds * 1000;
}

// Optional proxy to bypass FatSecret IP allowlist (recommended for production).
// Set this to your deployed Cloud Function/Serverless endpoint base URL, e.g.:
// export const FATSECRET_PROXY_BASE_URL = 'https://<region>-<project>.cloudfunctions.net/api';
export const FATSECRET_PROXY_BASE_URL: string = 'https://us-central1-fitquest-6fef1.cloudfunctions.net/api';


