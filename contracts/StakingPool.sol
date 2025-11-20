// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/// @title StakingPool - stake HELA and receive rewards (distributed by admin)
contract StakingPool is ReentrancyGuard {
    IERC20 public hela;
    address public admin;
    uint256 public totalStaked;
    mapping(address => uint256) public staked;
    mapping(address => uint256) public rewardReleased;

    // simple reward per token cumulative (scaled by 1e18)
    uint256 public rewardPerTokenStored;
    uint256 constant SCALE = 1e18;

    event Staked(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event RewardPaid(address indexed user, uint256 reward);
    event RewardAdded(uint256 amount);

    constructor(address _hela) {
        hela = IERC20(_hela);
        admin = msg.sender;
    }

    function stake(uint256 amount) external nonReentrant {
        require(amount > 0, "0");
        hela.transferFrom(msg.sender, address(this), amount);
        _updateReward(msg.sender);
        staked[msg.sender] += amount;
        totalStaked += amount;
        emit Staked(msg.sender, amount);
    }

    function withdraw(uint256 amount) external nonReentrant {
        require(amount > 0, "0");
        require(staked[msg.sender] >= amount, "insufficient");
        _updateReward(msg.sender);
        staked[msg.sender] -= amount;
        totalStaked -= amount;
        hela.transfer(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    // admin funds rewards; reward added to rewardPerTokenStored
    function addReward(uint256 amount) external {
        require(msg.sender == admin, "only admin");
        require(totalStaked > 0, "no stakers");
        // transfer reward tokens in
        hela.transferFrom(msg.sender, address(this), amount);
        // distribute proportionally by increasing rewardPerTokenStored
        rewardPerTokenStored += (amount * SCALE) / totalStaked;
        emit RewardAdded(amount);
    }

    function earned(address user) public view returns (uint256) {
        // staked * rewardPerTokenStored / SCALE - released
        return (staked[user] * rewardPerTokenStored) / SCALE - rewardReleased[user];
    }

    function claimReward() external nonReentrant {
        _updateReward(msg.sender);
        uint256 reward = earned(msg.sender);
        if (reward > 0) {
            rewardReleased[msg.sender] += reward;
            hela.transfer(msg.sender, reward);
            emit RewardPaid(msg.sender, reward);
        }
    }

    function _updateReward(address user) internal {
        // noop in this simplified implementation; we compute on the fly
    }
}
