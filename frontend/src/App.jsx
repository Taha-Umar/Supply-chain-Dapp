import { useMemo, useState } from "react";
import { ethers } from "ethers";
import contractAbi from "./abi/TahaUmarSupplyChain.json";
import "./App.css";

const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS || "";
const STATUS_LABELS = ["Manufactured", "In Transit", "Delivered"];
const AMOY_CHAIN_ID = 80002n;
const MIN_PRIORITY_FEE = ethers.parseUnits("3", "gwei");
const MIN_MAX_FEE = ethers.parseUnits("30", "gwei");

function getReadableError(error) {
  const text = (error?.shortMessage || error?.message || "").toLowerCase();

  if (text.includes("user rejected")) return "Transaction rejected in MetaMask.";
  if (text.includes("missing revert data")) {
    return "Request reverted. Ensure MetaMask is on Polygon Amoy and product ID exists.";
  }
  if (text.includes("unknown custom error")) {
    return "Contract reverted with a custom error (likely role/ownership/invalid transition).";
  }
  if (text.includes("coalesce")) {
    return "RPC/provider error. Confirm Polygon Amoy network and retry.";
  }

  return error?.shortMessage || error?.message || "Operation failed.";
}

function App() {
  const [account, setAccount] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [registerForm, setRegisterForm] = useState({
    id: "",
    name: "",
    description: "",
  });
  const [transferForm, setTransferForm] = useState({
    productId: "",
    newOwner: "",
  });
  const [auditId, setAuditId] = useState("");
  const [auditProduct, setAuditProduct] = useState(null);
  const [auditHistory, setAuditHistory] = useState([]);

  const isWalletAvailable = useMemo(
    () => typeof window !== "undefined" && Boolean(window.ethereum),
    []
  );

  const getContract = async (requestSigner = false) => {
    if (!isWalletAvailable) {
      throw new Error("MetaMask not detected.");
    }
    if (!CONTRACT_ADDRESS) {
      throw new Error("Set VITE_CONTRACT_ADDRESS in frontend/.env.");
    }

    const provider = new ethers.BrowserProvider(window.ethereum);
    const network = await provider.getNetwork();
    if (network.chainId !== AMOY_CHAIN_ID) {
      throw new Error("Wrong network. Switch MetaMask to Polygon Amoy (chainId 80002).");
    }

    const code = await provider.getCode(CONTRACT_ADDRESS);
    if (code === "0x") {
      throw new Error("No contract found at VITE_CONTRACT_ADDRESS on Amoy.");
    }

    if (requestSigner) {
      const signer = await provider.getSigner();
      return new ethers.Contract(CONTRACT_ADDRESS, contractAbi, signer);
    }
    return new ethers.Contract(CONTRACT_ADDRESS, contractAbi, provider);
  };

  const getTxOverrides = async () => {
    const provider = new ethers.BrowserProvider(window.ethereum);
    const feeData = await provider.getFeeData();

    const priority =
      feeData.maxPriorityFeePerGas && feeData.maxPriorityFeePerGas > MIN_PRIORITY_FEE
        ? feeData.maxPriorityFeePerGas
        : MIN_PRIORITY_FEE;

    const maxFee =
      feeData.maxFeePerGas && feeData.maxFeePerGas > MIN_MAX_FEE
        ? feeData.maxFeePerGas
        : MIN_MAX_FEE;

    return {
      maxPriorityFeePerGas: priority,
      maxFeePerGas: maxFee,
    };
  };

  const connectWallet = async () => {
    try {
      if (!isWalletAvailable) {
        setMessage("MetaMask is required to interact with this DApp.");
        return;
      }
      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await provider.send("eth_requestAccounts", []);
      setAccount(accounts[0] || "");
      setMessage("Wallet connected.");
    } catch (error) {
      setMessage(getReadableError(error));
    }
  };

  const registerProduct = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      const contract = await getContract(true);
      const overrides = await getTxOverrides();
      const tx = await contract.registerProduct(
        BigInt(registerForm.id),
        registerForm.name,
        registerForm.description,
        overrides
      );
      await tx.wait();
      setMessage("Product registered successfully.");
      setRegisterForm({ id: "", name: "", description: "" });
    } catch (error) {
      setMessage(getReadableError(error));
    } finally {
      setLoading(false);
    }
  };

  const transferOwnership = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      const contract = await getContract(true);
      const overrides = await getTxOverrides();
      const tx = await contract.transferOwnership(
        BigInt(transferForm.productId),
        transferForm.newOwner,
        overrides
      );
      await tx.wait();
      setMessage("Ownership transferred successfully.");
      setTransferForm({ productId: "", newOwner: "" });
    } catch (error) {
      setMessage(getReadableError(error));
    } finally {
      setLoading(false);
    }
  };

  const loadAuditData = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      const contract = await getContract(false);
      const productId = BigInt(auditId);
      const [product, history] = await Promise.all([
        contract.getProduct(productId),
        contract.getProductHistory(productId),
      ]);
      setAuditProduct(product);
      setAuditHistory(history);
      setMessage("Audit data loaded.");
    } catch (error) {
      setAuditProduct(null);
      setAuditHistory([]);
      setMessage(getReadableError(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="app">
      <header className="pageHeader">
        <h1>Taha Umar - Supply Chain DApp</h1>
        <p>Polygon Amoy deployment with role-based product lifecycle tracking.</p>
        <button onClick={connectWallet} disabled={loading}>
          {account ? `Connected: ${account.slice(0, 6)}...${account.slice(-4)}` : "Connect Wallet"}
        </button>
      </header>

      <section className="card">
        <h2>Taha Umar - Manufacturer Dashboard</h2>
        <form onSubmit={registerProduct} className="formGrid">
          <input
            type="number"
            min="1"
            placeholder="Product ID"
            value={registerForm.id}
            onChange={(e) => setRegisterForm((prev) => ({ ...prev, id: e.target.value }))}
            required
          />
          <input
            type="text"
            placeholder="Product Name"
            value={registerForm.name}
            onChange={(e) => setRegisterForm((prev) => ({ ...prev, name: e.target.value }))}
            required
          />
          <textarea
            placeholder="Description"
            value={registerForm.description}
            onChange={(e) =>
              setRegisterForm((prev) => ({ ...prev, description: e.target.value }))
            }
            required
          />
          <button type="submit" disabled={loading}>
            Register Product
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Taha Umar - Logistics Dashboard</h2>
        <form onSubmit={transferOwnership} className="formGrid">
          <input
            type="number"
            min="1"
            placeholder="Product ID"
            value={transferForm.productId}
            onChange={(e) =>
              setTransferForm((prev) => ({ ...prev, productId: e.target.value }))
            }
            required
          />
          <input
            type="text"
            placeholder="Next Owner Address"
            value={transferForm.newOwner}
            onChange={(e) =>
              setTransferForm((prev) => ({ ...prev, newOwner: e.target.value }))
            }
            required
          />
          <button type="submit" disabled={loading}>
            Transfer Ownership
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Taha Umar - Audit View</h2>
        <form onSubmit={loadAuditData} className="formGrid">
          <input
            type="number"
            min="1"
            placeholder="Product ID"
            value={auditId}
            onChange={(e) => setAuditId(e.target.value)}
            required
          />
          <button type="submit" disabled={loading}>
            Fetch Product History
          </button>
        </form>

        {auditProduct && (
          <div className="auditPanel">
            <p>
              <strong>Current Owner:</strong> {auditProduct.currentOwner}
            </p>
            <p>
              <strong>Status:</strong> {STATUS_LABELS[Number(auditProduct.status)]}
            </p>
            <p>
              <strong>Name:</strong> {auditProduct.name}
            </p>
            <p>
              <strong>Description:</strong> {auditProduct.description}
            </p>
          </div>
        )}

        {auditHistory.length > 0 && (
          <div className="auditPanel">
            <h3>Taha Umar - Product History</h3>
            <ol>
              {auditHistory.map((entry, index) => (
                <li key={`${entry.timestamp}-${index}`}>
                  <p>
                    <strong>From:</strong> {entry.from}
                  </p>
                  <p>
                    <strong>To:</strong> {entry.to}
                  </p>
                  <p>
                    <strong>Status:</strong> {STATUS_LABELS[Number(entry.status)]}
                  </p>
                  <p>
                    <strong>Timestamp:</strong>{" "}
                    {new Date(Number(entry.timestamp) * 1000).toLocaleString()}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <footer className="statusBar">{message || "Ready for interaction."}</footer>
    </main>
  );
}

export default App;
