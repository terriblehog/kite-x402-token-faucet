/**
 * Core Type Definitions for kite-x402-token-faucet
 * Compatible with KiteAI x402 Protocol Specifications (eip155:2368)
 */

export interface X402PaymentRequirement {
  scheme: "x402";
  network: "kite-testnet" | "kite-mainnet";
  chainId: number; // 2368 for Kite Testnet
  payee: string;
  amount: bigint;
  tokenAddress: string;
  nonce: string;
  expiry: number;
}

export interface X402Receipt {
  receiptId: string;
  payer: string;
  payee: string;
  amount: bigint;
  signature: string;
  timestamp: number;
  blockNumber?: number;
}

export interface AgentConfig {
  agentId: string;
  accountAddress: string;
  rpcEndpoint: string;
  settlementThreshold: bigint;
  timeoutMs: number;
}

export interface ExecutionRecord {
  id: string;
  status: "PENDING" | "VERIFIED" | "FAILED";
  timestamp: number;
  payloadDigest: string;
  receipt?: X402Receipt;
}

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

/**
 * Boundary guard for x402 payment requirements.
 * Rejects malformed addresses, non-positive amounts, and expired requirements.
 */
export function isValidX402PaymentRequirement(
  requirement: X402PaymentRequirement,
  now: number = Date.now(),
): boolean {
  if (!requirement || typeof requirement !== "object") {
    return false;
  }
  if (requirement.scheme !== "x402") {
    return false;
  }
  if (!Number.isInteger(requirement.chainId) || requirement.chainId <= 0) {
    return false;
  }
  if (typeof requirement.amount !== "bigint" || requirement.amount <= 0n) {
    return false;
  }
  if (!ADDRESS_PATTERN.test(requirement.payee)) {
    return false;
  }
  if (!ADDRESS_PATTERN.test(requirement.tokenAddress)) {
    return false;
  }
  if (typeof requirement.nonce !== "string" || requirement.nonce.length === 0) {
    return false;
  }
  if (!Number.isFinite(requirement.expiry) || requirement.expiry <= now) {
    return false;
  }
  return true;
}

/**
 * Boundary guard for x402 receipts.
 * Rejects empty identifiers/signatures, non-positive amounts, and invalid timestamps.
 */
export function isValidX402Receipt(receipt: X402Receipt): boolean {
  if (!receipt || typeof receipt !== "object") {
    return false;
  }
  if (typeof receipt.receiptId !== "string" || receipt.receiptId.length === 0) {
    return false;
  }
  if (!ADDRESS_PATTERN.test(receipt.payer) || !ADDRESS_PATTERN.test(receipt.payee)) {
    return false;
  }
  if (typeof receipt.amount !== "bigint" || receipt.amount <= 0n) {
    return false;
  }
  if (typeof receipt.signature !== "string" || receipt.signature.length === 0) {
    return false;
  }
  if (!Number.isFinite(receipt.timestamp) || receipt.timestamp <= 0) {
    return false;
  }
  if (
    receipt.blockNumber !== undefined &&
    (!Number.isInteger(receipt.blockNumber) || receipt.blockNumber < 0)
  ) {
    return false;
  }
  return true;
}
