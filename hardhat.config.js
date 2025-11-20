require("dotenv").config();
require("@nomicfoundation/hardhat-toolbox");

module.exports = {
  solidity: "0.8.19",
  networks: {
    localhost: {
      url: "http://127.0.0.1:8545"
      // Hardhat node provides accounts and simulated ETH; no real gas fee.
    }
  },
  paths: {
    artifacts: "./artifacts"
  }
};
