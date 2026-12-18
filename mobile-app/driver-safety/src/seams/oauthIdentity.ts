export interface OAuthResult {
  provider: 'google' | 'apple';
  idToken: string;
  email?: string;
  fullName?: string;
}

export interface OAuthIdentity {
  isAppleSignInAvailable(): Promise<boolean>;
  signInWithGoogle(): Promise<OAuthResult>;
  signInWithApple(): Promise<OAuthResult>;
}

export class FakeOAuthAdapter implements OAuthIdentity {
  public appleAvailable = true;
  public nextGoogleResult: OAuthResult | Error = {
    provider: 'google',
    idToken: 'fake-google-id-token',
    email: 'driver.google@driveguard.ai',
    fullName: 'Alex Mercer',
  };
  public nextAppleResult: OAuthResult | Error = {
    provider: 'apple',
    idToken: 'fake-apple-id-token',
    email: 'driver.apple@privaterelay.appleid.com',
    fullName: 'Alex Mercer',
  };

  async isAppleSignInAvailable(): Promise<boolean> {
    return this.appleAvailable;
  }

  async signInWithGoogle(): Promise<OAuthResult> {
    if (this.nextGoogleResult instanceof Error) {
      throw this.nextGoogleResult;
    }
    return this.nextGoogleResult;
  }

  async signInWithApple(): Promise<OAuthResult> {
    if (this.nextAppleResult instanceof Error) {
      throw this.nextAppleResult;
    }
    return this.nextAppleResult;
  }
}
