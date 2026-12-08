import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import type { OAuthIdentity, OAuthResult } from './oauthIdentity';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_DISCOVERY = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
};

export class GoogleAppleOAuthAdapter implements OAuthIdentity {
  async isAppleSignInAvailable(): Promise<boolean> {
    if (Platform.OS !== 'ios') return false;
    return AppleAuthentication.isAvailableAsync().catch(() => false);
  }

  async signInWithApple(): Promise<OAuthResult> {
    const available = await this.isAppleSignInAvailable();
    if (!available) {
      throw new Error('Sign in with Apple is only available on iOS 13+ devices.');
    }

    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });

    if (!credential.identityToken) {
      throw new Error('Apple Sign-In did not return an identity token.');
    }

    const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
      .filter(Boolean)
      .join(' ')
      .trim();

    return {
      provider: 'apple',
      idToken: credential.identityToken,
      email: credential.email ?? undefined,
      fullName: fullName || undefined,
    };
  }

  async signInWithGoogle(): Promise<OAuthResult> {
    const clientId =
      Platform.OS === 'ios'
        ? process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
        : process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;

    if (!clientId) {
      throw new Error(
        'Google Sign-In client ID is not configured in environment (.env). Use Email/Password or configure EXPO_PUBLIC_GOOGLE_*_CLIENT_ID.',
      );
    }

    const redirectUri = AuthSession.makeRedirectUri({ scheme: 'driversafety' });
    const request = new AuthSession.AuthRequest({
      clientId,
      scopes: ['openid', 'profile', 'email'],
      responseType: AuthSession.ResponseType.IdToken,
      redirectUri,
    });

    const result = await request.promptAsync(GOOGLE_DISCOVERY);
    if (result.type !== 'success' || !result.params?.id_token) {
      throw new Error(result.type === 'cancel' ? 'Google Sign-In canceled.' : 'Google Sign-In failed.');
    }

    return {
      provider: 'google',
      idToken: result.params.id_token,
    };
  }
}
