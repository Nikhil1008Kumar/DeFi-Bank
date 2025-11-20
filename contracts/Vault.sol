// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/// @title Vault - deposit HELA to earn interest (simulated)
contract Vault is ReentrancyGuard {
    IERC20 public hela;
    address public admin;
    mapping(address => uint256) public balances;
    mapping(address => uint256) public depositTimestamps;

    // simple interest rate per year in basis points (100 bps = 1%)
    uint256 public rateBps; // e.g., 500 = 5%/year

    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount, uint256 interest);

    constructor(address _hela, uint256 _rateBps) {
        hela = IERC20(_hela);
        admin = msg.sender;
        rateBps = _rateBps;
    }

    function deposit(uint256 amount) external nonReentrant {
        require(amount > 0, "0 amount");
        // transfer HELA from user (user must approve)
        hela.transferFrom(msg.sender, address(this), amount);

        // settle any pending interest and add to balance timestamp
        _accrue(msg.sender);

        balances[msg.sender] += amount;
        depositTimestamps[msg.sender] = block.timestamp;

        emit Deposited(msg.sender, amount);
    }

    function withdraw(uint256 amount) external nonReentrant {
        require(amount > 0, "0 amount");
        require(balances[msg.sender] >= amount, "insufficient");

        _accrue(msg.sender);

        balances[msg.sender] -= amount;
        // transfer principal + accrued interest (interest is added to balances in _accrue)
        hela.transfer(msg.sender, amount);

        emit Withdrawn(msg.sender, amount, 0);
    }

    // view accrued interest (not auto-added)
    function accruedInterest(address user) public view returns (uint256) {
        uint256 principal = balances[user];
        uint256 start = depositTimestamps[user];
        if (principal == 0 || start == 0) return 0;
        uint256 duration = block.timestamp - start;
        // interest = principal * rateBps/10000 * duration/31536000
        return (principal * rateBps * duration) / (10000 * 31536000);
    }

    // internal helper to add interest to balances and reset timestamp
    function _accrue(address user) internal {
        uint256 interest = accruedInterest(user);
        if (interest > 0) {
            // If Vault holds tokens, just mint equivalent? Vault cannot mint.
            // We'll assume Vault has Hela; interest paid from vault reserves (owner must fund).
            // For local dev we can allow admin to top-up the vault with HELA.
            balances[user] += interest;
            depositTimestamps[user] = block.timestamp;
        }
    }

    // admin utility to deposit HELA into Vault for interest payouts
    function fund(uint256 amount) external {
        require(msg.sender == admin, "only admin");
        hela.transferFrom(msg.sender, address(this), amount);
    }

    // change rate
    function setRate(uint256 newRateBps) external {
        require(msg.sender == admin, "only admin");
        rateBps = newRateBps;
    }
}
