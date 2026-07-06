import { describe, it, expect } from "vitest";
import { encrypt, decrypt, encryptJson, decryptJson } from "./crypto";

describe("crypto utilities", () => {
  it("encrypt and decrypt a simple string", () => {
    const plain = "hello world";
    const encrypted = encrypt(plain);
    const decrypted = decrypt(encrypted);
    expect(decrypted).toBe(plain);
    expect(encrypted).not.toBe(plain);
  });

  it("encrypt and decrypt with special characters", () => {
    const plain = "hello 🌍 and 🚀! #123";
    const encrypted = encrypt(plain);
    const decrypted = decrypt(encrypted);
    expect(decrypted).toBe(plain);
  });

  it("encrypt generates different ciphertexts for the same plaintext (due to random IV)", () => {
    const plain = "hello world";
    const encrypted1 = encrypt(plain);
    const encrypted2 = encrypt(plain);
    expect(encrypted1).not.toBe(encrypted2);
  });

  it("decrypt throws on invalid format", () => {
    expect(() => {
      decrypt("invalid.payload");
    }).toThrow();
  });

  it("decrypt throws on tampered data", () => {
    const plain = "secret message";
    const encrypted = encrypt(plain);
    const parts = encrypted.split(".");

    // Modify the ciphertext part
    const tamperedData = Buffer.from(parts[2], "base64");
    tamperedData[0] ^= 1; // Flip a bit
    parts[2] = tamperedData.toString("base64");

    const tamperedPayload = parts.join(".");

    expect(() => {
      decrypt(tamperedPayload);
    }).toThrow();
  });

  it("decrypt throws on tampered auth tag", () => {
    const plain = "secret message";
    const encrypted = encrypt(plain);
    const parts = encrypted.split(".");

    // Modify the auth tag
    const tamperedTag = Buffer.from(parts[1], "base64");
    tamperedTag[0] ^= 1;
    parts[1] = tamperedTag.toString("base64");

    const tamperedPayload = parts.join(".");

    expect(() => {
      decrypt(tamperedPayload);
    }).toThrow();
  });

  it("encryptJson and decryptJson work together", () => {
    const obj = { key: "value", num: 42, bool: true, nested: { test: "data" } };
    const encrypted = encryptJson(obj);
    const decrypted = decryptJson(encrypted);
    expect(decrypted).toEqual(obj);
  });
});
