// Deploys CommitmentEscrow and writes its address + ABI to ../shared/escrow.json
// so the backend knows where the contract lives and how to talk to it.
const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const { ethers, artifacts, network } = hre;
  const [adapter] = await ethers.getSigners(); // account #0 = backend event adapter

  const escrow = await ethers.deployContract("CommitmentEscrow", [adapter.address]);
  await escrow.waitForDeployment();
  const address = await escrow.getAddress();
  const { chainId } = await ethers.provider.getNetwork();
  const artifact = await artifacts.readArtifact("CommitmentEscrow");

  const outFile = path.join(__dirname, "..", "..", "shared", "escrow.json");
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(
    outFile,
    JSON.stringify(
      {
        contract: "CommitmentEscrow",
        address,
        network: network.name,
        chainId: chainId.toString(),
        eventAdapter: adapter.address,
        deployTx: escrow.deploymentTransaction().hash,
        abi: artifact.abi,
      },
      null,
      2
    )
  );

  console.log(`CommitmentEscrow deployed to ${address} on ${network.name} (chainId ${chainId})`);
  console.log(`Deploy transaction: ${escrow.deploymentTransaction().hash}`);
  console.log(`Wrote ${outFile}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
