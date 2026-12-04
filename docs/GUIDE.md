# Chain of Consequences: Team Guide

## 1. Words you need (plain English)

| Term | Meaning |
|---|---|
| **Blockchain** | A shared record book that many computers keep. Once something is written, nobody can quietly change it. |
| **Smart contract** | A small program that lives on the blockchain. It holds money and follows its own rules automatically. Nobody, not even us, can bypass those rules. |
| **Escrow** | Money locked by a neutral party until a condition is met. Here, the smart contract is that neutral party. |
| **Wallet / account** | An identity on the blockchain, shown as an address like `0x70997970…`. It can hold ETH and send transactions. |
| **Private key** | The secret password that controls a wallet. Whoever has it controls the money. **Never put a real private key in code or Git.** |
| **Transaction** | A signed request to change something on the blockchain, such as "lock 1 ETH" or "approve". It costs a small fee called *gas*. |
| **Transaction hash** | The unique ID (receipt number) of a transaction, like `0x3f2a…`. Ours come from real mined transactions. |
| **Hardhat** | A developer toolkit that compiles and tests contracts and runs a **local blockchain** on your laptop with 20 test accounts that each hold 10,000 fake ETH. |
| **Testnet** | A public practice blockchain (e.g. Sepolia) with free, valueless ETH. Planned for tomorrow. |
| **ABI** | The "menu" of functions a contract has. The backend needs it to call the contract. |
| **API** | A set of URLs the frontend calls to ask the backend to do things (e.g. `POST /api/commitments`). |
| **Backend** | The server program (Node + Express). It holds the data and runs the rules. |
| **Frontend** | What you see in the browser (React). |
| **Event adapter** | A translator. It takes an outside event (a GitHub release webhook) and converts it into our internal format: `{type: "CRITICAL_RELEASE", source: "library-a"}`. |
| **Dependency graph** | A picture of which project uses which. An arrow from B to A means "B depends on A". |
| **On-chain / off-chain** | *On-chain* = stored and enforced by the blockchain (escrow money, who may approve). *Off-chain* = stored by our server (titles, descriptions, activity log). |

## 2. Architecture

```
 Browser (React, :5173)
   │  fetch /api/...
   ▼
 Backend (Express, :4000)
   ├─ server.js            HTTP routes                         (Member 2)
   ├─ store.js / seed.js   JSON-file database + sample data    (Member 2)
   ├─ engine/eventAdapter  GitHub-style payload → event        (Member 4)
   ├─ engine/commitments   WHEN/IF/THEN rules + cascade        (Member 4)
   └─ chain/escrowClient   talks to the contract with ethers   (Member 4)
          │  JSON-RPC
          ▼
 Hardhat local blockchain (:8545)
   └─ CommitmentEscrow.sol  locks & releases money              (Member 3)
```

### Who does what for each step

| Step | What happens | Component | What you should see |
|---|---|---|---|
| Create commitment | Project B treasury (test account #1) sends 1 ETH into the contract with the maintainer's address and the event it waits for | Form → `POST /api/commitments` → engine → `createCommitment()` on contract | Card shows **Funded**, a real tx hash, and Project B's balance drops by 1 ETH (+ a tiny gas fee) |
| Simulated release | The backend builds a GitHub-style release payload; the adapter turns it into `CRITICAL_RELEASE:library-a`; the engine finds matching commitments and calls `reportEvent()` from account #0 (the adapter) | Event button → `/api/events/simulate-release` | Activity shows **EVENT · SIM** and **NOTIFY Project B**; card turns **Triggered** |
| Submit work | Contributor (account #5) calls `submitWork()` with the PR link and becomes the payee | Card → `/submit` | **Work submitted** + tx hash |
| Approve | The chosen identity calls `approveAndRelease()`. The **contract itself** checks it is the named maintainer | Card → `/approve` | Wrong person → red error "Smart contract rejected … NotMaintainer". Priya → **Released**, Arjun's balance +1 ETH |
| Cascade | After release, the engine emits `COMMITMENT_EXECUTED:1`. Project C's commitment waits for exactly that, so it is reported to the contract and triggered | Engine (backend) + contract | Project C card turns **Triggered** by itself |

## 3. Honest status: real vs simulated

| Part | Status |
|---|---|
| Escrow deposit, trigger, submit, approval check, payout | **Real**, enforced by the smart contract on a local Hardhat blockchain |
| Transaction hashes and balances | **Real**, read from the local chain |
| Upstream release of Library A | **Simulated** GitHub-style payload, but it goes through the real adapter code |
| Cascade to Project C | **Backend-relayed**: the backend sees B's payout and reports the new event to C's on-chain commitment. The contract enforces that only the adapter can report events, and only the matching one. It is not fully autonomous on-chain automation (no oracle network). |
| Identities | Demo identity selector, no login. Each identity is a Hardhat test account, unlocked on the local node. |
| Network | Local chain only. Sepolia testnet is planned for tomorrow. |

## 4. 3-minute demo script

1. "Open source projects are linked by code but not by money. When Log4Shell hit, thousands of projects had to coordinate by hand."
2. Show the graph: B and C depend on Library A, and C also depends on B.
3. Create B's commitment: WHEN Library A publishes a critical release, IF a migration PR is approved by Priya, THEN release 1 ETH. Point at the tx hash and the treasury balance.
4. Create C's commitment: WHEN commitment #1 is executed, THEN 0.5 ETH bounty.
5. Click **Simulate critical release**. B gets notified and is Triggered; C is untouched.
6. Arjun submits PR #42.
7. Try to approve as **Arjun**. The *smart contract* refuses (NotMaintainer).
8. Approve as **Priya**. Released; Arjun's balance goes up 1 ETH; **Project C triggers automatically**.
9. Close: "Upstream events cause enforceable money flows downstream, and one commitment's execution becomes another project's trigger."

### Why this is not just a bounty platform
A bounty board waits for a human to post and pay. Here commitments are **pre-agreed conditional rules** that fire on **ecosystem events**, the money is **locked up front by a contract**, and one commitment's execution is itself an event, so **consequences chain across projects**.

## 5. Likely judge questions

- **Who decides an event happened?** The event adapter account. Only that address can call `reportEvent`, and only with the exact event the commitment was created for. Tomorrow: verify real GitHub webhook signatures; later, multiple attesters.
- **What stops a fake approval?** The contract checks `msg.sender == maintainer`. We demonstrate the rejection live.
- **What if nobody fixes it?** The creator can `refund()` before the event fires. A deadline-based refund is planned.
- **Why not put everything on-chain?** Text and history are cheap to keep off-chain. Only the money and the permission rules need the blockchain's guarantees.
- **Is the cascade on-chain?** It is triggered by the backend and recorded and enforced on-chain. Full on-chain automation would need an oracle or keeper network, and that is future work.
