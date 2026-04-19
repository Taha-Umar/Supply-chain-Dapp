const { buildModule } = require("@nomicfoundation/hardhat-ignition/modules");

module.exports = buildModule("TahaUmarSupplyChainModule", (m) => {
  const supplyChain = m.contract("TahaUmarSupplyChain");
  return { supplyChain };
});
