require("@nomicfoundation/hardhat-toolbox");
require("@nomicfoundation/hardhat-verify");
require("hardhat-gas-reporter");
require("solidity-coverage");
require("dotenv").config();

const { AMOY_RPC_URL, PRIVATE_KEY, POLYGONSCAN_API_KEY, REPORT_GAS } = process.env;
const normalizedPrivateKey = PRIVATE_KEY
  ? `0x${PRIVATE_KEY.replace(/^0x/i, "")}`
  : undefined;

/** @type import("hardhat/config").HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    amoy: {
      url: AMOY_RPC_URL || "",
      chainId: 80002,
      accounts: normalizedPrivateKey ? [normalizedPrivateKey] : [],
    },
  },
  etherscan: {
    apiKey: POLYGONSCAN_API_KEY || "",
  },
  sourcify: {
    enabled: false,
  },
  gasReporter: {
    enabled: REPORT_GAS === "true",
    currency: "USD",
  },
};
