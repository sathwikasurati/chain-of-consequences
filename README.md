# Chain of Consequences

Event-driven economic coordination for open-source projects: WHEN an upstream event happens, IF the agreed work is approved, THEN a smart-contract escrow pays out, and that payout can trigger other projects' commitments.

```
contracts/  Solidity escrow + Hardhat tests        (Member 3)
backend/    Express API, event adapter, engine     (Member 2: server/store/seed, Member 4: engine/chain)
frontend/   React + Vite dashboard                 (Member 1)
shared/     escrow.json written by the deploy script (address + ABI)
docs/       GUIDE.md: glossary, architecture, demo script, judge Q&A
```

## Run everything (3 terminals, Node 18+)

```bash
# Terminal 1: local blockchain (keep it open)
cd contracts && npm install && npm run node

# Terminal 2: deploy the contract (run again every time Terminal 1 restarts)
cd contracts && npm run deploy:local
# then start the API
cd ../backend && npm install && npm run dev

# Terminal 3: dashboard
cd frontend && npm install && npm run dev     # open http://localhost:5173
```

Without Terminals 1 and 2 the app still runs, in labelled **off-chain mode**.

Tests: `cd contracts && npm test` (contract), `cd backend && npm run selftest` (engine).

If you restart the Hardhat node: run `npm run deploy:local` again, then click **Reset demo** in the UI.
