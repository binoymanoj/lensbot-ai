export const clientEnv = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api',
  appName: process.env.NEXT_PUBLIC_APP_NAME || 'LensBot Support',
  googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '',
} as const;
