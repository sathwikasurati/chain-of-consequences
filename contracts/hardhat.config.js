require("@nomicfoundation/hardhat-toolbox");

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: "0.8.24",
  networks: {
    // The local blockchain started with `npm run node`
    localhost: { url: "http://127.0.0.1:8545" },
    // Sepolia testnet is planned for tomorrow (needs an RPC URL and faucet ETH).
  },
};
