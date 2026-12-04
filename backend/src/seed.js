// OWNER: Member 2 (Backend)
// Sample ecosystem. Names are realistic examples, not real packages.
// accountIndex = which Hardhat test account this actor uses on the local blockchain.

export const seed = {
  projects: [
    {
      id: "library-a",
      label: "Library A",
      name: "parse-kit",
      kind: "Upstream library",
      version: "1.8.3",
      description: "JSON/YAML parsing library used by both downstream projects.",
    },
    {
      id: "project-b",
      label: "Project B",
      name: "invoice-api",
      kind: "Downstream service",
      version: "3.2.0",
      description: "Billing API. Depends on parse-kit ^1.8.",
    },
    {
      id: "project-c",
      label: "Project C",
      name: "ledger-sync",
      kind: "Downstream tool",
      version: "0.9.4",
      description: "Accounting sync tool. Depends on parse-kit ^1.8 and the invoice-api SDK.",
    },
  ],

  // "from" depends on "to"
  dependencies: [
    { from: "project-b", to: "library-a", range: "^1.8.0" },
    { from: "project-c", to: "library-a", range: "^1.8.0" },
    { from: "project-c", to: "project-b", range: "^3.0.0" },
  ],

  actors: [
    { id: "adapter", name: "Event Adapter (backend)", role: "adapter", projectId: null, accountIndex: 0 },
    { id: "treasury-b", name: "Project B Treasury", role: "treasury", projectId: "project-b", accountIndex: 1 },
    { id: "treasury-c", name: "Project C Treasury", role: "treasury", projectId: "project-c", accountIndex: 2 },
    { id: "priya", name: "Priya (Project B maintainer)", role: "maintainer", projectId: "project-b", accountIndex: 3 },
    { id: "meera", name: "Meera (Project C maintainer)", role: "maintainer", projectId: "project-c", accountIndex: 4 },
    { id: "arjun", name: "Arjun (contributor)", role: "contributor", projectId: null, accountIndex: 5 },
    { id: "kavin", name: "Kavin (contributor)", role: "contributor", projectId: null, accountIndex: 6 },
  ],
};
