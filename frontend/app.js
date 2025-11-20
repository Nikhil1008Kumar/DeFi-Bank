// app.js
// Uses ethers v6 UMD loaded on the page (window.ethers)
const { ethers } = window;

// small helper
const log = (msg) => {
  const p = document.getElementById("logs");
  p.textContent = `${new Date().toLocaleTimeString()} - ${msg}\n` + p.textContent;
};

let provider, signer, userAddress;
let addrs, HelaAbi, VaultAbi, LendingAbi, StakingAbi;
let hela, vault, lending, staking;

async function loadArtifacts() {
  addrs = await fetch("addresses.json").then(r => r.json());
  HelaAbi = await fetch("HelaToken.json").then(r => r.json());
  VaultAbi = await fetch("Vault.json").then(r => r.json());
  LendingAbi = await fetch("LendingPool.json").then(r => r.json());
  StakingAbi = await fetch("StakingPool.json").then(r => r.json());
}

async function connectWallet() {
  if (!window.ethereum) {
    alert("MetaMask not detected. Install MetaMask and import the Hardhat private key.");
    return;
  }

  provider = new ethers.BrowserProvider(window.ethereum);
  try {
    // user-initiated request
    await provider.send("eth_requestAccounts", []);
    signer = await provider.getSigner();
    userAddress = await signer.getAddress();

    document.getElementById("addr").innerText = userAddress;
    document.getElementById("status").innerText = "🟢Connected";
    log(`Connected wallet ${userAddress}`);

    // create contract instances bound to signer
    hela = new ethers.Contract(addrs.Hela, HelaAbi.abi, signer);
    vault = new ethers.Contract(addrs.Vault, VaultAbi.abi, signer);
    lending = new ethers.Contract(addrs.LendingPool, LendingAbi.abi, signer);
    staking = new ethers.Contract(addrs.StakingPool, StakingAbi.abi, signer);

    // refresh display values
    await refreshAll();
  } catch (err) {
    console.error(err);
    log("Connection rejected or failed");
  }
}

async function refreshAll() {
  if (!signer) return;
  try {
    const b = await hela.balanceOf(userAddress);
    document.getElementById("helaBalance").innerText = ethers.formatUnits(b, 18);
  } catch (e) { console.error(e); }

  try {
    const vb = await vault.balances(userAddress);
    document.getElementById("vaultBal").innerText = ethers.formatUnits(vb, 18);
    const interest = await vault.accruedInterest(userAddress);
    document.getElementById("vaultInterest").innerText = ethers.formatUnits(interest, 18);
  } catch (e) {}

  try {
    const coll = await lending.collateralDeposited(userAddress);
    const debt = await lending.debt(userAddress);
    document.getElementById("collateralBal").innerText = ethers.formatUnits(coll, 18);
    document.getElementById("debtBal").innerText = ethers.formatUnits(debt, 18);
  } catch (e) {}

  try {
    const st = await staking.staked(userAddress);
    const earned = await staking.earned(userAddress);
    document.getElementById("stakedBal").innerText = ethers.formatUnits(st, 18);
    document.getElementById("earned").innerText = ethers.formatUnits(earned, 18);
  } catch (e) {}
}

async function getHela() {
  if (!hela) return alert("Connect wallet first");
  try {
    // try mint (only owner can mint). If signer is not owner this will fail.
    const tx = await hela.mint(userAddress, ethers.parseUnits("1000", 18));
    await tx.wait();
    log("Minted 1000 HELA to your address.");
  } catch (e) {
    log("Mint failed (signer not owner). Use deployer or transfer tokens via Hardhat console.");
  }
  await refreshAll();
}

async function approveIfNeeded(spender, amount) {
  const allowance = await hela.allowance(userAddress, spender);
  if (allowance < amount) {
    const tx = await hela.approve(spender, amount);
    await tx.wait();
    log(`Approved ${spender}`);
  }
}

// Vault
async function vaultDeposit() {
  const amt = document.getElementById("vaultAmount").value;
  if (!amt) return alert("enter amount");
  const a = ethers.parseUnits(amt, 18);
  await approveIfNeeded(addrs.Vault, a);
  const tx = await vault.deposit(a);
  await tx.wait();
  log(`Vault deposit ${amt}`);
  await refreshAll();
}
async function vaultWithdraw() {
  const amt = document.getElementById("vaultAmount").value;
  if (!amt) return alert("enter amount");
  const a = ethers.parseUnits(amt, 18);
  const tx = await vault.withdraw(a);
  await tx.wait();
  log(`Vault withdraw ${amt}`);
  await refreshAll();
}

// Lending
async function depositCollateral() {
  const amt = document.getElementById("collateralAmount").value;
  if (!amt) return alert("enter amount");
  const a = ethers.parseUnits(amt, 18);
  await approveIfNeeded(addrs.LendingPool, a);
  const tx = await lending.depositCollateral(a);
  await tx.wait();
  log(`Collateral deposited ${amt}`);
  await refreshAll();
}
async function borrow() {
  const btn = document.getElementById("borrowBtn");
  const amt = document.getElementById("borrowAmount").value.trim();
  if (!amt) return alert("Please enter a borrow amount");

  if (!lending || !hela) {
    alert("⚠️ Connect your wallet first!");
    return;
  }

  try {
    btn.disabled = true;
    btn.innerText = "⏳ Borrowing...";

    const a = ethers.parseUnits(amt, 18);
    const coll = await lending.collateralDeposited(userAddress);

    // Optional: assuming LTV = 50%
    const maxBorrow = coll / 2n;

    if (a > maxBorrow) {
      log(`⚠️ Borrow too high. Max allowed ≈ ${ethers.formatUnits(maxBorrow, 18)} HELA`);
      alert(`Borrow exceeds allowed LTV.\nTry below ${ethers.formatUnits(maxBorrow, 18)} HELA`);
      btn.disabled = false;
      btn.innerText = "💵 Borrow";
      return;
    }

    const tx = await lending.borrow(a);
    await tx.wait();
    log(`✅ Successfully borrowed ${amt} HELA`);
    await refreshAll();
  } catch (err) {
    console.error(err);
    if (err.reason) {
      log(`❌ Borrow failed: ${err.reason}`);
    } else {
      log(`❌ Borrow transaction failed`);
    }
  } finally {
    btn.disabled = false;
    btn.innerText = "💵 Borrow";
  }
}

async function repay() {
  const amt = document.getElementById("repayAmount").value;
  if (!amt) return alert("enter amount");
  const a = ethers.parseUnits(amt, 18);
  await approveIfNeeded(addrs.LendingPool, a);
  const tx = await lending.repay(a);
  await tx.wait();
  log(`Repaid ${amt}`);
  await refreshAll();
}

// Staking
async function stake() {
  const amt = document.getElementById("stakeAmt").value;
  if (!amt) return alert("enter amount");
  const a = ethers.parseUnits(amt, 18);
  await approveIfNeeded(addrs.StakingPool, a);
  const tx = await staking.stake(a);
  await tx.wait();
  log(`Staked ${amt}`);
  await refreshAll();
}
async function unstake() {
  const amt = document.getElementById("unstakeAmt").value;
  if (!amt) return alert("enter amount");
  const a = ethers.parseUnits(amt, 18);
  const tx = await staking.withdraw(a);
  await tx.wait();
  log(`Unstaked ${amt}`);
  await refreshAll();
}
async function claimRewards() {
  const tx = await staking.claimReward();
  await tx.wait();
  log(`Claimed rewards`);
  await refreshAll();
}

// wire UI
window.addEventListener("load", async () => {
  await loadArtifacts();

  document.getElementById("connectBtn").onclick = connectWallet;
  document.getElementById("faucetBtn").onclick = getHela;

  document.getElementById("vaultDeposit").onclick = vaultDeposit;
  document.getElementById("vaultWithdraw").onclick = vaultWithdraw;

  document.getElementById("collateralDeposit").onclick = depositCollateral;
  document.getElementById("borrowBtn").onclick = borrow;
  document.getElementById("repayBtn").onclick = repay;

  document.getElementById("stakeBtn").onclick = stake;
  document.getElementById("unstakeBtn").onclick = unstake;
  document.getElementById("claimBtn").onclick = claimRewards;

  log("Frontend loaded. Click Connect Wallet.");
});
// --- Toast and Theme Toggle ---
const toast = document.getElementById("toast");
function showToast(msg, color = "var(--primary)") {
  toast.style.background = color;
  toast.textContent = msg;
  toast.style.display = "block";
  setTimeout(() => (toast.style.display = "none"), 3000);
}

// Enhance log() messages visually too
const originalLog = log;
window.log = function(msg) {
  originalLog(msg);
  showToast(msg);
};

// Theme Toggle
const themeToggle = document.getElementById("themeToggle");
themeToggle.addEventListener("click", () => {
  document.body.classList.toggle("dark");
  themeToggle.textContent = document.body.classList.contains("dark") ? "☀️" : "🌙";
});
