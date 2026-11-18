import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from "jose"

// Giả lập Neon Auth: cặp khoá Ed25519 cục bộ + JWKS cục bộ, không gọi mạng.
export const TEST_NEON_AUTH_URL = "https://ep-test.neon.tech/neondb/auth"
const TEST_ORIGIN = new URL(TEST_NEON_AUTH_URL).origin
const KID = "test-key"

const { publicKey, privateKey } = await generateKeyPair("EdDSA", { extractable: true })
const publicJwk = await exportJWK(publicKey)

export const testKeyResolver: JWTVerifyGetKey = createLocalJWKSet({
  keys: [{ ...publicJwk, kid: KID, alg: "EdDSA", use: "sig" }]
})

export interface TestTokenOptions {
  sub?: string
  email?: string
  name?: string
  /** Epoch seconds hoặc chuỗi tương đối như '15m'. Mặc định '15m'. */
  exp?: number | string
  issuer?: string
}

export const signTestToken = async (options: TestTokenOptions = {}): Promise<string> => {
  const {
    sub = "11111111-1111-4111-8111-111111111111",
    email = "user@example.com",
    name = "Test User",
    exp = "15m",
    issuer = TEST_ORIGIN
  } = options

  return new SignJWT({ email, name, emailVerified: true })
    .setProtectedHeader({ alg: "EdDSA", kid: KID })
    .setSubject(sub)
    .setIssuer(issuer)
    .setAudience(TEST_ORIGIN)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(privateKey)
}
