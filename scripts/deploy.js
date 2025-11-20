const fs = require("fs");
const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with", deployer.address);

  const initialSupply = hre.ethers.parseUnits("1000000", 18); // 1,000,000 HELA

  // --------------------------------------------------------------------------
  // Deploy HelaToken
  // --------------------------------------------------------------------------
  const Hela = await hre.ethers.deployContract("HelaToken", [initialSupply]);
  await Hela.waitForDeployment();
  console.log("Hela deployed:", await Hela.getAddress());

  // --------------------------------------------------------------------------
  // Deploy Vault with 5% rate (500 bps)
  // --------------------------------------------------------------------------
  const Vault = await hre.ethers.deployContract("Vault", [await Hela.getAddress(), 500]);
  await Vault.waitForDeployment();
  console.log("Vault deployed:", await Vault.getAddress());

  // --------------------------------------------------------------------------
  // Deploy LendingPool with 50% LTV
  // --------------------------------------------------------------------------
  const LendingPool = await hre.ethers.deployContract("LendingPool", [await Hela.getAddress(), 50]);
  await LendingPool.waitForDeployment();
  console.log("LendingPool deployed:", await LendingPool.getAddress());

  // --------------------------------------------------------------------------
  // Deploy StakingPool
  // --------------------------------------------------------------------------
  const Staking = await hre.ethers.deployContract("StakingPool", [await Hela.getAddress()]);
  await Staking.waitForDeployment();
  console.log("StakingPool deployed:", await Staking.getAddress());

  // --------------------------------------------------------------------------
  // Fund Vault, LendingPool, StakingPool with some HELA from deployer for demo
  // --------------------------------------------------------------------------
  const amountFund = hre.ethers.parseUnits("100000", 18); // 100k HELA

  console.log("Approving contracts to spend HELA...");
  await (await Hela.approve(await Vault.getAddress(), amountFund)).wait();
  await (await Hela.approve(await LendingPool.getAddress(), amountFund)).wait();
  await (await Hela.approve(await Staking.getAddress(), amountFund)).wait();

  console.log("Funding Vault and LendingPool...");

  // ✅ Correct Ethers v6 pattern — pass signer as 3rd arg
  const vaultContract = await hre.ethers.getContractAt("Vault", await Vault.getAddress(), deployer);
  const lendingContract = await hre.ethers.getContractAt("LendingPool", await LendingPool.getAddress(), deployer);

  await (await vaultContract.fund(amountFund)).wait();
  await (await lendingContract.fund(amountFund)).wait();

  console.log("Vault and LendingPool funded successfully!");

  // --------------------------------------------------------------------------
  // Save addresses + ABIs to frontend directory
  // --------------------------------------------------------------------------
  const front = {
    Hela: await Hela.getAddress(),
    Vault: await Vault.getAddress(),
    LendingPool: await LendingPool.getAddress(),
    StakingPool: await Staking.getAddress(),
  };

  if (!fs.existsSync("./frontend")) {
    fs.mkdirSync("./frontend");
  }

  fs.writeFileSync("./frontend/addresses.json", JSON.stringify(front, null, 2));

  // Save ABIs
  const artifacts = ["HelaToken", "Vault", "LendingPool", "StakingPool"];
  for (const name of artifacts) {
    const artifact = await hre.artifacts.readArtifact(name);
    fs.writeFileSync(`./frontend/${name}.json`, JSON.stringify(artifact, null, 2));
  }

  console.log("✅ Deployment complete. Addresses saved to frontend/addresses.json");
}

main()
  .then(() => {
    console.log("All done!");
    process.exit(0);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

