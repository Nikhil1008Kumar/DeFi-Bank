// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/// @title LendingPool - borrow HELA against HELA collateral (demo)
contract LendingPool is ReentrancyGuard {
    IERC20 public hela;
    address public admin;

    // collateral and loan bookkeeping (very simple)
    mapping(address => uint256) public collateralDeposited;
    mapping(address => uint256) public debt;

    // loan-to-value in percent (e.g., 50 => borrow up to 50% of collateral)
    uint256 public ltvPercent;

    event CollateralDeposited(address indexed user, uint256 amount);
    event Borrowed(address indexed user, uint256 amount);
    event Repaid(address indexed user, uint256 amount);
    event CollateralWithdrawn(address indexed user, uint256 amount);

    constructor(address _hela, uint256 _ltvPercent) {
        hela = IERC20(_hela);
        admin = msg.sender;
        ltvPercent = _ltvPercent;
    }

    // deposit collateral HELA
    function depositCollateral(uint256 amount) external nonReentrant {
        require(amount > 0, "0");
        hela.transferFrom(msg.sender, address(this), amount);
        collateralDeposited[msg.sender] += amount;
        emit CollateralDeposited(msg.sender, amount);
    }

    // borrow HELA up to LTV of collateral value
    function maxBorrowable(address user) public view returns (uint256) {
        return (collateralDeposited[user] * ltvPercent) / 100;
    }

    function borrow(uint256 amount) external nonReentrant {
        require(amount > 0, "0");
        uint256 available = maxBorrowable(msg.sender) - debt[msg.sender];
        require(amount <= available, "exceeds LTV");
        // transfer HELA to user (pool must have reserves funded by admin)
        hela.transfer(msg.sender, amount);
        debt[msg.sender] += amount;
        emit Borrowed(msg.sender, amount);
    }

    function repay(uint256 amount) external nonReentrant {
        require(amount > 0, "0");
        heleTransferFromUser(amount);
        if (amount >= debt[msg.sender]) {
            debt[msg.sender] = 0;
        } else {
            debt[msg.sender] -= amount;
        }
        emit Repaid(msg.sender, amount);
    }

    function withdrawCollateral(uint256 amount) external nonReentrant {
        require(amount > 0, "0");
        // ensure after withdrawal debt <= maxBorrowable
        uint256 newCollateral = collateralDeposited[msg.sender] - amount;
        uint256 allowedDebt = (newCollateral * ltvPercent) / 100;
        require(debt[msg.sender] <= allowedDebt, "debt too high");
        collateralDeposited[msg.sender] = newCollateral;
        hela.transfer(msg.sender, amount);
        emit CollateralWithdrawn(msg.sender, amount);
    }

    // helper
    function heleTransferFromUser(uint256 amount) internal {
        hela.transferFrom(msg.sender, address(this), amount);
    }

    // admin fund pool to enable lending
    function fund(uint256 amount) external {
        require(msg.sender == admin, "only admin");
        hela.transferFrom(msg.sender, address(this), amount);
    }

    // admin can set ltv
    function setLTV(uint256 newLtv) external {
        require(msg.sender == admin, "only admin");
        ltvPercent = newLtv;
    }
}
