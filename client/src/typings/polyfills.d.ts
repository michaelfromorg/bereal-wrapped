interface OTPCredential extends Credential {
  code: string;
}

interface CredentialRequestOptions {
  otp: OTPOptions;
}

interface OTPOptions {
  transport: string[];
}
