# Deployment and Verification (Polygon Amoy)

## 1) Configure environment

Copy `.env.example` to `.env` and fill:

```env
AMOY_RPC_URL=https://polygon-amoy.g.alchemy.com/v2/YOUR_KEY
PRIVATE_KEY=YOUR_WALLET_PRIVATE_KEY_WITHOUT_0x
POLYGONSCAN_API_KEY=YOUR_POLYGONSCAN_KEY
REPORT_GAS=false
```

## 2) Deploy with Hardhat Ignition

```bash
npx hardhat ignition deploy ./ignition/modules/TahaUmarSupplyChainModule.js --network amoy
```

Save the deployed contract address from terminal output.

## 3) Verify on Polygonscan

`TahaUmarSupplyChain` constructor has no arguments:

```bash
npx hardhat verify --network amoy DEPLOYED_CONTRACT_ADDRESS
```

## 4) Useful checks

```bash
npm run compile
npm run test
npm run coverage
```
