const { expect } = require("chai");
const { ethers } = require("hardhat");

// The commitment waits for this event. The backend uses exactly the same string.
const EVENT = ethers.id("CRITICAL_RELEASE:library-a");
const ONE_ETH = ethers.parseEther("1");

describe("CommitmentEscrow", function () {
  async function deploy() {
    const [adapter, projectB, maintainer, contributor, stranger] = await ethers.getSigners();
    const escrow = await ethers.deployContract("CommitmentEscrow", [adapter.address]);
    await escrow.waitForDeployment();
    return { escrow, adapter, projectB, maintainer, contributor, stranger };
  }

  async function funded() {
    const ctx = await deploy();
    await ctx.escrow.connect(ctx.projectB).createCommitment(ctx.maintainer.address, EVENT, { value: ONE_ETH });
    return ctx;
  }

  it("locks money when a commitment is created", async function () {
    const { escrow } = await funded();
    const c = await escrow.commitments(1);
    expect(c.amount).to.equal(ONE_ETH);
    expect(c.status).to.equal(1n); // Funded
    expect(await ethers.provider.getBalance(await escrow.getAddress())).to.equal(ONE_ETH);
  });

  it("runs the full WHEN / IF / THEN flow and pays the contributor", async function () {
    const { escrow, adapter, maintainer, contributor } = await funded();

    await expect(escrow.connect(adapter).reportEvent(1, EVENT))
      .to.emit(escrow, "CommitmentTriggered").withArgs(1, EVENT);

    await escrow.connect(contributor).submitWork(1, "https://github.com/example/project-b/pull/42");

    await expect(escrow.connect(maintainer).approveAndRelease(1))
      .to.changeEtherBalances([contributor, escrow], [ONE_ETH, -ONE_ETH]);

    expect((await escrow.commitments(1)).status).to.equal(4n); // Released
  });

  it("rejects approval from anyone except the named maintainer", async function () {
    const { escrow, adapter, contributor, stranger } = await funded();
    await escrow.connect(adapter).reportEvent(1, EVENT);
    await escrow.connect(contributor).submitWork(1, "pr-42");
    await expect(escrow.connect(stranger).approveAndRelease(1))
      .to.be.revertedWithCustomError(escrow, "NotMaintainer");
    await expect(escrow.connect(contributor).approveAndRelease(1))
      .to.be.revertedWithCustomError(escrow, "NotMaintainer");
  });

  it("only the event adapter can report events, and only the matching event", async function () {
    const { escrow, adapter, stranger } = await funded();
    await expect(escrow.connect(stranger).reportEvent(1, EVENT))
      .to.be.revertedWithCustomError(escrow, "NotAdapter");
    await expect(escrow.connect(adapter).reportEvent(1, ethers.id("SOMETHING_ELSE")))
      .to.be.revertedWithCustomError(escrow, "EventMismatch");
  });

  it("does not accept work before the event has happened", async function () {
    const { escrow, contributor } = await funded();
    await expect(escrow.connect(contributor).submitWork(1, "pr-42"))
      .to.be.revertedWithCustomError(escrow, "WrongStatus");
  });

  it("lets the creator refund before the event happens", async function () {
    const { escrow, projectB } = await funded();
    await expect(escrow.connect(projectB).refund(1))
      .to.changeEtherBalances([projectB, escrow], [ONE_ETH, -ONE_ETH]);
  });
});
