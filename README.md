# kite-x402-token-faucet

[![KiteAI Ecosystem](https://img.shields.io/badge/Ecosystem-KiteAI-blue.svg)](https://gokite.ai)
[![Protocol](https://img.shields.io/badge/Protocol-x402-purple.svg)](https://x402.org)
[![Network](https://img.shields.io/badge/Network-Kite_Testnet_(2368)-green.svg)](https://rpc-testnet.gokite.ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> Sybil-Resistant Testnet Gas and Settlement Token Dispenser for Autonomous Agents

---

## 🌟 Overview

**`kite-x402-token-faucet`** is an open-source, production-grade protocol component designed for the **KiteAI** autonomous agent economy. Built directly on top of the **HTTP 402 (x402)** micro-settlement standard and Kite Chain (`eip155:2368`), this module provides seamless, cryptographic payment verification, state synchronization, and verifiable computation for decentralized AI agents.

### 🎯 Key Highlights
* **Native x402 Integration**: Out-of-the-box support for RFC-compliant HTTP 402 payment challenges and instantaneous signed receipt generation.
* **Autonomous Agent Readiness**: Designed for unattended AI worker swarms, orchestrators, and automated DeFi / DePIN pipelines.
* **Tamper-Resistant Verification**: Cryptographically anchored digests ensuring data integrity across high-concurrency RPC invocations.
* **Zero External Bloat**: Clean TypeScript architecture with minimal dependencies, optimized for edge nodes and serverless runtimes.

---

## 🏗️ Architecture

```
[ AI Agent Client / Consumer ]
            |
            | 1. HTTP Request (No Payment)
            v
[ X402TokenFaucet Gateway ]
            |
            | 2. HTTP 402 Payment Required (WWW-Authenticate: x402 ...)
            v
[ Client signs x402 Receipt (Kite Chain) ]
            |
            | 3. Retry with X-Payment-Receipt: <signature>
            v
[ X402TokenFaucet Verified Execution & State Anchor ]
```

---

## 📦 Installation

```bash
# Clone the repository
git clone https://github.com/terriblehog/kite-x402-token-faucet.git
cd kite-x402-token-faucet

# Install dependencies
npm install
```

---

## 🚀 Quick Start

The example below wires up a single agent, initializes the engine, and runs one
`agent_inference` operation. Each configuration field is annotated inline so the
snippet can be used as a reference when integrating into your own orchestrator.

```typescript
import { X402TokenFaucet, X402PaymentHandler } from "@terriblehog/kite-x402-token-faucet";

/**
 * Agent configuration passed to the {@link X402TokenFaucet} constructor.
 *
 * - `agentId`            Stable identifier used to scope receipts and digests.
 * - `accountAddress`     0x-prefixed Kite Chain address that receives the dispensed tokens.
 * - `rpcEndpoint`        http(s) URL of the Kite Chain JSON-RPC node.
 * - `settlementThreshold` Minimum amount (in wei, as a `bigint`) that triggers settlement.
 * - `timeoutMs`          Per-RPC-call timeout in milliseconds; must be a positive finite number.
 */
const config = {
  agentId: "agent-alpha-01",
  accountAddress: "0xYourKiteAddress...",
  rpcEndpoint: "https://rpc-testnet.gokite.ai",
  settlementThreshold: 1000000n,
  timeoutMs: 5000,
};

// 1. Initialize the engine. The private key signs x402 receipts and must be
//    provided via the environment, never hard-coded.
const engine = new X402TokenFaucet(config, process.env.AGENT_PRIVATE_KEY!);
engine.initialize();

// 2. Process an autonomous task. `action` must be a known action name and
//    `parameters` must be a plain object; both are validated before any state
//    mutation occurs.
const result = engine.processOperation({
  action: "agent_inference",
  parameters: { model: "deepseek-r1", context_window: 8192 }
});

// 3. `payloadDigest` is a deterministic, tamper-evident digest of the result
//    payload and can be anchored or logged for auditing.
console.log("Execution Digest:", result.payloadDigest);
```

> **Note:** The first request from an unauthenticated client receives an HTTP
> `402 Payment Required` response with a `WWW-Authenticate: x402 ...` challenge.
> The client signs the challenge and retries the same request with the
> `X-Payment-Receipt: <signature>` header to complete the handshake.

---

## 🛡️ Configuration Validation & Error Handling

`X402TokenFaucet` validates its configuration at construction time and fails fast with a descriptive error instead of propagating malformed values into RPC calls:

* **`accountAddress`** must be a non-empty, `0x`-prefixed hexadecimal address; empty or truncated values are rejected.
  * Rejected: `""`, `"0x"`, `"0x123"`.
  * Accepted: `"0xYourKiteAddress..."` (a full 40-hex-character address).
* **`rpcEndpoint`** must be a well-formed `http(s)` URL; invalid or missing schemes are rejected.
  * Rejected: `"rpc-testnet.gokite.ai"`, `"ftp://rpc-testnet.gokite.ai"`.
  * Accepted: `"https://rpc-testnet.gokite.ai"`.
* **`timeoutMs`** must be a finite, positive number; `0`, negative, and `NaN` values are rejected.
  * Rejected: `0`, `-1`, `Number.NaN`, `Number.POSITIVE_INFINITY`.
  * Accepted: `5000`.
* **`settlementThreshold`** must be a `bigint` (use the `1000000n` literal form) — passing a `number` raises a type error.
  * Rejected: `1000000` (a `number`).
  * Accepted: `1000000n`.

At call time:

* `processOperation` throws a descriptive error when `action` is empty/unknown or when `parameters` is not a plain object.
  * Rejected: `{ action: "", parameters: {} }`, `{ action: "unknown_action", parameters: {} }`, `{ action: "agent_inference", parameters: null }`.
* A missing or malformed `X-Payment-Receipt` header is rejected before any state mutation, so retries remain idempotent.
  * Rejected: missing header, `X-Payment-Receipt: not-a-signature`.
* Failed x402 receipt verification surfaces as a rejected promise with the underlying reason rather than failing silently.
  * Example: an expired or mismatched-signature receipt rejects with the verifier's reason string.

### 🧪 Example Assertions

The edge cases above are covered by the following test-style assertions, which can be dropped into your existing Vitest/Jest suite:

```typescript
import { describe, expect, it } from "vitest";
import { X402TokenFaucet } from "@terriblehog/kite-x402-token-faucet";

const baseConfig = {
  agentId: "agent-alpha-01",
  accountAddress: "0xYourKiteAddress...",
  rpcEndpoint: "https://rpc-testnet.gokite.ai",
  settlementThreshold: 1000000n,
  timeoutMs: 5000,
};

describe("X402TokenFaucet config validation", () => {
  it.each(["", "0x", "0x123"])("rejects malformed accountAddress %p", (accountAddress) => {
    expect(() => new X402TokenFaucet({ ...baseConfig, accountAddress }, "0xkey")).toThrow();
  });

  it.each(["rpc-testnet.gokite.ai", "ftp://rpc-testnet.gokite.ai"])(
    "rejects malformed rpcEndpoint %p",
    (rpcEndpoint) => {
      expect(() => new X402TokenFaucet({ ...baseConfig, rpcEndpoint }, "0xkey")).toThrow();
    }
  );

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects non-positive or non-finite timeoutMs %p",
    (timeoutMs) => {
      expect(() => new X402TokenFaucet({ ...baseConfig, timeoutMs }, "0xkey")).toThrow();
    }
  );

  it("requires settlementThreshold to be a bigint", () => {
    const bad = { ...baseConfig, settlementThreshold: 1000000 as unknown as bigint };
    expect(() => new X402TokenFaucet(bad, "0xkey")).toThrow();
  });
});
```

---
