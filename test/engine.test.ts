import assert from "assert";
import { X402TokenFaucet } from "../src/core/engine";
import { X402PaymentHandler } from "../src/x402/client";
import { X402PaymentRequirement } from "../src/types";

/**
 * End-to-end smoke tests for the x402 token faucet and payment handler.
 *
 * The suite exercises the full lifecycle against a mocked testnet config:
 * 1. Creating a pending operation without payment.
 * 2. Generating and verifying an x402 receipt for a payment requirement.
 * 3. Processing an operation backed by a verified receipt.
 * 4. Rejecting receipts whose payment requirement has expired.
 *
 * No real RPC calls are made: `X402TokenFaucet` is initialized with a mock
 * private key and a testnet endpoint, and `X402PaymentHandler` signs receipts
 * locally. Each step asserts on the observable state returned by the engine so
 * regressions in the pending -> verified transition or in expiry handling fail
 * fast.
 */
function runTests() {
  console.log("Running test suite for kite-x402-token-faucet...");

  // Shared mock configuration for the faucet engine. `settlementThreshold`
  // is expressed in base token units (bigint) and `timeoutMs` bounds any
  // simulated network calls.
  const config = {
    agentId: "test-agent-001",
    accountAddress: "0x1111111111111111111111111111111111111111",
    rpcEndpoint: "https://rpc-testnet.gokite.ai",
    settlementThreshold: 1000000n,
    timeoutMs: 5000,
  };

  const engine = new X402TokenFaucet(config, "mock-private-key-12345");
  engine.initialize();

  // Test 1: Operation processing without payment should queue a PENDING
  // record with a generated `op_` identifier.
  const op = engine.processOperation({ action: "test_inference", query: "kite-protocol" });
  assert.strictEqual(op.status, "PENDING");
  assert.ok(op.id.startsWith("op_"));

  // Test 2: x402 receipt generation & verification. The handler should stamp
  // the configured account as the payer and verify the receipt against the
  // matching requirement.
  const handler = new X402PaymentHandler("test-key", config.accountAddress);
  const requirement: X402PaymentRequirement = {
    scheme: "x402",
    network: "kite-testnet",
    chainId: 2368,
    payee: "0x2222222222222222222222222222222222222222",
    amount: 500000n,
    tokenAddress: "0x0000000000000000000000000000000000000000",
    nonce: "nonce-9988",
    expiry: Date.now() + 60000,
  };

  const receipt = handler.generateReceipt(requirement);
  assert.strictEqual(receipt.payer, config.accountAddress);
  assert.ok(handler.verifyReceipt(receipt, requirement));

  // Test 3: Verified operation processing. Supplying a valid receipt should
  // transition the operation to VERIFIED.
  const verifiedOp = engine.processOperation({ action: "paid_execution" }, receipt);
  assert.strictEqual(verifiedOp.status, "VERIFIED");

  // Stats should reflect both operations created above, with only the one
  // backed by a verified receipt counted as verified.
  const stats = engine.getStats();
  assert.strictEqual(stats.totalRecords, 2);
  assert.strictEqual(stats.verifiedCount, 1);

  // Test 4: Expired payment requirement must be rejected. Even though the
  // receipt is structurally valid, its expiry is in the past so verification
  // must return false.
  const expiredRequirement: X402PaymentRequirement = {
    ...requirement,
    nonce: "nonce-9989",
    expiry: Date.now() - 1000,
  };
  const expiredReceipt = handler.generateReceipt(expiredRequirement);
  assert.strictEqual(handler.verifyReceipt(expiredReceipt, expiredRequirement), false);

  console.log("✅ All kite-x402-token-faucet test assertions passed successfully!");
}

runTests();
