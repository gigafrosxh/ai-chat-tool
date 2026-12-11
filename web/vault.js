// One encrypted workspace per browser origin. No provider credentials are stored here.
const SLOT = "agentfolio.vault.v1";
const COST = 600000;
const utf8 = new TextEncoder();
let session = null;
let generation = 0;

const bytes = (length) => crypto.getRandomValues(new Uint8Array(length));
function encode(value) {
  const view = new Uint8Array(value);
  let result = "";
  for (let i = 0; i < view.length; i += 16384) {
    result += String.fromCharCode(...view.subarray(i, i + 16384));
  }
  return btoa(result);
}
const decode = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
function stored() {
  return localStorage.getItem(SLOT);
}
function parse(raw) {
  const record = JSON.parse(raw);
  if (
    record?.version !== 1 ||
    !["passkey", "password"].includes(record.method) ||
    typeof record.salt !== "string" ||
    decode(record.salt).length !== 32
  ) {
    throw new Error("Unbekanntes Tresorformat.");
  }
  return record;
}
function header(record) {
  return utf8.encode(
    JSON.stringify([1, record.method, record.salt, record.credential ?? null]),
  );
}
function checkContext() {
  if (!globalThis.isSecureContext || !crypto.subtle || !navigator.locks) {
    throw new Error(
      "Der Tresor benötigt einen sicheren Ursprung mit Web Crypto und Web Locks.",
    );
  }
}
function requirePasskey() {
  if (!globalThis.PublicKeyCredential || !navigator.credentials) {
    throw new Error(
      "Dieser Browser unterstützt keine Passkeys. Verwende den Passwort-Tresor.",
    );
  }
}
async function keyFor(record, password) {
  const salt = decode(record.salt);
  if (record.method === "password") {
    if (typeof password !== "string") throw new Error("Passwort erforderlich.");
    const base = await crypto.subtle.importKey(
      "raw",
      utf8.encode(password),
      "PBKDF2",
      false,
      ["deriveKey"],
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: COST },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  }
  requirePasskey();
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: bytes(32),
      allowCredentials: [{ type: "public-key", id: decode(record.credential) }],
      userVerification: "required",
      extensions: { prf: { eval: { first: salt } } },
    },
  });
  const output = assertion?.getClientExtensionResults()?.prf?.results?.first;
  if (
    !output ||
    output.byteLength !== 32 ||
    encode(assertion.rawId) !== record.credential
  ) {
    throw new Error(
      "Kein PRF-Schlüssel verfügbar. Für einen neuen Tresor kannst du ein Passwort wählen.",
    );
  }
  try {
    return await crypto.subtle.importKey("raw", output, "AES-GCM", false, [
      "encrypt",
      "decrypt",
    ]);
  } finally {
    new Uint8Array(output).fill(0);
  }
}
async function seal(record, key, state) {
  const iv = bytes(12);
  const plaintext = utf8.encode(JSON.stringify(state));
  try {
    const data = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: header(record) },
      key,
      plaintext,
    );
    return JSON.stringify({ ...record, iv: encode(iv), data: encode(data) });
  } finally {
    plaintext.fill(0);
  }
}
function assertGeneration(expected) {
  if (generation !== expected)
    throw new Error("Tresor wurde zwischenzeitlich gesperrt.");
}
export function vaultStatus() {
  const raw = stored();
  return {
    exists: raw !== null,
    unlocked: session !== null,
    method: raw === null ? null : parse(raw).method,
  };
}
export function lockVault() {
  generation++;
  session = null;
}
export async function createVault(method, password) {
  checkContext();
  if (stored() !== null) throw new Error("Es existiert bereits ein Tresor.");
  if (!["passkey", "password"].includes(method))
    throw new Error("Ungültige Entsperrmethode.");
  if (
    method === "password" &&
    (typeof password !== "string" || [...password].length < 16)
  ) {
    throw new Error("Bitte verwende ein Passwort mit mindestens 16 Zeichen.");
  }
  const expected = ++generation;
  const record = { version: 1, method, salt: encode(bytes(32)) };
  if (method === "passkey") {
    requirePasskey();
    const credential = await navigator.credentials.create({
      publicKey: {
        challenge: bytes(32),
        rp: { name: "Agentfolio" },
        user: {
          id: bytes(32),
          name: "workspace",
          displayName: "Lokaler Arbeitsbereich",
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: {
          residentKey: "required",
          userVerification: "required",
        },
        attestation: "none",
        extensions: { prf: {} },
      },
    });
    if (!credential?.getClientExtensionResults()?.prf?.enabled) {
      throw new Error(
        "Dieser Passkey unterstützt keine PRF-Verschlüsselung. Wähle den Passwort-Tresor.",
      );
    }
    record.credential = encode(credential.rawId);
  }
  const key = await keyFor(record, password);
  const raw = await seal(record, key, null);
  await navigator.locks.request(SLOT, () => {
    assertGeneration(expected);
    if (stored() !== null) throw new Error("Es existiert bereits ein Tresor.");
    localStorage.setItem(SLOT, raw);
    session = { record, key, raw };
  });
}
export async function unlockVault(password) {
  checkContext();
  const raw = stored();
  if (raw === null) throw new Error("Kein Tresor vorhanden.");
  lockVault();
  const expected = generation;
  const record = parse(raw);
  const key = await keyFor(record, password);
  let plaintext;
  try {
    plaintext = new Uint8Array(
      await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: decode(record.iv),
          additionalData: header(record),
        },
        key,
        decode(record.data),
      ),
    );
  } catch {
    throw new Error(
      "Entsperren fehlgeschlagen. Prüfe deine Eingabe und die Tresordaten.",
    );
  }
  try {
    assertGeneration(expected);
    if (stored() !== raw)
      throw new Error("Tresor geändert. Bitte erneut entsperren.");
    const state = JSON.parse(new TextDecoder().decode(plaintext));
    session = { record, key, raw };
    return state;
  } finally {
    plaintext.fill(0);
  }
}
export async function saveVault(state) {
  const current = session;
  if (!current) throw new Error("Der Tresor ist gesperrt.");
  const snapshot = structuredClone(state);
  return navigator.locks.request(SLOT, async () => {
    if (session !== current) throw new Error("Der Tresor ist gesperrt.");
    if (stored() !== current.raw)
      throw new Error(
        "Tresor in einem anderen Fenster geändert. Bitte erneut entsperren.",
      );
    const raw = await seal(current.record, current.key, snapshot);
    if (session !== current) throw new Error("Der Tresor ist gesperrt.");
    localStorage.setItem(SLOT, raw);
    current.raw = raw;
  });
}
