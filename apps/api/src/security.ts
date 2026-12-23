import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify } from "node:crypto";

export const canonicalize = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, child]) => `${JSON.stringify(key)}:${canonicalize(child)}`)
    .join(",")}}`;
};

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const argsHash = (args: Record<string, unknown>) => sha256(canonicalize(args));

const privateKey = process.env.ACTIONGATE_ED25519_PRIVATE_KEY
  ? createPrivateKey({ key: Buffer.from(process.env.ACTIONGATE_ED25519_PRIVATE_KEY, "base64"), format: "der", type: "pkcs8" })
  : generateKeyPairSync("ed25519").privateKey;
const publicKey = createPublicKey(privateKey);

export interface ApprovalClaims {
  requestId: string;
  toolName: string;
  argsHash: string;
  nonce: string;
  expiresAt: string;
}

export const mintApproval = (claims: Omit<ApprovalClaims, "nonce" | "expiresAt">, ttlMs = 60_000) => {
  const payload: ApprovalClaims = {
    ...claims,
    nonce: randomBytes(18).toString("base64url"),
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
  };
  const body = Buffer.from(canonicalize(payload)).toString("base64url");
  const signature = sign(null, Buffer.from(body), privateKey).toString("base64url");
  return { token: `${body}.${signature}`, claims: payload };
};

export const verifyApproval = (token: string): ApprovalClaims => {
  const [body, signature] = token.split(".");
  if (!body || !signature || !verify(null, Buffer.from(body), publicKey, Buffer.from(signature, "base64url"))) {
    throw new Error("Invalid approval signature");
  }
  const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as ApprovalClaims;
  if (new Date(claims.expiresAt).getTime() <= Date.now()) throw new Error("Approval receipt expired");
  return claims;
};
