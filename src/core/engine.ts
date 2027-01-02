import crypto from "crypto";
import { AgentConfig, ExecutionRecord, X402Receipt } from "../types";
import { X402PaymentHandler } from "../x402/client";

/**
 * X402TokenFaucet
 * Sybil-Resistant Testnet Gas and Settlement Token Dispenser for Autonomous Agents.
 *
 * Coordinates x402 payment verification with an in-memory ledger of execution
 * records. Each operation is fingerprinted by a SHA-256 digest of its payload so
 * that duplicate or replayed submissions can be detected and audited later.
 *
 * Records are stored only in memory for the lifetime of the instance; callers
 * that need durable history should persist the returned {@link ExecutionRecord}
 * values themselves.
 *
 * @example
 * ```ts
 * const faucet = new X402TokenFaucet({ agentId: "agent-1", accountAddress: "0xabc..." }, privateKey);
 * faucet.initialize();
 * const record = faucet.processOperation({ amount: "1000000000000000000" }, receipt);
 * console.log(faucet.getRecord(record.id));
 * ```
 */
export class X402TokenFaucet {
  private readonly config: AgentConfig;
  private readonly records: Map<string, ExecutionRecord> = new Map();
  private readonly paymentHandler: X402PaymentHandler;

  /**
   * Create a faucet instance bound to a specific agent configuration.
   *
   * @param config - Agent identity and account settings (e.g. `agentId`, `accountAddress`).
   * @param privateKey - Signing key used by the underlying {@link X402PaymentHandler}
   *   to authorize settlement on behalf of `config.accountAddress`.
   */
  constructor(config: AgentConfig, privateKey: string) {
    this.config = config;
    this.paymentHandler = new X402PaymentHandler(privateKey, config.accountAddress);
  }

  /**
   * Log that the faucet is ready to process operations for the configured agent.
   *
   * Purely informational: it performs no network calls and does not mutate the
   * in-memory record ledger. Safe to call once after construction; calling it
   * multiple times simply emits the readiness line again.
   */
  public initialize(): void {
    console.log(`[X402TokenFaucet] Initialized for agent ${this.config.agentId} on Kite Network (chainId: 2368)`);
  }

  /**
   * Record an operation payload, optionally attaching an x402 receipt.
   *
   * Generates a random operation id, hashes the serialized payload with SHA-256,
   * and stores the resulting record. The record status is `"VERIFIED"` when a
   * receipt is supplied and `"PENDING"` otherwise; receipt validation itself is
   * assumed to have happened upstream.
   *
   * Note that this method always appends a new record: it does not reject
   * payloads whose digest matches an existing record, so callers that need
   * replay protection should compare `payloadDigest` values themselves.
   *
   * @param payload - Arbitrary operation payload; serialized with `JSON.stringify`
   *   before hashing, so key order affects the resulting digest.
   * @param receipt - Optional x402 settlement receipt proving payment for this operation.
   * @returns The newly created {@link ExecutionRecord}, already persisted in memory.
   */
  public processOperation(payload: Record<string, unknown>, receipt?: X402Receipt): ExecutionRecord {
    const id = `op_${crypto.randomBytes(8).toString("hex")}`;
    const payloadStr = JSON.stringify(payload);
    const digest = crypto.createHash("sha256").update(payloadStr).digest("hex");

    const record: ExecutionRecord = {
      id,
      status: receipt ? "VERIFIED" : "PENDING",
      timestamp: Date.now(),
      payloadDigest: digest,
      receipt,
    };

    this.records.set(id, record);
    return record;
  }

  /**
   * Look up a previously recorded operation by its generated id.
   *
   * @param id - Operation id returned by {@link processOperation} (e.g. `op_1a2b3c4d5e6f7a8b`).
   * @returns The matching record, or `undefined` if no record exists for `id`.
   */
  public getRecord(id: string): ExecutionRecord | undefined {
    return this.records.get(id);
  }

  /**
   * Summarize the in-memory ledger.
   *
   * Counts every record currently stored on this instance; since the ledger is
   * never pruned, `totalRecords` grows monotonically until the instance is
   * discarded.
   *
   * @returns `totalRecords` — number of stored operations; `verifiedCount` —
   *   number of those whose status is `"VERIFIED"` (i.e. backed by a receipt).
   */
  public getStats(): { totalRecords: number; verifiedCount: number } {
    let verified = 0;
    for (const rec of this.records.values()) {
      if (rec.status === "VERIFIED") verified++;
    }
    return { totalRecords: this.records.size, verifiedCount: verified };
  }
}
