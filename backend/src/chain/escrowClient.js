// OWNER: Member 4 (Integration)
// Talks to the CommitmentEscrow smart contract on the local Hardhat blockchain.
// If the blockchain is not running or the contract is not deployed, the app still
// works in clearly-labelled OFF-CHAIN mode. We never invent transaction hashes:
// every hash shown in the UI comes from a real mined transaction receipt.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ethers } from "ethers";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTRACT_FILE = path.join(__dirname, "..", "..", "..", "shared", "escrow.json");
const RPC_URL = process.env.RPC_URL || "http://127.0.0.1:8545";

let ctx = null; // { provider, address, abi, accounts, chainId }
let lastReason = "Not connected yet";

export function isEnabled() {
  return ctx !== null;
}

export function status() {
  return ctx
    ? { enabled: true, rpcUrl: RPC_URL, address: ctx.address, chainId: ctx.chainId }
    : { enabled: false, rpcUrl: RPC_URL, reason: lastReason };
}

export async function initChain() {
  ctx = null;
  if (process.env.VERCEL && !process.env.RPC_URL) {
    lastReason = "No RPC_URL configured in serverless environment (running in off-chain mode).";
    return status();
  }
  if (!fs.existsSync(CONTRACT_FILE)) {
    lastReason = "shared/escrow.json not found. Deploy the contract first (contracts folder: npm run deploy:local).";
    return status();
  }
  try {
    const info = JSON.parse(fs.readFileSync(CONTRACT_FILE, "utf8"));

    // Quick reachability check with a 2-second timeout, so the server never hangs.
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
      signal: AbortSignal.timeout(2000),
    });
    const { result } = await res.json();
    const chainId = BigInt(result);

    const provider = new ethers.JsonRpcProvider(RPC_URL, new ethers.Network("local", chainId), { staticNetwork: true });
    const code = await provider.getCode(info.address);
    if (code === "0x") {
      throw new Error(
        `No contract at ${info.address}. The Hardhat node was probably restarted: run "npm run deploy:local" again, then click Reconnect.`
      );
    }
    const accounts = await provider.send("eth_accounts", []);
    if (!accounts || accounts.length === 0) {
      throw new Error("RPC node provides no unlocked demo accounts; running in off-chain mode.");
    }
    ctx = { provider, address: info.address, abi: info.abi, accounts, chainId: chainId.toString() };
    lastReason = null;
  } catch (e) {
    lastReason =
      e.name === "TimeoutError" || e.message === "fetch failed"
        ? `Cannot reach the blockchain node at ${RPC_URL}. Is "npm run node" running?`
        : e.message;
  }
  return status();
}

export function addressOf(accountIndex) {
  if (!ctx) return null;
  const addr = ctx.accounts[accountIndex];
  if (!addr) throw new Error(`Blockchain has no test account #${accountIndex}`);
  return addr;
}

export async function balances(actors) {
  if (!ctx) return [];
  return Promise.all(
    actors.map(async (a) => {
      const address = addressOf(a.accountIndex);
      const wei = await ctx.provider.getBalance(address);
      return { actorId: a.id, address, eth: ethers.formatEther(wei) };
    })
  );
}

// Sends one transaction from the given test account and waits until it is mined.
async function send(fromIndex, method, args, valueWei) {
  if (!ctx) throw new Error("Blockchain not connected");
  const signer = await ctx.provider.getSigner(addressOf(fromIndex));
  const contract = new ethers.Contract(ctx.address, ctx.abi, signer);
  let receipt;
  try {
    const overrides = valueWei !== undefined ? [{ value: valueWei }] : [];
    const tx = await contract[method](...args, ...overrides);
    receipt = await tx.wait();
  } catch (e) {
    let reason = e.revert?.name;
    if (!reason && e.data) {
      try { reason = contract.interface.parseError(e.data)?.name; } catch { /* ignore */ }
    }
    const err = new Error(
      `Smart contract rejected ${method}: ${reason || e.shortMessage || e.message} (no transaction was mined)`
    );
    err.status = 400;
    err.chainRevert = reason || null;
    throw err;
  }
  const events = receipt.logs
    .map((log) => { try { return contract.interface.parseLog(log); } catch { return null; } })
    .filter(Boolean);
  return { hash: receipt.hash, block: receipt.blockNumber, events };
}

export const toBytes32 = (eventKey) => ethers.id(eventKey);

export async function createCommitment({ fromIndex, maintainerIndex, eventKey, amountEth }) {
  const r = await send(
    fromIndex,
    "createCommitment",
    [addressOf(maintainerIndex), toBytes32(eventKey)],
    ethers.parseEther(String(amountEth))
  );
  const created = r.events.find((e) => e.name === "CommitmentCreated");
  return { ...r, onChainId: Number(created.args.id) };
}

export async function reportEvent({ onChainId, eventKey }) {
  return send(0, "reportEvent", [onChainId, toBytes32(eventKey)]); // account #0 = event adapter
}

export async function submitWork({ fromIndex, onChainId, workRef }) {
  return send(fromIndex, "submitWork", [onChainId, workRef]);
}

export async function approveAndRelease({ fromIndex, onChainId }) {
  return send(fromIndex, "approveAndRelease", [onChainId]);
}
