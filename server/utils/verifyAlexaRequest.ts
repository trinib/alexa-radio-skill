// Amazon requires web-hosted skills to reject anything Alexa did not sign:
// https://developer.amazon.com/docs/custom-skills/host-a-custom-skill-as-a-web-service.html
import { createVerify, X509Certificate } from "node:crypto";
import { rootCertificates } from "node:tls";

const MAX_AGE_MS = 150 * 1000;
const cache = new Map<string, X509Certificate[]>();
let roots: X509Certificate[];

const isCurrent = (cert: X509Certificate) =>
  Date.now() >= Date.parse(cert.validFrom) && Date.now() <= Date.parse(cert.validTo);
const issued = (issuer: X509Certificate, cert: X509Certificate) =>
  issuer.ca && isCurrent(issuer) && cert.checkIssued(issuer) && cert.verify(issuer.publicKey);

const checkChain = (chain: X509Certificate[]) => {
  roots = roots || rootCertificates.map((pem) => new X509Certificate(pem));
  if (!chain.length || !isCurrent(chain[0])) throw new Error("signing certificate is not current");
  if (!chain[0].checkHost("echo-api.amazon.com")) throw new Error("certificate is not for Alexa");
  for (let i = 0; i < chain.length; i++) {
    if (roots.some((root) => issued(root, chain[i]))) return;
    if (!chain[i + 1] || !issued(chain[i + 1], chain[i])) break;
  }
  throw new Error("certificate chain is not trusted");
};

const getChain = async (rawUrl: string) => {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:" || url.hostname !== "s3.amazonaws.com" || url.port
    || !url.pathname.startsWith("/echo.api/")) {
    throw new Error("bad certificate URL");
  }
  let chain = cache.get(url.href);
  if (!chain) {
    const res = await fetch(url.href, { redirect: "error" });
    if (!res.ok) throw new Error(`certificate download returned ${res.status}`);
    const pems = (await res.text()).match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || [];
    chain = pems.map((pem) => new X509Certificate(pem));
  }
  checkChain(chain);
  cache.set(url.href, chain);
  return chain;
};

export const verifyAlexaRequest = async (body: string, headers: Record<string, any>) => {
  const certUrl = headers["signaturecertchainurl"];
  const signature = headers["signature-256"];
  if (!body || !certUrl || !signature) throw new Error("missing signature");

  const [cert] = await getChain(certUrl);
  if (!createVerify("RSA-SHA256").update(body, "utf8").verify(cert.publicKey, signature, "base64")) {
    throw new Error("signature does not match");
  }

  const envelope = JSON.parse(body);
  const age = Math.abs(Date.now() - Date.parse(envelope.request?.timestamp));
  if (!(age <= MAX_AGE_MS)) throw new Error("request is too old");

  // Optional: only accept your own skill
  const skillId = process.env.ALEXA_SKILL_ID;
  const sentId = envelope.context?.System?.application?.applicationId;
  if (skillId && sentId !== skillId) throw new Error("request is for another skill");
};
