// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title PlatformFeeManager
 * @notice Stores the marketplace protocol fee and the treasury address.
 *  Changes are timelocked (default 48h) and capped at `maxFeeBps`.
 */
contract PlatformFeeManager is AccessControl {
    bytes32 public constant GOVERNOR_ROLE = keccak256("GOVERNOR_ROLE");
    uint96 public constant BPS_DENOMINATOR = 10_000;

    uint96 public immutable maxFeeBps;
    uint256 public immutable feeDelay;

    uint96 public feeBps;
    address public treasury;

    uint96 public pendingFeeBps;
    uint256 public pendingEffectiveAt;
    address public pendingTreasury;

    event FeeScheduled(uint96 feeBps, uint256 effectiveAt);
    event FeeCancelled(uint96 feeBps);
    event FeeApplied(uint96 previousFeeBps, uint96 newFeeBps);
    event TreasuryScheduled(address indexed treasury, uint256 effectiveAt);
    event TreasuryApplied(address indexed previousTreasury, address indexed newTreasury);

    error InvalidGovernor();
    error InvalidTreasury();
    error FeeAboveCap();
    error FeeDelayTooShort();
    error NothingScheduled();
    error TimelockActive(uint256 effectiveAt);
    error NoFeeScheduled();
    error NoTreasuryScheduled();

    constructor(address governor_, address treasury_, uint96 initialFeeBps_, uint96 maxFeeBps_, uint256 feeDelay_) {
        if (governor_ == address(0)) revert InvalidGovernor();
        if (treasury_ == address(0)) revert InvalidTreasury();
        if (maxFeeBps_ > BPS_DENOMINATOR) revert FeeAboveCap();
        if (initialFeeBps_ > maxFeeBps_) revert FeeAboveCap();
        if (feeDelay_ < 1 hours) revert FeeDelayTooShort();

        maxFeeBps = maxFeeBps_;
        feeDelay = feeDelay_;
        feeBps = initialFeeBps_;
        treasury = treasury_;
        _grantRole(DEFAULT_ADMIN_ROLE, governor_);
        _grantRole(GOVERNOR_ROLE, governor_);
    }

    function scheduleFee(uint96 newFeeBps) external onlyRole(GOVERNOR_ROLE) {
        if (newFeeBps > maxFeeBps) revert FeeAboveCap();
        pendingFeeBps = newFeeBps;
        pendingEffectiveAt = block.timestamp + feeDelay;
        emit FeeScheduled(newFeeBps, pendingEffectiveAt);
    }

    function cancelFee() external onlyRole(GOVERNOR_ROLE) {
        if (pendingEffectiveAt == 0) revert NoFeeScheduled();
        uint96 pending = pendingFeeBps;
        pendingFeeBps = 0;
        pendingEffectiveAt = 0;
        emit FeeCancelled(pending);
    }

    function applyFee() external onlyRole(GOVERNOR_ROLE) {
        if (pendingEffectiveAt == 0) revert NoFeeScheduled();
        if (block.timestamp < pendingEffectiveAt) revert TimelockActive(pendingEffectiveAt);
        uint96 previous = feeBps;
        feeBps = pendingFeeBps;
        pendingFeeBps = 0;
        pendingEffectiveAt = 0;
        emit FeeApplied(previous, feeBps);
    }

    function scheduleTreasury(address newTreasury) external onlyRole(GOVERNOR_ROLE) {
        if (newTreasury == address(0)) revert InvalidTreasury();
        pendingTreasury = newTreasury;
        pendingEffectiveAt = block.timestamp + feeDelay;
        emit TreasuryScheduled(newTreasury, pendingEffectiveAt);
    }

    function applyTreasury() external onlyRole(GOVERNOR_ROLE) {
        if (pendingTreasury == address(0)) revert NoTreasuryScheduled();
        if (block.timestamp < pendingEffectiveAt) revert TimelockActive(pendingEffectiveAt);
        address previous = treasury;
        treasury = pendingTreasury;
        pendingTreasury = address(0);
        pendingEffectiveAt = 0;
        emit TreasuryApplied(previous, treasury);
    }
}
