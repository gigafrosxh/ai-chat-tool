import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  createVault,
  unlockVault,
  saveVault,
  lockVault,
  vaultStatus,
} from "../web/vault.js";

const memory = new Map();
const slot = "agentfolio.vault.v1";
const password = "long unique sample phrase";
let tail = Promise.resolve();

beforeEach(() => {
  lockVault();
  memory.clear();
  Object.defineProperty(globalThis, "isSecureContext", {
    configurable: true,
    value: true,
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k, v) => memory.set(k, v),
    },
  });
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: {
      request(_name, fn) {
        const result = tail.then(fn);
        tail = result.catch(() => {});
        return result;
      },
    },
  });
});

test("password vault authenticates its contents and serializes saves", async () => {
  await assert.rejects(createVault("password", "short"));
  await createVault("password", password);
  await assert.rejects(createVault("password", password));
  await Promise.all([
    saveVault({ chat: "first" }),
    saveVault({ chat: "private-message" }),
  ]);
  assert.ok(!memory.get(slot).includes("private-message"));
  lockVault();
  await assert.rejects(saveVault({}));
  await assert.rejects(unlockVault("wrong password"));
  assert.equal(vaultStatus().unlocked, false);
  assert.deepEqual(await unlockVault(password), { chat: "private-message" });
  const tampered = JSON.parse(memory.get(slot));
  tampered.iv = btoa("012345678901");
  memory.set(slot, JSON.stringify(tampered));
  await assert.rejects(saveVault({}), /anderen Fenster/);
  await assert.rejects(unlockVault(password));
});

test("PRF vault requires user verification and the enrolled credential", async () => {
  Object.defineProperty(globalThis, "PublicKeyCredential", {
    configurable: true,
    value: class {},
  });
  const rawId = Uint8Array.of(1, 2).buffer;
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const credentials = {
    create({ publicKey }) {
      assert.equal(
        publicKey.authenticatorSelection.userVerification,
        "required",
      );
      return {
        rawId,
        getClientExtensionResults: () => ({ prf: { enabled: true } }),
      };
    },
    get({ publicKey }) {
      assert.equal(publicKey.userVerification, "required");
      assert.deepEqual(publicKey.allowCredentials[0].id, new Uint8Array(rawId));
      assert.equal(publicKey.extensions.prf.eval.first.length, 32);
      return {
        rawId,
        getClientExtensionResults: () => ({
          prf: { results: { first: secret.slice().buffer } },
        }),
      };
    },
  };
  Object.defineProperty(navigator, "credentials", {
    configurable: true,
    value: credentials,
  });
  await createVault("passkey");
  await saveVault({ projects: ["local"] });
  lockVault();
  assert.deepEqual(await unlockVault(), { projects: ["local"] });
  credentials.get = () => ({ rawId, getClientExtensionResults: () => ({}) });
  await assert.rejects(unlockVault(), /PRF/);
  assert.equal(vaultStatus().unlocked, false);
});
